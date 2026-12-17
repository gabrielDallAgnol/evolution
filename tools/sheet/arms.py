# tools/sheet/arms.py: see docs/character-checks.md, 'A body of other proportions'. Needs Pillow and numpy.
# Lengthens each arm of a turnaround sheet along its own line: the arm is found by flood fill from a seed (bounded by
# its dark outline), lifted off, stretched between `a` and the wrist so the hand moves `L` px further, and laid back
# over the body with what was behind it filled in from each side.
import sys, json
from collections import deque
import numpy as np
from PIL import Image
src, out, cfg = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
H, W = img.shape[:2]
lum = img.mean(2)
res = img.copy()
def bilinear(q, ys, xs):
    ys = np.clip(ys, 0, H - 1.001); xs = np.clip(xs, 0, W - 1.001)
    y0 = ys.astype(int); x0 = xs.astype(int); fy = ys - y0; fx = xs - x0
    if q.ndim == 3: fy = fy[..., None]; fx = fx[..., None]
    return q[y0, x0] * (1 - fy) * (1 - fx) + q[y0, x0 + 1] * (1 - fy) * fx + q[y0 + 1, x0] * fy * (1 - fx) + q[y0 + 1, x0 + 1] * fy * fx
for arm in cfg['arms']:
    S, F = np.array(arm['shoulder'], float), np.array(arm['tip'], float)
    d = (F - S) / np.linalg.norm(F - S); nrm = np.array([-d[1], d[0]])
    ta, tw, tf, L, half = arm['a'], arm['wrist'], np.linalg.norm(F - S), cfg['L'], arm['half']
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rel_x, rel_y = xx - S[0], yy - S[1]
    T_ = rel_x * d[0] + rel_y * d[1]; N_ = rel_x * nrm[0] + rel_y * nrm[1]
    corridor = (T_ > ta) & (T_ < tf + 25) & (np.abs(N_) < half)
    # the arm: flood fill of light pixels from the seed, inside the corridor, then grown to take in its outline
    fill = np.zeros((H, W), bool); q = deque([tuple(arm['seed'][::-1])])
    ok = corridor & (lum > cfg['line']) & (img.min(2) < 236)
    while q:
        y, x = q.popleft()
        if y < 0 or x < 0 or y >= H or x >= W or fill[y, x] or not ok[y, x]: continue
        fill[y, x] = True; q.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
    m = fill.copy()
    for _ in range(cfg['grow']):
        g = m.copy(); g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]; m = g & corridor
    # what is behind the arm: each lifted pixel takes the nearest kept pixel along its row, blended from both sides
    back = res.copy()
    for y in np.where(m.any(1))[0]:
        row = m[y]; xs_ = np.where(row)[0]
        runs = np.split(xs_, np.where(np.diff(xs_) > 1)[0] + 1)
        for r in runs:
            l, rr = r[0] - cfg['skip'], r[-1] + cfg['skip']
            cl = back[y, max(l, 0)]; cr = back[y, min(rr, W - 1)]
            w = (r - l) / (rr - l)
            r = np.arange(r[0] - cfg['skip'] + 1, r[-1] + cfg['skip']); w = (r - l) / (rr - l)
            back[y, r] = cl[None] * (1 - w[:, None]) + cr[None] * w[:, None]
    # the arm stretched: output distance t along the arm -> source distance
    k = (tw - ta + L) / (tw - ta)
    t_src = np.where(T_ <= ta, T_, np.where(T_ <= ta + (tw - ta) * k, ta + (T_ - ta) / k, T_ - L))
    sx = xx - (T_ - t_src) * d[0]; sy = yy - (T_ - t_src) * d[1]
    arm_rgb = bilinear(img, sy, sx); alpha = bilinear(m.astype(np.float32), sy, sx)
    region = (T_ > ta) & (T_ < tf + L + 25) & (np.abs(N_) < half)
    alpha = np.where(region, alpha, 0)[..., None]
    res = np.where(m[..., None], back, res)
    res = res * (1 - alpha) + arm_rgb * alpha
    print(arm['name'], 'lifted px', int(m.sum()))
Image.fromarray(np.clip(res, 0, 255).astype(np.uint8)).save(out)
print('saved', out)
