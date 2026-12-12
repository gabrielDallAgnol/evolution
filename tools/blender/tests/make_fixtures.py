"""Builds stand-in assets so the pipeline can be smoke-tested without real art or Mixamo.

Writes <project>/raw/hero_apose.glb and <project>/mixamo/<clip>.fbx with a tiny
mixamorig-named skeleton. Not art: just enough structure to exercise the scripts.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from _common import CharPaths, clear_scene, clip_names, ensure_dir, log, parse_args  # noqa: E402

BONES = [  # name, head, tail, parent
    ("mixamorig:Hips", (0, 0, 0.95), (0, 0, 1.05), None),
    ("mixamorig:Spine", (0, 0, 1.05), (0, 0, 1.15), "mixamorig:Hips"),
    ("mixamorig:Spine1", (0, 0, 1.15), (0, 0, 1.25), "mixamorig:Spine"),
    ("mixamorig:Spine2", (0, 0, 1.25), (0, 0, 1.38), "mixamorig:Spine1"),
    ("mixamorig:Neck", (0, 0, 1.38), (0, 0, 1.48), "mixamorig:Spine2"),
    ("mixamorig:Head", (0, 0, 1.48), (0, 0, 1.65), "mixamorig:Neck"),
    ("mixamorig:LeftArm", (0.18, 0, 1.36), (0.38, 0, 1.16), "mixamorig:Spine2"),
    ("mixamorig:LeftForeArm", (0.38, 0, 1.16), (0.55, 0, 0.98), "mixamorig:LeftArm"),
    ("mixamorig:LeftHand", (0.55, 0, 0.98), (0.62, 0, 0.9), "mixamorig:LeftForeArm"),
    ("mixamorig:RightArm", (-0.18, 0, 1.36), (-0.38, 0, 1.16), "mixamorig:Spine2"),
    ("mixamorig:RightForeArm", (-0.38, 0, 1.16), (-0.55, 0, 0.98), "mixamorig:RightArm"),
    ("mixamorig:RightHand", (-0.55, 0, 0.98), (-0.62, 0, 0.9), "mixamorig:RightForeArm"),
    ("mixamorig:LeftUpLeg", (0.1, 0, 0.95), (0.1, 0, 0.5), "mixamorig:Hips"),
    ("mixamorig:LeftLeg", (0.1, 0, 0.5), (0.1, 0, 0.05), "mixamorig:LeftUpLeg"),
    ("mixamorig:RightUpLeg", (-0.1, 0, 0.95), (-0.1, 0, 0.5), "mixamorig:Hips"),
    ("mixamorig:RightLeg", (-0.1, 0, 0.5), (-0.1, 0, 0.05), "mixamorig:RightUpLeg"),
]


def make_body():
    """A few primitives standing in for a generated character, parented under an empty."""
    root = bpy.data.objects.new("GLTF_Root", None)
    bpy.context.scene.collection.objects.link(root)
    root.scale = (3.0, 3.0, 3.0)  # wrong scale on purpose: prep must normalize it
    root.location = (2.0, -1.0, 0.5)
    parts = []
    bpy.ops.mesh.primitive_cylinder_add(radius=0.15, depth=0.7, location=(0, 0, 1.2))
    parts.append(bpy.context.object)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.11, location=(0, 0, 1.56))
    parts.append(bpy.context.object)
    for x in (0.1, -0.1):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.06, depth=0.9, location=(x, 0, 0.45))
        parts.append(bpy.context.object)
    for x in (1, -1):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.045, depth=0.55, location=(x * 0.38, 0, 1.15),
                                            rotation=(0, x * math.radians(45), 0))
        parts.append(bpy.context.object)
    mat = bpy.data.materials.new("Cloth")
    for p in parts:
        p.data.materials.append(mat)
        p.parent = root
    return root, parts


def make_armature():
    arm_data = bpy.data.armatures.new("Armature")
    arm = bpy.data.objects.new("Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for name, head, tail, parent in BONES:
        b = arm_data.edit_bones.new(name)
        b.head, b.tail = Vector(head), Vector(tail)
        if parent:
            b.parent = arm_data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def animate(arm, clip):
    ad = arm.animation_data_create()
    action = bpy.data.actions.new(clip)
    ad.action = action
    hips = arm.pose.bones["mixamorig:Hips"]
    larm = arm.pose.bones["mixamorig:LeftArm"]
    larm.rotation_mode = "XYZ"
    n = 24 if clip != "idle" else 48
    for f in range(1, n + 2, 4):
        t = (f - 1) / n
        # walk/run drift forward on purpose: the assembler must remove it.
        # Hips points up, so its local Y is world up and local X/Z are horizontal.
        drift = 0.8 * t if clip in ("walk", "run") else 0.0
        hips.location = (0.02 * math.sin(t * 6.283), 0.03 * math.sin(t * 12.566), drift)
        hips.keyframe_insert("location", frame=f)
        larm.rotation_euler = (0, 0, math.sin(t * 6.283) * (1.2 if "attack" in clip else 0.3))
        larm.keyframe_insert("rotation_euler", frame=f)
    return action


def main():
    args = parse_args()
    paths = CharPaths(args)
    ensure_dir(os.path.dirname(paths.apose_glb))
    mixamo = ensure_dir(paths.mixamo_dir)
    # The hero gets its 10 clips; another character gets --clips (default: an enemy's set).
    if args.name != "hero" and not args.clips:
        args.clips = "idle,walk,attack,hit,death"
    CLIPS, _ = clip_names(args)

    clear_scene()
    make_body()
    bpy.ops.export_scene.gltf(filepath=paths.apose_glb, export_format="GLB")
    log(f"fixture {paths.apose_glb}")

    for clip in CLIPS:
        clear_scene()
        bpy.context.scene.render.fps = 30
        arm = make_armature()
        objs = [arm]
        if clip == "idle":  # "With Skin"
            _, parts = make_body()
            bpy.ops.object.select_all(action="DESELECT")
            for p in parts:
                p.parent = None
                p.select_set(True)
            bpy.context.view_layer.objects.active = parts[0]
            bpy.ops.object.join()
            body = bpy.context.object
            body.matrix_world.identity()
            body.name = "Body"
            body.select_set(True)
            arm.select_set(True)
            bpy.context.view_layer.objects.active = arm
            bpy.ops.object.parent_set(type="ARMATURE_ENVELOPE")
            objs.append(body)
        action = animate(arm, clip)
        bpy.context.scene.frame_start, bpy.context.scene.frame_end = map(int, action.frame_range)
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.ops.export_scene.fbx(filepath=os.path.join(mixamo, f"{clip}.fbx"), use_selection=True,
                                 bake_anim=True, bake_anim_use_all_actions=False,
                                 bake_anim_use_nla_strips=False, add_leaf_bones=False)
        log(f"fixture mixamo/{clip}.fbx")


if __name__ == "__main__":
    main()
