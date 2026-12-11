"""Build a 2D cut-out (paper-doll) hero from sliced part PNGs and export hero_master.glb.

Same contract as the Mixamo route (tools/blender/assemble_master.py): bones named mixamorig:*,
the same socket empties and the same 10 clip names, so the game side doesn't care which route made it.

  blender -b --factory-startup --python-exit-code 1 --python tools/blender/cutout/build_cutout_rig.py -- --preview

Each part is a flat textured quad in the XZ plane (facing -Y), rigidly parented to one bone.
Layers are separated by a few millimetres along Y; materials export as unlit + alpha MASK.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
sys.path.insert(0, HERE)
from _common import SOCKETS, clear_scene, ensure_dir, log, parse_args  # noqa: E402
import clips as clip_lib  # noqa: E402

LAYER_GAP = 0.004  # metres between draw layers
FPS = 30


def extra_args(p):
    p.add_argument("--layout", default=os.path.join(HERE, "hero_front.json"))
    p.add_argument("--out", default=None, help="default <project>/export/hero_master.glb")


# ---------------------------------------------------------------- layout

def solve_layout(cfg):
    """Doll-space offset of every part (pixels, x right, z up) from the attach chain."""
    parts = cfg["parts"]
    offs = {}

    def place(name):
        if name in offs:
            return offs[name]
        p = parts[name]
        at = p.get("attach")
        if not at:
            offs[name] = Vector((0.0, 0.0))
        else:
            parent_off = place(at["to"])
            px, py = parts[at["to"]]["points"][at["at"]]
            sx, sy = p["points"][at["self"]]
            target = parent_off + Vector((px, -py))
            offs[name] = target - Vector((sx, -sy))
        return offs[name]

    for n in parts:
        place(n)
    return offs


def doll_point(cfg, offs, ref):
    part, point = ref.split(".")
    up = point.endswith("+up")
    point = point.replace("+up", "")
    x, y = cfg["parts"][part]["points"][point]
    v = offs[part] + Vector((x, -y))
    return v + Vector((0, 120)) if up else v


# ---------------------------------------------------------------- textures

def load_part_image(path, keep=None, clip=None, name=None):
    src = bpy.data.images.load(path, check_existing=False)
    w, h = src.size
    px = np.array(src.pixels[:], dtype=np.float32).reshape(h, w, 4)
    mask = np.ones((h, w), dtype=bool)
    rows = np.arange(h)[:, None]  # Blender rows go bottom-up; rects are top-down
    cols = np.arange(w)[None, :]
    top = h - 1 - rows
    if keep:
        x0, y0, x1, y1 = keep
        mask &= (cols >= x0) & (cols < x1) & (top >= y0) & (top < y1)
    if clip:
        x0, y0, x1, y1 = clip
        mask &= ~((cols >= x0) & (cols < x1) & (top >= y0) & (top < y1))
    if keep or clip:
        px[..., 3] *= mask
        img = bpy.data.images.new(name or src.name, w, h, alpha=True)
        img.pixels[:] = px.ravel()
        img.pack()
        bpy.data.images.remove(src)
    else:
        img = src
        img.pack()
    img.alpha_mode = "STRAIGHT"
    return img


def cutout_material(name, img):
    """Unlit + alpha clip in the shape the glTF exporter recognises (KHR_materials_unlit, MASK)."""
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Linear"
    cut = nt.nodes.new("ShaderNodeMath")
    cut.operation = "GREATER_THAN"
    cut.inputs[1].default_value = 0.5
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(tex.outputs["Alpha"], cut.inputs[0])
    nt.links.new(cut.outputs[0], mix.inputs[0])
    nt.links.new(transp.outputs[0], mix.inputs[1])
    nt.links.new(tex.outputs["Color"], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    mat.surface_render_method = "DITHERED"
    return mat


# ---------------------------------------------------------------- animation keys

class Keys:
    """Collects 2D keys (rotation in the picture plane, location in world metres) for one clip."""

    def __init__(self):
        self.rots, self.locs = {}, {}

    def rot(self, bone, frame, deg):
        self.rots.setdefault(bone, {})[frame] = deg

    def loc(self, bone, frame, x, z):
        self.locs.setdefault(bone, {})[frame] = (x, z)


def bake_clip(arm, name, fn):
    k = Keys()
    length = fn(k)
    start, end = 1, length + 1
    ad = arm.animation_data or arm.animation_data_create()
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    ad.action = action

    axis_world = Vector((0, -1, 0))  # towards the viewer: positive angle = counter-clockwise on screen
    for pb in arm.pose.bones:
        rest = pb.bone.matrix_local.to_3x3()
        inv = rest.inverted()
        axis = (inv @ axis_world).normalized()
        pb.rotation_mode = "QUATERNION"

        rot_keys = k.rots.get(pb.name) or {0: 0.0, length: 0.0}
        prev = None
        for f in sorted(rot_keys):
            q = Quaternion(axis, math.radians(rot_keys[f]))
            if prev is not None and prev.dot(q) < 0:
                q.negate()  # keep sign continuity so long spins don't flip
            prev = q
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=start + f)

        loc_keys = k.locs.get(pb.name) or {0: (0.0, 0.0), length: (0.0, 0.0)}
        for f in sorted(loc_keys):
            x, z = loc_keys[f]
            pb.location = inv @ Vector((x, 0, z))
            pb.keyframe_insert("location", frame=start + f)

        pb.scale = (1, 1, 1)
        pb.keyframe_insert("scale", frame=start)

    action.frame_range = (start, end)
    action.use_frame_range = True
    action.use_cyclic = name in clip_lib.LOOPING
    ad.action = None
    return action


# ---------------------------------------------------------------- build

def build(cfg, project):
    parts_dir = os.path.join(project, cfg["parts_dir"])
    offs = solve_layout(cfg)

    # bounds in doll pixels -> metres
    xs, zs = [], []
    sizes = {}
    for name, p in cfg["parts"].items():
        img_path = os.path.join(parts_dir, p["img"] + ".png")
        if p["img"] not in sizes:
            im = bpy.data.images.load(img_path, check_existing=True)
            sizes[p["img"]] = tuple(im.size)
        w, h = sizes[p["img"]]
        o = offs[name]
        xs += [o.x, o.x + w]
        zs += [o.y - h, o.y]
    for im in list(bpy.data.images):
        bpy.data.images.remove(im)
    top, bottom = max(zs), min(zs)
    scale = cfg["height_m"] / (top - bottom)
    cx = doll_point(cfg, offs, "hips.waist").x

    def to_world(v2, layer=0):
        return Vector(((v2.x - cx) * scale, -layer * LAYER_GAP, (v2.y - bottom) * scale))

    # armature
    arm_data = bpy.data.armatures.new("Hero_Armature")
    arm = bpy.data.objects.new("Hero_Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for bname, b in cfg["bones"].items():
        eb = arm_data.edit_bones.new(bname)
        if b["head"] == "ground":
            eb.head = Vector((0, 0, 0))
        else:
            eb.head = to_world(doll_point(cfg, offs, b["head"]))
        eb.tail = to_world(doll_point(cfg, offs, b["tail"]))
        eb.head.y = eb.tail.y = 0.0
        eb.roll = 0.0
    for bname, b in cfg["bones"].items():
        if b["parent"]:
            arm_data.edit_bones[bname].parent = arm_data.edit_bones[b["parent"]]
    bpy.ops.object.mode_set(mode="OBJECT")
    arm.show_in_front = True

    # one quad per part, parented to its bone
    arm_data.pose_position = "REST"
    bpy.context.view_layer.update()
    for name, p in sorted(cfg["parts"].items(), key=lambda kv: kv[1]["z"]):
        path = os.path.join(parts_dir, p["img"] + ".png")
        img = load_part_image(path, p.get("keep"), p.get("clip"), name=f"tex_{name}")
        w, h = img.size
        o = offs[name]
        corners = [Vector((o.x, o.y - h)), Vector((o.x + w, o.y - h)), Vector((o.x + w, o.y)), Vector((o.x, o.y))]
        verts = [to_world(c, p["z"]) for c in corners]
        mesh = bpy.data.meshes.new(f"part_{name}")
        mesh.from_pydata(verts, [], [(0, 1, 2, 3)])
        uv = mesh.uv_layers.new(name="UVMap")
        for li, (u, v) in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
            uv.data[li].uv = (u, v)
        mesh.materials.append(cutout_material(f"mat_{name}", img))
        ob = bpy.data.objects.new(f"part_{name}", mesh)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent = arm
        ob.parent_type = "BONE"
        ob.parent_bone = p["bone"]
        bpy.context.view_layer.update()
        ob.matrix_world = Matrix.Identity(4)

    # sockets on the same bones as the Mixamo route
    for sname, bone_name in SOCKETS.items():
        bone = arm_data.bones[bone_name]
        e = bpy.data.objects.new(sname, None)
        e.empty_display_type = "PLAIN_AXES"
        e.empty_display_size = 0.08
        bpy.context.scene.collection.objects.link(e)
        e.parent = arm
        e.parent_type = "BONE"
        e.parent_bone = bone_name
        bpy.context.view_layer.update()
        e.matrix_world = Matrix.Translation(bone.tail_local if sname == "socket_right_hand" else bone.head_local)
    arm_data.pose_position = "POSE"
    bpy.context.view_layer.update()
    log(f"doll: {len(cfg['parts'])} parts, {len(arm_data.bones)} bones, scale {scale * 1000:.3f} mm/px")
    return arm


def add_clips(arm):
    ad = arm.animation_data_create()
    report = []
    for name, fn in clip_lib.CLIPS.items():
        action = bake_clip(arm, name, fn)
        track = ad.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, int(action.frame_range[0]), action)
        if strip.action_slot is None and action.slots:
            strip.action_slot = action.slots[0]
        s, e = action.frame_range
        report.append({"name": name, "frames": [int(s), int(e)], "seconds": round((e - s) / FPS, 3),
                       "loop": name in clip_lib.LOOPING})
    return report


# ---------------------------------------------------------------- preview sheet

def preview_sheet(arm, path, per_clip=6, cell=200):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = scene.render.resolution_y = cell
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.4
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (0, -10, 1.0)
    cam.rotation_euler = (math.radians(90), 0, 0)
    scene.camera = cam

    ad = arm.animation_data
    ad.use_nla = False
    names = list(clip_lib.CLIPS)
    sheet = np.ones((len(names) * cell, per_clip * cell, 4), dtype=np.float32)
    sheet[..., :3] = 0.93
    tmp = os.path.join(os.path.dirname(path), "_frame.png")
    for row, name in enumerate(names):
        action = bpy.data.actions[name]
        ad.action = action
        if ad.action_slot is None and action.slots:
            ad.action_slot = action.slots[0]
        s, e = action.frame_range
        for col in range(per_clip):
            f = s + (e - s) * col / per_clip
            scene.frame_set(int(f), subframe=f - int(f))
            scene.render.filepath = tmp
            bpy.ops.render.render(write_still=True)
            im = bpy.data.images.load(tmp, check_existing=False)
            px = np.array(im.pixels[:], dtype=np.float32).reshape(cell, cell, 4)
            bpy.data.images.remove(im)
            a = px[..., 3:4]
            y0 = (len(names) - 1 - row) * cell
            region = sheet[y0:y0 + cell, col * cell:(col + 1) * cell]
            region[..., :3] = px[..., :3] * a + region[..., :3] * (1 - a)
    os.remove(tmp)
    ad.action = None
    ad.use_nla = True
    out = bpy.data.images.new("sheet", sheet.shape[1], sheet.shape[0], alpha=True)
    out.pixels[:] = sheet.ravel()
    out.filepath_raw = path
    out.file_format = "PNG"
    out.save()
    bpy.data.objects.remove(cam)
    log(f"preview sheet -> {path} (rows: {', '.join(names)})")


def main():
    args = parse_args(extra_args)
    with open(args.layout) as f:
        cfg = json.load(f)
    export_dir = ensure_dir(os.path.join(args.project, "export"))
    out = args.out or os.path.join(export_dir, "hero_master.glb")

    clear_scene()
    bpy.context.scene.render.fps = FPS
    arm = build(cfg, args.project)
    clips = add_clips(arm)

    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=out, export_format="GLB", use_selection=True,
        export_yup=True, export_apply=False,
        export_animations=True, export_animation_mode="NLA_TRACKS",
        export_anim_single_armature=True, export_image_format="AUTO",
    )
    report = {"file": out, "route": "cutout", "parts": len(cfg["parts"]),
              "bones": len(arm.data.bones), "sockets": list(SOCKETS), "clips": clips}
    with open(os.path.join(export_dir, "hero_master.report.json"), "w") as f:
        json.dump(report, f, indent=2)
    log(f"exported {out} ({os.path.getsize(out) / 1e6:.1f} MB), clips: {[c['name'] for c in clips]}")

    blend = os.path.join(export_dir, "hero_cutout.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)
    log(f"saved {blend}")

    if args.preview:
        preview_sheet(arm, os.path.join(ensure_dir(os.path.join(export_dir, "previews")), "cutout_clips.png"))


if __name__ == "__main__":
    main()
