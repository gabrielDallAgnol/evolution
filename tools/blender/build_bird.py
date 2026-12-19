"""
Build public/assets/creatures/bird.glb. How it is done is in _animal.py; this says what a woodland
songbird is. Its bones are moved by src/game/creatures/bird.ts.

The drawings show it twice: from the front and behind with its wings spread, and from the side with
them folded. The shape has them spread. `fold` is a shape of the same skin with the wings laid along
its sides, where the side drawings have them.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
      --python tools/blender/build_bird.py
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _animal import Animal, build, coords, ease  # noqa: E402

MIDDLE = -0.0132
SPAN = 0.95            # from the middle to the tip of a wing

BONES = [
    # name, parent, head, tail, has a side
    ('chest', None, (0, -0.05, -0.05), (0, -0.40, 0.05), False),
    ('head', 'chest', (0, -0.42, 0.10), (0, -0.85, 0.16), False),
    ('tail', 'chest', (0, 0.36, 0.00), (0, 0.95, -0.01), False),
    ('arm', 'chest', (0.23, -0.20, 0.10), (0.56, -0.26, 0.11), True),
    ('hand', 'arm', (0.56, -0.26, 0.11), (0.94, -0.40, 0.11), True),
    ('foot', 'chest', (0.11, -0.04, -0.34), (0.11, -0.12, -0.40), True),
]


def body_width(y):
    return np.interp(y, [-0.85, -0.65, -0.55, -0.45, -0.35, -0.15, 0.05, 0.15, 0.25, 0.35, 0.50], [0.03, 0.15, 0.19, 0.235, 0.262, 0.268, 0.24, 0.22, 0.19, 0.17, 0.14])


def along_wing(co):
    """0 where a wing leaves the body, 1 at its tip, and below 0 on the body itself."""
    x, y = np.abs(co[:, 0] - MIDDLE), co[:, 1]
    w = body_width(y)
    s = (x - w) / (SPAN - w)
    # (Not the tail, and not the flank under the wing.)
    return np.where((y < 0.34) & (y > -0.62) & (co[:, 2] > -0.12), s, -1.0)


def wing(co):
    return ease(along_wing(co), 0.0, 0.05)


def foot(co):
    x, y, z = np.abs(co[:, 0] - MIDDLE), co[:, 1], co[:, 2]
    return ease(-z, 0.352, 0.366) * ease(x, 0.055, 0.07) * ease(y, -0.20, -0.17) * ease(0.08 - y, 0, 0.03)


def prepare(o):
    """Under its wings the raw shape has slivers and flaps hanging. All that is further under the top of the wing than the wing is thick is brought up to it."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    me = o.data
    co = coords(o)
    tree = BVHTree.FromPolygons([Vector(c) for c in co], [tuple(p.vertices) for p in me.polygons])
    s = along_wing(co)
    moved = 0
    for i in np.nonzero(s > 0.06)[0]:
        top = tree.ray_cast(Vector((co[i, 0], co[i, 1], 1)), Vector((0, 0, -1)))[0]
        if top is None:
            continue
        thick = 0.065 - 0.035 * min(1, s[i])
        if co[i, 2] < top.z - thick:
            co[i, 2] = top.z - thick
            moved += 1
    me.vertices.foreach_set('co', co.ravel())
    me.update()
    print(f'[evolution] under the wings: {moved} points brought up', flush=True)


def keeps_shape(co):
    """The wings, the tail, the beak and the feet. The face is smoothed: its sockets are not where the eyes are drawn."""
    y, z = co[:, 1], co[:, 2]
    beak = ease(-y, 0.72, 0.76)
    return np.maximum.reduce([wing(co), ease(y, 0.42, 0.50), beak, ease(-z, 0.33, 0.35)])


def warp(view, co):
    """From the side the head is drawn further back than the shape has it."""
    if view in ('left', 'right'):
        off = np.interp(co[:, 1], [-0.863, -0.80, -0.72, -0.62, -0.50, -0.30], [0, 0.040, 0.070, 0.070, 0.045, 0]) * ease(co[:, 2], -0.15, 0.05)
        return (off if view == 'left' else -off), 0
    return 0, 0


def trusts(view, co):
    y, z = co[:, 1], co[:, 2]
    on = wing(co)
    if view in ('left', 'right'):
        # The folded wing drawn on its side is for neither the spread wing nor the flank under it.
        flank = ease(y, -0.40, -0.34) * ease(0.52 - y, 0, 0.05) * ease(z, -0.11, -0.07) * ease(0.19 - z, 0, 0.03)
        return (1 - on) * (1 - flank)
    # A wing is nearly flat, so only its edge is turned to these two: they are believed all the same.
    # (Behind, the fan of the tail is drawn over the belly.)
    body = np.ones(len(co)) if view == 'front' else ease(z, -0.10, -0.04)
    return body * (1 - on) + 2.4 * on


