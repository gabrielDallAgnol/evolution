"""
A reference sheet of the wood the hero builds with, to scale beside the hero, for having furniture
drawn (docs/house-building.md, "The book's drawings").

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
        --python tools/blender/wood_sheet.py

Every piece is the game's own log (public/assets/land/log_oak.glb), and only ever gets smaller: the
log is chopped from a fallen tree; at the workbench it is split along into a half log, a half log
split again into rails, and a rail cut and split into sticks. So the bark is the bark of the game.
The hero is his front drawing (public/assets/reference/hero_clean/front.png), scaled so that the
figure stands 1.65 m (docs/hero-spec.md). Writes public/assets/reference/wood/sheet.png.
"""

import math
import os

import bmesh
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'reference', 'wood', 'sheet.png')
HERO_HEIGHT = 1.65
TILT = 0.0  # the camera looks straight on, so heights read true
YAW = math.radians(28)  # each piece is turned this much, so its ends show
ROLL = math.radians(38)  # and the half log rolled toward the camera, so its split face shows

# Name, size line, where its middle stands across the sheet (m). Sizes are in docs/house-building.md.
PIECES = [
    ('log', 'Log', 'chopped: 66 cm long, 22 cm thick, 16 kg', 1.35),
    ('half', 'Half log', 'bench, a log split: 66 x 22 x 11 cm, 8 kg', 2.55),
    ('rail', 'Rail', 'bench, a half log split: 66 x 8 x 8 cm, 3 kg', 3.75),
    ('stick', 'Stick', 'bench, a rail cut and split: 33 x 4 x 4 cm, 0.4 kg', 4.95),
]


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def emission(name, color, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    em = nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    if image is None:
        links.new(em.outputs[0], out.inputs[0])
        return m
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    links.new(tex.outputs['Color'], em.inputs['Color'])
    clear_bsdf = nodes.new('ShaderNodeBsdfTransparent')
    mix = nodes.new('ShaderNodeMixShader')
    links.new(tex.outputs['Alpha'], mix.inputs[0])
    links.new(clear_bsdf.outputs[0], mix.inputs[1])
    links.new(em.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], out.inputs[0])
    return m


def ground(obj):
    """Stand it on the ground at its middle across: lowest point at z = 0."""
    bpy.context.view_layer.update()
    corners = [obj.matrix_world @ v.co for v in obj.data.vertices]
    obj.location.z -= min(c.z for c in corners)
    mid = (min(c.x for c in corners) + max(c.x for c in corners)) / 2
    return mid


def text(body, x, z, size, color=(0.08, 0.06, 0.05)):
    bpy.ops.object.text_add(location=(x, -0.6, z))
    t = bpy.context.object
    t.data.body = body
    t.data.size = size
    t.data.align_x = 'CENTER'
    t.rotation_euler = (math.pi / 2 - TILT, 0, 0)
    t.data.materials.append(emission('ink', color))
    return t


def box(x0, x1, z0, z1, color):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, -0.5, (z0 + z1) / 2))
    b = bpy.context.object
    b.scale = (x1 - x0, 0.002, z1 - z0)
    b.rotation_euler = (-TILT, 0, 0)
    b.data.materials.append(emission('line', color))
    return b


def hero_plane():
    path = os.path.join(ROOT, 'public', 'assets', 'reference', 'hero_clean', 'front.png')
    image = bpy.data.images.load(path)
    w, h = image.size
    px = list(image.pixels)
    rows, cols = [], []
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            i = (y * w + x) * 4
            r, g, b, a = px[i:i + 4]
            if a > 0.2 and r + g + b < 2.82:
                rows.append(y)
                cols.append(x)
    feet, head = min(rows), max(rows)
    middle = (min(cols) + max(cols)) / 2
    per_px = HERO_HEIGHT / (head - feet)
    # A plane the size of the whole picture, the figure's feet at the origin, facing the camera.
    mesh = bpy.data.meshes.new('hero')
    bm = bmesh.new()
    corners = [(0, 0), (w, 0), (w, h), (0, h)]
    verts = [bm.verts.new(((cx - middle) * per_px, (cy - feet) * per_px, 0)) for cx, cy in corners]
    face = bm.faces.new(verts)
    uv = bm.loops.layers.uv.new()
    for loop, (cx, cy) in zip(face.loops, corners):
        loop[uv].uv = (cx / w, cy / h)
    bm.to_mesh(mesh)
    obj = bpy.data.objects.new('hero', mesh)
    bpy.context.collection.objects.link(obj)
    obj.rotation_euler = (math.pi / 2 - TILT, 0, 0)
    mat = emission('hero', (1, 1, 1), image)
    if hasattr(mat, 'surface_render_method'):
        mat.surface_render_method = 'BLENDED'
    mesh.materials.append(mat)


