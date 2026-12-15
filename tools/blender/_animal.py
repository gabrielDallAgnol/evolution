"""
Build an animal from its generated shape and its four drawings: what all of them share. (Made for
four legs; a fish or a bird says `grounded=False`, and then nothing is asked of its feet.)
build_rabbit.py is the example: each animal has its own small file that says where its joints and
eyes are and what is special about it, and calls `build`.

  <part>_body   skinned, one 1024 texture painted from the drawings
  <part>_eyes   skinned to the head, coloured by vertex, with a shape key for each expression
There are no clips: the bones are moved by code in the game.

Everything is done at the generator's own scale (about 2 across, nose toward -y) and brought to size
at the end. The generator makes painted fur into crumbs on the surface: they are smoothed away, and
the paint carries the fur.
"""
import math
import os
import sys
from dataclasses import dataclass, field
from typing import Callable

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import DEFAULT_PROJECT, REPO_ROOT, clear_scene, ensure_dir, log, tri_count  # noqa: E402

ATLAS = 1024


@dataclass
class Animal:
    name: str                     # the drawings' folder, the raw shape and the .glb
    part: str                     # what its meshes are called
    height: float                 # metres, to its highest point
    triangles: int
    # (name, parent, head, tail, has a side). Points are (across, along with the nose at -1, up),
    # read off the side drawing. Those with a side are made twice.
    bones: list
    # The drawn eyes are painted over with the fur round them, since the eyes are their own mesh:
    # (drawing, middle across and down, half width and height), in pixels of the 1024 drawings.
    drawn_eyes: list
    eye: dict                     # y, z: its middle. across, up: half its size. iris: its colour, linear. pupil: 0..1
    keeps_shape: Callable         # (points) -> 0..1 where the smoothing must leave the shape alone
    keeps_ink: Callable           # (drawing, across, down) -> where ink lines inside a drawing are wanted
    skin_rule: Callable           # (x, y, z, weights) -> weights, for what Blender's own do not get right
    middle: float = 0.10          # how far along the pivot is: the middle of its feet
    waist: tuple = (0.0, 0.1)     # front feet are before the first, hind feet behind the second
    voxel: float = 0.0115
    trusts: Callable = None       # (drawing, points) -> 0..1, where a drawing is not to be believed. None: everywhere
    warp: Callable = None         # (drawing, points) -> (along the picture, up): how far off the drawing has that point
    dyes: Callable = None         # (points, colours) -> colours, for a part painted by hand and not from the drawings
    strict: bool = False          # take nothing from a drawing for points that fall outside its outline
    detail: Callable = None       # (points) -> 0..1, where more of the triangles should go
    eyes: Callable = None         # (body, animal) -> the eyes' object, in place of the flat ones made here
    extras: Callable = None       # (body, animal) -> [(object, bones)], more meshes, with the weights on them
    grounded: bool = True         # stands on four feet, with the pivot on the ground under it
    level: float = 0.0            # not grounded: the height of the pivot, at the generator's scale
    prepare: Callable = None      # (body) -> None, mends the raw shape before anything else is done to it
    apart: Callable = None        # (points) -> 0..1, thin parts laid over the body, which need a place of their own in the texture
    morphs: Callable = None       # (points, normals) -> {name: points}, shapes the body can take
    shape: str = field(init=False)
    art: str = field(init=False)
    out: str = field(init=False)

    def __post_init__(self):
        self.shape = os.path.join(DEFAULT_PROJECT, 'raw', self.name + '_shape_white.glb')
        self.art = os.path.join(REPO_ROOT, 'public', 'assets', 'reference', self.name)
        self.out = os.path.join(REPO_ROOT, 'public', 'assets', 'creatures', self.name + '.glb')


A: Animal = None


