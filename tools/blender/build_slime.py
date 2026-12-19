"""
Build public/assets/creatures/slime.glb from the generated shape (tools/image_to_3d.sh slime).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
      --python tools/blender/build_slime.py

The body has one plain colour and no painted texture, so the game can change its colour and make it
see-through. The eyes and mouth are a separate mesh, so they stay dark when it does.
  slime_body   material slime_body   pivot at the middle of the base, on the ground, facing +Z in the game
  slime_face   material slime_face   lies 3.5 mm in front of the body, with a shape key for each expression
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import DEFAULT_PROJECT, REPO_ROOT, clear_scene, ensure_dir, log, tri_count  # noqa: E402

SHAPE = os.path.join(DEFAULT_PROJECT, 'raw', 'slime_shape_white.glb')
OUT = os.path.join(REPO_ROOT, 'public', 'assets', 'creatures', 'slime.glb')
HEIGHT = 0.42        # metres: up to the hero's knee
TRIANGLES = 2400
BODY = (0.33, 0.64, 0.90, 1)    # linear
FACE = (0.045, 0.032, 0.032, 1)

# The face, read off the front drawing, in fractions of the drawing's body width: across from the
# middle, and up from the base.
EYE = dict(x=0.175, y=0.347, rx=0.041, ry=0.067, lean=math.radians(5))
MOUTH = dict(y=0.256, half=0.054, sag=0.019, thick=0.0065)


def material(name, colour):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = colour
    b.inputs['Roughness'].default_value = 1
    return m


def add_mesh(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(mat)
    me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def roundness(me):
    """Widest reach seen from a corner over widest reach seen square on: 1.00 is round, 1.41 a square."""
    def reach(deg):
        c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
        return max(abs(v.co.x * c + v.co.y * s) for v in me.vertices)
    return (reach(45) + reach(135)) / (reach(0) + reach(90))


def make_round(me):
    """Four straight-on drawings do not say whether the body is round, and the generator made it a
    rounded square. Keep its outline from the front and the side, and make every level an oval."""
    levels, around = 48, 72
    co = np.array([v.co for v in me.vertices])
    r, a = np.hypot(co[:, 0], co[:, 1]), np.arctan2(co[:, 1], co[:, 0]) % math.tau
    z = np.clip(co[:, 2] / co[:, 2].max() * (levels - 1), 0, levels - 1)
    zi, ai = np.rint(z).astype(int), (a / math.tau * around).astype(int) % around
    now = np.zeros((levels, around))
    np.maximum.at(now, (zi, ai), r)
    for axis, steps in ((1, 2), (0, 2)):      # even out the steps of the table
        for _ in range(steps):
            pad = np.pad(now, ((1, 1), (0, 0)), 'edge') if axis == 0 else np.pad(now, ((0, 0), (1, 1)), 'wrap')
            now = (pad[:-2] + 2 * pad[1:-1] + pad[2:]) / 4 if axis == 0 else (pad[:, :-2] + 2 * pad[:, 1:-1] + pad[:, 2:]) / 4
    q = around // 4
    side = (now[:, 0] + now[:, 2 * q]) / 2
    back, front = now[:, q], now[:, 3 * q]
    t = (np.arange(around) + 0.5) / around * math.tau
    deep = np.where(np.sin(t) > 0, back[:, None], front[:, None])
    oval = 1 / np.sqrt((np.cos(t) / side[:, None]) ** 2 + (np.sin(t) / deep) ** 2)
    scale = oval / np.maximum(now, 1e-6)
    z0 = np.minimum(z.astype(int), levels - 2)
    af = (a / math.tau * around - 0.5) % around
    a0, a1 = af.astype(int) % around, (af.astype(int) + 1) % around
    fz, fa = z - z0, af - af.astype(int)
    k = (1 - fz) * ((1 - fa) * scale[z0, a0] + fa * scale[z0, a1]) + fz * ((1 - fa) * scale[z0 + 1, a0] + fa * scale[z0 + 1, a1])
    co[:, 0] *= k
    co[:, 1] *= k
    me.vertices.foreach_set('co', co.ravel())
    me.update()


def build_body():
    bpy.ops.import_scene.gltf(filepath=SHAPE)
    o = next(x for x in bpy.data.objects if x.type == 'MESH')
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = o.data
    lo = [min(v.co[i] for v in me.vertices) for i in range(3)]
    hi = [max(v.co[i] for v in me.vertices) for i in range(3)]
    s = HEIGHT / (hi[2] - lo[2])
    for v in me.vertices:
        v.co = ((v.co.x - (lo[0] + hi[0]) / 2) * s, (v.co.y - (lo[1] + hi[1]) / 2) * s, (v.co.z - lo[2]) * s)

    def apply(kind, **settings):
        m = o.modifiers.new(kind, kind)
        for k, value in settings.items():
            setattr(m, k, value)
        bpy.ops.object.modifier_apply(modifier=m.name)

    generated = roundness(me)
    make_round(me)
    # An even skin first: the generated one is too fine for smoothing to reach anything.
    apply('REMESH', mode='VOXEL', voxel_size=0.010)
    apply('SMOOTH', factor=0.5, iterations=12)
    apply('DECIMATE', decimate_type='COLLAPSE', ratio=TRIANGLES / tri_count(o), use_symmetry=True, symmetry_axis='X')
    # Set it on the ground again, flat underneath.
    low = min(v.co.z for v in o.data.vertices)
    for v in o.data.vertices:
        v.co.z = max(0.0, v.co.z - low - 0.006)
    for old in list(o.data.attributes):
        if old.name.startswith('UV'):
            o.data.attributes.remove(old)
    o.data.materials.clear()
    o.data.materials.append(material('slime_body', BODY))
    o.data.shade_smooth()
    o.name = o.data.name = 'slime_body'
    return o, generated


def eye_shape(kind, side, a, b):
    """Where a point of the unit disc (a across, b up) goes in an eye, from the eye's middle."""
    lean = -side * EYE['lean']     # the tops lean towards each other
    x, z = EYE['rx'] * a, EYE['ry'] * b
    if kind == 'wide':
        x, z = x * 1.22, z * 1.25
    if kind in ('', 'wide', 'angry'):
        x, z = x * math.cos(lean) + z * math.sin(lean), -x * math.sin(lean) + z * math.cos(lean)
    if kind == 'angry':        # a brow comes down over it, lowest toward the nose
        z = min(z, 0.018 + 0.75 * side * x)
    if kind == 'blink':
        x, z = 0.046 * a, -0.010 - 0.013 * (1 - a * a) + 0.0075 * b
    if kind == 'happy':        # ^ ^
        x, z = 0.050 * a, -0.018 + 0.050 * (1 - a * a) + 0.0105 * b
    if kind == 'hurt':         # > <
        x, z = -side * (0.032 - 0.062 * abs(b)) + 0.0125 * a, 0.047 * b
    return x, z


