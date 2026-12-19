"""Build a body (the hero's, or an outfit drawn whole over it) as a whole character on the hero's own skeleton.

An outfit is not armour put on the hero piece by piece: it is another body, drawn whole, that takes
the hero's place. It shares the hero's skeleton bone for bone, so every clip and everything the
game does to the bones works on it unchanged.

    blender -b --factory-startup --python-exit-code 1 --python tools/blender/build_tier.py -- --name hero_base --bare-wrists --fit-skeleton --preview

Inputs:
  <project>/raw/<name>_shape_white.glb          the shape, from tools/image_to_3d.sh
  <project>/raw/<name>_{front,back,left,right}.png   the drawings, copied as they are from
                                                 public/assets/reference/<name>/. They show the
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
     painting tinted to this body's skin. --bare-wrists joins them to a bare forearm as one
     surface: under a wrist wrap the hand's stub just sits inside the arm's end.
  5. Binds it to the hero's skeleton, measures it (see body_report), and exports it. The report
     goes to <project>/export/previews/<name>/report.json; --strict fails the build on it.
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
import hands as hand_graft  # noqa: E402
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
BARE_CUT = 0.014    # metres at the hero's size, past the wrist joint: where a bare arm ends and the hand begins.
                    # hands.CUT, further out, is for a wrist wrap to hide; on a bare arm it leaves the heel of
                    # the drawn hand on the arm, and the new hand's wrist after it: two wrists in a row.
ARM_TAPER = 0.15   # metres at the hero's size: the stretch of forearm that slims and flattens into the wrist, as a real one does
WRIST_OF_PALM = 0.8        # a wrist's width, of the palm's
WRIST_THICK_OF_PALM = 1.2  # and its thickness, of the palm's
WRIST_OVAL = 0.62          # but never flatter than this, thickness to width
WRIST_FADE = 0.07   # metres at the hero's size: the stretch of bare forearm whose painting eases into the wrist's colour
RIM_MATCH = 0.035   # metres at the hero's size: past its rim, a hand's painting eases from the arm's colour into its own
WRIST_GAP = 0.008   # the stretch of new surface between a bare arm's end and the hand
WRIST_BEND = (0.05, 0.03)  # before and past the wrist joint: over this the skin goes from the forearm's bone to the hand's
RIM_FADE = 0.045     # past the hand's rim: over this the fingers' bones take up their share, so the rim moves as the arm's end does
WRIST_BLEND = 0.045  # and how far into the hand its wrist is shaped to meet the arm
ARM_REACH = 0.085   # metres at the hero's size: this close to an arm's middle is arm, for the side drawings
ARM_SHADOW = 0.03   # metres: how much wider than itself an arm hides the body behind it from a side drawing
GLANCE = 0.12       # a drawing looking at a surface no more squarely than this only glances off it
HEAD_FROM = 0.77    # of the body's height: above this is the head
ARM_FADE = 0.08     # metres at the hero's size: under the arm strip, the side drawings come back over this
INK_LINE = 9        # pixels: the outline's ink, which the colour fill starts inside of


def extra_args(p):
    p.add_argument("--hero", default=os.path.join(REPO_ROOT, "public", "assets", "hero", "hero_master.glb"))
    p.add_argument("--out", default=None, help="default public/assets/armour/set_<name>.glb")
    p.add_argument("--strict", action="store_true", help="fail the build if the report at the end finds anything wrong")
    p.add_argument("--bare-wrists", action="store_true",
                   help="the character has no wrist wraps hiding where the hands go on: join hand and arm as one surface")
    p.add_argument("--tris", type=int, default=18500,
                   help="triangles to thin the generated shape down to; with the hands on, this default lands under the asset check's 22,000")
    p.add_argument("--fit-skeleton", action="store_true",
                   help="a body with proportions of its own (docs/character-checks.md, 'A body of other proportions'): "
                        "find every joint on its shape, not only the arms, and write them to set_<name>.joints.json "
                        "for the game to move the skeleton's joints there")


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


def _slide(a, r, f):
    """`f` (np.maximum or np.minimum) over a square of side 2r+1 round each pixel."""
    out = a
    for ax in (0, 1):
        b = out.copy()
        for d in range(1, r + 1):
            b = f(b, np.roll(out, d, ax))
            b = f(b, np.roll(out, -d, ax))
        out = b
    return out


def drop_inner_ink(px, mask, top, r=5, dark=0.10, iterations=30):
    """The ink lines drawn inside a side drawing's outline, painted over with the colour beside them.

    From the side the legs overlap and the arm hangs over the hip, so the drawing has lines inside
    the body: the near leg's back edge against the far leg, the arm's edge, the hand. Projected onto
    the side of a leg or an arm they were dark streaks down it. A thin line is what a grey closing
    (brightest, then darkest, over 2r+1 pixels) lifts by more than `dark`; a dark area wider than
    that (the shorts) stays. The outline itself is left to the trim in bleed(), and the head (above
    `top`, a row) to the drawing: its lines are the face.
    """
    lum = px[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)
    ink = (_slide(_slide(lum, r, np.maximum), r, np.minimum) - lum > dark) & mask
    ink[:top] = False
    inner = mask.copy()
    for _ in range(12):
        inner &= np.roll(inner, 1, 0) & np.roll(inner, -1, 0) & np.roll(inner, 1, 1) & np.roll(inner, -1, 1)
    ink &= inner
    ink = _slide(ink.astype(np.float32), 1, np.maximum) > 0
    px = px.copy()
    filled = ~ink
    for _ in range(iterations):
        acc = np.zeros(px.shape[:2] + (3,), np.float32)
        cnt = np.zeros(px.shape[:2], np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(filled, (dy, dx), axis=(0, 1))
            acc += np.roll(px[..., :3], (dy, dx), axis=(0, 1)) * sh[..., None]
            cnt += sh
        grow = (~filled) & (cnt > 0)
        px[grow, :3] = acc[grow] / cnt[grow, None]
        filled |= grow
    return px, int(ink.sum())


def paint(body, name, raw_dir, height, bare_wrists=False, drawn_arm=None):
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
        if view in ("left", "right"):
            px, dropped = drop_inner_ink(px, mask, int(iy0 + (1 - HEAD_FROM) * (iy1 - iy0)))
            log(f"paint: {view} drawing, {dropped} pixels of ink inside the outline painted over")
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
    # `drawn_arm` is where the drawing's own arm is (a body of other proportions, --fit-skeleton);
    # without it, the old hero's arm. (On hero_base the old arm's strip ended at 38 cm, under the new
    # knee: the paint changed drawing there along a hard line, a dark bar across the side of each knee.)
    scale = height / 1.65
    arm_at = drawn_arm or {n: np.array(rig_for_mixamo.SIDE[n], np.float32) * scale for n in ("Arm", "ForeArm", "Hand", "HandEnd")}
    on_arm = np.zeros(len(co), bool)
    # Under the strip's foot the side drawings come back over a short stretch, not along a line.
    arm_fade = np.zeros(len(co), np.float32)
    for sign in (1.0, -1.0):
        at = [np.array(arm_at[n], np.float32) * np.array([sign, 1, 1], np.float32)
              for n in ("Arm", "ForeArm", "Hand", "HandEnd")]
        line = [at[0] + (at[1] - at[0]) * 0.25, at[1], at[2], at[3] + (at[3] - at[2])]  # the shoulder cap stays
        # Drawn from the side the arm may hang anywhere from its true foreshortened length to
        # straight down, so the strip runs from under the shoulder cap to where a straight arm ends.
        length = sum(float(np.linalg.norm(b - a)) for a, b in zip(line, line[1:]))
        top = at[0][2] - 0.05 * scale
        in_strip = (np.abs(co[:, 1] - at[0][1]) < ARM_REACH * scale) & (co[:, 2] < top)
        on_arm |= in_strip & (co[:, 2] > top - length)
        below = in_strip & (co[:, 2] <= top - length)
        arm_fade[below] = np.maximum(arm_fade[below], 1 - (top - length - co[below, 2]) / (ARM_FADE * scale))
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
            w *= 1 - np.clip(arm_fade, 0, 1)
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
    if bare_wrists:
        # A bare forearm runs into a hand that is painted plainly, in one skin colour. The drawn
        # forearm has shading and ink that would stop dead at the wrist, so over its last stretch
        # they ease out into the wrist's own colour, and the hand is tinted to that same colour.
        for sign in (1.0, -1.0):
            fore, hand = (np.array(arm_at[n], np.float32) * np.array([sign, 1, 1], np.float32)
                          for n in ("ForeArm", "Hand"))
            axis = (hand - fore) / np.linalg.norm(hand - fore)
            rel = point - hand
            along = rel @ axis
            on = np.linalg.norm(rel - np.outer(along, axis), axis=1) < 0.09 * scale
            wrist = on & (along > -WRIST_FADE * scale) & (along < BARE_CUT * scale)
            if wrist.sum() < 50:
                continue
            skin = np.median(out[wrist], axis=0)
            k = np.clip((along + WRIST_FADE * scale) / (WRIST_FADE * scale), 0, 1)
            k = (k * k * (3 - 2 * k))[:, None] * on[:, None]
            out = out * (1 - k) + skin * k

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


# Where the joints are, as shares of the height, on a body drawn with human proportions in the hero's A-pose
# (docs/character-checks.md, 'A body of other proportions'). Read off the corrected base sheet
# (public/assets/reference/hero_base/turnaround_drawn.png): x across from the middle, z up from the floor.
# Each is then moved to the middle of the body's own cross-section there.
BODY_JOINTS = {
    "Neck": (0.0, 0.815), "Head": (0.0, 0.862),
    "Shoulder": (0.025, 0.800), "Arm": (0.113, 0.778), "ForeArm": (0.181, 0.643), "Hand": (0.258, 0.511),
    "HandEnd": (0.296, 0.455),
    "Hip": (None, 0.500), "Knee": (None, 0.265), "Ankle": (None, 0.047),
}


def slice_centre(co, z, band, keep=None):
    """The middle (x, y) of the body's cross-section at height z, of the vertices `keep` allows."""
    sel = np.abs(co[:, 2] - z) < band
    if keep is not None:
        sel &= keep
    if sel.sum() < 6:
        return None
    s = co[sel]
    return np.array([(s[:, 0].min() + s[:, 0].max()) / 2, (s[:, 1].min() + s[:, 1].max()) / 2])


