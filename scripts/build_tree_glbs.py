#!/usr/bin/env python3
"""Build stylized, hand-painted 3D .glb meshes under public/assets/land/ derived from
the 2D tree concept sheets (public/assets/reference/land/trees/), sized accurately against
the 1.65 m hero (hero_master.glb).

Every cuttable tree GLB contains two named child nodes:
  - `stump` (y = 0 .. 0.65 m, flared roots + pale heartwood cut cap)
  - `upper` (pivoted at y = 0.65 m so chopping can wobble and fell it cleanly)

Run:
    python3 scripts/build_tree_glbs.py
"""
import io
import json
import math
import os
import random
import struct
from PIL import Image, ImageDraw

REF_DIR = "public/assets/reference/land/trees"
OUT_DIR = "public/assets/land"
CUT_Y = 0.65  # Metres above ground: waist/hip chop line on the 1.65 m hero


# =============================================================================
# LOW-LEVEL VECTOR & MESH BUILDER
# =============================================================================

def v_add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def v_sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def v_mul(a, s): return (a[0] * s, a[1] * s, a[2] * s)
def v_dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def v_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )
def v_len(a): return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])
def v_norm(a):
    l = v_len(a)
    return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-8 else (0.0, 1.0, 0.0)


class MeshPart:
    """Accumulates vertices, smooth/creased normals, UVs, and triangle indices."""

    def __init__(self, name):
        self.name = name
        self.pos = []
        self.nrm = []
        self.uv = []
        self.idx = []

    def add_mesh(self, positions, uvs, triangles, flat_normals=False):
        base = len(self.pos)
        if flat_normals:
            for i0, i1, i2 in triangles:
                p0, p1, p2 = positions[i0], positions[i1], positions[i2]
                n = v_norm(v_cross(v_sub(p1, p0), v_sub(p2, p0)))
                k = len(self.pos)
                self.pos.extend([p0, p1, p2])
                self.nrm.extend([n, n, n])
                self.uv.extend([uvs[i0], uvs[i1], uvs[i2]])
                self.idx.extend([k, k + 1, k + 2])
            return

        # Smooth area-weighted vertex normals
        acc = [(0.0, 0.0, 0.0)] * len(positions)
        for i0, i1, i2 in triangles:
            p0, p1, p2 = positions[i0], positions[i1], positions[i2]
            fn = v_cross(v_sub(p1, p0), v_sub(p2, p0))
            acc[i0] = v_add(acc[i0], fn)
            acc[i1] = v_add(acc[i1], fn)
            acc[i2] = v_add(acc[i2], fn)
        self.pos.extend(positions)
        self.nrm.extend([v_norm(n) for n in acc])
        self.uv.extend(uvs)
        for i0, i1, i2 in triangles:
            self.idx.extend([base + i0, base + i1, base + i2])

    def translate(self, dx, dy, dz):
        self.pos = [(p[0] + dx, p[1] + dy, p[2] + dz) for p in self.pos]

    def tri_count(self):
        return len(self.idx) // 3


# =============================================================================
# ORGANIC GEOMETRY PRIMITIVES (TRUNKS, FLARED ROOTS, BRANCHES, FOLIAGE PUFFS)
# =============================================================================

def add_tube(
    part: MeshPart,
    rings,  # list of (center=(x,y,z), radius, v_coord, root_flare, noise_amp)
    radial_segs=10,
    u_range=(0.02, 0.48),
    cap_top=False,
    cap_bottom=False,
    cap_uv_center=(0.75, 0.75),
    cap_uv_radius=0.21,
    seed=1,
    root_lobes=5,
    top_notch=0.0,
):
    """Swept organic bark tube along an arbitrary 3D spine with optional root buttresses & heartwood caps."""
    rng = random.Random(seed)
    n_rings = len(rings)
    positions = []
    uvs = []
    triangles = []

    # Build smooth parallel-transport-like frames along spine
    frames = []
    prev_t = None
    for i in range(n_rings):
        c = rings[i][0]
        if i == 0:
            tan = v_norm(v_sub(rings[1][0], c))
        elif i == n_rings - 1:
            tan = v_norm(v_sub(c, rings[i - 1][0]))
        else:
            tan = v_norm(v_sub(rings[i + 1][0], rings[i - 1][0]))
        ref = (1.0, 0.0, 0.0) if abs(tan[0]) < 0.85 else (0.0, 0.0, 1.0)
        if prev_t is not None:
            # Project previous right vector to keep twist minimal
            r_prev = frames[-1][0]
            proj = v_sub(r_prev, v_mul(tan, v_dot(r_prev, tan)))
            right = v_norm(proj) if v_len(proj) > 1e-4 else v_norm(v_cross(tan, ref))
        else:
            right = v_norm(v_cross(tan, ref))
        fwd = v_norm(v_cross(right, tan))
        frames.append((right, fwd, tan))
        prev_t = tan

    phase = rng.uniform(0, math.tau)
    ring_verts = []
    for ri, (center, rad, v_coord, flare, n_amp) in enumerate(rings):
        right, fwd, tan = frames[ri]
        row = []
        for s in range(radial_segs + 1):
            frac = s / radial_segs
            ang = frac * math.tau
            # Organic root flare lobes + bark undulation
            lobe = 1.0 + flare * (0.45 + 0.55 * math.cos(ang * root_lobes + phase)) ** 2
            wob = 1.0 + n_amp * math.sin(ang * 3.0 + ri * 1.1 + phase)
            r = rad * lobe * wob
            # Optional V-notch bevel at top of stump
            y_off = 0.0
            if ri == n_rings - 1 and top_notch > 0.0:
                y_off = -top_notch * max(0.0, math.cos(ang - 0.35))
            dir_v = v_add(v_mul(right, math.cos(ang)), v_mul(fwd, math.sin(ang)))
            p = v_add(center, v_mul(dir_v, r))
            if y_off != 0.0:
                p = v_add(p, v_mul(tan, y_off))
            positions.append(p)
            u = u_range[0] + (u_range[1] - u_range[0]) * frac
            uvs.append((u, v_coord))
            row.append(len(positions) - 1)
        ring_verts.append(row)

    for ri in range(n_rings - 1):
        for s in range(radial_segs):
            a = ring_verts[ri][s]
            b = ring_verts[ri][s + 1]
            c = ring_verts[ri + 1][s]
            d = ring_verts[ri + 1][s + 1]
            triangles.append((a, c, b))
            triangles.append((b, c, d))

    part.add_mesh(positions, uvs, triangles, flat_normals=False)

    # Separate crisp-normal heartwood caps so cut wood rings read razor-sharp under toon lighting
    if cap_top:
        c_pos, _, _, _, _ = rings[-1]
        cap_p = [c_pos]
        cap_uv = [cap_uv_center]
        cap_t = []
        top_row = ring_verts[-1]
        for s in range(radial_segs):
            p = positions[top_row[s]]
            ang = (s / radial_segs) * math.tau
            cap_p.append(p)
            cap_uv.append((
                cap_uv_center[0] + math.cos(ang) * cap_uv_radius,
                cap_uv_center[1] + math.sin(ang) * cap_uv_radius,
            ))
        for s in range(radial_segs):
            i1 = 1 + s
            i2 = 1 + ((s + 1) % radial_segs)
            cap_t.append((0, i2, i1))
        part.add_mesh(cap_p, cap_uv, cap_t, flat_normals=True)

    if cap_bottom:
        c_pos, _, _, _, _ = rings[0]
        cap_p = [c_pos]
        cap_uv = [cap_uv_center]
        cap_t = []
        bot_row = ring_verts[0]
        for s in range(radial_segs):
            p = positions[bot_row[s]]
            ang = (s / radial_segs) * math.tau
            cap_p.append(p)
            cap_uv.append((
                cap_uv_center[0] + math.cos(ang) * cap_uv_radius,
                cap_uv_center[1] + math.sin(ang) * cap_uv_radius,
            ))
        for s in range(radial_segs):
            i1 = 1 + s
            i2 = 1 + ((s + 1) % radial_segs)
            cap_t.append((0, i1, i2))
        part.add_mesh(cap_p, cap_uv, cap_t, flat_normals=True)