def mouth_shape(kind, u):
    """Bottom and top of the mouth at u (-1..1 across), and how far across that is."""
    end = math.sqrt(max(0.0, 1 - u * u))
    thin = MOUTH['thick'] * math.sqrt(max(0.05, 1 - abs(u) ** 8))
    if kind == 'open':
        return 0.027 * u, -0.030 * end - 0.012, 0.022 * end - 0.012
    if kind == 'grin':
        return 0.056 * u, -0.052 * end + 0.004, 0.004 + thin
    half, sag = {'frown': (0.042, -0.018), 'small': (0.024, 0.004)}.get(kind, (MOUTH['half'], MOUTH['sag']))
    drop = {'frown': -0.018, 'small': -0.006}.get(kind, 0.0)
    mid = drop - sag * (1 - u * u)
    return half * u, mid - thin, mid + thin


# A face pulled into one of these looks about less, here and in the game.
STRONG = {'happy': 0.35, 'hurt': 0.35, 'angry': 0.35, 'open': 0.6}
# What each shape key changes: (eyes, mouth, across, up). The game mixes them (src/game/creatures/slime.ts).
KEYS = {
    'blink': ('blink', '', 0, 0), 'wide': ('wide', '', 0, 0), 'happy': ('happy', '', 0, 0),
    'hurt': ('hurt', '', 0, 0), 'angry': ('angry', '', 0, 0),
    'open': ('', 'open', 0, 0), 'grin': ('', 'grin', 0, 0), 'frown': ('', 'frown', 0, 0), 'small': ('', 'small', 0, 0),
    'look_side': ('', '', 0.042, 0), 'look_up': ('', '', 0, 0.024),
}
LIFT = 0.0035      # metres the face stands off the body