def fit_body_joints(body, height):
    """Every joint of the rig placed on this body: what fit_arm_joints does for the arms, for the whole body.

    The rig's table was measured on the old hero, whose legs were 70% of a person's: on a body of other
    proportions its hips and knees fall far from the body's own. The crotch is found on the shape (the
    lowest height at which the middle is filled); the hips are a little above it, the knee and ankle at a
    person's shares of the height; the arm's joints where the drawing has them. Each is centred in the
    body's own cross-section there.
    """
    co = coords(body)
    H = height
    band = 0.006 * H
    fitted = {}
    # The crotch: going up from the knees, the first height at which there is body in the middle.
    crotch = None
    for z in np.arange(0.30 * H, 0.65 * H, 0.002 * H):
        mid = (np.abs(co[:, 0]) < 0.012 * H) & (np.abs(co[:, 2] - z) < 0.003 * H)
        if mid.sum() >= 3:
            crotch = z
            break
    if crotch is None:
        raise SystemExit("rig: no crotch found on the shape")
    # The hip joints at a person's share of the height, as drawn: the generated shape fills in between the
    # thighs a little below the drawn crotch (0.42 of the height against 0.47 drawn on hero_base), so the
    # crotch found on it only says where the legs part.
    hip_joint = max(BODY_JOINTS["Hip"][1] * H, crotch + 0.040 * H)
    torso = np.abs(co[:, 0]) < 0.10 * H
    log(f"rig: crotch at {crotch / H:.3f} of the height, hip joints at {hip_joint / H:.3f}")

    def centre_of(z, keep):
        c = slice_centre(co, z, band, keep)
        return c if c is not None else np.array([0.0, 0.0])

    # The middle of the body: hips, spine, neck and head, centred front to back.
    hips_z = hip_joint + 0.015 * H
    neck_z = BODY_JOINTS["Neck"][1] * H
    head_z = BODY_JOINTS["Head"][1] * H
    for name, z in (("Hips", hips_z), ("Spine", hips_z + 0.20 * (neck_z - hips_z)),
                    ("Spine1", hips_z + 0.44 * (neck_z - hips_z)), ("Spine2", hips_z + 0.68 * (neck_z - hips_z)),
                    ("Neck", neck_z), ("Head", head_z)):
        keep = torso if name not in ("Neck", "Head") else np.abs(co[:, 0]) < 0.05 * H
        fitted[(None, name)] = Vector((0.0, centre_of(z, keep)[1], z))
    # The head turns on the top of the neck, not in the middle of the face, which pulls its slice forward.
    fitted[(None, "Head")].y = fitted[(None, "Neck")].y
    fitted[(None, "HeadTop_End")] = Vector((0.0, fitted[(None, "Head")].y, co[:, 2].max()))

    for side, sign in (("Left", 1.0), ("Right", -1.0)):
        this_side = co[:, 0] * sign > 0.004 * H
        # The legs: each in its own half, below the crotch.
        leg = this_side & (np.abs(co[:, 0]) < 0.16 * H)
        knee_z, ankle_z = BODY_JOINTS["Knee"][1] * H, BODY_JOINTS["Ankle"][1] * H
        thigh = centre_of(crotch - 0.03 * H, leg)
        fitted[(side, "UpLeg")] = Vector((thigh[0], thigh[1], hip_joint))
        k = centre_of(knee_z, leg)
        fitted[(side, "Leg")] = Vector((k[0], k[1], knee_z))
        a = centre_of(ankle_z + 0.02 * H, leg)
        fitted[(side, "Foot")] = Vector((a[0], a[1], ankle_z))
        foot = leg & (co[:, 2] < 0.03 * H)
        tip_y = co[foot, 1].min()  # the front of the foot (forward is -y here, as in the rig's table)
        fitted[(side, "ToeBase")] = Vector((a[0], a[1] + 0.62 * (tip_y - a[1]), 0.016 * H))
        fitted[(side, "Toe_End")] = Vector((a[0], tip_y, 0.016 * H))
        # The arms: where the drawing has the joints, then centred across the arm (fit_arm_joints).
        sh = BODY_JOINTS["Shoulder"]
        fitted[(side, "Shoulder")] = Vector((sign * sh[0] * H, fitted[(None, "Neck")].y, sh[1] * H))
        for name in ("Arm", "ForeArm", "Hand", "HandEnd"):
            x, z = BODY_JOINTS[name]
            ring = this_side & (np.abs(co[:, 0] - sign * x * H) < 0.03 * H)
            c = slice_centre(co, z * H, band, ring)
            fitted[(side, name)] = Vector((sign * x * H, c[1] if c is not None else 0.0, z * H))
    for (side, name), p in sorted(fitted.items(), key=lambda kv: (kv[0][0] or "", kv[1].z)):
        log(f"rig: {side or ''}{name} at {p.x:+.3f} {p.y:+.3f} {p.z:.3f} ({p.z / H:.3f} of the height)")
    return fitted


