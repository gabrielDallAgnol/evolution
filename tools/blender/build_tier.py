"""Build a gear tier as a whole character on the hero's own skeleton.

A tier is not armour put on the hero piece by piece: it is another body, drawn whole, that takes
the hero's place. It shares the hero's skeleton bone for bone, so every clip and everything the
game does to the bones works on it unchanged.

    blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_tier.py -- --name scavenger --preview

Inputs:
  <project>/raw/<name>_shape_white.glb          the shape, from tools/image_to_3d.sh
  <project>/raw/<name>_{front,back,left,right}.png   the drawings, copied as they are from
                                                 public/assets/reference/gear/<tier>/. They show the
                                                 body alone, with no weapon, shield or tool on it.
                                                 Front and back are needed; a missing side drawing
                                                 leaves that side to the front and back ones.
  public/assets/hero/hero_master.glb             the skeleton, and the hands
Output:
  public/assets/armour/set_<name>.glb            the body, skinned to the hero's skeleton, no clips

What it does:
  1. Cleans the generated shape (welds it, drops floating bits, thins it out) and sizes it to
     the hero, standing where the hero stands.
  2. Paints it from the drawings onto a texture of its own: each point takes the drawings that
     look at it squarely and are not hidden from it, mixed; what none looks at squarely takes
     its colour from around it.
  3. Rigs it the way the hero was rigged and straightens its arms into the hero's T-pose.
  4. Cuts its fused hands off and puts the hero's own hands on, fingers and all, with their
     painting tinted to this body's skin. --bare-wrists flares them to meet a bare forearm.
  5. Binds it to the hero's skeleton and exports it.
"""
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import REPO_ROOT, clear_scene, ensure_dir, log, parse_args, render_preview, tri_count  # noqa: E402
from hands import CUT  # noqa: E402
from project_texture import bleed, load_pixels  # noqa: E402
import rig_for_mixamo  # noqa: E402
from rig_for_mixamo import build_armature, skin, straighten_arms_to_t_pose  # noqa: E402

VIEWS = ("front", "back", "left", "right")
TILE = 1024  # each drawing is this many pixels square
ATLAS = 2048  # the body's texture
BODY_ROWS = 0.83    # of the texture's height, from the bottom, is the body's; the strip above is the hands'
SIDE_TRUST = 0.75   # how much a side drawing counts against the front and back ones
MIRROR_TRUST = 0.5  # and a side drawing borrowed, mirrored, for the side that has none
SAME_SHAPE = 0.02   # metres: the two sides of the body match where they are this close, mirrored
SHARP = 6           # how fast a drawing gives way to one that looks at the surface more squarely
ARM_REACH = 0.085   # metres at the hero's size: this close to an arm's middle is arm, for the side drawings
ARM_SHADOW = 0.03   # metres: how much wider than itself an arm hides the body behind it from a side drawing
GLANCE = 0.12       # a drawing looking at a surface no more squarely than this only glances off it
HEAD_FROM = 0.77    # of the body's height: above this is the head
INK_LINE = 9        # pixels: the outline's ink, which the colour fill starts inside of


def extra_args(p):
    p.add_argument("--hero", default=os.path.join(REPO_ROOT, "public", "assets", "hero", "hero_master.glb"))
    p.add_argument("--out", default=None, help="default public/assets/armour/set_<name>.glb")
    p.add_argument("--bare-wrists", action="store_true",
                   help="character has no wrist wraps hiding the hand seam; match forearm thickness flush at the cut")
    p.add_argument("--tris", type=int, default=18500,
                   help="triangles to thin the generated shape down to; with the hands on, this default lands under the asset check's 22,000")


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

