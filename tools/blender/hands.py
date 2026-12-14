"""New hands with five fingers, grafted onto a rigged character at the wrists.

Image-to-3D gives hands as one fused lump, which cannot open, close or grip. This cuts the
old hands off just past the wrist and puts a properly modelled hand in their place: the
stylized hand from Blender Studio's Human Base Meshes bundle (CC0), kept in
assets/hand_stylized.json (see extract_hand_base.py). The join sits under the character's
wrist wraps.

That hand comes divided into one region per finger segment. Those regions give both the
finger joints (where two regions meet) and the skinning (each region follows its bone, eased
across the joints), so nothing is placed or painted by hand.

The finger bones use Mixamo's names (`mixamorig:LeftHandThumb1..3`, `...Index1..3`,
`...Middle1..3`, `...Ring1..3`, `...Pinky1..3`), so finger animation from Mixamo would apply
later. The clips made so far carry none, so the game poses the fingers itself.

Called from assemble_master.py (`--hands`); not a script on its own. The character must be in
a T-pose: arms out along X, palms down, facing -Y.
"""
import json
import os

import bmesh
import bpy
from mathutils import Vector

ASSET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "hand_stylized.json")

# The regions (sculpt face sets) of the source hand, root to tip.
FINGER_SETS = {
    "Thumb": [288, 285, 284],
    "Index": [278, 283, 282],
    "Middle": [277, 279, 272],
    "Ring": [280, 274, 275],
    "Pinky": [281, 286, 276],
}
PALM_SET = 273
WRIST_SETS = (262, 287)

# How the hand sits on a 1.65 m character; lengths scale with the character's height.
CUT = 0.047           # the old hand is removed beyond this far past the wrist joint
WRIST_INSET = 0.012   # the new hand's wrist end sits this far past the wrist joint, well inside the wrap
LENGTH = 0.215        # from the new hand's wrist end to the tip of the middle finger
THICKEN = 1.25        # the character is chunky: the hand is this much thicker than the source
WIDEN = 1.08
WRIST_FIT = 0.97      # the hand's wrist end is this fraction of the arm's own size at the cut: just inside it
FLARE_LENGTH = 0.045  # how much of the source hand's wrist takes part in meeting the arm


def _load():
    with open(ASSET) as f:
        data = json.load(f)
    verts = [Vector(v) for v in data["vertices"]]
    return verts, data["faces"], data["face_sets"]


def _source_frame(verts, faces, sets):
    """The source hand's wrist centre, and its own axes: along the fingers, out of the palm, toward the thumb."""
    wrist_verts = {i for f, s in zip(faces, sets) if s == WRIST_SETS[1] for i in f}
    wrist = sum((verts[i] for i in wrist_verts), Vector()) / len(wrist_verts)
    middle_tip = min((verts[i] for f, s in zip(faces, sets) if s == FINGER_SETS["Middle"][2] for i in f), key=lambda v: v.z)
    fingers = Vector((0, 0, -1))
    thumb_centre = sum((verts[i] for f, s in zip(faces, sets) if s == FINGER_SETS["Thumb"][2] for i in f), Vector())
    thumb_centre /= sum(len(f) for f, s in zip(faces, sets) if s == FINGER_SETS["Thumb"][2])
    palm = Vector((0, 1, 0)) if thumb_centre.y > wrist.y else Vector((0, -1, 0))  # the thumb curls to the palm side
    thumb = Vector((1, 0, 0)) if thumb_centre.x > wrist.x else Vector((-1, 0, 0))
    return wrist, fingers, palm, thumb, abs((middle_tip - wrist).dot(fingers))


def _shape(verts, faces, sets, scale, arm_half_thick, arm_half_wide, wrist_fit=WRIST_FIT):
    """The source hand, resized for the character, as offsets from its wrist in hand axes (along, palm, thumb).

    `arm_half_thick` and `arm_half_wide` are the arm's own half sizes at the cut, top to bottom
    and front to back: the hand's wrist end is widened to exactly those, so the two meet.
    """
    wrist, fingers, palm, thumb, length = _source_frame(verts, faces, sets)
    size = LENGTH * scale / length
    cap = {i for f, s in zip(faces, sets) if s == WRIST_SETS[1] for i in f}
    source_thick = max(abs((verts[i] - wrist).dot(palm)) for i in cap) * size
    source_wide = max(abs((verts[i] - wrist).dot(thumb)) for i in cap) * size
    flare_thick = arm_half_thick * wrist_fit / source_thick
    flare_wide = arm_half_wide * wrist_fit / source_wide
    shaped = []
    for v in verts:
        d = v - wrist
        along = d.dot(fingers)
        # Near the wrist the hand widens to the thickness of the character's arm, so the join closes.
        t = max(0.0, 1.0 - along / FLARE_LENGTH)
        t = t * t * (3 - 2 * t)
        out = d.dot(palm) * (THICKEN + (flare_thick - THICKEN) * t)
        side = d.dot(thumb) * (WIDEN + (flare_wide - WIDEN) * t)
        shaped.append(Vector((along, out, side)) * size)
    return shaped


