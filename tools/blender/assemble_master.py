"""Checkpoint 2: merge Mixamo clips into one armature, add sockets, export <name>_master.glb.

Input:  <project>/mixamo/idle.fbx (With Skin) + the other clips (Without Skin)
Output: <project>/export/hero_master.glb (+ export/previews/*.png with --preview)

Run headless:
  blender -b --factory-startup --python tools/blender/assemble_master.py -- --project ~/evolution-3d
"""
import json
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import (IN_PLACE_CLIPS, SOCKETS, CharPaths, clear_scene, clip_names, ensure_dir,  # noqa: E402
                     fcurves, log, parse_args, render_preview, tri_count)

HIPS = "mixamorig:Hips"


def extra_args(p):
    p.add_argument("--zero-root", action="store_true",
                   help="hard-zero horizontal hips motion on in-place clips (default only removes net drift)")
    p.add_argument("--hands", action="store_true",
                   help="replace the fused hands with new ones that have separate fingers and finger bones")
    p.add_argument("--keep-materials", action="store_true",
                   help="leave roughness/metallic untouched (default: matte 0.85 / 0.0 for the cel shader)")
    p.add_argument("--keep-layers", action="store_true",
                   help="preserve multiple named meshes instead of joining them (auto-enabled for body_*/wear_*)")


def import_fbx(path):
    before_objs, before_actions = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=path, ignore_leaf_bones=False, use_anim=True)
    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    new_actions = [a for a in bpy.data.actions if a not in before_actions]
    arm = next((o for o in new_objs if o.type == "ARMATURE"), None)
    if arm is None:
        sys.exit(f"[evolution] no armature in {path}")
    action = arm.animation_data.action if arm.animation_data and arm.animation_data.action else None
    if action is None and new_actions:
        action = new_actions[0]
    return arm, new_objs, new_actions, action


def horizontal_hips_axes(arm):
    """Indices of the hips' local location channels that move horizontally in world space."""
    bone = arm.data.bones.get(HIPS)
    if bone is None:
        return []
    basis = arm.matrix_world.to_3x3() @ bone.matrix_local.to_3x3()
    return [i for i in range(3) if abs(basis.col[i].normalized().z) < 0.5]


def remove_root_drift(action, arm, hard_zero):
    axes = horizontal_hips_axes(arm)
    path = f'pose.bones["{HIPS}"].location'
    fixed = []
    for fc in fcurves(action):
        if fc.data_path != path or fc.array_index not in axes or len(fc.keyframe_points) < 2:
            continue
        kps = fc.keyframe_points
        f0, f1 = kps[0].co.x, kps[-1].co.x
        v0, v1 = kps[0].co.y, kps[-1].co.y
        for kp in kps:
            if hard_zero:
                delta = kp.co.y
            else:
                t = (kp.co.x - f0) / (f1 - f0) if f1 != f0 else 0.0
                delta = (v1 - v0) * t  # linear drift; keeps sway and bounce
            kp.co.y -= delta
            kp.handle_left.y -= delta
            kp.handle_right.y -= delta
        fc.update()
        fixed.append(f"{'xyz'[fc.array_index]}:{v1 - v0:+.3f}")
    return fixed


def delete_objects(objs):
    for o in objs:
        data = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if data is not None and data.users == 0:
            if isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)
            elif isinstance(data, bpy.types.Armature):
                bpy.data.armatures.remove(data)


def add_sockets(arm):
    arm.data.pose_position = "REST"
    bpy.context.view_layer.update()
    made = []
    for name, bone_name in SOCKETS.items():
        bone = arm.data.bones.get(bone_name)
        if bone is None:
            log(f"WARNING: bone {bone_name} missing, skipping {name}")
            continue
        empty = bpy.data.objects.new(name, None)
        empty.empty_display_type = "PLAIN_AXES"
        empty.empty_display_size = 0.08
        bpy.context.scene.collection.objects.link(empty)
        empty.parent = arm
        empty.parent_type = "BONE"
        empty.parent_bone = bone_name
        bpy.context.view_layer.update()
        empty.matrix_world = arm.matrix_world @ bone.matrix_local  # sit on the bone head
        made.append(name)
    arm.data.pose_position = "POSE"
    bpy.context.view_layer.update()
    return made


def flatten_materials(mesh_obj):
    for slot in mesh_obj.material_slots:
        mat = slot.material
        if not mat or not mat.node_tree:
            continue
        for node in mat.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED":
                if not node.inputs["Roughness"].is_linked:
                    node.inputs["Roughness"].default_value = 0.85
                if not node.inputs["Metallic"].is_linked:
                    node.inputs["Metallic"].default_value = 0.0


