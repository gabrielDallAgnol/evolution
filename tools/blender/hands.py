"""New hands with separate fingers, grafted onto a rigged character at the wrists.

Image-to-3D gives hands as one fused lump, which cannot open, close or grip. This cuts the
old hands off just past the wrist and builds new ones in their place: a palm, a thumb, an
index finger and the other three fingers together as one, each a smooth tube skinned to its
own chain of bones. The join sits under the character's wrist wraps.

The finger bones use Mixamo's names (`mixamorig:LeftHandThumb1..3`, `...Index1..3`,
`...Middle1..3`; the three joined fingers ride on `Middle`), so finger animation from Mixamo
would apply later. The clips made so far carry none, so the game poses the fingers itself.

Called from assemble_master.py (`--hands`); not a script on its own. Everything is laid out
in world space relative to each hand bone, in metres for a 1.65 m character, and scaled by the
character's real height. The character must be in a T-pose: arms out along X, palms down.
"""
import math

import bmesh
import bpy
from mathutils import Vector

RING = 10  # vertices round each tube

# Offsets from the wrist (the hand bone's head), for the LEFT hand of a 1.65 m character:
# x runs out along the arm, y is toward the back (the thumb is on the -y side), z is up.
CUT = 0.047          # the old hand is removed beyond this far past the wrist
WRIST_RADIUS = 0.044
PALM = {"start": 0.037, "full": 0.085, "end": 0.150, "centre": (-0.022, -0.003), "half_width": 0.054, "half_thick": 0.021}
FINGERS = {
    # name: (root offset from wrist, direction, segment length, half width, half thickness)
    "Index": ((0.148, -0.058, -0.003), (1.0, -0.04, 0.0), 0.027, 0.0165, 0.0165),
    "Middle": ((0.150, -0.003, -0.003), (1.0, 0.03, 0.0), 0.028, 0.0335, 0.0170),
    "Thumb": ((0.075, -0.066, -0.008), (0.55, -0.83, -0.08), 0.024, 0.0175, 0.0175),
}
SEGMENTS = 3


def _ring(bm, centre, axis, up, half_width, half_thick):
    """A ring of vertices: an oval across `axis`, `half_thick` along `up`."""
    side = axis.cross(up).normalized()
    up = side.cross(axis).normalized()
    verts = []
    for i in range(RING):
        a = 2 * math.pi * i / RING
        verts.append(bm.verts.new(centre + side * (math.cos(a) * half_width) + up * (math.sin(a) * half_thick)))
    return verts


def _bridge(bm, ring_a, ring_b):
    for i in range(RING):
        j = (i + 1) % RING
        bm.faces.new((ring_a[i], ring_a[j], ring_b[j], ring_b[i]))


def _cap(bm, ring, tip):
    apex = bm.verts.new(tip)
    for i in range(RING):
        bm.faces.new((ring[i], ring[(i + 1) % RING], apex))
    return apex


