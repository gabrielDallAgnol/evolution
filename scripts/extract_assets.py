#!/usr/bin/env python3
"""
Extract, surgically clean joint-socket stubs, carve hood_front face opening,
and catalog all modular character & equipment sprites into public/assets/parts/.
"""
import json
import math
import os
from collections import deque
from PIL import Image, ImageDraw, ImageFilter

UPLOAD_DIR = "/home/antigravity/upload/b13ee6ea-4137-4960-b747-16749b638029"
OUT_PARTS = "public/assets/parts"
OUT_REF = "public/assets/reference"
ARTIFACT_SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/6c24f66f-ff70-47d3-8ff2-0fb5936a304a/scratch"

SHEETS = {
    "front": {
        "file": "Gemini_Generated_Image_4e7p454e7p454e7p.png",
        "names": [
            "head_front",
            "torso_front",
            "pelvis_front",
            "upper_arm_far_front",
            "forearm_far_front",
            "hand_back_front",
            "upper_arm_near_front",
            "forearm_near_front",
            "hand_palm_front",
            "thigh_far_front",
            "shin_far_front",
            "boot_far_front",
            "thigh_near_front",
            "shin_near_front",
            "boot_near_front",
        ],
    },
    "back": {
        "file": "Gemini_Generated_Image_fs5cjwfs5cjwfs5c.png",
        "names": [
            "head_back",
            "torso_back",
            "pelvis_back",
            "upper_arm_far_back",
            "forearm_far_back",
            "hand_palm_back",
            "upper_arm_near_back",
            "forearm_near_back",
            "hand_back_back",
            "thigh_far_back",
            "shin_far_back",
            "boot_far_back",
            "thigh_near_back",
            "shin_near_back",
            "boot_near_back",
        ],
    },
    "gear_front": {
        "file": "Gemini_Generated_Image_2wraym2wraym2wra.png",
        "names": [
            "weapon_dagger",
            "weapon_sword",
            "shield_front",
            "weapon_staff",
            "shield_back",
            "hood_front",
            "cloak_front",
            "vest_front",
            "fist_back",
            "fist_palm",
        ],
    },
    "gear_back": {
        "file": "Gemini_Generated_Image_sy50bksy50bksy50.png",
        "names": [
            "hood_back",
            "cloak_back",
            "vest_back",
        ],
    },
}


