"""Make a body built without hair ready for the hair the game grows, and match its skin to the drawn face.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
        --python tools/blender/build_hair.py -- --name hero_clean

Run it after build_tier.py on a body drawn with its hair cut down to a close dark cap
(public/assets/reference/hero_clean/turnaround_bald.jpg), and after tools/face_sheet.py, whose face
says where the brows are and what colour the skin is. It changes no shape:

1. **The scalp.** The points painted as the hair's dark cap are the scalp. An ellipsoid is fitted to
   them, and with the height of the hairline in front and of the nape behind it is written to
   public/assets/hero/hair/<name>.json, for the game to grow the hair on (src/game/hero/heroHair.ts).
2. **Paint.** The scalp is painted one dark hair colour, so no stroke of the drawing shows between
   the locks. The skin of the head is painted the drawn face's skin colour, keeping a little of its
   light and dark, so the drawn faces (src/game/hero/heroFace.ts) lie on even skin; the ears keep their
   ink, the face none (the drawn faces bring their own). The neck fades back into the body's paint.

A body built from drawings with full hair has its hair as the outer layer of the head (85% of the
hero's head was hair paint on a shell 2 to 5 cm thick, its folds lying inside each other). Taking
that off and putting a smooth head in its place was tried on 16 December and left a head with no
ears and a seam all round it; the body was drawn and built again without hair instead. See docs/hair.md.

Reads   public/assets/armour/set_<name>.glb as built (kept the first time at evolution-3d/bodies/set_<name>_painted.glb, not in git)
Writes  public/assets/armour/set_<name>.glb (repainted)
        public/assets/hero/hair/<name>.json
        scratch/hair/<name>_*.png, <name>_report.json
"""
import json
import math
import os
import random
import shutil
import struct
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))

CLUMPS = 120          # how many clumps of hair
SEGMENTS = 5          # lengths along a clump
SCALP_IN = 0.006      # how far under the scalp a clump starts
HAIR_DARK = 0.42      # paint darker than this (brightness, as drawn) on the head is hair
NECK_FROM, NECK_TO = 1.22, 1.26  # metres up: under NECK_FROM the body keeps its paint; over NECK_TO the head's is new


def log(*a):
    print('HAIR', *a, flush=True)


def args():
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument('--name', default='hero_clean')
    p.add_argument('--seed', type=int, default=7)
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    return p.parse_args(argv)


def glb_extras(path):
    """The extras of a GLB's first mesh, read from its JSON without Blender."""
    with open(path, 'rb') as f:
        data = f.read()
    n = struct.unpack_from('<I', data, 12)[0]
    j = json.loads(data[20:20 + n])
    return (j.get('meshes') or [{}])[0].get('extras') or {}


def load_rgb(path):
    im = bpy.data.images.load(path)
    w, h = im.size
    a = np.array(im.pixels[:], np.float32).reshape(h, w, 4)[::-1, :, :3].copy()
    bpy.data.images.remove(im)
    return a


def lum(c):
    return c @ np.array([0.3, 0.59, 0.11], np.float32)