def ease(a, lo, hi):
    """0 at `lo`, 1 at `hi`, straight between."""
    return np.clip((a - lo) / (hi - lo), 0, 1)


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
    bpy.ops.import_scene.gltf(filepath=A.shape)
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
    if A.prepare:
        A.prepare(o)
    modify(o, 'REMESH', mode='VOXEL', voxel_size=A.voxel)
    keep_largest()
    # Smoothed hard where fur was modelled, and hardly at all where the animal says it must keep its shape.
    fur = 1 - A.keeps_shape(coords(o))
    group = o.vertex_groups.new(name='fur')
    for i, w in enumerate(fur):
        group.add([i], float(w), 'REPLACE')
    modify(o, 'SMOOTH', factor=0.5, iterations=34, vertex_group='fur')
    modify(o, 'SMOOTH', factor=0.5, iterations=3)
    if A.detail:
        # The whole of it thinned some way, and then only what has no small shapes. (With a group the
        # modifier takes everything it can from there first, so there must be plenty left to take.)
        modify(o, 'DECIMATE', decimate_type='COLLAPSE', ratio=2.4 * A.triangles / tri_count(o))
        group = o.vertex_groups.new(name='detail')
        for i, w in enumerate(A.detail(coords(o))):
            group.add([i], float(1 - w), 'REPLACE')
        modify(o, 'DECIMATE', decimate_type='COLLAPSE', ratio=A.triangles / tri_count(o), vertex_group='detail', vertex_group_factor=1.0)
    else:
        modify(o, 'DECIMATE', decimate_type='COLLAPSE', ratio=A.triangles / tri_count(o))
    o.vertex_groups.clear()
    for a in [a.name for a in o.data.attributes if a.name.startswith('UV')]:
        o.data.attributes.remove(o.data.attributes[a])
    o.data.shade_smooth()
    o.name = o.data.name = A.part + '_body'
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
    im = bpy.data.images.load(os.path.join(A.art, name + '.png'))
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
    for view, cx, cy, rx, ry in A.drawn_eyes:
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
    ink[A.keeps_ink(name, xx, yy)] = 0
    a = a + (wide - a) * (ink * (0.55 if name in ('left', 'right') else 1))[..., None]
    # The ink round the edge is dropped (the game draws its own) and the colour inside it grown out.
    inside = ~out
    for _ in range(7):
        inside &= np.roll(inside, 1, 0) & np.roll(inside, -1, 0) & np.roll(inside, 1, 1) & np.roll(inside, -1, 1)
    return spread(a, inside, 60), box, ~out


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
    if A.apart:
        # A thin part lying over the body faces the same way as what is behind it, and the two are laid
        # out on top of each other. So it is laid out by itself, and then all of it is packed together.
        far = A.apart(co) > 0.5
        own = np.array([far[list(p.vertices)].mean() > 0.5 for p in me.polygons])
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.context.tool_settings.mesh_select_mode = (False, False, True)
        for which in (own, ~own):
            bpy.ops.mesh.select_all(action='DESELECT')
            bpy.ops.object.mode_set(mode='OBJECT')
            me.polygons.foreach_set('select', which)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(margin=0.004)
        bpy.ops.object.mode_set(mode='OBJECT')
        me = o.data
    normals = np.array([v.normal[:] for v in me.vertices])
    tree = BVHTree.FromPolygons([Vector(c) for c in co], [tuple(p.vertices) for p in me.polygons])
    lo, hi = co.min(0), co.max(0)

    views = []
    for name, (to, across) in VIEWS.items():
        px, box, figure = drawing(name)
        along = co @ np.array(across, float)
        views.append((px, box, np.array(to, float), np.array(across, float), along.min(), along.max(), name, figure))

    def look(p, n):
        """Colour of points of the surface, and how well the drawings see them (0..1)."""
        colour, weight, best = np.zeros((len(p), 3)), np.zeros(len(p)), np.zeros(len(p))
        for px, (x0, x1, y0, y1), to, across, a0, a1, name, figure in views:
            facing = np.clip(n @ to, 0, 1)
            if A.trusts:
                facing = facing * A.trusts(name, p)
            cam = Vector(to)
            for i in np.nonzero(facing > 0.2)[0]:
                if tree.ray_cast(Vector(p[i] + n[i] * 0.012), cam)[0] is not None:
                    facing[i] = 0
            off, rise = A.warp(name, p) if A.warp else (0, 0)
            u = np.clip(x0 + (p @ across + off - a0) / (a1 - a0) * (x1 - x0), 0, 1022.9)
            v = np.clip(y0 + (hi[2] - p[:, 2] - rise) / (hi[2] - lo[2]) * (y1 - y0), 0, 1022.9)
            i, j = u.astype(int), v.astype(int)
            if A.strict:
                facing = facing * figure[j, i]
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
    owner = np.full((ATLAS, ATLAS), -1)
    shared = []
    for number, t in enumerate(me.loop_triangles):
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
        # Well inside two triangles at once: two places on the body with one place in the texture.
        deep = bary.min(-1) > 0.02
        there = owner[gy[deep], gx[deep]]
        shared += [(x, y, number, int(other)) for x, y, other in zip(gx[deep], gy[deep], there) if other >= 0]
        owner[gy[deep], gx[deep]] = number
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
    texels = drawn * sure[:, None] + mix(vcol) * (1 - sure[:, None])
    if A.dyes:
        texels = A.dyes(mix(co), texels)
    atlas[at[:, 0], at[:, 1]] = texels
    filled[at[:, 0], at[:, 1]] = True
    atlas = spread(atlas, filled, 12)
    atlas[~filled & (atlas.sum(2) == 0)] = vcol.mean(0)
    log(f'paint: {100 * sure.mean():.0f}% of the surface straight from the drawings, the rest from the colour round it')

    # How much of the texture two places share, and where on the body the worst of it is.
    tris = np.array([t.vertices[:] for t in me.loop_triangles])
    middles = co[tris].mean(1)
    over = 100 * len({(x, y) for x, y, _, _ in shared}) / max(1, (owner >= 0).sum())
    spots = {}
    for _, _, a, b in shared:
        key = tuple(tuple(round(float(v) * 5) / 5 for v in middles[k]) for k in (a, b))
        spots[key] = spots.get(key, 0) + 1
    LAPS.update(share=over, worst=sorted(spots.items(), key=lambda s: -s[1])[:3])

    im = bpy.data.images.new(A.name, ATLAS, ATLAS)
    im.pixels.foreach_set(np.dstack([atlas, np.ones((ATLAS, ATLAS))]).astype(np.float32).ravel())
    im.pack()
    m = bpy.data.materials.new(A.part + '_body')
    m.use_nodes = True
    tex = m.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = im
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 1
    m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    me.materials.clear()
    me.materials.append(m)


