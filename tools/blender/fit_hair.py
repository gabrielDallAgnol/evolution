# Fit a generated head-with-hair onto a body's bald head, keep only the hair, and write it in the body's bind-pose space
# for src/game/hero/heroHairMesh.ts. See docs/hairstyle-art.md.
#   Blender -b --factory-startup --python-exit-code 1 --python tools/blender/fit_hair.py -- \
#     public/assets/armour/set_hero_base.glb evolution-3d/raw/<generated>.glb public/assets/hero/hair/hero_base_<style>.glb \
#     scratch/hairfit/<style> evolution-3d/raw/<the front view sent>.png [triangles, default 24000]
# The fit matches the face's side profile below the brow (the fringe can stand further forward than the nose); hair is
# what stands off the bald head behind the face and above the brow, and in front what the drawing paints as hair.
import bpy, bmesh, sys, os, numpy as np, mathutils
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
a = sys.argv[sys.argv.index('--')+1:]
BODY, GEN, OUT, PIC, FRONT = a[:5]; TARGET = int(a[5]) if len(a) > 5 else 24000
BALD = a[6] if len(a) > 6 else None
import os
KEEP = os.environ.get('HAIR_KEEP', 'all')      # front | back | all: which half of the head to keep, 2 cm past the middle
ADD = os.environ.get('HAIR_ADD')               # another fitted hair (its KEEP=back output) to join before finishing  # the bald drawing cut the same way: its face lines are never hair
log = lambda *x: print('FIT', *x, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=BODY)
arm = next((o for o in bpy.context.scene.objects if o.type == 'ARMATURE'), None)
if arm: arm.data.pose_position = 'REST'
body = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
bpy.context.view_layer.update()
me = body.data; nv = len(me.vertices)
B = np.empty(nv*3); me.vertices.foreach_get('co', B); B = B.reshape(-1, 3)
def group_w(name):
    gi = body.vertex_groups[name].index; w = np.zeros(nv)
    for v in me.vertices:
        for g in v.groups:
            if g.group == gi: w[v.index] = g.weight
    return w
hw = group_w('mixamorig:Head'); nw = group_w('mixamorig:Neck')
H = B[hw > 0.5]; N = B[nw > 0.3]
log('body head verts', len(H), 'z', H[:, 2].min().round(3), H[:, 2].max().round(3))
# Body landmarks (Blender frame: z up, face toward -y)
def nose(P):
    i = np.argmin(P[:, 1]); return P[i]
bnose = nose(H[np.abs(H[:, 0]) < 0.02])
def min_width(P, z0, z1, step=0.004):
    best = (9, 0)
    for z in np.arange(z0, z1, step):
        s = P[np.abs(P[:, 2] - z) < step]
        if len(s) > 20: best = min(best, (s[:, 0].max() - s[:, 0].min(), z))
    return best
neckP = B[(hw + nw) > 0.3]
bneck = min_width(neckP, neckP[:, 2].min(), bnose[2])
log('body nose', bnose.round(3), 'neck width', round(bneck[0], 4), 'at z', round(bneck[1], 3))

# The generated shape
bpy.ops.import_scene.gltf(filepath=GEN)
gen = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o != body][0]
gm = gen.data; gn = len(gm.vertices)
G = np.empty(gn*3); gm.vertices.foreach_get('co', G); G = G.reshape(-1, 3)
Mw = np.array(gen.matrix_world); G = G @ Mw[:3, :3].T + Mw[:3, 3]
# Match the face's side profile (the front edge of the head along the middle), from the chin to just under the brow,
# where no hair is: the fringe can stand further forward than the nose, so no single point can be trusted.
def front_profile(P, z0, z1, n):
    zs = np.linspace(z0, z1, n); h = (z1 - z0) / n; c = P[np.abs(P[:, 0] - np.median(P[:, 0])) < 0.01 * np.ptp(P[:, 2])]
    out = []
    for z in zs:
        sl = c[np.abs(c[:, 2] - z) < h]
        out.append(sl[:, 1].min() if len(sl) else np.nan)
    return zs, np.array(out)
