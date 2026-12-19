"""
Masks for recolouring the hero's skin and eyes, made beside every outfit by tools/paint_outfit.py.

  mask_2k.png   r: skin that shows in the outfit (face, neck, hands, and whatever the drawing leaves bare)
                g: the irises

The game recolours through it in the body's shader, keeping the drawn shading (src/game/hero/heroLook.ts).
How skin is told from cloth, and what was tried, is in docs/character-creation.md.
"""

from __future__ import annotations

from typing import Dict, List, Tuple

import numpy as np
from PIL import Image
from scipy import ndimage as nd


def ycc(rgb: np.ndarray) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    a = rgb.astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    y = 0.299 * r + 0.587 * g + 0.114 * b
    cb = -0.1687 * r - 0.3313 * g + 0.5 * b
    cr = 0.5 * r - 0.4187 * g - 0.0813 * b
    return y, cb, cr


def skin_model(base: np.ndarray, head: np.ndarray) -> dict:
    """The skin's colour (its chroma, mean and spread) as the body is painted, from the head it keeps in every outfit."""
    y, cb, cr = ycc(base)
    sat = base.max(-1).astype(np.int32) - base.min(-1)
    # Leave out the eyes, brows and lips' dark lines and the whites: skin is light and coloured.
    sel = head & (y > 110) & (sat > 30)
    x = np.stack([cb[sel], cr[sel]], 1)
    mu = x.mean(0)
    cov = np.cov(x.T)
    return {"mu": mu, "ci": np.linalg.inv(cov), "hue": float(np.degrees(np.arctan2(mu[1], mu[0]))), "rgb": base[sel].mean(0)}


# Skin is told from cloth by its hue (in the Cb/Cr plane, measured on the body's own head) and its lightness, measured on the
# six outfits on 19 December 2026: skin 119 to 137 degrees and mostly lighter than 140; the woodcutter's leather has the
# same hue but is darker than 116; rope and the farmer's tunic lie at 137 to 148, the red vest at 112. Sure skin is inside
# the narrow band and light; what is a little outside it, or darker (the warm shading on an arm or the chest), joins only
# where it touches sure skin. (Tried first: a distance from the head's mean colour. It missed the saturated orange
# shading on the chest, and loosened, it ran into the woodcutter's jerkin.)
SURE = {"hue": 9.0, "light": 125.0, "chroma": 20.0, "patch_chroma": 27.0, "patch_spread": 18.0, "flat_chroma": 38.0}
NEAR = {"hue": 13.0, "light": 118.0, "chroma": 14.0}


def classify(rgb: np.ndarray, model: dict, area: int = 40) -> np.ndarray:
    """1 where `rgb` shows skin; patches of sure skin smaller than `area` pixels are dropped (a glint on a boot)."""
    y, cb, cr = ycc(rgb)
    hue = np.degrees(np.arctan2(cr, cb))
    off = np.abs(hue - model["hue"])
    chroma = np.hypot(cb, cr)
    near_white = rgb.min(-1) >= 240

    def band(t: dict) -> np.ndarray:
        return (off < t["hue"]) & (y > t["light"]) & (chroma > t["chroma"]) & ~near_white

    sure = band(SURE)
    lab, n = nd.label(sure)
    if n:
        # A patch of skin is as coloured as skin all over (mean chroma 32 to 41) and drawn with light and shade (its
        # lightness spreads by 20 to 30). What else falls in the band is paler (warm creases in linen sleeves and foot
        # wraps, about 21) or flat (a highlight on the woodcutter's jerkin, folds in the farmer's tunic: spread 6 to 14,
        # chroma 27 to 33); a flat patch is kept only when as strongly coloured as skin (the shaded side of a bare shin, 41).
        index = range(1, n + 1)
        sizes = nd.sum(sure, lab, index)
        mean_chroma = np.asarray(nd.mean(chroma, lab, index))
        spread = np.asarray(nd.standard_deviation(y, lab, index))
        skin_like = (mean_chroma >= SURE["patch_chroma"]) & ((spread >= SURE["patch_spread"]) | (mean_chroma >= SURE["flat_chroma"]))
        sure = np.isin(lab, np.where((np.asarray(sizes) >= area) & skin_like)[0] + 1)
    return nd.binary_propagation(sure, mask=band(NEAR)).astype(np.float32)