# ---------------------------------------------------------------------------------- the eyes
INK, BLACK, WHITE = (0.020, 0.011, 0.008), (0.008, 0.005, 0.004), (1, 1, 1)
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
    pupil = A.eye.get('pupil', 0.56)
    rings = [0, 0.3 if pupil > 0.4 else pupil / 2, pupil, 0.6, 0.84, 0.88, 1.0]
    around = 28
    colours = [BLACK, BLACK, A.eye['iris'], A.eye['iris'], INK, INK]       # between one ring and the next
    verts, faces, paints, shapes = [], [], [], {k: [] for k in EXPRESSIONS}
    for side in (1, -1):
        hit, normal, _, _ = tree.ray_cast(Vector((side * 2, A.eye['y'], A.eye['z'])), Vector((-side, 0, 0)))
        if hit is None:
            sys.exit('[evolution] the eye misses the head')
        # The way the head faces there, evened out over the whole eye.
        normal = Vector()
        for k in range(16):
            t = math.tau * k / 16
            h = tree.ray_cast(Vector((side * 2, A.eye['y'] + 0.07 * math.cos(t), A.eye['z'] + 0.07 * math.sin(t))), Vector((-side, 0, 0)))
            if h[0] is not None:
                normal += h[1]
        normal.normalize()
        up = (Vector((0, 0, 1)) - normal * normal.z).normalized()
        nose = up.cross(normal) * (1 if up.cross(normal).y < 0 else -1)

        def lay(a, b, lift):
            p = hit + nose * (a * A.eye['across']) + up * (b * A.eye['up'])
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

    me = bpy.data.meshes.new(A.part + '_eyes')
    me.from_pydata(verts, [], faces)
    layer = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for p, c in zip(me.polygons, paints):
        for l in p.loop_indices:
            layer.data[l].color = (*c, 1)
    me.shade_smooth()
    m = bpy.data.materials.new(A.part + '_eyes')
    m.use_nodes = True
    node = m.node_tree.nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'Color'
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 1
    m.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    me.materials.append(m)
    o = bpy.data.objects.new(A.part + '_eyes', me)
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
    arm = bpy.data.armatures.new(A.part)
    rig = bpy.data.objects.new(A.part, arm)
    bpy.context.scene.collection.objects.link(rig)
    activate(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    sided = {b[0] for b in A.bones if b[4]}
    for name, parent, head, tail, has_side in A.bones:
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
        w = A.skin_rule(x, y, z, w)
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
              ('triangles', tri_count(body) <= A.triangles * 1.05)]
    where = '; '.join(f'{a} and {b}, {n} texels' for (a, b), n in LAPS['worst'])
    checks.append((f"no paint shared: {LAPS['share']:.2f}% of the texture, at most {LAPS_MOST}%" + (f'. Between (across, along, up) {where}. Give the thinner part a place of its own with `apart`' if LAPS['share'] > LAPS_MOST else ''), LAPS['share'] <= LAPS_MOST))
    if A.grounded:
        co = coords(body)
        low = co[:, 2].min()
        feet = [co[(np.sign(co[:, 0]) == s) & on][:, 2].min() - low for s in (1, -1) for on in (co[:, 1] < A.waist[0], co[:, 1] > A.waist[1])]
        checks.append((f'four feet on the ground (within {max(feet) / SCALE_BACK * 1000:.1f} mm)', max(feet) / SCALE_BACK < 0.008))
    bm.free()
    for what, ok in checks:
        log(f'{"ok  " if ok else "FAIL"} {what}')
    return all(ok for _, ok in checks)


