# Take the hair off a VRoid Studio model (.vrm, read as glTF) and fit it to a body's bald head, for
# src/game/hero/heroHairMesh.ts. See docs/hairstyle-art.md, "Hair from VRoid Studio".
#   cp <model>.vrm scratch/vroid/<style>.glb
#   Blender -b --factory-startup --python-exit-code 1 --python tools/blender/fit_vrm_hair.py -- \
#     public/assets/armour/set_hero_base.glb scratch/vroid/<style>.glb public/assets/hero/hair/hero_base_<style>.glb scratch/vroid/<style>
# The VRoid head above the nose (the cranium the hair sits on) is matched to the body's, axis by axis; then any point of
# the hair that falls inside the body's head is pushed out to 3 mm over it. The hair keeps its own locks, UVs and
# textures (colour, and the band of shine as the emissive map).
import bpy, sys, os, json, numpy as np, mathutils
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]
BODY, VRM, OUT, PIC = a[:4]
CLEAR = float(os.environ.get('HAIR_CLEAR', '0.003'))     # how far over the scalp the hair must stay
log = lambda *x: print('FIT', *x, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=BODY)
barm = next((o for o in bpy.context.scene.objects if o.type == 'ARMATURE'), None)
if barm: barm.data.pose_position = 'REST'
body = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
bpy.context.view_layer.update()


def verts(o):
    dg = bpy.context.evaluated_depsgraph_get(); m = o.evaluated_get(dg).to_mesh()
    P = np.array([(o.matrix_world @ v.co)[:] for v in m.vertices]); o.evaluated_get(dg).to_mesh_clear(); return P


def weights(o, names):
    idx = {o.vertex_groups[n].index for n in names if n in o.vertex_groups}
    w = np.zeros(len(o.data.vertices))
    for v in o.data.vertices:
        w[v.index] = sum(g.weight for g in v.groups if g.group in idx)
    return w


def verts_of(o, keep):
    """The points of the faces whose material name passes `keep`."""
    dg = bpy.context.evaluated_depsgraph_get(); m = o.evaluated_get(dg).to_mesh()
    names = [s.material.name if s.material else '' for s in o.material_slots]
    idx = sorted({i for p in m.polygons if keep(names[p.material_index]) for i in p.vertices})
    P = np.array([(o.matrix_world @ m.vertices[i].co)[:] for i in idx]).reshape(-1, 3); o.evaluated_get(dg).to_mesh_clear(); return P


def cranium(P, nose_z):
    """The head above the nose: centre and half-sizes of its box (x across, y depth, z up)."""
    C = P[P[:, 2] > nose_z]
    lo, hi = C.min(0), C.max(0); lo[2] = nose_z
    return (lo + hi) / 2, (hi - lo) / 2


B = verts(body)
H = B[weights(body, ['mixamorig:Head']) > 0.5]
mid = H[np.abs(H[:, 0]) < 0.02]
bnose = mid[np.argmin(mid[:, 1])]                 # the body faces -y
bc, ba = cranium(H, bnose[2])
log('body nose', bnose.round(3), 'cranium centre', bc.round(3), 'half', ba.round(3))

# The VRoid model, at rest, turned to face -y as the body does (VRM 0.x faces +y in Blender)
before = set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=VRM)
new = [o for o in bpy.context.scene.objects if o not in before]
varm = next(o for o in new if o.type == 'ARMATURE'); varm.data.pose_position = 'REST'
bpy.context.view_layer.update()
face = next(o for o in new if o.type == 'MESH' and o.name.startswith('Face'))
hair = next(o for o in new if o.type == 'MESH' and o.name.startswith('Hair'))
turn = np.diag([-1.0, -1.0, 1.0])
F = verts(face) @ turn.T
vmid = F[np.abs(F[:, 0]) < 0.01]
vnose = vmid[np.argmin(vmid[:, 1])]
vbody = next(o for o in new if o.type == 'MESH' and o.name.startswith('Body'))
# The skull from skin only: a full VRoid character carries the back of its hair (HairBack) inside the Body mesh.
skin = lambda n: 'HAIR' not in n.upper()
VH = np.vstack([verts_of(face, skin) @ turn.T, verts_of(vbody, skin) @ turn.T])
vc, va = cranium(VH[VH[:, 2] > vnose[2]], vnose[2])
scale = ba / va
# Horns, ears or a hat in the skin can widen the box across: then take the width's scale from the height's.
if abs(scale[0] / scale[2] - 1) > 0.2:
    log('width scale', round(float(scale[0]), 3), 'is far from the height scale', round(float(scale[2]), 3), '(horns?): using the height scale')
    scale[0] = scale[2]
