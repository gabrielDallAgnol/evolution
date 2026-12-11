"""Checkpoint 1: turn an image-to-3D GLB into a clean FBX for Mixamo.

Input:  <project>/raw/hero_apose.glb
Output: <project>/raw/hero_for_mixamo.fbx (+ export/previews/apose.png with --preview)

Run headless:
  blender -b --factory-startup --python tools/blender/prep_for_mixamo.py -- --project ~/evolution-3d
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import clear_scene, ensure_dir, log, parse_args, render_preview, tri_count  # noqa: E402

TARGET_HEIGHT = 1.65
DECIMATE_ABOVE = 22_000
DECIMATE_TARGET = 14_000


def extra_args(p):
    p.add_argument("--input", default=None, help="override raw/hero_apose.glb")
    p.add_argument("--rotate-z", type=float, default=0.0,
                   help="extra Z rotation in degrees if the model does not face -Y after import")


def main():
    args = parse_args(extra_args)
    src = args.input or os.path.join(args.project, "raw", "hero_apose.glb")
    dst = os.path.join(args.project, "raw", "hero_for_mixamo.fbx")
    if not os.path.isfile(src):
        sys.exit(f"[evolution] missing input: {src}")

    clear_scene()
    bpy.ops.import_scene.gltf(filepath=src)

    # --- report what came in
    objs = list(bpy.context.scene.objects)
    log(f"imported {len(objs)} objects from {os.path.basename(src)}")
    for o in objs:
        extra = f" tris={tri_count(o)}" if o.type == "MESH" else ""
        log(f"  {o.type:9s} {o.name}{extra}")
    log(f"materials: {[m.name for m in bpy.data.materials]}")

    # --- bake parent transforms into meshes, drop everything that isn't a mesh
    meshes = [o for o in objs if o.type == "MESH"]
    if not meshes:
        sys.exit("[evolution] no mesh in input")
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
        for mod in list(o.modifiers):
            if mod.type == "ARMATURE":
                o.modifiers.remove(mod)  # Mixamo re-rigs from scratch
    for o in objs:
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)

    # --- join into Hero_Mesh
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    hero = bpy.context.view_layer.objects.active
    hero.name = hero.data.name = "Hero_Mesh"
    for key in list(hero.data.shape_keys.key_blocks) if hero.data.shape_keys else []:
        hero.shape_key_remove(key)

    if args.rotate_z:
        hero.matrix_world = Matrix.Rotation(math.radians(args.rotate_z), 4, "Z") @ hero.matrix_world
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # --- normalize: height 1.65 m, centered on X/Y, feet at Z=0
    verts = [v.co for v in hero.data.vertices]
    lo = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
    hi = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
    scale = TARGET_HEIGHT / (hi.z - lo.z)
    offset = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    hero.data.transform(Matrix.Scale(scale, 4) @ Matrix.Translation(-offset))
    hero.data.update()
    bpy.context.view_layer.update()
    log(f"normalized: scale x{scale:.4f}, dims={tuple(round(d, 3) for d in hero.dimensions)}")

    # --- weld: GLBs from image-to-3D tools are often triangle soup (no shared vertices), which
    # decimation shreds into holes and Mixamo can't skin. UVs are per-loop, so they survive.
    bm = bmesh.new()
    bm.from_mesh(hero.data)
    before = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    after = len(bm.verts)
    bm.to_mesh(hero.data)
    bm.free()
    hero.data.update()
    if after < before:
        log(f"welded {before} -> {after} vertices")

    # --- drop imported custom normals: decimation scrambles them (speckled, see-through shading),
    # and Mixamo/the toon shader want plain smooth normals anyway
    if hero.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    hero.data.shade_smooth()

    # --- gentle decimation
    tris = tri_count(hero)
    if tris > DECIMATE_ABOVE:
        mod = hero.modifiers.new("Decimate", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = DECIMATE_TARGET / tris
        bpy.ops.object.modifier_apply(modifier=mod.name)
        log(f"decimated {tris} -> {tri_count(hero)} tris")
    else:
        log(f"tris={tris} (no decimation needed)")

    # --- give every texture a real file (GLB-embedded images have none, and the FBX exporter can
    # only embed images it can find on disk), then pack and export
    tex_dir = ensure_dir(os.path.join(args.project, "raw", "textures"))
    for img in bpy.data.images:
        if img.source == "FILE" or img.packed_file or img.has_data:
            if not img.filepath_raw or not os.path.isfile(bpy.path.abspath(img.filepath_raw)):
                path = os.path.join(tex_dir, bpy.path.clean_name(img.name) + ".png")
                img.filepath_raw = path
                img.file_format = "PNG"
                img.save()
                log(f"texture -> {path}")
    bpy.ops.file.pack_all()
    bpy.ops.object.select_all(action="DESELECT")
    hero.select_set(True)
    bpy.ops.export_scene.fbx(
        filepath=dst, use_selection=True, object_types={"MESH"},
        path_mode="COPY", embed_textures=True, apply_scale_options="FBX_SCALE_ALL",
    )
    log(f"exported {dst}")

    if args.preview:
        render_preview(os.path.join(ensure_dir(os.path.join(args.project, "export", "previews")), "apose.png"), hero)

    log("CHECKPOINT 1 DONE. Check that the hero faces -Y (front view), then upload the FBX to mixamo.com.")


if __name__ == "__main__":
    main()
