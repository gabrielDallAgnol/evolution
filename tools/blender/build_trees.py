"""
Build the trees, stumps, logs and bushes in public/assets/land/ from the concept drawings in
public/assets/reference/land/trees/. Leaves, bark and cut wood are the drawings' own paint.

  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender/build_trees.py

(Blender is only used for its numpy and its image reading and writing.)

Each tree is three meshes:
  stump            y = 0 .. 0.65, with roots and a cut face on top
  upper / trunk    everything above the cut, pivoted at the cut
  upper / leaves   painted leaf clumps. Each is a card that the game turns to face the camera:
                   `_CENTER` is the clump's middle and `_CORNER` the corner's offset in metres.
                   (POSITION is the card standing still, for shadows and for other viewers.)
"""
import json
import math
import os
import struct
import tempfile

import bpy
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
REF = os.path.join(ROOT, 'public/assets/reference/land/trees')
OUT = os.path.join(ROOT, 'public/assets/land')
CUT = 0.65
TAU = math.tau


# ------------------------------------------------------------------ images (top row first, 0..1)
def load(name):
    im = bpy.data.images.load(os.path.join(REF, name + '.png'))
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1].copy()


def encode(a, kind):
    h, w = a.shape[:2]
    if a.shape[2] == 3:
        a = np.dstack([a, np.ones((h, w), np.float32)])
    im = bpy.data.images.new('out', w, h, alpha=kind == 'PNG')
    im.alpha_mode = 'STRAIGHT'
    im.pixels.foreach_set(a[::-1].astype(np.float32).ravel())
    path = os.path.join(tempfile.mkdtemp(), 'x.' + kind.lower())
    im.filepath_raw = path
    im.file_format = kind
    im.save(quality=88)
    with open(path, 'rb') as f:
        return f.read()


def sample(a, x, y):
    """Bilinear read at pixel positions."""
    h, w = a.shape[:2]
    x, y = np.clip(x, 0, w - 1.001), np.clip(y, 0, h - 1.001)
    i, j = x.astype(int), y.astype(int)
    fx, fy = (x - i)[..., None], (y - j)[..., None]
    return (a[j, i] * (1 - fx) + a[j, i + 1] * fx) * (1 - fy) + (a[j + 1, i] * (1 - fx) + a[j + 1, i + 1] * fx) * fy


def grid(w, h):
    return np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)


INK = np.array([0.105, 0.085, 0.06])


def clump(art, rect, size, rng, needles=False):
    """A leaf clump: paint from `rect` of a drawing inside an outline of leaf lobes, inked round the edge."""
    w, h = size
    u, v = grid(w, h)
    x0, y0, x1, y1 = rect
    rgb = sample(art[..., :3], x0 + u * (x1 - x0), y0 + v * (y1 - y0))
    # White paper inside the rectangle takes the clump's own middle tone.
    paper = rgb.min(axis=2) > 0.8
    rgb[paper] = np.median(rgb[~paper], axis=0)
    px, py = (u - 0.5) * w, (v - 0.5) * h
    field = np.full((h, w), -1e9)
    bx, by = w * 0.335, h * 0.31

    def blob(cx, cy, along, across, ang):
        c, s = math.cos(ang), math.sin(ang)
        a, b = (px - cx) * c + (py - cy) * s, -(px - cx) * s + (py - cy) * c
        if needles:
            # Pointed at the outer end.
            across_here = across * np.clip(1 - np.maximum(a, 0) / along, 0.02, 1)
            return np.minimum((1 - np.abs(b) / across_here) * across_here, along - np.abs(a))
        return (1 - np.sqrt((a / along) ** 2 + (b / across) ** 2)) * min(along, across)

    field = np.maximum(field, (1 - np.sqrt((px / bx) ** 2 + (py / by) ** 2)) * min(bx, by))
    n = 22 if needles else 13
    for i in range(n):
        t = (i + rng.uniform(-0.2, 0.2)) / n * TAU
        c, s = math.cos(t), math.sin(t)
        reach = rng.uniform(0.9, 1.06)
        ex, ey = c * bx * reach, s * by * reach
        ang = math.atan2(s * bx, c * by)
        if needles:
            ang = math.atan2(s * by * 0.75 + 0.12 * by, c * bx)  # swept outward, hanging a little
            blobs = [(0, 0.17 * w, 0.055 * w)]
        else:
            blobs = [(0, 0.105 * w, 0.06 * w), (0.75, 0.07 * w, 0.042 * w), (-0.75, 0.07 * w, 0.042 * w)]
        for turn, along, across in blobs:
            a = ang + turn
            d = along * 0.55
            field = np.maximum(field, blob(ex + math.cos(a) * d, ey + math.sin(a) * d, along, across, a))
    edge = 1.9
    ink = np.clip(1 - (field - edge) / 2.2, 0, 1)[..., None]
    # Light comes from above, as in the drawings: shade gathers under the clump.
    rgb = rgb * (1.1 - 0.3 * np.clip((v - 0.35) / 0.6, 0, 1))[..., None]
    rgb = rgb * (1 - ink * 0.85) + INK * ink * 0.85
    alpha = np.clip(field / 1.6 + 0.5, 0, 1)
    rgb[alpha <= 0] = INK * 0.6 + np.median(rgb[alpha > 0.9], axis=0) * 0.4
    return np.dstack([rgb, alpha])


