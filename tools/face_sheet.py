"""Fit a drawn sheet of facial expressions onto a body, for the face that changes in play.

Run with Blender (it brings numpy and can read and render the body):

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
        --python tools/face_sheet.py -- --body hero_clean

Reads  public/assets/reference/<body>/face/expressions.jpg   (a 4 x 3 sheet, see docs/face.md)
       public/assets/armour/set_<body>.glb                   (the body, in its bind pose)
Writes public/assets/hero/face/<body>.jpg                     (every face, cut to the same window on the head)
       public/assets/hero/face/<body>.json                    (where that window is on the body, and the report)
       scratch/face/<body>_*.png                             (each face laid on a front picture of the head, to look at)

How a face is put on the head: the body was painted from a front drawing, so its painted eyes sit
where the modelled face expects eyes. The body is pictured from the front with no perspective, its
painted eyes found, and the sheet's calm face is scaled and moved so its eyes land on them. Every
other face on the sheet is first lined up on the calm one (the head, hair and ears are the same in
each, only the features change), so they all land in the same place. The game blends the window in
over the body's own paint (src/game/hero/heroFace.ts).

The report says how far each face had to move to line up, and how well it then matches; a face
that matches badly was drawn at another size or place and should be drawn again.
"""
import argparse
import json
import os
import sys

import bpy
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

# The faces on the sheet, left to right and top to bottom, by the name the game knows them.
CELLS = ['frown', 'calm', 'blink', 'sleepy', 'glance', 'glance_slight', 'effort', 'breath', 'pain', 'happy', 'surprised', 'chew']
# Made from another face by mirroring it about the middle of the face.
MIRRORED = {'glance_other': 'glance'}
REFERENCE = 'calm'

PICTURE = 1024        # pixels across the front picture of the head
PICTURE_SPAN = 0.36   # metres across it
CELL_PX = 512         # pixels across each face in the game's texture
WINDOW = 0.21         # metres across the square window on the head the face fills


def args():
    p = argparse.ArgumentParser()
    p.add_argument('--body', default='hero_clean')
    p.add_argument('--sheet', default=None)
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    return p.parse_args(argv)


def load(path):
    im = bpy.data.images.load(path)
    w, h = im.size
    a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1, :, :3].copy()
    bpy.data.images.remove(im)
    return a


def save(a, path, fmt='PNG'):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    h, w = a.shape[:2]
    rgba = np.concatenate([np.clip(a[..., :3], 0, 1), np.ones((h, w, 1), np.float32)], 2)
    im = bpy.data.images.new('out', w, h, alpha=False)
    im.pixels[:] = rgba[::-1].ravel()
    im.filepath_raw = path
    im.file_format = fmt
    if fmt == 'JPEG':
        bpy.context.scene.render.image_settings.quality = 92
    im.save()
    bpy.data.images.remove(im)


def lum(a):
    return a @ np.array([0.3, 0.59, 0.11], np.float32)


def sample(a, x, y):
    """Bilinear sample of image a at float pixel coordinates (arrays); outside is white."""
    h, w = a.shape[:2]
    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    fx = (x - x0)[..., None]
    fy = (y - y0)[..., None]
    out = np.zeros(x.shape + (3,), np.float32)
    for dx, dy, wt in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        xi = x0 + dx
        yi = y0 + dy
        ok = (xi >= 0) & (xi < w) & (yi >= 0) & (yi < h)
        px = np.ones(x.shape + (3,), np.float32)
        px[ok] = a[yi[ok], xi[ok]]
        out += px * wt
    return out


def runs(v, thr=0.002, least=40):
    on = v > thr
    out, s = [], None
    for i, x in enumerate(on):
        if x and s is None:
            s = i
        if not x and s is not None:
            out.append((s, i))
            s = None
    if s is not None:
        out.append((s, len(on)))
    return [r for r in out if r[1] - r[0] > least]