def dyes(co, colour):
    """The pale ring round each eye, and the feet."""
    ring = np.hypot(co[:, 1] - EYE['y'], co[:, 2] - EYE['z'])
    on = ease(0.062 - ring, 0, 0.007)[:, None]
    colour = colour * (1 - on) + np.array([0.90, 0.83, 0.70]) * on
    # The belly, which no drawing shows from below.
    under = ease(-co[:, 2] - np.interp(co[:, 1], [-0.5, -0.25, 0.05, 0.25, 0.42], [0.22, 0.31, 0.29, 0.17, 0.02]), 0, 0.05) * ease(co[:, 1], -0.36, -0.26) * ease(0.46 - co[:, 1], 0, 0.1)
    colour = colour * (1 - 0.85 * under[:, None]) + np.array([0.90, 0.85, 0.74]) * 0.85 * under[:, None]
    feet = foot(co)[:, None]
    return colour * (1 - feet) + np.array([0.50, 0.33, 0.28]) * feet


def skin_rule(x, y, z, w):
    p = np.array([[x, y, z]])
    side = '_l' if x > MIDDLE else '_r'
    on = float(foot(p)[0])
    if on > 0:
        return {'foot' + side: on, 'chest': 1 - on}
    s = float(along_wing(p)[0])
    if s > 0:
        arm = float(ease(s, 0.0, 0.14))
        hand = float(ease(s, 0.32, 0.62))
        return {'chest': 1 - arm, 'arm' + side: arm * (1 - hand), 'hand' + side: arm * hand}
    if y > 0.28:
        tail = float(ease(y, 0.28, 0.46))
        return {'chest': 1 - tail, 'tail': tail}
    head = float(ease(-y, 0.36, 0.56))
    return {'chest': 1 - head, 'head': head}


def morphs(co, normals):
    """`fold`: the wings laid along its sides, and the tail drawn together."""
    out = co.copy()
    side = np.where(co[:, 0] > MIDDLE, 1.0, -1.0)
    s = np.clip(along_wing(co), 0, 1)
    on = along_wing(co) > 0
    y = co[:, 1]
    # Front edge and back edge of the spread wing, this far out.
    lead = np.interp(s, [0, 0.12, 0.4, 0.85, 1], [-0.41, -0.47, -0.54, -0.55, -0.43])
    trail = np.interp(s, [0, 0.12, 0.4, 0.85, 1], [0.28, 0.26, 0.10, -0.21, -0.39])
    c = np.clip((y - lead) / (trail - lead), 0, 1)
    # Its root stays where it is and becomes the upper edge; the front edge goes round under, and the tip to the back.
    far = s ** 0.85
    to_y = (1 - far) * (-0.40 + 0.66 * c) + far * (0.50 + 0.05 * c)
    upper = np.interp(to_y, [-0.41, -0.1, 0.26, 0.55], [0.11, 0.12, 0.075, 0.045])
    lower = np.interp(to_y, [-0.41, -0.3, 0.1, 0.55], [0.05, -0.06, -0.065, 0.005])
    down = ease(s, 0, 0.35) * (1 - 0.9 * c)
    to_z = upper * (1 - down) + lower * down
    top = np.interp(to_y, [-0.45, -0.25, -0.05, 0.15, 0.35, 0.55], [0.33, 0.26, 0.22, 0.16, 0.11, 0.09])
    bottom = np.interp(to_y, [-0.45, -0.25, -0.05, 0.15, 0.35, 0.55], [-0.28, -0.35, -0.36, -0.30, -0.16, -0.04])
    middle, half = (top + bottom) / 2, (top - bottom) / 2
    width = body_width(to_y) * np.sqrt(np.clip(1 - ((to_z - middle) / half) ** 2, 0.12, 1))
    # (What was the top of the wing is the outside of it now.)
    to_x = MIDDLE + side * (width + (0.010 + 0.030 * (0.5 + 0.5 * normals[:, 2]) * (1 - 0.5 * s)) * (0.25 + 0.75 * down))
    k = ease(s, 0.0, 0.07)[:, None] * on[:, None]
    out = out * (1 - k) + np.stack([to_x, to_y, to_z], 1) * k
    tail = ease(co[:, 1], 0.42, 0.62) * (along_wing(co) <= 0)
    out[:, 0] = MIDDLE + (out[:, 0] - MIDDLE) * (1 - 0.5 * tail)
    return {'fold': out}


EYE = dict(y=-0.635, z=0.215, across=0.045, up=0.049, iris=(0.035, 0.018, 0.010), pupil=0.55)

if __name__ == '__main__':
    build(Animal(
        name='bird', part='bird',
        height=0.090,         # 21 cm from beak to tail, 22 across the wings
        triangles=7000,
        bones=BONES,
        drawn_eyes=[('left', 250, 420, 29, 29), ('right', 774, 420, 29, 29), ('front', 468, 410, 17, 23), ('front', 553, 410, 17, 23)],
        eye=EYE,
        keeps_shape=keeps_shape, keeps_ink=lambda view, across, down: down >= 0, skin_rule=skin_rule,
        trusts=trusts, warp=warp, dyes=dyes, prepare=prepare, morphs=morphs, apart=wing,
        grounded=False, middle=-0.05, level=-0.05, voxel=0.0095,
    ))