def bough(art, rect, size, rng):
    """A spruce bough seen from above: root at the top of the picture, a ragged drooping tip at the bottom."""
    w, h = size
    u, v = grid(w, h)
    x0, y0, x1, y1 = rect
    rgb = sample(art[..., :3], x0 + u * (x1 - x0), y0 + v * (y1 - y0))
    paper = rgb.min(axis=2) > 0.8
    rgb[paper] = np.median(rgb[~paper], axis=0)
    # Fingers of needles all along both sides and the end.
    half = 0.25 + 0.17 * np.sin(np.clip(v * 1.15, 0, 1) * math.pi * 0.62)
    x = np.abs(u - 0.5 + 0.015 * np.sin(v * 9))
    teeth = np.abs(((v * 6.5 - x * 2.4 + (u > 0.5) * 0.37) % 1) - 0.5) * 2
    side = half - 0.11 * teeth - x
    fingers = np.abs(((u * 5.5 + 0.2) % 1) - 0.5) * 2
    end = 0.97 - 0.16 * fingers - 0.55 * x ** 1.3 - v
    field = np.minimum(side * w, end * h)
    ink = np.clip(1 - (field - 1.9) / 2.2, 0, 1)[..., None]
    rgb = rgb * (0.78 + 0.36 * v)[..., None]
    rgb = rgb * (1 - ink * 0.85) + INK * ink * 0.85
    alpha = np.clip(field / 1.6 + 0.5, 0, 1)
    rgb[alpha <= 0] = INK * 0.6 + np.median(rgb[alpha > 0.9], axis=0) * 0.4
    return np.dstack([rgb, alpha])


def leaf_atlas(cells):
    """Three clumps side by side, 1024 x 340."""
    out = np.zeros((340, 1024, 4), np.float32)
    for i, c in enumerate(cells):
        out[:, 2 + i * 341:2 + i * 341 + 340] = c
    return encode(out, 'PNG')