def srgb_to_linear(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def main():
    o = args()
    rnd = random.Random(o.seed)
    name = o.name
    live = os.path.join(ROOT, 'public/assets/armour', f'set_{name}.glb')
    painted = os.path.join(ROOT, 'evolution-3d/bodies', f'set_{name}_painted.glb')
    if not os.path.exists(painted):
        if glb_extras(live).get('hair_built'):
            sys.exit(f'hair: {live} already has its hair built and the painted body is missing; rebuild it with build_tier.py')
        os.makedirs(os.path.dirname(painted), exist_ok=True)
        shutil.copyfile(live, painted)
        log('kept the body as built at', painted)
    face = json.load(open(os.path.join(ROOT, 'public/assets/hero/face', f'{name}.json')))
    out_dir = os.path.join(ROOT, 'scratch', 'hair')
    os.makedirs(out_dir, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=painted)
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    body = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    me = body.data
    nv = len(me.vertices)
    co = np.empty(nv * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3).astype(np.float64)
    head_group = body.vertex_groups['mixamorig:Head'].index
    head_w = np.zeros(nv)
    for v in me.vertices:
        for g in v.groups:
            if g.group == head_group:
                head_w[v.index] = g.weight

    # ----- The face's numbers, in Blender's frame (z up, the face toward -y) -----
    win = face['window']
    size = win['x1'] - win['x0']
    eye_z = win['y1'] - np.mean([e[1] for e in face['eyes']]) * size
    brow_z = eye_z + 0.034          # over the drawn brows
    hairline_z = eye_z + 0.085      # where the forehead ends and the scalp begins, in front
    skin_srgb = np.array(face['report']['skin']['sheet'], np.float32)

    # ----- Paint under each point -----
    img = next(n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE')
    tw, th = img.size
    tex = np.empty(tw * th * 4, np.float32)
    img.pixels.foreach_get(tex)
    tex = tex.reshape(th, tw, 4)  # bottom row first, as UVs count
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    loop_v = np.empty(len(me.loops), np.int64)
    me.loops.foreach_get('vertex_index', loop_v)
    px = np.clip((uv * [tw, th]).astype(int), 0, [tw - 1, th - 1])
    loop_col = tex[px[:, 1], px[:, 0], :3]
    vcol = np.zeros((nv, 3))
    cnt = np.zeros(nv)
    np.add.at(vcol, loop_v, loop_col)
    np.add.at(cnt, loop_v, 1)
    vcol /= np.maximum(cnt, 1)[:, None]
    # (An 8-bit image's pixels come as drawn, in sRGB.)
    vl = lum(vcol)

    on_head = (head_w > 0.5) & (co[:, 2] > NECK_FROM)
    neck_group = body.vertex_groups['mixamorig:Neck'].index
    neck_w = np.array([sum(g.weight for g in v.groups if g.group == neck_group) for v in me.vertices])

    # ----- The scalp: the head's points painted as the hair's cap, above the ears -----
    # Not the face: what lies inside the drawn faces' oval, in front, is brows and eyes, not scalp.
    m = face['mask']
    fu = (co[:, 0] - win['x0']) / size
    fv = (win['y1'] - co[:, 2]) / size
    in_face = (np.hypot((fu - m['cx']) / (m['rx'] * 1.15), (fv - m['cy']) / m['ry']) < 1.0) & (co[:, 1] < np.median(co[on_head, 1]) - 0.03)
    scalp_pts = on_head & (vl < HAIR_DARK) & (co[:, 2] > eye_z - 0.03) & ~(in_face & (co[:, 2] < brow_z + 0.02))
    hp = co[scalp_pts]
    X, Y, Z = hp[:, 0], hp[:, 1], hp[:, 2]
    M = np.stack([X * X, Y * Y, Z * Z, X, Y, Z], 1)
    A, B, C, D, E, F = np.linalg.lstsq(M, np.ones(len(hp)), rcond=None)[0]
    centre = np.array([0.0, -E / (2 * B), -F / (2 * C)])
    g = 1 + A * (D / (2 * A)) ** 2 + B * centre[1] ** 2 + C * centre[2] ** 2
    axes = np.sqrt(g / np.array([A, B, C]))
    dv = hp - centre
    r = np.linalg.norm(dv, axis=1)
    d = dv / r[:, None]
    ell = 1 / np.sqrt(((d / axes) ** 2).sum(-1))
    # So that a lock's root sits just inside the skin wherever the cap is: nine in ten cap points outside it.
    k = float(np.percentile(r / ell, 10))
    front = (np.abs(hp[:, 0]) < 0.05) & (hp[:, 1] < centre[1] - 0.05)
    back = (np.abs(hp[:, 0]) < 0.05) & (hp[:, 1] > centre[1] + 0.05)
    hairline_z = float(np.percentile(hp[front, 2], 3)) if front.sum() > 5 else eye_z + 0.085
    NAPE_Z = float(np.percentile(hp[back, 2], 3)) if back.sum() > 5 else 1.31
    fit = float(np.abs(r / ell - 1).mean())
    log(f'scalp: {scalp_pts.sum()} points; ellipsoid centre {centre.round(3)}, axes {axes.round(3)}, scaled {k:.3f}; '
        f'points lie {fit * 100:.1f}% off it on average; hairline {hairline_z:.3f} m, nape {NAPE_Z:.3f} m')
    face_zone = on_head & in_face
    drop = scalp_pts  # (painted as scalp)

    # ----- Repaint the head -----
    hair_px = load_rgb(os.path.join(ROOT, 'public/assets/reference', name, 'face/expressions.jpg'))
    hl = lum(hair_px)
    dark = hair_px[(hl < 0.4) & (hl > 0.03)]
    tones = np.array([np.percentile(dark, q, axis=0) for q in (15, 45, 80)], np.float32)  # root, middle, tip (sRGB)
    log('hair colours (sRGB):', tones.round(3).tolist())
    scalp_lin = tones[0] * 0.92
    skin_lin = skin_srgb
    skin_l = float(lum(skin_srgb))

    tris = [p for p in me.polygons]
    loop_uv = uv
    painted_px = np.zeros((th, tw), bool)
    new_tex = tex.copy()
    vpaint = drop
    for poly in tris:
        vs = [me.loops[li].vertex_index for li in poly.loop_indices]
        z = co[vs, 2]
        if z.max() < NECK_FROM or (head_w[vs] + neck_w[vs]).max() < 0.5:
            continue
        L = list(poly.loop_indices)
        for a, b, c in [(L[0], L[i], L[i + 1]) for i in range(1, len(L) - 1)]:
            P = loop_uv[[a, b, c]] * [tw, th]
            x0, y0 = np.floor(P.min(0)).astype(int)
            x1, y1 = np.ceil(P.max(0)).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0)
            x1, y1 = min(x1, tw - 1), min(y1, th - 1)
            if x1 < x0 or y1 < y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            v0, v1 = P[1] - P[0], P[2] - P[0]
            den = v0[0] * v1[1] - v1[0] * v0[1]
            if abs(den) < 1e-12:
                continue
            qx, qy = gx - P[0][0], gy - P[0][1]
            wb = (qx * v1[1] - v1[0] * qy) / den
            wc = (v0[0] * qy - qx * v0[1]) / den
            wa = 1 - wb - wc
            inside = (wa >= -0.02) & (wb >= -0.02) & (wc >= -0.02)
            if not inside.any():
                continue
            ia = [loop_v[a], loop_v[b], loop_v[c]]
            pz = wa * co[ia[0], 2] + wb * co[ia[1], 2] + wc * co[ia[2], 2]
            hw = wa * vpaint[ia[0]] + wb * vpaint[ia[1]] + wc * vpaint[ia[2]]
            old = tex[y0:y1 + 1, x0:x1 + 1, :3]
            ol = lum(old)
            # Skin: the drawn face's colour, keeping a little of the old light and dark, and its ink.
            shade = np.clip(ol / skin_l, 0.86, 1.03) ** 0.5
            skin_new = skin_lin * shade[..., None]
            # The ears and neck keep their ink; the face is the drawn faces' business.
            fz = wa * face_zone[ia[0]] + wb * face_zone[ia[1]] + wc * face_zone[ia[2]]
            ink = ((ol < 0.3) & (fz < 0.5))[..., None]
            skin_new = np.where(ink, skin_new * 0.6, skin_new)
            new = np.where((hw > 0.5)[..., None], scalp_lin, skin_new)
            fade = np.clip((pz - NECK_FROM) / (NECK_TO - NECK_FROM), 0, 1)[..., None]
            new = old * (1 - fade) + new * fade
            sel = inside
            block = new_tex[y0:y1 + 1, x0:x1 + 1, :3]
            block[sel] = new[sel]
            painted_px[y0:y1 + 1, x0:x1 + 1] |= sel
    # Bleed two texels past each painted edge, so a seam does not show the old paint.
    for _ in range(2):
        grown = painted_px.copy()
        acc = np.zeros_like(new_tex[..., :3])
        n = np.zeros(painted_px.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            src = np.roll(np.roll(painted_px, dy, 0), dx, 1)
            acc += np.roll(np.roll(new_tex[..., :3], dy, 0), dx, 1) * src[..., None]
            n += src
        edge = ~painted_px & (n > 0)
        new_tex[edge, :3] = acc[edge] / n[edge][:, None]
        grown |= edge
        painted_px = grown
    img.pixels.foreach_set(new_tex.ravel())
    img.update()
    img.pack()
    log(f'paint: {painted_px.mean() * 100:.1f}% of the texture repainted')

    # ----- The scalp, for the game to grow hair on (src/game/hero/heroHair.ts) -----
    # In the game's frame: x the same, y up (Blender's z), z forward (Blender's -y).
    def game(v):
        return [round(float(v[0]), 5), round(float(v[2]), 5), round(float(-v[1]), 5)]
    tones_hair = tones.round(4).tolist()
    scalp = {
        'body': name,
        'centre': game(centre),
        'axes': [round(float(axes[0] * k), 5), round(float(axes[2] * k), 5), round(float(axes[1] * k), 5)],
        'brow': round(float(brow_z), 5),
        'hairline': round(float(hairline_z), 5),
        'nape': round(float(NAPE_Z), 5),
        'colours': tones_hair,
    }
    hair_dir = os.path.join(ROOT, 'public/assets/hero/hair')
    os.makedirs(hair_dir, exist_ok=True)
    json.dump(scalp, open(os.path.join(hair_dir, f'{name}.json'), 'w'), indent=2)
    report = {
        'scalp_points': int(scalp_pts.sum()),
        'scalp_fit': round(fit, 4),
        'texture_repainted': round(float(painted_px.mean()), 3),
        'scalp': scalp,
    }
    json.dump(report, open(os.path.join(out_dir, f'{name}_report.json'), 'w'), indent=2)
    log('report', json.dumps(report))

    # ----- Export -----
    body['hair_built'] = 1
    body.data['hair_built'] = 1
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(filepath=live, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=False, export_animations=False, export_extras=True,
                              export_image_format='JPEG', export_jpeg_quality=90)
    log('body ->', live, f'{os.path.getsize(live) / 1e6:.1f} MB')
    # ----- Pictures -----
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'TEXTURE'
    sc.display.shading.show_cavity = False
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x = sc.render.resolution_y = 640
    cam_d = bpy.data.cameras.new('c')
    cam_d.type = 'ORTHO'
    cam_d.ortho_scale = 0.5
    cam = bpy.data.objects.new('c', cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    target = Vector((0, float(centre[1]), 1.42))
    for label, yaw in (('front', 0), ('quarter', 35), ('side', 90), ('back', 180), ('other_side', 270)):
        a = math.radians(yaw)
        cam.location = target + Vector((math.sin(a) * 3, -math.cos(a) * 3, 0.15))
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out_dir, f'{name}_{label}.png')
        bpy.ops.render.render(write_still=True)
    log('pictures ->', out_dir)


main()
