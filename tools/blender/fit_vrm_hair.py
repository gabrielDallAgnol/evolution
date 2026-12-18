# Take the hair off a VRoid Studio model (.vrm, read as glTF) and fit it to a body's bald head, for
# src/game/heroHairMesh.ts. See docs/vroid-hair.md.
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
VH = np.vstack([F, (verts(next(o for o in new if o.type == 'MESH' and o.name.startswith('Body'))) @ turn.T)])
vc, va = cranium(VH[VH[:, 2] > vnose[2]], vnose[2])
scale = ba / va
log('vroid nose', vnose.round(3), 'cranium centre', vc.round(3), 'half', va.round(3), 'scale x,y,z', scale.round(3))

# The hair, at rest, in the body's frame
dg = bpy.context.evaluated_depsgraph_get()
hm = bpy.data.meshes.new_from_object(hair.evaluated_get(dg))
hm.transform(hair.matrix_world)
P = np.empty(len(hm.vertices) * 3); hm.vertices.foreach_get('co', P); P = P.reshape(-1, 3) @ turn.T
P = (P - vc) * scale + bc
# How free each point is to move: its weight on the hair's own joints (0 where it is bound to the head).
hj = [g.name for g in hair.vertex_groups if 'Hair' in g.name or g.name.startswith('J_Sec')]
give = np.clip(weights(hair, hj), 0, 1)
log('hair points', len(P), 'triangles', sum(len(p.vertices) - 2 for p in hm.polygons), 'hair joints', len(hj), 'give mean', give.mean().round(2))

# Out of the head. Pushing each point to the scalp on its own flattens the layers of locks onto one shell (they fight
# and show as shards); instead, every direction from the head's centre gets one push outward, the most any point in it
# needs, smoothed across directions, so the layers move together and keep their order.
bvh = BVHTree.FromPolygons([v[:] for v in B], [p.vertices[:] for p in body.data.polygons])
need = np.zeros(len(P))
for i, p in enumerate(P):
    if p[2] < bnose[2] - 0.08: continue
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
P = P + rel / r[:, None] * push[:, None]
log('inside or within', CLEAR * 1000, 'mm of the head:', int((need > 0).sum()), 'points; deepest', round(float(need.max()) * 1000, 1), 'mm; pushed', int((push > 0).sum()))
hm.vertices.foreach_set('co', P.ravel()); hm.update()
# A turn by 180 degrees keeps the winding; the per-axis scale keeps it too (all positive).

# The game's per-point data: r crease (0: the locks are their own shapes here), g give
attr = hm.color_attributes.new('hair_data', 'FLOAT_COLOR', 'POINT')
vals = np.zeros((len(P), 4), np.float32); vals[:, 1] = give; vals[:, 3] = 1
attr.data.foreach_set('color', vals.ravel()); hm.color_attributes.active_color = attr

# One material: the hair's colour texture, and its band of shine as the emissive map
# (VRoid's own material comes in unlit; a plain one is made from its images: colour with alpha cut, shine as emission.)
stem = hm.materials[0].name.rsplit('_', 1)[0]          # F00_000_Hair_00
img = lambda suffix: next((im for im in bpy.data.images if im.name == stem + suffix), None)


def vrm_image(name):
    """An image only the VRM extension refers to (Blender's glTF reader leaves it out): read from the file's own buffer."""
    import struct
    data = open(VRM, 'rb').read(); n = struct.unpack('<I', data[12:16])[0]; g = json.loads(data[20:20 + n])
    binstart = 20 + n + 8
    im = next((i for i in g.get('images', []) if i.get('name') == name), None)
    if im is None: return None
    bv = g['bufferViews'][im['bufferView']]
    path = f'{PIC}_{name}.png'
    open(path, 'wb').write(data[binstart + bv.get('byteOffset', 0):binstart + bv.get('byteOffset', 0) + bv['byteLength']])
    out = bpy.data.images.load(os.path.abspath(path)); out.pack(); return out


main, spe = img(''), img('_spe') or vrm_image(stem + '_spe')
while len(hm.materials): hm.materials.pop(index=0)
mat = bpy.data.materials.new('hair'); mat.use_nodes = True; hm.materials.append(mat)
for p in hm.polygons: p.material_index = 0
nt = mat.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = main
nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color']); nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
mat.blend_method = 'CLIP' if hasattr(mat, 'blend_method') else None
if spe:
    st = nt.nodes.new('ShaderNodeTexImage'); st.image = spe
    nt.links.new(st.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 1.0
log('material from', stem, 'colour', main.name if main else None, main.size[:] if main else None, 'shine', spe.name if spe else None)
if main: main.save_render(PIC + '_texture.png')
if spe: spe.save_render(PIC + '_shine.png')

out = bpy.data.objects.new('hair', hm); bpy.context.scene.collection.objects.link(out)
for o in new + [body]:
    o.hide_render = True
body.hide_render = False

# The head under the hair, as an ellipsoid the swing keeps out of (game frame: x, y up, z forward), as fit_hair.py writes it
hc = (H.min(0) + H.max(0)) / 2; ha = (H.max(0) - H.min(0)) / 2
json.dump({'centre': [round(float(hc[0]), 5), round(float(hc[2]), 5), round(float(-hc[1]), 5)],
           'axes': [round(float(ha[0]), 5), round(float(ha[2]), 5), round(float(ha[1]), 5)],
           'top': round(float(P[:, 2].max()), 5), 'low': round(float(P[:, 2].min()), 5),
           'source': os.path.basename(VRM), 'scale': [round(float(s), 4) for s in scale]},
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
                          export_all_vertex_colors=False, export_skins=False, export_animations=False)
log('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
