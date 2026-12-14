#!/usr/bin/env python3
"""Check and slice a 2x2 orthographic creature turnaround sheet for 3D reconstruction.

Expected 2x2 quadrant layout (same convention as docs/creature-art.md):
  Top-left:     front (facing viewer)
  Top-right:    back  (seen from behind)
  Bottom-left:  left  (creature's side facing the LEFT edge of the image)
  Bottom-right: right (creature's side facing the RIGHT edge of the image)

Usage:
  python3 tools/check_turnaround_sheet.py <sheet.png|jpg> [--strict] [--json]
  python3 tools/check_turnaround_sheet.py <sheet.png|jpg> \\
      --slice evolution-3d/raw --name slime --write-sheet public/assets/reference/slime/sheet_2048.png
  python3 tools/check_turnaround_sheet.py <raw_bird_or_fish.jpg> \\
      --auto-split --match-height --align-vertical top --mirror-right --height-mode envelope \\
      --write-sheet scratch/sheet_2048.png --align-strip scratch/align.png
"""

from __future__ import annotations

import argparse
from collections import deque
import json
import os
from pathlib import Path
import sys
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw, ImageFilter


QUADRANTS: List[Tuple[str, int, int]] = [
    ("front", 0, 0),
    ("back", 1, 0),
    ("left", 0, 1),
    ("right", 1, 1),
]


