"""
Build the first house, public/assets/home/house_shack.glb: a poor one-room hut of short logs stacked
between rough posts, under a roof of dry spruce boughs. All its paint is the tree drawings' own.

  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender/build_shack.py

1 unit = 1 m, +Y up, origin in the middle of the floor, the door toward +Z. The meshes are named by
the part they belong to, so the game can take a near wall or the roof away from the camera, and show
what has been built:
  north_* south_* east_* west_*   the walls (south has the doorway)
  roof_*                          everything above them
  inside_* heap_*                 what lies on the floor; the heap goes when a bed is built
  door_*                          the door, about the middle of its crossbar, which is what it is carried by
  patch1_* .. patch6_*            the boughs that close the hole in the roof, from the eave up
  bedding1_* bedding2_*           the boughs on the bed
  slot_<step>_<n>                 where each thing that is brought goes, in order
Sizes here are repeated in src/game/home/house.ts, which stops the hero at the walls.
Also builds
  land/branches.glb    the armful of boughs a felled spruce gives
  home/workbench.glb   the old bench beside the house, with its chopping block
  home/ladder.glb      what is first made there. It lies along X, its origin on the rail that is carried
  home/yard.glb        what is left of the fence. post_<n> and railx_<n> / railz_<n> points say what to stop at
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_trees import ROOT, Mesh, bark_atlas, bough, clump, curve, leaf_atlas, limb, load, write  # noqa: E402

WIDTH, DEPTH = 4.42, 3.28
COURSES = 8
LOG_R = 0.112   # a carried log: 0.66 m long, 0.224 m thick
PITCH = 0.215   # each log settles a little into the one below
POST_TOP = 1.98
EAVE, RIDGE = 2.06, 3.12
NORTH = [-WIDTH / 2 + WIDTH / 5 * i for i in range(6)]
SOUTH = [-2.21, -1.39, -0.57, 0.57, 1.39, 2.21]
SIDE = [-1.64, -0.82, 0, 0.82, 1.64]
DOOR = 2        # the south bay left open
# What has fallen out of the east wall: (bay, first missing course).
BROKEN = {2: 4, 1: 6}

rng = np.random.default_rng(12)


def course(i):
    return LOG_R + PITCH * i


class Part:
    """The meshes of one part of the house, one for each paint."""

    def __init__(self, name):
        self.mesh = {k: Mesh(f'{name}_{k}', k) for k in ('old', 'pine', 'boughs', 'ivy')}
        self.seed = sum(map(ord, name)) * 100

    def pole(self, points, segs=7, paint='old', rough=0.05, caps=True, steps=2):
        self.seed += 1
        limb(self.mesh[paint], curve(points, steps), segs, self.seed, rough, cap_top=caps, cap_bottom=caps, v0=float(rng.uniform(0, 1.6)))

    def bough(self, root, along, across, length, width, normal, tone, sag=0.06):
        """A spruce bough lying on something: its root at `root`, pointing `along`."""
        m = self.mesh['boughs']
        root, along, across, normal = (np.array(a, float) for a in (root, along, across, normal))
        cell = int(rng.integers(3))
        u0, u1 = (2 + cell * 341) / 1024, (2 + cell * 341 + 340) / 1024
        if rng.random() < 0.5:
            u0, u1 = u1, u0
        base, steps = len(m.pos), 3
        for s in range(steps + 1):
            t = s / steps
            p = root + along * length * t + normal * (0.05 * math.sin(t * math.pi)) - np.array([0, sag * t * t, 0])
            for e in (-1, 1):
                q = p + across * e * width / 2 * (0.6 + 0.4 * t) - normal * 0.05
                m.pos.append(q.tolist())
                n = normal + across * e * 0.35 + along * 0.15
                m.nrm.append((n / np.linalg.norm(n)).tolist())
                m.uv.append((u0 if e < 0 else u1, 0.01 + 0.98 * t))
                m.col.append([*(np.array(tone) * (0.72 + 0.36 * t)), 1])
        for s in range(steps):
            a, b, c, d = (base + 2 * s + i for i in range(4))
            m.idx += [a, b, c, b, d, c, a, c, b, b, c, d]

    def leaf(self, center, normal, size, tone):
        """A clump of leaves lying against something that faces `normal`."""
        m = self.mesh['ivy']
        n = np.array(normal, float)
        n /= np.linalg.norm(n)
        side = np.cross([0, 1, 0], n)
        side /= np.linalg.norm(side)
        up = np.cross(n, side)
        turn = rng.uniform(-0.6, 0.6)
        side, up = side * math.cos(turn) + up * math.sin(turn), up * math.cos(turn) - side * math.sin(turn)
        cell = int(rng.integers(3))
        u0, u1 = (2 + cell * 341) / 1024, (2 + cell * 341 + 340) / 1024
        base = len(m.pos)
        for cx, cy, u, v in ((-1, -1, u0, 1), (1, -1, u1, 1), (1, 1, u1, 0), (-1, 1, u0, 0)):
            # (The lower edge stands off a little, as leaves hang.)
            m.pos.append((np.array(center) + side * cx * size / 2 + up * cy * size * 0.45 + n * (0.05 - 0.04 * cy)).tolist())
            m.nrm.append((n + [0, 0.5, 0]).tolist())
            m.uv.append((u, v))
            m.col.append([*tone, 1])
        m.idx += [base + i for i in (0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2)]

    def nodes(self):
        return [(m, None) for m in self.mesh.values() if m.idx]


def dry():
    """Boughs cut long ago: mostly rust brown, some still green."""
    k = rng.uniform(0.85, 1.12)
    tone = np.array([1.75, 0.98, 0.72]) if rng.random() < 0.8 else np.array([1.3, 1.05, 0.8])
    return tone * k


def fresh():
    """Boughs just cut."""
    return np.array([1.2, 1.2, 1.0]) * rng.uniform(0.88, 1.12)


def wall(part, stops, place, gaps=None, door=None):
    """Posts at `stops` along the wall and logs between them. `place(s, y, out)` gives the spot in the house."""
    for i, s in enumerate(stops):
        r = 0.1 if i in (0, len(stops) - 1) else 0.084
        lean = rng.uniform(-0.02, 0.02, 2)
        part.pole([(*place(s, -0.1, 0), r * 1.12), (*place(s + lean[0], 0.9, lean[1]), r), (*place(s, POST_TOP + rng.uniform(-0.03, 0.03), 0), r * 0.9)], 8)
    for bay in range(len(stops) - 1):
        if bay == door:
            continue
        a, b = stops[bay] + 0.08, stops[bay + 1] - 0.08
        for i in range((gaps or {}).get(bay, COURSES)):
            y, r = course(i), LOG_R * rng.uniform(0.94, 1.03)
            out, tip = rng.uniform(-0.014, 0.014), rng.uniform(-0.012, 0.012)
            part.pole([(*place(a, y - tip, out), r), (*place((a + b) / 2, y, out * 1.5), r * 1.02), (*place(b, y + tip, out), r * 0.97)], 9, 'pine' if rng.random() < 0.16 else 'old', 0.04, steps=1)


def main():
    art = {k: load(k) for k in ('stump_oak', 'stump_pine', 'log_oak', 'tree_pine_a_front', 'tree_oak_b_front')}
    jpg, png = 'image/jpeg', 'image/png'
    cut = (art['log_oak'], 246, 632, 112, 148)
    paints = {
        # The trees' bark, gone greyer with age.
        'old': (bark_atlas(art['stump_oak'], (425, 410, 610, 600), cut, (1.0, 1.0, 1.02)), jpg, False),
        'pine': (bark_atlas(art['stump_pine'], (385, 480, 690, 730), (art['stump_pine'], 506, 262, 215, 104), (0.74, 0.86, 0.95)), jpg, False),
        'boughs': (leaf_atlas([bough(art['tree_pine_a_front'], r, (340, 340), rng) for r in ((418, 590, 500, 700), (530, 590, 625, 705), (430, 460, 500, 570))]), png, True),
        'ivy': (leaf_atlas([clump(art['tree_oak_b_front'], r, (340, 340), rng) for r in ((505, 258, 690, 356), (265, 300, 470, 400), (690, 432, 835, 560))]), png, True),
    }
    north, south, east, west, roof, inside, heap, door = (Part(n) for n in ('north', 'south', 'east', 'west', 'roof', 'inside', 'heap', 'door'))
    patches = [Part(f'patch{i + 1}') for i in range(6)]
    bedding = [Part(f'bedding{i + 1}') for i in range(2)]
    hx, hz = WIDTH / 2, DEPTH / 2

    # ----- Walls, with two long poles along the top of each -----
    wall(north, NORTH, lambda s, y, o: (s, y, -hz - o))
    wall(south, SOUTH, lambda s, y, o: (s, y, hz + o), door=DOOR)
    wall(west, SIDE, lambda s, y, o: (-hx - o, y, s))
    wall(east, SIDE, lambda s, y, o: (hx + o, y, s), gaps=BROKEN)
    for part, z in ((north, -hz), (south, hz)):
        spans = [(-hx - 0.16, hx + 0.14)] if part is north else [(-hx - 0.16, -0.56), (0.56, hx + 0.14)]
        for x0, x1 in spans:
            part.pole([(x0, 1.815, z, 0.082), ((x0 + x1) / 2, 1.825, z + 0.015, 0.078), (x1, 1.81, z, 0.07)], 8)
        part.pole([(-hx - 0.22, 1.97, z, 0.08), (0, 1.985, z, 0.078), (hx + 0.2, 1.965, z, 0.066)], 8)
    for part, x in ((west, -hx), (east, hx)):
        sag = 0.0 if part is west else 0.02
        part.pole([(x, 1.82, -hz - 0.14, 0.078), (x, 1.82 - sag, 0, 0.074), (x, 1.82, hz + 0.16, 0.068)], 8)

    # ----- The door: split poles on three crossbars -----
    for i in range(6):
        x = -0.39 + i * 0.156
        tall = 0.86 + rng.uniform(-0.05, 0.03)
        door.pole([(x, -0.86, 0.1, 0.074), (x + 0.008, 0, 0.1, 0.074), (x, tall, 0.1, 0.068)], 6, 'pine' if i % 3 == 1 else 'old')
    for y in (-0.5, 0, 0.5):
        door.pole([(-0.46, y, 0, 0.04), (0, y + 0.01, 0, 0.042), (0.46, y, 0, 0.036)], 6)

    # ----- Roof: a crooked ridge, rafters, thin poles across, boughs over all -----
    over = 0.24
    drop = (RIDGE - EAVE) / hz

    def on_roof(x, t, side, lift=0.0):
        """`t` 0 at the ridge, 1 at the wall, a little past 1 at the eave."""
        sag = -0.07 * math.exp(-((x - 0.9) / 1.1) ** 2)
        return np.array([x, RIDGE - (RIDGE - EAVE) * t + sag * (1.1 - t) + lift, side * hz * t])

    roof.pole([(-hx - 0.4, RIDGE + 0.03, 0, 0.08), (-0.4, RIDGE, 0.02, 0.085), (0.9, RIDGE - 0.07, 0, 0.078), (hx + 0.34, RIDGE + 0.02, -0.02, 0.066)], 8)
    end = 1 + over / hz
    for x in (-2.21, -1.35, -0.48, 0.4, 1.3, 2.21):
        for side in (-1, 1):
            a, b, c = on_roof(x, -0.05, side), on_roof(x, 0.55, side), on_roof(x, end, side)
            roof.pole([(*a, 0.06), (*b, 0.062), (*c, 0.05)], 7)
    for side in (-1, 1):
        for t in (0.16, 0.42, 0.68, 0.94):
            x1 = hx + 0.25
            p = [on_roof(x, t, side, 0.075) for x in (-hx - 0.3, (x1 - hx) / 2, x1)]
            roof.pole([(*q, r) for q, r in zip(p, (0.032, 0.034, 0.024))], 5)
    # (The front slope has lost its boughs over the broken wall: those are the patches.)
    slope = np.array([0, -(RIDGE - EAVE), hz])
    slope /= np.linalg.norm(slope)
    for side in (-1, 1):
        along = slope * [1, 1, side]
        normal = np.array([0, hz, (RIDGE - EAVE) * side])
        normal /= np.linalg.norm(normal)
        rows = 6
        for row in reversed(range(rows)):  # from the eave up: each row lies over the one below
            t = -0.05 + row * 0.18
            for i in range(17):
                x = -hx - 0.22 + i * 0.3 + (row % 2) * 0.14 + rng.uniform(-0.05, 0.05)
                if x > hx + 0.22:
                    continue
                edge = 0.45 + 0.5 * t + rng.uniform(-0.12, 0.12)
                new = side > 0 and x > edge
                part = patches[(rows - 1 - row) // 2 * 2 + (x > 1.5)] if new else roof
                part.bough(on_roof(x, t, side, 0.13 + 0.016 * (rows - row)), along, (1, 0, 0), rng.uniform(0.56, 0.68), rng.uniform(0.46, 0.58), normal, fresh() if new else dry())
    # ----- Gables: upright poles under the end rafters -----
    for x, zs in ((-hx, np.arange(-1.45, 1.5, 0.17)), (hx, np.arange(-1.45, 1.5, 0.17))):
        for z in zs:
            top = RIDGE - (RIDGE - EAVE) * abs(z) / hz - 0.03
            if top - 1.86 < 0.12:
                continue
            roof.pole([(x, 1.84, z, 0.062), (x, (top + 1.84) / 2, z + 0.01, 0.06), (x, top, z, 0.055)], 6, 'pine' if rng.random() < 0.2 else 'old', steps=1)

    # ----- Ivy: up the walls nobody has tended, and over the corner of the roof -----
    def ivy(part, place, normal, runs):
        for s, top, spread in runs:
            y = 0.1
            while y < top:
                w = spread * (1 - 0.6 * y / top)
                for _ in range(2):
                    shade = rng.uniform(0.62, 0.95) * (0.75 + 0.25 * y / top)
                    part.leaf(place(s + rng.uniform(-w, w), y + rng.uniform(-0.08, 0.08)), normal, rng.uniform(0.3, 0.46), (shade * 0.92, shade, shade * 0.9))
                y += 0.17
                s += rng.uniform(-0.07, 0.07)

    ivy(west, lambda s, y: (-hx - 0.13, y, s), (-1, 0, 0), [(-1.45, 2.0, 0.4), (-0.75, 1.5, 0.3), (1.5, 1.95, 0.2)])
    ivy(north, lambda s, y: (s, y, -hz - 0.13), (0, 0, -1), [(-1.9, 2.0, 0.4), (-0.9, 1.2, 0.35), (0.6, 1.9, 0.45), (1.7, 0.9, 0.3)])
    ivy(south, lambda s, y: (s, y, hz + 0.13), (0, 0, 1), [(-2.0, 1.9, 0.3), (-1.25, 0.8, 0.25), (2.1, 1.0, 0.12)])
    ivy(east, lambda s, y: (hx + 0.13, y, s), (1, 0, 0), [(-1.4, 1.7, 0.22)])
    for side, x0, count in ((1, -2.1, 10), (-1, -1.9, 14), (-1, 0.6, 9)):
        n = np.array([0, hz, (RIDGE - EAVE) * side])
        for _ in range(count):
            t = rng.uniform(0.45, 1.08)
            shade = rng.uniform(0.75, 1.0)
            roof.leaf(on_roof(x0 + rng.uniform(-0.3, 0.45), t, side, 0.26), n, rng.uniform(0.34, 0.5), (shade * 0.92, shade, shade * 0.9))

    # ----- On the floor: a cold fire, a heap of boughs to sleep on, what fell from the roof -----
    for i in range(9):
        a = i / 9 * math.tau
        c, r = np.array([-0.35, 0.06, -0.35]), 0.36
        t = np.array([-math.sin(a), 0, math.cos(a)]) * 0.11
        p = c + [math.cos(a) * r, 0, math.sin(a) * r]
        inside.pole([(*(p - t), 0.062), (*p, 0.066), (*(p + t), 0.058)], 6, steps=1)
    for a in (0.4, 1.5, 2.7):
        d = np.array([math.cos(a), 0, math.sin(a)]) * 0.22
        c = np.array([-0.35, 0.09, -0.35])
        inside.pole([(*(c - d), 0.036), (*(c + [0, 0.03, 0]), 0.038), (*(c + d), 0.03)], 6, steps=1)
    for i in range(34):
        x, z = -1.62 + rng.uniform(-0.3, 0.3), rng.uniform(-1.25, 0.35)
        a = rng.uniform(0, math.tau)
        y = 0.1 + 0.15 * (1 - abs(x + 1.62) / 0.4) * rng.uniform(0.5, 1)
        heap.bough((x, y, z), (math.cos(a), -0.08, math.sin(a)), (-math.sin(a), 0, math.cos(a)), 0.5, 0.42, (0, 1, 0), dry() * 0.95, 0.05)
    for x, z, a in ((1.35, 1.0, 0.4), (1.6, 0.5, 2.0), (1.0, 0.75, 3.6), (1.5, 0.1, 5.0)):
        inside.bough((x, 0.1, z), (math.cos(a), 0, math.sin(a)), (-math.sin(a), 0, math.cos(a)), 0.6, 0.5, (0, 1, 0), dry(), 0.04)

    # ----- The bed: boughs over five logs side by side -----
    bed_x, bed_z = -1.72, [-1.36 + i * 0.3 for i in range(5)]
    for part, z0 in zip(bedding, (-1.28, -0.58)):
        for i in range(16):
            a = rng.choice([0, math.pi]) + rng.uniform(-0.7, 0.7)
            x, z = bed_x - 0.2 * math.cos(a) + rng.uniform(-0.1, 0.1), z0 + rng.uniform(0, 0.62)
            part.bough((x, 0.27 + rng.uniform(0, 0.07), z), (math.cos(a), 0, math.sin(a)), (-math.sin(a), 0, math.cos(a)), 0.5, 0.42, (0, 1, 0), fresh(), 0.04)

    # ----- Where each thing that is brought goes -----
    empty = sorted((i, -bay) for bay, first in BROKEN.items() for i in range(first, COURSES))
    points = {f'slot_wall_{k + 1}': ((hx, course(i), (SIDE[-bay] + SIDE[1 - bay]) / 2), math.pi / 2) for k, (i, bay) in enumerate(empty)}
    # (Against the eave between the two halves of the hole: its foot out from the wall, its carried rail to the west.)
    points['slot_ladder_1'] = ((1.37, 1.176, hz + 0.558), 0)
    for k, z in enumerate((-0.56, 0.16)):
        points[f'slot_bench_{k + 1}'] = ((-2.75, 0.74 + LOG_R, z), math.pi / 2)
    points['slot_door_1'] = ((0, 0.88, hz + 0.1), math.pi)
    for k in range(6):
        points[f'slot_roof_{k + 1}'] = (on_roof((1.14, 1.97)[k % 2], 0.92 - 0.36 * (k // 2), 1, 0.2), 0)
    for k, (y, z, yaw) in enumerate(((0.17, -0.47, 0.18), (0.17, -0.23, -0.16), (0.34, -0.35, 0.04))):
        points[f'slot_fire_{k + 1}'] = ((-0.35, y, z), yaw)
    for k, z in enumerate(bed_z):
        points[f'slot_bed_{k + 1}'] = ((bed_x, LOG_R, z), 0)
    for k, z in enumerate((-1.0, -0.3)):
        points[f'slot_bed_{k + 6}'] = ((bed_x, 0.32, z), math.pi / 2)
    parts = (north, south, east, west, roof, inside, heap, door, *patches, *bedding)
    write('house_shack', [n for p in parts for n in p.nodes()], paints, os.path.join(ROOT, 'public/assets/home'), points)

    # ----- An armful of spruce boughs, about its middle -----
    bundle = Part('branches')
    for i in range(22):
        way = 1 if i % 2 else -1
        turn = rng.uniform(-0.3, 0.3)
        around = rng.uniform(0, math.tau)
        n = np.array([0, math.cos(around), math.sin(around)])
        d = np.array([way * math.cos(turn), 0, math.sin(turn)])
        d = d - n * d.dot(n)
        bundle.bough(np.array([-way * 0.14, 0, 0]) + n * 0.085, d, np.cross(n, d), 0.56, 0.3, n, fresh(), 0.03)
    for k in range(3):
        bundle.pole([(-0.3 + 0.05 * k, 0.03 * (k - 1), 0.03, 0.02), (0, 0.02 * (k - 1), 0, 0.022), (0.3, 0.03 * (1 - k), -0.02, 0.016)], 5)
    write('branches', bundle.nodes(), paints, os.path.join(ROOT, 'public/assets/land'))


    # ----- The workbench: split poles on log legs, gone grey, one leg sinking. Its length along Z -----
    bench = Part('bench')
    for i in range(5):
        x = -0.26 + i * 0.13
        z1 = 0.78 if i != 3 else 0.46  # one has broken off short
        bench.pole([(x, 0.665, -0.78 + rng.uniform(-0.04, 0.04), 0.07), (x, 0.67, 0, 0.072), (x, 0.65, z1, 0.066)], 7, 'pine' if i == 1 else 'old')
    for z in (-0.58, 0.58):
        bench.pole([(-0.34, 0.56, z, 0.05), (0, 0.565, z, 0.052), (0.34, 0.555, z, 0.048)], 6)
        for x in (-0.24, 0.24):
            bench.pole([(x * 1.25, -0.06, z * 1.06, 0.062), (x, 0.56, z, 0.056)], 7)
    bench.pole([(0.22, 0.2, -0.62, 0.04), (0.23, 0.22, 0, 0.042), (0.22, 0.17, 0.62, 0.036)], 6)
    # Offcuts under it, and a chopping block at its end.
    for x, z, a in ((-0.02, -0.3, 0.2), (0.1, 0.12, -0.5), (-0.1, 0.3, 1.2)):
        d = np.array([math.sin(a), 0, math.cos(a)]) * 0.2
        bench.pole([(x - d[0], 0.07, z - d[2], 0.07), (x + d[0], 0.07, z + d[2], 0.066)], 7, 'pine')
    bench.pole([(-0.12, -0.05, 1.2, 0.27), (-0.12, 0.2, 1.2, 0.235), (-0.12, 0.5, 1.2, 0.225)], 12, rough=0.05)
    for z, size in ((-0.7, 0.3), (-0.5, 0.34), (0.55, 0.28)):
        bench.leaf((0.31, rng.uniform(0.3, 0.6), z), (-0.4, 0.3, 0), size, (0.7, 0.76, 0.68))
    home = os.path.join(ROOT, 'public/assets/home')
    write('workbench', bench.nodes(), paints, home)

    # ----- The ladder: two poles and eight rungs, lying along X -----
    ladder = Part('ladder')
    half = 1.24
    for z in (0, 0.36):
        ladder.pole([(-half, -0.07, z, 0.04), (0, -0.07, z + 0.006, 0.038), (half, -0.07, z, 0.033)], 7)
    for i in range(8):
        # The first rung is 0.27 m up, and so on: the game climbs by this.
        x = -half + 0.27 * (i + 1) / 0.9487
        ladder.pole([(x, -0.045, -0.06, 0.022), (x, -0.045, 0.42, 0.022)], 6, 'pine' if i % 3 == 0 else 'old')
    write('ladder', ladder.nodes(), paints, home)

    # ----- The yard: a fence nobody has mended -----
    yard, marks = Part('yard'), {}
    lines = (
        ('x', -4.3, [-5.6, -4.1, -2.6, -1.1, 0.4, 1.9, 3.4]),
        ('z', -5.6, [-2.8, -1.3, 0.2, 1.7, 3.2, 4.7]),
        ('x', 5.3, [-5.6, -4.1, -2.6]),
        ('z', 4.6, [-4.3, -2.8]),
    )
    posts = rails = 0
    for axis, at, stops in lines:
        place = (lambda s, y: (s, y, at)) if axis == 'x' else (lambda s, y: (at, y, s))
        for i, s in enumerate(stops):
            lean = rng.uniform(-0.16, 0.16, 2)
            top = rng.uniform(0.8, 1.0) if rng.random() < 0.75 else 0.42
            yard.pole([(*place(s, -0.1), 0.075), (*(np.array(place(s, top)) + [lean[0], 0, lean[1]]), 0.06)], 7)
            posts += 1
            marks[f'post_{posts}'] = (place(s, 0), 0)
            if rng.random() < 0.6:
                yard.leaf(np.array(place(s, rng.uniform(0.15, 0.5))) + [0, 0, 0.08], (rng.uniform(-1, 1), 0.3, 1), rng.uniform(0.3, 0.45), (0.72, 0.8, 0.7))
            if i + 1 == len(stops):
                continue
            end = stops[i + 1]
            state = rng.random()
            if state < 0.42:
                # Still up, more or less.
                for y in (0.36, 0.7) if state < 0.22 else (0.5,):
                    yard.pole([(*place(s - 0.08, y), 0.042), (*place((s + end) / 2, y - 0.03), 0.044), (*place(end + 0.08, y + rng.uniform(-0.06, 0.04)), 0.036)], 6)
                rails += 1
                marks[f'rail{axis}_{rails}'] = (place(s, 0), 0)
            elif state < 0.75:
                # One end down in the grass.
                yard.pole([(*place(s, 0.6), 0.042), (*place(end - 0.2, 0.05), 0.036)], 6)
            else:
                a = np.array(place(s + 0.2, 0.05)) + (0.3 if axis == 'x' else 0) * np.array([0, 0, 1])
                b = np.array(place(end - 0.1, 0.05)) - (0 if axis == 'x' else 0.35) * np.array([1, 0, 0])
                yard.pole([(*a, 0.042), (*b, 0.036)], 6)
    write('yard', yard.nodes(), paints, home, marks)


main()