def shift_between(ref, img):
    """How far img has to move to lie on ref, in pixels (x, y), by phase correlation, to a tenth of a pixel."""
    a = ref - ref.mean()
    b = img - img.mean()
    win = np.outer(np.hanning(a.shape[0]), np.hanning(a.shape[1]))
    fa = np.fft.fft2(a * win)
    fb = np.fft.fft2(b * win)
    r = fa * np.conj(fb)
    r /= np.abs(r) + 1e-9
    c = np.fft.ifft2(r).real
    y, x = np.unravel_index(np.argmax(c), c.shape)

    def sub(m1, m0, p1):
        d = m1 - 2 * m0 + p1
        return 0.0 if abs(d) < 1e-12 else 0.5 * (m1 - p1) / d
    h, w = c.shape
    dy = y + sub(c[(y - 1) % h, x], c[y, x], c[(y + 1) % h, x])
    dx = x + sub(c[y, (x - 1) % w], c[y, x], c[y, (x + 1) % w])
    if dy > h / 2:
        dy -= h
    if dx > w / 2:
        dx -= w
    return float(dx), float(dy)


def iris(a, box):
    """Centre of the darkest tenth of a box (an eye's iris and pupil), in the picture's pixels."""
    x0, y0, x1, y1 = box
    l = lum(a[y0:y1, x0:x1])
    dark = l < np.percentile(l, 10)
    ys, xs = np.nonzero(dark)
    return np.array([x0 + xs.mean(), y0 + ys.mean()])


