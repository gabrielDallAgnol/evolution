"""Paint things out of a character's concept views before they are turned into a body.

A tier's drawings show the shield and the tools where the character carries them. In the game
those are objects of their own, taken off the body and put back, so a body generated from the
drawings must not have them moulded on. This reads the four views and the list of edits in
tools/blender/tiers/<name>.json and writes cleaned copies to <project>/raw/<name>_<view>.png.

    blender -b --factory-startup --python-exit-code 1 --python tools/blender/clean_views.py -- --name scavenger

Edits, in image pixels with y down:
  white  the area becomes background (for a part that sticks out past the body)
  metal  grey metal in the area, and the ink around it, becomes background
  fill   the area is filled in from the body colours around it (for a part lying over the body)
  mirror the area is painted with what is at the same height on the other side of the line x = `about`
         (for a part lying over something that is the same on both sides, like a pack)
An area is a `rect` [x0, y0, x1, y1], an `ellipse` [cx, cy, rx, ry] or a `poly` [[x, y], ...].
"""
import json
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import REPO_ROOT, ensure_dir, log, parse_args  # noqa: E402

VIEWS = ("front", "back", "left", "right")


def load(path):
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1].copy()  # y down
    bpy.data.images.remove(img)
    return px


def save(px, path):
    h, w = px.shape[:2]
    img = bpy.data.images.new("out", w, h, alpha=False)
    img.pixels[:] = px[::-1].ravel()
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def silhouette(px):
    rgb = px[..., :3]
    return ~((rgb.min(axis=2) > 0.93) & (rgb.max(axis=2) - rgb.min(axis=2) < 0.06))


def area(edit, shape):
    h, w = shape
    yy, xx = np.mgrid[0:h, 0:w]
    if "rect" in edit:
        x0, y0, x1, y1 = edit["rect"]
        return (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)
    if "ellipse" in edit:
        cx, cy, rx, ry = edit["ellipse"]
        return ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1.0
    pts = edit["poly"]
    inside = np.zeros(shape, bool)
    for (xa, ya), (xb, yb) in zip(pts, pts[1:] + pts[:1]):
        if ya == yb:
            continue
        crosses = ((ya > yy) != (yb > yy)) & (xx < (xb - xa) * (yy - ya) / (yb - ya) + xa)
        inside ^= crosses
    return inside


def grow(mask, n):
    m = mask.copy()
    for _ in range(n):
        m |= np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)
    return m


def fill(px, mask):
    """Fill `mask` from the body colours around it, then smooth the filled area."""
    known = silhouette(px) & ~mask
    todo = mask.copy()
    rgb = px[..., :3]
    for _ in range(max(px.shape)):
        if not todo.any():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros(px.shape[:2], np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(known, (dy, dx), axis=(0, 1))
            acc += np.roll(rgb, (dy, dx), axis=(0, 1)) * sh[..., None]
            cnt += sh
        ready = todo & (cnt > 0)
        if not ready.any():
            break
        rgb[ready] = acc[ready] / cnt[ready, None]
        known |= ready
        todo &= ~ready
    # Smooth, taking colour only from the body: the background beside the area must not seep in.
    body = (silhouette(px) | mask).astype(np.float32)
    for _ in range(80):
        acc = np.zeros_like(rgb)
        cnt = np.zeros(px.shape[:2], np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(body, (dy, dx), axis=(0, 1))
            acc += np.roll(rgb, (dy, dx), axis=(0, 1)) * sh[..., None]
            cnt += sh
        ok = mask & (cnt > 0)
        rgb[ok] = acc[ok] / cnt[ok, None]


def despeckle(px, region):
    """What an erased part leaves behind is specks and bits of outline: drop pixels with mostly background around them."""
    around = grow(region, 8)
    for _ in range(3):
        solid = silhouette(px).astype(np.float32)
        near = sum(np.roll(solid, (dy, dx), axis=(0, 1)) for dy in range(-3, 4) for dx in range(-3, 4)) / 49.0
        px[around & (solid > 0) & (near < 0.5), :3] = 1.0


def apply(px, edit):
    region = area(edit, px.shape[:2])
    if edit["op"] == "white":
        px[region, :3] = 1.0
        despeckle(px, region)
    elif edit["op"] == "metal":
        rgb = px[..., :3]
        value, spread = rgb.max(axis=2), rgb.max(axis=2) - rgb.min(axis=2)
        metal = region & (spread < 0.16) & (value > 0.3)
        ink = (value < 0.38) & (spread < 0.2)
        gone = metal | (grow(metal, 4) & ink & grow(region, 4))
        px[gone, :3] = 1.0
        despeckle(px, region)
    elif edit["op"] == "mirror":
        ys, xs = np.nonzero(region)
        other = np.clip(np.round(2 * edit["about"] - xs).astype(int), 0, px.shape[1] - 1)
        px[ys, xs, :3] = px[ys, other, :3]
    elif edit["op"] == "fill":
        fill(px, region)
    else:
        raise SystemExit(f"unknown edit {edit['op']!r}")
    return int(region.sum())


def main():
    args = parse_args()
    spec_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tiers", f"{args.name}.json")
    with open(spec_path) as f:
        spec = json.load(f)
    out_dir = ensure_dir(os.path.join(args.project, "raw"))
    for view in VIEWS:
        px = load(os.path.join(REPO_ROOT, spec["views"], f"{view}.png"))
        for edit in spec["edits"].get(view, []):
            n = apply(px, edit)
            log(f"{view}: {edit['op']} over {n} pixels")
        px[..., 3] = 1.0
        out = os.path.join(out_dir, f"{args.name}_{view}.png")
        save(px, out)
        log(f"wrote {out}")


if __name__ == "__main__":
    main()
