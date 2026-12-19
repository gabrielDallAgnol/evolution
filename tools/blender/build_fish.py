"""
Build public/assets/creatures/fish.glb. How it is done is in _animal.py; this says what a river trout
is. Its bones are moved by src/game/creatures/fish.ts.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
      --python tools/blender/build_fish.py
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _animal import Animal, build, ease  # noqa: E402

# The shape is a little to one side.
MIDDLE = -0.0124

# One spine, from the snout to the end of the tail, and the two side fins.
BONES = [
    # name, parent, head, tail, has a side
    ('chest', None, (0, -0.15, -0.10), (0, -0.50, -0.10), False),
    ('head', 'chest', (0, -0.50, -0.10), (0, -0.97, -0.10), False),
    ('hips', 'chest', (0, -0.15, -0.10), (0, 0.22, -0.10), False),
    ('tail', 'hips', (0, 0.22, -0.10), (0, 0.58, -0.10), False),
    ('fluke', 'tail', (0, 0.58, -0.10), (0, 0.98, -0.10), False),
    ('fin', 'chest', (0.25, -0.49, -0.24), (0.41, -0.22, -0.36), True),
]


def half_width(y):
    """Of the body without its fins, where it is widest."""
    return np.interp(y, [-0.95, -0.85, -0.75, -0.65, -0.55, -0.45, -0.25, -0.05, 0.15, 0.35, 0.55, 0.75], [0.09, 0.16, 0.21, 0.24, 0.26, 0.27, 0.28, 0.26, 0.22, 0.17, 0.10, 0.04])


def side_fin(co):
    """0..1, how surely a point belongs to one of the side fins."""
    x, y, z = np.abs(co[:, 0] - MIDDLE), co[:, 1], co[:, 2]
    round_ = half_width(y) * np.sqrt(np.clip(1 - ((z + 0.12) / 0.36) ** 2, 0.05, 1))
    return ease(x - round_, 0.012, 0.035) * ease(y, -0.54, -0.50) * ease(-0.12 - y, 0, 0.03) * ease(-0.16 - z, 0, 0.03)


def blend(colour, to, on):
    on = on[:, None]
    return colour * (1 - on) + np.array(to) * on


def roots(co):
    """Beside the roots of the back fin and the belly fin: from the side, the fins' paint falls there as a dark box."""
    x, y, z = np.abs(co[:, 0] - MIDDLE), co[:, 1], co[:, 2]
    aside = ease(x, 0.022, 0.034) * ease(0.15 - x, 0, 0.02)
    back = ease(y, -0.26, -0.22) * ease(0.30 - y, 0, 0.04) * ease(z, 0.06, 0.12)
    belly = ease(y, 0.22, 0.26) * ease(0.56 - y, 0, 0.04) * ease(-z, 0.24, 0.29)
    fluke = ease(y, 0.58, 0.61) * ease(0.72 - y, 0, 0.03) * ease(np.abs(z + 0.09), 0.10, 0.13)
    return aside * np.maximum(back, np.maximum(belly, fluke))


def dyes(co, colour):
    """No drawing shows it from above or below, nor the whole of a side fin."""
    x, y, z = np.abs(co[:, 0] - MIDDLE), co[:, 1], co[:, 2]
    trunk = ease(0.62 - y, 0, 0.06) * ease(y, -0.92, -0.80)
    top = np.interp(y, [-0.95, -0.75, -0.55, -0.35, -0.05, 0.15, 0.35, 0.65], [-0.02, 0.12, 0.21, 0.27, 0.25, 0.21, 0.13, 0.06])
    low = np.interp(y, [-0.95, -0.75, -0.55, -0.35, -0.05, 0.15, 0.35, 0.65], [-0.19, -0.33, -0.42, -0.47, -0.46, -0.43, -0.34, -0.25])
    fin = np.maximum(ease(0.030 - x, 0, 0.006) * np.maximum(ease(z - top, 0.0, 0.03), ease(low - z, 0, 0.03)) * ease(y, -0.25, -0.2), side_fin(co))
    up = (z - low) / (top - low)
    colour = blend(colour, (0.60, 0.34, 0.17), 0.85 * ease(up, 0.86, 0.96) * trunk * (1 - fin))
    colour = blend(colour, (0.90, 0.83, 0.68), 0.85 * ease(1 - up, 0.84, 0.95) * trunk * (1 - fin))
    # The side fins: coral, with darker rays running out along them.
    rays = 0.5 + 0.5 * np.cos((z + 0.55 * (y + 0.4)) * 150)
    coral = np.array([0.91, 0.49, 0.35]) * (1 - 0.20 * rays ** 3)[:, None]
    on = side_fin(co)[:, None]
    return colour * (1 - on) + coral * on