def add_foliage_puff(
    part: MeshPart,
    center,
    rx,
    ry,
    rz,
    uv_rect=(0.54, 0.04, 0.96, 0.46),
    subdiv_lon=10,
    subdiv_lat=6,
    seed=1,
    bump=0.16,
):
    """Chunky sculpted cel-shaded leaf cluster puff (organic scalloped blob, NOT a smooth sphere)."""
    rng = random.Random(seed)
    ph1, ph2, ph3 = rng.uniform(0, 6.28), rng.uniform(0, 6.28), rng.uniform(0, 6.28)
    positions = []
    uvs = []
    triangles = []

    u0, v0, u1, v1 = uv_rect
    for lat in range(subdiv_lat + 1):
        vf = lat / subdiv_lat
        theta = vf * math.pi  # 0 (top) .. pi (bottom)
        sin_t = math.sin(theta)
        cos_t = math.cos(theta)
        for lon in range(subdiv_lon + 1):
            uf = lon / subdiv_lon
            phi = uf * math.tau
            nx = sin_t * math.cos(phi)
            ny = cos_t
            nz = sin_t * math.sin(phi)
            # Chunky multi-lobe leaf silhouette (flattened slightly underneath like storybook canopies)
            scallop = (
                1.0
                + bump * math.sin(phi * 5.0 + ph1) * sin_t
                + bump * 0.7 * math.cos(theta * 4.0 + phi * 2.0 + ph2)
                + bump * 0.4 * math.sin(phi * 3.0 - theta * 3.0 + ph3)
            )
            flat_bot = 0.72 if ny < 0 else 1.0
            px = center[0] + nx * rx * scallop
            py = center[1] + ny * ry * scallop * flat_bot
            pz = center[2] + nz * rz * scallop
            positions.append((px, py, pz))
            # Map UVs across the painted foliage quadrant (top brighter, bottom deeper shade)
            uvs.append((u0 + (u1 - u0) * uf, v0 + (v1 - v0) * vf))

    stride = subdiv_lon + 1
    for lat in range(subdiv_lat):
        for lon in range(subdiv_lon):
            a = lat * stride + lon
            b = a + 1
            c = (lat + 1) * stride + lon
            d = c + 1
            if lat > 0:
                triangles.append((a, b, c))
            if lat < subdiv_lat - 1:
                triangles.append((b, d, c))
    part.add_mesh(positions, uvs, triangles, flat_normals=False)


def add_pine_bough_tier(
    part: MeshPart,
    y_top,
    y_bot,
    r_top,
    r_bot,
    cx=0.0,
    cz=0.0,
    lobes=7,
    uv_rect=(0.54, 0.04, 0.96, 0.46),
    seed=1,
    asym_x=0.0,
    asym_z=0.0,
):
    """Drooping scalloped pine/spruce bough skirt with chunky serrated frond tips."""
    rng = random.Random(seed)
    phase = rng.uniform(0, math.tau)
    segs = lobes * 2
    u0, v0, u1, v1 = uv_rect
    positions = []
    uvs = []
    triangles = []

    rings_def = [
        (y_top, r_top, 0.0, 0.0),
        (y_top * 0.58 + y_bot * 0.42, r_top * 0.35 + r_bot * 0.65, 0.48, 0.14),
        (y_bot, r_bot, 1.0, 0.28),
        (y_bot + 0.08, r_bot * 0.32, 0.95, 0.0),  # tucked dark underside closure
    ]
    rows = []
    for ri, (yy, rr, vf, serrate) in enumerate(rings_def):
        row = []
        for s in range(segs + 1):
            uf = s / segs
            ang = uf * math.tau + phase
            is_tip = (s % 2 == 0)
            rad = rr * (1.0 + serrate if is_tip else 1.0 - serrate * 0.65)
            droop = -0.14 * serrate if is_tip and ri == 2 else 0.0
            dx = math.cos(ang) * rad + asym_x * vf
            dz = math.sin(ang) * rad + asym_z * vf
            positions.append((cx + dx, yy + droop, cz + dz))
            uvs.append((u0 + (u1 - u0) * uf, v0 + (v1 - v0) * vf))
            row.append(len(positions) - 1)
        rows.append(row)

    for ri in range(len(rows) - 1):
        for s in range(segs):
            a, b = rows[ri][s], rows[ri][s + 1]
            c, d = rows[ri + 1][s], rows[ri + 1][s + 1]
            triangles.append((a, b, c))
            triangles.append((b, d, c))

    part.add_mesh(positions, uvs, triangles, flat_normals=False)