log('vroid nose', vnose.round(3), 'cranium centre', vc.round(3), 'half', va.round(3), 'scale x,y,z', scale.round(3))

# The hair, at rest, in the body's frame: the locks, and the back of the hair if the Body mesh carries it.
# How free each point is to move: its weight on the hair's own joints (0 where it is bound to the head; HairBack is).
import bmesh
dg = bpy.context.evaluated_depsgraph_get()
hm = bpy.data.meshes.new_from_object(hair.evaluated_get(dg))
hm.transform(hair.matrix_world)
hj = [g.name for g in hair.vertex_groups if 'Hair' in g.name or g.name.startswith('J_Sec')]
give = np.clip(weights(hair, hj), 0, 1)


back_n = 0
if any('HAIR' in (s.material.name if s.material else '').upper() for s in vbody.material_slots):
    bm_ = bpy.data.meshes.new_from_object(vbody.evaluated_get(dg)); bm_.transform(vbody.matrix_world)
    b = bmesh.new(); b.from_mesh(bm_)
    names = [m.name if m else '' for m in bm_.materials]
    bmesh.ops.delete(b, geom=[f for f in b.faces if 'HAIR' not in names[f.material_index].upper()], context='FACES')
    b.to_mesh(bm_); b.free()
    back_n = len(bm_.vertices)
    ho = bpy.data.objects.new('h', hm); bo = bpy.data.objects.new('b', bm_)
    for o in (ho, bo): bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); ho.select_set(True); bo.select_set(True)
    bpy.context.view_layer.objects.active = ho; bpy.ops.object.join()
    hm = ho.data; bpy.context.scene.collection.objects.unlink(ho)
    give = np.concatenate([give, np.zeros(back_n)])
    log('back of the hair from the Body mesh:', back_n, 'points')
P = np.empty(len(hm.vertices) * 3); hm.vertices.foreach_get('co', P); P = P.reshape(-1, 3) @ turn.T
P = (P - vc) * scale + bc
log('hair points', len(P), 'triangles', sum(len(p.vertices) - 2 for p in hm.polygons), 'hair joints', len(hj), 'give mean', give.mean().round(2))

# Out of the head. Pushing each point to the scalp on its own flattens the layers of locks onto one shell (they fight
# and show as shards); instead, every direction from the head's centre gets one push outward, the most any point in it
# needs, smoothed across directions, so the layers move together and keep their order.
bvh = BVHTree.FromPolygons([v[:] for v in B], [p.vertices[:] for p in body.data.polygons])
# The body as it stands in play (scripts/runs/hair-rest-pose.js), if given: the hair is kept off that skin and grown
# against it. Against the bind pose (a T-pose) grown hair went up to 54 mm into the shoulders once the arms were down.
REST = os.environ.get('HAIR_REST')
rest_shapes = None
if REST:
    R = json.load(open(REST)); RP = np.array(R['positions']).reshape(-1, 3)
    RP = np.stack([RP[:, 0], -RP[:, 2], RP[:, 1]], 1)        # glTF axes to Blender's
    T = np.array(R['triangles']).reshape(-1, 3)
    bvh = BVHTree.FromPolygons([tuple(v) for v in RP], [tuple(int(x) for x in t) for t in T])
    rest_shapes = R.get('restShapes')
    log('the body standing, from', REST, ':', len(RP), 'points')
need = np.zeros(len(P))
for i, p in enumerate(P):
    # (Every point: skipping those 8 cm below the nose left the nape's hair 22 mm inside the neck.)
    loc, nrm, _, dist = bvh.find_nearest(mathutils.Vector(p))
    if loc is None: continue
    sd = (mathutils.Vector(p) - loc).dot(nrm)
    need[i] = max(0.0, CLEAR - sd)