def flood_fill_background(img: Image.Image, thresh: int = 242) -> Tuple[Image.Image, List[List[bool]]]:
    """Return (bg-cleaned image, foreground_mask) by flood-filling near-white pixels from edges.

    Flood-filling from the borders preserves bright interior highlights while removing
    off-white JPEG compression haze around the outside.
    """
    im = img.convert("RGB")
    w, h = im.size
    px = im.load()
    is_bg = [[False] * w for _ in range(h)]
    q: deque[Tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        if not is_bg[y][x]:
            r, g, b = px[x, y]
            if r >= thresh and g >= thresh and b >= thresh:
                is_bg[y][x] = True
                q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (255, 255, 255)
        if x > 0:
            seed(x - 1, y)
        if x + 1 < w:
            seed(x + 1, y)
        if y > 0:
            seed(x, y - 1)
        if y + 1 < h:
            seed(x, y + 1)

    fg = [[not is_bg[y][x] for x in range(w)] for y in range(h)]
    return im, fg


def mask_bbox(fg: List[List[bool]]) -> Tuple[int, int, int, int] | None:
    """Return (x0, y0, x1, y1) exclusive-end bbox of True cells, or None if empty."""
    h = len(fg)
    w = len(fg[0]) if h else 0
    x0, y0, x1, y1 = w, h, -1, -1
    for y in range(h):
        row = fg[y]
        for x in range(w):
            if row[x]:
                if x < x0:
                    x0 = x
                if x > x1:
                    x1 = x
                if y < y0:
                    y0 = y
                if y > y1:
                    y1 = y
    if x1 < x0:
        return None
    return (x0, y0, x1 + 1, y1 + 1)


def crop_mask(fg: List[List[bool]], box: Tuple[int, int, int, int]) -> List[List[bool]]:
    x0, y0, x1, y1 = box
    return [row[x0:x1] for row in fg[y0:y1]]


def resize_mask(fg: List[List[bool]], size: Tuple[int, int]) -> List[List[bool]]:
    h = len(fg)
    w = len(fg[0]) if h else 0
    m = Image.new("L", (w, h), 0)
    mpx = m.load()
    for y in range(h):
        row = fg[y]
        for x in range(w):
            if row[x]:
                mpx[x, y] = 255
    resized = m.resize(size, Image.Resampling.NEAREST)
    rw, rh = resized.size
    rpx = resized.load()
    return [[rpx[x, y] >= 128 for x in range(rw)] for y in range(rh)]


def mask_iou(a: List[List[bool]], b: List[List[bool]], flip_b: bool = False) -> float:
    h = len(a)
    w = len(a[0]) if h else 0
    inter = 0
    union = 0
    for y in range(h):
        ra = a[y]
        rb = b[y]
        for x in range(w):
            va = ra[x]
            vb = rb[w - 1 - x] if flip_b else rb[x]
            if va and vb:
                inter += 1
                union += 1
            elif va or vb:
                union += 1
    return (inter / union) if union else 0.0


def rgb_mean_diff(img_a: Image.Image, img_b: Image.Image, flip_b: bool = False) -> float:
    """Mean per-channel absolute difference (0..255) between two equally sized RGB images."""
    size = (128, 128)
    a = img_a.resize(size, Image.Resampling.BILINEAR)
    b = img_b.resize(size, Image.Resampling.BILINEAR)
    if flip_b:
        b = b.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    apx = a.load()
    bpx = b.load()
    total = 0
    count = size[0] * size[1] * 3
    for y in range(size[1]):
        for x in range(size[0]):
            ar, ag, ab = apx[x, y]
            br, bg, bb = bpx[x, y]
            total += abs(ar - br) + abs(ag - bg) + abs(ab - bb)
    return total / count


def edge_mean_diff(img_a: Image.Image, img_b: Image.Image, flip_b: bool = False) -> float:
    """Mean grayscale edge-magnitude diff (0..255); ignores soft directional lighting."""
    size = (128, 128)
    a = img_a.convert("L").resize(size, Image.Resampling.BILINEAR).filter(ImageFilter.FIND_EDGES)
    b = img_b.convert("L").resize(size, Image.Resampling.BILINEAR)
    if flip_b:
        b = b.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    b = b.filter(ImageFilter.FIND_EDGES)
    apx = a.load()
    bpx = b.load()
    total = 0
    count = size[0] * size[1]
    for y in range(size[1]):
        for x in range(size[0]):
            total += abs(apx[x, y] - bpx[x, y])
    return total / count


def check_seams_and_borders(img: Image.Image, thresh: int = 242) -> Dict[str, object]:
    """Check outer image borders and the mid-X / mid-Y quadrant dividing lines."""
    w, h = img.size
    px = img.load()

    def min_rgb(coords: List[Tuple[int, int]]) -> int:
        m = 255
        for x, y in coords:
            r, g, b = px[x, y]
            v = min(r, g, b)
            if v < m:
                m = v
        return m

    border_coords = (
        [(x, 0) for x in range(w)]
        + [(x, h - 1) for x in range(w)]
        + [(0, y) for y in range(h)]
        + [(w - 1, y) for y in range(h)]
    )
    mid_x = w // 2
    mid_y = h // 2
    seam_v_coords = [(mid_x, y) for y in range(h)]
    seam_h_coords = [(x, mid_y) for x in range(w)]

    border_min = min_rgb(border_coords)
    seam_v_min = min_rgb(seam_v_coords)
    seam_h_min = min_rgb(seam_h_coords)

    border_non_pure = sum(1 for x, y in border_coords if px[x, y] != (255, 255, 255))
    return {
        "border_min_channel": border_min,
        "border_non_pure_white_px": border_non_pure,
        "border_pure_white": border_non_pure == 0,
        "vertical_seam_clear": seam_v_min >= thresh,
        "horizontal_seam_clear": seam_h_min >= thresh,
        "vertical_seam_min_channel": seam_v_min,
        "horizontal_seam_min_channel": seam_h_min,
    }


def core_height(fg: List[List[bool]], width_frac: float = 0.35) -> int:
    """Vertical span of rows whose foreground width >= width_frac * peak row width."""
    widths = [sum(1 for v in row if v) for row in fg]
    peak = max(widths) if widths else 0
    if peak == 0:
        return 0
    thresh = peak * width_frac
    ys = [y for y, rw in enumerate(widths) if rw >= thresh]
    return (ys[-1] - ys[0] + 1) if ys else 0


def find_empty_split(img: Image.Image, axis: str, thresh: int = 242) -> int:
    """Find the midpoint of the widest clear white band near the image center along axis ('x' or 'y')."""
    w, h = img.size
    px = img.load()
    if axis == "y":
        lo, hi = int(h * 0.35), int(h * 0.65)
        empty = [y for y in range(lo, hi) if all(min(px[x, y]) >= thresh for x in range(w))]
        if not empty:
            return h // 2
    else:
        lo, hi = int(w * 0.35), int(w * 0.65)
        empty = [x for x in range(lo, hi) if all(min(px[x, y]) >= thresh for y in range(h))]
        if not empty:
            return w // 2
    # Pick the longest contiguous run of empty rows/columns
    best_start = best_end = empty[0]
    cur_start = cur_end = empty[0]
    for v in empty[1:]:
        if v == cur_end + 1:
            cur_end = v
        else:
            if (cur_end - cur_start) > (best_end - best_start):
                best_start, best_end = cur_start, cur_end
            cur_start = cur_end = v
    if (cur_end - cur_start) > (best_end - best_start):
        best_start, best_end = cur_start, cur_end
    return (best_start + best_end) // 2


def analyze_sheet(
    sheet_path: Path,
    bg_thresh: int = 242,
    height_tol_pct: float = 4.0,
    width_tol_pct: float = 4.0,
    min_margin_pct: float = 5.0,
    min_symmetry_iou: float = 0.90,
    min_side_mirror_iou: float = 0.92,
    height_mode: str = "bbox",
    auto_split: bool = False,
) -> Tuple[Dict[str, object], Dict[str, Image.Image], Dict[str, Tuple[int, int, int, int]]]:
    src = Image.open(sheet_path).convert("RGB")
    w, h = src.size
    split_x = find_empty_split(src, "x", thresh=bg_thresh) if auto_split else (w // 2)
    split_y = find_empty_split(src, "y", thresh=bg_thresh) if auto_split else (h // 2)

    errors: List[str] = []
    warnings: List[str] = []

    if w != h:
        errors.append(f"Sheet is not square ({w}x{h}).")
    if w < 1024 or h < 1024:
        warnings.append(f"Sheet resolution {w}x{h} is below 1024x1024 (2048x2048 recommended).")
    elif w < 2048 or h < 2048:
        warnings.append(f"Sheet resolution is {w}x{h}; 2048x2048 is recommended for crisp slicing.")

    seams = check_seams_and_borders(src, thresh=bg_thresh)
    if not auto_split:
        if not seams["vertical_seam_clear"]:
            errors.append(
                f"Vertical center seam (x={w // 2}) is not clear (min channel={seams['vertical_seam_min_channel']}); "
                "views may overlap or a divider line is drawn."
            )
        if not seams["horizontal_seam_clear"]:
            errors.append(
                f"Horizontal center seam (y={h // 2}) is not clear (min channel={seams['horizontal_seam_min_channel']}); "
                "views may overlap or a divider line is drawn."
            )
    if not seams["border_pure_white"]:
        warnings.append(
            f"Outer border has {seams['border_non_pure_white_px']} pixels not equal to #FFFFFF "
            f"(min channel={seams['border_min_channel']})."
        )

    quad_boxes = {
        "front": (0, 0, split_x, split_y),
        "back": (split_x, 0, w, split_y),
        "left": (0, split_y, split_x, h),
        "right": (split_x, split_y, w, h),
    }

    quad_stats: Dict[str, Dict[str, object]] = {}
    cleaned_quads: Dict[str, Image.Image] = {}
    bboxes: Dict[str, Tuple[int, int, int, int]] = {}
    cropped_masks: Dict[str, List[List[bool]]] = {}
    cropped_imgs: Dict[str, Image.Image] = {}

    for name, _, _ in QUADRANTS:
        qx0, qy0, qx1, qy1 = quad_boxes[name]
        qw, qh = qx1 - qx0, qy1 - qy0
        crop = src.crop((qx0, qy0, qx1, qy1))
        cleaned, fg = flood_fill_background(crop, thresh=bg_thresh)
        cleaned_quads[name] = cleaned
        box = mask_bbox(fg)
        if box is None:
            errors.append(f"Quadrant '{name}' is empty.")
            continue
        bboxes[name] = box
        x0, y0, x1, y1 = box
        bw, bh = x1 - x0, y1 - y0
        margins = {
            "left": x0,
            "right": qw - x1,
            "top": y0,
            "bottom": qh - y1,
        }
        min_margin = min(margins.values())
        min_margin_pct_actual = 100.0 * min_margin / min(qw, qh)
        cx = (x0 + x1) / 2.0
        cy = (y0 + y1) / 2.0
        offset_x_pct = 100.0 * (cx - qw / 2.0) / qw
        offset_y_pct = 100.0 * (cy - qh / 2.0) / qh

        cmask = crop_mask(fg, box)
        cropped_masks[name] = cmask
        cropped_imgs[name] = cleaned.crop(box)

        entry: Dict[str, object] = {
            "bbox": [x0, y0, x1, y1],
            "width": bw,
            "height": bh,
            "core_height": core_height(cmask),
            "margins_px": margins,
            "min_margin_pct": round(min_margin_pct_actual, 2),
            "center_offset_pct": [round(offset_x_pct, 2), round(offset_y_pct, 2)],
        }
        if name in ("front", "back"):
            sym = mask_iou(cmask, cmask, flip_b=True)
            entry["bilateral_silhouette_iou"] = round(sym, 4)
            if sym < min_symmetry_iou:
                errors.append(
                    f"Quadrant '{name}' bilateral silhouette symmetry IoU is {sym:.3f} (< {min_symmetry_iou:.2f})."
                )

        if min_margin <= 1:
            errors.append(f"Quadrant '{name}' touches or clips a quadrant edge (margins={margins}).")
        elif min_margin_pct_actual < min_margin_pct:
            warnings.append(
                f"Quadrant '{name}' minimum margin is {min_margin_pct_actual:.1f}% (< {min_margin_pct:.1f}%)."
            )

        if abs(offset_x_pct) > 6.0 or abs(offset_y_pct) > 6.0:
            warnings.append(
                f"Quadrant '{name}' is off-center by ({offset_x_pct:+.1f}%, {offset_y_pct:+.1f}%)."
            )

        quad_stats[name] = entry

    parity: Dict[str, object] = {}
    if len(bboxes) == 4:
        heights = {k: bboxes[k][3] - bboxes[k][1] for k in bboxes}
        widths = {k: bboxes[k][2] - bboxes[k][0] for k in bboxes}
        cores = {k: int(quad_stats[k]["core_height"]) for k in bboxes}

        mean_h = sum(heights.values()) / 4.0
        h_spread_pct = 100.0 * (max(heights.values()) - min(heights.values())) / mean_h
        fb_env_h = max(heights["front"], heights["back"])
        lr_env_h = max(heights["left"], heights["right"])
        env_h_diff_pct = 100.0 * abs(fb_env_h - lr_env_h) / ((fb_env_h + lr_env_h) / 2.0)
        lr_h_diff_pct = 100.0 * abs(heights["left"] - heights["right"]) / ((heights["left"] + heights["right"]) / 2.0)
        fb_core_mean = (cores["front"] + cores["back"]) / 2.0
        fb_core_h_diff_pct = (100.0 * abs(cores["front"] - cores["back"]) / fb_core_mean) if fb_core_mean else 0.0

        parity["height_mode"] = height_mode
        parity["height_spread_pct"] = round(h_spread_pct, 2)
        parity["envelope_height_diff_pct"] = round(env_h_diff_pct, 2)
        parity["front_back_core_height_diff_pct"] = round(fb_core_h_diff_pct, 2)
        parity["left_right_height_diff_pct"] = round(lr_h_diff_pct, 2)

        if height_mode == "envelope":
            if env_h_diff_pct > height_tol_pct:
                errors.append(
                    f"Envelope height differs between F/B ({fb_env_h}) and L/R ({lr_env_h}) "
                    f"by {env_h_diff_pct:.2f}% (> {height_tol_pct:.1f}%)."
                )
            if fb_core_h_diff_pct > height_tol_pct:
                errors.append(
                    f"Front/back body-core height differs by {fb_core_h_diff_pct:.2f}% (> {height_tol_pct:.1f}%): "
                    f"front={cores['front']}, back={cores['back']}."
                )
            if lr_h_diff_pct > height_tol_pct:
                errors.append(
                    f"Left/right height differs by {lr_h_diff_pct:.2f}% (> {height_tol_pct:.1f}%): "
                    f"left={heights['left']}, right={heights['right']}."
                )
        else:
            if h_spread_pct > height_tol_pct:
                errors.append(
                    f"Height differs across views by {h_spread_pct:.2f}% (> {height_tol_pct:.1f}%): {heights}."
                )

        fb_w_diff_pct = 100.0 * abs(widths["front"] - widths["back"]) / ((widths["front"] + widths["back"]) / 2.0)
        lr_w_diff_pct = 100.0 * abs(widths["left"] - widths["right"]) / ((widths["left"] + widths["right"]) / 2.0)
        parity["front_back_width_diff_pct"] = round(fb_w_diff_pct, 2)
        parity["left_right_width_diff_pct"] = round(lr_w_diff_pct, 2)
        if fb_w_diff_pct > width_tol_pct:
            errors.append(
                f"Front/back width differs by {fb_w_diff_pct:.2f}% (> {width_tol_pct:.1f}%): "
                f"front={widths['front']}, back={widths['back']}."
            )
        if lr_w_diff_pct > width_tol_pct:
            errors.append(
                f"Left/right width differs by {lr_w_diff_pct:.2f}% (> {width_tol_pct:.1f}%): "
                f"left={widths['left']}, right={widths['right']}."
            )

        # Side-view mirror comparison
        m_left = resize_mask(cropped_masks["left"], (128, 128))
        m_right = resize_mask(cropped_masks["right"], (128, 128))
        side_mirror_iou = mask_iou(m_left, m_right, flip_b=True)
        edge_diff_mirrored = edge_mean_diff(cropped_imgs["left"], cropped_imgs["right"], flip_b=True)
        edge_diff_same = edge_mean_diff(cropped_imgs["left"], cropped_imgs["right"], flip_b=False)
        rgb_diff_mirrored = rgb_mean_diff(cropped_imgs["left"], cropped_imgs["right"], flip_b=True)
        rgb_diff_same = rgb_mean_diff(cropped_imgs["left"], cropped_imgs["right"], flip_b=False)

        parity["side_mirror_silhouette_iou"] = round(side_mirror_iou, 4)
        parity["side_edge_diff_mirrored"] = round(edge_diff_mirrored, 2)
        parity["side_edge_diff_unmirrored"] = round(edge_diff_same, 2)
        parity["side_rgb_diff_mirrored"] = round(rgb_diff_mirrored, 2)
        parity["side_rgb_diff_unmirrored"] = round(rgb_diff_same, 2)
        parity["sides_face_opposite_ways"] = edge_diff_mirrored <= edge_diff_same

        if side_mirror_iou < min_side_mirror_iou:
            errors.append(
                f"Left/right silhouette mirror IoU is {side_mirror_iou:.3f} (< {min_side_mirror_iou:.2f})."
            )
        if edge_diff_mirrored > edge_diff_same + 0.5:
            errors.append(
                "Left and right side views appear to face the SAME direction "
                f"(mirrored edge diff={edge_diff_mirrored:.2f} > unmirrored={edge_diff_same:.2f})."
            )
        elif rgb_diff_mirrored > rgb_diff_same + 0.5:
            warnings.append(
                "Side views face opposite ways, but directional shading is not mirrored "
                f"(mirrored RGB diff={rgb_diff_mirrored:.2f} > unmirrored={rgb_diff_same:.2f}); "
                "use --mirror-right when slicing if exact mirror shading is wanted."
            )

    report: Dict[str, object] = {
        "file": str(sheet_path),
        "size": [w, h],
        "split": [split_x, split_y],
        "seams_and_borders": seams,
        "quadrants": quad_stats,
        "parity": parity,
        "errors": errors,
        "warnings": warnings,
        "ok": len(errors) == 0,
    }
    return report, cleaned_quads, bboxes


def compose_normalized_views(
    cleaned_quads: Dict[str, Image.Image],
    bboxes: Dict[str, Tuple[int, int, int, int]],
    tile_size: int = 1024,
    fill_ratio: float = 0.72,
    mirror_right: bool = False,
    align_vertical: str = "bottom",
    match_height: bool = False,
    bg_thresh: int = 250,
) -> Dict[str, Image.Image]:
    """Scale and place all 4 views onto pure #FFFFFF tiles.

    align_vertical:
      - 'bottom': align flat floor baselines (grounded creatures: slime, rabbit, boar, wolf)
      - 'top':    align top edges (e.g. fish dorsal fin or gliding bird crown)
      - 'center': center each view vertically in its tile
    match_height:
      - When True, scales the front/back pair (as one locked pair) and the left/right pair
        (as one locked pair) so max(front_h, back_h) == max(left_h, right_h) while keeping
        all views within tile_size * fill_ratio.
    """
    if len(bboxes) != 4:
        raise ValueError("All four quadrants must be non-empty to slice or normalize.")

    crops: Dict[str, Image.Image] = {}
    for name, _, _ in QUADRANTS:
        crops[name] = cleaned_quads[name].crop(bboxes[name])
    if mirror_right:
        crops["right"] = crops["left"].transpose(Image.Transpose.FLIP_LEFT_RIGHT)

    max_allowed = tile_size * fill_ratio
    if match_height:
        fb_h = max(crops["front"].height, crops["back"].height)
        lr_h = max(crops["left"].height, crops["right"].height)
        fb_w = max(crops["front"].width, crops["back"].width)
        lr_w = max(crops["left"].width, crops["right"].width)
        # Largest target envelope height H such that both pairs fit within max_allowed in W and H
        target_h = min(
            max_allowed,
            max_allowed * fb_h / fb_w,
            max_allowed * lr_h / lr_w,
        )
        scales = {
            "front": target_h / fb_h,
            "back": target_h / fb_h,
            "left": target_h / lr_h,
            "right": target_h / lr_h,
        }
    else:
        max_dim = max(max(im.width, im.height) for im in crops.values())
        s = max_allowed / max_dim
        scales = {k: s for k in crops}

    max_scaled_h = max(int(round(crops[k].height * scales[k])) for k in crops)
    top_line_y = (tile_size - max_scaled_h) // 2
    baseline_y = top_line_y + max_scaled_h

    tiles: Dict[str, Image.Image] = {}
    for name, im in crops.items():
        s = scales[name]
        nw = max(1, int(round(im.width * s)))
        nh = max(1, int(round(im.height * s)))
        resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
        resized, _ = flood_fill_background(resized, thresh=bg_thresh)
        tile = Image.new("RGB", (tile_size, tile_size), (255, 255, 255))
        px = (tile_size - nw) // 2
        if align_vertical == "top":
            py = top_line_y
        elif align_vertical == "center":
            py = (tile_size - nh) // 2
        else:
            py = baseline_y - nh
        tile.paste(resized, (px, py))
        tiles[name] = tile
    return tiles


def write_alignment_strip(tiles: Dict[str, Image.Image], out_path: Path) -> None:
    """Write a 1x4 horizontal alignment contact sheet with subtle rule lines across all 4 tiles."""
    order = ["front", "back", "left", "right"]
    tile_size = tiles["front"].width
    # Crop a shared vertical band covering the creature across all 4 tiles plus padding
    y_min, y_max = tile_size, 0
    for name in order:
        _, fg = flood_fill_background(tiles[name], thresh=250)
        box = mask_bbox(fg)
        if box:
            y_min = min(y_min, box[1])
            y_max = max(y_max, box[3])
    pad = max(24, int((y_max - y_min) * 0.12))
    cy0 = max(0, y_min - pad)
    cy1 = min(tile_size, y_max + pad)
    band_h = max(1, cy1 - cy0)

    strip = Image.new("RGB", (tile_size * 4, band_h), (255, 255, 255))
    for i, name in enumerate(order):
        strip.paste(tiles[name].crop((0, cy0, tile_size, cy1)), (i * tile_size, 0))

    draw = ImageDraw.Draw(strip)
    span = max(1, y_max - y_min)
    for step in range(11):
        gy = (y_min - cy0) + int(round(span * step / 10.0))
        draw.line([(0, gy), (strip.width, gy)], fill=(225, 175, 175), width=1)
    for i in range(1, 4):
        draw.line([(i * tile_size, 0), (i * tile_size, band_h)], fill=(235, 235, 235), width=1)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    strip.save(out_path, format="PNG", optimize=True)


def print_report(report: Dict[str, object]) -> None:
    w, h = report["size"]  # type: ignore[misc]
    print(f"Sheet: {report['file']} ({w}x{h})")
    seams = report["seams_and_borders"]  # type: ignore[assignment]
    print(
        f"  Borders pure #FFFFFF: {seams['border_pure_white']} "
        f"(min={seams['border_min_channel']}) | "
        f"Seams clear V={seams['vertical_seam_clear']} H={seams['horizontal_seam_clear']}"
    )
    quads: Dict[str, Dict[str, object]] = report["quadrants"]  # type: ignore[assignment]
    for name, _, _ in QUADRANTS:
        if name not in quads:
            print(f"  {name:6s}: MISSING")
            continue
        q = quads[name]
        ox, oy = q["center_offset_pct"]  # type: ignore[misc]
        extra = ""
        if "bilateral_silhouette_iou" in q:
            extra = f"  sym_iou={q['bilateral_silhouette_iou']:.3f}"
        print(
            f"  {name:6s}: {q['width']:4d}x{q['height']:<4d} "
            f"core_h={q['core_height']:<4d} "
            f"min_margin={q['min_margin_pct']:4.1f}% "
            f"offset=({ox:+5.1f}%,{oy:+5.1f}%){extra}"
        )
    parity: Dict[str, object] = report["parity"]  # type: ignore[assignment]
    if parity:
        print(
            f"  Parity ({parity['height_mode']}): height_spread={parity['height_spread_pct']:.2f}% | "
            f"env_h_diff={parity['envelope_height_diff_pct']:.2f}% | "
            f"fb_core_h_diff={parity['front_back_core_height_diff_pct']:.2f}% | "
            f"F/B_w_diff={parity['front_back_width_diff_pct']:.2f}% | "
            f"L/R_w_diff={parity['left_right_width_diff_pct']:.2f}%"
        )
        print(
            f"  Sides : mirror_iou={parity['side_mirror_silhouette_iou']:.3f} | "
            f"edge_diff mirrored={parity['side_edge_diff_mirrored']:.2f} vs "
            f"same={parity['side_edge_diff_unmirrored']:.2f} | "
            f"rgb_diff mirrored={parity['side_rgb_diff_mirrored']:.2f} vs "
            f"same={parity['side_rgb_diff_unmirrored']:.2f} "
            f"(opposite={parity['sides_face_opposite_ways']})"
        )
    for wmsg in report["warnings"]:  # type: ignore[attr-defined]
        print(f"  WARN : {wmsg}")
    for emsg in report["errors"]:  # type: ignore[attr-defined]
        print(f"  FAIL : {emsg}")
    print(f"Result: {'PASS' if report['ok'] else 'FAIL'}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Check and slice a 2x2 creature turnaround sheet.")
    parser.add_argument("sheet", type=Path, help="Path to the 2x2 turnaround sheet image.")
    parser.add_argument("--strict", action="store_true", help="Exit with code 1 if any check fails (or has warnings with --strict-warnings).")
    parser.add_argument("--strict-warnings", action="store_true", help="With --strict, also fail on warnings.")
    parser.add_argument("--json", action="store_true", help="Output the report as JSON.")
    parser.add_argument("--bg-thresh", type=int, default=242, help="Near-white threshold for background detection (default: 242).")
    parser.add_argument("--height-tol", type=float, default=4.0, help="Max allowed height spread/diff across views in %% (default: 4.0).")
    parser.add_argument("--width-tol", type=float, default=4.0, help="Max allowed F/B or L/R width difference in %% (default: 4.0).")
    parser.add_argument(
        "--height-mode",
        choices=("bbox", "envelope"),
        default="bbox",
        help="Height parity check mode: 'bbox' checks all 4 raw heights; 'envelope' compares max(F,B) vs max(L,R) and F/B body-core height (for swimming/flying creatures with small occluded fins or toes).",
    )
    parser.add_argument(
        "--auto-split",
        action="store_true",
        help="Split raw sheets along the widest empty white horizontal/vertical band near the center instead of rigid W/2, H/2.",
    )
    parser.add_argument("--slice", type=Path, help="Output directory for sliced <name>_{front,back,left,right}.png (or front.png..right.png if --name omitted).")
    parser.add_argument("--name", type=str, default="", help="Optional prefix for sliced files (e.g. 'slime' -> slime_front.png).")
    parser.add_argument("--write-sheet", type=Path, help="Write a cleaned, uniformly scaled, quadrant-centered 2048x2048 PNG sheet.")
    parser.add_argument("--align-strip", type=Path, help="Write a 1x4 horizontal guide-line alignment check strip from the normalized tiles.")
    parser.add_argument(
        "--align-vertical",
        choices=("bottom", "center", "top"),
        default="bottom",
        help="Vertical alignment when slicing/writing: 'bottom' for grounded creatures (default), 'top' or 'center' for swimming/flying creatures.",
    )
    parser.add_argument(
        "--match-height",
        action="store_true",
        help="When slicing/writing, isotropically scale F/B (as a pair) and L/R (as a pair) to match envelope height.",
    )
    parser.add_argument("--tile-size", type=int, default=1024, help="Per-view output size in px when slicing/writing (default: 1024 -> 2048x2048 sheet).")
    parser.add_argument("--fill", type=float, default=0.72, help="Max creature size as a fraction of each tile (default: 0.72).")
    parser.add_argument("--mirror-right", action="store_true", help="Replace right view with an exact horizontal mirror of left when slicing/writing.")
    args = parser.parse_args()

    report, cleaned_quads, bboxes = analyze_sheet(
        args.sheet,
        bg_thresh=args.bg_thresh,
        height_tol_pct=args.height_tol,
        width_tol_pct=args.width_tol,
        height_mode=args.height_mode,
        auto_split=args.auto_split,
    )

    if args.slice or args.write_sheet or args.align_strip:
        tiles = compose_normalized_views(
            cleaned_quads,
            bboxes,
            tile_size=args.tile_size,
            fill_ratio=args.fill,
            mirror_right=args.mirror_right,
            align_vertical=args.align_vertical,
            match_height=args.match_height,
        )
        if args.slice:
            args.slice.mkdir(parents=True, exist_ok=True)
            prefix = f"{args.name}_" if args.name else ""
            written = []
            for name, _, _ in QUADRANTS:
                out_p = args.slice / f"{prefix}{name}.png"
                tiles[name].save(out_p, format="PNG", optimize=True)
                written.append(str(out_p))
            report["sliced_files"] = written
        if args.write_sheet:
            args.write_sheet.parent.mkdir(parents=True, exist_ok=True)
            sheet_out = Image.new("RGB", (args.tile_size * 2, args.tile_size * 2), (255, 255, 255))
            for name, qx, qy in QUADRANTS:
                sheet_out.paste(tiles[name], (qx * args.tile_size, qy * args.tile_size))
            sheet_out.save(args.write_sheet, format="PNG", optimize=True)
            report["written_sheet"] = str(args.write_sheet)
        if args.align_strip:
            write_alignment_strip(tiles, args.align_strip)
            report["alignment_strip"] = str(args.align_strip)

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print_report(report)

    if args.strict:
        if not report["ok"]:
            return 1
        if args.strict_warnings and report["warnings"]:
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
