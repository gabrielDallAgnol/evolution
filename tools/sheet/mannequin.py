# tools/sheet/mannequin.py: see docs/character-checks.md, 'A body of other proportions'. Needs Pillow and numpy.
# A 2x2 sheet (front, back, left side, right side) of a plain mannequin at a given number of heads tall.
import sys, math
from PIL import Image, ImageDraw
HEADS = float(sys.argv[1]); OUT = sys.argv[2]
S = 2000; img = Image.new('RGB', (S, S), 'white'); d = ImageDraw.Draw(img)
H = 860.0; head = H / HEADS
FILL = (190, 190, 190); LINE = (40, 40, 40)
def cap(p, q, w):
    for col, ww in ((LINE, w + 8), (FILL, w)):
        d.line([p, q], fill=col, width=int(ww))
        for (x, y) in (p, q): d.ellipse([x - ww / 2, y - ww / 2, x + ww / 2, y + ww / 2], fill=col)
def ell(cx, cy, rx, ry):
    d.ellipse([cx - rx - 4, cy - ry - 4, cx + rx + 4, cy + ry + 4], fill=LINE); d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=FILL)
def front(cx, floor):
    y = lambda f: floor - f * H
    sh = 0.125 * H; hip = 0.09 * H
    # legs: hip joint at 0.50, knee 0.285, ankle 0.04, feet a little apart
    for s in (-1, 1):
        hx = cx + s * 0.055 * H; ax = cx + s * 0.075 * H
        kx = (hx + ax) / 2
        cap((hx, y(0.50)), (kx, y(0.285)), 0.085 * H); cap((kx, y(0.285)), (ax, y(0.045)), 0.065 * H)
        ell(ax + s * 0.005 * H, y(0.02), 0.035 * H, 0.022 * H)
    # torso: polygon shoulders->waist->hips
    pts = [(cx - sh, y(0.81)), (cx + sh, y(0.81)), (cx + 0.085 * H, y(0.62)), (cx + hip, y(0.50)), (cx - hip, y(0.50)), (cx - 0.085 * H, y(0.62))]
    d.polygon([(px + (4 if px > cx else -4), py) for px, py in pts], fill=LINE); d.polygon(pts, fill=FILL)
    # arms, A-pose 25 degrees out from vertical: upper 0.186H, fore 0.146H, hand 0.10H
    a = math.radians(25)
    for s in (-1, 1):
        x0, y0 = cx + s * (sh - 0.01 * H), y(0.80)
        e = (x0 + s * math.sin(a) * 0.186 * H, y0 + math.cos(a) * 0.186 * H)
        w = (e[0] + s * math.sin(a) * 0.146 * H, e[1] + math.cos(a) * 0.146 * H)
        t = (w[0] + s * math.sin(a) * 0.09 * H, w[1] + math.cos(a) * 0.09 * H)
        cap((x0, y0), e, 0.05 * H); cap(e, w, 0.042 * H); cap(w, t, 0.04 * H)
    cap((cx, y(0.86)), (cx, y(0.80)), 0.06 * H)  # neck
    ell(cx, floor - H + head / 2, head * 0.40, head / 2)  # head, top at H
def side(cx, floor, face):
    y = lambda f: floor - f * H
    cap((cx, y(0.50)), (cx + face * 0.01 * H, y(0.285)), 0.09 * H); cap((cx + face * 0.01 * H, y(0.285)), (cx, y(0.045)), 0.07 * H)
    ell(cx + face * 0.035 * H, y(0.02), 0.06 * H, 0.022 * H)
    pts = [(cx - 0.06 * H, y(0.81)), (cx + 0.07 * H, y(0.81)), (cx + 0.06 * H, y(0.62)), (cx + 0.07 * H, y(0.50)), (cx - 0.07 * H, y(0.50)), (cx - 0.05 * H, y(0.62))]
    pts = [(cx + face * (px - cx), py) for px, py in pts]
    d.polygon(pts, fill=FILL, outline=LINE, width=4)
    cap((cx, y(0.86)), (cx, y(0.80)), 0.06 * H)
    ell(cx + face * 0.01 * H, floor - H + head / 2, head * 0.45, head / 2)
    d.ellipse([cx + face * 0.04 * H - 6, floor - H + head * 0.45 - 6, cx + face * 0.04 * H + 6, floor - H + head * 0.45 + 6], fill=LINE)  # eye: which way it faces
    sx, sy = cx, y(0.79)  # arm hangs straight down, beside the body
    cap((sx, sy), (sx, sy + 0.186 * H), 0.05 * H); cap((sx, sy + 0.186 * H), (sx + face * 0.01 * H, sy + 0.332 * H), 0.042 * H); cap((sx + face * 0.01 * H, sy + 0.332 * H), (sx + face * 0.01 * H, sy + 0.42 * H), 0.04 * H)
floorTop, floorBot = 960, 1940
front(500, floorTop); front(1500, floorTop)
side(500, floorBot, -1); side(1500, floorBot, 1)
img.save(OUT); print('saved', OUT, 'head px', round(head))