chin = bnose[2] - 0.055; top_band = bnose[2] + 0.03
bz, by = front_profile(B, chin, top_band, 60)
gz_all, gy_all = front_profile(G, G[:, 2].min(), G[:, 2].max(), 1200)
gx = np.median(G[np.abs(G[:, 2] - np.median(G[:, 2])) < 0.2][:, 0])
best = None
for sc in np.arange(0.15, 0.36, 0.0025):
    for dz in np.arange(bnose[2] - sc * G[:, 2].max(), bnose[2] - sc * G[:, 2].min(), 0.001):
        gzq = (bz - dz) / sc
        gyq = np.interp(gzq, gz_all, gy_all) * sc
        d = by - gyq; ok = ~np.isnan(d)
        if ok.sum() < 40: continue
        dy = np.median(d[ok]); err = np.mean(np.abs(d[ok] - dy))
        if best is None or err < best[0]: best = (err, sc, dz, dy)
err, s, dz, dy = best
R = np.eye(3); t = np.array([-s * gx, dy, dz])
if os.environ.get('HAIR_TRANSFORM'):   # scale,tx,ty,tz found by matching this shape to another fitted one
    v = [float(x) for x in os.environ['HAIR_TRANSFORM'].split(',')]; s = v[0]; t = np.array(v[1:4]); err = float('nan')
log('profile fit: scale', round(float(s), 4), 'mean gap mm', round(err * 1000, 2), 'offset', t.round(4))
G2 = s * G @ R.T + t
gm.vertices.foreach_set('co', G2.ravel()); gen.matrix_world = mathutils.Matrix.Identity(4); gm.update()
# Body surface, to measure how far each generated point stands off the bald head
bm = bmesh.new(); bm.from_mesh(me); bvh = BVHTree.FromBMesh(bm)
out = np.zeros(gn)
for i, p in enumerate(G2):
    loc, nrm, _, dist = bvh.find_nearest(mathutils.Vector(p))
    out[i] = dist if (mathutils.Vector(p) - loc).dot(nrm) > 0 else -dist
# Hair: stands off the head by more than 3 mm, above the neck, and not part of the face below the brow
# The front drawing says which of the front half is hair: the dark region joined to the top of the hair.
fim = bpy.data.images.load(FRONT); FW, FH = fim.size
img = np.array(fim.pixels[:], dtype=np.float32).reshape(FH, FW, 4)[::-1, :, :3]   # top row first
dark = img.mean(axis=2) < 0.42
def grow(m, r, op):
    # a square min (erode) or max (dilate) filter of radius r, by shifts
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            sh = np.roll(np.roll(m, dy, 0), dx, 1)
            out = (out & sh) if op == 'min' else (out | sh)
    return out