def _joints(shaped, faces, sets):
    """For each finger: root, two knuckles and tip, found where the finger's regions meet."""
    verts_of = {}
    for face, s in zip(faces, sets):
        verts_of.setdefault(s, set()).update(face)

    def meeting(a, b):
        shared = verts_of[a] & verts_of[b]
        return sum((shaped[i] for i in shared), Vector()) / len(shared)

    chains = {}
    for name, (first, second, third) in FINGER_SETS.items():
        root = meeting(PALM_SET, first)
        k1 = meeting(first, second)
        k2 = meeting(second, third)
        tip = max((shaped[i] for i in verts_of[third]), key=lambda v: (v - k2).length)
        chains[name] = [root, k1, k2, tip]
    return chains


def _weights(shaped, faces, sets, side):
    """Per vertex: {group name: weight}. A region follows its bone; shared and nearby vertices are blended."""
    bone_of = {PALM_SET: f"mixamorig:{side}Hand", WRIST_SETS[0]: f"mixamorig:{side}Hand", WRIST_SETS[1]: f"mixamorig:{side}Hand"}
    for name, chain in FINGER_SETS.items():
        for i, s in enumerate(chain):
            bone_of[s] = f"mixamorig:{side}Hand{name}{i + 1}"
    raw = [dict() for _ in shaped]
    neighbours = [set() for _ in shaped]
    for face, s in zip(faces, sets):
        for i in face:
            raw[i][bone_of[s]] = raw[i].get(bone_of[s], 0.0) + 1.0
            neighbours[i].update(face)

    def normalised(w):
        total = sum(w.values())
        return {k: v / total for k, v in w.items()}

    raw = [normalised(w) for w in raw]
    # One pass of averaging with the neighbours softens each joint over a ring or two of vertices.
    smooth = []
    for i, w in enumerate(raw):
        mixed = dict(w)
        others = [j for j in neighbours[i] if j != i]
        for j in others:
            for k, v in raw[j].items():
                mixed[k] = mixed.get(k, 0.0) + v / len(others)
        smooth.append(normalised(mixed))
    # The wrist end is shared with the forearm, so the join bends with the arm on both sides.
    fore = f"mixamorig:{side}ForeArm"
    for i, v in enumerate(shaped):
        share = 0.45 * max(0.0, 1.0 - v.x / 0.03)
        if share > 0:
            smooth[i] = {**{k: w * (1 - share) for k, w in smooth[i].items()}, fore: share}
    return smooth