def _build_side(mesh_obj, arm_obj, side, scale, uv, log):
    """Build one hand in world space and return (new bone specs, per-vertex weights)."""
    sign = 1.0 if side == "Left" else -1.0
    hand_bone = arm_obj.data.bones[f"mixamorig:{side}Hand"]
    wrist = arm_obj.matrix_world @ hand_bone.head_local
    up = Vector((0, 0, 1))

    def at(offset):
        return wrist + Vector((offset[0] * sign, offset[1], offset[2])) * scale

    def direction(d):
        return Vector((d[0] * sign, d[1], d[2])).normalized()

    world_to_mesh = mesh_obj.matrix_world.inverted()
    me = mesh_obj.data
    hand_group = f"mixamorig:{side}Hand"
    fore_group = f"mixamorig:{side}ForeArm"

    # --- remove the old hand: everything past the cut on this side
    bm = bmesh.new()
    bm.from_mesh(me)
    cut_x = (wrist.x * sign) + CUT * scale
    doomed = [v for v in bm.verts if (mesh_obj.matrix_world @ v.co).x * sign > cut_x]
    log(f"{side} hand: removing {len(doomed)} old vertices past x={cut_x * sign:.3f}")
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")

    deform = bm.verts.layers.deform.verify()
    uv_layer = bm.loops.layers.uv.verify()
    groups = {g.name: g.index for g in mesh_obj.vertex_groups}

    def weigh(verts, weights):
        for v in verts:
            for name, w in weights.items():
                if w > 0:
                    v[deform][groups[name]] = w

    def place(verts):
        for v in verts:
            v.co = world_to_mesh @ v.co

    made = []  # every new vertex, to convert to mesh space once at the end

    # --- wrist and palm: one tube, round at the wrist and widening into a flat palm
    arm_axis = Vector((sign, 0, 0))
    palm_centre = Vector((0, PALM["centre"][0], PALM["centre"][1])) * scale
    stations = [
        # (how far out, centre shift 0..1 toward the palm's centre, half width, half thickness, forearm weight)
        (CUT - 0.022, 0.0, WRIST_RADIUS, WRIST_RADIUS, 0.45),
        (CUT + 0.004, 0.0, WRIST_RADIUS * 0.98, WRIST_RADIUS * 0.93, 0.15),
        (PALM["start"] + 0.030, 0.6, PALM["half_width"] * 0.92, PALM["half_thick"] * 1.25, 0.0),
        (PALM["full"], 1.0, PALM["half_width"], PALM["half_thick"], 0.0),
        (PALM["end"] - 0.012, 1.0, PALM["half_width"], PALM["half_thick"], 0.0),
        (PALM["end"] + 0.004, 1.0, PALM["half_width"] * 0.86, PALM["half_thick"] * 0.8, 0.0),
    ]
    previous = None
    for out, shift, hw, ht, fore in stations:
        ring = _ring(bm, wrist + arm_axis * (out * scale) + palm_centre * shift, arm_axis, up, hw * scale, ht * scale)
        weigh(ring, {hand_group: 1 - fore, fore_group: fore})
        made += ring
        if previous:
            _bridge(bm, previous, ring)
        previous = ring
    out, shift = PALM["end"] + 0.010, 1.0
    apex = _cap(bm, previous, wrist + arm_axis * (out * scale) + palm_centre * shift)
    weigh([apex], {hand_group: 1})
    made.append(apex)
    # close the wrist end too, inside the arm, so the hand is a sealed shape
    first = [v for v in made[:RING]]
    back = bm.verts.new(wrist + arm_axis * ((CUT - 0.03) * scale))
    for i in range(RING):
        bm.faces.new((first[(i + 1) % RING], first[i], back))
    weigh([back], {hand_group: 0.5, fore_group: 0.5})
    made.append(back)

    # --- fingers: a tube per finger, bending at each joint
    bones = []
    for name, (root, d, seg, hw, ht) in FINGERS.items():
        axis = direction(d)
        start = at(root)
        joints = [start + axis * (seg * scale * i) for i in range(SEGMENTS + 1)]
        bone_names = [f"mixamorig:{side}Hand{name}{i + 1}" for i in range(SEGMENTS)]
        for n in bone_names:
            if n not in groups:
                groups[n] = mesh_obj.vertex_groups.new(name=n).index
        for i, n in enumerate(bone_names):
            bones.append((n, joints[i], joints[i + 1], bone_names[i - 1] if i else hand_group))

        previous = None
        # rooted a little inside the palm so there is no gap when the finger bends
        ring = _ring(bm, start - axis * (0.014 * scale), axis, up, hw * scale, ht * scale)
        weigh(ring, {hand_group: 0.5, bone_names[0]: 0.5})
        made += ring
        previous = ring
        for i in range(SEGMENTS):
            taper = 1.0 - 0.07 * i
            # the middle of each segment belongs to its bone alone...
            mid = _ring(bm, (joints[i] + joints[i + 1]) / 2, axis, up, hw * scale * taper, ht * scale * taper)
            weigh(mid, {bone_names[i]: 1})
            made += mid
            _bridge(bm, previous, mid)
            previous = mid
            # ...and each knuckle is shared by the two bones that meet there
            if i < SEGMENTS - 1:
                knuckle = _ring(bm, joints[i + 1], axis, up, hw * scale * taper * 0.97, ht * scale * taper * 0.97)
                weigh(knuckle, {bone_names[i]: 0.5, bone_names[i + 1]: 0.5})
                made += knuckle
                _bridge(bm, previous, knuckle)
                previous = knuckle
        end = _ring(bm, joints[-1] - axis * (0.004 * scale), axis, up, hw * scale * 0.72, ht * scale * 0.72)
        weigh(end, {bone_names[-1]: 1})
        made += end
        _bridge(bm, previous, end)
        tip = _cap(bm, end, joints[-1] + axis * (0.006 * scale))
        weigh([tip], {bone_names[-1]: 1})
        made.append(tip)

    place(made)
    bm.verts.ensure_lookup_table()
    made_set = set(made)
    new_faces = [f for f in bm.faces if all(v in made_set for v in f.verts)]
    bmesh.ops.recalc_face_normals(bm, faces=new_faces)
    for f in new_faces:
        f.smooth = True
        # every corner samples one patch of painted skin
        for loop in f.loops:
            loop[uv_layer].uv = uv
    bm.to_mesh(me)
    bm.free()
    me.update()
    log(f"{side} hand: {len(made)} new vertices, {len(new_faces)} faces, bones {[b[0].split(':')[1] for b in bones]}")
    return bones