def keeps_shape(co):
    """The fins are thin, and the mouth is small."""
    y, z = co[:, 1], co[:, 2]
    top = ease(z - np.interp(y, [-0.35, -0.15, 0.05, 0.25], [0.27, 0.27, 0.25, 0.17]), 0, 0.03) * ease(y, -0.25, -0.2)
    under = ease(-0.36 - z, 0, 0.03) * ease(y, 0.27, 0.31)
    mouth = ease(-y, 0.80, 0.86)
    return np.maximum.reduce([top, under, ease(y, 0.60, 0.66), side_fin(co), mouth])


def trusts(view, co):
    """The side fin is drawn on the flank: that paint is for the fin alone."""
    y, z = co[:, 1], co[:, 2]
    if view in ('left', 'right'):
        flank = ease(y, -0.56, -0.52) * ease(-0.12 - y, 0, 0.04) * ease(-0.19 - z, 0, 0.03) * ease(z, -0.44, -0.40)
        return (1 - flank * (1 - side_fin(co))) * (1 - roots(co))
    # From the front and behind, the body is all edge, but for the face.
    return ease(-y, 0.80, 0.90) if view == 'front' else 0.0 * y


def warp(view, co):
    """The front drawing does not show the belly fin, so it is less tall than the shape."""
    return (0, -(0.4517 - co[:, 2]) * 0.068) if view == 'front' else (0, 0)


def skin_rule(x, y, z, w):
    """Every point follows the two bones of the spine nearest to it, so that a bend is spread evenly along it."""
    stops = [(-0.64, 'head'), (-0.32, 'chest'), (0.04, 'hips'), (0.40, 'tail'), (0.74, 'fluke')]
    spine = {'head': 1.0} if y <= stops[0][0] else {'fluke': 1.0}
    for (y0, a), (y1, b) in zip(stops, stops[1:]):
        if y0 < y <= y1:
            k = (y - y0) / (y1 - y0)
            k = k * k * (3 - 2 * k)
            spine = {a: 1 - k, b: k}
    on = float(side_fin(np.array([[x, y, z]]))[0])
    if on > 0:
        spine = {n: k * (1 - on) for n, k in spine.items()}
        spine['fin_l' if x > MIDDLE else 'fin_r'] = on
    return spine


if __name__ == '__main__':
    build(Animal(
        name='fish', part='fish',
        height=0.16,          # fin to fin: 34 cm long, as the hero's forearm and hand
        triangles=5000,
        bones=BONES,
        drawn_eyes=[('left', 201, 531, 25, 25), ('right', 822, 531, 25, 25), ('front', 462, 523, 17, 25), ('front', 562, 523, 17, 25)],
        eye=dict(y=-0.775, z=-0.040, across=0.056, up=0.056, iris=(0.50, 0.27, 0.07), pupil=0.58),
        keeps_shape=keeps_shape, keeps_ink=lambda view, across, down: down >= 0, skin_rule=skin_rule,
        trusts=trusts, warp=warp, dyes=dyes, apart=side_fin, grounded=False, middle=-0.15, level=-0.10,
    ))