def write_joints(rig, body, path):
    """The fitted rig's joints, after the arms are straightened, in the body's own space as the game reads it
    (glTF: y up, z toward the front)."""
    to_body = body.matrix_world.inverted() @ rig.matrix_world
    joints = {}
    for b in rig.data.bones:
        if b.name.endswith("HandIndex1"):  # the rig's marker at the end of the hand; the hero's is a finger joint
            continue
        p = to_body @ b.head_local
        joints[b.name.replace(P_PREFIX, "")] = [round(p.x, 5), round(p.z, 5), round(-p.y, 5)]
    with open(path, "w") as f:
        json.dump({"joints": joints, "note": "build_tier.py --fit-skeleton: where each bone's joint is, in the body's space"}, f, indent=1)
    log(f"joints -> {path}")


P_PREFIX = "mixamorig:"


def refit_skeleton(hero_arm, hero_mesh, rig):
    """Move the hero's skeleton onto the fitted rig's joints, as the game does from set_<name>.joints.json.

    Each bone is moved whole (head and tail together), so it keeps the direction and roll it had: the clips
    turn bones in their own frames, and those must not change. A bone the rig has not got (the fingers)
    moves with its parent. The hero's hands, which the body takes as its own, move with their wrists.
    """
    world = {b.name: rig.matrix_world @ b.head_local for b in rig.data.bones if not b.name.endswith("HandIndex1")}
    to_arm = hero_arm.matrix_world.inverted()
    old_wrist = {s: hero_arm.matrix_world @ hero_arm.data.bones[f"{P_PREFIX}{s}Hand"].head_local for s in ("Left", "Right")}
    activate(hero_arm)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = hero_arm.data.edit_bones
    for b in eb:
        b.use_connect = False
    moved = {}

    def place(b):
        if b.name in world:
            d = to_arm @ world[b.name] - b.head
        else:
            d = moved.get(b.parent.name, Vector()) if b.parent else Vector()
        moved[b.name] = d.copy()
        b.head += d
        b.tail += d
        for c in b.children:
            place(c)

    for root in [b for b in eb if b.parent is None]:
        place(root)
    bpy.ops.object.mode_set(mode="OBJECT")
    new_wrist = {s: hero_arm.matrix_world @ hero_arm.data.bones[f"{P_PREFIX}{s}Hand"].head_local for s in ("Left", "Right")}
    # The hands are pieces of their own past the old wrists: carry each out to its new wrist.
    co = coords(hero_mesh)
    for s, sign in (("Left", 1.0), ("Right", -1.0)):
        past = co[:, 0] * sign > abs(old_wrist[s].x) + 0.004
        co[past] += np.array(new_wrist[s] - old_wrist[s])
    hero_mesh.data.vertices.foreach_set("co", co.ravel())
    hero_mesh.data.update()
    d = new_wrist["Left"] - old_wrist["Left"]
    log(f"skeleton: moved onto this body's joints; the left wrist {d.x:+.3f} {d.y:+.3f} {d.z:+.3f} m, and the hands with it")


def build_fitted_armature(body, scale, whole=None):
    fitted = whole if whole is not None else fit_arm_joints(body, scale)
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


