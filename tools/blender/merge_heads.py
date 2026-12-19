# Join the front of one generated head and the back of another into one closed shape, for tools/blender/fit_hair.py.
# Both are placed on the body first (scale and move); the result is written in the FRONT shape's own frame, so
# fit_hair.py fits it, and reads its front drawing, exactly as it would the front shape alone.
#   Blender -b --factory-startup --python-exit-code 1 --python tools/blender/merge_heads.py -- \
#     <body.glb> <front shape.glb> <front s,tx,ty,tz> <back shape.glb> <back s,tx,ty,tz> <out.glb> [seam metres behind the head's middle]
# (s,t: the shape's scale and move onto the body: fit_hair.py's profile fit for the front; match_shapes for the back.)
import bpy, bmesh, sys, numpy as np, mathutils
a = sys.argv[sys.argv.index('--')+1:]
BODY, FRONT, FT, BACK, BT, OUT = a[:6]; SEAM = float(a[6]) if len(a) > 6 else 0.02
log = lambda *x: print('MERGE', *x, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
def load(path):
    before = set(bpy.context.scene.objects); bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.context.scene.objects if o not in before]
    m = [o for o in new if o.type == 'MESH'][0]
    for o in new:
        if o is not m: bpy.data.objects.remove(o)
    m.data.transform(m.matrix_world); m.matrix_world = mathutils.Matrix.Identity(4); return m
body = load(BODY)
arm = None
P = np.empty(len(body.data.vertices) * 3); body.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
gi = body.vertex_groups['mixamorig:Head'].index
hw = np.array([max([g.weight for g in v.groups if g.group == gi] or [0]) for v in body.data.vertices])
H = P[hw > 0.5]; head_mid = (H[:, 1].min() + H[:, 1].max()) / 2
bpy.data.objects.remove(body)
def place(obj, st):
    s, tx, ty, tz = [float(x) for x in st.split(',')]
    obj.data.transform(mathutils.Matrix.Translation((tx, ty, tz)) @ mathutils.Matrix.Scale(s, 4)); obj.data.update()
f = load(FRONT); place(f, FT)
b = load(BACK); place(b, BT)
def decimate(obj, faces):
    bpy.context.view_layer.objects.active = obj
    m = obj.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, faces / len(obj.data.polygons))
    bpy.ops.object.modifier_apply(modifier='d')
for o in (f, b): decimate(o, 250000)
seam_y = head_mid + SEAM
def keep_side(obj, front):
    # a big box on one side of the seam; the shape is cut to it as a solid
    bpy.ops.mesh.primitive_cube_add(size=1)
    box = bpy.context.active_object; box.scale = (2, 2, 4)
    box.location = (0, seam_y - 1 if front else seam_y + 1, 1)
    bpy.context.view_layer.objects.active = obj
    m = obj.modifiers.new('cut', 'BOOLEAN'); m.operation = 'INTERSECT'; m.solver = 'EXACT'; m.object = box
    bpy.ops.object.modifier_apply(modifier='cut'); bpy.data.objects.remove(box)
keep_side(f, True); keep_side(b, False)
log('front part', len(f.data.polygons), 'faces; back part', len(b.data.polygons), 'faces; seam at y', round(seam_y, 4))
for o in bpy.context.scene.objects: o.select_set(False)
f.select_set(True); b.select_set(True); bpy.context.view_layer.objects.active = f
bpy.ops.object.join()
m = f.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.0015; m.adaptivity = 0
bpy.ops.object.modifier_apply(modifier='r')
log('remeshed', len(f.data.polygons), 'faces')
# The two shapes stand at different heights where they meet: smooth a band round the seam into a ramp.
vg = f.vertex_groups.new(name='seam')
for v in f.data.vertices:
    w = max(0.0, 1 - abs(v.co.y - seam_y) / 0.045)
    if w > 0: vg.add([v.index], w * w * (3 - 2 * w), 'REPLACE')
m = f.modifiers.new('sm', 'SMOOTH'); m.factor = 1.0; m.iterations = 400; m.vertex_group = 'seam'
bpy.ops.object.modifier_apply(modifier='sm')
log('seam smoothed over 9 cm')
# back into the front shape's own frame
s, tx, ty, tz = [float(x) for x in FT.split(',')]
f.data.transform(mathutils.Matrix.Scale(1 / s, 4) @ mathutils.Matrix.Translation((-tx, -ty, -tz))); f.data.update()
for o in bpy.context.scene.objects: o.select_set(o is f)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_animations=False, export_normals=False, export_texcoords=False)
log('wrote', OUT)