def outer_background(px):
    """The white round the figure, and none of the white inside it (the whites of the eyes, a bandage)."""
    rgb = px[..., :3]
    white = (rgb.min(axis=2) > 0.93) & (rgb.max(axis=2) - rgb.min(axis=2) < 0.06)
    bg = np.zeros_like(white)
    bg[0], bg[-1], bg[:, 0], bg[:, -1] = white[0], white[-1], white[:, 0], white[:, -1]
    while True:
        near = np.roll(bg, 1, 0) | np.roll(bg, -1, 0) | np.roll(bg, 1, 1) | np.roll(bg, -1, 1)
        grow = near & white & ~bg
        if not grow.any():
            return bg
        bg |= grow


def sample(px, u, w):
    """The drawing's colour at fractional pixel positions (u across, w down)."""
    h, wd = px.shape[:2]
    u = np.clip(u, 0, wd - 1.001)
    w = np.clip(w, 0, h - 1.001)
    x0, y0 = u.astype(np.int32), w.astype(np.int32)
    fx, fy = (u - x0)[:, None], (w - y0)[:, None]
    rgb = px[..., :3]
    top = rgb[y0, x0] * (1 - fx) + rgb[y0, x0 + 1] * fx
    bottom = rgb[y0 + 1, x0] * (1 - fx) + rgb[y0 + 1, x0 + 1] * fx
    return top * (1 - fy) + bottom * fy