# Thin joins (a fringe tip touching a brow, the line of the jaw) are cut by eroding first; the hair is the region
# joined to the top of the hair, grown back to its own edge.
R = max(2, FW // 128)
core = grow(dark, R, 'min')
ys, xs = np.nonzero(core); seed = (ys.min() + 2, int(np.median(xs[ys < ys.min() + 8])))
mask = np.zeros_like(dark); stack = [seed]
while stack:
    y, x = stack.pop()
    if 0 <= y < FH and 0 <= x < FW and core[y, x] and not mask[y, x]:
        mask[y, x] = True; stack += [(y+1, x), (y-1, x), (y, x+1), (y, x-1)]
mask = grow(mask, R + 1, 'max') & dark
face_lines = np.zeros_like(mask)
if BALD:
    bim = bpy.data.images.load(BALD)
    bald = np.array(bim.pixels[:], dtype=np.float32).reshape(FH, FW, 4)[::-1, :, :3]
    # The bald head's own outline (background flooded in from the edges; the eyes' whites are inside it)
    white = bald.mean(axis=2) > 0.9; bg = np.zeros_like(white); stack = [(0, 0), (0, FW - 1)]
    while stack:
        y, x = stack.pop()
        if 0 <= y < FH and 0 <= x < FW and white[y, x] and not bg[y, x]:
            bg[y, x] = True; stack += [(y+1, x), (y-1, x), (y, x+1), (y, x-1)]
    # Brows, eyes, the ink of nose and mouth: dark, inside the head, and not its outline at the temples or the scalp's
    face_lines = (bald.mean(axis=2) < 0.55) & grow(~bg, 3 * R, 'min')
    face_lines[: int(FH * 0.42)] = False
    face_lines = grow(face_lines, R, 'max')
    log('face lines under the hair', int((mask & face_lines).sum()), 'px')
mimg = bpy.data.images.new('mask', FW, FH); px4 = np.ones((FH, FW, 4), np.float32); px4[..., :3] = img * 0.5
px4[mask, 0] = 1; px4[mask, 1] *= 0.3; px4[face_lines, 2] = 1; mimg.pixels[:] = px4[::-1].ravel(); mimg.filepath_raw = f'{PIC}_mask.png'; mimg.file_format = 'PNG'; mimg.save()
log('front hair mask', int(mask.sum()), 'px of', FW * FH)
# The generator fills the picture's object box: x across its width, z from the hair's top row to the bottom edge
top_row = np.nonzero(img.mean(axis=2) < 0.9)[0].min()
gx0, gx1, gz0, gz1 = G[:, 0].min(), G[:, 0].max(), G[:, 2].min(), G[:, 2].max()
if os.environ.get('HAIR_IMGBOX'):   # a merged shape: the box of the shape the drawing was turned into
    gx0, gx1, gz0, gz1 = [float(x) for x in os.environ['HAIR_IMGBOX'].split(',')]
px = np.clip(((G[:, 0] - gx0) / (gx1 - gx0) * (FW - 1)).astype(int), 0, FW - 1)
py = np.clip((top_row + (gz1 - G[:, 2]) / (gz1 - gz0) * (FH - 1 - top_row)).astype(int), 0, FH - 1)
in_front_mask = mask[py, px]
# The back drawing, cut with the same crop (so the same scale and rows), seen from behind: mirrored across.
import os
BACKP = FRONT.replace('_front', '_back')
in_back_mask = np.ones(gn, bool)
if os.path.exists(BACKP):
    bim2 = bpy.data.images.load(BACKP)
    bk = np.array(bim2.pixels[:], dtype=np.float32).reshape(FH, FW, 4)[::-1, :, :3]
    bdark = bk.mean(axis=2) < 0.42
    bcore = grow(bdark, R, 'min'); ys2, xs2 = np.nonzero(bcore)
    seed2 = (ys2.min() + 2, int(np.median(xs2[ys2 < ys2.min() + 8]))); bmask = np.zeros_like(bdark); st = [seed2]
    while st:
        y, x = st.pop()
        if 0 <= y < FH and 0 <= x < FW and bcore[y, x] and not bmask[y, x]:
            bmask[y, x] = True; st += [(y+1, x), (y-1, x), (y, x+1), (y, x-1)]
    bmask = grow(bmask, R + 1, 'max') & bdark
    in_back_mask = bmask[py, FW - 1 - px]
    log('back hair mask', int(bmask.sum()), 'px')
on_face_line = face_lines[py, px]
front_half = G2[:, 1] < (H[:, 1].min() + H[:, 1].max()) / 2 - 0.01
brow_z = bnose[2] + 0.035
front_half &= G2[:, 2] < brow_z + 0.035   # above the brow, all of it is hair
# Behind the face, everything over the head is hair, even where it lies close on the scalp (no slits);
# in front, only what the drawing shows as hair and stands clear of the face (brows are bumps of a few mm).
ear_z = bnose[2] + 0.005
head_mid = (H[:, 1].min() + H[:, 1].max()) / 2
behind = (~front_half) & (G2[:, 2] > bneck[1]) & (out > -0.006) & ((G2[:, 2] > ear_z) | in_back_mask)
# where the drawing has a brow or an eye under it, only a lock that stands well clear of the skin is hair
over_face = front_half & in_front_mask & (out > np.where(on_face_line, 0.012, np.where(G2[:, 2] < brow_z, 0.007, 0.003)))
hair_v = behind | over_face
if KEEP == 'front': hair_v &= G2[:, 1] < head_mid + 0.045
if KEEP == 'back': hair_v &= G2[:, 1] > head_mid - 0.045
log('hair vertices', int(hair_v.sum()), 'of', gn)
gbm = bmesh.new(); gbm.from_mesh(gm); gbm.verts.ensure_lookup_table()
keepf = [f for f in gbm.faces if sum(hair_v[v.index] for v in f.verts) >= 2]
kill = set(gbm.faces) - set(keepf)
bmesh.ops.delete(gbm, geom=list(kill), context='FACES')
# Drop loose pieces smaller than 2% of the largest
gbm.verts.ensure_lookup_table(); seen = set(); parts = []
for v in gbm.verts:
    if v in seen: continue
    stack = [v]; part = []
    while stack:
        x = stack.pop()
        if x in seen: continue
        seen.add(x); part.append(x); stack.extend(e.other_vert(x) for e in x.link_edges)
    parts.append(part)
parts.sort(key=len, reverse=True)
small = [v for p in parts[1:] if len(p) < 0.02 * len(parts[0]) for v in p]
bmesh.ops.delete(gbm, geom=small, context='VERTS')
# Tuck the cut edge 4 mm into the head so no bald gap shows at the hairline
for v in gbm.verts:
    if v.is_boundary:
        pass
gbm.to_mesh(gm); gbm.free(); gm.update()
log('kept', len(parts), 'pieces ->', len(gm.polygons), 'faces before decimating')
bpy.context.view_layer.objects.active = gen; gen.select_set(True)
mod = gen.modifiers.new('dec', 'DECIMATE'); mod.ratio = min(1.0, TARGET / max(1, len(gm.polygons)))
bpy.ops.object.modifier_apply(modifier='dec')
sm = gen.modifiers.new('sm', 'CORRECTIVE_SMOOTH'); sm.iterations = 3; sm.use_pin_boundary = True
bpy.ops.object.modifier_apply(modifier='sm')
if ADD:
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=ADD)
    extra = [o for o in bpy.context.scene.objects if o not in before and o.type == 'MESH'][0]
    # Where the two halves overlap (9 cm across the middle), each keeps only what lies outside the other:
    # they then meet where their surfaces cross, not along a straight cut.
    def outer_only(obj, other, near):
        ob = bmesh.new(); ob.from_mesh(other.data); ob.transform(other.matrix_world); obvh = BVHTree.FromBMesh(ob)
        mb = bmesh.new(); mb.from_mesh(obj.data); mb.transform(obj.matrix_world)
        gone = []
        for f in mb.faces:
            c = f.calc_center_median()
            if not near(c.y): continue
            loc, nrm, _, dist = obvh.find_nearest(c)
            if loc is not None and dist < 0.04 and (c - loc).dot(nrm) < 0: gone.append(f)
        bmesh.ops.delete(mb, geom=gone, context='FACES')
        mb.transform(obj.matrix_world.inverted()); mb.to_mesh(obj.data); mb.free(); ob.free(); obj.data.update()
        return len(gone)
    a1 = outer_only(gen, extra, lambda y: y > head_mid - 0.045)
    a2 = outer_only(extra, gen, lambda y: y < head_mid + 0.045)
    log('overlap: faces inside the other half dropped', a1, '(front)', a2, '(back)')
    for o in bpy.context.scene.objects: o.select_set(False)
    extra.select_set(True); gen.select_set(True); bpy.context.view_layer.objects.active = gen
    bpy.ops.object.join()
    jb = bmesh.new(); jb.from_mesh(gen.data)
    loose = [v for v in jb.verts if not v.link_faces]; bmesh.ops.delete(jb, geom=loose, context='VERTS')
    bmesh.ops.remove_doubles(jb, verts=jb.verts, dist=1e-5)
    jb.to_mesh(gen.data); jb.free(); gen.data.update()
    log('joined', ADD, '->', len(gen.data.polygons), 'faces; loose points dropped', len(loose))