NA, NE = 36, 18
rel = P - bc; r = np.linalg.norm(rel, axis=1) + 1e-9
ai = ((np.arctan2(rel[:, 0], -rel[:, 1]) + np.pi) / (2 * np.pi) * NA).astype(int) % NA
ei = np.clip(((np.arcsin(np.clip(rel[:, 2] / r, -1, 1)) + np.pi / 2) / np.pi * NE).astype(int), 0, NE - 1)
field = np.zeros((NE, NA)); np.maximum.at(field, (ei, ai), need)
for _ in range(2):        # widen a little so a push fades out instead of stepping
    f = field.copy()
    for de in (-1, 0, 1):
        for da in (-1, 0, 1):
            f = np.maximum(f, np.roll(np.roll(field, da, 1), de, 0) * (0.7 if de or da else 1))
    field = f
push = field[ei, ai]
for q in (50, 90, 99): log("need p%d" % q, round(float(np.percentile(need[need > 0], q)) * 1000, 1), "mm")
for i in np.argsort(-need)[:12]: log("deep", round(float(need[i]) * 1000, 1), "mm at", (P[i] - bc).round(3), "give", round(float(give[i]), 2))
P = P + rel / r[:, None] * push[:, None]
# What is still under the skin goes out along the skin's own normal. At the nape the line from the head's centre runs
# almost along the neck, so the push above left 50 of every third point 22 mm inside it. (Only these few points: done to
# all of them it flattens the layers of locks into one shell.)
late = 0
for i, p in enumerate(P):
    loc, nrm, _, _ = bvh.find_nearest(mathutils.Vector(p))
    if loc is None: continue
    sd = (mathutils.Vector(p) - loc).dot(nrm)
    if sd < 0: P[i] = np.array((loc + nrm * CLEAR)[:]); late += 1
log('still under the skin after the push, moved out along its normal:', late, 'points')
log('inside or within', CLEAR * 1000, 'mm of the head:', int((need > 0).sum()), 'points; deepest', round(float(need.max()) * 1000, 1), 'mm; pushed', int((push > 0).sum()))
hm.vertices.foreach_set('co', P.ravel()); hm.update()
# A turn by 180 degrees keeps the winding; the per-axis scale keeps it too (all positive).

# The game's per-point data: r crease (0: the locks are their own shapes here), g give
attr = hm.color_attributes.new('hair_data', 'FLOAT_COLOR', 'POINT')
vals = np.zeros((len(P), 4), np.float32); vals[:, 1] = give; vals[:, 3] = 1
attr.data.foreach_set('color', vals.ravel()); hm.color_attributes.active_color = attr


# The lengths grown here, of the style as made; the game blends between them in straight lines. Every 0.5 the lines
# sagged up to 21 mm into the skin between them; every 0.25 a quarter of that.
GROW_K = [0.75, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5, 2.75, 3.0]
FRINGE_RATE = 0.33                             # how fast the fringe grows, of the rest
GROW_CLEAR = 0.006                             # how far off the skin grown hair stays