def paint(body, name, raw_dir, height):
    """Paint the body from its drawings, onto a texture of its own. Returns the image.

    Every point of the surface takes the drawings that look at it squarely and are not hidden
    from it, mixed by how squarely each one looks, so one drawing gives way to the next over a
    short stretch and not along a hard edge. Where no drawing looks squarely (the inside of an
    arm, between the legs, a side with no drawing) the colour runs in from the painted surface
    around it. Stretching a drawing across a surface it only glances off is what makes streaks.
    """
    me = body.data
    co = coords(body).astype(np.float32)
    polys = [tuple(p.vertices) for p in me.polygons]
    tree = BVHTree.FromPolygons([Vector(c) for c in co], polys)
    vnorm = np.array([v.normal[:] for v in me.vertices], np.float32)
    edges = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get("vertices", edges)
    edges = edges.reshape(-1, 2)
    z0, z1 = float(co[:, 2].min()), float(co[:, 2].max())

    views = []
    for view in VIEWS:
        path = os.path.join(raw_dir, f"{name}_{view}.png")
        if not os.path.exists(path):
            if view in ("front", "back"):
                raise SystemExit(f"no {view} drawing at {path}")
            continue
        _, px = load_pixels(path)
        if px.shape[0] != TILE or px.shape[1] != TILE:
            raise SystemExit(f"{view} drawing must be {TILE}x{TILE}")
        mask = ~outer_background(px)
        ys, xs = np.nonzero(mask)
        iy0, iy1 = ys.min(), ys.max() + 1
        if view == "front":
            to_cam, axis = (0, -1, 0), np.array([1.0, 0, 0], np.float32)
        elif view == "back":
            to_cam, axis = (0, 1, 0), np.array([-1.0, 0, 0], np.float32)
        else:
            # A side drawing is that side of the body as someone standing there sees it: in the
            # left one the body faces the picture's left edge, in the right one its right edge.
            to_cam = (1, 0, 0) if view == "left" else (-1, 0, 0)
            axis = np.array([0, 1.0, 0] if view == "left" else [0, -1.0, 0], np.float32)
        along = co @ axis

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
        # The ink line round the outline is dropped and the colour inside it grown outwards, so a
        # surface that reaches the edge of a drawing finds colour there and not ink or white.
        views.append(dict(name=view, px=bleed(px, mask, 40, trim=INK_LINE), to_cam=to_cam, axis=axis, fits=fits,
                          iy0=iy0, iy1=iy1, mirror=False, trust=1.0 if view in ("front", "back") else SIDE_TRUST))
    have = {v["name"] for v in views}
    for missing, other in (("left", "right"), ("right", "left")):
        if missing not in have and other in have:
            # No drawing of this side: it borrows the other side's, mirrored, wherever the body is
            # the same shape on both sides. Something worn on one side only is not carried over.
            src = next(v for v in views if v["name"] == other)
            views.append(dict(src, name=missing, to_cam=tuple(-c for c in src["to_cam"]), mirror=True, trust=MIRROR_TRUST))
            log(f"paint: no {missing} drawing; that side borrows the {other} one mirrored where the body matches")

    def project(v, p):
        """Where points of the body fall in a drawing: columns, rows."""
        if v["mirror"]:
            p = p * np.array([-1, 1, 1], np.float32)
        up = (p[:, 2] - z0) / (z1 - z0)
        first, last = v["fits"][0], v["fits"][-1]
        t = np.clip((up - first[0]) / max(last[0] - first[0], 1e-6), 0, 1)
        u = (p @ v["axis"]) * (first[1] + (last[1] - first[1]) * t) + first[2] + (last[2] - first[2]) * t
        w = v["iy0"] + (z1 - p[:, 2]) / (z1 - z0) * (v["iy1"] - v["iy0"])
        return u, w

    def to_neighbours(flag):
        out = flag.copy()
        out[edges[:, 0]] |= flag[edges[:, 1]]
        out[edges[:, 1]] |= flag[edges[:, 0]]
        return out

    # The arms, as the pose they were drawn in. From the side an arm hangs in front of the body,
    # and the drawn arm never lies exactly where this body's arm does: a side drawing would put
    # tunic on the arm's edge and arm on the tunic beside it. So the arms are left to the front and
    # back drawings, and so is the strip of the body the arm hangs in front of.
    scale = height / 1.65
    on_arm = np.zeros(len(co), bool)
    for sign in (1.0, -1.0):
        at = [np.array(rig_for_mixamo.SIDE[n], np.float32) * np.array([sign, 1, 1], np.float32) * scale
              for n in ("Arm", "ForeArm", "Hand", "HandEnd")]
        line = [at[0] + (at[1] - at[0]) * 0.25, at[1], at[2], at[3] + (at[3] - at[2])]  # the shoulder cap stays
        # Drawn from the side the arm may hang anywhere from its true foreshortened length to
        # straight down, so the strip runs from under the shoulder cap to where a straight arm ends.
        length = sum(float(np.linalg.norm(b - a)) for a, b in zip(line, line[1:]))
        top = at[0][2] - 0.05 * scale
        on_arm |= (np.abs(co[:, 1] - at[0][1]) < ARM_REACH * scale) & (co[:, 2] < top) & (co[:, 2] > top - length)
        for a, b in zip(line, line[1:]):
            d = b - a
            t = np.clip(((co - a) @ d) / (d @ d), 0, 1)
            on_arm |= np.linalg.norm(co - (a + t[:, None] * d), axis=1) < ARM_REACH * scale

    # How much each drawing counts at each vertex.
    head = co[:, 2] > z0 + HEAD_FROM * height
    ear_line = (co[head, 1].min() + co[head, 1].max()) / 2
    reach = np.zeros((len(co), len(views)), np.float32)
    for vi, v in enumerate(views):
        cam = Vector(v["to_cam"])
        facing = vnorm @ np.array(v["to_cam"], np.float32)
        w = np.clip((facing - 0.12) / 0.88, 0, 1)
        side_view = v["name"] in ("left", "right")
        # From the side, whatever stands in front (an arm) hides a little more than its own outline.
        nudges = [Vector((0, 0, 0))] + ([Vector((0, dy, dz)) * ARM_SHADOW for dy, dz in ((1, 0), (-1, 0), (0, 1), (0, -1))] if side_view else [])
        hidden = np.zeros(len(co), bool)
        for i in np.nonzero(facing > 0.12)[0]:
            start = Vector(co[i]) + Vector(vnorm[i]) * 0.004
            hidden[i] = tree.ray_cast(start, cam)[0] is not None
            for n in nudges[1:]:
                if hidden[i]:
                    break
                # beside the point the ray may start under the body's own skin: only something
                # standing clear of the surface counts
                gap = tree.ray_cast(start + n, cam)[3]
                hidden[i] = gap is not None and gap > 2 * ARM_SHADOW
        # A vertex beside a hidden one is at the edge of whatever hides it, and would carry that
        # thing's colour onto the surface behind it.
        w[to_neighbours(hidden)] = 0
        if side_view:
            w[on_arm] = 0
            # On the head a side drawing paints the hair behind the ear and nothing in front of
            # it. A profile has to land on the face to the centimetre or the face shows twice
            # from an angle, and a drawn profile never matches a generated head that well.
            w[head & (co[:, 1] < ear_line)] = 0
        if v["mirror"]:
            for i in np.nonzero(w > 0)[0]:
                there = tree.find_nearest(Vector((-co[i, 0], co[i, 1], co[i, 2])))
                if there[3] is None or there[3] > SAME_SHAPE:
                    w[i] = 0
            w[to_neighbours(w == 0)] = 0
        reach[:, vi] = w * v["trust"]
    # A drawing that looks at a surface more squarely than another takes it over quickly, and a
    # surface no drawing looks at better than at a glance is left to the colour around it.
    weight = reach ** SHARP
    strength = np.clip((reach.max(axis=1) - GLANCE) / 0.15, 0, 1)

    # The colour at each vertex, and for those nothing looks at squarely, the colour around them.
    total = weight.sum(axis=1)
    colour = np.zeros((len(co), 3), np.float32)
    for vi, v in enumerate(views):
        colour += sample(v["px"], *project(v, co)) * weight[:, vi:vi + 1]
    painted = strength > 0.5
    colour[painted] /= total[painted, None]
    filled = painted.copy()
    while not filled.all():
        acc = np.zeros_like(colour)
        cnt = np.zeros(len(co), np.float32)
        for a, b in ((0, 1), (1, 0)):
            ok = filled[edges[:, a]] & ~filled[edges[:, b]]
            np.add.at(acc, edges[ok, b], colour[edges[ok, a]])
            np.add.at(cnt, edges[ok, b], 1)
        grow = cnt > 0
        if not grow.any():
            colour[~filled] = colour[filled].mean(axis=0)
            break
        colour[grow] = acc[grow] / cnt[grow, None]
        filled |= grow
    for _ in range(12):
        acc = np.zeros_like(colour)
        cnt = np.zeros(len(co), np.float32)
        for a, b in ((0, 1), (1, 0)):
            np.add.at(acc, edges[:, b], colour[edges[:, a]])
            np.add.at(cnt, edges[:, b], 1)
        smooth = acc / np.maximum(cnt, 1)[:, None]
        colour[~painted] = smooth[~painted]

    # A texture of its own: the surface unwrapped, a strip along the top kept free for the hands.
    activate(body)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=np.radians(66), island_margin=0.003)
    bpy.ops.object.mode_set(mode="OBJECT")
    me = body.data
    uv_layer = me.uv_layers.active
    uvs = np.empty(len(me.loops) * 2, np.float32)
    uv_layer.data.foreach_get("uv", uvs)
    uvs = uvs.reshape(-1, 2) * np.array([1.0, BODY_ROWS], np.float32)
    uv_layer.data.foreach_set("uv", uvs.ravel())
    me.calc_loop_triangles()
    tri_loops = np.empty(len(me.loop_triangles) * 3, np.int32)
    tri_verts = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("loops", tri_loops)
    me.loop_triangles.foreach_get("vertices", tri_verts)
    tri_verts = tri_verts.reshape(-1, 3)
    tri_px = uvs[tri_loops].reshape(-1, 3, 2) * ATLAS

    # Which texels each triangle covers, and where in the triangle each one is.
    rows, cols, tris, bary = [], [], [], []
    for t in range(len(tri_px)):
        (ax, ay), (bx, by), (cx, cy) = tri_px[t]
        x0, x1 = max(int(min(ax, bx, cx) - 1), 0), min(int(max(ax, bx, cx) + 1), ATLAS - 1)
        y0, y1 = max(int(min(ay, by, cy) - 1), 0), min(int(max(ay, by, cy) + 1), ATLAS - 1)
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        la = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d
        lb = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d
        lc = 1 - la - lb
        # a texel whose centre is just outside still shows along the triangle's edge
        slack = 1.0 / max(abs(d) ** 0.5, 1.0)
        inside = (la >= -slack) & (lb >= -slack) & (lc >= -slack)
        if not inside.any():
            continue
        rows.append(gy[inside].astype(np.int32))
        cols.append(gx[inside].astype(np.int32))
        tris.append(np.full(int(inside.sum()), t, np.int32))
        bary.append(np.stack([la[inside], lb[inside], lc[inside]], axis=1))
    rows, cols, tris = np.concatenate(rows), np.concatenate(cols), np.concatenate(tris)
    bary = np.clip(np.concatenate(bary), 0, 1).astype(np.float32)
    bary /= bary.sum(axis=1, keepdims=True)
    corner = tri_verts[tris]

    def across(values):
        return sum(values[corner[:, k]] * bary[:, k:k + 1] for k in range(3))

    point = across(co)
    share = across(weight)
    drawn = np.zeros((len(point), 3), np.float32)
    for vi, v in enumerate(views):
        drawn += sample(v["px"], *project(v, point)) * share[:, vi:vi + 1]
    drawn /= np.maximum(share.sum(axis=1, keepdims=True), 1e-9)
    mix = across(strength[:, None])
    out = drawn * mix + across(colour) * (1 - mix)

    atlas = np.zeros((ATLAS, ATLAS, 3), np.float32)
    done = np.zeros((ATLAS, ATLAS), bool)
    atlas[rows, cols] = out
    done[rows, cols] = True
    for _ in range(8):  # colour past each island's edge, so a seam never shows what is beside it
        acc = np.zeros_like(atlas)
        cnt = np.zeros((ATLAS, ATLAS), np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(done, (dy, dx), axis=(0, 1))
            acc += np.roll(atlas, (dy, dx), axis=(0, 1)) * sh[..., None]
            cnt += sh
        grow = ~done & (cnt > 0)
        atlas[grow] = acc[grow] / cnt[grow, None]
        done |= grow
    atlas[~done] = out.mean(axis=0)

    most = weight.argmax(axis=1)
    counts = {v["name"] + (" (mirrored)" if v["mirror"] else ""): f"{(painted & (most == vi)).mean() * 100:.0f}%" for vi, v in enumerate(views)}
    log(f"paint: surface by drawing {counts}; {(~painted).mean() * 100:.0f}% no drawing looks at squarely, coloured from around it; "
        f"{len(rows) / ATLAS ** 2 * 100:.0f}% of the {ATLAS} px texture used")

    image = bpy.data.images.new(f"{name}_atlas_2k", ATLAS, ATLAS, alpha=False)
    image.pixels.foreach_set(np.concatenate([atlas, np.ones((ATLAS, ATLAS, 1), np.float32)], axis=2).ravel())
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


def atlas_of(obj):
    return next(n.image for m in obj.data.materials if m and m.use_nodes for n in m.node_tree.nodes
                if n.type == "TEX_IMAGE" and n.image)


def image_pixels(image):
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    return px.reshape(h, w, 4)  # bottom row first, as UVs count


def loop_uvs(obj):
    uv = np.empty(len(obj.data.loops) * 2, np.float32)
    obj.data.uv_layers.active.data.foreach_get("uv", uv)
    return uv.reshape(-1, 2)


def drawn_skin(body, wrist_x):
    """The colour of bare skin on the drawn hands, read before they are cut off.

    A drawn hand is not all skin: it may be wrapped or gloved in part, and it has ink lines. Skin
    is the bright, warm part, so of the brightest quarter of the hand take a colour well up in warmth.
    """
    me = body.data
    px = image_pixels(atlas_of(body))
    h, w = px.shape[:2]
    co = coords(body)
    loop_vert = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", loop_vert)
    uv = loop_uvs(body)[np.abs(co[loop_vert, 0]) > wrist_x + 0.03]
    if not len(uv):
        return None
    rgb = px[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1), :3]
    bright = rgb.max(axis=1)
    warmth = (bright - rgb.min(axis=1)) / np.maximum(bright, 1e-6)
    lit = np.nonzero(bright >= np.percentile(bright, 75))[0]
    return rgb[lit[np.argsort(warmth[lit])[len(lit) * 3 // 4]]]


def paint_hands(body, hands, hero_mesh, skin):
    """Give the hero's hands a place in the body's texture, in the strip kept for them.

    The hero's hands are painted (knuckles, nails, the lines of the palm), and that painting is
    copied across, tinted to this body's skin so the hand and the arm are one colour at the wrist.
    A hero whose hands are one flat colour gives a flat swatch of this body's skin instead.
    """
    image = atlas_of(body)
    px = image_pixels(image)
    h, w = px.shape[:2]
    lo, hi = BODY_ROWS + 0.01, 0.995
    huv = loop_uvs(hands) if hands.data.uv_layers.active else None
    hero_image = next((n.image for m in hero_mesh.data.materials if m and m.use_nodes
                       for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image), None)
    painted = huv is not None and hero_image is not None and np.ptp(huv[:, 0]) > 0.02 and np.ptp(huv[:, 1]) > 0.02
    if painted:
        src = image_pixels(hero_image)
        sh, sw = src.shape[:2]
        (u0, v0), (u1, v1) = huv.min(axis=0), huv.max(axis=0)
        pad = 6 / sw  # a little of what the hero's texture has round its hands, for the seams
        u0, v0, u1, v1 = u0 - pad, v0 - pad, u1 + pad, v1 + pad
        wide = min((hi - lo) * (u1 - u0) / (v1 - v0), 0.99)
        x0, y0 = int(0.005 * w), int(lo * h)
        nx, ny = int(wide * w), int((hi - lo) * h)
        xs = np.clip(np.linspace(u0 * sw, u1 * sw, nx), 0, sw - 1.001)
        ys = np.clip(np.linspace(v0 * sh, v1 * sh, ny), 0, sh - 1.001)
        xi, yi = xs.astype(int), ys.astype(int)
        fx, fy = (xs - xi)[None, :, None], (ys - yi)[:, None, None]
        rgb = src[..., :3]
        patch = (rgb[np.ix_(yi, xi)] * (1 - fy) * (1 - fx) + rgb[np.ix_(yi, xi + 1)] * (1 - fy) * fx
                 + rgb[np.ix_(yi + 1, xi)] * fy * (1 - fx) + rgb[np.ix_(yi + 1, xi + 1)] * fy * fx)
        note = "the hero's painted hands"
        if skin is not None:
            own = src[np.clip((huv[:, 1] * sh).astype(int), 0, sh - 1), np.clip((huv[:, 0] * sw).astype(int), 0, sw - 1), :3]
            tint = np.clip(skin / np.maximum(np.median(own, axis=0), 1e-3), 0.5, 1.6)
            patch = np.clip(patch * tint, 0, 1)
            note += f", tinted to this body's skin {tuple(int(c * 255) for c in skin)}"
        px[y0:y0 + ny, x0:x0 + nx, :3] = patch
        uv = np.empty_like(huv)
        uv[:, 0] = (x0 + (huv[:, 0] - u0) / (u1 - u0) * nx) / w
        uv[:, 1] = (y0 + (huv[:, 1] - v0) / (v1 - v0) * ny) / h
    else:
        colour = skin if skin is not None else px[: int(BODY_ROWS * h), :, :3].reshape(-1, 3).mean(axis=0)
        px[int(lo * h):, :, :3] = colour
        uv = np.tile(np.array([0.5, (lo + hi) / 2], np.float32), (len(hands.data.loops), 1))
        note = f"one flat skin colour {tuple(int(c * 255) for c in colour)}"
    image.pixels.foreach_set(px.ravel())
    image.pack()
    for layer in list(hands.data.uv_layers):
        hands.data.uv_layers.remove(layer)
    layer = hands.data.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", uv.astype(np.float32).ravel())
    return note


def _fit_bare_wrists(hands, body, wrist_x, cut_x, wrist_z, scale):
    """Flare the grafted hand's wrist rim to meet a bare forearm flush when no wrist wraps exist."""
    bco = coords(body)
    hco = coords(hands)
    for sign in (1.0, -1.0):
        band = bco[(bco[:, 0] * sign > cut_x - 0.045 * scale) & (bco[:, 0] * sign < cut_x - 0.005 * scale)
                   & (np.abs(bco[:, 2] - wrist_z) < 0.15 * scale)]
        if len(band) < 12:
            continue
        by0, by1 = np.percentile(band[:, 1], [8, 92])
        bz0, bz1 = np.percentile(band[:, 2], [8, 92])
        arm_cy, arm_cz = (by0 + by1) / 2, (bz0 + bz1) / 2
        arm_ry, arm_rz = max((by1 - by0) / 2, 1e-4), max((bz1 - bz0) / 2, 1e-4)

        side_sel = hco[:, 0] * sign > wrist_x
        if not side_sel.any():
            continue
        x_along = hco[:, 0] * sign
        x_min = x_along[side_sel].min()
        rim = side_sel & (x_along < x_min + 0.015 * scale)
        if rim.sum() < 6:
            continue
        hy0, hy1 = hco[rim, 1].min(), hco[rim, 1].max()
        hz0, hz1 = hco[rim, 2].min(), hco[rim, 2].max()
        h_cy, h_cz = (hy0 + hy1) / 2, (hz0 + hz1) / 2
        h_ry, h_rz = max((hy1 - hy0) / 2, 1e-4), max((hz1 - hz0) / 2, 1e-4)
        sy = np.clip(arm_ry / h_ry, 0.85, 1.25)
        sz = np.clip(arm_rz / h_rz, 0.85, 1.25)
        t = np.clip(1.0 - (x_along - x_min) / (0.045 * scale), 0.0, 1.0)
        t = t * t * (3.0 - 2.0 * t)
        m = side_sel & (t > 0)
        hco[m, 1] = h_cy + (arm_cy - h_cy) * t[m] + (hco[m, 1] - h_cy) * (1.0 + (sy - 1.0) * t[m])
        hco[m, 2] = h_cz + (arm_cz - h_cz) * t[m] + (hco[m, 2] - h_cz) * (1.0 + (sz - 1.0) * t[m])
    hands.data.vertices.foreach_set("co", hco.ravel())
    hands.data.update()


def swap_hands(body, hero_mesh, hero_arm, scale, bare_wrists=False):
    wrist = hero_arm.matrix_world @ hero_arm.data.bones["mixamorig:LeftHand"].head_local
    wrist_x = abs(wrist.x)
    skin = drawn_skin(body, wrist_x)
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
    if bare_wrists:
        _fit_bare_wrists(hands, body, wrist_x, cut_x, wrist.z, scale)
    note = paint_hands(body, hands, hero_mesh, skin)
    hands.data.materials.clear()
    hands.data.materials.append(body.data.materials[0])
    added = len(hands.data.vertices)
    activate(body)
    hands.select_set(True)
    bpy.ops.object.join()
    log(f"hands: cut {before - (len(body.data.vertices) - added)} vertices of fused hand off at x={cut_x:.3f}, "
        f"added the hero's hands ({added} vertices{', flared to the bare forearm' if bare_wrists else ''}) with {note}")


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
    paint(body, name, raw, height)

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

    swap_hands(body, hero_mesh, hero_arm, height / 1.65, bare_wrists=args.bare_wrists)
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