def match_rims(px, hands, uv, skin, rim_x, scale):
    """Bring the hands' painting to exactly the arm's colour at their rims, easing off into their own.

    One tint for a whole hand leaves its first few millimetres a shade off the arm, and at a join
    a shade is a line. So each texel of a hand is taken by how far along the hand it lies.
    """
    me = hands.data
    h, w = px.shape[:2]
    me.calc_loop_triangles()
    tri_loops = np.empty(len(me.loop_triangles) * 3, np.int32)
    tri_verts = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("loops", tri_loops)
    me.loop_triangles.foreach_get("vertices", tri_verts)
    along_v = np.abs(coords(hands)[:, 0]) - rim_x
    reach = RIM_MATCH * scale
    rows, cols, along = [], [], []
    for lt, vt in zip(tri_loops.reshape(-1, 3), tri_verts.reshape(-1, 3)):
        if along_v[vt].min() > reach:
            continue
        (ax, ay), (bx, by), (cx, cy) = uv[lt] * np.array([w, h], np.float32)
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9:
            continue
        x0, x1 = max(int(min(ax, bx, cx) - 1), 0), min(int(max(ax, bx, cx) + 1), w - 1)
        y0, y1 = max(int(min(ay, by, cy) - 1), 0), min(int(max(ay, by, cy) + 1), h - 1)
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        la = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d
        lb = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d
        lc = 1 - la - lb
        slack = 1.5 / max(abs(d) ** 0.5, 1.0)
        inside = (la >= -slack) & (lb >= -slack) & (lc >= -slack)
        if not inside.any():
            continue
        rows.append(gy[inside].astype(np.int32))
        cols.append(gx[inside].astype(np.int32))
        along.append(np.clip(la[inside], 0, 1) * along_v[vt[0]] + np.clip(lb[inside], 0, 1) * along_v[vt[1]] + np.clip(lc[inside], 0, 1) * along_v[vt[2]])
    if not rows:
        return False
    rows, cols, along = np.concatenate(rows), np.concatenate(cols), np.concatenate(along)
    at_rim = along < 0.006 * scale
    if at_rim.sum() < 20:
        return False
    rim_colour = np.median(px[rows[at_rim], cols[at_rim], :3], axis=0)
    k = np.clip(along / reach, 0, 1)
    k = 1.0 - k * k * (3 - 2 * k)
    gain = 1.0 + (skin / np.maximum(rim_colour, 1e-3) - 1.0)[None, :] * k[:, None]
    # a texel on two triangles is written twice with nearly the same gain; taking it from the
    # untouched copy keeps that from compounding
    before = px[rows, cols, :3].copy()
    px[rows, cols, :3] = np.clip(before * gain, 0, 1)
    return True


def paint_hands(body, hands, hero_mesh, skin, near_wrist=None, rim_x=None, scale=1.0):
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
            if near_wrist is not None:  # match at the wrist, where the hand meets the arm
                loop_vert = np.empty(len(hands.data.loops), np.int32)
                hands.data.loops.foreach_get("vertex_index", loop_vert)
                at_wrist = np.abs(coords(hands)[loop_vert, 0]) < near_wrist
                if at_wrist.sum() >= 12:
                    own = own[at_wrist]
            tint = np.clip(skin / np.maximum(np.median(own, axis=0), 1e-3), 0.5, 1.6)
            patch = np.clip(patch * tint, 0, 1)
            note += f", tinted to this body's skin {tuple(int(c * 255) for c in skin)}"
        px[y0:y0 + ny, x0:x0 + nx, :3] = patch
        uv = np.empty_like(huv)
        uv[:, 0] = (x0 + (huv[:, 0] - u0) / (u1 - u0) * nx) / w
        uv[:, 1] = (y0 + (huv[:, 1] - v0) / (v1 - v0) * ny) / h
        if rim_x is not None and skin is not None and match_rims(px, hands, uv, skin, rim_x, scale):
            note += ", and matched to the arm's colour exactly at the rims"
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


def open_rings(bm, sign, x_at):
    """The open edge loops lying in the plane x = sign * x_at, longest first."""
    left = {e for e in bm.edges if len(e.link_faces) == 1 and all(abs(v.co.x * sign - x_at) < 2e-4 for v in e.verts)}
    rings = []
    while left:
        ring, stack = [], [left.pop()]
        while stack:
            cur = stack.pop()
            ring.append(cur)
            for v in cur.verts:
                for other in v.link_edges:
                    if other in left:
                        left.remove(other)
                        stack.append(other)
        rings.append(ring)
    rings.sort(key=lambda r: sum(e.calc_length() for e in r), reverse=True)
    return rings


def outline(ring, centre):
    """A ring's radius about `centre` (in the y-z plane) by angle, for np.interp."""
    pts = np.array([(v.co.y, v.co.z) for e in ring for v in e.verts]) - centre
    ang = np.arctan2(pts[:, 1], pts[:, 0])
    rad = np.hypot(pts[:, 0], pts[:, 1])
    order = np.argsort(ang)
    ang, rad = ang[order], rad[order]
    return np.concatenate([ang - 2 * np.pi, ang, ang + 2 * np.pi]), np.concatenate([rad, rad, rad])


def natural_wrists(hb, scale):
    """Give the hero's hands back the wrists they were modelled with.

    When the hands were put on the hero, their wrist ends were widened to the hero's arm, to
    close the join under its wrist wraps (hands._shape). On a bare arm that widening is the
    club at the end of the forearm: a wrist as thick as the arm with a slim hand after it. The
    same easing is run backwards here, so the wrist is the narrow place it is on a real hand.
    """
    verts, faces, sets = hand_graft._load()
    wrist, fingers, palm, thumb, length = hand_graft._source_frame(verts, faces, sets)
    size = hand_graft.LENGTH * scale / length
    cap = {i for f, st in zip(faces, sets) if st == hand_graft.WRIST_SETS[1] for i in f}
    own_thick = max(abs((verts[i] - wrist).dot(palm)) for i in cap) * size * hand_graft.THICKEN
    own_wide = max(abs((verts[i] - wrist).dot(thumb)) for i in cap) * size * hand_graft.WIDEN
    for sign in (1.0, -1.0):
        side = [v for v in hb.verts if v.co.x * sign > 0]
        start = min(v.co.x * sign for v in side)
        end = [v for v in side if v.co.x * sign < start + 0.002]
        cy = sum(v.co.y for v in end) / len(end)
        cz = sum(v.co.z for v in end) / len(end)
        now_wide = max(abs(v.co.y - cy) for v in end)
        now_thick = max(abs(v.co.z - cz) for v in end)
        for v in side:
            t = max(0.0, 1.0 - (v.co.x * sign - start) / size / hand_graft.FLARE_LENGTH)
            if t <= 0:
                continue
            t = t * t * (3 - 2 * t)
            v.co.y = cy + (v.co.y - cy) * own_wide / (own_wide + (now_wide - own_wide) * t)
            v.co.z = cz + (v.co.z - cz) * own_thick / (own_thick + (now_thick - own_thick) * t)
        log(f"wrist {'left' if sign > 0 else 'right'}: the hand's wrist end was widened to {now_wide * 200:.1f} cm front to back by "
            f"{now_thick * 200:.1f} thick for the hero's arm; as modelled it is {own_wide * 200:.1f} by {own_thick * 200:.1f}")


