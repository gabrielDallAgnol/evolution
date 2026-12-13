"""Build a gear tier as a whole character on the hero's own skeleton.

A tier is not armour put on the hero piece by piece: it is another body, drawn whole, that takes
the hero's place. It shares the hero's skeleton bone for bone, so every clip and everything the
game does to the bones works on it unchanged.

    blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_tier.py -- --name scavenger --preview

Inputs (see docs/gear-tiers.md):
  <project>/raw/<name>_shape_white.glb          the shape, from tools/image_to_3d.sh
  <project>/raw/<name>_{front,back,left,right}.png   the cleaned drawings, from clean_views.py
  public/assets/hero/hero_master.glb             the skeleton, and the hands
Output:
  public/assets/armour/set_<name>.glb            the body, skinned to the hero's skeleton, no clips

What it does:
  1. Cleans the generated shape (welds it, drops floating bits, thins it out) and sizes it to
     the hero, standing where the hero stands.
  2. Paints it from the four drawings: each face takes the drawing that sees it most squarely
     and is not hidden from it.
  3. Rigs it the way the hero was rigged and straightens its arms into the hero's T-pose.
  4. Cuts its fused hands off and puts the hero's own hands on, fingers and all.
  5. Binds it to the hero's skeleton and exports it.
"""
import json
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import REPO_ROOT, clear_scene, ensure_dir, log, parse_args, render_preview, tri_count  # noqa: E402
from hands import CUT, _skin_uv  # noqa: E402
from project_texture import bleed, load_pixels, silhouette  # noqa: E402
import rig_for_mixamo  # noqa: E402
from rig_for_mixamo import build_armature, skin, straighten_arms_to_t_pose  # noqa: E402

VIEWS = ("front", "back", "left", "right")
TILE = 1024  # each drawing's square in the atlas
SIDE_TRUST = 0.75  # how much a side drawing counts against the front and back ones
HEAD_FROM = 0.77   # of the body's height: above this is the head
INK_LINE = 9       # pixels: the outline's ink, which the colour fill starts inside of
MIN_PATCH = 60     # faces; a smaller patch of one drawing inside another is not worth its seam


def extra_args(p):
    p.add_argument("--hero", default=os.path.join(REPO_ROOT, "public", "assets", "hero", "hero_master.glb"))
    p.add_argument("--out", default=None, help="default public/assets/armour/set_<name>.glb")
    p.add_argument("--tris", type=int, default=20000, help="triangles to thin the generated shape down to")


def only(objs, kind):
    return [o for o in objs if o.type == kind]


def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def coords(obj):
    me = obj.data
    co = np.empty(len(me.vertices) * 3, np.float64)
    me.vertices.foreach_get("co", co)
    return co.reshape(-1, 3)


def islands(bm):
    seen, out = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        seen.add(v.index)
        stack, comp = [v], []
        while stack:
            u = stack.pop()
            comp.append(u)
            for e in u.link_edges:
                w = e.other_vert(u)
                if w.index not in seen:
                    seen.add(w.index)
                    stack.append(w)
        out.append(comp)
    return out


# ----- 1. the shape -----