def main():
    args = parse_args(extra_args)
    paths = CharPaths(args)
    mixamo_dir = paths.mixamo_dir
    export_dir = ensure_dir(paths.export_dir)
    out_glb = paths.master_glb
    CLIPS, required = clip_names(args)
    log(f"character '{args.name}': clips {CLIPS}")

    missing = [c for c in ["idle", *required] if not os.path.isfile(os.path.join(mixamo_dir, f"{c}.fbx"))]
    if "idle" in missing:
        sys.exit(f"[evolution] need {mixamo_dir}/idle.fbx (downloaded With Skin)")
    if missing:
        log(f"WARNING: missing clips, continuing without them: {missing}")

    clear_scene()
    bpy.context.scene.render.fps = 30

    # --- master rig from idle
    arm, objs, _, idle_action = import_fbx(os.path.join(mixamo_dir, "idle.fbx"))
    arm.name = f"{args.name.capitalize()}_Armature"
    meshes = [o for o in objs if o.type == "MESH"]
    if not meshes:
        sys.exit("[evolution] idle.fbx has no mesh: download it With Skin")
    layered = args.keep_layers or any(m.name.startswith(("body_", "wear_")) for m in meshes)
    if len(meshes) > 1 and not layered:
        bpy.ops.object.select_all(action="DESELECT")
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.join()
        meshes = [meshes[0]]
    hero = meshes[0]
    if not layered:
        hero.name = hero.data.name = f"{args.name.capitalize()}_Mesh"
    else:
        log(f"preserving {len(meshes)} named layers: {[m.name for m in meshes]}")
    finger_bones = []
    if args.hands:
        from hands import add_hands
        hand_target = next((m for m in meshes if m.name == "body_hands"), hero)
        finger_bones = add_hands(arm, hand_target, log)
    actions = {}
    if idle_action:
        idle_action.name = "idle"
        idle_action.use_fake_user = True
        actions["idle"] = idle_action

    # --- every other clip
    for clip in CLIPS[1:]:
        path = os.path.join(mixamo_dir, f"{clip}.fbx")
        if not os.path.isfile(path):
            continue
        tmp_arm, tmp_objs, tmp_actions, action = import_fbx(path)
        if action is None:
            log(f"WARNING: {clip}.fbx has no animation")
            delete_objects(tmp_objs)
            continue
        action.name = clip
        action.use_fake_user = True
        if clip in IN_PLACE_CLIPS:
            fixed = remove_root_drift(action, tmp_arm, args.zero_root)
            log(f"{clip}: hips horizontal drift removed {fixed or '(none found)'}")
        for extra in tmp_actions:
            if extra is not action and extra.users == 0:
                bpy.data.actions.remove(extra)
        actions[clip] = action
        delete_objects(tmp_objs)

    # The clips were recorded on the old hand, which had one stub bone where the index finger now
    # is. Its (motionless) track would pin the new finger straight, so every finger track goes:
    # the game poses the fingers.
    if finger_bones:
        from bpy_extras import anim_utils
        dropped = 0
        for action in actions.values():
            for slot in action.slots:
                bag = anim_utils.action_get_channelbag_for_slot(action, slot)
                for fc in [fc for fc in (bag.fcurves if bag else []) if any(f'"{name}"' in fc.data_path for name in finger_bones)]:
                    bag.fcurves.remove(fc)
                    dropped += 1
        log(f"hands: dropped {dropped} finger curves from the clips")

    # --- one NLA track per clip
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = None
    for track in list(ad.nla_tracks):
        ad.nla_tracks.remove(track)
    for name in CLIPS:
        action = actions.get(name)
        if not action:
            continue
        track = ad.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, int(action.frame_range[0]), action)
        if strip.action_slot is None and action.slots:
            strip.action_slot = action.slots[0]
    bpy.data.orphans_purge(do_recursive=True)

    sockets = add_sockets(arm)
    if not args.keep_materials:
        for m in meshes:
            flatten_materials(m)
    bpy.ops.file.pack_all()

    # --- export
    bpy.ops.object.select_all(action="DESELECT")
    for o in [arm, *meshes, *[bpy.data.objects[s] for s in sockets]]:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=out_glb, export_format="GLB", use_selection=True,
        export_yup=True, export_apply=False,
        export_animations=True, export_animation_mode="NLA_TRACKS",
        export_anim_single_armature=True,
    )

    # --- verification table
    fps = bpy.context.scene.render.fps
    report = {
        "file": out_glb,
        "tris": sum(tri_count(m) for m in meshes),
        "meshes": [m.name for m in meshes],
        "bones": len(arm.data.bones),
        "sockets": sockets,
        "clips": [],
    }
    for name in CLIPS:
        a = actions.get(name)
        if a:
            s, e = a.frame_range
            report["clips"].append({"name": name, "frames": [int(s), int(e)],
                                    "seconds": round((e - s) / fps, 3)})
    log("VERIFY " + json.dumps(report, indent=2))
    with open(paths.report_json, "w") as f:
        json.dump(report, f, indent=2)

    if args.preview:
        prev_dir = ensure_dir(paths.preview_dir)
        ad.use_nla = False
        for name, at in [("idle", 0.0), ("run", 0.5), ("walk", 0.5), ("attack1", 0.5), ("attack", 0.5)]:
            a = actions.get(name)
            if not a:
                continue
            ad.action = a
            if ad.action_slot is None and a.slots:
                ad.action_slot = a.slots[0]
            s, e = a.frame_range
            render_preview(os.path.join(prev_dir, f"{name}.png"), hero, frame=int(s + (e - s) * at))
        ad.action = None
        ad.use_nla = True

    log("CHECKPOINT 2 DONE.")


if __name__ == "__main__":
    main()