def add_branch(part: MeshPart, p0, p1, p2, r0, r1, r2, segs=6, seed=1):
    """Curved 3-point branch segment."""
    rings = []
    for i in range(5):
        t = i / 4.0
        omt = 1.0 - t
        cx = omt * omt * p0[0] + 2 * omt * t * p1[0] + t * t * p2[0]
        cy = omt * omt * p0[1] + 2 * omt * t * p1[1] + t * t * p2[1]
        cz = omt * omt * p0[2] + 2 * omt * t * p1[2] + t * t * p2[2]
        r = omt * omt * r0 + 2 * omt * t * r1 + t * t * r2
        rings.append(((cx, cy, cz), max(0.018, r), 0.1 + 0.8 * t, 0.0, 0.06))
    add_tube(part, rings, radial_segs=segs, cap_top=True, seed=seed, cap_uv_center=(0.25, 0.5), cap_uv_radius=0.05)


# =============================================================================
# HAND-PAINTED 1024x1024 TEXTURE ATLAS GENERATOR (SAMPLED FROM 2D CONCEPTS)
# =============================================================================

def sample_concept_palette(png_name, fallback_bark, fallback_leaf):
    """Sample dominant non-white bark & leaf RGB tones directly from our 2D concept PNG."""
    path = os.path.join(REF_DIR, png_name)
    if not os.path.isfile(path):
        return fallback_bark, fallback_leaf
    im = Image.open(path).convert("RGB").resize((128, 128), Image.BILINEAR)
    px = im.load()
    greens = []
    browns = []
    for y in range(128):
        for x in range(128):
            r, g, b = px[x, y]
            if r > 235 and g > 235 and b > 235:
                continue
            if r < 40 and g < 40 and b < 40:
                continue
            if g > r + 4 and g > b + 6:
                greens.append((r, g, b))
            elif r >= g and r > b:
                browns.append((r, g, b))
    def avg(lst, fb):
        if len(lst) < 15:
            return fb
        return (
            sum(c[0] for c in lst) // len(lst),
            sum(c[1] for c in lst) // len(lst),
            sum(c[2] for c in lst) // len(lst),
        )
    return avg(browns, fallback_bark), avg(greens, fallback_leaf)


def tint(rgb, mult):
    return tuple(max(0, min(255, int(c * mult))) for c in rgb)


