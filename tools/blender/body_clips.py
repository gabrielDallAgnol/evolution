"""Clips made in Mixamo on a body of other proportions, as a file the game loads with that body.

A body built with `build_tier.py --fit-skeleton` writes raw/<name>_rigged_for_mixamo.fbx. Uploaded to Mixamo, its
clips come back on that body's own skeleton (the hero's bones, moved to its joints). This puts them, skeleton and
actions only, into public/assets/hero/clips/<name>.glb, each action named for the game's clip (walk, run, ...).
With `?body=<name>` the game loads them in place of the hero's own (src/game/hero/gaitClips.ts), cuts one stride, takes
the travel out and measures the speed at which the planted foot stands still.

  Blender -b --factory-startup --python-exit-code 1 --python tools/blender/body_clips.py -- \
      --name hero_base walk=~/Downloads/Walking.fbx run=~/Downloads/Running.fbx

Download from Mixamo as FBX Binary, 30 fps, Without Skin or With Skin (the mesh is dropped), In Place or not
(the game takes the travel out). Finger curves are dropped: the game poses the fingers (`--fingers` keeps them).
`--out <file.glb>` writes elsewhere: a recording to be judged and baked as a move (scripts/runs/bake-mixamo.js) goes
to evolution-3d/mixamo/<body>/<name>.glb.
"""
import os
import sys

import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    name = argv[argv.index("--name") + 1] if "--name" in argv else "hero_base"
    clips = dict(a.split("=", 1) for a in argv if "=" in a and not a.startswith("--"))
    out = os.path.expanduser(argv[argv.index("--out") + 1]) if "--out" in argv else None
    keep_fingers = "--fingers" in argv
    if not clips:
        sys.exit("[body_clips] give clips as walk=<file.fbx> run=<file.fbx>")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    keep = None
    for clip, path in clips.items():
        path = os.path.expanduser(path)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath=path, ignore_leaf_bones=False, use_anim=True)
        new = [o for o in bpy.data.objects if o not in before]
        arm = next(o for o in new if o.type == "ARMATURE")
        action = arm.animation_data.action
        action.name = clip
        action.use_fake_user = True
        dropped = 0
        for fc in (list(action.fcurves) if hasattr(action, "fcurves") and not keep_fingers else []):
            if any(f in fc.data_path for f in ("Thumb", "Index", "Middle", "Ring", "Pinky")):
                action.fcurves.remove(fc)
                dropped += 1
        if not hasattr(action, "fcurves") and not keep_fingers:
            from bpy_extras import anim_utils
            for slot in action.slots:
                bag = anim_utils.action_get_channelbag_for_slot(action, slot)
                for fc in [fc for fc in (bag.fcurves if bag else []) if any(f in fc.data_path for f in ("Thumb", "Index", "Middle", "Ring", "Pinky"))]:
                    bag.fcurves.remove(fc)
                    dropped += 1
        s, e = action.frame_range
        print(f"[body_clips] {clip}: {os.path.basename(path)}, frames {int(s)}-{int(e)} ({(e - s) / 30:.2f} s), {dropped} finger curves dropped")
        for o in new:
            if o is arm and keep is None:
                keep = arm
                continue
            bpy.data.objects.remove(o, do_unlink=True)

    keep.name = f"{name}_clips"
    ad = keep.animation_data
    ad.action = None
    for clip in clips:
        action = bpy.data.actions[clip]
        track = ad.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, int(action.frame_range[0]), action)
        if getattr(strip, "action_slot", None) is None and getattr(action, "slots", None):
            strip.action_slot = action.slots[0]

    out = out or os.path.join(ROOT, "public", "assets", "hero", "clips", f"{name}.glb")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    keep.select_set(True)
    bpy.context.view_layer.objects.active = keep
    bpy.ops.export_scene.gltf(
        filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
        export_animations=True, export_animation_mode="NLA_TRACKS", export_anim_single_armature=True,
    )
    print(f"[body_clips] wrote {out} ({os.path.getsize(out) // 1024} KB): {', '.join(clips)}")


main()
