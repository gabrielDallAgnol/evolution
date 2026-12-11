"""Checkpoint 1b — rig the hero ourselves when Mixamo's auto-rigger refuses it.

Mixamo skips its auto-rigger for an upload that already carries a skeleton
with Mixamo bone names, and still retargets every animation onto it. So we
build that skeleton here, skin the mesh with Blender's automatic weights,
straighten the arms into a T-pose (what Mixamo expects as the bind pose) and
export raw/hero_rigged_for_mixamo.fbx.

    blender -b --python tools/blender/rig_for_mixamo.py -- [--preview]

Input is raw/hero_for_mixamo.fbx from prep_for_mixamo.py (1.65 m tall, feet at
Z=0, facing -Y). Joint positions below are fractions of that height measured
from the current hero; adjust JOINTS for a different body.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from _common import clear_scene, ensure_dir, log, parse_args, render_preview  # noqa: E402

H = 1.65  # prep_for_mixamo normalises the hero to this height

# Character's left is +X (it faces -Y). Values are metres for a 1.65 m hero
# and are scaled by the actual mesh height. Right side is mirrored.
CENTRE = {
    "Hips": (0.0, 0.0, 0.68),
    "Spine": (0.0, 0.0, 0.78),
    "Spine1": (0.0, 0.0, 0.90),
    "Spine2": (0.0, 0.0, 1.02),
    "Neck": (0.0, 0.0, 1.18),
    "Head": (0.0, 0.0, 1.27),
    "HeadTop_End": (0.0, 0.0, 1.65),
}
SIDE = {  # left side; right = mirror in X
    "Shoulder": (0.04, 0.0, 1.15),
    "Arm": (0.155, 0.01, 1.14),
    "ForeArm": (0.28, 0.02, 0.98),
    "Hand": (0.37, -0.02, 0.83),
    "HandEnd": (0.445, -0.06, 0.66),
    "UpLeg": (0.10, 0.0, 0.66),
    "Leg": (0.13, -0.02, 0.38),
    "Foot": (0.155, 0.03, 0.09),
    "ToeBase": (0.165, -0.08, 0.02),
    "Toe_End": (0.17, -0.15, 0.02),
}
# (bone, head joint, tail joint, parent)
CHAIN = [
    ("Hips", "Hips", "Spine", None),
    ("Spine", "Spine", "Spine1", "Hips"),
    ("Spine1", "Spine1", "Spine2", "Spine"),
    ("Spine2", "Spine2", "Neck", "Spine1"),
    ("Neck", "Neck", "Head", "Spine2"),
    ("Head", "Head", "HeadTop_End", "Neck"),
]
SIDE_CHAIN = [
    ("Shoulder", "Shoulder", "Arm", "Spine2"),
    ("Arm", "Arm", "ForeArm", "{s}Shoulder"),
    ("ForeArm", "ForeArm", "Hand", "{s}Arm"),
    ("Hand", "Hand", "HandEnd", "{s}ForeArm"),
    ("UpLeg", "UpLeg", "Leg", "Hips"),
    ("Leg", "Leg", "Foot", "{s}UpLeg"),
    ("Foot", "Foot", "ToeBase", "{s}Leg"),
    ("ToeBase", "ToeBase", "Toe_End", "{s}Foot"),
]
P = "mixamorig:"


def joint(name, side, scale):
    if side is None:
        x, y, z = CENTRE[name]
    else:
        x, y, z = SIDE[name]
        if side == "Right":
            x = -x
    return Vector((x, y, z)) * scale


def build_armature(scale):
    arm_data = bpy.data.armatures.new("Armature")
    arm = bpy.data.objects.new("Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add(name, head, tail, parent):
        b = eb.new(P + name)
        b.head, b.tail = head, tail
        b.roll = 0.0
        if parent:
            b.parent = eb[P + parent]
            b.use_connect = (b.parent.tail - b.head).length < 1e-4
        return b

    for name, h, t, parent in CHAIN:
        add(name, joint(h, None, scale), joint(t, None, scale), parent)
    for side in ("Left", "Right"):
        for name, h, t, parent in SIDE_CHAIN:
            add(side + name, joint(h, side, scale), joint(t, side, scale),
                parent.format(s=side) if parent else None)
    # Leaf bones Mixamo's own skeleton has (end markers, no weights).
    for side in ("Left", "Right"):
        hand = eb[P + side + "Hand"]
        end = eb.new(P + side + "HandIndex1")  # keeps Mixamo's hand detection happy
        end.head = hand.tail
        end.tail = hand.tail + (hand.tail - hand.head).normalized() * 0.03 * scale
        end.parent = hand
        end.use_deform = False
    head = eb[P + "Head"]
    top = eb.new(P + "HeadTop_End")
    top.head = head.tail
    top.tail = head.tail + Vector((0, 0, 0.05 * scale))
    top.parent = head
    top.use_deform = False
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def skin(mesh, arm):
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    groups = {g.name for g in mesh.vertex_groups}
    unweighted = sum(1 for v in mesh.data.vertices if not any(g.weight > 1e-4 for g in v.groups))
    log(f"auto weights: {len(groups)} groups, {unweighted} vertices without weight")
    if unweighted > len(mesh.data.vertices) * 0.01:
        raise SystemExit("bone heat weighting left too many vertices unweighted")


def straighten_arms_to_t_pose(mesh, arm):
    """Pose each arm chain horizontal, bake that into the mesh and the rest pose."""
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    for side, sx in (("Left", 1.0), ("Right", -1.0)):
        target = Vector((sx, 0.0, 0.0))
        for name in ("Arm", "ForeArm", "Hand"):
            pb = arm.pose.bones[P + side + name]
            bpy.context.view_layer.update()
            cur = (pb.tail - pb.head).normalized()  # armature space, includes parents
            rot = cur.rotation_difference(target)
            # Express the armature-space rotation in the bone's local frame.
            m = pb.matrix.to_3x3()
            local = (m.inverted() @ rot.to_matrix() @ m).to_quaternion()
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = local @ pb.rotation_quaternion
    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")

    # Bake the deformation into the mesh, then make the pose the new rest pose.
    mod = next(m for m in mesh.modifiers if m.type == "ARMATURE")
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    new = mesh.modifiers.new("Armature", "ARMATURE")
    new.object = arm
    log("arms straightened to T-pose and applied as rest pose")


def test_pose(arm, on):
    """A deliberately strong pose for the preview, to judge weights."""
    pose = {
        "LeftArm": (0, 0, -60), "RightArm": (0, 0, 60),
        "LeftForeArm": (0, 0, -70), "RightForeArm": (0, 0, 70),
        "LeftUpLeg": (-50, 0, 0), "LeftLeg": (80, 0, 0),
        "Spine1": (15, 0, 0), "Head": (0, 25, 0),
    }
    for name, deg in pose.items():
        pb = arm.pose.bones[P + name]
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = [math.radians(d) for d in deg] if on else (0, 0, 0)
    bpy.context.view_layer.update()


def main():
    args = parse_args()
    src = os.path.join(args.project, "raw", "hero_for_mixamo.fbx")
    dst = os.path.join(args.project, "raw", "hero_rigged_for_mixamo.fbx")
    clear_scene()
    bpy.ops.import_scene.fbx(filepath=src)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if len(meshes) != 1:
        raise SystemExit(f"expected one mesh in {src}, found {len(meshes)}")
    mesh = meshes[0]
    mesh.name = "Hero_Mesh"
    height = max((mesh.matrix_world @ Vector(c)).z for c in mesh.bound_box)
    scale = height / H
    log(f"mesh height {height:.3f} m, joint scale {scale:.3f}")

    arm = build_armature(scale)
    skin(mesh, arm)
    straighten_arms_to_t_pose(mesh, arm)

    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.fbx(
        filepath=dst, use_selection=True, object_types={"MESH", "ARMATURE"},
        path_mode="COPY", embed_textures=True, apply_scale_options="FBX_SCALE_ALL",
        add_leaf_bones=False, bake_anim=False, use_armature_deform_only=False,
    )
    log(f"exported {dst}")

    if args.preview:
        out = ensure_dir(os.path.join(args.project, "export", "previews"))
        render_preview(os.path.join(out, "rig_tpose.png"), mesh, yaw_deg=0.0)
        test_pose(arm, True)
        render_preview(os.path.join(out, "rig_testpose.png"), mesh, yaw_deg=0.0)
        render_preview(os.path.join(out, "rig_testpose_side.png"), mesh, yaw_deg=60.0)
        test_pose(arm, False)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(args.project, "export", "hero_rigged.blend"))


if __name__ == "__main__":
    main()