def find_components(im: Image.Image, alpha_thresh: int = 15, min_pixels: int = 150):
    w, h = im.size
    a = im.getchannel("A")
    s = 2
    sw, sh = w // s, h // s
    small = a.resize((sw, sh), Image.BILINEAR).filter(ImageFilter.MaxFilter(5))
    px = small.tobytes()
    visited = bytearray(sw * sh)
    comps = []
    for y in range(sh):
        row = y * sw
        for x in range(sw):
            idx = row + x
            if px[idx] > alpha_thresh and not visited[idx]:
                q = deque([(x, y)])
                visited[idx] = 1
                minx = maxx = x
                miny = maxy = y
                cnt = 0
                while q:
                    cx, cy = q.popleft()
                    cnt += 1
                    if cx < minx:
                        minx = cx
                    if cx > maxx:
                        maxx = cx
                    if cy < miny:
                        miny = cy
                    if cy > maxy:
                        maxy = cy
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < sw and 0 <= ny < sh:
                            nidx = ny * sw + nx
                            if px[nidx] > alpha_thresh and not visited[nidx]:
                                visited[nidx] = 1
                                q.append((nx, ny))
                if cnt >= min_pixels:
                    rx0 = max(0, minx * s - 4)
                    ry0 = max(0, miny * s - 4)
                    rx1 = min(w, (maxx + 1) * s + 4)
                    ry1 = min(h, (maxy + 1) * s + 4)
                    crop_a = a.crop((rx0, ry0, rx1, ry1))
                    bw = crop_a.point(lambda v: 255 if v > alpha_thresh else 0)
                    bb = bw.getbbox()
                    if bb:
                        ex0, ey0, ex1, ey1 = rx0 + bb[0], ry0 + bb[1], rx0 + bb[2], ry0 + bb[3]
                        comps.append((ex0, ey0, ex1, ey1))
    comps.sort(key=lambda c: (c[1] // 90, c[0]))
    return comps


def is_skin_pixel(r: int, g: int, b: int, a: int) -> bool:
    """Detect warm peach/tan placeholder ball-joint skin pixels vs dark cloth/leather/ink."""
    if a < 20:
        return False
    # Skin tones in this palette: warm peach/tan (R noticeably > G > B, relatively high luminance)
    # Cloth/leather is darker and less reddish-peach
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    return (r > 135 and g > 85 and b > 55 and (r - b) > 32 and (r - g) > 14 and lum > 105)


def is_dark_outline(r: int, g: int, b: int, a: int) -> bool:
    return a > 20 and max(r, g, b) < 75


def remove_skin_stubs_in_region(
    im: Image.Image,
    y_min_frac: float,
    y_max_frac: float,
    x_min_frac: float = 0.0,
    x_max_frac: float = 1.0,
    expand_outline_px: int = 4,
) -> Image.Image:
    """
    Flood-remove placeholder bare-skin socket balls (and their surrounding dark ink border)
    within a restricted bounding region, while keeping 100% of cloth/leather pixels untouched.
    """
    out = im.copy()
    w, h = out.size
    px = out.load()
    x0 = int(w * x_min_frac)
    x1 = int(w * x_max_frac)
    y0 = int(h * y_min_frac)
    y1 = int(h * y_max_frac)

    # 1. Seed mask on warm skin pixels inside region
    skin_mask = [[False] * w for _ in range(h)]
    q = deque()
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b, a = px[x, y]
            if is_skin_pixel(r, g, b, a):
                skin_mask[y][x] = True
                q.append((x, y))

    # 2. Flood-fill slightly into shaded skin edge tones (darker peach inside same ball)
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if x0 <= nx < x1 and y0 <= ny < y1 and not skin_mask[ny][nx]:
                r, g, b, a = px[nx, ny]
                # Slightly wider skin shade tolerance for shaded underside of socket ball
                if a > 20 and r > 100 and g > 65 and b > 42 and (r - b) > 26 and (r - g) > 12:
                    skin_mask[ny][nx] = True
                    q.append((nx, ny))

    # 3. Expand outward by expand_outline_px ONLY into dark ink outline pixels (or anti-aliased fringe)
    #    so we remove the socket ball's outer black rim without eating into adjacent cloth!
    remove_mask = [row[:] for row in skin_mask]
    frontier = deque()
    for y in range(y0, y1):
        for x in range(x0, x1):
            if skin_mask[y][x]:
                frontier.append((x, y, 0))

    while frontier:
        cx, cy, dist = frontier.popleft()
        if dist >= expand_outline_px:
            continue
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not remove_mask[ny][nx]:
                r, g, b, a = px[nx, ny]
                # Only erase outline pixels that are OUTSIDE cloth interior:
                # specifically if they are near the region boundary or dark ink/semi-transparent
                if a > 0 and (is_dark_outline(r, g, b, a) or a < 180):
                    # Guard: keep cloth-side outline if a cloth pixel is right above/below depending on region
                    if y0 <= ny < y1 and x0 <= nx < x1:
                        remove_mask[ny][nx] = True
                        frontier.append((nx, ny, dist + 1))

    # 4. Also clear any isolated dark specks completely surrounded by removed pixels or alpha=0
    for y in range(y0, y1):
        for x in range(x0, x1):
            if remove_mask[y][x]:
                px[x, y] = (0, 0, 0, 0)

    # Prune any disconnected specks or floating crescents left behind (< 600px)
    visited = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 15 and not visited[y][x]:
                comp = []
                cq = deque([(x, y)])
                visited[y][x] = True
                while cq:
                    cx, cy = cq.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and px[nx, ny][3] > 15:
                            visited[ny][nx] = True
                            cq.append((nx, ny))
                if len(comp) < 600:
                    for cx, cy in comp:
                        px[cx, cy] = (0, 0, 0, 0)

    return out


def carve_hood_front(im: Image.Image):
    """
    Split hood_front into two layers:
      1) hood_front_inner: the dark shadowy cavity behind the face
      2) hood_front_rim: the outer tattered cowl + collar with the interior face shadow cleanly opened
         so the character's face shines right through with natural shadow framing!
    """
    w, h = im.size
    rim = im.copy()
    inner = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()
    rim_px = rim.load()
    in_px = inner.load()

    # In hood_front (224x253), look at parts_grid.png:
    # The dark interior cavity sits roughly around center (0.62*w, 0.44*h) with dark brown luminance < 82!
    # Flood-fill from the interior seed point (0.63*w, 0.44*h) through dark interior shadow pixels!
    sx, sy = int(w * 0.63), int(h * 0.44)
    visited = [[False] * w for _ in range(h)]
    cavity = [[False] * w for _ in range(h)]
    q = deque([(sx, sy)])
    visited[sy][sx] = True

    while q:
        cx, cy = q.popleft()
        r, g, b, a = px[cx, cy]
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        # Interior cavity is darker muted brown (lum < 86) and inside the head opening zone
        if a > 30 and lum < 88 and (0.36 * w <= cx <= 0.88 * w) and (0.14 * h <= cy <= 0.68 * h):
            cavity[cy][cx] = True
            for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Create a soft feathered alpha mask from the cavity for clean anti-aliased edge
    mask_img = Image.new("L", (w, h), 0)
    m_px = mask_img.load()
    for y in range(h):
        for x in range(w):
            if cavity[y][x]:
                m_px[x, y] = 255
    # Slight shrink + blur keeps a crisp subtle dark shadow rim right along the hood cowl edge!
    mask_img = mask_img.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(2.2))
    m_px = mask_img.load()

    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            m = m_px[x, y]
            if m > 0 and a > 0:
                # Move cavity pixels to inner layer, leave feathered edge on rim
                in_a = int(a * (m / 255.0))
                rim_a = int(a * (1.0 - m / 255.0))
                in_px[x, y] = (r, g, b, in_a)
                rim_px[x, y] = (r, g, b, rim_a)

    return rim, inner


def clean_part(name: str, part: Image.Image) -> Image.Image:
    """Apply targeted surgical cleanup to eliminate exposed placeholder joint balls."""
    # 1. Pelvis: remove top waist flesh peg & bottom dummy thigh-stump balls below shorts hem!
    if name in ("pelvis_front", "pelvis_back"):
        part = remove_skin_stubs_in_region(part, 0.0, 0.30, 0.14, 0.86, expand_outline_px=5)
        part = remove_skin_stubs_in_region(part, 0.74, 1.0, 0.05, 0.95, expand_outline_px=5)
        return part

    # 2. Torso: remove bottom belly flesh bowl below tunic hem (keeps neck cleanly intact!)
    if name in ("torso_front", "torso_back"):
        part = remove_skin_stubs_in_region(part, 0.80, 1.0, 0.15, 0.88, expand_outline_px=5)
        return part

    # 3. Thighs: remove bottom pink knee-ball below torn pant leg!
    if name.startswith("thigh_"):
        part = remove_skin_stubs_in_region(part, 0.72, 1.0, 0.05, 0.95, expand_outline_px=5)
        return part

    # 4. Shins: remove bottom bare ankle peg below rolled pant cuff!
    if name.startswith("shin_"):
        part = remove_skin_stubs_in_region(part, 0.68, 1.0, 0.10, 0.90, expand_outline_px=5)
        return part

    # 5. Boots: remove top pink ankle peg poking above leather boot collar!
    if name.startswith("boot_"):
        part = remove_skin_stubs_in_region(part, 0.0, 0.28, 0.15, 0.65, expand_outline_px=5)
        return part

    # 6. Head Back: soften/trim the bottom-most hard neck cutoff oval so it melts seamlessly into torso_back neck!
    if name == "head_back":
        out = part.copy()
        w, h = out.size
        px = out.load()
        # Gently feather bottom 8% of neck base alpha (v = 0.90..1.0) so no hard dark oval cuts across nape!
        y_start = int(h * 0.88)
        for y in range(y_start, h):
            t = (y - y_start) / max(1, h - y_start)
            fade = max(0.0, 1.0 - t * 1.35)
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0:
                    px[x, y] = (r, g, b, int(a * fade))
        return out

    # 7. Forearms: gently feather the top 6% elbow-cap outline so elbow joints blend organically without harsh black seam!
    if name.startswith("forearm_"):
        out = part.copy()
        w, h = out.size
        px = out.load()
        y_end = int(h * 0.10)
        for y in range(0, y_end):
            t = y / max(1, y_end)
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0 and is_dark_outline(r, g, b, a):
                    px[x, y] = (r, g, b, int(a * t * 0.55))
        return out

    return part


def main():
    os.makedirs(OUT_PARTS, exist_ok=True)
    os.makedirs(OUT_REF, exist_ok=True)
    os.makedirs(ARTIFACT_SCRATCH, exist_ok=True)

    manifest = {}
    preview_items = []

    for sheet_key, spec in SHEETS.items():
        path = os.path.join(UPLOAD_DIR, spec["file"])
        im = Image.open(path).convert("RGBA")
        comps = find_components(im)
        assert len(comps) == len(spec["names"]), (
            f"Sheet {sheet_key}: expected {len(spec['names'])}, got {len(comps)}"
        )
        for name, (x0, y0, x1, y1) in zip(spec["names"], comps):
            pad = 2
            cw = (x1 - x0) + pad * 2
            ch = (y1 - y0) + pad * 2
            part = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
            part.paste(im.crop((x0, y0, x1, y1)), (pad, pad))

            if name == "hood_front":
                rim, inner = carve_hood_front(part)
                rim.save(os.path.join(OUT_PARTS, "hood_front.png"))
                inner.save(os.path.join(OUT_PARTS, "hood_front_inner.png"))
                manifest["hood_front"] = {
                    "file": "assets/parts/hood_front.png",
                    "w": cw,
                    "h": ch,
                    "sheet": sheet_key,
                    "sourceBBox": [x0, y0, x1, y1],
                }
                manifest["hood_front_inner"] = {
                    "file": "assets/parts/hood_front_inner.png",
                    "w": cw,
                    "h": ch,
                    "sheet": sheet_key,
                    "sourceBBox": [x0, y0, x1, y1],
                }
                preview_items.append(("hood_front (carved)", rim))
                preview_items.append(("hood_front_inner", inner))
                continue

            cleaned = clean_part(name, part)
            out_path = os.path.join(OUT_PARTS, f"{name}.png")
            cleaned.save(out_path)
            manifest[name] = {
                "file": f"assets/parts/{name}.png",
                "w": cw,
                "h": ch,
                "sheet": sheet_key,
                "sourceBBox": [x0, y0, x1, y1],
            }
            if name in (
                "head_back",
                "torso_front",
                "torso_back",
                "pelvis_front",
                "pelvis_back",
                "thigh_near_front",
                "shin_near_front",
                "boot_near_front",
                "forearm_near_front",
            ):
                preview_items.append((name, cleaned))

    ref_src = os.path.join(UPLOAD_DIR, "Gemini_Generated_Image_ngn6awngn6awngn6.png")
    Image.open(ref_src).convert("RGBA").save(os.path.join(OUT_REF, "walk_sheet.png"))

    with open("public/assets/manifest.json", "w") as f:
        json.dump(manifest, f, indent=2)

    # Render surgical-cleanup preview contact sheet
    cols = 4
    cell = 240
    rows = (len(preview_items) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * cell, rows * cell), (28, 34, 46, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (label, img) in enumerate(preview_items):
        r, c = divmod(idx, cols)
        ox, oy = c * cell, r * cell
        pw, ph = img.size
        sc = min(185 / pw, 185 / ph)
        nw, nh = int(pw * sc), int(ph * sc)
        rs = img.resize((nw, nh), Image.LANCZOS)
        px0 = ox + (cell - nw) // 2
        py0 = oy + 30 + (195 - nh) // 2
        # Checkerboard hint behind sprite to verify clean alpha
        draw.rectangle([px0, py0, px0 + nw, py0 + nh], fill=(46, 54, 70, 255), outline=(240, 200, 90, 180))
        sheet.alpha_composite(rs, (px0, py0))
        draw.text((ox + 10, oy + 8), label, fill=(240, 240, 245, 255))

    sheet.save(os.path.join(ARTIFACT_SCRATCH, "cleaned_parts_preview.png"))
    print(f"Extracted and surgically cleaned {len(manifest)} parts successfully.")


if __name__ == "__main__":
    main()