def _graft(mesh_obj, arm_obj, side, scale, uv, source, log, wrist_fit=WRIST_FIT):
    verts, faces, sets = source
    sign = 1.0 if side == "Left" else -1.0
    hand_bone = arm_obj.data.bones[f"mixamorig:{side}Hand"]
    wrist = arm_obj.matrix_world @ hand_bone.head_local
    me = mesh_obj.data
    cut_x = wrist.x * sign + CUT * scale

    # The arm's real cross-section where the hand joins it. The bone runs near the arm's middle
    # but not on it, so the hand is centred on the arm as it is modelled, not on the bone.
    ring = [mesh_obj.matrix_world @ v.co for v in me.vertices]
    # A band just behind the cut, clear of the old hand's bulge. Image-to-3D leaves stray spikes
    # on cloth, so the size is taken between the 8th and 92nd percentile, not the extremes.
    ring = [c for c in ring if cut_x - 0.05 * scale < c.x * sign < cut_x - 0.008 * scale and abs(c.z - wrist.z) < 0.15 * scale]
    if len(ring) >= 12:
        def span(values):
            values = sorted(values)
            return values[int(len(values) * 0.08)], values[int(len(values) * 0.92)]
        y0, y1 = span([c.y for c in ring])
        z0, z1 = span([c.z for c in ring])
        centre_y, centre_z = (y0 + y1) / 2, (z0 + z1) / 2
        half_wide, half_thick = (y1 - y0) / 2, (z1 - z0) / 2
    else:
        centre_y, centre_z, half_wide, half_thick = wrist.y, wrist.z, 0.043 * scale, 0.043 * scale
    log(f"{side} arm at the cut: centre y={centre_y:.3f} z={centre_z:.3f} (bone y={wrist.y:.3f} z={wrist.z:.3f}), "
        f"{half_wide * 2:.3f} front to back, {half_thick * 2:.3f} top to bottom")
    shaped = _shape(verts, faces, sets, scale, half_thick, half_wide, wrist_fit=wrist_fit)
    origin = Vector((wrist.x, centre_y, centre_z))

    # Hand axes -> the world, for this side of a T-pose: fingers out along the arm, palm down,
    # thumb forward (-Y). The source is a right hand; the left is its mirror.
    def to_world(p):
        return origin + Vector((sign * (WRIST_INSET * scale + p.x), -p.z, -p.y))

    world = [to_world(p) for p in shaped]
    bm = bmesh.new()
    bm.from_mesh(me)
    # Slice the old hand off with a flat cut, so the wrap ends in a clean straight edge.
    # (Deleting vertices past the line instead leaves a ragged, spiky rim.)
    to_local = mesh_obj.matrix_world.inverted()
    before = len(bm.verts)
    near = [v for v in bm.verts if (mesh_obj.matrix_world @ v.co).x * sign > cut_x - 0.08 * scale]
    near_set = set(near)
    geom = near + [e for e in bm.edges if e.verts[0] in near_set and e.verts[1] in near_set]
    geom += [f for f in bm.faces if all(v in near_set for v in f.verts)]
    bmesh.ops.bisect_plane(
        bm, geom=geom, dist=1e-5,
        plane_co=to_local @ Vector((cut_x * sign, wrist.y, wrist.z)),
        plane_no=(to_local.to_3x3() @ Vector((sign, 0, 0))).normalized(),
        clear_outer=True, clear_inner=False,
    )
    doomed = range(max(0, before - len(bm.verts)))

    deform = bm.verts.layers.deform.verify()
    uv_layer = bm.loops.layers.uv.verify()
    weights = _weights(shaped, faces, sets, side)
    for name in {k for w in weights for k in w}:
        if name not in mesh_obj.vertex_groups:
            mesh_obj.vertex_groups.new(name=name)
    groups = {g.name: g.index for g in mesh_obj.vertex_groups}

    to_mesh = mesh_obj.matrix_world.inverted()
    new_verts = []
    for p, w in zip(world, weights):
        v = bm.verts.new(to_mesh @ p)
        for name, value in w.items():
            if value > 0.001:
                v[deform][groups[name]] = value
        new_verts.append(v)
    new_faces = []
    for face in faces:
        corners = [new_verts[i] for i in face]
        # Mirroring turns the faces inside out; reversing the corners turns them back.
        new_faces.append(bm.faces.new(corners if side == "Right" else corners[::-1]))
    bmesh.ops.recalc_face_normals(bm, faces=new_faces)
    for f in new_faces:
        f.smooth = True
        for loop in f.loops:
            loop[uv_layer].uv = uv  # every corner samples one patch of painted skin
    bm.to_mesh(me)
    bm.free()
    me.update()

    bones = []
    for name, chain in _joints(shaped, faces, sets).items():
        points = [to_world(p) for p in chain]
        for i in range(3):
            parent = f"mixamorig:{side}Hand{name}{i}" if i else f"mixamorig:{side}Hand"
            bones.append((f"mixamorig:{side}Hand{name}{i + 1}", points[i], points[i + 1], parent))
    log(f"{side} hand: old hand sliced off ({len(doomed)} fewer vertices), added {len(new_verts)} with {len(new_faces)} faces and {len(bones)} finger bones")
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
                samples.append((pixels[i] + pixels[i + 1] + pixels[i + 2], (u, v)))
    if not samples:
        return (0.5, 0.5)
    # skin is the lighter part of the hand; take a texel two thirds of the way up in brightness
    samples.sort(key=lambda s: s[0])
    return samples[len(samples) * 2 // 3][1]


def add_hands(arm_obj, mesh_obj, log, wrist_fit=WRIST_FIT):
    """Replace both hands on `mesh_obj` and add their finger bones to `arm_obj`. Returns the bone names."""
    arm_obj.data.pose_position = "REST"
    bpy.context.view_layer.update()
    heights = [(mesh_obj.matrix_world @ v.co).z for v in mesh_obj.data.vertices]
    scale = (max(heights) - min(heights)) / 1.65
    wrist_x = abs((arm_obj.matrix_world @ arm_obj.data.bones["mixamorig:LeftHand"].head_local).x)
    uv = _skin_uv(mesh_obj, wrist_x)
    source = _load()
    log(f"hands: character scale {scale:.3f}, skin texel at uv {uv[0]:.3f},{uv[1]:.3f}, source hand {len(source[0])} vertices")

    specs = []
    for side in ("Left", "Right"):
        specs += _graft(mesh_obj, arm_obj, side, scale, uv, source, log, wrist_fit=wrist_fit)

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
