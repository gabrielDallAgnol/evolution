"""Transfer Mixamo skin weights from the hero onto a soft wearable (tunic, trousers, boots, gloves, cloak).

Model the wearable in place on the hero's T-pose (1.65 m tall, feet at Z=0, facing -Y) and run:

    blender -b --factory-startup --python-exit-code 1 \\
      --python tools/blender/transfer_weights.py -- \\
      --piece evolution-3d/raw/cloak.glb \\
      --out public/assets/armour/cloak.glb

By default it reads the reference rigged hero from `public/assets/hero/hero_master.glb`
(override with `--hero <path>`). It copies vertex groups via Blender's Data Transfer modifier
(`POLYINTERP_NEAREST`), limits to 4 bone influences per vertex for glTF/Three.js, parents the
piece to the hero's armature in rest pose, and exports a clean `.glb` ready for
`Equipment.wearSoft()`.
"""
import argparse
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import clear_scene, ensure_dir, log  # noqa: E402


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser(description="Skin a soft wearable onto the hero's Mixamo skeleton")
    p.add_argument("--hero", default="public/assets/hero/hero_master.glb",
                   help="Rigged hero GLB/FBX in T-pose (default: public/assets/hero/hero_master.glb)")
    p.add_argument("--piece", required=True, help="Unskinned wearable GLB/FBX authored in hero T-pose space")
    p.add_argument("--out", required=True, help="Output skinned wearable .glb path")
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
    else:
        sys.exit(f"[evolution] unsupported file format: {path}")
    return [o for o in bpy.data.objects if o not in before]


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

    # Join hero meshes temporarily as a single transfer source if the hero is layered.
    if len(hero_meshes) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for m in hero_meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = hero_meshes[0]
        bpy.ops.object.join()
    source_mesh = hero_meshes[0]

    log(f"loading wearable piece: {args.piece}")
    piece_objs = import_any(args.piece)
    piece_meshes = [o for o in piece_objs if o.type == "MESH"]
    if not piece_meshes:
        sys.exit(f"[evolution] no mesh found in {args.piece}")

    for piece in piece_meshes:
        bpy.ops.object.select_all(action="DESELECT")
        piece.select_set(True)
        bpy.context.view_layer.objects.active = piece
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

        # Transfer vertex weights from nearest surface point on the hero body.
        piece.vertex_groups.clear()
        dt = piece.modifiers.new(name="TransferWeights", type="DATA_TRANSFER")
        dt.object = source_mesh
        dt.use_vert_data = True
        dt.data_types_verts = {"VGROUP_WEIGHTS"}
        dt.vert_mapping = "POLYINTERP_NEAREST"
        bpy.ops.object.datalayout_transfer(modifier=dt.name)
        bpy.ops.object.modifier_apply(modifier=dt.name)

        # Clean & clamp to 4 bone influences per vertex (glTF 2.0 requirement).
        bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
        bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
        bpy.ops.object.mode_set(mode="OBJECT")

        # Bind to the hero armature.
        piece.parent = arm
        mod = piece.modifiers.new(name="Armature", type="ARMATURE")
        mod.object = arm
        if not args.keep_materials:
            flatten_materials(piece)
        log(f"skinned '{piece.name}' ({len(piece.data.vertices)} verts, {len(piece.vertex_groups)} groups)")

    ensure_dir(os.path.dirname(os.path.abspath(args.out)))
    bpy.ops.file.pack_all()
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    for piece in piece_meshes:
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
    log(f"exported skinned wearable -> {args.out}")


if __name__ == "__main__":
    main()