def palm_sizes(hands, hero_arm, scale):
    """How wide and how thick each hand's palm is, by side: the measure a wrist is cut to."""
    co = coords(hands)
    out = {}
    for side, sign in (("Left", 1.0), ("Right", -1.0)):
        at = {n: hero_arm.matrix_world @ hero_arm.data.bones[f"mixamorig:{side}Hand{n}"].head_local for n in ("", "Index1", "Pinky1")}
        lo, hi = sorted((at["Index1"].y, at["Pinky1"].y))
        wide = (hi - lo) + 0.02 * scale  # between the outer knuckles, and half a finger past each
        # the palm's middle stretch, between the wrist and the knuckles, clear of the thumb
        x0 = abs(at[""].x) + 0.4 * (abs(at["Index1"].x) - abs(at[""].x))
        x1 = abs(at[""].x) + 0.8 * (abs(at["Index1"].x) - abs(at[""].x))
        # ... and on the little finger's side of it: the ball of the thumb is not the palm's thickness
        far = at["Pinky1"].y
        half = (at["Index1"].y + far) / 2
        y0, y1 = sorted((half, far))
        mid = co[(co[:, 0] * sign > x0) & (co[:, 0] * sign < x1) & (co[:, 1] > y0) & (co[:, 1] < y1)]
        out[sign] = (wide, float(np.ptp(mid[:, 2])) if len(mid) > 8 else 0.035 * scale)
    return out


def open_hands_to_arms(hands, body, cut_x, scale, palm):
    """Cut the hero's hands open at the wrist and shape their rims to this body's arms.

    A hand comes as a closed piece whose stub sits inside the arm's open end. Under a wrist wrap
    that never shows. On a bare arm it does: two surfaces that only overlap, a step where their
    outlines differ, and an ink line round each. So the stub is cut off just past the arm's end,
    and both are shaped to one wrist: the forearm slimming and coming over to it along its
    last stretch, the hand over its first. bridge_wrists() then closes the gap between the two.
    `palm` gives each hand's palm, by side, as (width, thickness).
    Returns the colour of the arm at its end, for the hand to be tinted to.
    """
    gap, blend = WRIST_GAP * scale, WRIST_BLEND * scale
    arm = bmesh.new()
    arm.from_mesh(body.data)
    hb = bmesh.new()
    hb.from_mesh(hands.data)
    # The hero's file keeps the back of a hand and its palm as two skins that only touch, because
    # they are painted apart. Stitched, a hand cuts open to one rim and not two half ones.
    bmesh.ops.remove_doubles(hb, verts=hb.verts, dist=1e-5)
    natural_wrists(hb, scale)
    ring_verts = []
    for sign in (1.0, -1.0):
        rings = open_rings(arm, sign, cut_x)
        if not rings:
            raise SystemExit("the arm has no open end at the wrist to join a hand to")
        arm_ring = rings[0]
        ring_verts += [v.index for e in arm_ring for v in e.verts]
        centre = np.array([(v.co.y, v.co.z) for e in arm_ring for v in e.verts]).mean(axis=0)
        side = [v for v in hb.verts if v.co.x * sign > 0]
        inside = set(side)
        geom = side + [e for e in hb.edges if e.verts[0] in inside and e.verts[1] in inside]
        geom += [f for f in hb.faces if all(v in inside for v in f.verts)]
        bmesh.ops.bisect_plane(hb, geom=geom, dist=1e-5, plane_co=Vector(((cut_x + gap) * sign, 0, 0)),
                               plane_no=Vector((sign, 0, 0)), clear_inner=True, clear_outer=False)
        rims = open_rings(hb, sign, cut_x + gap)
        if len(rims) != 1:
            raise SystemExit(f"the hand opened to {len(rims)} rims at the wrist, not one")

        def ease(v):
            along = v.co.x * sign - (cut_x + gap)
            if along < -1e-4 or along > blend:
                return 0.0
            t = 1.0 - max(along, 0.0) / blend
            return t * t * (3.0 - 2.0 * t)

        def wide_thick(ring):
            pts = np.array([(v.co.y, v.co.z) for e in ring for v in e.verts])
            return f"{np.ptp(pts[:, 0]) * 100:.1f} cm front to back by {np.ptp(pts[:, 1]) * 100:.1f} thick"

        drawn = (wide_thick(arm_ring), wide_thick(rims[0]))
        # The wrist is sized from the palm it leads into: a little narrower than the palm is wide,
        # and oval, wider than it is thick. Neither thing that meets here has a wrist of its own
        # worth keeping: the drawn forearm is a round tube to its end, and the modelled hand
        # ends in a round stub narrower than its own fingers.
        palm_wide, palm_thick = palm[sign]
        half_wide = WRIST_OF_PALM * palm_wide / 2
        half_thick = max(WRIST_THICK_OF_PALM * palm_thick, WRIST_OVAL * WRIST_OF_PALM * palm_wide) / 2

        def oval(ang):
            return half_wide * half_thick / np.hypot(half_thick * np.cos(ang), half_wide * np.sin(ang))

        # The hand stays where its bones are, and it is the forearm that comes over to it: the
        # arm a body is drawn with rarely runs exactly down the hero's, and a hand pulled sideways
        # onto the arm no longer sits on its own fingers' joints.
        hand_mid = np.array([(v.co.y, v.co.z) for e in rims[0] for v in e.verts]).mean(axis=0)
        rim_ang, rim_rad = outline(rims[0], hand_mid)
        arm_ang, arm_rad = outline(arm_ring, centre)
        for v in hb.verts:
            t = ease(v)
            if t <= 0:
                continue
            dy, dz = v.co.y - hand_mid[0], v.co.z - hand_mid[1]
            ang = np.arctan2(dz, dy)
            grow = 1.0 + (float(np.clip(oval(ang) / max(np.interp(ang, rim_ang, rim_rad), 1e-5), 0.5, 2.0)) - 1.0) * t
            v.co.y, v.co.z = hand_mid[0] + dy * grow, hand_mid[1] + dz * grow
        taper = ARM_TAPER * scale
        for v in arm.verts:
            back = cut_x - v.co.x * sign
            if back < -1e-4 or back > taper:
                continue
            t = 1.0 - max(back, 0.0) / taper
            t = t * t * (3.0 - 2.0 * t)
            dy, dz = v.co.y - centre[0], v.co.z - centre[1]
            ang = np.arctan2(dz, dy)
            grow = 1.0 + (float(np.clip(oval(ang) / max(np.interp(ang, arm_ang, arm_rad), 1e-5), 0.4, 1.6)) - 1.0) * t
            mid = centre + (hand_mid - centre) * t
            v.co.y, v.co.z = mid[0] + dy * grow, mid[1] + dz * grow
        log(f"wrist {'left' if sign > 0 else 'right'}: the palm is {palm_wide * 100:.1f} cm wide by {palm_thick * 100:.1f} thick; "
            f"as drawn the arm ended {drawn[0]}, {np.linalg.norm(hand_mid - centre) * 100:.1f} cm off the hand's line; "
            f"shaped, the arm ends {wide_thick(arm_ring)} and the hand begins {wide_thick(rims[0])}")
    hb.to_mesh(hands.data)
    hb.free()
    arm.to_mesh(body.data)
    arm.free()
    hands.data.update()
    body.data.update()

    # the arm's colour where it ends
    me = body.data
    px = image_pixels(atlas_of(body))
    h, w = px.shape[:2]
    loop_vert = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", loop_vert)
    uv = loop_uvs(body)[np.isin(loop_vert, ring_verts)]
    rgb = px[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1), :3]
    return np.median(rgb, axis=0)