def bark_atlas(art, rect, face, tone=(1, 1, 1), even=0.6):
    """Left half bark, right half cut wood, 1024 x 512. `face` is (drawing, cx, cy, rx, ry) of a cut end."""
    u, v = grid(512, 512)
    x0, y0, x1, y1 = rect
    bark = sample(art[..., :3], x0 + u * (x1 - x0), y0 + v * (y1 - y0))
    # Take out the drawing's own broad light and shade, which would repeat round the trunk.
    col = bark.mean(axis=0, keepdims=True)
    k = 81
    pad = np.pad(col, ((0, 0), (k // 2, k // 2), (0, 0)), mode='edge')
    soft = np.stack([np.convolve(pad[0, :, c], np.ones(k) / k, 'valid') for c in range(3)], axis=1)[None]
    bark = bark * (1 + even * (soft.mean(axis=1, keepdims=True) / soft - 1)) * np.array(tone)
    src, cx, cy, rx, ry = face
    dx, dy = (u - 0.5) * 2, (v - 0.5) * 2
    wood = sample(src[..., :3], cx + dx * rx, cy + dy * ry)
    r = np.sqrt(dx ** 2 + dy ** 2)[..., None]
    wood = np.where(r > 0.93, np.array(tone) * np.array([0.3, 0.21, 0.14]), wood)
    return encode(np.clip(np.concatenate([bark, wood], axis=1), 0, 1), 'JPEG')


# ------------------------------------------------------------------ meshes
class Mesh:
    def __init__(self, name, material):
        self.name, self.material = name, material
        self.pos, self.nrm, self.uv, self.idx, self.col = [], [], [], [], []
        self.center, self.corner = [], []

    def add(self, pos, uv, tris, smooth=True, nrm=None):
        pos, tris = np.asarray(pos, float), np.asarray(tris, int)
        if nrm is None:
            face = np.cross(pos[tris[:, 1]] - pos[tris[:, 0]], pos[tris[:, 2]] - pos[tris[:, 0]])
            # Corners in the same place share a normal, so the seam up the bark does not show.
            _, key = np.unique(np.round(pos * 1e4).astype(np.int64), axis=0, return_inverse=True)
            key = key.reshape(-1)
            acc = np.zeros((key.max() + 1, 3))
            for c in range(3):
                np.add.at(acc, key[tris[:, c]], face)
            nrm = acc[key]
            nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
        base = len(self.pos)
        self.pos.extend(pos.tolist())
        self.nrm.extend(np.asarray(nrm).tolist())
        self.uv.extend(np.asarray(uv, float).tolist())
        self.idx.extend((tris + base).reshape(-1).tolist())


TILE = 0.85  # metres of trunk that one picture of bark covers


def zigzag(t):
    """Back and forth across the picture, so it repeats without a seam."""
    t = t % 2
    return np.where(t > 1, 2 - t, t)


def curve(points, n):
    """Points (x, y, z, radius) joined by a smooth curve, n steps a span."""
    p = np.array(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        for s in range(n + (i == len(p) - 3)):
            t = s / n
            a, b, c, d = p[i - 1:i + 3]
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.array(out)
    out[:, 3] = np.maximum(out[:, 3], 0.008)
    return out


def limb(mesh, pts, segs, seed, rough=0.05, cap_top=False, cap_bottom=False, roots=None, v0=0.0):
    """A trunk, branch or log along a curve of (x, y, z, radius). `roots` spreads the foot into root fingers."""
    rng = np.random.default_rng(seed)
    c, r = pts[:, :3], pts[:, 3]
    tan = np.gradient(c, axis=0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    side = np.cross(tan[0], [0, 0, 1.0]) if abs(tan[0][2]) < 0.8 else np.cross(tan[0], [1.0, 0, 0])
    ang = np.arange(segs + 1) / segs * TAU
    ph = rng.uniform(0, TAU, 4)
    ridges = 1 + rough * (np.sin(ang * 3 + ph[0]) + 0.7 * np.sin(ang * 5 + ph[1]))
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
    around = max(2, 2 * round(TAU * float(r.mean()) / TILE / 2 + 0.2))
    pos, uv = [], []
    rows = []
    for i in range(len(c)):
        side = side - tan[i] * side.dot(tan[i])
        side /= np.linalg.norm(side)
        up = np.cross(side, tan[i])
        rad = r[i] * (ridges + rough * 0.8 * np.sin(ang * 2 + length[i] * 2.3 + ph[2]))
        if roots:
            count, spread = roots
            h = max(0.0, c[i][1])
            finger = np.clip(np.cos(ang * count + ph[3] + 0.5 * np.sin(ang * 2 + ph[0])), 0, 1) ** 1.6
            rad = rad * (1 + 0.28 * math.exp(-h / 0.22)) + spread * finger * math.exp(-h / 0.115)
        rad[-1] = rad[0]
        ring = c[i] + np.cos(ang)[:, None] * side * rad[:, None] + np.sin(ang)[:, None] * up * rad[:, None]
        rows.append(ring)
        pos.extend(ring)
        uu = 0.004 + 0.492 * zigzag(ang / TAU * around)
        vv = np.full(segs + 1, 0.004 + 0.992 * float(zigzag((length[i] + v0) / TILE)))
        uv.extend(np.stack([uu, vv], axis=1))
    tris = []
    s1 = segs + 1
    for i in range(len(c) - 1):
        for s in range(segs):
            a, b, d, e = i * s1 + s, i * s1 + s + 1, (i + 1) * s1 + s, (i + 1) * s1 + s + 1
            tris += [(a, d, b), (b, d, e)]
    mesh.add(pos, uv, tris)
    for end, want in ((0, cap_bottom), (-1, cap_top)):
        if not want:
            continue
        ring = rows[end][:-1]
        n = tan[end] * (1 if end else -1)
        p = [c[end]] + list(ring)
        t = [(0.75, 0.5)] + [(0.75 + 0.24 * math.cos(a), 0.5 + 0.48 * math.sin(a)) for a in ang[:-1]]
        tri = [(0, 1 + s, 1 + (s + 1) % segs) for s in range(segs)]
        if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), n) < 0:
            tri = [(a, c, b) for a, b, c in tri]
        mesh.add(p, t, tri, nrm=np.tile(n, (len(p), 1)))


def card(mesh, center, w, h, cell, normal, shade, flip=False, yaw=None):
    """One leaf clump. Both sides are drawn, with the same light on them."""
    center = np.asarray(center, float)
    n = np.asarray(normal, float)
    n = n / np.linalg.norm(n)
    yaw = math.atan2(n[0], n[2]) if yaw is None else yaw
    right = np.array([math.cos(yaw), 0, -math.sin(yaw)])
    u0, u1 = (2 + cell * 341) / 1024, (2 + cell * 341 + 340) / 1024
    if flip:
        u0, u1 = u1, u0
    base = len(mesh.pos)
    for cx, cy, u, v in ((-1, -1, u0, 1), (1, -1, u1, 1), (1, 1, u1, 0), (-1, 1, u0, 0)):
        off = (cx * w / 2, cy * h / 2)
        mesh.pos.append((center + right * off[0] + np.array([0, off[1], 0])).tolist())
        mesh.nrm.append(n.tolist())
        mesh.uv.append((u, v))
        mesh.col.append(list(shade) + [1])
        mesh.center.append(center.tolist())
        mesh.corner.append(off)
    mesh.idx += [base + i for i in (0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2)]


def crown(mesh, puffs, seed, satellites=6, size=1.0, low=0.62, tone=0.86):
    """Leaf clumps for a list of puffs ((x, y, z), rx, ry, rz): one big clump in each with smaller ones all over it."""
    rng = np.random.default_rng(seed)
    centers = np.array([p[0] for p in puffs])
    middle = centers.mean(axis=0) - [0, 0.5, 0]
    y0, y1 = centers[:, 1].min() - 0.6, centers[:, 1].max() + 0.6
    reach = max(np.linalg.norm((centers - middle)[:, [0, 2]], axis=1).max() + 0.8, 0.5)

    def shade(p):
        # Sunlit on top, cool and dark low down and deep inside, like the back clumps of the drawings.
        up = (p[1] - y0) / (y1 - y0)
        out = min(1, np.linalg.norm((p - middle)[[0, 2]]) / reach)
        k = np.clip(low + 0.36 * up + 0.2 * out * up + rng.uniform(-0.05, 0.05), 0.5, 1.12)
        cool = 1 - np.clip((k - low) / 0.5, 0, 1)
        return tone * np.array([k * (1 - 0.12 * cool), k, k * (1 + 0.1 * cool)])

    for (c, rx, ry, rz) in puffs:
        c = np.array(c, float)
        r = np.array([rx, ry, rz])
        out = c - middle
        card(mesh, c, 2.3 * rx * size, 2.2 * ry * size, int(rng.integers(3)), out + [0, 0.9, 0], shade(c) * 0.86, rng.random() < 0.5)
        turn = rng.uniform(0, TAU)
        for i in range(satellites):
            # Spread over the puff, more above than below.
            y = 0.85 - 1.3 * (i + 0.5) / satellites
            a = turn + i * 2.39996
            ring = math.sqrt(max(0, 1 - y * y))
            d = np.array([math.cos(a) * ring, y, math.sin(a) * ring])
            p = c + d * r * 0.72
            s = rng.uniform(0.95, 1.25) * size
            card(mesh, p, 1.2 * rx * s, 1.12 * ry * s, int(rng.integers(3)), d * 0.8 + out * 0.5 + [0, 0.6, 0], shade(p), rng.random() < 0.5)


def spruce(mesh, tiers, seed):
    """Rings of drooping boughs: (height of their roots, length, how many)."""
    rng = np.random.default_rng(seed)
    y0, y1 = tiers[0][0], tiers[-1][0]
    for y, length, count in tiers:
        turn = rng.uniform(0, TAU)
        for i in range(count):
            a = turn + (i + rng.uniform(-0.15, 0.15)) / count * TAU
            l = length * rng.uniform(0.9, 1.1)
            out, side = np.array([math.cos(a), 0, math.sin(a)]), np.array([-math.sin(a), 0, math.cos(a)])
            w = max(0.28, TAU * length / count * 1.28)
            rise = rng.uniform(-0.05, 0.05)
            cell = int(rng.integers(3))
            k = 0.74 * (0.72 + 0.36 * (y - y0) / (y1 - y0)) * rng.uniform(0.94, 1.08)
            u0, u1 = (2 + cell * 341) / 1024, (2 + cell * 341 + 340) / 1024
            if rng.random() < 0.5:
                u0, u1 = u1, u0
            base = len(mesh.pos)
            steps = 4
            for s in range(steps + 1):
                t = s / steps
                # Out and down, with the tip lifting a little.
                drop = l * (0.34 * t + 0.62 * t * t - 0.22 * t ** 3)
                p = out * (0.04 + l * 0.93 * t) + [0, y + rise - drop, 0]
                for e in (-1, 1):
                    q = p + side * e * w / 2 * (0.55 + 0.45 * t) - [0, 0.1 * w, 0]
                    mesh.pos.append(q.tolist())
                    n = out * (0.55 + 0.3 * t) + side * e * 0.35 + [0, 0.75, 0]
                    mesh.nrm.append((n / np.linalg.norm(n)).tolist())
                    mesh.uv.append((u0 if e < 0 else u1, 0.01 + 0.98 * t))
                    b = k * (0.68 + 0.4 * t)
                    mesh.col.append([b * 0.96, b, b * 1.02, 1])
            for s in range(steps):
                a0, a1, b0, b1 = base + 2 * s, base + 2 * s + 1, base + 2 * s + 2, base + 2 * s + 3
                mesh.idx += [a0, a1, b0, a1, b1, b0, a0, b0, a1, a1, b0, b1]


# ------------------------------------------------------------------ glTF
def write(name, nodes, materials, folder=OUT, points=None):
    """
    nodes: (mesh, parent name or None). materials: {name: (image bytes, mime, cut out)}.
    points: {name: ((x, y, z), yaw)}, empty named places such as the slots of a building.
    """
    chunks, views, accs = [], [], []

    def view(data, target=None):
        off = sum(map(len, chunks))
        chunks.append(data + b'\0' * (-len(data) % 4))
        views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(data), **({'target': target} if target else {})})
        return len(views) - 1

    def acc(values, kind, width, index=False):
        a = np.asarray(values, np.uint32 if index else np.float32)
        a = a.reshape(-1) if index else a.reshape(-1, width)
        d = {'bufferView': view(a.tobytes(), 34963 if index else 34962), 'componentType': 5125 if index else 5126, 'count': len(a), 'type': kind}
        if kind == 'VEC3':
            d['min'], d['max'] = a.min(axis=0).tolist(), a.max(axis=0).tolist()
        accs.append(d)
        return len(accs) - 1

    used = [m for m in materials if any(n.material == m for n, _ in nodes)]
    images, mats = [], []
    for i, m in enumerate(used):
        data, mime, cut = materials[m]
        images.append({'bufferView': view(data), 'mimeType': mime, 'name': m})
        mats.append({'name': m, 'pbrMetallicRoughness': {'baseColorTexture': {'index': i}, 'metallicFactor': 0, 'roughnessFactor': 0.9}, **({'alphaMode': 'MASK', 'alphaCutoff': 0.45} if cut else {})})
    out, meshes, roots = [], [], []
    group = None
    tris = 0
    for mesh, parent in nodes:
        tris += len(mesh.idx) // 3
        attr = {'POSITION': acc(mesh.pos, 'VEC3', 3), 'NORMAL': acc(mesh.nrm, 'VEC3', 3), 'TEXCOORD_0': acc(mesh.uv, 'VEC2', 2)}
        if mesh.col:
            attr['COLOR_0'] = acc(mesh.col, 'VEC4', 4)
        if mesh.center:
            attr['_CENTER'] = acc(mesh.center, 'VEC3', 3)
            attr['_CORNER'] = acc(mesh.corner, 'VEC2', 2)
        meshes.append({'name': mesh.name, 'primitives': [{'attributes': attr, 'indices': acc(mesh.idx, 'SCALAR', 1, True), 'material': used.index(mesh.material)}]})
        out.append({'name': mesh.name, 'mesh': len(meshes) - 1})
        if parent:
            if group is None:
                out.append({'name': parent, 'translation': [0, CUT, 0], 'children': []})
                group = len(out) - 1
                roots.append(group)
            out[group]['children'].append(len(out) - 1 if out[-1].get('mesh') is not None else len(out) - 2)
        else:
            roots.append(len(out) - 1)
    for point, (at, yaw) in (points or {}).items():
        out.append({'name': point, 'translation': [float(c) for c in at], 'rotation': [0, math.sin(yaw / 2), 0, math.cos(yaw / 2)]})
        roots.append(len(out) - 1)
    blob = b''.join(chunks)
    doc = {
        'asset': {'version': '2.0', 'generator': 'evolution tools/blender/build_trees.py'}, 'scene': 0, 'scenes': [{'nodes': roots}], 'nodes': out, 'meshes': meshes,
        'materials': mats, 'textures': [{'source': i, 'sampler': 0} for i in range(len(images))], 'images': images,
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}],
    }
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, name + '.glb')
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(f'BUILT {name:14s} {tris:5d} triangles {os.path.getsize(path) / 1024:6.0f} KB')