def build_face(body):
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    xs = [v.co.x for v in body.data.vertices]
    width = max(xs) - min(xs)
    rings, around, n = 5, 28, 20

    def lay(eyes, mouth, across, up):
        """Every point of the face, in one fixed order, laid on the body."""
        flat = []
        for side in (-1, 1):
            disc = [(0.0, 0.0)] + [(r / rings * math.cos(math.tau * i / around), r / rings * math.sin(math.tau * i / around))
                                   for r in range(1, rings + 1) for i in range(around)]
            for a, b in disc:
                x, z = eye_shape(eyes, side, a, b)
                flat.append((side * EYE['x'] + x + across, EYE['y'] + z + up))
        for i in range(n + 1):
            x, low, high = mouth_shape(mouth, -1 + 2 * i / n)
            flat += [(x + across * 0.8, MOUTH['y'] + low + up * 0.8), (x + across * 0.8, MOUTH['y'] + high + up * 0.8)]
        out = []
        for x, z in flat:
            hit, normal, _, _ = tree.ray_cast(Vector((x * width, -2, z * width)), Vector((0, 1, 0)))
            if hit is None:
                sys.exit(f'[evolution] the face misses the body at {x:.3f}, {z:.3f}')
            out.append(hit + normal * LIFT)
        return out

    faces, start = [], 0
    for _ in range(2):
        ring = lambda r, i: start + 1 + (r - 1) * around + i % around
        for i in range(around):
            faces.append((start, ring(1, i), ring(1, i + 1)))
            faces += [(ring(r, i), ring(r + 1, i), ring(r + 1, i + 1), ring(r, i + 1)) for r in range(1, rings)]
        start += 1 + rings * around
    faces += [(start + 2 * i, start + 2 * i + 2, start + 2 * i + 3, start + 2 * i + 1) for i in range(n)]

    rest = lay('', '', 0, 0)
    face = add_mesh('slime_face', rest, faces, material('slime_face', FACE))
    face.shape_key_add(name='Basis')
    shapes = {name: lay(*how) for name, how in KEYS.items()}
    for name, points in shapes.items():
        key = face.shape_key_add(name=name)
        key.value = 0
        for i, p in enumerate(points):
            key.data[i].co = p

    # Mixed as the game mixes them, no expression may sink into the body.
    looks = [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (0.7, 0.7), (-0.7, -0.7)]
    mixes = [(), ('blink', 'small'), ('wide', 'open'), ('happy', 'grin'), ('hurt', 'frown'), ('angry', 'frown')]
    least, where = 1.0, ''
    for mix in mixes:
        for side, up in looks:
            far = min([STRONG.get(k, 1) for k in mix], default=1)
            weights = [(k, 1) for k in mix] + [('look_side', side * far), ('look_up', up * far)]
            for i, p in enumerate(rest):
                q = p + sum(((shapes[k][i] - p) * w for k, w in weights), Vector())
                on, normal, _, _ = tree.find_nearest(q)
                gap = (q - on).dot(normal)
                if gap < least:
                    least, where = gap, f'{"+".join(mix) or "rest"} looking {side}, {up}'
    log(f'face: {len(KEYS)} expressions; nearest to the body {least * 1000:.2f} mm ({where})')
    if least < 0.0005:
        sys.exit('[evolution] an expression sinks into the body')
    return face


def main():
    if not os.path.isfile(SHAPE):
        sys.exit(f'[evolution] missing: {SHAPE} (run tools/image_to_3d.sh slime 1234 256 "front back left right")')
    clear_scene()
    body, generated = build_body()
    for o in [o for o in bpy.data.objects if o.type != 'MESH']:
        bpy.data.objects.remove(o)
    face = build_face(body)
    d = body.dimensions
    log(f'slime: {d.x:.3f} x {d.y:.3f} x {d.z:.3f} m, body {tri_count(body)} + face {tri_count(face)} triangles')
    log(f'roundness: {generated:.3f} as generated, {roundness(body.data):.3f} as built (1 is round)')
    if roundness(body.data) > 1.03:
        sys.exit('[evolution] the body is not round')
    ensure_dir(os.path.dirname(OUT))
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True,
                              export_morph=True, export_morph_normal=False, export_animations=False, export_texcoords=False)
    log(f'wrote {OUT} ({os.path.getsize(OUT) // 1024} KB)')


if __name__ == '__main__':
    main()