def grown_offsets(mesh, P, keep):
    """Longer (and shorter) hair, grown here against the real body, for the game to blend between.

    Each lock is its own strip, and VRoid runs one texture coordinate from its root to its tip: down each strip the middle
    line is found from that coordinate (the mean of the points in each of 16 steps of it), the end nearer the skull being
    the root. Grown to k times its length, a point a way a along its lock goes to a*k along the lock's path: up to the old
    tip that is the lock as made (so the crown stays covered), past it the lock carries on, falling under gravity,
    6 mm off the skin of head, neck, shoulders and back, and out of a zone before the face, so a fringe parts to the sides
    and the eyes stay clear. Each point keeps its place across its lock (the width), so the lock keeps its taper.

    Tried first: moving each point by the vector from its lock's root, bent down in the shader. Up to x1.6 it looked
    right; past it the crown's locks left the crown (scalp showing at x2.5), the fringe fell over the eyes by x1.3, and
    the hair went through the shoulders. The bones before that: VRoid binds most of each lock to the head bone, so they
    reached 3.4 cm on 1,577 of 7,775 points."""
    n = len(mesh.vertices); parent = list(range(n))
    def find(i):
        while parent[i] != i: parent[i] = parent[parent[i]]; i = parent[i]
        return i
    for e in mesh.edges:
        x, y = find(e.vertices[0]), find(e.vertices[1])
        if x != y: parent[x] = y
    comp = np.array([find(i) for i in range(n)])
    uvs = np.zeros((n, 2)); cnt = np.zeros(n)
    uvl = mesh.uv_layers.active.data
    for l in mesh.loops: uvs[l.vertex_index] += uvl[l.index].uv; cnt[l.vertex_index] += 1
    uvs /= np.maximum(cnt, 1)[:, None]
    down = np.array([0.0, 0.0, -1.0])
    # The face: in front of the face's plane, between the chin and above the brows, across the eyes. Fringe hair that
    # would fall into it is moved out to its side.
    fz0, fz1, fx, fy = bnose[2] - 0.11, bnose[2] + 0.05, 0.058, bnose[1] + 0.045

    def keep_off(q):
        loc, nrm, _, _ = bvh.find_nearest(mathutils.Vector(q))
        if loc is not None:
            sd = (mathutils.Vector(q) - loc).dot(nrm)
            if sd < GROW_CLEAR: q = np.array((loc + nrm * GROW_CLEAR)[:])
        if fz0 < q[2] < fz1 and q[1] < fy and abs(q[0]) < fx:
            q = q.copy(); q[0] = fx * (1 if q[0] >= 0 else -1)
        return q

    OUT = {k: np.zeros((n, 3)) for k in GROW_K}
    locks = 0; longest = 0.0; fringes = 0
    for c in np.unique(comp):
        idx = np.where((comp == c) & keep)[0]
        if len(idx) < 8: continue
        Q = P[idx]
        ax = np.linalg.svd(Q - Q.mean(0), full_matrices=False)[2][0]; along3 = (Q - Q.mean(0)) @ ax
        cu = abs(np.corrcoef(uvs[idx, 0], along3)[0, 1]) if uvs[idx, 0].std() > 1e-6 else 0
        cv = abs(np.corrcoef(uvs[idx, 1], along3)[0, 1]) if uvs[idx, 1].std() > 1e-6 else 0
        t = uvs[idx, 0 if cu > cv else 1]
        t = (t - t.min()) / max(t.max() - t.min(), 1e-9)
        step = np.minimum((t * 16).astype(int), 15)
        mids = np.array([Q[step == k].mean(0) if (step == k).any() else np.full(3, np.nan) for k in range(16)])
        ok = np.where(~np.isnan(mids[:, 0]))[0]
        for k in range(16):
            if np.isnan(mids[k, 0]): mids[k] = mids[ok[np.argmin(np.abs(ok - k))]]
        if np.linalg.norm(mids[0] - bc) > np.linalg.norm(mids[-1] - bc):
            mids = mids[::-1]; t = 1 - t
        A = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(mids, axis=0), axis=1))]); L = A[-1]
        if L < 0.005: continue
        # The lock carried on past its tip, in steps of 5 mm, to three times its length.
        path = [m for m in mids]; arc = list(A)
        d = mids[-1] - mids[-4]; d = d / (np.linalg.norm(d) + 1e-9); q = mids[-1].copy(); h = 0.005
        while arc[-1] < L * max(GROW_K):
            d = d + down * 0.12; d /= np.linalg.norm(d)
            nq = keep_off(q + d * h)
            moved = nq - q; ml = np.linalg.norm(moved)
            if ml > 1e-6: d = moved / ml
            q = nq; path.append(q.copy()); arc.append(arc[-1] + max(ml, 1e-4))
        path = np.array(path); arc = np.array(arc)
        def at(a): return np.array([np.interp(a, arc, path[:, j]) for j in range(3)]).T
        here = np.array([np.interp(t * 15, np.arange(16), mids[:, j]) for j in range(3)]).T
        a0 = np.interp(t * 15, np.arange(16), A)
        # The fringe grows at a third of the rate, as bangs kept shorter: slid along its own path it covered the eyes from
        # x1.5. A lock is fringe if it passes before the face (in the face's zone, or above it to the hairline); judged by
        # where its root is, only 2 locks counted, the ones over the eyes being rooted on top of the head.
        fringe = bool(np.any((mids[:, 2] > fz0) & (mids[:, 2] < fz1 + 0.03) & (mids[:, 1] < fy) & (np.abs(mids[:, 0]) < fx + 0.01)))
        for k in GROW_K:
            ke = 1 + (k - 1) * (FRINGE_RATE if fringe and k > 1 else 1)
            OUT[k][idx] = at(a0 * ke) - here
        fringes += fringe
        locks += 1; longest = max(longest, float(L))
    # Every point off the skin, not only the lock's middle line: a wide lock's edges went into the chest at x2.5.
    pushed = 0
    for k in GROW_K:
        if k <= 1: continue
        for i in np.where(np.linalg.norm(OUT[k], axis=1) > 1e-4)[0]:
            q = P[i] + OUT[k][i]
            loc, nrm, _, _ = bvh.find_nearest(mathutils.Vector(q))
            if loc is None: continue
            sd = (mathutils.Vector(q) - loc).dot(nrm)
            if sd < 0.003:
                OUT[k][i] += np.array((nrm * (0.003 - sd))[:]); pushed += 1
    log('grown: kept off the skin', pushed, 'points over all lengths; fringe locks', fringes)
    log('grown:', locks, 'locks; the longest', round(longest * 100, 1), 'cm; at x2 the tips move',
        round(float(np.percentile(np.linalg.norm(OUT[2.0], axis=1), 99)) * 100, 1), 'cm (p99)')
    return OUT