def load_shape(path, target_tris):
    objs = import_glb(path)
    meshes = only(objs, "MESH")
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in objs:
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    activate(meshes[0])
    for o in meshes:
        o.select_set(True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.verts.ensure_lookup_table()
    parts = sorted(islands(bm), key=len, reverse=True)
    # Image-to-3D leaves crumbs floating beside the body (a rope end, a fringe): keep the body.
    stray = [v for comp in parts[1:] if len(comp) < len(parts[0]) * 0.03 for v in comp]
    bmesh.ops.delete(bm, geom=stray, context="VERTS")
    bm.to_mesh(body.data)
    bm.free()
    log(f"shape: {len(parts)} pieces, dropped {len(stray)} stray vertices, {tri_count(body)} triangles")

    tris = tri_count(body)
    if tris > target_tris * 1.1:
        mod = body.modifiers.new("Thin", "DECIMATE")
        mod.ratio = target_tris / tris
        bpy.ops.object.modifier_apply(modifier=mod.name)
        log(f"shape: thinned to {tri_count(body)} triangles")
    body.data.materials.clear()
    for layer in list(body.data.uv_layers):
        body.data.uv_layers.remove(layer)
    return body


def legs_centre(co, height):
    """Where the body stands: the middle of its shins, which a pack or a pauldron does not move."""
    band = co[(co[:, 2] > 0.2 * height) & (co[:, 2] < 0.33 * height)]
    return (band[:, 0].min() + band[:, 0].max()) / 2, (band[:, 1].min() + band[:, 1].max()) / 2


def fit_to_hero(body, hero_mesh):
    hero = coords(hero_mesh)
    hero_height = hero[:, 2].max() - hero[:, 2].min()
    co = coords(body)
    scale = hero_height / (co[:, 2].max() - co[:, 2].min())
    co *= scale
    co[:, 2] -= co[:, 2].min()
    hx, hy = legs_centre(hero - [0, 0, hero[:, 2].min()], hero_height)
    bx, by = legs_centre(co, hero_height)
    co[:, 0] += hx - bx
    co[:, 1] += hy - by
    body.data.vertices.foreach_set("co", co.ravel())
    body.data.update()
    log(f"shape: scaled x{scale:.3f} to {hero_height:.3f} m, moved {hx - bx:+.3f} across and {hy - by:+.3f} front to back onto the hero's legs")
    return hero_height


# ----- 2. the paint -----

def paint(body, name, raw_dir, facing, height):
    """Give every face the drawing that sees it best. Returns the atlas image."""
    me = body.data
    co = coords(body)
    me.calc_loop_triangles()
    polys = [tuple(p.vertices) for p in me.polygons]
    tree = BVHTree.FromPolygons([Vector(c) for c in co], polys)
    normals = np.array([p.normal[:] for p in me.polygons])
    centres = np.array([p.center[:] for p in me.polygons])

    atlas = np.ones((TILE * 2, TILE * 2, 4), np.float32)
    views = []
    for i, view in enumerate(VIEWS):
        _, px = load_pixels(os.path.join(raw_dir, f"{name}_{view}.png"))
        if px.shape[0] != TILE or px.shape[1] != TILE:
            raise SystemExit(f"{view} drawing must be {TILE}x{TILE}")
        mask = silhouette(px)
        ys, xs = np.nonzero(mask)
        ix0, ix1, iy0, iy1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        ox, oy = (i % 2) * TILE, (i // 2) * TILE
        # The drawings have an ink line round the outline. Faces turned away from a drawing reach
        # past its outline for their colour, so the fill has to start inside that line, or it
        # spreads ink and the body's sides come out black.
        atlas[oy:oy + TILE, ox:ox + TILE] = bleed(px, mask, 60, trim=INK_LINE)
        if view == "front":
            to_cam, axis = Vector((0, -1, 0)), np.array([1.0, 0, 0])
        elif view == "back":
            to_cam, axis = Vector((0, 1, 0)), np.array([-1.0, 0, 0])
        else:
            # A side drawing shows that side of the body; which way the body faces in it is the artist's choice.
            to_cam = Vector((1, 0, 0)) if view == "left" else Vector((-1, 0, 0))
            axis = np.array([0, -1.0, 0]) if facing[view] == "right" else np.array([0, 1.0, 0])
        along = co @ axis
        z0, z1 = co[:, 2].min(), co[:, 2].max()

        def line_up(lo, hi):
            """How the drawing's columns map onto the body between two heights (fractions of its height)."""
            band = (co[:, 2] >= z0 + lo * (z1 - z0)) & (co[:, 2] <= z0 + hi * (z1 - z0))
            rows = mask[int(iy1 - hi * (iy1 - iy0)):int(iy1 - lo * (iy1 - iy0))]
            cols = np.nonzero(rows.any(axis=0))[0]
            scale = (cols.max() + 1 - cols.min()) / (along[band].max() - along[band].min())
            return scale, cols.min() - along[band].min() * scale

        if view in ("front", "back"):
            fits = [(0.5, *line_up(0.0, 1.0))]
        else:
            # From the side a pack or a rope coil sets the outline, and those come out of
            # image-to-3D at any size. The boots and the head do not: line the drawing up on
            # heel and toe at the bottom and on the head at the top, and ease between the two.
            fits = [(0.06, *line_up(0.0, 0.12)), (0.9, *line_up(0.8, 1.0))]
        views.append(dict(name=view, to_cam=to_cam, axis=axis, fits=fits,
                          z0=z0, z1=z1, iy0=iy0, iy1=iy1, ox=ox, oy=oy))

    # Which drawing each face takes: the one that looks at it most squarely among those that can see it.
    facing_score = np.stack([normals @ np.array(v["to_cam"][:]) for v in views], axis=1)
    seen = np.zeros_like(facing_score, bool)
    for vi, v in enumerate(views):
        for fi in np.nonzero(facing_score[:, vi] > 0.12)[0]:
            origin = Vector(centres[fi]) + Vector(normals[fi]) * 0.004
            seen[fi, vi] = tree.ray_cast(origin, v["to_cam"])[0] is None
    # The side drawings agree with the front and back ones less well than those do with each
    # other, so a side drawing has to see a face clearly more squarely to win it.
    weighted = facing_score * np.array([1.0, 1.0, SIDE_TRUST, SIDE_TRUST])
    # The head is left to the front and back drawings alone. A profile has to land on the head
    # to the centimetre or the face shows twice, and a drawn profile never matches a generated
    # head that well; the front drawing wrapped round the cheek does.
    head = centres[:, 2] > co[:, 2].min() + HEAD_FROM * height
    seen[head, 2:] = False
    # A face no drawing sees (the inside of an arm, between the legs) takes the front or the back
    # one: there its own limb is drawn at that spot, where a side drawing has something else.
    hidden = np.where(normals[:, 1] < 0, 0, 1)
    choice = np.where(seen.any(axis=1), np.where(seen, weighted, -9).argmax(axis=1), hidden)

    # Faces that chose differently from those around them go with the neighbours, and what is
    # left of a drawing in patches too small to read joins the drawing around it.
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    around = [[g.index for e in f.edges for g in e.link_faces if g is not f] for f in bm.faces]
    bm.free()
    for _ in range(4):
        nxt = choice.copy()
        for fi, near in enumerate(around):
            if len(near) < 2:
                continue
            labels = [choice[g] for g in near]
            top = max(set(labels), key=labels.count)
            if top != choice[fi] and labels.count(top) >= 2 and labels.count(choice[fi]) <= 1:
                nxt[fi] = top
        choice = nxt
    done = np.zeros(len(around), bool)
    merged = 0
    for start in range(len(around)):
        if done[start]:
            continue
        patch, edge, stack = [start], [], [start]
        done[start] = True
        while stack:
            fi = stack.pop()
            for g in around[fi]:
                if choice[g] != choice[start]:
                    edge.append(choice[g])
                elif not done[g]:
                    done[g] = True
                    patch.append(g)
                    stack.append(g)
        if len(patch) < MIN_PATCH and edge:
            choice[patch] = max(set(edge), key=edge.count)
            merged += 1

    uv = me.uv_layers.new(name="UVMap")
    me.uv_layers.active = uv
    loop_vert = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", loop_vert)
    loop_total = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get("loop_total", loop_total)
    loop_choice = np.repeat(choice, loop_total)
    lp = co[loop_vert]
    uvs = np.zeros((len(me.loops), 2), np.float32)
    for vi, v in enumerate(views):
        sel = loop_choice == vi
        along = lp[sel] @ v["axis"]
        up = (lp[sel][:, 2] - v["z0"]) / (v["z1"] - v["z0"])
        first, last = v["fits"][0], v["fits"][-1]
        t = np.clip((up - first[0]) / max(last[0] - first[0], 1e-6), 0, 1)
        u = along * (first[1] + (last[1] - first[1]) * t) + first[2] + (last[2] - first[2]) * t
        w = v["iy0"] + (v["z1"] - lp[sel][:, 2]) / (v["z1"] - v["z0"]) * (v["iy1"] - v["iy0"])
        u = np.clip(u, 2, TILE - 3)
        uvs[sel, 0] = (v["ox"] + u) / (TILE * 2)
        uvs[sel, 1] = 1.0 - (v["oy"] + w) / (TILE * 2)
    uv.data.foreach_set("uv", uvs.ravel())
    counts = {v["name"]: int((choice == vi).sum()) for vi, v in enumerate(views)}
    log(f"paint: faces per drawing {counts}; {int((~seen.any(axis=1)).sum())} faces no drawing sees; {merged} small patches joined to their surroundings")

    image = bpy.data.images.new(f"{name}_atlas_2k", TILE * 2, TILE * 2, alpha=False)
    image.pixels[:] = atlas[::-1].ravel()
    image.pack()
    mat = bpy.data.materials.new(f"{name}_multiview_painted")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.85
    bsdf.inputs["Metallic"].default_value = 0.0
    me.materials.clear()
    me.materials.append(mat)
    return image


# ----- 3. the rig -----

def fit_arm_joints(body, scale):
    """Where this body's arms really run, as the pose it was drawn in.

    The rig's joint table was measured on the hero. Another body holds its arms a little
    differently, and an arm bone that is not down the middle of its arm leaves the straightened
    arm bent and off the hero's skeleton. So the elbow, the wrist and the end of the hand are
    moved to the middle of the arm's own cross-section there; along the arm they stay put.
    """
    co = coords(body)
    table = rig_for_mixamo.SIDE
    fitted = {}
    for side, sign in (("Left", 1.0), ("Right", -1.0)):
        joints = {n: np.array(table[n]) * [sign, 1, 1] * scale for n in ("Arm", "ForeArm", "Hand", "HandEnd")}
        for _ in range(3):
            for name, a, b, radius in (("ForeArm", "Arm", "Hand", 0.085), ("Hand", "ForeArm", "HandEnd", 0.075), ("HandEnd", "Hand", "HandEnd", 0.075)):
                p = joints[name]
                d = joints[b] - joints[a]
                d /= np.linalg.norm(d)
                rel = co - p
                along = rel @ d
                across = rel - np.outer(along, d)
                near = (np.abs(along) < 0.012 * scale) & (np.linalg.norm(across, axis=1) < radius * scale)
                if name == "HandEnd":  # the last slice of the hand, not past its tip
                    near = (along > -0.03 * scale) & (along < 0) & (np.linalg.norm(across, axis=1) < radius * scale)
                if near.sum() < 8:
                    continue
                ring = across[near]
                # the middle of the slice, from its extent front to back and across the arm
                side_axis = np.cross(d, [0, 1, 0])
                side_axis /= np.linalg.norm(side_axis)
                y = ring[:, 1]
                t = ring @ side_axis
                joints[name] = p + np.array([0, 1.0, 0]) * (y.min() + y.max()) / 2 + side_axis * (t.min() + t.max()) / 2
        for name in ("ForeArm", "Hand", "HandEnd"):
            fitted[(side, name)] = Vector(joints[name])
            moved = joints[name] - np.array(table[name]) * [sign, 1, 1] * scale
            log(f"rig: {side}{name} moved {moved[0]:+.3f} {moved[1]:+.3f} {moved[2]:+.3f} onto the middle of the arm")
    return fitted


def build_fitted_armature(body, scale):
    fitted = fit_arm_joints(body, scale)
    table_joint = rig_for_mixamo.joint
    rig_for_mixamo.joint = lambda name, side, s: fitted.get((side, name)) or table_joint(name, side, s)
    try:
        return build_armature(scale)
    finally:
        rig_for_mixamo.joint = table_joint


# ----- 4. the hands -----

def hero_hands(hero_mesh, wrist_x):
    """A copy of the hero's mesh holding only its two hands (they are pieces of their own)."""
    activate(hero_mesh)
    bpy.ops.object.duplicate()
    hands = bpy.context.view_layer.objects.active
    bm = bmesh.new()
    bm.from_mesh(hands.data)
    bm.verts.ensure_lookup_table()
    world = hands.matrix_world
    keep = set()
    for comp in islands(bm):
        if min(abs((world @ v.co).x) for v in comp) > wrist_x + 0.004:
            keep.update(comp)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context="VERTS")
    bm.to_mesh(hands.data)
    bm.free()
    if not hands.data.vertices:
        raise SystemExit("the hero has no hands that are pieces of their own; build it with --hands")
    for mod in list(hands.modifiers):
        hands.modifiers.remove(mod)
    hands.parent = None
    hands.matrix_world = world
    activate(hands)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return hands


def swap_hands(body, hero_mesh, hero_arm, scale):
    wrist = hero_arm.matrix_world @ hero_arm.data.bones["mixamorig:LeftHand"].head_local
    wrist_x = abs(wrist.x)
    skin_uv = _skin_uv(body, wrist_x)
    cut_x = wrist_x + CUT * scale
    bm = bmesh.new()
    bm.from_mesh(body.data)
    before = len(bm.verts)
    for sign in (1.0, -1.0):
        near = [v for v in bm.verts if v.co.x * sign > cut_x - 0.08]
        near_set = set(near)
        geom = near + [e for e in bm.edges if e.verts[0] in near_set and e.verts[1] in near_set]
        geom += [f for f in bm.faces if all(v in near_set for v in f.verts)]
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=Vector((cut_x * sign, 0, wrist.z)),
                               plane_no=Vector((sign, 0, 0)), clear_outer=True, clear_inner=False)
    bm.to_mesh(body.data)
    bm.free()

    hands = hero_hands(hero_mesh, wrist_x)
    hands.data.materials.clear()
    hands.data.materials.append(body.data.materials[0])
    for layer in list(hands.data.uv_layers):
        hands.data.uv_layers.remove(layer)
    layer = hands.data.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", np.tile(np.array(skin_uv, np.float32), len(hands.data.loops)))
    added = len(hands.data.vertices)
    activate(body)
    hands.select_set(True)
    bpy.ops.object.join()
    log(f"hands: cut {before - (len(body.data.vertices) - added)} vertices of fused hand off at x={cut_x:.3f}, "
        f"added the hero's hands ({added} vertices), skin from uv {skin_uv[0]:.3f},{skin_uv[1]:.3f}")