log('final faces', len(gen.data.polygons))
if KEEP == 'back':
    for o in bpy.context.scene.objects: o.select_set(False)
    gen.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                              export_animations=False, export_normals=True, export_texcoords=False)
    log('wrote the back half', OUT); sys.exit(0)
# ----- Small nubs: lumps the generator made from lines in the drawing. A point that stands far off a heavily smoothed
# copy of the surface, on the top and back (the fringe and the side tips are left alone), is pulled onto that copy.
hb = bmesh.new(); hb.from_mesh(gen.data); hb.verts.ensure_lookup_table(); nvh = len(hb.verts)
P0 = np.array([v.co[:] for v in hb.verts]); nbr = [[e.other_vert(v).index for e in v.link_edges] for v in hb.verts]
bnd = np.array([v.is_boundary for v in hb.verts])
def taubin(P, it, pin):
    Q = P.copy()
    for _ in range(it):
        for f in (0.5, -0.53):
            L = np.array([Q[n].mean(0) - Q[i] if n else np.zeros(3) for i, n in enumerate(nbr)])
            Q = np.where(pin[:, None], Q, Q + f * L)
    return Q
# How far each point stands off the bald head, against the points within 2.5 cm round it
offs = np.array([bvh.find_nearest(mathutils.Vector(p))[3] for p in P0])
kd2 = KDTree(nvh); [kd2.insert(p, i) for i, p in enumerate(P0)]; kd2.balance()
local = np.array([np.median(offs[[j for _, j, _ in kd2.find_range(p, 0.016)]]) for p in P0])   # narrow: a broad clump is not a nub
rise = offs - local
head_front = H[:, 1].min()
near_edge = bnd.copy()
for _ in range(5): near_edge = near_edge | np.array([near_edge[n].any() if n else False for n in nbr])
ok = ~near_edge & (P0[:, 2] > bnose[2] + 0.04)
tips = ok & (rise > 0.0055)
log('nub tips: points rising more than 5.5 mm over the hair round them', int(tips.sum()), '; largest rise', round(float(rise[ok].max()) * 1000, 1), 'mm')
# Pull each nub, and a soft ring round it, down toward the hair round it, along the head's outward direction
w = np.zeros(nvh); target = np.zeros(nvh)
for i in np.nonzero(tips)[0]:
    for _, j, d in kd2.find_range(P0[i], 0.018):
        if near_edge[j]: continue
        f = max(0.0, 1 - d / 0.018)
        if f > w[j]: w[j] = f
