"""Shared helpers for the Evolution Blender pipeline (Blender 5.x).

Scripts in this folder run two ways:
  1. Headless:   blender -b --factory-startup --python tools/blender/<script>.py -- --project /path/to/evolution-3d
  2. Blender MCP: import runpy, sys; sys.argv = ["x", "--", "--project", "/path"]; runpy.run_path("<script>.py", run_name="__main__")
"""
import argparse
import os
import sys

import bpy
from bpy_extras import anim_utils

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_PROJECT = os.path.join(REPO_ROOT, "evolution-3d")

CLIPS = ["idle", "walk", "run", "attack1", "attack2", "attack3", "block", "roll", "jump", "hit"]
IN_PLACE_CLIPS = {"walk", "run", "roll", "jump"}

SOCKETS = {
    "socket_right_hand": "mixamorig:RightHand",
    "socket_left_forearm": "mixamorig:LeftForeArm",
    "socket_back_cape": "mixamorig:Spine2",
    "socket_head": "mixamorig:Head",
}


def parse_args(extra=None):
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--project", default=os.environ.get("EVOLUTION_3D_DIR", DEFAULT_PROJECT),
                   help="evolution-3d working folder (raw/, mixamo/, export/)")
    p.add_argument("--preview", action="store_true", help="render preview PNGs (needs a GPU session)")
    if extra:
        extra(p)
    args = p.parse_args(argv)
    args.project = os.path.abspath(os.path.expanduser(args.project))
    return args


def log(msg):
    print(f"[evolution] {msg}", flush=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def tri_count(obj):
    mesh = obj.data
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def fcurves(action, slot=None):
    """F-curves of an action in Blender 5.x (layered actions; action.fcurves is gone)."""
    slots = [slot] if slot else list(action.slots)
    out = []
    for s in slots:
        bag = anim_utils.action_get_channelbag_for_slot(action, s)
        if bag:
            out.extend(bag.fcurves)
    return out


def ensure_dir(path):
    os.makedirs(path, exist_ok=True)
    return path


def render_preview(path, target, frame=None, yaw_deg=35.0):
    """Quick Eevee still of `target` from a front-right 3/4 angle."""
    import math
    from mathutils import Vector

    scene = bpy.context.scene
    if frame is not None:
        scene.frame_set(frame)
    bpy.context.view_layer.update()

    corners = [target.matrix_world @ Vector(c) for c in target.evaluated_get(bpy.context.evaluated_depsgraph_get()).bound_box]
    lo = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
    hi = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
    height = max(hi.z - lo.z, hi.x - lo.x, 0.5)
    center = (lo + hi) / 2

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = height * 1.25
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam)
    yaw = math.radians(yaw_deg)
    cam.location = center + Vector((math.sin(yaw) * 6, -math.cos(yaw) * 6, 1.5))
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    sun_data = bpy.data.lights.new("PreviewSun", "SUN")
    sun_data.energy = 3.0
    sun = bpy.data.objects.new("PreviewSun", sun_data)
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    scene.collection.objects.link(sun)

    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.film_transparent = True
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam)
    bpy.data.objects.remove(sun)
    bpy.data.cameras.remove(cam_data)
    bpy.data.lights.remove(sun_data)
    log(f"preview -> {path}")
