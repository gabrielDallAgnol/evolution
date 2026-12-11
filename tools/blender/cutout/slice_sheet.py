"""Cut a part sheet into tightly cropped PNGs.

  blender -b --factory-startup --python tools/blender/cutout/slice_sheet.py -- \
      --sheet evolution-3d/art/hero_parts_front.png --out evolution-3d/art/parts_front

Parts are found by splitting the sheet into rows and then columns along empty gaps.
Sheets with real transparency use their alpha. Opaque white-background sheets fall back to
"white pixels connected to the crop border", so white inside a part (eyes, highlights) stays.
Writes <out>/r<row>c<col>.png and <out>/parts.json (bbox of each part in sheet pixels, y down).
"""
import argparse
import json
import os
import sys

import bpy
import numpy as np


def bands(profile, min_gap=12, min_size=24):
    on = profile > 0
    out, start, gap = [], None, 0
    for i, v in enumerate(on):
        if v:
            if start is None:
                start = i
            gap = 0
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                if i - gap - start + 1 >= min_size:
                    out.append((start, i - gap + 1))
                start, gap = None, 0
    if start is not None:
        out.append((start, len(on) - gap))
    return out


def flood_background(white):
    """White pixels 4-connected to the border."""
    bg = np.zeros_like(white)
    bg[0, :], bg[-1, :], bg[:, 0], bg[:, -1] = white[0, :], white[-1, :], white[:, 0], white[:, -1]
    while True:
        grown = bg.copy()
        grown[1:, :] |= bg[:-1, :]
        grown[:-1, :] |= bg[1:, :]
        grown[:, 1:] |= bg[:, :-1]
        grown[:, :-1] |= bg[:, 1:]
        grown &= white
        if np.array_equal(grown, bg):
            return bg
        bg = grown


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--sheet", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--pad", type=int, default=6)
    a = p.parse_args(argv)
    os.makedirs(a.out, exist_ok=True)

    img = bpy.data.images.load(os.path.abspath(a.sheet))
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1]  # y down
    rgb = px[..., :3]
    has_alpha = px[..., 3].min() < 0.5
    ink = px[..., 3] > 0.1 if has_alpha else rgb.min(axis=2) < 0.90
    white_loose = (rgb.min(axis=2) > 0.93) & (rgb.max(axis=2) - rgb.min(axis=2) < 0.06)

    parts = {}
    for ri, (y0, y1) in enumerate(bands(ink.sum(axis=1))):
        for ci, (x0, x1) in enumerate(bands(ink[y0:y1].sum(axis=0))):
            sub = ink[y0:y1, x0:x1]
            ys, xs = np.nonzero(sub)
            by0 = max(y0 + ys.min() - a.pad, 0)
            by1 = min(y0 + ys.max() + a.pad + 1, h)
            bx0 = max(x0 + xs.min() - a.pad, 0)
            bx1 = min(x0 + xs.max() + a.pad + 1, w)
            crop = px[by0:by1, bx0:bx1].copy()
            if has_alpha:
                # keep the sheet's alpha; drop any neighbouring part that pokes into this box
                keep = np.zeros(ink.shape, bool)
                keep[y0:y1, x0:x1] = True
                crop[..., 3] *= keep[by0:by1, bx0:bx1]
            else:
                bg = flood_background(white_loose[by0:by1, bx0:bx1])
                # soft edge: fade the 1px ring between background and part by its whiteness
                alpha = np.where(bg, 0.0, 1.0).astype(np.float32)
                ring = (~bg) & (np.roll(bg, 1, 0) | np.roll(bg, -1, 0) | np.roll(bg, 1, 1) | np.roll(bg, -1, 1))
                whiteness = crop[..., :3].min(axis=2)
                alpha[ring] = np.clip((1.0 - whiteness[ring]) / 0.25, 0.0, 1.0)
                crop[..., 3] = alpha
            # ink-coloured RGB under transparent pixels so texture filtering never fringes grey
            clear = crop[..., 3] < 0.02
            crop[clear, :3] = 0.08
            name = f"r{ri}c{ci}"
            ch, cw = crop.shape[:2]
            out = bpy.data.images.new(name, cw, ch, alpha=True)
            out.pixels[:] = crop[::-1].ravel()
            out.filepath_raw = os.path.join(os.path.abspath(a.out), f"{name}.png")
            out.file_format = "PNG"
            out.save()
            parts[name] = {"bbox": [int(bx0), int(by0), int(bx1), int(by1)], "size": [int(cw), int(ch)]}
            print(f"[slice] {name} bbox={parts[name]['bbox']}", flush=True)

    with open(os.path.join(a.out, "parts.json"), "w") as f:
        json.dump({"sheet": os.path.abspath(a.sheet), "sheet_size": [w, h], "parts": parts}, f, indent=2)
    print(f"[slice] {len(parts)} parts -> {a.out}")


if __name__ == "__main__":
    main()