def make_tree_atlas(species: str, bark_rgb, leaf_rgb, seed=1) -> bytes:
    """Paint a 1024x1024 cel-shaded dark-fantasy atlas:
      - Left half  (x=0..512):    Bark (birch streaks / pine plates / oak furrows / dead cracks + root moss)
      - Top-right  (x=512..1024, y=0..512):   Layered hand-painted cel-shaded foliage clusters
      - Bot-right  (x=512..1024, y=512..1024): Pale ringed heartwood cross-section for stumps & log ends
    """
    rng = random.Random(seed)
    W = H = 1024
    im = Image.new("RGB", (W, H), bark_rgb)
    g = ImageDraw.Draw(im)

    # ----- 1. BARK (x = 0..512, y = 0..1024) -----
    if species == "birch":
        g.rectangle([0, 0, 512, 1024], fill=(224, 214, 196))
        # Subtle vertical warm-grey shading bands
        for x in range(0, 512, 32):
            col = (212, 202, 184) if (x // 32) % 2 == 0 else (232, 224, 208)
            g.rectangle([x, 0, x + 32, 1024], fill=col)
        # Signature dark horizontal charcoal birch lenticels & knots
        for _ in range(135):
            bx = rng.randint(8, 460)
            by = rng.randint(12, 990)
            bw = rng.randint(24, 96)
            bh = rng.randint(4, 11)
            g.rounded_rectangle([bx, by, bx + bw, by + bh], radius=3, fill=(58, 49, 43))
        for _ in range(14):
            kx, ky = rng.randint(30, 480), rng.randint(80, 920)
            g.polygon([(kx - 18, ky), (kx, ky - 11), (kx + 20, ky + 2), (kx, ky + 12)], fill=(72, 58, 46), outline=(28, 22, 18))
        # Dark earthy collar near root base (y = 860..1024)
        for y in range(860, 1024, 8):
            t = (y - 860) / 164.0
            c = (int(220 * (1 - t) + 78 * t), int(210 * (1 - t) + 64 * t), int(192 * (1 - t) + 48 * t))
            g.rectangle([0, y, 512, y + 8], fill=c)
    elif species == "pine":
        g.rectangle([0, 0, 512, 1024], fill=bark_rgb)
        # Reddish-brown scaly bark plates
        for row in range(0, 1024, 56):
            off = (row // 56 % 2) * 32
            for col in range(-32, 512, 64):
                x0, y0 = col + off + rng.randint(-6, 6), row + rng.randint(-5, 5)
                x1, y1 = x0 + rng.randint(44, 62), y0 + rng.randint(42, 56)
                c = tint(bark_rgb, rng.uniform(0.84, 1.16))
                g.rounded_rectangle([x0, y0, x1, y1], radius=8, fill=c, outline=tint(bark_rgb, 0.42), width=3)
        # Warm amber resin droplets matching stump_pine.png
        for _ in range(18):
            rx, ry = rng.randint(20, 490), rng.randint(60, 960)
            g.ellipse([rx - 7, ry - 11, rx + 7, ry + 11], fill=(214, 154, 62), outline=(64, 38, 16), width=2)
    else:
        # Oak & Dead Snag: deep hand-inked vertical bark furrows
        g.rectangle([0, 0, 512, 1024], fill=bark_rgb)
        for i in range(42):
            x = int((i + 0.5) * 512 / 42) + rng.randint(-5, 5)
            w = rng.randint(10, 26)
            col = tint(bark_rgb, rng.uniform(0.76, 1.16))
            g.rectangle([x - w // 2, 0, x + w // 2, 1024], fill=col)
            # Wavy dark-ink bark groove line
            pts = []
            for y in range(0, 1025, 64):
                pts.append((x + rng.randint(-7, 7), y))
            g.line(pts, fill=tint(bark_rgb, 0.36), width=rng.randint(2, 4))
        # Moss clumps near roots/lower bark (Oak & Sapling)
        if species in ("oak_a", "oak_b", "sapling"):
            for _ in range(28):
                mx = rng.randint(12, 496)
                my = rng.randint(680, 1000)
                mr = rng.randint(14, 34)
                g.ellipse([mx - mr, my - mr * 0.7, mx + mr, my + mr * 0.7], fill=(102, 126, 64), outline=(42, 52, 26), width=2)
        elif species == "dead":
            # Warm-ochre shelf mushroom tint band near bottom corner for shelf fungi UVs
            g.rectangle([0, 900, 160, 1024], fill=(186, 134, 68))
            g.rectangle([0, 960, 160, 1024], fill=(124, 82, 38))

    # ----- 2. FOLIAGE CLUSTERS (x = 512..1024, y = 0..512) -----
    # Top (v near 0) sunlit highlights -> midtone -> bottom (v near 0.5) deep canopy shadow!
    for y in range(0, 512, 4):
        t = y / 512.0
        mult = 1.18 * (1 - t) + 0.66 * t
        g.rectangle([512, y, 1024, y + 4], fill=tint(leaf_rgb, mult))
    # Painted overlapping leaf scallops with crisp dark-ink curved strokes
    for _ in range(190):
        lx = rng.randint(524, 1012)
        ly = rng.randint(12, 496)
        lr = rng.randint(14, 34)
        t = ly / 512.0
        base_m = (1.24 * (1 - t) + 0.72 * t) * rng.uniform(0.90, 1.12)
        fill_c = tint(leaf_rgb, base_m)
        if species == "oak_b" and ly < 220 and rng.random() < 0.34:
            # Subtle sunlit russet-olive autumn highlights matching Oak B!
            fill_c = (
                min(255, int(fill_c[0] * 1.24 + 14)),
                min(255, int(fill_c[1] * 1.04)),
                max(0, int(fill_c[2] * 0.76)),
            )
        out_c = tint(leaf_rgb, 0.35)
        g.ellipse([lx - lr, ly - int(lr * 0.78), lx + lr, ly + int(lr * 0.78)], fill=fill_c, outline=out_c, width=2)

    # ----- 3. PALE HEARTWOOD CUT RINGS (x = 512..1024, y = 512..1024) -----
    cx, cy = 768, 768
    g.rectangle([512, 512, 1024, 1024], fill=tint(bark_rgb, 0.85))
    g.ellipse([cx - 236, cy - 236, cx + 236, cy + 236], fill=(224, 198, 152), outline=(44, 30, 18), width=10)
    for r in range(214, 18, -22):
        ring_c = (214, 184, 136) if (r // 22) % 2 == 0 else (232, 208, 164)
        g.ellipse([cx - r, cy - r, cx + r, cy + r], fill=ring_c, outline=(136, 102, 64), width=3)
    # Crisp radial axe-split cracks
    for ang in (0.4, 2.2, 4.1, 5.4):
        x1 = cx + int(math.cos(ang) * 230)
        y1 = cy + int(math.sin(ang) * 230)
        x0 = cx + int(math.cos(ang) * 78)
        y0 = cy + int(math.sin(ang) * 78)
        g.line([(x0, y0), (x1, y1)], fill=(66, 44, 26), width=5)

    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=88, optimize=True)
    return buf.getvalue()


# =============================================================================
# GLB 2.0 BINARY EXPORTER (ZERO EXTERNAL DEPENDENCIES)
# =============================================================================

def pad4(b: bytes, pad_byte=b"\x00") -> bytes:
    rem = len(b) % 4
    return b if rem == 0 else b + pad_byte * (4 - rem)


def export_glb(filepath: str, nodes_spec, jpeg_bytes: bytes, tex_name: str):
    """Export one or more named MeshPart nodes (with optional local translation) + embedded JPEG texture to GLB 2.0."""
    bin_chunks = []
    buffer_views = []
    accessors = []
    meshes = []
    nodes = []
    root_children = []

    def append_bytes(data: bytes, target=None):
        offset = sum(len(c) for c in bin_chunks)
        padded = pad4(data)
        bin_chunks.append(padded)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(data)}
        if target is not None:
            bv["target"] = target
        buffer_views.append(bv)
        return len(buffer_views) - 1

    # Embed texture image in bufferView 0
    img_bv = append_bytes(jpeg_bytes)

    for part, translation in nodes_spec:
        if not part.idx:
            continue
        p_bytes = struct.pack(f"<{len(part.pos) * 3}f", *[c for p in part.pos for c in p])
        n_bytes = struct.pack(f"<{len(part.nrm) * 3}f", *[c for n in part.nrm for c in n])
        t_bytes = struct.pack(f"<{len(part.uv) * 2}f", *[c for u in part.uv for c in u])
        i_bytes = struct.pack(f"<{len(part.idx)}I", *part.idx)

        p_bv = append_bytes(p_bytes, 34962)
        n_bv = append_bytes(n_bytes, 34962)
        t_bv = append_bytes(t_bytes, 34962)
        i_bv = append_bytes(i_bytes, 34963)

        xs = [p[0] for p in part.pos]
        ys = [p[1] for p in part.pos]
        zs = [p[2] for p in part.pos]

        p_acc = len(accessors)
        accessors.append({
            "bufferView": p_bv, "componentType": 5126, "count": len(part.pos), "type": "VEC3",
            "min": [min(xs), min(ys), min(zs)], "max": [max(xs), max(ys), max(zs)],
        })
        n_acc = len(accessors)
        accessors.append({"bufferView": n_bv, "componentType": 5126, "count": len(part.nrm), "type": "VEC3"})
        t_acc = len(accessors)
        accessors.append({"bufferView": t_bv, "componentType": 5126, "count": len(part.uv), "type": "VEC2"})
        i_acc = len(accessors)
        accessors.append({"bufferView": i_bv, "componentType": 5125, "count": len(part.idx), "type": "SCALAR"})

        mesh_idx = len(meshes)
        meshes.append({
            "name": part.name,
            "primitives": [{
                "attributes": {"POSITION": p_acc, "NORMAL": n_acc, "TEXCOORD_0": t_acc},
                "indices": i_acc,
                "material": 0,
            }],
        })
        node = {"name": part.name, "mesh": mesh_idx}
        if translation != (0.0, 0.0, 0.0):
            node["translation"] = list(translation)
        node_idx = len(nodes)
        nodes.append(node)
        root_children.append(node_idx)

    bin_blob = b"".join(bin_chunks)
    gltf = {
        "asset": {"version": "2.0", "generator": "evolution/scripts/build_tree_glbs.py"},
        "scene": 0,
        "scenes": [{"nodes": root_children}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": [{
            "name": f"mat_{tex_name}",
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": 0},
                "metallicFactor": 0.0,
                "roughnessFactor": 0.88,
            },
            "doubleSided": False,
        }],
        "textures": [{"source": 0, "sampler": 0, "name": tex_name}],
        "images": [{"bufferView": img_bv, "mimeType": "image/jpeg", "name": tex_name}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_blob)}],
    }

    json_bytes = pad4(json.dumps(gltf, separators=(",", ":")).encode("utf-8"), b" ")
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)
    header = struct.pack("<4sII", b"glTF", 2, total_len)
    json_hdr = struct.pack("<I4s", len(json_bytes), b"JSON")
    bin_hdr = struct.pack("<I4s", len(bin_blob), b"BIN\x00")

    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, "wb") as f:
        f.write(header)
        f.write(json_hdr)
        f.write(json_bytes)
        f.write(bin_hdr)
        f.write(bin_blob)