def kept_skin(base: np.ndarray, iris: np.ndarray) -> np.ndarray:
    """
    Skin on the body's own texture, which every outfit keeps at the head and hands: all of it but the drawn features,
    which are dark (brows, lashes, the line of the lips, the cap of hair under the hair) or white (the eyes), and the
    irises. (By colour alone, as for the drawings, the palest skin on the backs of the hands and the cheeks was missed:
    19 December 2026.)
    """
    y = base.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
    sat = base.max(-1).astype(np.int32) - base.min(-1)
    # (Dark below 60: the brows' and lashes' cores. At 85 the shading inside the ear was left out and stayed painted.)
    feature = (y < 60) | ((y > 170) & (sat < 45))
    feature = nd.binary_dilation(feature, iterations=1)
    return np.clip(1.0 - feature - iris, 0, 1).astype(np.float32)


def find_irises(base: np.ndarray, head: np.ndarray) -> Tuple[np.ndarray, List[dict]]:
    """
    The irises on the head: beside each patch of eye white, the dark disk that stands out most from the ring round it.
    The drawn highlight in each is left out, so it stays white. Returns the mask (0 to 1) and each iris found.
    """
    y = base.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
    sat = base.max(-1).astype(np.int32) - base.min(-1)
    white = (y > 170) & (sat < 45) & head
    lab, n = nd.label(white)
    sizes = nd.sum(white, lab, range(1, n + 1)) if n else []
    dark = np.clip((150 - y) / 60, 0, 1)
    H, W = y.shape
    iris = np.zeros((H, W), np.float32)
    found: List[dict] = []
    for i in np.where(np.asarray(sizes) >= 40)[0]:
        cy, cx = nd.center_of_mass(white, lab, i + 1)
        y0, x0 = max(0, int(cy) - 30), max(0, int(cx) - 30)
        sub = dark[y0 : int(cy) + 30, x0 : int(cx) + 30]
        best = None
        for r in range(4, 14):
            ky, kx = np.mgrid[-r - 3 : r + 4, -r - 3 : r + 4]
            d = np.hypot(ky, kx)
            inside = (d <= r) / (d <= r).sum()
            ring = (d > r + 0.5) & (d <= r + 2.5)
            ring = ring / ring.sum()
            s = nd.correlate(sub, inside, mode="constant")
            score = (s - nd.correlate(sub, ring, mode="constant")) * np.sqrt(r)
            j = np.unravel_index(score.argmax(), score.shape)
            if best is None or score[j] > best[0]:
                best = (score[j], r, j[0] + y0, j[1] + x0, float(s[j]))
        _, r, py, px, mean = best
        if mean < 0.6:
            continue  # no iris there (a white that is not an eye's)
        found.append({"at": (int(px), int(py)), "r": int(r), "dark": round(mean, 2)})
        ys, xs = slice(max(0, py - r - 3), py + r + 4), slice(max(0, px - r - 3), px + r + 4)
        gy, gx = np.mgrid[ys, xs]
        disk = np.clip(r + 0.5 - np.hypot(gy - py, gx - px), 0, 1)
        highlight = np.clip((y[ys, xs] - 165) / 25, 0, 1)
        iris[ys, xs] = np.maximum(iris[ys, xs], disk * (1 - highlight))
    return iris, found


def report(mask: np.ndarray, keep: np.ndarray, head: np.ndarray, used: np.ndarray, irises: List[dict]) -> Dict[str, object]:
    """
    Numbers for a mask, on the atlas's own texels: how much of the head and hands is skin (they are skin as the body is
    painted), how much of the painted part, and the irises. Fails when hands or head fall short or an eye has no iris.
    """
    skin = mask[..., 0] / 255.0
    hands = used & (keep > 0.99) & (head < 0.01)
    face = used & (head > 0.99)
    painted = used & (keep < 0.01)
    hands_skin = float(skin[hands].mean()) if hands.any() else 0.0
    head_skin = float(skin[face].mean()) if face.any() else 0.0
    out: Dict[str, object] = {
        "hands": f"{hands_skin:.0%}",
        "head": f"{head_skin:.0%}",
        "painted": f"{float(skin[painted].mean()) if painted.any() else 0.0:.1%}",
        "irises": len([i for i in irises if i["r"] >= 7]),
    }
    out["ok"] = hands_skin >= 0.9 and head_skin >= 0.8 and out["irises"] >= 2
    return out


def overlay(atlas: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """The outfit with its skin washed magenta and its irises cyan, to look at beside it."""
    a = atlas.astype(np.float32)
    s = (mask[..., 0:1] / 255.0) * 0.7
    e = mask[..., 1:2] / 255.0
    a = a * (1 - s) + np.array([255, 0, 220], np.float32) * s
    a = a * (1 - e) + np.array([0, 230, 255], np.float32) * e
    return a.clip(0, 255).astype(np.uint8)