def arm_report(body, hero_arm):
    """How well the straightened arm lies on the hero's arm bones: the mesh's middle at the elbow and the wrist."""
    co = coords(body)
    out = []
    for bone in ("LeftForeArm", "LeftHand", "RightForeArm", "RightHand"):
        head = hero_arm.matrix_world @ hero_arm.data.bones[f"mixamorig:{bone}"].head_local
        ring = co[np.abs(co[:, 0] - head.x) < 0.012]
        ring = ring[np.abs(ring[:, 2] - head.z) < 0.2]
        if len(ring):
            mid_y = (ring[:, 1].min() + ring[:, 1].max()) / 2
            mid_z = (ring[:, 2].min() + ring[:, 2].max()) / 2
            out.append(f"{bone} off by y{mid_y - head.y:+.3f} z{mid_z - head.z:+.3f}, "
                       f"{ring[:, 2].max() - ring[:, 2].min():.3f} thick")
    return "; ".join(out)


def main():
    args = parse_args(extra_args)
    name = args.name
    raw = os.path.join(args.project, "raw")
    spec_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tiers", f"{name}.json")
    spec = json.load(open(spec_path)) if os.path.exists(spec_path) else {}
    facing = {"left": "right", "right": "left", **spec.get("facing", {})}
    out = args.out or os.path.join(REPO_ROOT, "public", "assets", "armour", f"set_{name}.glb")

    clear_scene()
    hero_objs = import_glb(args.hero)
    hero_arm = only(hero_objs, "ARMATURE")[0]
    hero_mesh = max(only(hero_objs, "MESH"), key=lambda o: len(o.vertex_groups))
    for o in hero_objs:
        if o not in (hero_arm, hero_mesh):
            bpy.data.objects.remove(o, do_unlink=True)
    hero_arm.animation_data_clear()
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    hero_arm.data.pose_position = "REST"
    bpy.context.view_layer.update()
    activate(hero_mesh)
    for mod in list(hero_mesh.modifiers):
        hero_mesh.modifiers.remove(mod)
    mw = hero_mesh.matrix_world.copy()
    hero_mesh.parent = None
    hero_mesh.matrix_world = mw
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    body = load_shape(os.path.join(raw, f"{name}_shape_white.glb"), args.tris)
    body.name = body.data.name = f"{name.capitalize()}_Mesh"
    height = fit_to_hero(body, hero_mesh)
    paint(body, name, raw, facing, height)

    # Rig it as the hero was rigged, in the pose it was drawn in, and straighten the arms.
    rig = build_fitted_armature(body, height / 1.65)
    skin(body, rig)
    straighten_arms_to_t_pose(body, rig)
    for mod in [m for m in body.modifiers if m.type == "ARMATURE"]:
        body.modifiers.remove(mod)
    mw = body.matrix_world.copy()
    body.parent = None
    body.matrix_world = mw
    bpy.data.objects.remove(rig, do_unlink=True)
    log(f"arms after straightening: {arm_report(body, hero_arm)}")

    swap_hands(body, hero_mesh, hero_arm, height / 1.65)
    bpy.data.objects.remove(hero_mesh, do_unlink=True)

    # Onto the hero's skeleton. The groups already carry its bone names.
    activate(body)
    missing = [g.name for g in body.vertex_groups if g.name not in hero_arm.data.bones]
    for g in missing:
        body.vertex_groups.remove(body.vertex_groups[g])
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    bpy.ops.object.shade_smooth()
    body.parent = hero_arm
    mod = body.modifiers.new("Armature", "ARMATURE")
    mod.object = hero_arm
    loose = sum(1 for v in body.data.vertices if not any(g.weight > 1e-4 for g in v.groups))
    log(f"bound to the hero's skeleton: {len(body.data.vertices)} vertices, {tri_count(body)} triangles, "
        f"{len(body.vertex_groups)} groups, {loose} vertices follow no bone, dropped groups {missing}")
    if loose > len(body.data.vertices) * 0.01:
        raise SystemExit("too many vertices follow no bone")

    ensure_dir(os.path.dirname(out))
    activate(hero_arm)
    body.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True,
                              export_apply=False, export_animations=False,
                              export_image_format="JPEG", export_jpeg_quality=88)
    log(f"exported {out} ({os.path.getsize(out) / 1e6:.1f} MB)")

    if args.preview:
        prev = ensure_dir(os.path.join(args.project, "export", "previews", name))
        for label, yaw in (("front", 0), ("side", 90), ("back", 180), ("other_side", 270), ("three_quarter", 35), ("back_quarter", 145)):
            render_preview(os.path.join(prev, f"tier_{label}.png"), body, yaw_deg=yaw, size=768, ambient=0.8)
        # Arms down by the sides, as they hang most of the time: the shoulders and the wrists are what to look at.
        hero_arm.data.pose_position = "POSE"
        for pb in hero_arm.pose.bones:  # the importer leaves the last clip's pose on the bones
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.location = (0, 0, 0)
            pb.scale = (1, 1, 1)
        for side, sign in (("Left", 1.0), ("Right", -1.0)):
            pb = hero_arm.pose.bones[f"mixamorig:{side}Arm"]
            bpy.context.view_layer.update()
            cur = (pb.tail - pb.head).normalized()
            rot = cur.rotation_difference(Vector((sign * 0.3, 0.0, -0.95)).normalized())
            m = pb.matrix.to_3x3()
            pb.rotation_quaternion = (m.inverted() @ rot.to_matrix() @ m).to_quaternion() @ pb.rotation_quaternion
        bpy.context.view_layer.update()
        for label, yaw in (("down_front", 0), ("down_side", 90), ("down_other_side", 270), ("down_quarter", 60), ("down_back_quarter", 215)):
            render_preview(os.path.join(prev, f"tier_{label}.png"), body, yaw_deg=yaw, size=768, ambient=0.8)

if __name__ == "__main__":
    main()
