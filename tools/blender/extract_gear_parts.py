"""Extract modular gear parts (head, chest, shoulders, forearms, legs, shins, or full)
from a 2D-to-3D generated armored character and skin them onto hero_master.glb's exact Mixamo joints.

Examples:
    # Export a whole armored 2D-to-3D character sharing hero_master.glb's skeleton:
    blender -b --factory-startup --python-exit-code 1 \\
      --python tools/blender/extract_gear_parts.py -- \\
      --source evolution-3d/raw/t3_spire_iron.glb \\
      --region full \\
      --out public/assets/armour/set_spire_iron.glb

    # Extract JUST the chest/torso armour region (bound to the hero's exact spine/hip joints):
    blender -b --factory-startup --python-exit-code 1 \\
      --python tools/blender/extract_gear_parts.py -- \\
      --source evolution-3d/raw/t3_spire_iron.glb \\
      --region chest \\
      --out public/assets/armour/t3_steel_breastplate.glb

    # Extract JUST the helmet / head gear (rigid or skinned):
    blender -b --factory-startup --python-exit-code 1 \\
      --python tools/blender/extract_gear_parts.py -- \\
      --source evolution-3d/raw/t4_relic_warden.glb \\
      --region head \\
      --out public/assets/armour/t4_warden_helm.glb

How it works:
  1. Loads `public/assets/hero/hero_master.glb` in its T-pose rest pose (1.65 m tall).
  2. Imports the 2D-to-3D armored mesh (`--source`), normalises its height to 1.65 m grounded at Z=0
     (disable with `--no-normalize` if already aligned in hero T-pose space).
  3. Transfers vertex weights from `hero_master.glb` via Blender's Data Transfer (`POLYINTERP_NEAREST`),
     clamps to 4 bone influences per vertex, and binds the mesh to `hero_master.glb`'s armature.
  4. If `--region` is not `full`, isolates only faces whose dominant transferred bone weight belongs
     to that region (e.g. `head`, `chest`, `shoulders`, `forearms`, `legs`, `shins`).
  5. Exports a clean `.glb` ready for `Equipment.wearSoft()` / automatic gear-set overrides.
"""
import argparse
import os
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import clear_scene, ensure_dir, log  # noqa: E402

TARGET_HEIGHT = 1.65

REGION_BONES = {
    "head": {"Head", "HeadTop_End", "Neck"},
    "chest": {"Spine", "Spine1", "Spine2", "Hips", "LeftShoulder", "RightShoulder"},
    "shoulders": {"LeftShoulder", "RightShoulder", "LeftArm", "RightArm"},
    "forearms": {"LeftForeArm", "RightForeArm"},
    "hands": {"LeftHand", "RightHand"},
    "legs": {"Hips", "LeftUpLeg", "RightUpLeg"},
    "shins": {"LeftLeg", "RightLeg", "LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase"},
}


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser(description="Extract and skin modular gear regions onto hero_master.glb's skeleton")
    p.add_argument("--hero", default="public/assets/hero/hero_master.glb",
                   help="Reference rigged hero GLB/FBX in T-pose")
    p.add_argument("--source", required=True, help="2D-to-3D generated armored character or piece (.glb/.fbx/.obj)")
    p.add_argument("--region", default="full", choices=["full", *REGION_BONES.keys()],
                   help="Anatomical region to extract by transferred Mixamo bone ownership")
    p.add_argument("--out", required=True, help="Output skinned .glb path")
    p.add_argument("--no-normalize", action="store_true",
                   help="Skip auto-scaling/grounding (use when --source is already placed in 1.65 m hero T-pose)")
    p.add_argument("--keep-materials", action="store_true",
                   help="Keep roughness/metallic untouched (default: matte 0.85/0.0 for toon shader)")
    return p.parse_args(argv)


def import_any(path):
    before = set(bpy.data.objects)
    ext = os.path.splitext(path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path, ignore_leaf_bones=False, use_anim=False)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    else:
        sys.exit(f"[evolution] unsupported file format: {path}")
    return [o for o in bpy.data.objects if o not in before]