# =============================================================================
# SPECIES BUILDERS (CALIBRATED TO 1.65 m HERO PROPORTIONS)
# =============================================================================

def build_stump_part(r_base, r_cut, height=CUT_Y, seed=1, lobes=6, notch=0.05):
    stump = MeshPart("stump")
    rings = [
        ((0.0, -0.04, 0.0), r_base * 1.38, 0.99, 0.42, 0.08),
        ((0.0, 0.14, 0.0), r_base * 1.12, 0.84, 0.24, 0.07),
        ((0.0, height * 0.62, 0.0), r_cut * 1.04, 0.62, 0.08, 0.06),
        ((0.0, height, 0.0), r_cut, 0.46, 0.02, 0.05),
    ]
    add_tube(stump, rings, radial_segs=10, cap_top=True, seed=seed, root_lobes=lobes, top_notch=notch)
    return stump


def build_oak_a():
    bark, leaf = sample_concept_palette("tree_oak_a_front.png", (112, 82, 54), (96, 120, 62))
    tex = make_tree_atlas("oak_a", bark, leaf, seed=11)
    stump = build_stump_part(0.46, 0.33, CUT_Y, seed=11, lobes=6, notch=0.02)

    upper = MeshPart("upper")
    # Stout gnarled trunk rising from CUT_Y (0.65) to 2.75 m
    rings = [
        ((0.0, 0.63, 0.0), 0.33, 0.56, 0.02, 0.05),
        ((0.03, 1.30, 0.02), 0.30, 0.40, 0.0, 0.07),
        ((0.05, 1.95, -0.01), 0.28, 0.24, 0.0, 0.08),
        ((0.02, 2.55, 0.0), 0.22, 0.10, 0.0, 0.06),
    ]
    add_tube(upper, rings, radial_segs=10, cap_bottom=True, cap_top=True, seed=12)

    # Thick forked main limbs
    limbs = [
        ((0.02, 2.05, 0.0), (-0.55, 2.55, 0.22), (-1.25, 3.15, 0.45), 0.18, 0.13, 0.08),
        ((0.02, 2.10, 0.0), (0.62, 2.65, -0.18), (1.30, 3.25, -0.35), 0.17, 0.12, 0.08),
        ((0.02, 2.20, 0.0), (-0.18, 2.85, -0.55), (-0.45, 3.50, -1.10), 0.16, 0.11, 0.07),
        ((0.02, 2.25, 0.0), (0.20, 2.90, 0.58), (0.48, 3.45, 1.05), 0.15, 0.11, 0.07),
    ]
    for i, (p0, p1, p2, r0, r1, r2) in enumerate(limbs):
        add_branch(upper, p0, p1, p2, r0, r1, r2, segs=6, seed=20 + i)

    # Layered chunky oak foliage canopy puffs (height reaches ~5.65 m, width ~4.8 m)
    puffs = [
        ((0.0, 4.55, 0.0), 1.38, 1.08, 1.30),      # crown top
        ((-1.25, 3.65, 0.35), 1.18, 0.92, 1.08),   # left main bough
        ((1.30, 3.72, -0.25), 1.16, 0.90, 1.08),   # right main bough
        ((-0.45, 3.85, -1.08), 1.08, 0.88, 1.05),  # back-left
        ((0.52, 3.70, 1.05), 1.08, 0.85, 1.02),    # front-right
        ((-0.85, 4.35, -0.45), 0.98, 0.82, 0.94),  # upper-left fill
        ((0.88, 4.28, 0.45), 0.95, 0.80, 0.92),    # upper-right fill
        ((0.0, 3.35, 0.88), 0.86, 0.68, 0.82),     # lower front cluster
        ((-1.62, 3.10, -0.30), 0.78, 0.62, 0.76),  # low side tuft
        ((1.65, 3.12, 0.35), 0.78, 0.62, 0.74),    # low opposite tuft
    ]
    for i, (c, rx, ry, rz) in enumerate(puffs):
        add_foliage_puff(upper, c, rx, ry, rz, subdiv_lon=9, subdiv_lat=5, seed=30 + i, bump=0.17)

    upper.translate(0.0, -CUT_Y, 0.0)
    return [(stump, (0.0, 0.0, 0.0)), (upper, (0.0, CUT_Y, 0.0))], tex