keep = np.ones(len(P), bool)
if back_n: keep[-back_n:] = False                  # the back of the hair (a cap over the scalp) does not grow
GO = grown_offsets(hm, P, keep)


def blended(k):
    """The offset the game's shader gives at length k: a straight line between the two nearest lengths grown here."""
    ks = [1.0] + [x for x in GROW_K if x > 1]; gs = [np.zeros_like(P)] + [GO[x] for x in GROW_K if x > 1]
    if k < 1: return GO[0.75] * min(1.0, (1 - k) / 0.25)
    for i in range(len(ks) - 1):
        if k <= ks[i + 1]: f = (k - ks[i]) / (ks[i + 1] - ks[i]); return gs[i] * (1 - f) + gs[i + 1] * f
    return gs[-1]


def inside_report(tag):
    """How deep the hair goes into the skin at each length from x0.75 to x3, in steps of 0.05, as the game blends it."""
    worst = []
    sub = np.arange(0, len(P), 3)
    for k in np.arange(0.75, 3.0001, 0.05):
        g = blended(k); n = 0; deep = 0.0
        for i in sub:
            if not keep[i]: continue
            q = P[i] + g[i]
            loc, nrm, _, _ = bvh.find_nearest(mathutils.Vector(q))
            if loc is None: continue
            sd = (mathutils.Vector(q) - loc).dot(nrm)
            if sd < -0.002: n += 1; deep = max(deep, -sd)
        worst.append((round(float(k), 2), n, round(deep * 1000, 1)))
    bad = [w for w in worst if w[1]]
    log(tag, 'inside the skin by over 2 mm (every third point):', 'none' if not bad else ', '.join(f'x{k}: {n} pts, {d} mm' for k, n, d in bad))
    return worst


inside_report('as blended:')
# In the game's frame (glTF: x, z, -y): a custom attribute is written as it is, not turned to y-up by the exporter.
for k, G in GO.items():
    ga = hm.attributes.new('_g%03d' % round(k * 100), 'FLOAT_VECTOR', 'POINT')
    ga.data.foreach_set('vector', np.stack([G[:, 0], G[:, 2], -G[:, 1]], 1).astype(np.float32).ravel())

# One material for the game: every hair material's colour texture side by side in one atlas, and the band of shine
# laid out the same way as the emissive map. The textures are read from the VRM's own material list (the toon material
# Blender cannot read): _MainTex for the colour, _EmissionMap for the shine.
import struct
_d = open(VRM, 'rb').read(); _n = struct.unpack('<I', _d[12:16])[0]; G = json.loads(_d[20:20 + _n]); BIN = 20 + _n + 8
VMAT = {m['name']: m for m in G['extensions']['VRM']['materialProperties']}


def tex_image(ti, tag):
    """A glTF texture index, as a Blender image (read from the file's buffer)."""
    if ti is None: return None
    im = G['images'][G['textures'][ti]['source']]
    bv = G['bufferViews'][im['bufferView']]; o = BIN + bv.get('byteOffset', 0)
    path = f'{PIC}_{tag}.png'; open(path, 'wb').write(_d[o:o + bv['byteLength']])
    out = bpy.data.images.load(os.path.abspath(path)); return out