def world_bounds(mesh_obj):
    pts = [mesh_obj.matrix_world @ Vector(c) for c in mesh_obj.bound_box]
    xs, ys, zs = [p.x for p in pts], [p.y for p in pts], [p.z for p in pts]
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def normalize_to_hero(mesh_obj):
    bpy.context.view_layer.update()
    lo, hi = world_bounds(mesh_obj)
    height = max(hi.z - lo.z, 1e-4)
    scale = TARGET_HEIGHT / height
    mesh_obj.scale *= scale
    bpy.context.view_layer.update()
    lo, hi = world_bounds(mesh_obj)
    cx = (lo.x + hi.x) * 0.5
    cy = (lo.y + hi.y) * 0.5
    mesh_obj.location -= Vector((cx, cy, lo.z))
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    log(f"normalized source mesh to {TARGET_HEIGHT:.2f} m grounded at Z=0")


def strip_bone_prefix(name):
    return name.replace("mixamorig:", "").replace("mixamorig", "")


def isolate_region_faces(mesh_obj, allowed_bones):
    """Keep only polygons whose dominant vertex bone weight belongs to `allowed_bones`."""
    idx_to_bone = {vg.index: strip_bone_prefix(vg.name) for vg in mesh_obj.vertex_groups}
    keep_vert = set()
    for v in mesh_obj.data.vertices:
        best_g = None
        best_w = -1.0
        for g in v.groups:
            if g.weight > best_w:
                best_w = g.weight
                best_g = g.group
        if best_g is not None:
            bname = idx_to_bone.get(best_g, "")
            # Also match finger bones when `hands` region is requested.
            if bname in allowed_bones or ("LeftHand" in allowed_bones and bname.startswith(("LeftHand", "RightHand"))):
                keep_vert.add(v.index)

    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    del_faces = [f for f in bm.faces if not any(v.index in keep_vert for v in f.verts)]
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context="FACES")
    loose_verts = [v for v in bm.verts if not v.link_faces]
    if loose_verts:
        bmesh.ops.delete(bm, geom=loose_verts, context="VERTS")
    bm.to_mesh(mesh_obj.data)
    bm.free()
    mesh_obj.data.update()
    log(f"isolated region faces: {len(mesh_obj.data.polygons)} tris/polys, {len(mesh_obj.data.vertices)} verts")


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
    args = parse_args()
    clear_scene()

    log(f"loading hero rig: {args.hero}")
    hero_objs = import_any(args.hero)
    arm = next((o for o in hero_objs if o.type == "ARMATURE"), None)
    hero_meshes = [o for o in hero_objs if o.type == "MESH"]
    if arm is None or not hero_meshes:
        sys.exit("[evolution] hero file must contain an armature and at least one skinned mesh")
    arm.data.pose_position = "REST"
    bpy.context.view_layer.update()

    if len(hero_meshes) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for m in hero_meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = hero_meshes[0]
        bpy.ops.object.join()
    hero_mesh = hero_meshes[0]

    log(f"loading source asset: {args.source}")
    src_objs = import_any(args.source)
    src_meshes = [o for o in src_objs if o.type == "MESH"]
    if not src_meshes:
        sys.exit(f"[evolution] no mesh found in {args.source}")
    if len(src_meshes) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for m in src_meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = src_meshes[0]
        bpy.ops.object.join()
    piece = src_meshes[0]
    piece.name = f"gear_{args.region}"

    if not args.no_normalize:
        normalize_to_hero(piece)
    else:
        bpy.ops.object.select_all(action="DESELECT")
        piece.select_set(True)
        bpy.context.view_layer.objects.active = piece
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Transfer skin weights from hero_master.glb's exact Mixamo skeleton.
    piece.vertex_groups.clear()
    dt = piece.modifiers.new(name="TransferWeights", type="DATA_TRANSFER")
    dt.object = hero_mesh
    dt.use_vert_data = True
    dt.data_types_verts = {"VGROUP_WEIGHTS"}
    dt.vert_mapping = "POLYINTERP_NEAREST"
    bpy.ops.object.datalayout_transfer(modifier=dt.name)
    bpy.ops.object.modifier_apply(modifier=dt.name)

    if args.region != "full":
        isolate_region_faces(piece, REGION_BONES[args.region])
        if len(piece.data.vertices) == 0:
            sys.exit(f"[evolution] region '{args.region}' produced 0 vertices — check alignment against hero T-pose")

    bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    piece.parent = arm
    mod = piece.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm
    if not args.keep_materials:
        flatten_materials(piece)

    ensure_dir(os.path.dirname(os.path.abspath(args.out)))
    bpy.ops.file.pack_all()
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    piece.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=args.out,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_animations=False,
    )
    log(f"exported skinned gear piece ({args.region}) -> {args.out}")


if __name__ == "__main__":
    main()
