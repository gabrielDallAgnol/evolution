# tools/sheet/reproportion.py: see docs/character-checks.md, 'A body of other proportions'. Needs Pillow and numpy.
# Re-proportions a 2x2 turnaround sheet. Per view: head scaled about the neck (blending to 1 through the neck), a band
# of the legs stretched, then the figure scaled to `fit` px tall with its floor at `floor` px down its quarter.
import sys, json
import numpy as np
from PIL import Image
src, out, cfg = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
img = Image.open(src).convert('RGB'); S = img.size[0]; Q = S // 2
im = np.asarray(img).astype(np.float32)
res = np.full_like(im, 255.0)
PAD = 300
def bilinear(q, ys, xs):
    h, w = q.shape[:2]
    ok = (ys >= 0) & (ys <= h - 1.001) & (xs >= 0) & (xs <= w - 1.001)
    ys = np.clip(ys, 0, h - 1.001); xs = np.clip(xs, 0, w - 1.001)
    y0 = ys.astype(int); x0 = xs.astype(int); fy = (ys - y0)[..., None]; fx = (xs - x0)[..., None]
    v = (q[y0, x0] * (1 - fy) * (1 - fx) + q[y0, x0 + 1] * (1 - fy) * fx + q[y0 + 1, x0] * fy * (1 - fx) + q[y0 + 1, x0 + 1] * fy * fx)
    v[~ok] = 255.0
    return v
report = []
for v in cfg['views']:
    qx, qy = v['quarter'][0] * Q, v['quarter'][1] * Q
    q = np.full((Q + PAD, Q, 3), 255.0, np.float32); q[PAD:] = im[qy:qy + Q, qx:qx + Q]
    h, w = q.shape[:2]
    chin, neck = v['chin'] - qy + PAD, v['neck'] - qy + PAD
    bands = [(x - qy + PAD, y - qy + PAD, l) for x, y, l in v['bands']]
    s, win = v['head'], cfg['window']
    ink = q.mean(2) < 200
    cols = np.where(ink[chin + 8])[0]; mid = np.where(ink[chin - 40])[0].mean()
    near = cols[np.abs(cols - mid) < 90]; cx = (near.min() + near.max()) / 2 if len(near) else mid
    rows = np.arange(h, dtype=np.float32)
    sv = np.ones(h, np.float32)
    sv[:chin] = s
    t = np.clip((rows - chin) / max(1, neck - chin), 0, 1)
    bl = (rows >= chin) & (rows < neck); sv[bl] = s + (1 - s) * t[bl]
    sh = sv.copy()
    for a, b, L in bands: sv[a:b] *= (b - a + L) / (b - a)
    top_edge = h - np.cumsum(sv[::-1])[::-1]
    src_y = np.interp(np.arange(h, dtype=np.float32) + 0.5, top_edge + sv / 2, rows)
    xs = np.arange(w, dtype=np.float32)
    Y = np.repeat(src_y[:, None], w, 1)
    shr = np.interp(src_y, rows, sh)[:, None]
    inbl = ((src_y >= chin) & (src_y < neck))[:, None]
    wgt = np.clip(1 - (np.abs(xs[None, :] - cx) - win) / 20, 0, 1)
    eff = np.where(inbl, 1 + (shr - 1) * wgt, shr)
    warped = bilinear(q, Y, cx + (xs[None, :] - cx) / eff)
    # fit: scale about the floor centre so the figure is `fit` tall with its soles at `floor`
    m = warped.mean(2) < 200; r = np.where(m.any(1))[0]; c = np.where(m.any(0))[0]
    top, bot = r[0], r[-1]; fcx = (c[0] + c[-1]) / 2
    f = cfg['fit'] / (bot - top)
    oy, ox = np.mgrid[0:Q, 0:Q].astype(np.float32)
    sy = bot + (oy - cfg['floor']) / f; sx = fcx + (ox - Q / 2) / f
    res[qy:qy + Q, qx:qx + Q] = bilinear(warped, sy, sx)
    newchin = cfg['floor'] - (bot - (chin - (rows[chin] - top_edge[chin]))) * f
    head_px = (chin - np.searchsorted(np.cumsum(sv), 0)) and None
    report.append((v['name'], round(float(f), 3)))
Image.fromarray(np.clip(res, 0, 255).astype(np.uint8)).save(out)
print('saved', out, report)