SCALE_BACK = 1.0
# The paint of one place landing on another: the share of the texture in percent, and between which places. Filled in by `paint`.
LAPS = {'share': 0.0, 'worst': []}
# More than this and patches of one part show on another (found on the fish: its belly on its side fin).
LAPS_MOST = 0.2


def build(animal):
    """Build one animal and write its .glb. Stops Blender with an error if it is not right."""
    global SCALE_BACK, A
    A = animal
    for need in (A.shape, os.path.join(A.art, 'front.png')):
        if not os.path.isfile(need):
            sys.exit(f'[evolution] missing: {need}')
    clear_scene()
    body = build_body()
    co = coords(body)
    SCALE_BACK = (co[:, 2].max() - co[:, 2].min()) / A.height
    paint(body)
    eyes = A.eyes(body, A) if A.eyes else build_eyes(body)
    extras = A.extras(body, A) if A.extras else []
    rig = build_bones(body, eyes)
    if A.morphs:
        normals = np.array([v.normal[:] for v in body.data.vertices])
        body.shape_key_add(name='Basis')
        for name, points in A.morphs(co, normals).items():
            key = body.shape_key_add(name=name)
            key.value = 0
            key.data.foreach_set('co', np.asarray(points, np.float32).ravel())
    for o, weights in extras:
        for bone, some in weights.items():
            group = o.vertex_groups.new(name=bone)
            for i, w in some:
                group.add([i], w, 'REPLACE')
        o.parent = rig
        o.modifiers.new('Armature', 'ARMATURE').object = rig
    good = report(body)
    # To size, standing on the ground, with the middle of its feet over the pivot.
    s = 1 / SCALE_BACK
    to = Matrix.Scale(s, 4) @ Matrix.Translation((0, -A.middle, -(co[:, 2].min() if A.grounded else A.level)))
    rig.matrix_world = to
    activate(rig)
    for o in (body, eyes, *(o for o, _ in extras)):
        o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='SELECT')
    ensure_dir(os.path.dirname(A.out))
    bpy.ops.export_scene.gltf(filepath=A.out, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                              export_morph=True, export_morph_normal=bool(A.morphs), export_skins=True, export_image_format='JPEG', export_jpeg_quality=90)
    d = body.dimensions
    log(f'{A.name}: {d.x:.3f} wide, {d.y:.3f} long, {d.z:.3f} high, body {tri_count(body)} + eyes {tri_count(eyes)} triangles; {os.path.getsize(A.out) // 1024} KB')
    if not good:
        sys.exit('[evolution] the report has a failure')