def bridge_wrists(body, wrist_x, cut_x, scale):
    """Close the stretch between each arm's end and its hand's rim, making them one surface.

    One surface has to move as one too. The arm was skinned by itself and the hand came with its
    own weights, so across the join the two followed the bones differently and pulled apart as
    soon as the wrist or the thumb moved. The wrist is given one rule for both: the skin passes
    from the forearm's bone to the hand's over a stretch round the joint, by where it is along
    the arm, and the fingers' bones only take up their share a little way past the hand's rim.
    """
    gap = WRIST_GAP * scale
    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    deform = bm.verts.layers.deform.verify()
    made = 0
    rim = cut_x + gap
    bend_from, bend_len = wrist_x - WRIST_BEND[0] * scale, (WRIST_BEND[0] + WRIST_BEND[1]) * scale
    for side, sign in (("Left", 1.0), ("Right", -1.0)):
        fore = body.vertex_groups[f"mixamorig:{side}ForeArm"].index
        hand = body.vertex_groups[f"mixamorig:{side}Hand"].index
        for v in bm.verts:
            along = v.co.x * sign
            if along < bend_from or along > rim + RIM_FADE * scale:
                continue
            t = min(max((along - bend_from) / bend_len, 0.0), 1.0)
            to_hand = t * t * (3.0 - 2.0 * t)
            dv = v[deform]
            fingers = {}
            if along >= rim - 1e-4:  # the hand: its fingers' bones fade in from the rim
                f = min(max((along - rim) / (RIM_FADE * scale), 0.0), 1.0)
                f = f * f * (3.0 - 2.0 * f)
                fingers = {g: w * f for g, w in dv.items() if g not in (fore, hand) and w * f > 1e-4}
            rest = max(1.0 - sum(fingers.values()), 0.0)
            dv.clear()
            for g, w in fingers.items():
                dv[g] = w
            if rest * to_hand > 1e-4:
                dv[hand] = rest * to_hand
            if rest * (1.0 - to_hand) > 1e-4:
                dv[fore] = rest * (1.0 - to_hand)
    for sign in (1.0, -1.0):
        arm_rings, rims = open_rings(bm, sign, cut_x), open_rings(bm, sign, cut_x + gap)
        if not arm_rings or len(rims) != 1:
            raise SystemExit("no open arm end and single hand rim to bridge at the wrist")
        arm_verts = {v for e in arm_rings[0] for v in e.verts}
        new = bmesh.ops.bridge_loops(bm, edges=arm_rings[0] + rims[0])["faces"]
        fresh = set(new)
        for f in new:
            # The new strip takes the arm's colour at its end; the hand's own painting starts at
            # its rim. Both ends of an arm edge are read from the one old face on that edge: read
            # from different faces they can come from different patches of the texture, and the
            # new face would stretch across everything painted between the two.
            on_arm = [l for l in f.loops if l.vert in arm_verts]
            old = None
            if len(on_arm) >= 2:
                old = next((g for g in on_arm[0].vert.link_faces
                            if g not in fresh and all(l.vert in g.verts for l in on_arm)), None)
            for l in on_arm:
                src = next((o for o in l.vert.link_loops if (o.face is old if old else o.face not in fresh)), None)
                if src is not None:
                    l[uv].uv = src[uv].uv
            for l in f.loops:
                if l.vert not in arm_verts and on_arm:
                    l[uv].uv = min(on_arm, key=lambda o: (o.vert.co - l.vert.co).length)[uv].uv
            f.smooth = True
            f.material_index = 0
        made += len(new)
    # Arm, new strip and hand are one closed skin now, so which way is out is the same question for all of it.
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    return made