def main():
    clear()
    scene = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'public', 'assets', 'land', 'log_oak.glb'))
    source = next(o for o in scene.objects if o.type == 'MESH')
    for o in list(scene.objects):
        if o is not source:
            bpy.data.objects.remove(o, do_unlink=True)
    source.name = 'log'
    length, thick = source.dimensions.x, source.dimensions.y

    pieces = {}
    for key, _, _, _ in PIECES:
        obj = source if key == 'log' else source.copy()
        if key != 'log':
            obj.data = source.data.copy()
            scene.collection.objects.link(obj)
        pieces[key] = obj

    # The half log: the log cut through its middle, the upper half thrown away and the cut filled, in pale new wood.
    half = pieces['half']
    bm = bmesh.new()
    bm.from_mesh(half.data)
    zs = [v.co.z for v in bm.verts]
    middle_z = (min(zs) + max(zs)) / 2
    cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, middle_z), plane_no=(0, 0, 1), clear_outer=True)
    # The cut through the middle of a round log is a rectangle, its length by its thickness: laid on as one face.
    # (Filling the cut's own edges left it open: the log's skin is not closed.)
    xs = [v.co.x for v in bm.verts]
    ys = [v.co.y for v in bm.verts]
    corners = [(min(xs), min(ys)), (max(xs), min(ys)), (max(xs), max(ys)), (min(xs), max(ys))]
    face = bm.faces.new([bm.verts.new((x, y, middle_z)) for x, y in corners])
    # (Its own colour exactly: lit, the pale new wood came out white.)
    cut_material = emission('cut', (0.62, 0.45, 0.26))
    half.data.materials.append(cut_material)
    face.material_index = len(half.data.materials) - 1
    bm.to_mesh(half.data)
    bm.free()
    # A rail and a stick are split from it: the same split piece, narrower and (the stick) shorter.
    half_height = thick / 2  # (its bounds take in the knot on top; the wood itself is half the thickness)
    for key, long, wide in (('rail', 1.0, 0.08), ('stick', 0.5, 0.04)):
        pieces[key].data = half.data.copy()
        pieces[key].scale = (long, wide / thick, wide / half_height)

    for key, name, size, x in PIECES:
        obj = pieces[key]
        obj.location = (0, 0, 0)
        obj.rotation_mode = 'XYZ'  # (a glTF import keeps its turn as a quaternion)
        obj.rotation_euler = (ROLL if key != 'log' else 0, 0, YAW)
        mid = ground(obj)
        obj.location.x += x - mid
        top = max((obj.matrix_world @ v.co).z for v in obj.data.vertices)
        text(name, x, top + 0.12, 0.09)
        text(size, x, -0.16, 0.06)

    hero_plane()
    text('Hero', 0, HERO_HEIGHT + 0.1, 0.09)
    text('1.65 m tall', 0, -0.16, 0.06)

    # The ground, and a metre to measure by.
    box(-0.6, 5.7, -0.004, 0.0, (0.55, 0.5, 0.45))
    box(4.55, 5.55, 0.9, 0.915, (0.08, 0.06, 0.05))
    box(4.55, 4.56, 0.87, 0.945, (0.08, 0.06, 0.05))
    box(5.54, 5.55, 0.87, 0.945, (0.08, 0.06, 0.05))
    text('1 m', 5.05, 0.98, 0.065)

    # Light: the sky white, a sun from the front and above.
    world = bpy.data.worlds.new('paper')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    scene.world = world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(50), 0, math.radians(-25))
    scene.collection.objects.link(sun)

    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 6.4
    centre_x, centre_z = 2.55, 0.8
    cam.rotation_euler = (math.pi / 2 - TILT, 0, 0)
    cam.location = (centre_x, -10 * math.cos(TILT), centre_z + 10 * math.sin(TILT))
    scene.collection.objects.link(cam)
    scene.camera = cam

    for engine in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            continue
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x = 2400
    scene.render.resolution_y = 1200
    scene.render.film_transparent = False
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    scene.render.filepath = OUT
    bpy.ops.render.render(write_still=True)
    print('WROTE', OUT)


main()
