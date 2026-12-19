"""
Build public/assets/creatures/boar.glb. How it is done is in _animal.py; this says what a boar is.
Its bones are moved by src/game/creatures/boar.ts.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
      --python tools/blender/build_boar.py [-- --eyes ember]
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _eyeball  # noqa: E402
from _animal import Animal, build, ease  # noqa: E402

BONES = [
    # name, parent, head, tail, has a side
    ('hips', None, (0, 0.68, 0.14), (0, 0.30, 0.13), False),
    ('chest', 'hips', (0, 0.30, 0.13), (0, -0.16, 0.18), False),
    ('neck', 'chest', (0, -0.16, 0.18), (0, -0.37, 0.22), False),
    ('head', 'neck', (0, -0.37, 0.22), (0, -0.97, -0.04), False),
    ('tail', 'hips', (0, 0.85, 0.27), (0, 0.965, 0.01), False),
    ('tail_tip', 'tail', (0, 0.965, 0.01), (0, 0.99, -0.31), False),
    ('ear', 'head', (0.19, -0.40, 0.36), (0.30, -0.36, 0.55), True),
    # Both pairs of legs have three lengths: the last stands on the hoof.
    ('arm', 'chest', (0.18, -0.14, 0.02), (0.18, 0.01, -0.22), True),
    ('fore', 'arm', (0.18, 0.01, -0.22), (0.18, -0.055, -0.48), True),
    ('hoof', 'fore', (0.18, -0.055, -0.48), (0.18, -0.13, -0.685), True),
    ('thigh', 'hips', (0.18, 0.74, 0.01), (0.19, 0.57, -0.22), True),
    ('shin', 'thigh', (0.19, 0.57, -0.22), (0.18, 0.865, -0.345), True),
    ('foot', 'shin', (0.18, 0.865, -0.345), (0.18, 0.775, -0.685), True),
]


def keeps_shape(co):
    """The face with its tusks, the ears, the hooves and the tail. The mane and the beard are smoothed."""
    x, y, z = np.abs(co[:, 0]), co[:, 1], co[:, 2]
    face = ease(-y, 0.50, 0.58) * ease(z, -0.20, -0.14)
    ears = ease(x, 0.17, 0.21) * ease(z, 0.30, 0.36) * ease(-y, 0.20, 0.26)
    return np.maximum.reduce([face, ears, ease(-z, 0.54, 0.60), ease(y, 0.88, 0.92) * ease(0.10 - x, 0, 0.03)])


def keeps_ink(view, across, down):
    """The face, and the hooves."""
    face = {'front': down < 545, 'left': across < 395, 'right': across > 629}.get(view, down < 0)
    return face | (down > 725)


# The shape is a little to one side.
MIDDLE = -0.0147


def along(table, v):
    """Read off a table of (place, value), straight between."""
    return np.interp(v, *zip(*table))


def warp(view, co):
    """The drawn head does not lie where the modelled one does. Measured on both, at the snout, the
    eye, the ears and the cheek, and spread over what lies between."""
    x, y, z = co[:, 0], co[:, 1], co[:, 2]
    if view in ('left', 'right'):
        head = along([(-0.975, 0), (-0.93, 0.054), (-0.85, 0.08), (-0.72, 0.100), (-0.59, 0.113), (-0.45, 0.097), (-0.40, 0.075), (-0.12, 0)], y)
        return (head if view == 'left' else -head), 0.018 * ease(-y, 0.45, 0.6) * ease(z, 0.05, 0.2)
    if view == 'front':
        up = along([(-0.04, 0), (0.196, 0.062), (0.533, 0.070), (0.668, 0)], z) * ease(-y, 0.15, 0.40)
        eyes = ease(0.12 - np.abs(z - 0.2), 0, 0.07) * ease(-y, 0.45, 0.6)
        return -(x - MIDDLE) * 0.16 * eyes, up
    return 0, 0


def trusts(view, co):
    """Where a drawing does not fit the shape, the colour round it is taken instead."""
    x, y, z = np.abs(co[:, 0] - MIDDLE), co[:, 1], co[:, 2]
    # Under the chin the drawn beard falls in stripes on a surface that has none.
    chin = ease(-z, 0.15, 0.20) * ease(z, -0.42, -0.36) * ease(-y, 0.16, 0.24) * ease(0.24 - x, 0, 0.05)
    if view in ('left', 'right'):
        # The end of the snout is drawn turned toward us from the side: there only the front is believed.
        snout = ease(-y, 0.83, 0.87)
        # The drawn ear is for the ear, and not for the mane behind it.
        ear = ease(0.205 - x, 0, 0.02) * ease(z, 0.28, 0.33) * ease(-y, 0.33, 0.38) * ease(y, -0.68, -0.62)
        return (1 - snout) * (1 - ear) * (1 - chin)
    if view == 'back':
        # The mane stands behind the rump in the drawing, and is not on it.
        return 1 - ease(z, 0.24, 0.30) * ease(y, 0.30, 0.36)
    return 1 - chin


# Each tusk, from its root to its point: (out from the middle, along, up, thickness).
TUSK = [(0.120, -0.775, -0.062, 0.050), (0.165, -0.768, -0.040, 0.052), (0.205, -0.757, 0.005, 0.047), (0.222, -0.742, 0.060, 0.038), (0.222, -0.727, 0.128, 0.028)]


def on_tusk(co):
    """How far along its tusk a point is (0 root, 1 tip), and how far outside of it, in its own thicknesses."""
    p = np.stack([np.abs(co[:, 0] - MIDDLE), co[:, 1], co[:, 2]], 1)
    best, where = np.full(len(p), 9.0), np.zeros(len(p))
    for k in range(len(TUSK) - 1):
        a, b = np.array(TUSK[k]), np.array(TUSK[k + 1])
        d = b[:3] - a[:3]
        t = np.clip((p - a[:3]) @ d / (d @ d), 0, 1)
        far = np.linalg.norm(p - (a[:3] + t[:, None] * d), axis=1) / (a[3] + (b[3] - a[3]) * t)
        near = far < best
        best[near], where[near] = far[near], (k + t[near]) / (len(TUSK) - 1)
    return where, best


def dyes(co, colour):
    """The tusks are painted by hand: ivory, worn darker at the root, with a dark line where they leave the lip."""
    where, far = on_tusk(co)
    tusk = ease(1.32 - far, 0, 0.12) * ease(where, 0.10, 0.17)
    ivory = np.array([0.83, 0.74, 0.55]) * (1 - 0.30 * (1 - ease(where, 0.15, 0.6)))[:, None] * np.array([1, 1, 1])
    root = np.exp(-((where - 0.135) / 0.05) ** 2) * ease(1.45 - far, 0, 0.15)
    colour = colour * (1 - tusk[:, None]) + ivory * tusk[:, None]
    return colour * (1 - 0.78 * root[:, None])


def detail(co):
    """The snout, the tusks, the sockets and the ears have the small shapes."""
    x, y, z = np.abs(co[:, 0] - MIDDLE), co[:, 1], co[:, 2]
    return np.maximum(ease(-y, 0.56, 0.66), ease(x, 0.17, 0.21) * ease(z, 0.30, 0.36) * ease(-y, 0.20, 0.26))


# How the eyes may be drawn. Colours are linear.
EYES = {
    # Amber, lit from below, with a narrow pupil: a glare.
    'ember': dict(white=(0.10, 0.035, 0.020), iris=(1.0, 0.36, 0.02), rim=(0.030, 0.010, 0.004), iris_size=33, pupil=10, slit=0.55, glow=0.9, glint=(9, 4, 5)),
    # Nearly black, with a thin ring of brown, as a real boar's: an animal, hard to read.
    'beast': dict(white=(0.16, 0.085, 0.055), iris=(0.42, 0.14, 0.03), rim=(0.012, 0.006, 0.004), iris_size=36, pupil=19, slit=1, glow=0.7, glint=(10, 4, 7)),
    # A small iris in a pale eye, as anime draws a furious one.
    'fury': dict(white=(0.80, 0.70, 0.52), iris=(0.72, 0.20, 0.015), rim=(0.035, 0.010, 0.004), iris_size=19, pupil=7, slit=1, glow=0.7, glint=(7, 5, 4)),
    # All one burning colour with hardly a pupil: no longer quite an animal.
    'demon': dict(white=(0.75, 0.045, 0.010), iris=(1.0, 0.12, 0.012), rim=(0.55, 0.030, 0.008), iris_size=30, pupil=5, slit=0.4, glow=1.0, glint=(9, 4, 4)),
}
CHOSEN = 'beast'


# ----- The mane, and the end of the tail: real tufts, that move -----
def tufts(body, a):
    import bpy
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    rng = np.random.default_rng(7)
    verts, faces, paints = [], [], []
    moves = {'bristle': [], 'flat': [], 'sway': []}
    weights = {}
    DARK, LIGHT = np.array((0.012, 0.0085, 0.0070)), np.array((0.075, 0.050, 0.036))

    def lock(root, back, up, length, width, bones, rise, sideways, stands=True):
        """One lock: a flat, curved blade, thick in the middle and pointed. `rise`: how it stands at rest, 0 flat .. 1 upright."""
        across = back.cross(up).normalized()
        segments, first = 5, len(verts)

        def shape(rise, stretch, swing):
            rows = []
            at = root - up * 0.035
            for k in range(segments + 1):
                t = k / segments
                tilt = math.radians(90 * rise) * (1 - 0.45 * t)         # it curls over toward its point
                way = (back * math.cos(tilt) + up * math.sin(tilt) + across * (swing * t + sideways * 0.5)).normalized()
                wide = width * (1 - t) ** 0.7 * (0.75 + 0.5 * math.sin(math.pi * min(1, t + 0.25)))
                over = way.cross(across).normalized()
                rows.append([at + across * wide, at + over * wide * 0.42, at - across * wide, at - over * wide * 0.42] if k < segments else [at] * 4)
                at = at + way * (length * stretch / segments)
            return [p for row in rows for p in row]
        rest = shape(rise, 1, 0)
        verts.extend(rest)
        moves['bristle'].extend(shape(min(0.92, rise + 0.44), 1.14, 0) if stands else rest)
        moves['flat'].extend(shape(rise * 0.35, 1.0, 0) if stands else rest)
        moves['sway'].extend(shape(rise, 1, 0.55) if stands else rest)
        tone = DARK + (LIGHT - DARK) * rng.uniform(0.0, 0.55)
        for k in range(segments):
            for i in range(4):
                j = (i + 1) % 4
                a0, b0 = first + k * 4, first + (k + 1) * 4
                faces.append((a0 + i, a0 + j, b0 + j, b0 + i))
                paints.append(tone * (0.65 + 0.75 * k / segments) * (1.35 if i in (0, 3) else 0.85))
        for bone, w in bones.items():
            weights.setdefault(bone, []).extend((i, w) for i in range(first, len(verts)))

    def held_by(y):
        """Which bones a place along the back moves with."""
        stops = [(-0.55, 'head'), (-0.40, 'head'), (-0.24, 'neck'), (-0.02, 'chest'), (0.40, 'chest')]
        for (y0, n0), (y1, n1) in zip(stops, stops[1:]):
            if y <= y1:
                k = min(1, max(0, (y - y0) / (y1 - y0)))
                return {n0: 1.0} if n0 == n1 else {n0: 1 - k, n1: k}
        return {'chest': 1.0}

    for row, (x, lift) in enumerate([(0.0, 1.0), (0.045, 0.82), (-0.045, 0.82), (0.085, 0.6), (-0.085, 0.6)]):
        count = 15 if row == 0 else 13 if row < 3 else 9
        for k in range(count):
            t = (k + (0.5 if row in (1, 2) else 0.0) + rng.uniform(-0.2, 0.2)) / count
            y = -0.50 + 0.80 * t if row < 3 else -0.36 + 0.50 * t
            hit, n, _, _ = tree.ray_cast(Vector((MIDDLE + x + rng.uniform(-0.01, 0.01), y, 2)), Vector((0, 0, -1)))
            if hit is None:
                continue
            behind, _, _, _ = tree.ray_cast(Vector((hit.x, y + 0.05, 2)), Vector((0, 0, -1)))
            back = ((behind - hit) if behind else Vector((0, 1, 0))).normalized()
            up = (n - back * n.dot(back)).normalized()
            full = math.sin(math.pi * min(1, 0.22 + 0.80 * (1 - t))) ** 0.6          # longest over the shoulders
            lock(hit, back, up, (0.10 + 0.105 * full) * lift * rng.uniform(0.9, 1.12), 0.036 * (0.8 + 0.4 * full), held_by(y), 0.36 * lift, x * 2 + rng.uniform(-0.15, 0.15))
    # The tail's brush.
    end = Vector((MIDDLE + 0.004, 0.972, -0.09))
    for k in range(7):
        turn = math.tau * k / 7
        side = Vector((math.cos(turn), math.sin(turn), 0))
        # Swelling out from the tail and drawn in again to one point.
        way = Vector((-0.02 * math.cos(turn), 0.10 - 0.02 * math.sin(turn), -1)).normalized()
        lock(end + side * 0.026 + Vector((0, 0, -0.012 * (k % 3))), way, (side - way * side.dot(way)).normalized(), 0.25 + 0.03 * (k % 2), 0.030, {'tail_tip': 1.0}, 0.06, 0, stands=False)

    me = bpy.data.meshes.new('boar_mane')
    me.from_pydata(verts, [], faces)
    layer = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for p, c in zip(me.polygons, paints):
        for l in p.loop_indices:
            layer.data[l].color = (*[float(v) for v in c], 1)
    me.shade_smooth()
    m = bpy.data.materials.new('boar_mane')
    m.use_nodes = True
    node = m.node_tree.nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'Color'
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 1
    m.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    me.materials.append(m)
    o = bpy.data.objects.new('boar_mane', me)
    bpy.context.scene.collection.objects.link(o)
    o.shape_key_add(name='Basis')
    for name, points in moves.items():
        key = o.shape_key_add(name=name)
        key.value = 0
        for i, p in enumerate(points):
            key.data[i].co = p
    print(f'[evolution] mane: {len(verts) // 24} locks, {len(faces) * 2} triangles', flush=True)
    return [(o, weights)]


def eyes(body, a):
    chosen = sys.argv[sys.argv.index('--eyes') + 1] if '--eyes' in sys.argv else CHOSEN
    return _eyeball.build(body, a, EYES[chosen])


def skin_rule(x, y, z, w):
    """The skull, snout and tusks are the head's alone; the ears and the tail follow nothing else."""
    s = '_l' if x > 0 else '_r'
    if abs(x) > 0.17 and z > 0.34 and -0.52 < y < -0.24:
        on = min(1, max(0, (z - 0.34) / 0.07))
        return {'head': 1 - on, 'ear' + s: on}
    for n in [n for n in w if n.startswith('ear')]:
        w['head'] = w.get('head', 0) + w.pop(n)
    if y > 0.86 and abs(x) < 0.085 and z < 0.31:
        on = min(1, max(0, (y - 0.86) / 0.05))
        tip = min(1, max(0, (0.08 - z) / 0.14))
        return {'hips': 1 - on, 'tail': on * (1 - tip), 'tail_tip': on * tip}
    for n in ('tail', 'tail_tip'):
        if n in w:
            w['hips'] = w.get('hips', 0) + w.pop(n)
    if y < -0.34:
        on = min(1, max(0, (-0.34 - y) / 0.14))
        w = {n: k * (1 - on) for n, k in w.items()}
        w['head'] = w.get('head', 0) + on
    return w


if __name__ == '__main__':
    build(Animal(
        name='boar', part='boar',
        height=0.92,          # to the top of the mane: the hero's waist
        triangles=12500,
        bones=BONES,
        drawn_eyes=[('left', 278, 425, 24, 13), ('right', 744, 425, 24, 13), ('front', 467, 420, 23, 17), ('front', 557, 420, 23, 17),
                    # and the drawn tusks, since those are painted by hand
                    ('left', 225, 516, 32, 42), ('right', 797, 516, 32, 42), ('front', 443, 487, 34, 52), ('front', 581, 487, 34, 52)],
        eye=dict(y=-0.712, z=0.200, radius=0.056, out=0.30, faces=(0.66, 0.73, 0.16), aim=18, left_deeper=0.004),
        keeps_shape=keeps_shape, keeps_ink=keeps_ink, trusts=trusts, skin_rule=skin_rule,
        warp=warp, dyes=dyes, strict=True, detail=detail, eyes=eyes, extras=tufts,
        middle=0.32, waist=(0.2, 0.5),
    ))