def swap_hands(body, hero_mesh, hero_arm, scale, bare_wrists=False):
    wrist = hero_arm.matrix_world @ hero_arm.data.bones["mixamorig:LeftHand"].head_local
    wrist_x = abs(wrist.x)
    skin = drawn_skin(body, wrist_x)
    cut_x = wrist_x + (BARE_CUT if bare_wrists else CUT) * scale
    co = coords(body)
    thick = []
    for off in (-0.04, -0.02, 0.0, BARE_CUT, 0.03, CUT):
        ring = co[np.abs(co[:, 0] - (wrist_x + off * scale)) < 0.006]
        if len(ring):
            thick.append(f"{off * 100:+.1f} cm: {np.ptp(ring[:, 1]) * 100:.1f} x {np.ptp(ring[:, 2]) * 100:.1f}")
    log(f"arm: front-to-back x top-to-bottom, in cm, along the left arm from the wrist joint: {'; '.join(thick)}")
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
    near_wrist = None
    if bare_wrists:
        # the hand is tinted to the arm's colour where the two meet, read off the hand's own wrist
        skin = open_hands_to_arms(hands, body, cut_x, scale, palm_sizes(hands, hero_arm, scale))
        near_wrist = cut_x + (WRIST_GAP + 0.025) * scale
    note = paint_hands(body, hands, hero_mesh, skin, near_wrist,
                       rim_x=cut_x + WRIST_GAP * scale if bare_wrists else None, scale=scale)
    hands.data.materials.clear()
    hands.data.materials.append(body.data.materials[0])
    added = len(hands.data.vertices)
    activate(body)
    hands.select_set(True)
    bpy.ops.object.join()
    joined = f", joined to the bare arms by {bridge_wrists(body, wrist_x, cut_x, scale)} new faces" if bare_wrists else ""
    log(f"hands: cut {before - (len(body.data.vertices) - added)} vertices of fused hand off at x={cut_x:.3f}, "
        f"added the hero's hands ({added} vertices{joined}) with {note}")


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


# ----- 5. the report -----

TRIANGLE_BUDGET = 22000  # the asset check's, for a character
STEP_LIMIT = 0.18         # an arm's size may change by this much from one centimetre to the next, and no more.
                         # (The clean hero's tapered forearm measures 10 to 13%; a wrist that steps in is 30% and up.)
SKIN_LIMIT = 0.5         # two joined vertices may differ by this much in which bones they follow
COLOUR_LIMIT = 6         # levels out of 255: the painting may step by this much across a join


