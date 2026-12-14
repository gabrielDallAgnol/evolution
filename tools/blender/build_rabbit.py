"""
Build public/assets/creatures/horned_rabbit.glb from the generated shape and the four drawings.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
      --python tools/blender/build_rabbit.py

  rabbit_body   skinned, one 1024 texture painted from the drawings
  rabbit_eyes   skinned to the head, coloured by vertex, with a shape key for each expression
  bones         see BONES. They are moved by code (src/game/rabbit.ts); there are no clips.
The generator makes the painted fur into crumbs on the surface: they are smoothed away, and the
paint carries the fur. It is built at the generator's own scale and brought to size at the end.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import DEFAULT_PROJECT, REPO_ROOT, clear_scene, ensure_dir, log, tri_count  # noqa: E402

RAW = os.path.join(DEFAULT_PROJECT, 'raw')
SHAPE = os.path.join(RAW, 'horned_rabbit_shape_white.glb')
ART = os.path.join(REPO_ROOT, 'public', 'assets', 'reference', 'horned_rabbit')
OUT = os.path.join(REPO_ROOT, 'public', 'assets', 'creatures', 'horned_rabbit.glb')
HEIGHT = 0.56          # metres, to the tips of the ears: a little bigger than a hare
TRIANGLES = 7000
ATLAS = 1024

# Where the joints are: (across, along with the nose at -1, up), read off the side drawing at the
# generator's scale. Those with a side are made twice.
BONES = [
    # name, parent, head, tail, has a side
    ('hips', None, (0, 0.53, -0.24), (0, 0.18, -0.12), False),
    ('chest', 'hips', (0, 0.18, -0.12), (0, -0.28, -0.06), False),
    ('neck', 'chest', (0, -0.28, -0.06), (0, -0.36, 0.17), False),
    ('head', 'neck', (0, -0.36, 0.17), (0, -0.80, 0.14), False),
    ('tail', 'hips', (0, 0.78, -0.42), (0, 0.98, -0.40), False),
    ('ear', 'head', (0.15, -0.41, 0.40), (0.33, -0.29, 0.68), True),
    ('ear_tip', 'ear', (0.33, -0.29, 0.68), (0.43, -0.16, 0.96), True),
    ('arm', 'chest', (0.17, -0.20, -0.42), (0.17, -0.27, -0.72), True),
    ('hand', 'arm', (0.17, -0.27, -0.72), (0.17, -0.38, -0.95), True),
    ('thigh', 'hips', (0.30, 0.50, -0.38), (0.33, 0.33, -0.64), True),
    ('shin', 'thigh', (0.33, 0.33, -0.64), (0.33, 0.69, -0.77), True),
    ('foot', 'shin', (0.33, 0.69, -0.77), (0.33, 0.26, -0.95), True),
]

# The eyes are their own mesh, so the drawn ones are painted over with the fur round them:
# (drawing, middle across and down, half width and height), in pixels of the 1024 drawings.
DRAWN_EYES = [('left', 261, 440, 40, 36), ('right', 763, 440, 40, 36), ('front', 446, 440, 23, 33), ('front', 576, 440, 23, 33)]


def activate(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def coords(o):
    co = np.empty(len(o.data.vertices) * 3, np.float64)
    o.data.vertices.foreach_get('co', co)
    return co.reshape(-1, 3)


def modify(o, kind, **settings):
    m = o.modifiers.new(kind, kind)
    for k, value in settings.items():
        setattr(m, k, value)
    bpy.ops.object.modifier_apply(modifier=m.name)


def pieces(bm):
    seen, out = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        seen.add(v)
        stack, comp = [v], []
        while stack:
            a = stack.pop()
            comp.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        out.append(comp)
    return sorted(out, key=len, reverse=True)


# ---------------------------------------------------------------------------------- the body
def build_body():
    bpy.ops.import_scene.gltf(filepath=SHAPE)
    o = next(x for x in bpy.data.objects if x.type == 'MESH')
    activate(o)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for other in [x for x in bpy.data.objects if x is not o]:
        bpy.data.objects.remove(other)

    def keep_largest():
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        loose = [v for comp in pieces(bm)[1:] for v in comp]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bm.to_mesh(o.data)
        bm.free()
        return len(loose)

    crumbs = keep_largest()
    modify(o, 'REMESH', mode='VOXEL', voxel_size=0.0115)
    keep_largest()
    # Smoothed hard where fur was modelled, and hardly at all on the face, the ears, the horn and the paws.
    co = coords(o)
    x, y, z = np.abs(co[:, 0]), co[:, 1], co[:, 2]
    ease = lambda a, lo, hi: np.clip((a - lo) / (hi - lo), 0, 1)
    face = ease(z, 0.02, 0.14) * ease(-y, 0.34, 0.46)
    high = ease(z, 0.36, 0.44)
    paws = ease(-z, 0.64, 0.74)
    fur = 1 - np.maximum.reduce([face, high, paws])
    group = o.vertex_groups.new(name='fur')
    for i, w in enumerate(fur):
        group.add([i], float(w), 'REPLACE')
    modify(o, 'SMOOTH', factor=0.5, iterations=34, vertex_group='fur')
    modify(o, 'SMOOTH', factor=0.5, iterations=3)
    modify(o, 'DECIMATE', decimate_type='COLLAPSE', ratio=TRIANGLES / tri_count(o))
    o.vertex_groups.clear()
    for a in [a.name for a in o.data.attributes if a.name.startswith('UV')]:
        o.data.attributes.remove(o.data.attributes[a])
    o.data.shade_smooth()
    o.name = o.data.name = 'rabbit_body'
    log(f'shape: {crumbs} loose points dropped, {tri_count(o)} triangles')
    return o


# ---------------------------------------------------------------------------------- the paint
def spread(a, known, rounds):
    """Colour run outwards from where it is known into where it is not."""
    a, known = a.copy(), known.copy()
    for _ in range(rounds):
        if known.all():
            break
        total, count = np.zeros_like(a), np.zeros(known.shape, np.float32)
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k = np.roll(known, step, axis)
            total += np.roll(a, step, axis) * k[..., None]
            count += k
        new = ~known & (count > 0)
        a[new] = total[new] / count[new][:, None]
        known |= new
    return a


def drawing(name):
    im = bpy.data.images.load(os.path.join(ART, name + '.png'))
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)[::-1, :, :3].copy()
    # The white round it, and not the white inside.
    white = a.min(2) > 0.93
    out = np.zeros_like(white)
    out[0], out[-1], out[:, 0], out[:, -1] = True, True, True, True
    while True:
        near = (np.roll(out, 1, 0) | np.roll(out, -1, 0) | np.roll(out, 1, 1) | np.roll(out, -1, 1)) & white & ~out
        if not near.any():
            break
        out |= near
    ys, xs = np.nonzero(~out)
    box = (xs.min(), xs.max() + 1, ys.min(), ys.max() + 1)
    yy, xx = np.mgrid[0:h, 0:w]
    for view, cx, cy, rx, ry in DRAWN_EYES:
        if view != name:
            continue
        hole = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 < 1
        a = spread(a, ~hole, 60)
        for _ in range(60):
            soft = (np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 4
            a[hole] = soft[hole]
    # Where one limb is drawn in front of another there is an ink line, which would land on whatever is
    # behind and smear down it. They are taken out, but for the face and the toes (and half left at the side).
    wide = a
    for pick in (np.maximum, np.minimum):
        for _ in range(5):
            for axis in (0, 1):
                wide = pick(pick(np.roll(wide, 1, axis), np.roll(wide, -1, axis)), wide)
    ink = np.clip((wide.min(2) - a.min(2) - 0.10) / 0.12, 0, 1)
    keep = (yy < 575) if name == 'front' else (yy < 575) & ((xx < 420) if name == 'left' else (xx > 604)) if name in ('left', 'right') else yy < 0
    ink[keep | (yy > 832)] = 0
    a = a + (wide - a) * (ink * (0.55 if name in ('left', 'right') else 1))[..., None]
    # The ink round the edge is dropped (the game draws its own) and the colour inside it grown out.
    inside = ~out
    for _ in range(7):
        inside &= np.roll(inside, 1, 0) & np.roll(inside, -1, 0) & np.roll(inside, 1, 1) & np.roll(inside, -1, 1)
    return spread(a, inside, 60), box


VIEWS = {   # which way the viewer stands, and which way across the picture runs
    'front': ((0, -1, 0), (1, 0, 0)), 'back': ((0, 1, 0), (-1, 0, 0)),
    'left': ((1, 0, 0), (0, 1, 0)), 'right': ((-1, 0, 0), (0, -1, 0)),
}


def paint(o):
    activate(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
    bpy.ops.object.mode_set(mode='OBJECT')
    me = o.data
    co = coords(o)
    normals = np.array([v.normal[:] for v in me.vertices])
    tree = BVHTree.FromPolygons([Vector(c) for c in co], [tuple(p.vertices) for p in me.polygons])
    lo, hi = co.min(0), co.max(0)

    views = []
    for name, (to, across) in VIEWS.items():
        px, box = drawing(name)
        along = co @ np.array(across, float)
        views.append((px, box, np.array(to, float), np.array(across, float), along.min(), along.max()))

    def look(p, n):
        """Colour of points of the surface, and how well the drawings see them (0..1)."""
        colour, weight, best = np.zeros((len(p), 3)), np.zeros(len(p)), np.zeros(len(p))
        for px, (x0, x1, y0, y1), to, across, a0, a1 in views:
            facing = np.clip(n @ to, 0, 1)
            cam = Vector(to)
            for i in np.nonzero(facing > 0.2)[0]:
                if tree.ray_cast(Vector(p[i] + n[i] * 0.012), cam)[0] is not None:
                    facing[i] = 0
            u = np.clip(x0 + (p @ across - a0) / (a1 - a0) * (x1 - x0), 0, 1022.9)
            v = np.clip(y0 + (hi[2] - p[:, 2]) / (hi[2] - lo[2]) * (y1 - y0), 0, 1022.9)
            i, j = u.astype(int), v.astype(int)
            fu, fv = (u - i)[:, None], (v - j)[:, None]
            c = (px[j, i] * (1 - fu) + px[j, i + 1] * fu) * (1 - fv) + (px[j + 1, i] * (1 - fu) + px[j + 1, i + 1] * fu) * fv
            w = facing ** 5
            colour += c * w[:, None]
            weight += w
            best = np.maximum(best, facing)
        return colour / np.maximum(weight, 1e-9)[:, None], np.clip((best - 0.32) / 0.2, 0, 1)

    # At the vertices first: what no drawing sees (the back from above, the belly) takes the colour round it.
    vcol, seen = look(co, normals)
    edges = np.array([e.vertices[:] for e in me.edges])
    known = seen > 0.5
    start = known.copy()
    for k in range(400):
        total, count = np.zeros_like(vcol), np.zeros(len(co))
        for a, b in ((0, 1), (1, 0)):
            ok = known[edges[:, a]]
            np.add.at(total, edges[ok, b], vcol[edges[ok, a]])
            np.add.at(count, edges[ok, b], 1)
        new = ~start & (count > 0)
        vcol[new] = total[new] / count[new][:, None]
        known |= count > 0
        if known.all() and k > 60:
            break

    # Then every texel.
    me.calc_loop_triangles()
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2) * ATLAS
    at, where, how = [], [], []
    for t in me.loop_triangles:
        a, b, c = (uv[l] for l in t.loops)
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9:
            continue
        x0, y0 = np.maximum(np.floor(np.min([a, b, c], 0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(np.max([a, b, c], 0)).astype(int) + 1, ATLAS - 1)
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        la = ((b[1] - c[1]) * (gx + 0.5 - c[0]) + (c[0] - b[0]) * (gy + 0.5 - c[1])) / d
        lb = ((c[1] - a[1]) * (gx + 0.5 - c[0]) + (a[0] - c[0]) * (gy + 0.5 - c[1])) / d
        bary = np.stack([la, lb, 1 - la - lb], -1)
        ok = bary.min(-1) > -0.02
        if not ok.any():
            continue
        at.append(np.stack([gy[ok], gx[ok]], -1))
        where.append(np.clip(bary[ok], 0, 1))
        how.append(np.tile(t.vertices[:], (int(ok.sum()), 1)))
    at, where, how = np.concatenate(at), np.concatenate(where), np.concatenate(how)
    where /= where.sum(1, keepdims=True)
    mix = lambda values: (values[how] * where[..., None]).sum(1)
    n = mix(normals)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    drawn, sure = look(mix(co), n)
    atlas = np.zeros((ATLAS, ATLAS, 3))
    filled = np.zeros((ATLAS, ATLAS), bool)
    atlas[at[:, 0], at[:, 1]] = drawn * sure[:, None] + mix(vcol) * (1 - sure[:, None])
    filled[at[:, 0], at[:, 1]] = True
    atlas = spread(atlas, filled, 12)
    atlas[~filled & (atlas.sum(2) == 0)] = vcol.mean(0)
    log(f'paint: {100 * sure.mean():.0f}% of the surface straight from the drawings, the rest from the colour round it')

    im = bpy.data.images.new('horned_rabbit', ATLAS, ATLAS)
    im.pixels.foreach_set(np.dstack([atlas, np.ones((ATLAS, ATLAS))]).astype(np.float32).ravel())
    im.pack()
    m = bpy.data.materials.new('rabbit_body')
    m.use_nodes = True
    tex = m.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = im
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 1
    m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    me.materials.clear()
    me.materials.append(m)


# ---------------------------------------------------------------------------------- the eyes
EYE = dict(y=-0.712, z=0.183, across=0.066, up=0.074)
INK, BROWN, BLACK, WHITE = (0.020, 0.011, 0.008), (0.125, 0.050, 0.026), (0.008, 0.005, 0.004), (1, 1, 1)
EXPRESSIONS = ('blink', 'wide', 'happy', 'angry')
LIFT = 0.010


def eye_shape(kind, a, b):
    """Where a point of the unit disc goes: a toward the nose, b up."""
    if kind == 'blink':
        return 0.98 * a, -0.20 - 0.20 * (1 - a * a) + 0.11 * b
    if kind == 'wide':
        return 1.16 * a, 1.20 * b
    if kind == 'happy':
        return 1.0 * a, -0.30 + 0.62 * (1 - a * a) + 0.13 * b
    if kind == 'angry':       # a brow comes down over it, lowest toward the nose
        return a, min(b, 0.34 - 0.42 * a)
    return a, b


def build_eyes(body):
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    rings = [0, 0.3, 0.56, 0.6, 0.84, 0.88, 1.0]
    around = 28
    colours = [BLACK, BLACK, BROWN, BROWN, INK, INK]       # between one ring and the next
    verts, faces, paints, shapes = [], [], [], {k: [] for k in EXPRESSIONS}
    for side in (1, -1):
        hit, normal, _, _ = tree.ray_cast(Vector((side * 2, EYE['y'], EYE['z'])), Vector((-side, 0, 0)))
        if hit is None:
            sys.exit('[evolution] the eye misses the head')
        # The way the head faces there, evened out over the whole eye.
        normal = Vector()
        for k in range(16):
            t = math.tau * k / 16
            h = tree.ray_cast(Vector((side * 2, EYE['y'] + 0.07 * math.cos(t), EYE['z'] + 0.07 * math.sin(t))), Vector((-side, 0, 0)))
            if h[0] is not None:
                normal += h[1]
        normal.normalize()
        up = (Vector((0, 0, 1)) - normal * normal.z).normalized()
        nose = up.cross(normal) * (1 if up.cross(normal).y < 0 else -1)

        def lay(a, b, lift):
            p = hit + nose * (a * EYE['across']) + up * (b * EYE['up'])
            on = tree.ray_cast(p + normal * 0.3, -normal)
            return (on[0] if on[0] is not None else p) + normal * lift

        def disc(points, lift, fill):
            first = len(verts)
            for a, b in points:
                verts.append(lay(a, b, lift))
                for k in EXPRESSIONS:
                    shapes[k].append(lay(*eye_shape(k, a, b), lift))
            for f, c in fill:
                f = [first + i for i in f]
                flat = (verts[f[1]] - verts[f[0]]).cross(verts[f[2]] - verts[f[0]])
                faces.append(f if flat.dot(normal) > 0 else f[::-1])
                paints.append(c)

        points = [(0, 0)] + [(r * math.cos(math.tau * i / around), r * math.sin(math.tau * i / around)) for r in rings[1:] for i in range(around)]
        fill = []
        for r in range(len(rings) - 1):
            for i in range(around):
                j = (i + 1) % around
                if r == 0:
                    fill.append(([0, 1 + i, 1 + j], colours[0]))
                else:
                    a, b = 1 + (r - 1) * around, 1 + r * around
                    fill.append(([a + i, b + i, b + j, a + j], colours[r]))
        disc(points, LIFT, fill)
        # The light in it, up and toward the nose.
        n = 14
        disc([(0.24, 0.40)] + [(0.24 + 0.20 * math.cos(math.tau * i / n), 0.40 + 0.20 * math.sin(math.tau * i / n)) for i in range(n)],
             LIFT + 0.003, [([0, 1 + i, 1 + (i + 1) % n], WHITE) for i in range(n)])

    me = bpy.data.meshes.new('rabbit_eyes')
    me.from_pydata(verts, [], faces)
    layer = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for p, c in zip(me.polygons, paints):
        for l in p.loop_indices:
            layer.data[l].color = (*c, 1)
    me.shade_smooth()
    m = bpy.data.materials.new('rabbit_eyes')
    m.use_nodes = True
    node = m.node_tree.nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'Color'
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 1
    m.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    me.materials.append(m)
    o = bpy.data.objects.new('rabbit_eyes', me)
    bpy.context.scene.collection.objects.link(o)
    o.shape_key_add(name='Basis')
    least = 1.0
    for k in EXPRESSIONS:
        key = o.shape_key_add(name=k)
        key.value = 0
        for i, p in enumerate(shapes[k]):
            key.data[i].co = p
            # Half way there as well, since it passes through on the way.
            for q in (p, (Vector(p) + Vector(verts[i])) / 2):
                on, normal, _, _ = tree.find_nearest(q)
                least = min(least, (q - on).dot(normal))
    log(f'eyes: {tri_count(o)} triangles, {len(EXPRESSIONS)} expressions, nearest to the head {least / SCALE_BACK * 1000:.2f} mm')
    if least <= 0:
        sys.exit('[evolution] an expression sinks into the head')
    return o


# ---------------------------------------------------------------------------------- the bones
def build_bones(body, eyes):
    arm = bpy.data.armatures.new('rabbit')
    rig = bpy.data.objects.new('rabbit', arm)
    bpy.context.scene.collection.objects.link(rig)
    activate(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    sided = {b[0] for b in BONES if b[4]}
    for name, parent, head, tail, has_side in BONES:
        for suffix, s in ((('_l', 1), ('_r', -1)) if has_side else (('', 1),)):
            e = arm.edit_bones.new(name + suffix)
            e.head, e.tail = (head[0] * s, *head[1:]), (tail[0] * s, *tail[1:])
            if parent:
                e.parent = arm.edit_bones[parent + (suffix if parent in sided else '')]
    bpy.ops.object.mode_set(mode='OBJECT')
    activate(body)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')

    # What must not bend: the horn, the face and the skull are the head's alone.
    groups = {g.name: g.index for g in body.vertex_groups}
    names = {i: n for n, i in groups.items()}
    co = coords(body)
    side_of = lambda n: 1 if n.endswith('_l') else -1 if n.endswith('_r') else 0
    bare = 0
    for v in body.data.vertices:
        x, y, z = co[v.index]
        w = {names[g.group]: g.weight for g in v.groups if g.weight > 1e-4}
        # Nothing on one side follows a limb of the other.
        for n in list(w):
            s = side_of(n)
            if s and s * x < -0.02:
                del w[n]
        ear = abs(x) > 0.09 and z > 0.37 and y > -0.56
        if y < -0.50 and z > 0.0 and not ear:
            w = {'head': 1.0}
        elif not ear and z > 0.30:
            w = {'head': 1.0}
        elif ear:
            s = '_l' if x > 0 else '_r'
            on = min(1, max(0, (z - 0.37) / 0.10))
            tip = min(1, max(0, (z - 0.58) / 0.20))
            w = {'head': 1 - on, 'ear' + s: on * (1 - tip), 'ear_tip' + s: on * tip}
        else:
            for n in [n for n in w if n.startswith('ear')]:
                w['head'] = w.get('head', 0) + w.pop(n)
        top = sorted(w.items(), key=lambda p: -p[1])[:4]
        total = sum(k for _, k in top)
        if total <= 1e-6:
            bare += 1
            top, total = [('hips' if y > 0.1 else 'chest', 1)], 1
        for g in list(v.groups):
            body.vertex_groups[g.group].remove([v.index])
        for n, k in top:
            if k > 0:
                body.vertex_groups[n].add([v.index], k / total, 'REPLACE')
    log(f'bones: {len(arm.bones)}; {bare} points had no bone and were given the trunk')
    if bare > len(co) * 0.02:
        sys.exit('[evolution] the skinning failed')
    eyes.vertex_groups.new(name='head').add(range(len(eyes.data.vertices)), 1, 'REPLACE')
    eyes.parent = rig
    eyes.modifiers.new('Armature', 'ARMATURE').object = rig
    return rig


def report(body):
    bm = bmesh.new()
    bm.from_mesh(body.data)
    checks = [('one closed skin', len(pieces(bm)) == 1 and all(len(e.link_faces) == 2 for e in bm.edges)),
              ('triangles', tri_count(body) <= TRIANGLES * 1.05),
              ('four feet on the ground', None)]
    co = coords(body)
    low = co[:, 2].min()
    feet = [co[(np.sign(co[:, 0]) == s) & (co[:, 1] > 0.1 if back else co[:, 1] < 0)][:, 2].min() - low for s in (1, -1) for back in (0, 1)]
    checks[2] = (f'four feet on the ground (within {max(feet) / SCALE_BACK * 1000:.1f} mm)', max(feet) / SCALE_BACK < 0.008)
    bm.free()
    for what, ok in checks:
        log(f'{"ok  " if ok else "FAIL"} {what}')
    return all(ok for _, ok in checks)


SCALE_BACK = 1.0


def main():
    global SCALE_BACK
    for need in (SHAPE, os.path.join(ART, 'front.png')):
        if not os.path.isfile(need):
            sys.exit(f'[evolution] missing: {need}')
    clear_scene()
    body = build_body()
    co = coords(body)
    SCALE_BACK = (co[:, 2].max() - co[:, 2].min()) / HEIGHT
    paint(body)
    eyes = build_eyes(body)
    rig = build_bones(body, eyes)
    good = report(body)
    # To size, standing on the ground, with the middle of its feet over the pivot.
    s = 1 / SCALE_BACK
    to = Matrix.Scale(s, 4) @ Matrix.Translation((0, -0.10, -co[:, 2].min()))
    rig.matrix_world = to
    activate(rig)
    for o in (body, eyes):
        o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='SELECT')
    ensure_dir(os.path.dirname(OUT))
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                              export_morph=True, export_morph_normal=False, export_skins=True, export_image_format='JPEG', export_jpeg_quality=90)
    d = body.dimensions
    log(f'rabbit: {d.x:.3f} wide, {d.y:.3f} long, {d.z:.3f} high, body {tri_count(body)} + eyes {tri_count(eyes)} triangles; {os.path.getsize(OUT) // 1024} KB')
    if not good:
        sys.exit('[evolution] the report has a failure')


if __name__ == '__main__':
    main()