def render_head(glb):
    """The body in its bind pose seen from the front with no perspective; returns the picture and its frame."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    head = arm.matrix_world @ arm.data.bones['mixamorig:Head'].head_local
    cam_d = bpy.data.cameras.new('front')
    cam_d.type = 'ORTHO'
    cam_d.ortho_scale = PICTURE_SPAN
    cam = bpy.data.objects.new('front', cam_d)
    bpy.context.scene.collection.objects.link(cam)
    cz = head.z + 0.09
    # Blender's -Y is the glTF's +Z, the way the body faces.
    cam.location = (0, -3, cz)
    cam.rotation_euler = (np.pi / 2, 0, 0)
    sc = bpy.context.scene
    sc.camera = cam
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'FLAT'
    sc.display.shading.color_type = 'TEXTURE'
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x = sc.render.resolution_y = PICTURE
    path = os.path.join(ROOT, 'scratch', 'face', '_front.png')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return load(path), cz


def main():
    o = args()
    sheet_path = o.sheet or os.path.join(ROOT, 'public/assets/reference', o.body, 'face/expressions.jpg')
    # The body as built, with its face painted on: once tools/blender/build_hair.py has taken the
    # painted hair and face off the body in play, the copy it keeps is the one with eyes to find.
    glb = os.path.join(ROOT, 'evolution-3d/bodies', f'set_{o.body}_painted.glb')
    if not os.path.exists(glb):
        glb = os.path.join(ROOT, 'public/assets/armour', f'set_{o.body}.glb')
    sheet = load(sheet_path)
    front, cz = render_head(glb)
    mpp = PICTURE_SPAN / PICTURE  # metres per pixel of the front picture

    def to_body(px, py):
        """Front picture pixel -> body (x, height) in metres, in the game's frame (x the same, y up)."""
        return (px - PICTURE / 2) * mpp, cz - (py - PICTURE / 2) * mpp

    # ----- The sheet's cells: four across, three down, found from where the ink is. -----
    ink = lum(sheet) < 0.92
    cols = runs(ink.mean(0))
    rows = runs(ink.mean(1))
    if len(cols) != 4 or len(rows) != 3:
        sys.exit(f'face: the sheet should hold 4 x 3 heads; found {len(cols)} x {len(rows)}')
    boxes = [(c, r) for r in rows for c in cols]
    # Each cell as the same size of window round the middle of its head.
    cw = max(c[1] - c[0] for c in cols) + 40
    ch = max(r[1] - r[0] for r in rows) + 40
    cw += cw % 2
    ch += ch % 2

    def cut(i, dx=0.0, dy=0.0):
        (c0, c1), (r0, r1) = boxes[i]
        x = (c0 + c1) / 2 - cw / 2 + np.arange(cw)[None, :] - dx
        y = (r0 + r1) / 2 - ch / 2 + np.arange(ch)[:, None] - dy
        return sample(sheet, np.broadcast_to(x, (ch, cw)), np.broadcast_to(y, (ch, cw)))

    ref_i = CELLS.index(REFERENCE)
    ref = cut(ref_i)
    report = {'cells': {}}
    faces = {}
    for i, name in enumerate(CELLS):
        raw = cut(i)
        dx, dy = (0.0, 0.0) if i == ref_i else shift_between(lum(ref), lum(raw))
        lined = cut(i, -dx, -dy) if i != ref_i else raw
        # How well the head (everything but the features) matches once lined up: hair and outline.
        hair = lum(ref) < 0.35
        miss = float(np.abs(lum(lined) - lum(ref))[hair].mean())
        faces[name] = lined
        report['cells'][name] = {'moved_px': [round(dx, 1), round(dy, 1)], 'hair_mismatch': round(miss, 3)}

    # ----- Where the calm face's eyes are, and where the body's painted eyes are. -----
    # Search boxes as shares of the cell window and of the front picture; the darkest tenth of each is the iris.
    def white_eye(a, box):
        """An eye on the body, wherever the head sits in the picture: the white of the eye (bright,
        colourless) is found first, and the iris is the dark inside the box round it."""
        h, w = a.shape[:2]
        x0, y0, x1, y1 = int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)
        sub = a[y0:y1, x0:x1]
        white = (lum(sub) > 0.85) & ((sub.max(-1) - sub.min(-1)) < 0.12)
        ys, xs = np.nonzero(white)
        if len(xs) < 30:
            sys.exit('face: found no white of an eye on the body')
        bx0, bx1, by0, by1 = np.percentile(xs, 2), np.percentile(xs, 98), np.percentile(ys, 2), np.percentile(ys, 98)
        return iris(a, (int(x0 + bx0), int(y0 + by0), int(x0 + bx1) + 1, int(y0 + by1) + 1))

    def eyes_in(a, boxes_frac):
        h, w = a.shape[:2]
        return [iris(a, (int(b[0] * w), int(b[1] * h), int(b[2] * w), int(b[3] * h))) for b in boxes_frac]
    sheet_eyes = eyes_in(faces[REFERENCE], [(0.30, 0.48, 0.46, 0.60), (0.54, 0.48, 0.70, 0.60)])
    body_eyes = [white_eye(front, b) for b in ((0.12, 0.12, 0.5, 0.62), (0.5, 0.12, 0.88, 0.62))]
    scale = np.linalg.norm(body_eyes[1] - body_eyes[0]) / np.linalg.norm(sheet_eyes[1] - sheet_eyes[0])
    mid_s = (sheet_eyes[0] + sheet_eyes[1]) / 2
    mid_b = (body_eyes[0] + body_eyes[1]) / 2
    report['eyes'] = {
        'sheet_px': [[round(float(v), 1) for v in e] for e in sheet_eyes],
        'body_px': [[round(float(v), 1) for v in e] for e in body_eyes],
        'scale': round(float(scale), 3),
        'tilt_deg': round(float(np.degrees(np.arctan2(*(sheet_eyes[1] - sheet_eyes[0])[::-1]) - np.arctan2(*(body_eyes[1] - body_eyes[0])[::-1]))), 2),
    }
    # The middle of the face, between the eyes, is the window's middle across; the mirror line too.
    cx_m, _ = to_body(*mid_b)
    eye_h = to_body(*mid_b)[1]

    # The window on the head: square, WINDOW across, its middle across between the eyes and a
    # little under them (it reaches from over the brows to the chin).
    win = {'x0': cx_m - WINDOW / 2, 'x1': cx_m + WINDOW / 2, 'y0': eye_h - 0.125, 'y1': eye_h - 0.125 + WINDOW}

    # ----- Colour: the sheet's skin is lighter than the body's paint; bring it to the body's. -----
    def skin_of(a, box):
        h, w = a.shape[:2]
        p = a[int(box[1] * h):int(box[3] * h), int(box[0] * w):int(box[2] * w)].reshape(-1, 3)
        p = p[(lum(p) > 0.45) & (lum(p) < 0.95)]
        return np.median(p, 0)
    sheet_skin = (skin_of(faces[REFERENCE], (0.30, 0.62, 0.40, 0.68)) + skin_of(faces[REFERENCE], (0.60, 0.62, 0.70, 0.68))) / 2
    body_skin = (skin_of(front, (0.30, 0.52, 0.38, 0.60)) + skin_of(front, (0.62, 0.52, 0.70, 0.60))) / 2
    gain = body_skin / np.maximum(sheet_skin, 1e-3)
    report['skin'] = {'sheet': [round(float(v), 3) for v in sheet_skin], 'body': [round(float(v), 3) for v in body_skin], 'gain': [round(float(v), 3) for v in gain]}

    # The drawn skin is kept as drawn: build_hair.py paints the head the sheet's skin colour, and
    # the body's own is within a few hundredths of it (the report has both).
    def recolour(a):
        return a

    # ----- Each face cut to the window, and the atlas. -----
    u = (np.arange(CELL_PX) + 0.5) / CELL_PX
    bx = win['x0'] + u[None, :] * WINDOW                        # body x across the window
    by = win['y1'] - u[:, None] * WINDOW                        # body height down the window
    bx, by = np.broadcast_arrays(bx, by)
    # body metres -> front picture pixels -> calm face pixels
    fpx = bx / mpp + PICTURE / 2
    fpy = (cz - by) / mpp + PICTURE / 2
    spx = mid_s[0] + (fpx - mid_b[0]) / scale
    spy = mid_s[1] + (fpy - mid_b[1]) / scale
    mirror_x = 2 * mid_s[0] - spx

    names = CELLS + list(MIRRORED)
    ncol = 4
    nrow = (len(names) + ncol - 1) // ncol
    atlas = np.ones((nrow * CELL_PX, ncol * CELL_PX, 3), np.float32)
    for k, name in enumerate(names):
        src = MIRRORED.get(name)
        tile = sample(faces[src], mirror_x, spy) if src else sample(faces[name], spx, spy)
        tile = recolour(tile)
        r, c = divmod(k, ncol)
        atlas[r * CELL_PX:(r + 1) * CELL_PX, c * CELL_PX:(c + 1) * CELL_PX] = tile

    # ----- The cut over the brows, in the last cell -----
    # The sheet draws its own fringe over the forehead; the hair in the game is grown (heroHair.ts)
    # and hangs over the forehead itself, so the drawn faces stop just over the brows. The cut is
    # over the highest brow of any face (the surprised one raises them), and the drawn lock between
    # the brows goes too.
    eye_v = float(np.mean([(win['y1'] - to_body(*e)[1]) / WINDOW for e in body_eyes]))
    U, Vv = np.meshgrid(u, u)
    top = 1.0
    for k, name in enumerate(names):
        src = MIRRORED.get(name)
        tile = sample(faces[src], mirror_x, spy) if src else sample(faces[name], spx, spy)
        dark = (lum(tile) < 0.3) & (Vv > eye_v - 0.17) & (Vv < eye_v - 0.03) & (np.abs(U - 0.5) > 0.08) & (np.abs(U - 0.5) < 0.3)
        rows_dark = dark.sum(1)
        hit = np.nonzero(rows_dark > 6)[0]
        if len(hit):
            top = min(top, u[hit[0]])
    cut_v = top - 0.012
    keep = np.clip((Vv - (cut_v - 0.025)) / 0.025, 0, 1)
    calm = sample(faces[REFERENCE], spx, spy)
    strand = (lum(calm) < 0.3) & (np.abs(U - 0.5) < 0.07) & (Vv < eye_v - 0.035)
    soft = strand.astype(np.float32)
    for _ in range(3):
        soft = np.maximum.reduce([soft, np.roll(soft, 1, 0), np.roll(soft, -1, 0), np.roll(soft, 1, 1), np.roll(soft, -1, 1)])
    keep = keep * (1 - soft)
    report['brow_cut_v'] = round(float(cut_v), 4)
    k = len(names)
    r, c = divmod(k, ncol)
    if r >= nrow:
        sys.exit('face: no cell left for the cut over the brows')
    atlas[r * CELL_PX:(r + 1) * CELL_PX, c * CELL_PX:(c + 1) * CELL_PX] = keep[..., None]

    out_dir = os.path.join(ROOT, 'public/assets/hero/face')
    save(atlas, os.path.join(out_dir, f'{o.body}.jpg'), 'JPEG')

    # Where the features are in the window (0..1 across and down), for the game's mask and split.
    def in_window(px, py):
        x, y = to_body(px, py)
        return (x - win['x0']) / WINDOW, (win['y1'] - y) / WINDOW
    eye_l = in_window(*body_eyes[0])
    eye_r = in_window(*body_eyes[1])
    layout = {
        'body': o.body,
        'window': {k: round(float(v), 5) for k, v in win.items()},
        'cols': ncol,
        'rows': nrow,
        'cells': {n: k for k, n in enumerate(names)},
        # The last cell is not a face: white where a face shows, black over the brows where it does not.
        'keep': len(names),
        'eyes': [[round(float(v), 4) for v in eye_l], [round(float(v), 4) for v in eye_r]],
        # The mask: an ellipse in the window (0..1, down) that takes in brows, eyes, nose and mouth,
        # with its edge softened over `feather`. The eyes and brows come from one face and the
        # mouth from another, changing over at `split` (down the window), over `split_band`.
        'mask': {'cx': 0.5, 'cy': 0.55, 'rx': 0.53, 'ry': 0.44, 'feather': 0.12},
        'split': 0.74,
        'split_band': 0.04,
        'report': report,
    }
    with open(os.path.join(out_dir, f'{o.body}.json'), 'w') as f:
        json.dump(layout, f, indent=2)

    # ----- Pictures to look at: each face laid on the front picture as the game will lay it. -----
    m = layout['mask']
    U, V = np.meshgrid(u, u)
    e = np.sqrt(((U - m['cx']) / m['rx']) ** 2 + ((V - m['cy']) / m['ry']) ** 2)
    alpha = (np.clip((1 - e) / m['feather'], 0, 1) * keep)[..., None]
    # Window pixels on the front picture.
    x0p = int(round(win['x0'] / mpp + PICTURE / 2))
    y0p = int(round((cz - win['y1']) / mpp + PICTURE / 2))
    span = int(round(WINDOW / mpp))
    idx = np.clip(((np.arange(span) + 0.5) / span * CELL_PX).astype(int), 0, CELL_PX - 1)
    previews = []
    for k, name in enumerate(names):
        r, c = divmod(k, ncol)
        tile = atlas[r * CELL_PX:(r + 1) * CELL_PX, c * CELL_PX:(c + 1) * CELL_PX][idx][:, idx]
        al = alpha[idx][:, idx]
        pic = front.copy()
        region = pic[y0p:y0p + span, x0p:x0p + span]
        pic[y0p:y0p + span, x0p:x0p + span] = region * (1 - al) + tile * al
        crop = pic[y0p - 40:y0p + span + 40, x0p - 40:x0p + span + 40]
        previews.append(crop)
    # One sheet of all of them, the body's own face first.
    own = front[y0p - 40:y0p + span + 40, x0p - 40:x0p + span + 40]
    tiles = [own] + previews
    th, tw = own.shape[:2]
    pc = 5
    pr = (len(tiles) + pc - 1) // pc
    board = np.ones((pr * th, pc * tw, 3), np.float32)
    for k, t in enumerate(tiles):
        r, c = divmod(k, pc)
        board[r * th:(r + 1) * th, c * tw:(c + 1) * tw] = t
    save(board, os.path.join(ROOT, 'scratch', 'face', f'{o.body}_on_body.png'))

    print('FACE', json.dumps(report))
    print('FACE window', layout['window'], 'eyes', layout['eyes'])
    bad = [n for n, c in report['cells'].items() if c['hair_mismatch'] > 0.12 or max(map(abs, c['moved_px'])) > 40]
    if bad:
        print('FACE WARNING: these faces do not line up with the calm one; draw them again:', bad)


main()