def build_oak_b():
    bark, leaf = sample_concept_palette("tree_oak_b_front.png", (112, 82, 54), (118, 124, 66))
    tex = make_tree_atlas("oak_b", bark, leaf, seed=21)
    stump = build_stump_part(0.42, 0.28, CUT_Y, seed=21, lobes=5, notch=0.02)

    upper = MeshPart("upper")
    # Taller organically leaning oak trunk (reaches ~6.2 m)
    rings = [
        ((0.0, 0.63, 0.0), 0.28, 0.60, 0.02, 0.05),
        ((0.12, 1.45, 0.05), 0.25, 0.44, 0.0, 0.07),
        ((0.20, 2.35, 0.08), 0.22, 0.28, 0.0, 0.08),
        ((0.08, 3.25, 0.02), 0.17, 0.12, 0.0, 0.06),
    ]
    add_tube(upper, rings, radial_segs=9, cap_bottom=True, cap_top=True, seed=22)

    limbs = [
        ((0.14, 1.85, 0.05), (-0.42, 2.20, 0.18), (-0.98, 2.55, 0.30), 0.13, 0.09, 0.06),
        ((0.18, 2.45, 0.07), (0.78, 2.85, -0.15), (1.35, 3.30, -0.32), 0.15, 0.10, 0.06),
        ((0.14, 2.85, 0.04), (-0.52, 3.55, -0.25), (-1.10, 4.15, -0.45), 0.14, 0.10, 0.06),
        ((0.08, 3.15, 0.02), (0.32, 3.85, 0.45), (0.65, 4.40, 0.82), 0.13, 0.09, 0.06),
    ]
    for i, (p0, p1, p2, r0, r1, r2) in enumerate(limbs):
        add_branch(upper, p0, p1, p2, r0, r1, r2, segs=6, seed=40 + i)

    puffs = [
        ((0.05, 5.20, -0.05), 1.25, 1.02, 1.18),
        ((-1.05, 4.35, -0.35), 1.15, 0.85, 1.05),
        ((0.88, 4.55, 0.55), 1.05, 0.82, 0.98),
        ((1.35, 3.55, -0.32), 0.98, 0.72, 0.92),
        ((-1.02, 2.75, 0.30), 0.78, 0.58, 0.74),  # signature lower-left accent cluster
        ((0.15, 4.25, -0.95), 0.96, 0.78, 0.92),
        ((-0.35, 4.10, 0.88), 0.92, 0.74, 0.88),
        ((0.68, 5.05, -0.42), 0.86, 0.72, 0.84),
    ]
    for i, (c, rx, ry, rz) in enumerate(puffs):
        add_foliage_puff(upper, c, rx, ry, rz, subdiv_lon=9, subdiv_lat=5, seed=50 + i, bump=0.18)

    upper.translate(0.0, -CUT_Y, 0.0)
    return [(stump, (0.0, 0.0, 0.0)), (upper, (0.0, CUT_Y, 0.0))], tex


def build_pine_a():
    _, leaf = sample_concept_palette("tree_pine_a_front.png", (134, 82, 52), (74, 102, 64))
    tex = make_tree_atlas("pine", (134, 82, 52), leaf, seed=31)
    stump = build_stump_part(0.38, 0.26, CUT_Y, seed=31, lobes=5, notch=0.02)

    upper = MeshPart("upper")
    rings = [
        ((0.0, 0.63, 0.0), 0.26, 0.66, 0.02, 0.05),
        ((0.0, 1.95, 0.0), 0.22, 0.42, 0.0, 0.04),
        ((0.0, 3.80, 0.0), 0.14, 0.20, 0.0, 0.04),
        ((0.0, 5.80, 0.0), 0.06, 0.04, 0.0, 0.03),
    ]
    add_tube(upper, rings, radial_segs=9, cap_bottom=True, cap_top=True, seed=32)

    # Small dry stub twigs beneath the lowest bough tier (just like pine_a_front.png!)
    add_branch(upper, (0.0, 1.48, 0.0), (0.22, 1.50, 0.06), (0.42, 1.44, 0.10), 0.05, 0.035, 0.018, segs=5, seed=33)
    add_branch(upper, (0.0, 1.56, 0.0), (-0.22, 1.58, -0.05), (-0.40, 1.50, -0.08), 0.05, 0.035, 0.018, segs=5, seed=34)

    # 5 overlapping scalloped drooping spruce tiers reaching 7.05 m
    tiers = [
        (3.35, 1.85, 0.42, 1.78, 8),
        (4.45, 2.85, 0.34, 1.46, 8),
        (5.45, 3.88, 0.26, 1.12, 7),
        (6.30, 4.88, 0.16, 0.78, 7),
        (7.05, 5.75, 0.02, 0.44, 6),
    ]
    for i, (yt, yb, rt, rb, lobes) in enumerate(tiers):
        add_pine_bough_tier(upper, yt, yb, rt, rb, lobes=lobes, seed=60 + i)

    upper.translate(0.0, -CUT_Y, 0.0)
    return [(stump, (0.0, 0.0, 0.0)), (upper, (0.0, CUT_Y, 0.0))], tex


def build_pine_b():
    _, leaf = sample_concept_palette("tree_pine_b_front.png", (138, 84, 54), (76, 100, 74))
    tex = make_tree_atlas("pine", (138, 84, 54), leaf, seed=41)
    stump = build_stump_part(0.39, 0.26, CUT_Y, seed=41, lobes=5, notch=0.02)

    upper = MeshPart("upper")
    # Gently S-curved tall exposed trunk (reaches ~7.35 m)
    rings = [
        ((0.0, 0.63, 0.0), 0.26, 0.72, 0.02, 0.05),
        ((-0.14, 1.65, 0.04), 0.23, 0.56, 0.0, 0.06),
        ((-0.06, 2.75, 0.02), 0.20, 0.40, 0.0, 0.06),
        ((0.12, 3.95, -0.04), 0.16, 0.24, 0.0, 0.05),
        ((0.04, 5.35, -0.02), 0.11, 0.12, 0.0, 0.04),
        ((-0.02, 6.45, 0.0), 0.05, 0.02, 0.0, 0.03),
    ]
    add_tube(upper, rings, radial_segs=9, cap_bottom=True, cap_top=True, seed=42)

    # Signature broken lower stub branch + upper wind-swept bough arms
    add_branch(upper, (-0.10, 2.15, 0.03), (0.18, 2.38, 0.06), (0.38, 2.58, 0.08), 0.09, 0.07, 0.05, segs=6, seed=43)
    add_branch(upper, (0.04, 3.45, 0.0), (-0.52, 3.60, 0.16), (-1.15, 3.68, 0.28), 0.11, 0.08, 0.045, segs=6, seed=44)
    add_branch(upper, (0.12, 4.35, -0.04), (0.58, 4.55, -0.16), (1.15, 4.70, -0.25), 0.10, 0.07, 0.04, segs=6, seed=45)
    add_branch(upper, (0.06, 5.20, -0.02), (-0.42, 5.40, -0.28), (-0.85, 5.55, -0.52), 0.09, 0.06, 0.035, segs=6, seed=46)

    # Wind-swept asymmetric pine bough clusters
    clusters = [
        ((-1.05, 3.92, 0.25), 1.05, 0.48, 0.92),
        ((1.08, 4.88, -0.20), 1.08, 0.52, 0.95),
        ((-0.78, 5.72, -0.45), 0.96, 0.48, 0.88),
        ((0.45, 5.45, 0.68), 0.88, 0.46, 0.84),
        ((-0.25, 4.65, -0.78), 0.86, 0.45, 0.82),
        ((0.02, 6.55, 0.0), 1.02, 0.72, 0.94),
        ((-0.02, 7.12, 0.0), 0.55, 0.48, 0.52),
    ]
    for i, (c, rx, ry, rz) in enumerate(clusters):
        add_foliage_puff(upper, c, rx, ry, rz, subdiv_lon=9, subdiv_lat=5, seed=70 + i, bump=0.22)

    upper.translate(0.0, -CUT_Y, 0.0)
    return [(stump, (0.0, 0.0, 0.0)), (upper, (0.0, CUT_Y, 0.0))], tex