def body_report(body, hero_arm, scale, bare_wrists, path):
    """Measure the finished body, and say plainly what is wrong with it.

    Every one of these was first found by eye in the game, some after several tries: a hand that
    was a separate piece, a wrist as thick as the forearm, two wrists in a row, a join that pulled
    apart when the thumb moved, a band of the wrong colour. Each has a number, so each is measured
    here, on every body, every time one is built. What a number cannot say (does it look right
    moving, lit and inked) is what the lab is for: ?lab in the game.
    """
    me = body.data
    co = coords(body)
    checks = []

    def check(name, ok, found, wanted):
        checks.append({"check": name, "ok": bool(ok), "found": found, "wanted": wanted})
        log(f"report: {'ok  ' if ok else 'FAIL'} {name}: {found} (wanted {wanted})")

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    pieces = islands(bm)
    open_edges = sum(1 for e in bm.edges if len(e.link_faces) == 1)
    if bare_wrists:
        check("one closed skin", len(pieces) == 1 and open_edges == 0, f"{len(pieces)} piece(s), {open_edges} open edges", "1 piece, 0 open edges")
    else:
        check("pieces", len(pieces) <= 3, f"{len(pieces)} piece(s), {open_edges} open edges", "the body and two hands at most")
    tris = tri_count(body)
    check("triangles", tris <= TRIANGLE_BUDGET, f"{tris:,}", f"{TRIANGLE_BUDGET:,} or fewer")
    unweighted = sum(1 for v in me.vertices if not any(g.weight > 1e-4 for g in v.groups))
    most = max(sum(1 for g in v.groups if g.weight > 1e-4) for v in me.vertices)
    check("skinning", unweighted == 0 and most <= 4, f"{unweighted} vertices follow no bone, {most} bones at most on one", "0, and 4 at most")

    def at(side, bone):
        return hero_arm.matrix_world @ hero_arm.data.bones[f"mixamorig:{side}{bone}"].head_local

    def ring(sign, x):
        """Front to back and top to bottom, in cm, of the arm's slice at x."""
        sl = co[np.abs(co[:, 0] * sign - x) < 0.011 * scale]
        return (float(np.ptp(sl[:, 1])) * 100, float(np.ptp(sl[:, 2])) * 100) if len(sl) >= 6 else None

    deform = bm.verts.layers.deform.verify()
    arms = {}
    for side, sign in (("Left", 1.0), ("Right", -1.0)):
        elbow, wrist, knuckle = (abs(at(side, b).x) for b in ("ForeArm", "Hand", "HandIndex1"))
        join = wrist + (BARE_CUT if bare_wrists else CUT) * scale
        places = {"forearm": (elbow + wrist) / 2, "wrist": join, "palm": wrist + 0.6 * (knuckle - wrist)}
        sizes = {k: ring(sign, x) for k, x in places.items()}
        arms[side] = sizes
        if not all(sizes.values()):
            check(f"{side.lower()} arm", False, "could not be measured", "a forearm, a wrist and a palm")
            continue
        said = "; ".join(f"{k} {v[0]:.1f} x {v[1]:.1f}" for k, v in sizes.items())
        if bare_wrists:
            narrowest = sizes["wrist"][0] <= sizes["forearm"][0] * 1.02 and sizes["wrist"][1] <= sizes["forearm"][1] * 1.02
            check(f"{side.lower()} wrist is narrower than the forearm", narrowest, said + " cm", "the wrist the smaller, both ways")
            # no ledge: the arm's size along its length, a centimetre at a time, from past the elbow to past the join
            run = [ring(sign, x) for x in np.arange(elbow + 0.03 * scale, join + 0.03 * scale, 0.01)]
            run = [(r[0] + r[1]) / 2 for r in run if r]
            steps = [abs(b - a) / a for a, b in zip(run, run[1:])]
            worst = max(steps) if steps else 1.0
            check(f"{side.lower()} forearm to hand has no ledge", worst <= STEP_LIMIT, f"largest change {worst * 100:.0f}% in a centimetre", f"{STEP_LIMIT * 100:.0f}% or less")
            # one skin moves as one: across the join, neighbours follow nearly the same bones
            worst_skin = 0.0
            for e in bm.edges:
                a, b = e.verts
                if not all(join - 0.03 * scale < v.co.x * sign < join + 0.04 * scale for v in (a, b)):
                    continue
                wa, wb = dict(a[deform].items()), dict(b[deform].items())
                worst_skin = max(worst_skin, sum(abs(wa.get(g, 0.0) - wb.get(g, 0.0)) for g in set(wa) | set(wb)) / 2)
            check(f"{side.lower()} wrist moves as one", worst_skin <= SKIN_LIMIT, f"neighbours differ by up to {worst_skin:.2f} in the bones they follow", f"{SKIN_LIMIT} or less")
        else:
            log(f"report: note {side.lower()} arm, under its wrap: {said} cm")
    if bare_wrists and len(arms) == 2 and all(all(v.values()) for v in arms.values()):
        lw, rw = arms["Left"]["wrist"], arms["Right"]["wrist"]
        apart = max(abs(lw[0] - rw[0]) / lw[0], abs(lw[1] - rw[1]) / lw[1])
        check("the two wrists match", apart <= 0.1, f"left {lw[0]:.1f} x {lw[1]:.1f}, right {rw[0]:.1f} x {rw[1]:.1f} cm", "within a tenth of each other")
    bm.free()

    if bare_wrists:
        # the painting either side of the join
        px = image_pixels(atlas_of(body))
        h, w = px.shape[:2]
        loop_vert = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get("vertex_index", loop_vert)
        uv = loop_uvs(body)
        along = np.abs(co[loop_vert, 0])
        join = abs(at("Left", "Hand").x) + BARE_CUT * scale
        hand_side = uv[:, 1] >= BODY_ROWS

        def tone(mask):
            c = px[np.clip((uv[mask, 1] * h).astype(int), 0, h - 1), np.clip((uv[mask, 0] * w).astype(int), 0, w - 1), :3]
            return np.median(c, axis=0) * 255 if mask.sum() >= 12 else None

        arm_tone = tone(~hand_side & (along > join - 0.012 * scale) & (along <= join + 1e-4))
        hand_tone = tone(hand_side & (along >= join + WRIST_GAP * scale - 1e-4) & (along < join + (WRIST_GAP + 0.008) * scale))
        if arm_tone is None or hand_tone is None:
            check("colour across the wrist", False, "could not be measured", f"within {COLOUR_LIMIT} levels")
        else:
            step = float(np.abs(arm_tone - hand_tone).max())
            check("colour across the wrist", step <= COLOUR_LIMIT,
                  f"arm {tuple(int(c) for c in arm_tone)}, hand {tuple(int(c) for c in hand_tone)}: {step:.0f} levels apart", f"{COLOUR_LIMIT} or fewer")

    failed = [c["check"] for c in checks if not c["ok"]]
    ensure_dir(os.path.dirname(path))
    with open(path, "w") as f:
        json.dump({"body": body.name, "bare_wrists": bare_wrists, "failed": failed, "checks": checks}, f, indent=2)
    log(f"report: {len(checks) - len(failed)} of {len(checks)} checks pass" + (f"; FAILED: {', '.join(failed)}" if failed else "") + f" -> {path}")
    return failed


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
    # A body drawn with its own proportions has its arm where BODY_JOINTS says (shares of its height).
    drawn_arm = ({n: np.array([BODY_JOINTS[n][0] * height, 0.0, BODY_JOINTS[n][1] * height], np.float32)
                  for n in ("Arm", "ForeArm", "Hand", "HandEnd")} if args.fit_skeleton else None)
    paint(body, name, raw, height, args.bare_wrists, drawn_arm)

    # Rig it as the hero was rigged, in the pose it was drawn in, and straighten the arms.
    whole = fit_body_joints(body, height) if args.fit_skeleton else None
    rig = build_fitted_armature(body, height / 1.65, whole)
    skin(body, rig)
    straighten_arms_to_t_pose(body, rig)
    if args.fit_skeleton:
        base = os.path.splitext(out)[0]
        write_joints(rig, body, base + ".joints.json")
        refit_skeleton(hero_arm, hero_mesh, rig)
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
    # The hands come out of the hero's file with the directions their surface faced there stored
    # on them. Reshaped and joined to another arm, those are wrong, and light would fall
    # differently either side of the wrist. Every direction is worked out afresh from the surface.
    had = body.data.has_custom_normals
    if had:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for edge in body.data.edges:
        edge.use_edge_sharp = False
    bpy.ops.object.shade_smooth()
    log(f"shading: {'stored surface directions cleared; ' if had else ''}every direction worked out from the joined surface")
    body.parent = hero_arm
    mod = body.modifiers.new("Armature", "ARMATURE")
    mod.object = hero_arm
    loose = sum(1 for v in body.data.vertices if not any(g.weight > 1e-4 for g in v.groups))
    log(f"bound to the hero's skeleton: {len(body.data.vertices)} vertices, {tri_count(body)} triangles, "
        f"{len(body.vertex_groups)} groups, {loose} vertices follow no bone, dropped groups {missing}")
    if loose > len(body.data.vertices) * 0.01:
        raise SystemExit("too many vertices follow no bone")
    failed = body_report(body, hero_arm, height / 1.65, args.bare_wrists,
                         os.path.join(args.project, "export", "previews", name, "report.json"))

    ensure_dir(os.path.dirname(out))
    activate(hero_arm)
    body.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True,
                              export_apply=False, export_animations=False,
                              export_image_format="JPEG", export_jpeg_quality=88)
    log(f"exported {out} ({os.path.getsize(out) / 1e6:.1f} MB)")
    if args.fit_skeleton:
        # For Mixamo: the body on the game's own skeleton, moved to its joints. Mixamo keeps a skeleton with its
        # bone names and fits every animation to it, so what it gives back is for this body and this skeleton
        # (docs/animation-pipeline.md, the third round). As rig_for_mixamo.py exports the hero's.
        fbx = os.path.join(raw, f"{name}_rigged_for_mixamo.fbx")
        bpy.ops.object.select_all(action="DESELECT")
        body.select_set(True)
        hero_arm.select_set(True)
        bpy.context.view_layer.objects.active = hero_arm
        bpy.ops.export_scene.fbx(
            filepath=fbx, use_selection=True, object_types={"MESH", "ARMATURE"},
            path_mode="COPY", embed_textures=True, apply_scale_options="FBX_SCALE_ALL",
            add_leaf_bones=False, bake_anim=False, use_armature_deform_only=False,
        )
        log(f"for Mixamo: {fbx} ({os.path.getsize(fbx) / 1e6:.1f} MB)")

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
    if failed and args.strict:
        raise SystemExit(f"the body was built and exported, but its report failed: {', '.join(failed)}")


if __name__ == "__main__":
    main()