nub = w > 0.5
seen = np.zeros(nvh, bool); groups = 0
for i in np.nonzero(tips)[0]:
    if seen[i]: continue
    groups += 1; st = [i]
    while st:
        j = st.pop()
        if seen[j] or not w[j] > 0: continue
        seen[j] = True; st += nbr[j]
log('nubs flattened:', groups)
Ps = P0.copy()
for i in np.nonzero(w > 0)[0]:
    loc = bvh.find_nearest(mathutils.Vector(P0[i]))[0]
    out_dir = (P0[i] - np.array(loc)); out_dir /= (np.linalg.norm(out_dir) + 1e-9)
    Ps[i] = P0[i] - out_dir * max(0.0, offs[i] - local[i])
P1 = P0 + w[:, None] * (Ps - P0)
# ----- Less volume: the generator's hair stands further off the head than the drawing's (a helmet). Above the
# ears, each point is brought toward the scalp by a share of how far it stands past 1 cm.
DEFLATE = float(os.environ.get('HAIR_DEFLATE', '0.25'))
if DEFLATE > 0:
    P2 = P1.copy(); moved = 0
    for i in range(nvh):
        loc, nrm_, _, dist = bvh.find_nearest(mathutils.Vector(P1[i]))
        if loc is None or dist < 0.01: continue
        w_up = np.clip((P1[i][2] - (bnose[2] - 0.01)) / 0.04, 0, 1)
        if w_up <= 0: continue
        d = (P1[i] - np.array(loc)) / dist
        P2[i] = P1[i] - d * (dist - 0.01) * DEFLATE * w_up; moved += 1
    log('volume: brought', moved, 'points', int(DEFLATE * 100), '% closer past 1 cm')
    P1 = P2
