"""Measure the shape of a drawn head of hair, for the hair the game grows to fill.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
        --python tools/blender/hair_shape.py -- --name hero_clean --drawn <body built from the drawings with hair>.glb

Run it after build_hair.py. The body built from the drawings with their hair on has that hair as the
outer layer of its head. Its hair-painted points are moved onto the bald body's head by the eyes
(scaled by the distance between them, placed by the eyes across and up and by the bridge of the nose
front to back), and for every direction from the middle of the bald head the tool keeps how far the
drawn hair stood out from the scalp. The game's locks reach out to that (src/game/hero/heroHair.ts), so the
hair is as full as drawn: the messy crown, the flare over the ears, the spikes where the drawing has them.

Adds `shell` to public/assets/hero/hair/<name>.json: `lon` x `lat` cells, lon from the front
(0) round toward the hero's left, lat from the bottom (-90 degrees) to the top, metres off the scalp.
"""
import argparse
import json
import math
import os
import sys

import bpy
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LON, LAT = 36, 18


def log(*a):
    print('SHAPE', *a, flush=True)


def load(path):
    """Points of the body (game frame: x, y up, z forward), their Head weight, and the paint's brightness under each."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    ob = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    me = ob.data
    co = np.array([v.co for v in me.vertices])
    gi = ob.vertex_groups['mixamorig:Head'].index
    hw = np.array([sum(g.weight for g in v.groups if g.group == gi) for v in me.vertices])
    img = next(n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE')
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    lv = np.empty(len(me.loops), np.int64)
    me.loops.foreach_get('vertex_index', lv)
    p = np.clip((uv * [w, h]).astype(int), 0, [w - 1, h - 1])
    col = np.zeros((len(co), 3))
    n = np.zeros(len(co))
    np.add.at(col, lv, px[p[:, 1], p[:, 0], :3])
    np.add.at(n, lv, 1)
    col /= np.maximum(n, 1)[:, None]
    # How white each point is at its whitest corner (a vertex's average blurs a small white of the eye away).
    tex = px[p[:, 1], p[:, 0], :3]
    score = tex.min(1) - (tex.max(1) - tex.min(1))
    white = np.full(len(co), -1.0)
    np.maximum.at(white, lv, score)
    game = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    return game, hw, (col, white)


def eyes_of(game, hw, col):
    """The middle of each eye: the whites (bright and colourless) in front of the head, either side."""
    head = hw > 0.5
    front = head & (game[:, 2] > np.percentile(game[head, 2], 50)) & (game[:, 1] < np.percentile(game[head, 1], 70))
    col, whiteness = col
    white = front & (whiteness > 0.6)
    out = []
    for side in (-1, 1):
        sel = white & (np.sign(game[:, 0]) == side) & (np.abs(game[:, 0]) > 0.015)
        if sel.sum() < 1:
            sys.exit(f"shape: found no white of an eye (whitest in front {whiteness[front].max():.2f}; white points {white.sum()}, at x {np.round(game[white, 0], 3).tolist()[:12]})")
        out.append(np.median(game[sel], 0))
    return np.array(out)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--name', default='hero_clean')
    p.add_argument('--drawn', default=None)
    a = p.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    drawn = a.drawn or os.path.join(ROOT, 'evolution-3d/raw', f'{a.name}_with_hair', f'set_{a.name}_painted.glb')
    bald = os.path.join(ROOT, 'evolution-3d/bodies', f'set_{a.name}_painted.glb')
    out = os.path.join(ROOT, 'public/assets/hero/hair', f'{a.name}.json')
    scalp = json.load(open(out))
    c = np.array(scalp['centre'])
    ax = np.array(scalp['axes'])

    og, ohw, ol = load(drawn)
    ng, nhw, nl = load(bald)
    oe, ne = eyes_of(og, ohw, ol), eyes_of(ng, nhw, nl)
    ol, nl = ol[0] @ np.array([0.3, 0.59, 0.11]), nl[0] @ np.array([0.3, 0.59, 0.11])
    s = np.linalg.norm(ne[1] - ne[0]) / np.linalg.norm(oe[1] - oe[0])
    # Front to back, by the bridge of the nose: the most forward point between the eyes.
    def bridge(g, hw, e):
        mid = e.mean(0)
        sel = (hw > 0.5) & (np.abs(g[:, 0] - mid[0]) < 0.012) & (np.abs(g[:, 1] - mid[1]) < 0.012)
        return g[sel, 2].max()
    om, nm = oe.mean(0), ne.mean(0)
    om[2], nm[2] = bridge(og, ohw, oe), bridge(ng, nhw, ne)
    om[0] = nm[0] = 0.0  # both heads are built straight on, about x = 0
    log(f'eyes: drawn body at {oe.mean(0).round(3)}, bald at {ne.mean(0).round(3)}; drawn body {np.linalg.norm(oe[1] - oe[0]) * 100:.1f} cm apart, bald body {np.linalg.norm(ne[1] - ne[0]) * 100:.1f} cm: scale {s:.3f}')

    hair = (ohw > 0.5) & (ol < 0.42) & (og[:, 1] > om[1] + 0.01)
    hp = (og[hair] - om) * s + nm
    d = hp - c
    r = np.linalg.norm(d, axis=1)
    u = d / r[:, None]
    rs = 1 / np.sqrt(((u / ax) ** 2).sum(-1))
    out_by = r - rs
    lon = (np.arctan2(u[:, 0], u[:, 2]) % (2 * math.pi)) / (2 * math.pi) * LON
    lat = (np.arcsin(np.clip(u[:, 1], -1, 1)) / math.pi + 0.5) * LAT
    grid = np.full((LAT, LON), np.nan)
    for i, j, t in zip(lat.astype(int).clip(0, LAT - 1), lon.astype(int).clip(0, LON - 1), out_by):
        if np.isnan(grid[i, j]) or t > grid[i, j]:
            grid[i, j] = t
    # Cells no hair point fell in take their neighbours' (round the head, and up and down).
    for _ in range(40):
        if not np.isnan(grid).any():
            break
        g = grid.copy()
        for i in range(LAT):
            for j in range(LON):
                if np.isnan(grid[i, j]):
                    near = [grid[i2, (j + dj) % LON] for i2 in (i - 1, i, i + 1) for dj in (-1, 0, 1) if 0 <= i2 < LAT]
                    near = [x for x in near if not np.isnan(x)]
                    if near:
                        g[i, j] = np.mean(near)
        grid = g
    grid = np.nan_to_num(grid, nan=0.0)
    # A little smoothing round the head: the locks give the shape; this is its envelope.
    sm = grid.copy()
    for i in range(LAT):
        for j in range(LON):
            sm[i, j] = 0.5 * grid[i, j] + 0.25 * (grid[i, (j - 1) % LON] + grid[i, (j + 1) % LON])
    sm = np.clip(sm, 0, 0.09)
    scalp['shell'] = {'lon': LON, 'lat': LAT, 'thickness': [round(float(x), 4) for x in sm.ravel()]}
    json.dump(scalp, open(out, 'w'), indent=2)
    top = sm[LAT - 4:].mean()
    side = sm[LAT // 2: LAT // 2 + 3, [LON // 4, 3 * LON // 4]].mean()
    back = sm[LAT // 2: LAT // 2 + 4, LON // 2].mean()
    log(f'{hair.sum()} points of drawn hair; it stands off the bald head {top * 100:.1f} cm on top, {side * 100:.1f} at the sides, {back * 100:.1f} behind; most {sm.max() * 100:.1f} cm')


main()