# Only the materials still in use (the faces taken from the Body mesh leave its skin and clothes behind).
used = sorted({p.material_index for p in hm.polygons})
remap = {k: j for j, k in enumerate(used)}
for p in hm.polygons: p.material_index = remap[p.material_index]
names = [hm.materials[k].name if hm.materials[k] else '' for k in used]
tiles = []
for i, nme in enumerate(names):
    tp = VMAT.get(nme, {}).get('textureProperties', {})
    tiles.append((tex_image(tp.get('_MainTex'), f'tile{i}_colour'), tex_image(tp.get('_EmissionMap'), f'tile{i}_shine') if 'HairBack' not in nme else None))
    log('material', i, nme, 'colour', tiles[-1][0].size[:] if tiles[-1][0] else None)
lock = [t[0] for t, n in zip(tiles, names) if t[0] and 'HairBack' not in n] or [t[0] for t in tiles if t[0]]
TW = min(1024, max(im.size[0] for im in lock)); TH = min(1024, max(im.size[1] for im in lock))
N = len(tiles)


def atlas(which, name, alpha_default):
    A = np.zeros((TH, TW * N, 4), np.float32); A[..., 3] = alpha_default
    for k, t in enumerate(tiles):
        im = t[which]
        if im is None: continue
        im = im.copy(); im.scale(TW, TH)
        px = np.array(im.pixels[:], np.float32).reshape(TH, TW, 4)
        A[:, k * TW:(k + 1) * TW] = px
    img = bpy.data.images.new(name, TW * N, TH, alpha=True); img.pixels.foreach_set(A.ravel()); img.pack(); return img


main = atlas(0, 'hair_colour', 1.0)
spe = atlas(1, 'hair_shine', 1.0)
uv = hm.uv_layers.active.data
for p in hm.polygons:
    k = p.material_index
    for li in p.loop_indices:
        u, v = uv[li].uv
        uv[li].uv = ((k + min(max(u - np.floor(u) if u > 1 or u < 0 else u, 0.0), 1.0)) / N, v)
while len(hm.materials): hm.materials.pop(index=0)
mat = bpy.data.materials.new('hair'); mat.use_nodes = True; hm.materials.append(mat)
for p in hm.polygons: p.material_index = 0
nt = mat.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = main
nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color']); nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
mat.blend_method = 'CLIP' if hasattr(mat, 'blend_method') else None
st = nt.nodes.new('ShaderNodeTexImage'); st.image = spe
nt.links.new(st.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 1.0
log('atlas', N, 'tiles of', TW, 'x', TH)
main.save_render(PIC + '_texture.png'); spe.save_render(PIC + '_shine.png')

out = bpy.data.objects.new('hair', hm); bpy.context.scene.collection.objects.link(out)
for o in new + [body]:
    o.hide_render = True
body.hide_render = False

# The head under the hair, as an ellipsoid the swing keeps out of (game frame: x, y up, z forward), as fit_hair.py writes it
hc = (H.min(0) + H.max(0)) / 2; ha = (H.max(0) - H.min(0)) / 2
json.dump({'centre': [round(float(hc[0]), 5), round(float(hc[2]), 5), round(float(-hc[1]), 5)],
           'axes': [round(float(ha[0]), 5), round(float(ha[2]), 5), round(float(ha[1]), 5)],
           'top': round(float(P[:, 2].max()), 5), 'low': round(float(P[:, 2].min()), 5),
           'source': os.path.basename(VRM), 'scale': [round(float(s), 4) for s in scale],
           **({'restShapes': rest_shapes} if rest_shapes else {})},
          open(OUT.replace('.glb', '.json'), 'w'), indent=1)

# Pictures: the hair on the bald body, five sides, with its own texture
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'
sc.display.shading.color_type = 'TEXTURE'; sc.display.shading.show_cavity = True
sc.render.resolution_x = sc.render.resolution_y = 700
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 0.42
c = mathutils.Vector((0, bnose[1] + 0.09, bnose[2] + 0.02))
for name, d in {'front': (0, -1, 0), 'back': (0, 1, 0), 'left': (-1, 0, 0), 'right': (1, 0, 0), 'three': (-0.7, -0.7, 0.2)}.items():
    d = mathutils.Vector(d).normalized(); cam.location = c + d * 2
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{PIC}_{name}.png'
    bpy.ops.render.render(write_still=True)

for o in bpy.context.scene.objects: o.select_set(o == out)
bpy.context.view_layer.objects.active = out
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_vertex_color='ACTIVE',
                          export_all_vertex_colors=False, export_attributes=True, export_skins=False, export_animations=False)
log('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
