"""
Build public/assets/creatures/horned_rabbit.glb. How it is done is in _animal.py; this says what a
horned rabbit is. Its bones are moved by src/game/creatures/rabbit.ts.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
      --python tools/blender/build_rabbit.py
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _animal import Animal, build, ease  # noqa: E402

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


def keeps_shape(co):
    """The face, the ears, the horn and the paws."""
    x, y, z = np.abs(co[:, 0]), co[:, 1], co[:, 2]
    return np.maximum.reduce([ease(z, 0.02, 0.14) * ease(-y, 0.34, 0.46), ease(z, 0.36, 0.44), ease(-z, 0.64, 0.74)])


def keeps_ink(view, across, down):
    """The face, and the toes."""
    face = {'front': down < 575, 'left': (down < 575) & (across < 420), 'right': (down < 575) & (across > 604)}.get(view, down < 0)
    return face | (down > 832)


def skin_rule(x, y, z, w):
    """What must not bend: the horn, the face and the skull are the head's alone."""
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
    return w


if __name__ == '__main__':
    build(Animal(
        name='horned_rabbit', part='rabbit',
        height=0.56,          # to the tips of the ears: a little bigger than a hare
        triangles=7000,
        bones=BONES,
        drawn_eyes=[('left', 261, 440, 40, 36), ('right', 763, 440, 40, 36), ('front', 446, 440, 23, 33), ('front', 576, 440, 23, 33)],
        eye=dict(y=-0.712, z=0.183, across=0.066, up=0.074, iris=(0.125, 0.050, 0.026)),
        keeps_shape=keeps_shape, keeps_ink=keeps_ink, skin_rule=skin_rule,
    ))