def tree(name, trunk, limbs, seed, roots, mats, bark, leaves=None, rough=0.05, segs=14):
    """trunk: (x, y, z, r) from the ground up, with a point at the cut. limbs: lists of (x, y, z, r)."""
    stump, wood, leaf = Mesh('stump', bark), Mesh('trunk', bark), Mesh('leaves', 'leaves')
    pts = curve(trunk, 5)
    at = int(np.argmin(np.abs(pts[:, 1] - CUT)))
    # (One curve, cut in two: the two halves meet exactly, so a standing tree shows no join.)
    full = Mesh('x', bark)
    limb(full, pts, segs, seed, rough, roots=roots)
    s1 = segs + 1
    pos, nrm, uv = np.array(full.pos), np.array(full.nrm), np.array(full.uv)
    for mesh, a, b, lift in ((stump, 0, at, 0.0), (wood, at, len(pts) - 1, CUT)):
        rows = slice(a * s1, (b + 1) * s1)
        mesh.pos, mesh.nrm, mesh.uv = (pos[rows] - [0, lift, 0]).tolist(), nrm[rows].tolist(), uv[rows].tolist()
        mesh.idx = [i for q in range(b - a) for s in range(segs) for i in (q * s1 + s, (q + 1) * s1 + s, q * s1 + s + 1, q * s1 + s + 1, (q + 1) * s1 + s, (q + 1) * s1 + s + 1)]
    ring = pos[at * s1:at * s1 + segs]
    mid = pts[at, :3]
    ang = np.arange(segs) / segs * TAU
    t = [(0.75, 0.5)] + [(0.75 + 0.24 * math.cos(a), 0.5 + 0.48 * math.sin(a)) for a in ang]
    for mesh, lift, up in ((stump, 0.0, 1), (wood, CUT, -1)):
        p = np.vstack([mid, ring]) - [0, lift, 0]
        tri = [(0, 1 + s, 1 + (s + 1) % segs) for s in range(segs)]
        n = np.cross(p[tri[0][1]] - p[0], p[tri[0][2]] - p[0])[1]
        if n * up < 0:
            tri = [(a, c, b) for a, b, c in tri]
        mesh.add(p, t, tri, nrm=np.tile([0, up, 0], (len(p), 1)))
    for i, b in enumerate(limbs):
        b = np.array(b, float) - [0, CUT, 0, 0]
        limb(wood, curve(b, 3), 7 if b[0][3] > 0.07 else 5, seed * 10 + i, 0.05, cap_top=b[-1][3] > 0.03)
    nodes = [(stump, None), (wood, 'upper')]
    if leaves:
        leaves(leaf)
        leaf.pos = (np.array(leaf.pos) - [0, CUT, 0]).tolist()
        if leaf.center:
            leaf.center = (np.array(leaf.center) - [0, CUT, 0]).tolist()
        nodes.append((leaf, 'upper'))
    write(name, nodes, mats)