def build_birch_a():
    _, leaf = sample_concept_palette("tree_birch_a_front.png", (215, 206, 188), (144, 158, 86))
    tex = make_tree_atlas("birch", (218, 208, 190), leaf, seed=51)
    stump = build_stump_part(0.27, 0.19, CUT_Y, seed=51, lobes=5, notch=0.02)

    upper = MeshPart("upper")
    rings = [
        ((0.0, 0.63, 0.0), 0.19, 0.68, 0.02, 0.04),
        ((-0.04, 1.55, 0.02), 0.17, 0.50, 0.0, 0.04),
        ((0.02, 2.55, 0.0), 0.145, 0.32, 0.0, 0.04),
        ((0.05, 3.65, -0.03), 0.10, 0.16, 0.0, 0.04),
        ((0.02, 4.65, 0.0), 0.06, 0.04, 0.0, 0.03),
    ]
    add_tube(upper, rings, radial_segs=8, cap_bottom=True, cap_top=True, seed=52)

    # Graceful upward-forked birch limbs
    limbs = [
        ((0.0, 2.35, 0.0), (-0.42, 2.95, 0.18), (-0.88, 3.55, 0.35), 0.085, 0.06, 0.035),
        ((0.03, 2.75, 0.0), (0.45, 3.35, -0.15), (0.85, 3.90, -0.28), 0.085, 0.06, 0.035),
        ((0.04, 3.45, -0.02), (-0.32, 4.05, -0.32), (-0.65, 4.60, -0.62), 0.075, 0.05, 0.03),
        ((0.04, 3.55, -0.02), (0.28, 4.15, 0.38), (0.55, 4.65, 0.68), 0.075, 0.05, 0.03),
    ]
    for i, (p0, p1, p2, r0, r1, r2) in enumerate(limbs):
        add_branch(upper, p0, p1, p2, r0, r1, r2, segs=5, seed=80 + i)

    # Airy sunlit golden-green birch crown clusters (reaches ~5.9 m)
    puffs = [
        ((0.0, 5.15, 0.0), 1.05, 0.85, 0.98),
        ((-0.88, 3.80, 0.35), 0.82, 0.65, 0.78),
        ((0.88, 4.15, -0.28), 0.86, 0.68, 0.82),
        ((-0.68, 4.75, -0.58), 0.88, 0.72, 0.84),
        ((0.58, 4.82, 0.62), 0.84, 0.68, 0.80),
        ((-0.38, 4.55, 0.65), 0.74, 0.60, 0.72),
        ((0.42, 4.60, -0.62), 0.74, 0.60, 0.72),
    ]
    for i, (c, rx, ry, rz) in enumerate(puffs):
        add_foliage_puff(upper, c, rx, ry, rz, subdiv_lon=8, subdiv_lat=5, seed=90 + i, bump=0.19)

    upper.translate(0.0, -CUT_Y, 0.0)
    return [(stump, (0.0, 0.0, 0.0)), (upper, (0.0, CUT_Y, 0.0))], tex


def build_dead_a():
    bark, _ = sample_concept_palette("tree_dead_a_front.png", (96, 76, 56), (96, 76, 56))
    tex = make_tree_atlas("dead", bark, (120, 96, 68), seed=61)
    stump = build_stump_part(0.44, 0.30, CUT_Y, seed=61, lobes=6, notch=0.02)

    # Small warm-ochre shelf mushrooms clinging to the dead snag's roots (matching dead_a_front.png!)
    for i, (mx, my, mz, mr) in enumerate([
        (-0.34, 0.42, 0.14, 0.11),
        (-0.37, 0.34, 0.18, 0.08),
        (0.32, 0.36, 0.16, 0.10),
        (0.34, 0.28, 0.12, 0.07),
    ]):
        add_foliage_puff(
            stump,
            (mx, my, mz),
            mr,
            mr * 0.38,
            mr * 0.85,
            uv_rect=(0.02, 0.89, 0.28, 0.98),
            subdiv_lon=7,
            subdiv_lat=4,
            seed=100 + i,
            bump=0.08,
        )

    upper = MeshPart("upper")
    # Gnarled twisted dark dead trunk reaching ~5.2 m with stark crooked bare branches
    rings = [
        ((0.0, 0.63, 0.0), 0.30, 0.66, 0.04, 0.09),
        ((0.10, 1.35, 0.06), 0.26, 0.50, 0.02, 0.10),
        ((-0.08, 2.20, 0.02), 0.22, 0.34, 0.0, 0.10),
        ((-0.16, 3.05, -0.08), 0.16, 0.20, 0.0, 0.09),
        ((0.06, 3.95, -0.04), 0.09, 0.10, 0.0, 0.08),
        ((0.18, 4.95, 0.04), 0.025, 0.02, 0.0, 0.05),
    ]
    add_tube(upper, rings, radial_segs=9, cap_bottom=True, cap_top=True, seed=62)

    limbs = [
        ((0.08, 1.55, 0.05), (0.62, 1.85, 0.18), (1.15, 2.25, 0.35), 0.12, 0.07, 0.025),
        ((-0.04, 2.05, 0.02), (-0.75, 2.45, 0.20), (-1.45, 2.65, 0.32), 0.14, 0.08, 0.025),
        ((-0.75, 2.45, 0.20), (-1.15, 2.85, -0.10), (-1.48, 3.35, -0.25), 0.07, 0.04, 0.018),
        ((-0.12, 2.75, -0.05), (0.55, 3.25, -0.28), (1.30, 3.75, -0.45), 0.12, 0.07, 0.022),
        ((0.55, 3.25, -0.28), (0.95, 3.65, 0.18), (1.28, 4.15, 0.42), 0.065, 0.04, 0.018),
        ((-0.10, 3.35, -0.06), (-0.58, 3.95, -0.45), (-0.98, 4.65, -0.68), 0.09, 0.05, 0.02),
        ((0.02, 3.85, -0.04), (-0.28, 4.45, 0.38), (-0.52, 5.05, 0.58), 0.075, 0.04, 0.018),
        ((0.06, 4.15, -0.02), (0.48, 4.55, -0.22), (0.82, 5.05, -0.32), 0.065, 0.038, 0.016),
    ]
    for i, (p0, p1, p2, r0, r1, r2) in enumerate(limbs):
        add_branch(upper, p0, p1, p2, r0, r1, r2, segs=6, seed=110 + i)

    upper.translate(0.0, -CUT_Y, 0.0)
    return [(stump, (0.0, 0.0, 0.0)), (upper, (0.0, CUT_Y, 0.0))], tex


