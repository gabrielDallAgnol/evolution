"""Re-imports export/<name>_master.glb (default hero) in a clean scene and checks clips, sockets and root drift.

Exits non-zero if anything is off, so it can gate a commit or CI step.
  blender -b --factory-startup --python tools/blender/check_glb.py -- --project ~/evolution-3d [--name husk]
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import (CLIPS, IN_PLACE_CLIPS, SOCKETS, CharPaths, clear_scene, clip_names, log,  # noqa: E402
                     parse_args)


def main():
    args = parse_args()
    paths = CharPaths(args)
    path = paths.master_glb
    if not os.path.isfile(path):
        sys.exit(f"[evolution] missing: {path}")
    clear_scene()
    bpy.context.scene.render.fps = 30  # match the export so clip frames land on integers
    bpy.ops.import_scene.gltf(filepath=path)

    problems = []
    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    mesh = next((o for o in bpy.data.objects if o.type == "MESH"), None)
    if not arm or not mesh:
        problems.append("armature or mesh missing")

    # Mixamo route: expect the clips that were downloaded. Cut-out route (no mixamo/): expect all of them.
    names, _ = clip_names(args)
    expected = [c for c in names if os.path.isfile(os.path.join(paths.mixamo_dir, f"{c}.fbx"))] or CLIPS
    for c in expected:
        if not any(a.name == c or a.name.startswith(c + "_") for a in bpy.data.actions):
            problems.append(f"clip missing: {c}")
    for s in SOCKETS:
        o = bpy.data.objects.get(s)
        if not o:
            problems.append(f"socket missing: {s}")
        elif o.parent is None:
            problems.append(f"socket not parented: {s}")

    # in-place clips must end where they start (horizontally)
    if arm:
        hips = next((b for b in arm.pose.bones if b.name.endswith("Hips")), None)
        ad = arm.animation_data or arm.animation_data_create()
        for a in bpy.data.actions:
            clip = a.name.split("_")[0]
            if clip not in IN_PLACE_CLIPS or not hips:
                continue
            ad.action = a
            if ad.action_slot is None and a.slots:
                ad.action_slot = a.slots[0]
            s, e = a.frame_range
            bpy.context.scene.frame_set(int(s), subframe=s - int(s))
            p0 = (arm.matrix_world @ hips.head).copy()
            bpy.context.scene.frame_set(int(e), subframe=e - int(e))
            p1 = arm.matrix_world @ hips.head
            drift = ((p1.x - p0.x) ** 2 + (p1.y - p0.y) ** 2) ** 0.5
            log(f"{a.name}: horizontal drift {drift:.4f} m")
            if drift > 0.02:
                problems.append(f"{a.name} drifts {drift:.3f} m")
        ad.action = None

    log(f"actions in GLB: {sorted(a.name for a in bpy.data.actions)}")
    if problems:
        log("CHECK FAILED: " + "; ".join(problems))
        sys.exit(1)
    log(f"CHECK OK: {len(expected)} clips, {len(SOCKETS)} sockets")


if __name__ == "__main__":
    main()