for v, c in zip(hb.verts, P1): v.co = c
hb.normal_update()
# ----- What the game needs per point (src/game/hero/heroHairMesh.ts), as one colour attribute:
#   r: how deep in a crease between clumps (0 open .. 1 deep): drawn darker, so clumps read apart;
#   g: how free to move (0 at the crown .. 1 at the lowest tips): the swing grows toward the ends.
P1 = np.array([v.co[:] for v in hb.verts]); nrm = np.array([v.normal[:] for v in hb.verts])
conc = np.zeros(nvh)
for i, n in enumerate(nbr):
    if n:
        d = P1[n] - P1[i]; L = np.linalg.norm(d, axis=1) + 1e-9
        conc[i] = ((d @ nrm[i]) / L).mean()
for _ in range(3): conc = np.array([(conc[i] + conc[n].mean()) / 2 if n else conc[i] for i, n in enumerate(nbr)])
lo_c, hi_c = np.percentile(conc, 70), np.percentile(conc, 98)
log('concavity 70%', round(float(lo_c), 3), '98%', round(float(hi_c), 3))
crease = np.clip((conc - lo_c) / max(hi_c - lo_c, 1e-6), 0, 1)
ztop, zlow = P1[:, 2].max(), P1[:, 2].min()
give = np.clip((ztop - 0.03 - P1[:, 2]) / (ztop - 0.03 - zlow), 0, 1) ** 1.2
log('creases: points over 0.5', int((crease > 0.5).sum()), 'of', nvh)
hb.to_mesh(gen.data); hb.free(); gen.data.update()
attr = gen.data.color_attributes.new('hair_data', 'FLOAT_COLOR', 'POINT')
vals = np.zeros((nvh, 4), np.float32); vals[:, 0] = crease; vals[:, 1] = give; vals[:, 3] = 1
attr.data.foreach_set('color', vals.ravel()); gen.data.color_attributes.active_color = attr
# The head under the hair, as an ellipsoid the swing must keep out of (game frame: x, y up, z forward)
import json
hc = (H.min(0) + H.max(0)) / 2; ha = (H.max(0) - H.min(0)) / 2
json.dump({'centre': [round(float(hc[0]), 5), round(float(hc[2]), 5), round(float(-hc[1]), 5)],
           'axes': [round(float(ha[0]), 5), round(float(ha[2]), 5), round(float(ha[1]), 5)],
           'top': round(float(ztop), 5), 'low': round(float(zlow), 5)},
          open(OUT.replace('.glb', '.json'), 'w'), indent=1)
# Pictures: the hair on the bald body, five sides
for o in list(bpy.context.scene.objects):
    if o not in (gen, body): o.hide_render = True
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'
sc.display.shading.color_type = 'OBJECT'; sc.display.shading.show_cavity = True
gen.color = (0.25, 0.15, 0.09, 1); body.color = (0.85, 0.7, 0.6, 1)
sc.render.resolution_x = sc.render.resolution_y = 700
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 0.42
c = mathutils.Vector((0, bnose[1] + 0.09, bnose[2] + 0.02))
for name, d in {'front': (0, -1, 0), 'back': (0, 1, 0), 'left': (-1, 0, 0), 'right': (1, 0, 0), 'three': (-0.7, -0.7, 0.2)}.items():
    d = mathutils.Vector(d).normalized(); cam.location = c + d * 2
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{PIC}_{name}.png'
    bpy.ops.render.render(write_still=True)
# Write the hair alone; its coordinates are the body's bind pose (export turns z-up into y-up, as for the body)
for o in bpy.context.scene.objects: o.select_set(False)
gen.select_set(True); gen.name = 'hair'
for m in list(gen.data.materials): gen.data.materials.clear()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_animations=False, export_normals=True, export_texcoords=False,
                          export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
log('wrote', OUT)
