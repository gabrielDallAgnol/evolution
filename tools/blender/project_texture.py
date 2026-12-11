"""Texture an untextured image-to-3D mesh by projecting the A-pose image onto it from the front.

Fallback for when Hunyuan3D's texture stage isn't available (e.g. anonymous ZeroGPU quota).
Input:  <project>/raw/hero_shape_white.glb + <project>/raw/hero_apose.png (white background)
Output: <project>/raw/hero_apose.glb (textured; what prep_for_mixamo.py expects)

  blender -b --factory-startup --python-exit-code 1 --python tools/blender/project_texture.py -- --preview

How it works:
- The image's silhouette box (non-white pixels) is matched to the mesh's front (X/Z) bounding box,
  and every face gets planar UVs straight from the front.
- Background white is bled outward from the silhouette so side faces don't pick up white fringes.
- Faces that point backwards in the head region would otherwise get the face painted on the back of
  the head, so they sample a band of the hair instead.
Sides are stretched and the back mirrors the front's colours; good for rigging and toon-shaded play,
not a substitute for a real multi-view texture.
"""
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import clear_scene, ensure_dir, log, parse_args, render_preview  # noqa: E402


def extra_args(p):
    p.add_argument("--mesh", default=None, help="default raw/hero_shape_white.glb")
    p.add_argument("--image", default=None, help="default raw/hero_apose.png")
    p.add_argument("--neck", type=float, default=0.285,
                   help="chin/neck height as a fraction of image height from the top (head = above)")
    p.add_argument("--hair-band", type=float, nargs=2, default=[0.13, 0.185],
                   help="image rows (fractions from the top) of solid hair to paint on the back of the head")
    p.add_argument("--bleed", type=int, default=90, help="pixels of colour bleed past the silhouette")


def load_pixels(path):
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1].copy()  # y down
    return img, px


def silhouette(px):
    rgb = px[..., :3]
    return ~((rgb.min(axis=2) > 0.93) & (rgb.max(axis=2) - rgb.min(axis=2) < 0.06))


def erode(mask, n):
    m = mask.copy()
    for _ in range(n):
        m &= np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1)
    return m


def bleed(px, mask, iterations, trim=4):
    """Grow edge colours into the background so filtering/stretch never shows white.

    The outermost `trim` pixels are dropped first: they are anti-aliased ink-on-white, and side
    faces (which see almost a single image column) would otherwise stretch them into light stripes.
    """
    px = px.copy()
    filled = erode(mask, trim)
    iterations += trim
    for _ in range(iterations):
        acc = np.zeros(px.shape[:2] + (3,), np.float32)
        cnt = np.zeros(px.shape[:2], np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(filled, (dy, dx), axis=(0, 1))
            acc += np.roll(px[..., :3], (dy, dx), axis=(0, 1)) * sh[..., None]
            cnt += sh
        grow = (~filled) & (cnt > 0)
        px[grow, :3] = acc[grow] / cnt[grow, None]
        filled |= grow
    px[..., 3] = 1.0
    return px


def main():
    args = parse_args(extra_args)
    raw = os.path.join(args.project, "raw")
    mesh_path = args.mesh or os.path.join(raw, "hero_shape_white.glb")
    img_path = args.image or os.path.join(raw, "hero_apose.png")
    out = os.path.join(raw, "hero_apose.glb")

    clear_scene()
    _, px = load_pixels(img_path)
    H, W = px.shape[:2]
    mask = silhouette(px)
    ys, xs = np.nonzero(mask)
    ix0, ix1, iy0, iy1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    log(f"image {W}x{H}, silhouette x {ix0}-{ix1}, y {iy0}-{iy1}")

    tex = bleed(px, mask, args.bleed)
    tex_img = bpy.data.images.new("hero_apose_projected", W, H, alpha=False)
    tex_img.pixels[:] = tex[::-1].ravel()
    tex_img.pack()

    bpy.ops.import_scene.gltf(filepath=mesh_path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    hero = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = hero.data

    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    mx0, mx1 = co[:, 0].min(), co[:, 0].max()
    mz0, mz1 = co[:, 2].min(), co[:, 2].max()

    def to_px(x, z):
        u = ix0 + (x - mx0) / (mx1 - mx0) * (ix1 - ix0)
        v = iy0 + (mz1 - z) / (mz1 - mz0) * (iy1 - iy0)  # y down
        return u, v

    neck_z = mz1 - (args.neck * H - iy0) / (iy1 - iy0) * (mz1 - mz0)
    band0, band1 = args.hair_band[0] * H, args.hair_band[1] * H

    uv = me.uv_layers.new(name="UVMap")
    me.uv_layers.active = uv
    nloops = len(me.loops)
    loop_vert = np.empty(nloops, np.int32)
    me.loops.foreach_get("vertex_index", loop_vert)
    poly_start = np.empty(len(me.polygons), np.int32)
    poly_total = np.empty(len(me.polygons), np.int32)
    poly_normal = np.empty(len(me.polygons) * 3, np.float32)
    poly_center = np.empty(len(me.polygons) * 3, np.float32)
    me.polygons.foreach_get("loop_start", poly_start)
    me.polygons.foreach_get("loop_total", poly_total)
    me.polygons.foreach_get("normal", poly_normal)
    me.polygons.foreach_get("center", poly_center)
    poly_normal = poly_normal.reshape(-1, 3)
    poly_center = poly_center.reshape(-1, 3)

    # front faces look towards -Y (the camera); back-facing head faces get hair
    back_head = (poly_normal[:, 1] > 0.25) & (poly_center[:, 2] > neck_z)
    loop_poly = np.repeat(np.arange(len(me.polygons)), poly_total)
    lp = co[loop_vert]
    u, v = to_px(lp[:, 0], lp[:, 2])
    hair = back_head[loop_poly]
    # squeeze the whole head height into the solid-hair band, keep x
    v_hair = band0 + (mz1 - lp[:, 2]) / max(mz1 - neck_z, 1e-6) * (band1 - band0)
    v = np.where(hair, v_hair, v)
    uvs = np.stack([u / W, 1.0 - v / H], axis=1).astype(np.float32)
    uv.data.foreach_set("uv", uvs.ravel())
    log(f"projected {len(me.polygons)} faces, {int(back_head.sum())} back-of-head faces use the hair band")

    mat = bpy.data.materials.new("hero_projected")
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    texnode = nt.nodes.new("ShaderNodeTexImage")
    texnode.image = tex_img
    nt.links.new(texnode.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.85
    bsdf.inputs["Metallic"].default_value = 0.0
    me.materials.clear()
    me.materials.append(mat)
    hero.name = me.name = "Hero_Mesh"

    bpy.ops.object.select_all(action="DESELECT")
    hero.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True)
    log(f"exported {out} ({os.path.getsize(out) / 1e6:.1f} MB)")

    if args.preview:
        prev = ensure_dir(os.path.join(args.project, "export", "previews"))
        for name, yaw in (("projected_front", 0), ("projected_side", 70), ("projected_back", 180)):
            render_preview(os.path.join(prev, f"{name}.png"), hero, yaw_deg=yaw)


if __name__ == "__main__":
    main()