def main():
    art = {k: load(k) for k in ('tree_oak_a_front', 'tree_oak_b_front', 'tree_birch_a_front', 'tree_pine_a_front', 'tree_pine_b_front', 'stump_oak', 'stump_pine', 'stump_birch', 'log_oak')}
    rng = np.random.default_rng(5)
    cells = (340, 340)

    def clumps(name, rects, needles=False):
        return leaf_atlas([clump(art[name], r, cells, rng, needles) for r in rects])

    oak_wood = (art['log_oak'], 246, 632, 112, 148)
    JPG, PNG = 'image/jpeg', 'image/png'
    oak_bark = (bark_atlas(art['stump_oak'], (425, 410, 610, 600), oak_wood, (1.1, 1.12, 1.1)), JPG, False)
    pine_bark = (bark_atlas(art['stump_pine'], (385, 480, 690, 730), (art['stump_pine'], 506, 262, 215, 104), (1.12, 1.02, 0.94)), JPG, False)
    birch_bark = (bark_atlas(art['stump_birch'], (345, 400, 640, 690), (art['stump_birch'], 515, 205, 212, 84), (1, 1, 1), 1.0), JPG, False)
    dead_bark = (bark_atlas(art['stump_oak'], (425, 410, 610, 600), oak_wood, (1.02, 1.04, 1.06)), JPG, False)
    oak_a = (clumps('tree_oak_a_front', [(300, 222, 480, 340), (500, 318, 690, 462), (488, 138, 622, 238)]), PNG, True)
    oak_b = (clumps('tree_oak_b_front', [(505, 258, 690, 356), (265, 300, 470, 400), (690, 432, 835, 560)]), PNG, True)
    birch = (clumps('tree_birch_a_front', [(405, 172, 508, 242), (548, 338, 690, 425), (275, 392, 415, 468)]), PNG, True)
    pine_b = (clumps('tree_pine_b_front', [(492, 290, 680, 368), (350, 385, 520, 465), (420, 120, 560, 200)], True), PNG, True)
    pine_a = (leaf_atlas([bough(art['tree_pine_a_front'], r, cells, rng) for r in ((418, 590, 500, 700), (530, 590, 625, 705), (430, 460, 500, 570))]), PNG, True)

    # ----- Oaks: a stout trunk forking into heavy limbs -----
    tree(
        'tree_oak_a',
        [(0, -0.05, 0, 0.42), (0, 0.2, 0, 0.36), (0, CUT, 0, 0.325), (0.03, 1.35, 0.02, 0.3), (0.05, 1.95, -0.01, 0.31), (0.02, 2.5, 0, 0.26), (0, 3.2, 0, 0.15), (0, 3.9, 0, 0.07)],
        [
            [(0.0, 1.85, 0, 0.2), (-0.6, 2.35, 0.2, 0.15), (-1.15, 2.75, 0.4, 0.1), (-1.5, 3.2, 0.45, 0.04)],
            [(0.05, 1.95, 0, 0.19), (0.62, 2.5, -0.15, 0.14), (1.2, 2.85, -0.3, 0.09), (1.6, 3.3, -0.3, 0.04)],
            [(0.02, 2.1, 0, 0.17), (-0.2, 2.75, -0.55, 0.12), (-0.45, 3.4, -1.05, 0.05)],
            [(0.02, 2.15, 0, 0.16), (0.2, 2.8, 0.55, 0.11), (0.5, 3.3, 1.0, 0.05)],
            [(-0.6, 2.35, 0.2, 0.09), (-0.95, 2.45, -0.15, 0.06), (-1.5, 2.85, -0.35, 0.03)],
            [(0.62, 2.5, -0.15, 0.08), (1.05, 2.6, 0.2, 0.06), (1.55, 2.95, 0.4, 0.03)],
        ],
        11, (5, 0.42), {'oak': oak_bark, 'leaves': oak_a}, 'oak',
        lambda m: crown(m, [
            ((0.0, 4.75, 0.0), 1.25, 1.0, 1.2), ((-1.3, 3.75, 0.4), 1.15, 0.9, 1.05), ((1.35, 3.8, -0.25), 1.15, 0.9, 1.05), ((-0.45, 3.95, -1.15), 1.1, 0.9, 1.05),
            ((0.52, 3.8, 1.15), 1.1, 0.88, 1.05), ((-0.85, 4.6, -0.4), 0.95, 0.8, 0.9), ((0.9, 4.55, 0.45), 0.95, 0.8, 0.9), ((-1.75, 3.1, -0.35), 0.8, 0.6, 0.75), ((1.75, 3.15, 0.4), 0.8, 0.6, 0.75), ((-0.2, 3.35, 0.2), 1.0, 0.7, 1.0),
        ], 31),
        0.06,
    )
    tree(
        'tree_oak_b',
        [(0, -0.05, 0, 0.36), (0, 0.2, 0, 0.31), (0, CUT, 0, 0.275), (0.12, 1.45, 0.05, 0.25), (0.2, 2.3, 0.08, 0.23), (0.1, 3.2, 0.02, 0.17), (0.05, 4.1, 0, 0.1), (0.05, 4.9, 0, 0.04)],
        [
            [(0.1, 1.5, 0.05, 0.12), (-0.4, 1.9, 0.18, 0.08), (-0.95, 2.35, 0.3, 0.035)],
            [(0.18, 2.1, 0.07, 0.15), (0.75, 2.45, -0.12, 0.1), (1.3, 3.0, -0.3, 0.04)],
            [(0.14, 2.75, 0.04, 0.14), (-0.5, 3.3, -0.22, 0.1), (-1.05, 3.9, -0.4, 0.04)],
            [(0.08, 3.05, 0.02, 0.13), (0.35, 3.7, 0.4, 0.09), (0.75, 4.2, 0.65, 0.04)],
            [(0.75, 2.45, -0.12, 0.06), (1.15, 2.55, 0.2, 0.04), (1.55, 2.9, 0.15, 0.025)],
        ],
        21, (5, 0.36), {'oak': oak_bark, 'leaves': oak_b}, 'oak',
        lambda m: crown(m, [
            ((0.05, 5.3, -0.05), 1.2, 0.95, 1.1), ((-1.1, 4.35, -0.35), 1.15, 0.8, 1.05), ((0.9, 4.65, 0.6), 1.05, 0.8, 0.98), ((1.45, 3.45, -0.25), 1.0, 0.7, 0.92),
            ((-1.05, 2.65, 0.3), 0.8, 0.52, 0.74), ((0.15, 4.3, -0.95), 0.96, 0.74, 0.92), ((-0.35, 4.2, 0.9), 0.92, 0.72, 0.88), ((0.7, 5.1, -0.45), 0.86, 0.7, 0.84),
        ], 32),
        0.06,
    )
    # ----- Spruce: a straight trunk in rings of drooping boughs -----
    tiers = []
    for i in range(11):
        t = i / 10
        tiers.append((2.75 + 4.2 * t ** 0.95, 1.95 * (1 - t) ** 0.85 + 0.34, round(9 - 4 * t)))
    tree(
        'tree_pine_a',
        [(0, -0.05, 0, 0.33), (0, 0.2, 0, 0.285), (0, CUT, 0, 0.25), (0, 1.8, 0, 0.215), (0, 3.6, 0, 0.14), (0, 5.4, 0, 0.07), (0, 6.95, 0, 0.015)],
        [[(0, 1.3, 0, 0.045), (0.25, 1.38, 0.06, 0.03), (0.45, 1.3, 0.1, 0.012)], [(0, 1.45, 0, 0.045), (-0.25, 1.52, -0.05, 0.03), (-0.42, 1.42, -0.08, 0.012)]],
        31, (5, 0.34), {'pine': pine_bark, 'leaves': pine_a}, 'pine', lambda m: spruce(m, tiers, 33),
    )
    # ----- Old pine: a bare bent trunk with flat plates of needles -----
    tree(
        'tree_pine_b',
        [(0, -0.05, 0, 0.34), (0, 0.2, 0, 0.29), (0, CUT, 0, 0.25), (-0.14, 1.65, 0.04, 0.225), (-0.06, 2.75, 0.02, 0.2), (0.12, 3.95, -0.04, 0.155), (0.04, 5.35, -0.02, 0.1), (-0.02, 6.6, 0, 0.035)],
        [
            [(-0.1, 2.1, 0.03, 0.1), (0.18, 2.35, 0.06, 0.075), (0.36, 2.6, 0.08, 0.06)],
            [(0.04, 3.2, 0, 0.11), (-0.5, 3.45, 0.14, 0.075), (-1.2, 3.65, 0.28, 0.03)],
            [(0.12, 4.1, -0.04, 0.1), (0.58, 4.35, -0.14, 0.07), (1.2, 4.6, -0.22, 0.03)],
            [(0.06, 5.0, -0.02, 0.08), (-0.4, 5.25, -0.25, 0.055), (-0.9, 5.5, -0.48, 0.025)],
            [(0.1, 4.6, 0, 0.07), (0.3, 4.95, 0.4, 0.05), (0.5, 5.2, 0.75, 0.025)],
            [(0.1, 3.8, 0, 0.07), (-0.05, 4.1, -0.45, 0.05), (-0.25, 4.4, -0.85, 0.025)],
        ],
        41, (5, 0.36), {'pine': pine_bark, 'leaves': pine_b}, 'pine',
        lambda m: crown(m, [
            ((-1.1, 3.85, 0.25), 1.15, 0.5, 1.0), ((1.15, 4.8, -0.2), 1.15, 0.52, 1.0), ((-0.8, 5.68, -0.45), 1.05, 0.5, 0.95), ((0.5, 5.4, 0.72), 0.95, 0.48, 0.9),
            ((-0.25, 4.6, -0.82), 0.95, 0.46, 0.9), ((0.0, 6.5, 0.0), 1.1, 0.6, 1.0), ((-0.02, 7.1, 0.0), 0.7, 0.5, 0.65),
        ], 34, satellites=7, size=1.12),
    )
    tree(
        'tree_birch_a',
        [(0, -0.05, 0, 0.25), (0, 0.2, 0, 0.215), (0, CUT, 0, 0.185), (-0.04, 1.55, 0.02, 0.165), (0.02, 2.55, 0, 0.14), (0.05, 3.65, -0.03, 0.1), (0.02, 4.9, 0, 0.035)],
        [
            [(0, 2.15, 0, 0.085), (-0.42, 2.75, 0.18, 0.06), (-0.9, 3.5, 0.35, 0.025)],
            [(0.03, 2.6, 0, 0.085), (0.45, 3.2, -0.15, 0.06), (0.88, 3.85, -0.28, 0.025)],
            [(0.04, 3.2, -0.02, 0.07), (-0.32, 3.85, -0.3, 0.045), (-0.65, 4.5, -0.6, 0.02)],
            [(0.04, 3.35, -0.02, 0.07), (0.28, 4.0, 0.36, 0.045), (0.55, 4.6, 0.64, 0.02)],
        ],
        51, (5, 0.24), {'birch': birch_bark, 'leaves': birch}, 'birch',
        lambda m: crown(m, [
            ((0.0, 5.25, 0.0), 1.0, 0.82, 0.95), ((-0.95, 3.75, 0.38), 0.85, 0.62, 0.8), ((0.95, 4.1, -0.3), 0.88, 0.66, 0.84), ((-0.68, 4.75, -0.6), 0.88, 0.7, 0.84),
            ((0.6, 4.8, 0.65), 0.84, 0.66, 0.8), ((-0.4, 4.5, 0.68), 0.76, 0.58, 0.74), ((0.42, 4.55, -0.64), 0.76, 0.58, 0.74),
        ], 35, low=0.68, tone=0.74),
        0.03, 12,
    )
    tree(
        'tree_dead_a',
        [(0, -0.05, 0, 0.4), (0, 0.2, 0, 0.34), (0, CUT, 0, 0.3), (0.1, 1.35, 0.06, 0.27), (-0.08, 2.2, 0.02, 0.23), (-0.16, 3.05, -0.08, 0.17), (0.06, 3.95, -0.04, 0.1), (0.18, 5.1, 0.04, 0.015)],
        [
            [(0.08, 1.5, 0.05, 0.13), (0.62, 1.85, 0.18, 0.08), (1.0, 2.1, 0.3, 0.05), (1.3, 2.6, 0.4, 0.012)],
            [(-0.04, 2.0, 0.02, 0.15), (-0.7, 2.4, 0.2, 0.095), (-1.2, 2.5, 0.3, 0.055), (-1.7, 2.85, 0.35, 0.012)],
            [(-0.7, 2.4, 0.2, 0.07), (-1.0, 2.85, -0.05, 0.045), (-1.45, 3.45, -0.25, 0.01)],
            [(-0.12, 2.7, -0.05, 0.13), (0.55, 3.2, -0.28, 0.08), (1.0, 3.45, -0.4, 0.045), (1.45, 3.95, -0.5, 0.01)],
            [(0.55, 3.2, -0.28, 0.06), (0.95, 3.65, 0.15, 0.035), (1.15, 4.3, 0.4, 0.01)],
            [(-0.1, 3.3, -0.06, 0.09), (-0.58, 3.9, -0.42, 0.055), (-0.75, 4.35, -0.5, 0.03), (-1.1, 4.8, -0.7, 0.008)],
            [(0.02, 3.8, -0.04, 0.07), (-0.28, 4.4, 0.36, 0.04), (-0.5, 5.1, 0.55, 0.008)],
            [(0.06, 4.1, -0.02, 0.06), (0.48, 4.5, -0.22, 0.035), (0.85, 5.1, -0.32, 0.008)],
            [(1.0, 2.1, 0.3, 0.035), (1.35, 2.15, 0.1, 0.02), (1.7, 2.4, 0.0, 0.008)],
            [(-1.2, 2.5, 0.3, 0.035), (-1.5, 2.45, 0.6, 0.02), (-1.75, 2.65, 0.85, 0.008)],
        ],
        61, (6, 0.42), {'dead': dead_bark}, 'dead', None, 0.09,
    )

    # ----- What is left of them, and what is cut from them -----
    barks = {'oak': (oak_bark, 0.36, 0.42), 'pine': (pine_bark, 0.3, 0.36), 'birch': (birch_bark, 0.225, 0.26), 'dead': (dead_bark, 0.33, 0.42)}
    for i, (k, (bark, r, spread)) in enumerate(barks.items()):
        if k != 'dead':
            m = Mesh('stump', k)
            limb(m, curve([(0, -0.05, 0, r * 1.25), (0, 0.2, 0, r * 1.08), (0, 0.45, 0, r), (0, 0.65, 0, r)], 3), 16, 70 + i, 0.05, cap_top=True, roots=(5, spread))
            write('stump_' + k, [(m, None)], {k: bark})
        m = Mesh('log', k)
        r = 0.098 if k == 'birch' else 0.112
        limb(m, curve([(-0.33, r, 0, r * 1.02), (-0.1, r + 0.005, 0.004, r), (0.12, r, -0.003, r * 0.98), (0.33, r, 0, r * 0.96)], 2), 12, 80 + i, 0.035, cap_top=True, cap_bottom=True)
        limb(m, curve([(-0.06, r * 1.4, 0, r * 0.36), (-0.03, r * 2.0, 0.02, r * 0.3), (0.0, r * 2.4, 0.03, r * 0.27)], 2), 6, 90 + i, 0.03, cap_top=True)
        write('log_' + k, [(m, None)], {k: bark})

    sap, leaf = Mesh('sapling', 'oak'), Mesh('leaves', 'leaves')
    limb(sap, curve([(0, -0.03, 0, 0.06), (0.02, 0.3, 0.01, 0.045), (-0.02, 0.7, -0.01, 0.035), (0.02, 1.15, 0.01, 0.02)], 3), 7, 71, 0.04, roots=(4, 0.07))
    for i, b in enumerate(([(0, 0.5, 0, 0.026), (-0.18, 0.68, 0.08, 0.018), (-0.36, 0.86, 0.14, 0.01)], [(0.01, 0.68, 0, 0.026), (0.2, 0.84, -0.08, 0.018), (0.38, 1.0, -0.14, 0.01)])):
        limb(sap, curve(b, 3), 5, 72 + i, 0.03)
    crown(leaf, [((0.02, 1.3, 0), 0.36, 0.3, 0.34), ((-0.38, 0.95, 0.14), 0.28, 0.22, 0.26), ((0.4, 1.08, -0.14), 0.28, 0.22, 0.26), ((0, 1.05, 0.28), 0.24, 0.2, 0.24)], 36, satellites=4, low=0.8)
    write('tree_sapling', [(sap, None), (leaf, None)], {'oak': oak_bark, 'leaves': oak_a})

    leaf = Mesh('leaves', 'leaves')
    crown(leaf, [((0, 0.5, 0), 0.62, 0.5, 0.6), ((0.5, 0.34, 0.14), 0.45, 0.36, 0.44), ((-0.46, 0.34, 0.2), 0.46, 0.38, 0.44), ((0.06, 0.32, -0.46), 0.44, 0.36, 0.42)], 37, satellites=6, low=0.62, tone=0.8)
    write('bush_a', [(leaf, None)], {'leaves': oak_a})
    leaf = Mesh('leaves', 'leaves')
    crown(leaf, [((0, 0.36, 0), 0.5, 0.4, 0.48), ((0.42, 0.46, -0.1), 0.46, 0.42, 0.44), ((-0.4, 0.28, -0.14), 0.4, 0.32, 0.38)], 38, satellites=6, low=0.6, tone=0.62)
    write('bush_b', [(leaf, None)], {'leaves': birch})


if __name__ == '__main__':
    main()