def build_standalone_stump(species: str, ref_png: str, fb_bark, r_base, r_cut, seed):
    bark, _ = sample_concept_palette(ref_png, fb_bark, (96, 120, 62))
    if species == "birch":
        bark = (218, 208, 190)
    tex = make_tree_atlas(species, bark, (96, 120, 62), seed=seed)
    stump = build_stump_part(r_base, r_cut, CUT_Y, seed=seed, lobes=6, notch=0.09)
    return [(stump, (0.0, 0.0, 0.0))], tex


def build_felled_log(species: str, ref_png: str, fb_bark, radius: float, length: float, seed: int):
    """Horizontal felled timber log along X, resting cleanly on y = 0 (sized for Wren's two-handed carry)."""
    bark, _ = sample_concept_palette(ref_png, fb_bark, (96, 120, 62))
    if species == "birch":
        bark = (218, 208, 190)
    tex = make_tree_atlas(species, bark, (96, 120, 62), seed=seed)
    log = MeshPart("log")
    half = length * 0.5
    rings = [
        ((-half, radius, 0.0), radius * 1.02, 0.05, 0.0, 0.05),
        ((-half * 0.35, radius + 0.006, 0.005), radius * 0.99, 0.35, 0.0, 0.06),
        ((half * 0.35, radius - 0.004, -0.004), radius * 0.97, 0.65, 0.0, 0.06),
        ((half, radius, 0.0), radius * 0.95, 0.95, 0.0, 0.05),
    ]
    add_tube(log, rings, radial_segs=10, cap_top=True, cap_bottom=True, seed=seed)
    # Small characteristic cut branch stub nub
    add_branch(
        log,
        (-0.06, radius * 1.5, 0.0),
        (-0.02, radius * 2.0, 0.02),
        (0.02, radius * 2.35, 0.03),
        radius * 0.34,
        radius * 0.28,
        radius * 0.24,
        segs=6,
        seed=seed + 5,
    )
    return [(log, (0.0, 0.0, 0.0))], tex


def build_sapling():
    bark, leaf = sample_concept_palette("tree_sapling.png", (108, 80, 52), (112, 146, 62))
    tex = make_tree_atlas("sapling", bark, leaf, seed=71)
    sap = MeshPart("sapling")
    rings = [
        ((0.0, -0.02, 0.0), 0.11, 0.96, 0.42, 0.08),
        ((0.02, 0.28, 0.01), 0.068, 0.72, 0.05, 0.06),
        ((-0.02, 0.65, -0.01), 0.048, 0.46, 0.0, 0.05),
        ((0.02, 1.05, 0.01), 0.032, 0.20, 0.0, 0.04),
    ]
    add_tube(sap, rings, radial_segs=8, cap_top=True, seed=71, root_lobes=4)
    add_branch(sap, (-0.01, 0.55, 0.0), (-0.18, 0.72, 0.08), (-0.34, 0.88, 0.14), 0.032, 0.024, 0.016, segs=5, seed=72)
    add_branch(sap, (0.01, 0.72, 0.0), (0.20, 0.88, -0.08), (0.36, 1.02, -0.14), 0.032, 0.024, 0.016, segs=5, seed=73)
    for i, (c, rx, ry, rz) in enumerate([
        ((0.02, 1.24, 0.0), 0.34, 0.26, 0.32),
        ((-0.34, 0.92, 0.14), 0.26, 0.20, 0.24),
        ((0.36, 1.05, -0.14), 0.26, 0.20, 0.24),
        ((0.0, 1.02, 0.26), 0.22, 0.18, 0.22),
    ]):
        add_foliage_puff(sap, c, rx, ry, rz, subdiv_lon=8, subdiv_lat=5, seed=75 + i, bump=0.20)
    return [(sap, (0.0, 0.0, 0.0))], tex


# =============================================================================
# MAIN
# =============================================================================

def main():
    assets = [
        ("tree_oak_a.glb", build_oak_a),
        ("tree_oak_b.glb", build_oak_b),
        ("tree_pine_a.glb", build_pine_a),
        ("tree_pine_b.glb", build_pine_b),
        ("tree_birch_a.glb", build_birch_a),
        ("tree_dead_a.glb", build_dead_a),
        ("stump_oak.glb", lambda: build_standalone_stump("oak_a", "stump_oak.png", (112, 82, 54), 0.48, 0.35, 101)),
        ("stump_pine.glb", lambda: build_standalone_stump("pine", "stump_pine.png", (124, 78, 50), 0.42, 0.30, 102)),
        ("stump_birch.glb", lambda: build_standalone_stump("birch", "stump_birch.png", (218, 208, 190), 0.32, 0.23, 103)),
        ("log_oak.glb", lambda: build_felled_log("oak_a", "log_oak.png", (112, 82, 54), 0.118, 0.66, 104)),
        ("log_birch.glb", lambda: build_felled_log("birch", "log_birch.png", (218, 208, 190), 0.098, 0.66, 105)),
        ("tree_sapling.glb", build_sapling),
    ]

    for fname, builder in assets:
        nodes_spec, tex_bytes = builder()
        out_path = os.path.join(OUT_DIR, fname)
        export_glb(out_path, nodes_spec, tex_bytes, os.path.splitext(fname)[0])
        tris = sum(p.tri_count() for p, _ in nodes_spec)
        # Measure world height across all nodes
        max_y = max(p[1] + tr[1] for part, tr in nodes_spec for p in part.pos)
        min_y = min(p[1] + tr[1] for part, tr in nodes_spec for p in part.pos)
        kb = os.path.getsize(out_path) / 1024.0
        print(f"Built {out_path:38s}  tris={tris:4d}  Y=[{min_y:+.2f}..{max_y:.2f}]m  {kb:5.1f} KB")


if __name__ == "__main__":
    main()