def _skin_uv(mesh_obj, wrist_x):
    """UV of a texel of plain skin, taken from the old hands before they are removed."""
    me = mesh_obj.data
    image = next((n.image for m in me.materials if m and m.use_nodes for n in m.node_tree.nodes
                  if n.type == "TEX_IMAGE" and n.image), None)
    uv_data = me.uv_layers.active.data if me.uv_layers.active else None
    if not image or not uv_data:
        return (0.5, 0.5)
    w, h = image.size
    pixels = image.pixels[:]
    samples = []
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = mesh_obj.matrix_world @ me.vertices[me.loops[li].vertex_index].co
            if abs(co.x) > wrist_x + 0.06:
                u, v = uv_data[li].uv
                i = (min(h - 1, max(0, int(v * h))) * w + min(w - 1, max(0, int(u * w)))) * 4
                samples.append((pixels[i] + pixels[i + 1] + pixels[i + 2], pixels[i:i + 3], (u, v)))
    if not samples:
        return (0.5, 0.5)
    # skin is the lighter part of the hand; take a texel two thirds of the way up in brightness
    samples.sort(key=lambda s: s[0])
    return samples[len(samples) * 2 // 3][2]


def add_hands(arm_obj, mesh_obj, log):
    """Replace both hands on `mesh_obj` and add their finger bones to `arm_obj`."""
    arm_obj.data.pose_position = "REST"
    bpy.context.view_layer.update()
    verts_z = [(mesh_obj.matrix_world @ v.co).z for v in mesh_obj.data.vertices]
    scale = (max(verts_z) - min(verts_z)) / 1.65
    wrist_x = abs((arm_obj.matrix_world @ arm_obj.data.bones["mixamorig:LeftHand"].head_local).x)
    uv = _skin_uv(mesh_obj, wrist_x)
    log(f"hands: character scale {scale:.3f}, skin texel at uv {uv[0]:.3f},{uv[1]:.3f}")

    specs = []
    for side in ("Left", "Right"):
        specs += _build_side(mesh_obj, arm_obj, side, scale, uv, log)

    # --- the finger bones
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    to_arm = arm_obj.matrix_world.inverted()
    edit = arm_obj.data.edit_bones
    for name, head, tail, parent in specs:
        bone = edit.get(name) or edit.new(name)
        bone.head = to_arm @ head
        bone.tail = to_arm @ tail
        bone.parent = edit[parent]
        bone.use_connect = False
        bone.use_deform = True
    bpy.ops.object.mode_set(mode="OBJECT")
    arm_obj.data.pose_position = "POSE"
    bpy.context.view_layer.update()
    return [s[0] for s in specs]
