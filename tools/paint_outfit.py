#!/usr/bin/env python3
"""Project a 2x2 outfit's sliced 4 views onto set_hero_base.glb's existing 2K UV atlas.

Keeps set_hero_base.glb's exact geometry, skeleton, skin weights, face, and hands untouched,
replacing only the body texture (neck to feet, shoulders to wrists) from:
  public/assets/reference/outfits/<name>/{front,back,left,right}.png

Outputs:
  public/assets/outfits/<name>/atlas_2k.jpg    (2048x2048 painted UV atlas)
  public/assets/outfits/<name>/mask_2k.png     (r: skin that shows in this outfit, g: irises; tools/outfit_masks.py)
  --check-dir <path>                           (optional: the mask laid over the outfit, 3D views and atlas)
  --glb <path>                                 (optional drop-in GLB with new embedded atlas)
  --preview <path>                             (optional 4-view 3D turntable render with VRoid hair)

Usage:
  python3 tools/paint_outfit.py hero_start
  python3 tools/paint_outfit.py --all --preview-dir scratch/outfit_previews
  python3 tools/paint_outfit.py --all --check-dir scratch/outfit_masks --strict

Needs Pillow, and numpy and scipy for the masks.
"""

from __future__ import annotations

import argparse
import ctypes
import hashlib
import io
import json
import math
import subprocess
import struct
import sys
import tempfile
import time
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parent.parent
BASE_GLB = REPO_ROOT / "public/assets/armour/set_hero_base.glb"
HAIR_GLB = REPO_ROOT / "public/assets/hero/hair/hero_base_vroid_male.glb"
BASE_REF_DIR = REPO_ROOT / "public/assets/reference/hero_base"
OUTFITS_REF_DIR = REPO_ROOT / "public/assets/reference/outfits"
OUTFITS_OUT_DIR = REPO_ROOT / "public/assets/outfits"

C_SOURCE = r"""
#include <stdlib.h>
#include <stdint.h>
#include <math.h>
#include <string.h>

static inline float clampf(float v, float lo, float hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

static inline void sample_bilinear(const uint8_t *img, int W, int H, float u, float v, float out[3]) {
    u = clampf(u, 0.0f, (float)(W - 1) - 1e-4f);
    v = clampf(v, 0.0f, (float)(H - 1) - 1e-4f);
    int x0 = (int)u, y0 = (int)v;
    int x1 = x0 + 1 < W ? x0 + 1 : x0;
    int y1 = y0 + 1 < H ? y0 + 1 : y0;
    float fx = u - x0, fy = v - y0;
    const uint8_t *p00 = img + (y0 * W + x0) * 3;
    const uint8_t *p10 = img + (y0 * W + x1) * 3;
    const uint8_t *p01 = img + (y1 * W + x0) * 3;
    const uint8_t *p11 = img + (y1 * W + x1) * 3;
    for (int c = 0; c < 3; c++) {
        float top = p00[c] * (1.0f - fx) + p10[c] * fx;
        float bot = p01[c] * (1.0f - fx) + p11[c] * fx;
        out[c] = top * (1.0f - fy) + bot * fy;
    }
}

void bleed_view_c(const uint8_t *src, int W, int H, int thresh, int trim, int steps, uint8_t *dst) {
    int N = W * H;
    memcpy(dst, src, (size_t)N * 3);
    uint8_t *is_bg = calloc(N, 1);
    int *qx = malloc(N * sizeof(int));
    int *qy = malloc(N * sizeof(int));
    int head = 0, tail = 0;

    #define SEED(xx, yy) do { \
        int idx = (yy) * W + (xx); \
        if (!is_bg[idx]) { \
            const uint8_t *p = src + idx * 3; \
            if (p[0] >= thresh && p[1] >= thresh && p[2] >= thresh) { \
                is_bg[idx] = 1; qx[tail] = (xx); qy[tail] = (yy); tail++; \
            } \
        } \
    } while (0)

    for (int x = 0; x < W; x++) { SEED(x, 0); SEED(x, H - 1); }
    for (int y = 0; y < H; y++) { SEED(0, y); SEED(W - 1, y); }
    while (head < tail) {
        int x = qx[head], y = qy[head]; head++;
        if (x > 0) SEED(x - 1, y);
        if (x + 1 < W) SEED(x + 1, y);
        if (y > 0) SEED(x, y - 1);
        if (y + 1 < H) SEED(x, y + 1);
    }
    #undef SEED

    uint8_t *fg = malloc(N);
    uint8_t *nfg = malloc(N);
    for (int i = 0; i < N; i++) fg[i] = !is_bg[i];

    for (int t = 0; t < trim; t++) {
        memcpy(nfg, fg, N);
        for (int y = 1; y < H - 1; y++) {
            for (int x = 1; x < W - 1; x++) {
                int i = y * W + x;
                if (fg[i] && !(fg[i-1] && fg[i+1] && fg[i-W] && fg[i+W])) nfg[i] = 0;
            }
        }
        memcpy(fg, nfg, N);
    }

    uint8_t *tmp = malloc((size_t)N * 3);
    for (int s = 0; s < steps; s++) {
        memcpy(nfg, fg, N);
        memcpy(tmp, dst, (size_t)N * 3);
        int changed = 0;
        for (int y = 1; y < H - 1; y++) {
            for (int x = 1; x < W - 1; x++) {
                int i = y * W + x;
                if (fg[i]) continue;
                int sr = 0, sg = 0, sb = 0, cnt = 0;
                int nb[4] = {i - 1, i + 1, i - W, i + W};
                for (int k = 0; k < 4; k++) {
                    if (fg[nb[k]]) {
                        const uint8_t *p = dst + nb[k] * 3;
                        sr += p[0]; sg += p[1]; sb += p[2]; cnt++;
                    }
                }
                if (cnt) {
                    tmp[i*3+0] = sr / cnt;
                    tmp[i*3+1] = sg / cnt;
                    tmp[i*3+2] = sb / cnt;
                    nfg[i] = 1;
                    changed = 1;
                }
            }
        }
        memcpy(fg, nfg, N);
        memcpy(dst, tmp, (size_t)N * 3);
        if (!changed) break;
    }

    free(is_bg); free(qx); free(qy); free(fg); free(nfg); free(tmp);
}

void bake_atlas(
    int n_tris,
    const int32_t *tris,
    const float *pos,
    const float *nrm,
    const float *uvs,
    const float *keep_orig,
    const float *is_arm,
    const uint8_t *orig_atlas,
    int AW, int AH,
    const uint8_t *views[4],
    int VW, int VH,
    const float fit[4][4],
    float y_min, float y_max,
    uint8_t *out_atlas,
    uint8_t *out_mask
) {
    memcpy(out_atlas, orig_atlas, (size_t)AW * AH * 3);
    memset(out_mask, 0, (size_t)AW * AH);

    float y_span = y_max - y_min;

    for (int ti = 0; ti < n_tris; ti++) {
        int i0 = tris[ti * 3 + 0];
        int i1 = tris[ti * 3 + 1];
        int i2 = tris[ti * 3 + 2];

        float u0 = uvs[i0 * 2 + 0] * AW, v0 = uvs[i0 * 2 + 1] * AH;
        float u1 = uvs[i1 * 2 + 0] * AW, v1 = uvs[i1 * 2 + 1] * AH;
        float u2 = uvs[i2 * 2 + 0] * AW, v2 = uvs[i2 * 2 + 1] * AH;

        float denom = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2);
        if (fabsf(denom) < 1e-6f) continue;
        float inv_d = 1.0f / denom;

        int min_x = (int)floorf(fminf(u0, fminf(u1, u2)));
        int max_x = (int)ceilf(fmaxf(u0, fmaxf(u1, u2)));
        int min_y = (int)floorf(fminf(v0, fminf(v1, v2)));
        int max_y = (int)ceilf(fmaxf(v0, fmaxf(v1, v2)));
        if (min_x < 0) min_x = 0; if (max_x >= AW) max_x = AW - 1;
        if (min_y < 0) min_y = 0; if (max_y >= AH) max_y = AH - 1;

        for (int py = min_y; py <= max_y; py++) {
            float cy = py + 0.5f;
            for (int px = min_x; px <= max_x; px++) {
                float cx = px + 0.5f;
                float b0 = ((v1 - v2) * (cx - u2) + (u2 - u1) * (cy - v2)) * inv_d;
                float b1 = ((v2 - v0) * (cx - u2) + (u0 - u2) * (cy - v2)) * inv_d;
                float b2 = 1.0f - b0 - b1;
                if (b0 < -1e-3f || b1 < -1e-3f || b2 < -1e-3f) continue;

                float ko = clampf(b0 * keep_orig[i0] + b1 * keep_orig[i1] + b2 * keep_orig[i2], 0.0f, 1.0f);
                if (ko >= 0.999f) {
                    out_mask[py * AW + px] = 1;
                    continue;
                }

                float x = b0 * pos[i0*3+0] + b1 * pos[i1*3+0] + b2 * pos[i2*3+0];
                float y = b0 * pos[i0*3+1] + b1 * pos[i1*3+1] + b2 * pos[i2*3+1];
                float z = b0 * pos[i0*3+2] + b1 * pos[i1*3+2] + b2 * pos[i2*3+2];

                float nx = b0 * nrm[i0*3+0] + b1 * nrm[i1*3+0] + b2 * nrm[i2*3+0];
                float ny = b0 * nrm[i0*3+1] + b1 * nrm[i1*3+1] + b2 * nrm[i2*3+1];
                float nz = b0 * nrm[i0*3+2] + b1 * nrm[i1*3+2] + b2 * nrm[i2*3+2];
                float nl = sqrtf(nx*nx + ny*ny + nz*nz);
                if (nl > 1e-6f) { nx /= nl; ny /= nl; nz /= nl; }

                float arm = clampf(b0 * is_arm[i0] + b1 * is_arm[i1] + b2 * is_arm[i2], 0.0f, 1.0f);

                float wf = clampf((nz - 0.08f) / 0.92f, 0.0f, 1.0f);
                float wb = clampf((-nz - 0.08f) / 0.92f, 0.0f, 1.0f);
                float side_ok = (1.0f - arm);
                if (y < 0.78f && fabsf(x) < 0.085f) side_ok = 0.0f;
                if (y > 0.58f) side_ok = 0.0f;

                float wl = (x > 0.0f ? clampf((nx - 0.20f) / 0.80f, 0.0f, 1.0f) : 0.0f) * side_ok * 0.65f;
                float wr = (x < 0.0f ? clampf((-nx - 0.20f) / 0.80f, 0.0f, 1.0f) : 0.0f) * side_ok * 0.65f;

                wf = wf * wf; wb = wb * wb; wl = wl * wl; wr = wr * wr;

                float wsum = wf + wb + wl + wr;
                if (wsum < 1e-5f) {
                    if (nz >= 0.0f) wf = 1.0f; else wb = 1.0f;
                    wsum = 1.0f;
                }

                float up = (y_max - y) / y_span;
                float rgb[3] = {0, 0, 0};
                float ws[4] = {wf, wb, wl, wr};
                float hcoord[4] = { x, -x, -z, z };
                for (int vi = 0; vi < 4; vi++) {
                    if (ws[vi] <= 1e-6f) continue;
                    float su = hcoord[vi] * fit[vi][0] + fit[vi][1];
                    float sv = fit[vi][2] + up * (fit[vi][3] - fit[vi][2]);
                    float c[3];
                    sample_bilinear(views[vi], VW, VH, su, sv, c);
                    rgb[0] += c[0] * ws[vi];
                    rgb[1] += c[1] * ws[vi];
                    rgb[2] += c[2] * ws[vi];
                }
                rgb[0] /= wsum; rgb[1] /= wsum; rgb[2] /= wsum;

                uint8_t *dst = out_atlas + (py * AW + px) * 3;
                const uint8_t *org = orig_atlas + (py * AW + px) * 3;
                for (int c = 0; c < 3; c++) {
                    float v = rgb[c] * (1.0f - ko) + org[c] * ko;
                    dst[c] = (uint8_t)clampf(v + 0.5f, 0.0f, 255.0f);
                }
                out_mask[py * AW + px] = 1;
            }
        }
    }

    uint8_t *tmp_a = malloc((size_t)AW * AH * 3);
    uint8_t *tmp_m = malloc((size_t)AW * AH);
    for (int pass = 0; pass < 6; pass++) {
        memcpy(tmp_a, out_atlas, (size_t)AW * AH * 3);
        memcpy(tmp_m, out_mask, (size_t)AW * AH);
        for (int y = 1; y < AH - 1; y++) {
            for (int x = 1; x < AW - 1; x++) {
                int i = y * AW + x;
                if (out_mask[i]) continue;
                int sr = 0, sg = 0, sb = 0, cnt = 0;
                int nb[4] = {i-1, i+1, i-AW, i+AW};
                for (int k = 0; k < 4; k++) {
                    if (out_mask[nb[k]]) {
                        sr += out_atlas[nb[k]*3+0];
                        sg += out_atlas[nb[k]*3+1];
                        sb += out_atlas[nb[k]*3+2];
                        cnt++;
                    }
                }
                if (cnt) {
                    tmp_a[i*3+0] = sr / cnt;
                    tmp_a[i*3+1] = sg / cnt;
                    tmp_a[i*3+2] = sb / cnt;
                    tmp_m[i] = 1;
                }
            }
        }
        memcpy(out_atlas, tmp_a, (size_t)AW * AH * 3);
        memcpy(out_mask, tmp_m, (size_t)AW * AH);
    }
    free(tmp_a); free(tmp_m);
}

void render_mesh(
    int n_tris,
    const int32_t *tris,
    const float *pos,
    const float *nrm,
    const float *uvs,
    const uint8_t *atlas, int AW, int AH,
    float yaw_rad,
    float scale, float cx_off, float cy_off,
    int RW, int RH,
    uint8_t *fb, float *zbuf
) {
    float cy = cosf(yaw_rad), sy = sinf(yaw_rad);
    float lx = 0.35f, ly = 0.55f, lz = 0.76f;

    for (int ti = 0; ti < n_tris; ti++) {
        int idx[3] = { tris[ti*3], tris[ti*3+1], tris[ti*3+2] };
        float sx[3], sy_p[3], sz[3], rnx[3], rny[3], rnz[3], tu[3], tv[3];
        for (int k = 0; k < 3; k++) {
            int i = idx[k];
            float x = pos[i*3+0], y = pos[i*3+1], z = pos[i*3+2];
            float rx = x * cy + z * sy;
            float rz = -x * sy + z * cy;
            sx[k] = cx_off + rx * scale;
            sy_p[k] = cy_off - y * scale;
            sz[k] = rz;
            float nx = nrm[i*3+0], ny = nrm[i*3+1], nz = nrm[i*3+2];
            rnx[k] = nx * cy + nz * sy;
            rny[k] = ny;
            rnz[k] = -nx * sy + nz * cy;
            tu[k] = uvs[i*2+0] * AW;
            tv[k] = uvs[i*2+1] * AH;
        }
        float denom = (sy_p[1] - sy_p[2]) * (sx[0] - sx[2]) + (sx[2] - sx[1]) * (sy_p[0] - sy_p[2]);
        if (fabsf(denom) < 1e-5f) continue;
        float inv_d = 1.0f / denom;

        int min_x = (int)floorf(fminf(sx[0], fminf(sx[1], sx[2])));
        int max_x = (int)ceilf(fmaxf(sx[0], fmaxf(sx[1], sx[2])));
        int min_y = (int)floorf(fminf(sy_p[0], fminf(sy_p[1], sy_p[2])));
        int max_y = (int)ceilf(fmaxf(sy_p[0], fmaxf(sy_p[1], sy_p[2])));
        if (min_x < 0) min_x = 0; if (max_x >= RW) max_x = RW - 1;
        if (min_y < 0) min_y = 0; if (max_y >= RH) max_y = RH - 1;

        for (int py = min_y; py <= max_y; py++) {
            float qy = py + 0.5f;
            for (int px = min_x; px <= max_x; px++) {
                float qx = px + 0.5f;
                float b0 = ((sy_p[1] - sy_p[2]) * (qx - sx[2]) + (sx[2] - sx[1]) * (qy - sy_p[2])) * inv_d;
                float b1 = ((sy_p[2] - sy_p[0]) * (qx - sx[2]) + (sx[0] - sx[2]) * (qy - sy_p[2])) * inv_d;
                float b2 = 1.0f - b0 - b1;
                if (b0 < -1e-4f || b1 < -1e-4f || b2 < -1e-4f) continue;

                float z = b0 * sz[0] + b1 * sz[1] + b2 * sz[2];
                int pi = py * RW + px;
                if (z <= zbuf[pi]) continue;
                zbuf[pi] = z;

                float u = b0 * tu[0] + b1 * tu[1] + b2 * tu[2];
                float v = b0 * tv[0] + b1 * tv[1] + b2 * tv[2];
                float c[3];
                sample_bilinear(atlas, AW, AH, u, v, c);

                float nx = b0 * rnx[0] + b1 * rnx[1] + b2 * rnx[2];
                float ny = b0 * rny[0] + b1 * rny[1] + b2 * rny[2];
                float nz = b0 * rnz[0] + b1 * rnz[1] + b2 * rnz[2];
                float nl = sqrtf(nx*nx + ny*ny + nz*nz);
                if (nl > 1e-6f) { nx /= nl; ny /= nl; nz /= nl; }
                float ndl = nx * lx + ny * ly + nz * lz;
                float shade = ndl > 0.05f ? 1.03f : 0.84f;
                uint8_t *dst = fb + pi * 3;
                for (int ch = 0; ch < 3; ch++) {
                    dst[ch] = (uint8_t)clampf(c[ch] * shade, 0.0f, 255.0f);
                }
            }
        }
    }
}
"""


def get_c_lib() -> ctypes.CDLL:
    h = hashlib.sha256(C_SOURCE.encode()).hexdigest()[:12]
    so_path = Path(tempfile.gettempdir()) / f"paint_outfit_{h}.so"
    if not so_path.exists():
        c_path = Path(tempfile.gettempdir()) / f"paint_outfit_{h}.c"
        c_path.write_text(C_SOURCE)
        cmd = ["gcc", "-O3", "-shared", "-fPIC", str(c_path), "-o", str(so_path), "-lm"]
        if subprocess.run(cmd).returncode != 0:
            # A Command Line Tools SDK the linker cannot read (19 December 2026: its macOS 27 SDK): try Xcode's own.
            sdk = subprocess.run(["xcrun", "--sdk", "macosx", "--show-sdk-path"], capture_output=True, text=True).stdout.strip()
            subprocess.run(cmd, check=True, env={**__import__("os").environ, "SDKROOT": sdk})
    return ctypes.CDLL(str(so_path))


def load_glb(path: Path) -> Tuple[dict, bytes]:
    with open(path, "rb") as f:
        f.read(12)
        clen, _ = struct.unpack("<I4s", f.read(8))
        gltf = json.loads(f.read(clen))
        blen, _ = struct.unpack("<I4s", f.read(8))
        blob = f.read(blen)
    return gltf, blob


def save_glb_with_new_image(src_path: Path, dst_path: Path, pil_image: Image.Image, img_name: str) -> None:
    gltf, blob = load_glb(src_path)
    img_buf = io.BytesIO()
    pil_image.save(img_buf, format="JPEG", quality=92)
    new_img = img_buf.getvalue()
    bv_idx = gltf["images"][0]["bufferView"]
    new_blob = bytearray(blob)
    while len(new_blob) % 4 != 0:
        new_blob.append(0)
    new_off = len(new_blob)
    new_blob.extend(new_img)
    while len(new_blob) % 4 != 0:
        new_blob.append(0)
    gltf["bufferViews"][bv_idx]["byteOffset"] = new_off
    gltf["bufferViews"][bv_idx]["byteLength"] = len(new_img)
    gltf["buffers"][0]["byteLength"] = len(new_blob)
    gltf["images"][0]["name"] = img_name

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "
    total_len = 12 + 8 + len(json_bytes) + 8 + len(new_blob)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    with open(dst_path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total_len))
        f.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
        f.write(json_bytes)
        f.write(struct.pack("<I4s", len(new_blob), b"BIN\x00"))
        f.write(new_blob)


def read_accessor(gltf: dict, blob: bytes, acc_idx: int) -> list:
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    offset = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    ctype_map = {5120: "b", 5121: "B", 5122: "h", 5123: "H", 5125: "I", 5126: "f"}
    csize_map = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
    ncomp_map = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
    fmt_c = ctype_map[acc["componentType"]]
    csize = csize_map[acc["componentType"]]
    ncomp = ncomp_map[acc["type"]]
    stride = bv.get("byteStride", csize * ncomp)
    count = acc["count"]
    return [
        vals if ncomp > 1 else vals[0]
        for i in range(count)
        for vals in (struct.unpack_from(f"<{ncomp}{fmt_c}", blob, offset + i * stride),)
    ]


def mat4_mul(a: List[float], b: List[float]) -> List[float]:
    return [
        a[0 * 4 + r] * b[c * 4 + 0]
        + a[1 * 4 + r] * b[c * 4 + 1]
        + a[2 * 4 + r] * b[c * 4 + 2]
        + a[3 * 4 + r] * b[c * 4 + 3]
        for c in range(4)
        for r in range(4)
    ]


def mat4_from_trs(t: List[float], q: List[float], s: List[float]) -> List[float]:
    x, y, z, w = q
    xx, yy, zz = x * x, y * y, z * z
    xy, xz, yz = x * y, x * z, y * z
    wx, wy, wz = w * x, w * y, w * z
    sx, sy, sz = s
    return [
        (1 - 2 * (yy + zz)) * sx, (2 * (xy + wz)) * sx, (2 * (xz - wy)) * sx, 0.0,
        (2 * (xy - wz)) * sy, (1 - 2 * (xx + zz)) * sy, (2 * (yz + wx)) * sy, 0.0,
        (2 * (xz + wy)) * sz, (2 * (yz - wx)) * sz, (1 - 2 * (xx + yy)) * sz, 0.0,
        t[0], t[1], t[2], 1.0,
    ]


def mat4_rot_z(rad: float) -> List[float]:
    c, s = math.cos(rad), math.sin(rad)
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]


def mat4_transform_pt(m: List[float], p: Tuple[float, float, float]) -> Tuple[float, float, float]:
    x, y, z = p
    return (
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    )


def mat4_transform_vec(m: List[float], v: Tuple[float, float, float]) -> Tuple[float, float, float]:
    x, y, z = v
    return (
        m[0] * x + m[4] * y + m[8] * z,
        m[1] * x + m[5] * y + m[9] * z,
        m[2] * x + m[6] * y + m[10] * z,
    )


def bbox_of(path: Path) -> Tuple[int, int, int, int]:
    im = Image.open(path).convert("RGB")
    box = im.convert("L").point(lambda v: 255 if v < 242 else 0).getbbox()
    assert box is not None, f"Empty reference image: {path}"
    return box


class HeroProjector:
    def __init__(self, arm_deg: float = 52.5):
        self.lib = get_c_lib()
        gltf, blob = load_glb(BASE_GLB)
        prim = gltf["meshes"][0]["primitives"][0]
        positions = read_accessor(gltf, blob, prim["attributes"]["POSITION"])
        normals = read_accessor(gltf, blob, prim["attributes"]["NORMAL"])
        uvs = read_accessor(gltf, blob, prim["attributes"]["TEXCOORD_0"])
        joints_v = read_accessor(gltf, blob, prim["attributes"]["JOINTS_0"])
        weights_v = read_accessor(gltf, blob, prim["attributes"]["WEIGHTS_0"])
        indices = read_accessor(gltf, blob, prim["indices"])

        skin = gltf["skins"][0]
        joint_nodes = skin["joints"]
        ibms = read_accessor(gltf, blob, skin["inverseBindMatrices"])
        node_names = [n.get("name", "") for n in gltf["nodes"]]
        joint_names = [node_names[ni].replace("mixamorig:", "") for ni in joint_nodes]

        parent: Dict[int, int] = {}
        for pi, n in enumerate(gltf["nodes"]):
            for ci in n.get("children", []):
                parent[ci] = pi

        def compute_worlds(extra_rot=None):
            worlds: Dict[int, List[float]] = {}

            def get_w(ni: int) -> List[float]:
                if ni in worlds:
                    return worlds[ni]
                n = gltf["nodes"][ni]
                loc = mat4_from_trs(
                    n.get("translation", [0, 0, 0]),
                    n.get("rotation", [0, 0, 0, 1]),
                    n.get("scale", [1, 1, 1]),
                )
                w = mat4_mul(get_w(parent[ni]), loc) if ni in parent else loc
                if extra_rot and ni in extra_rot:
                    px, py, pz = w[12], w[13], w[14]
                    to_orig = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -px, -py, -pz, 1]
                    back = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, px, py, pz, 1]
                    w = mat4_mul(back, mat4_mul(extra_rot[ni], mat4_mul(to_orig, w)))
                worlds[ni] = w
                return w

            for ni in range(len(gltf["nodes"])):
                get_w(ni)
            return worlds

        left_arm_ni = joint_nodes[joint_names.index("LeftArm")]
        right_arm_ni = joint_nodes[joint_names.index("RightArm")]
        rad = math.radians(arm_deg)
        worlds = compute_worlds({left_arm_ni: mat4_rot_z(-rad), right_arm_ni: mat4_rot_z(+rad)})
        skin_mats = [mat4_mul(worlds[joint_nodes[ji]], ibms[ji]) for ji in range(len(joint_nodes))]

        self.n_verts = len(positions)
        self.n_tris = len(indices) // 3
        self.tris_arr = (ctypes.c_int32 * len(indices))(*indices)
        self.posed_pos = (ctypes.c_float * (self.n_verts * 3))()
        self.posed_nrm = (ctypes.c_float * (self.n_verts * 3))()
        self.uv_arr = (ctypes.c_float * (self.n_verts * 2))()
        self.is_arm = (ctypes.c_float * self.n_verts)()
        self.v_y = [0.0] * self.n_verts
        self.v_z = [0.0] * self.n_verts
        self.v_handw = [0.0] * self.n_verts

        hand_joints = {ji for ji, nm in enumerate(joint_names) if "Hand" in nm}
        arm_joints = {ji for ji, nm in enumerate(joint_names) if any(k in nm for k in ("Arm", "ForeArm", "Hand"))}

        min_x = min_y = min_z = 9e9
        max_x = max_y = max_z = -9e9
        for i in range(self.n_verts):
            js, ws = joints_v[i], weights_v[i]
            px = py = pz = nx = ny = nz = handw = armw = 0.0
            for k in range(4):
                w = ws[k]
                if w <= 0.0:
                    continue
                j = js[k]
                m = skin_mats[j]
                tp = mat4_transform_pt(m, positions[i])
                tn = mat4_transform_vec(m, normals[i])
                px += tp[0] * w
                py += tp[1] * w
                pz += tp[2] * w
                nx += tn[0] * w
                ny += tn[1] * w
                nz += tn[2] * w
                if j in hand_joints:
                    handw += w
                if j in arm_joints:
                    armw += w
            nl = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            self.posed_pos[i * 3 + 0] = px
            self.posed_pos[i * 3 + 1] = py
            self.posed_pos[i * 3 + 2] = pz
            self.posed_nrm[i * 3 + 0] = nx / nl
            self.posed_nrm[i * 3 + 1] = ny / nl
            self.posed_nrm[i * 3 + 2] = nz / nl
            self.uv_arr[i * 2 + 0] = uvs[i][0]
            self.uv_arr[i * 2 + 1] = uvs[i][1]
            self.is_arm[i] = max(0.0, min(1.0, (armw - 0.20) / 0.45))
            self.v_y[i] = py
            self.v_z[i] = pz
            self.v_handw[i] = handw
            if px < min_x: min_x = px
            if px > max_x: max_x = px
            if py < min_y: min_y = py
            if py > max_y: max_y = py
            if pz < min_z: min_z = pz
            if pz > max_z: max_z = pz

        self.min_y, self.max_y = min_y, max_y
        self.fits = ((ctypes.c_float * 4) * 4)()
        for vi, vname in enumerate(("front", "back", "left", "right")):
            bx0, by0, bx1, by1 = bbox_of(BASE_REF_DIR / f"{vname}.png")
            if vname in ("front", "back"):
                u_scale = (bx1 - bx0) / (max_x - min_x)
                u_off = (bx0 + bx1) * 0.5 - (min_x + max_x) * 0.5 * u_scale
            elif vname == "left":
                u_scale = (bx1 - bx0) / (max_z - min_z)
                u_off = bx0 - (-max_z) * u_scale
            else:
                u_scale = (bx1 - bx0) / (max_z - min_z)
                u_off = bx0 - min_z * u_scale
            self.fits[vi][0] = u_scale
            self.fits[vi][1] = u_off
            self.fits[vi][2] = float(by0)
            self.fits[vi][3] = float(by1)

        img_bv = gltf["bufferViews"][gltf["images"][0]["bufferView"]]
        orig_im = Image.open(io.BytesIO(blob[img_bv["byteOffset"] : img_bv["byteOffset"] + img_bv["byteLength"]])).convert("RGB")
        self.AW, self.AH = orig_im.size
        self.orig_bytes = self._clean_base_head(orig_im.tobytes())

        # Load VRoid hair mesh for 3D previews
        h_gltf, h_blob = load_glb(HAIR_GLB)
        h_prim = h_gltf["meshes"][0]["primitives"][0]
        h_pos_raw = read_accessor(h_gltf, h_blob, h_prim["attributes"]["POSITION"])
        h_nrm_raw = read_accessor(h_gltf, h_blob, h_prim["attributes"]["NORMAL"])
        h_uv_raw = read_accessor(h_gltf, h_blob, h_prim["attributes"]["TEXCOORD_0"])
        h_idx_raw = read_accessor(h_gltf, h_blob, h_prim["indices"])
        head_w = worlds[joint_nodes[joint_names.index("Head")]]
        add_head = max(p[1] for p in h_pos_raw) < 0.6
        self.h_ntris = len(h_idx_raw) // 3
        self.h_tris = (ctypes.c_int32 * len(h_idx_raw))(*h_idx_raw)
        self.h_pos = (ctypes.c_float * (len(h_pos_raw) * 3))()
        self.h_nrm = (ctypes.c_float * (len(h_pos_raw) * 3))()
        self.h_uv = (ctypes.c_float * (len(h_pos_raw) * 2))()
        for i, (px, py, pz) in enumerate(h_pos_raw):
            if add_head:
                px += head_w[12]
                py += head_w[13]
                pz += head_w[14]
            self.h_pos[i * 3 + 0] = px
            self.h_pos[i * 3 + 1] = py
            self.h_pos[i * 3 + 2] = pz
            self.h_nrm[i * 3 + 0] = h_nrm_raw[i][0]
            self.h_nrm[i * 3 + 1] = h_nrm_raw[i][1]
            self.h_nrm[i * 3 + 2] = h_nrm_raw[i][2]
            self.h_uv[i * 2 + 0] = h_uv_raw[i][0]
            self.h_uv[i * 2 + 1] = h_uv_raw[i][1]
        self.hair_tex = bytes([71, 49, 35] * (64 * 64))

    def _clean_base_head(self, orig_bytes: bytes) -> bytes:
        """
        Clean two baked-in drawing artifacts on set_hero_base.glb's head/neck texture before baking outfits:
          1. The dark chin/jawline ink outline and under-chin neck smudges (y <= 1.408, plus outer jaw).
          2. The two small brown cheek marks from the bald drawing (below the outer eyes, ahead of the ears).
        The mouth, eyes, brows, nose and ears are strictly untouched.
        """
        import numpy as np
        from scipy import ndimage as nd

        AW, AH = self.AW, self.AH
        base = np.frombuffer(orig_bytes, dtype=np.uint8).reshape(AH, AW, 3).copy()
        tris = np.ctypeslib.as_array(self.tris_arr).reshape(-1, 3)
        pos = np.ctypeslib.as_array(self.posed_pos).reshape(-1, 3)
        uvs = np.ctypeslib.as_array(self.uv_arr).reshape(-1, 2)

        head_tris = np.where(pos[tris, 1].max(axis=1) > 1.30)[0]
        uv_x = np.full((AH, AW), np.nan, np.float32)
        uv_y = np.full((AH, AW), np.nan, np.float32)
        uv_z = np.full((AH, AW), np.nan, np.float32)

        for ti in head_tris:
            i0, i1, i2 = tris[ti]
            u0, v0 = uvs[i0, 0] * AW, uvs[i0, 1] * AH
            u1, v1 = uvs[i1, 0] * AW, uvs[i1, 1] * AH
            u2, v2 = uvs[i2, 0] * AW, uvs[i2, 1] * AH
            denom = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2)
            if abs(denom) < 1e-6:
                continue
            x0 = max(0, int(math.floor(min(u0, u1, u2))))
            x1 = min(AW - 1, int(math.ceil(max(u0, u1, u2))))
            y0 = max(0, int(math.floor(min(v0, v1, v2))))
            y1 = min(AH - 1, int(math.ceil(max(v0, v1, v2))))
            if x1 < x0 or y1 < y0:
                continue
            gy, gx = np.mgrid[y0 : y1 + 1, x0 : x1 + 1]
            cx, cy = gx + 0.5, gy + 0.5
            b0 = ((v1 - v2) * (cx - u2) + (u2 - u1) * (cy - v2)) / denom
            b1 = ((v2 - v0) * (cx - u2) + (u0 - u2) * (cy - v2)) / denom
            b2 = 1.0 - b0 - b1
            m = (b0 >= -1e-3) & (b1 >= -1e-3) & (b2 >= -1e-3)
            if not m.any():
                continue
            p0, p1, p2 = pos[i0], pos[i1], pos[i2]
            uv_x[y0 : y1 + 1, x0 : x1 + 1][m] = b0[m] * p0[0] + b1[m] * p1[0] + b2[m] * p2[0]
            uv_y[y0 : y1 + 1, x0 : x1 + 1][m] = b0[m] * p0[1] + b1[m] * p1[1] + b2[m] * p2[1]
            uv_z[y0 : y1 + 1, x0 : x1 + 1][m] = b0[m] * p0[2] + b1[m] * p1[2] + b2[m] * p2[2]

        lum = 0.299 * base[..., 0] + 0.587 * base[..., 1] + 0.114 * base[..., 2]
        valid = ~np.isnan(uv_y)
        mouth_protect = valid & (np.abs(uv_x) < 0.032) & (uv_y >= 1.409) & (uv_y <= 1.460) & (uv_z > 0.105)

        chin_zone = (
            valid
            & (
                ((uv_y >= 1.320) & (uv_y <= 1.408))
                | ((uv_y > 1.408) & (uv_y <= 1.445) & (np.abs(uv_x) > 0.042) & (uv_z > 0.04))
            )
            & ~mouth_protect
        )
        chin_blemish = chin_zone & (lum < 178)

        cheek_zone = (
            valid
            & (np.abs(uv_x) >= 0.060)
            & (np.abs(uv_x) <= 0.092)
            & (uv_y >= 1.455)
            & (uv_y <= 1.498)
            & (uv_z >= 0.068)
            & (uv_z <= 0.108)
        )
        cheek_blemish = cheek_zone & (lum < 178)

        blemish = nd.binary_dilation(chin_blemish | cheek_blemish, iterations=3) & valid & ~mouth_protect
        if not blemish.any():
            return orig_bytes

        clean_src = valid & ~blemish & (lum >= 182) & ~mouth_protect
        clean = base.astype(np.float32).copy()
        fill_mask = blemish | (~valid & nd.binary_dilation(blemish, iterations=8))
        _, idx = nd.distance_transform_edt(~clean_src, return_indices=True)
        clean[fill_mask] = base[idx[0][fill_mask], idx[1][fill_mask]]

        feather = nd.binary_dilation(blemish, iterations=3) & valid & ~mouth_protect
        for _ in range(14):
            blurred = np.stack([nd.gaussian_filter(clean[..., c], sigma=2.2) for c in range(3)], axis=-1)
            clean[fill_mask] = blurred[fill_mask]
            clean[feather & ~blemish] = 0.5 * clean[feather & ~blemish] + 0.5 * blurred[feather & ~blemish]

        return np.clip(clean + 0.5, 0, 255).astype(np.uint8).tobytes()

    def _tuck_view(self, im: Image.Image, vi: int, belt_y: float, skirt_y: float) -> Image.Image:
        """
        Shorten/tuck a hanging tunic skirt or apron below `belt_y` down to `skirt_y` by extending the outfit's own
        trousers (sampled just below `skirt_y`) cleanly up to the belt, with a crisp belt seam and cast shadow.
        Prevents painted-on skirts from splitting across the separate thighs of set_hero_base.glb.
        """
        import numpy as np
        from scipy import ndimage as nd

        arr = np.asarray(im, dtype=np.float32).copy()
        H, W, _ = arr.shape
        u_scale, u_off, by0, by1 = [self.fits[vi][k] for k in range(4)]
        y_to_v = lambda y: by0 + ((self.max_y - y) / (self.max_y - self.min_y)) * (by1 - by0)
        x_to_u = lambda x: x * u_scale + u_off

        v_belt = int(round(y_to_v(belt_y)))
        v_skirt = int(round(y_to_v(skirt_y)))
        v_samp0 = max(0, min(int(round(y_to_v(skirt_y - 0.025))), H - 2))
        v_samp1 = max(v_samp0 + 2, min(int(round(y_to_v(skirt_y - 0.135))), H - 1))

        # Horizontal torso/hip span only (|x| <= 0.21m), never touching the arms
        u_lo = max(0, int(round(min(x_to_u(-0.21), x_to_u(0.21)))))
        u_hi = min(W, int(round(max(x_to_u(-0.21), x_to_u(0.21)))))

        samp = arr[v_samp0:v_samp1, u_lo:u_hi]
        not_bg = samp.min(-1) < 238
        inner = nd.binary_erosion(not_bg, structure=np.ones((1, 9)))
        trouser_rgb = np.median(samp[inner], axis=0) if inner.any() else np.median(samp[not_bg], axis=0)

        v_blend = min(H, int(round(y_to_v(skirt_y - 0.035))))
        band = arr[v_belt:v_blend, u_lo:u_hi]
        fg = band.min(-1) < 238
        lab, n = nd.label(fg)
        if n > 1:
            cx_rel = int(round(u_off - u_lo))
            mid_labels = set(lab[:, max(0, cx_rel - 20) : min(lab.shape[1], cx_rel + 20)].ravel()) - {0}
            fg = np.isin(lab, list(mid_labels))

        col_has = inner.any(axis=0)
        col_rgb = np.zeros((u_hi - u_lo, 3), dtype=np.float32)
        for c in range(u_hi - u_lo):
            if col_has[c]:
                col_rgb[c] = np.median(samp[inner[:, c], c], axis=0)
        valid_cols = np.where(col_has)[0]
        if len(valid_cols):
            all_cols = np.arange(u_hi - u_lo)
            for ch in range(3):
                col_rgb[:, ch] = nd.gaussian_filter1d(np.interp(all_cols, valid_cols, col_rgb[valid_cols, ch]), sigma=5.0)
        else:
            col_rgb[:] = trouser_rgb

        bh = v_blend - v_belt
        v_idx = np.arange(bh, dtype=np.float32)
        belt_shadow = np.where(v_idx < 2.0, 0.45, np.clip(0.78 + 0.22 * ((v_idx - 2.0) / 14.0), 0.78, 1.0))
        cx_rel = u_off - u_lo
        dx = np.abs(np.arange(u_hi - u_lo, dtype=np.float32) - cx_rel) / max(1.0, (u_hi - u_lo) * 0.25)
        crotch_v = np.clip((v_idx - bh * 0.55) / max(1.0, bh * 0.35), 0.0, 1.0)
        crotch_shade = 1.0 - 0.08 * crotch_v[:, None] * np.exp(-(dx[None, :] ** 2) * 2.5)
        synth = col_rgb[None, :, :] * belt_shadow[:, None, None] * crotch_shade[:, :, None]

        v_cut = v_skirt - v_belt
        alpha = np.ones((bh, 1), dtype=np.float32)
        fade_start = max(0, v_cut - 4)
        if bh > fade_start:
            alpha[fade_start:, 0] = 1.0 - np.clip((v_idx[fade_start:] - fade_start) / max(1.0, bh - fade_start), 0.0, 1.0)

        m = fg[:, :, None] * alpha[:, :, None]
        arr[v_belt:v_blend, u_lo:u_hi] = band * (1.0 - m) + synth * m
        return Image.fromarray(np.clip(arr + 0.5, 0, 255).astype(np.uint8))

    def bake(self, outfit: str, neck_y: float | Tuple[float, float] = (1.330, 1.345), trim: int = 7) -> Tuple[Image.Image, ctypes.Array]:
        ref_dir = OUTFITS_REF_DIR / outfit
        tuck = TUCK_Y.get(outfit)
        view_bufs = []
        raw_views: List[Image.Image] = []
        self.last_trim = trim
        for vi, vname in enumerate(("front", "back", "left", "right")):
            im = Image.open(ref_dir / f"{vname}.png").convert("RGB")
            if tuck and vname in tuck:
                by, sy = tuck[vname]
                im = self._tuck_view(im, vi, by, sy)
            vw, vh = im.size
            dst_b = (ctypes.c_uint8 * (vw * vh * 3))()
            self.lib.bleed_view_c(im.tobytes(), vw, vh, 242, trim, 42, dst_b)
            view_bufs.append(bytes(dst_b))
            raw_views.append(im)

        front_y, back_y = neck_y if isinstance(neck_y, tuple) else (neck_y, neck_y)
        keep_orig = (ctypes.c_float * self.n_verts)()
        keep_head = (ctypes.c_float * self.n_verts)()
        for i in range(self.n_verts):
            vx = self.posed_pos[i * 3 + 0]
            vy = self.v_y[i]
            nz = self.posed_nrm[i * 3 + 2]
            t_back = max(0.0, min(1.0, (-nz + 0.3) / 0.6))
            cut = front_y * (1.0 - t_back) + back_y * t_back
            # Only apply the lower neck cutoff inside the neck cylinder (|x| <= 0.064..0.078) or above the shoulders
            # (y >= 1.365..1.379), so the tops of the shoulders (y = 1.31..1.36, |x| > 0.078) always keep outfit cloth.
            neck_r = max(0.0, min(1.0, (0.078 - abs(vx)) / 0.014))
            above_sh = max(0.0, min(1.0, (vy - 1.365) / 0.014))
            ko_head = max(0.0, min(1.0, (vy - cut) / 0.014)) * max(neck_r, above_sh)
            ko_hand = max(0.0, min(1.0, (self.v_handw[i] - 0.15) / 0.35))
            keep_head[i] = ko_head
            keep_orig[i] = max(ko_head, ko_hand)

        self.last_views = view_bufs
        self.last_raw = raw_views
        self.last_keep = keep_orig
        self.last_keep_head = keep_head
        out_atlas = self.project(view_bufs, keep_orig, self.orig_bytes)
        return Image.frombytes("RGB", (self.AW, self.AH), bytes(out_atlas)), out_atlas

    def project(self, view_bufs: List[bytes], keep: ctypes.Array, orig: bytes) -> ctypes.Array:
        """Lay four 1024 x 1024 RGB views onto the atlas as the outfit is laid on, keeping `orig` where `keep` is 1."""
        view_ptrs = (ctypes.c_char_p * 4)(*view_bufs)
        out_atlas = (ctypes.c_uint8 * (self.AW * self.AH * 3))()
        out_mask = (ctypes.c_uint8 * (self.AW * self.AH))()
        self.lib.bake_atlas(
            self.n_tris, self.tris_arr, self.posed_pos, self.posed_nrm, self.uv_arr,
            keep, self.is_arm, orig, self.AW, self.AH,
            view_ptrs, 1024, 1024, self.fits,
            ctypes.c_float(self.min_y), ctypes.c_float(self.max_y),
            out_atlas, out_mask,
        )
        return out_atlas

    def bake_masks(self) -> Tuple[Image.Image, dict]:
        """
        The mask beside the last outfit baked (docs/character-creation.md): r, the skin that shows in that outfit;
        g, the irises. The game recolours skin and eyes through it, keeping the drawn shading.

        Skin is found by colour, measured on the body's own painted head: on each drawing for what the outfit paints, on the
        body's texture for what is kept (the head and hands), and laid on the atlas exactly as the paint is.
        The irises are on the head, which every outfit keeps as the body has it.
        """
        import outfit_masks as om

        n = self.AW * self.AH
        black = [bytes(1024 * 1024 * 3)] * 4
        white = bytes([255]) * (n * 3)
        as_array = lambda buf: om.np.frombuffer(bytes(buf), dtype=om.np.uint8).reshape(self.AH, self.AW, 3)
        # Where the body's own paint is kept: all of it (head and hands) and the head alone.
        keep = as_array(self.project(black, self.last_keep, white))[..., 0] / 255.0
        head = as_array(self.project(black, self.last_keep_head, white))[..., 0] / 255.0
        # The texels the body uses (the rest is filler round its islands).
        used = as_array(self.project([white[: 1024 * 1024 * 3]] * 4, (ctypes.c_float * self.n_verts)(), bytes(n * 3)))[..., 0] > 127
        base = om.np.frombuffer(self.orig_bytes, dtype=om.np.uint8).reshape(self.AH, self.AW, 3)
        if not hasattr(self, "skin_model"):
            self.skin_model = om.skin_model(base, head > 0.99)
            self.iris, self.irises = om.find_irises(base, head > 0.99)
            self.base_skin = om.kept_skin(base, self.iris)
        grey = lambda m: om.np.repeat((m * 255).astype(om.np.uint8)[..., None], 3, -1)
        # Skin is found on each drawing as drawn, and then spread past its outline exactly as its paint is (bleed_view_c,
        # on a picture of flags: white background, red skin, black cloth). Found on the spread paint instead, the thin
        # forearms were lost in the smears (19 December 2026).
        views = []
        for im in self.last_raw:
            rgb = om.np.asarray(im)
            skin = om.classify(rgb, self.skin_model)
            flags = om.np.zeros_like(rgb)
            flags[..., 0] = (skin * 200).astype(om.np.uint8)
            flags[rgb.min(-1) >= 242] = 255
            vw, vh = im.size
            spread = (ctypes.c_uint8 * (vw * vh * 3))()
            self.lib.bleed_view_c(flags.tobytes(), vw, vh, 242, self.last_trim, 42, spread)
            red = om.np.frombuffer(bytes(spread), dtype=om.np.uint8).reshape(vh, vw, 3)[..., 0].astype(om.np.float32)
            views.append(grey(om.np.clip(red / 200.0, 0, 1)).tobytes())
        skin = as_array(self.project(views, self.last_keep, grey(self.base_skin).tobytes()))[..., 0]
        mask = om.np.zeros((self.AH, self.AW, 3), om.np.uint8)
        mask[..., 0] = skin
        mask[..., 1] = (self.iris * 255).astype(om.np.uint8)
        report = om.report(mask, keep, head, used, self.irises)
        return Image.fromarray(mask, "RGB"), report

    def render_turntable(self, outfit: str, out_atlas: ctypes.Array, rw: int = 440, rh: int = 620) -> Image.Image:
        panels = [
            (f"{outfit} — Front", 0.0),
            ("3/4 Front", math.radians(35)),
            ("Back", math.radians(180)),
            ("3/4 Back", math.radians(215)),
        ]
        sheet = Image.new("RGB", (rw * 4, rh), (242, 244, 247))
        draw = ImageDraw.Draw(sheet)
        scale = rh * 0.515
        cx_off, cy_off = rw * 0.5, rh * 0.90
        for pi, (label, yaw) in enumerate(panels):
            fb = (ctypes.c_uint8 * (rw * rh * 3))(*([242, 244, 247] * (rw * rh)))
            zbuf = (ctypes.c_float * (rw * rh))(*([-1e9] * (rw * rh)))
            self.lib.render_mesh(
                self.n_tris, self.tris_arr, self.posed_pos, self.posed_nrm, self.uv_arr,
                out_atlas, self.AW, self.AH,
                ctypes.c_float(yaw), ctypes.c_float(scale), ctypes.c_float(cx_off), ctypes.c_float(cy_off),
                rw, rh, fb, zbuf,
            )
            self.lib.render_mesh(
                self.h_ntris, self.h_tris, self.h_pos, self.h_nrm, self.h_uv,
                self.hair_tex, 64, 64,
                ctypes.c_float(yaw), ctypes.c_float(scale), ctypes.c_float(cx_off), ctypes.c_float(cy_off),
                rw, rh, fb, zbuf,
            )
            sheet.paste(Image.frombytes("RGB", (rw, rh), bytes(fb)), (pi * rw, 0))
            draw.text((pi * rw + 14, 12), label, fill=(40, 40, 40))
        return sheet


# Per-outfit neck cutoff (front_y, back_y): stops right above each outfit's collar/scarf so neither the drawing's
# front jaw shadow (y ~ 1.345) nor its back-of-neck hair tips (y ~ 1.355..1.390) are projected onto the neck.
NECK_Y = {
    "hero_start": (1.325, 1.335),
    "hero_everyday": (1.330, 1.355),
    "woodcutter": (1.330, 1.355),
    "farmer": (1.325, 1.335),
    "villager_a": (1.332, 1.372),
    "villager_b": (1.325, 1.335),
}

# Per-outfit tucked-in waist bounds (belt_bot_y, skirt_bot_y) for front and back: replaces the hanging tunic skirt or
# apron below the belt with the outfit's own trousers so painted-on clothes never split across the separate thighs.
TUCK_Y = {
    "hero_start": {"front": (0.902, 0.655), "back": (0.902, 0.655)},
    "villager_a": {"front": (0.898, 0.655), "back": (0.898, 0.655)},
    "villager_b": {"front": (0.894, 0.655), "back": (0.900, 0.655)},
    "hero_everyday": {"front": (0.892, 0.635), "back": (0.892, 0.635)},
    "woodcutter": {"front": (0.892, 0.645), "back": (0.892, 0.650)},
    "farmer": {"front": (0.900, 0.550), "back": (0.900, 0.655)},
}


def main() -> int:
    ap = argparse.ArgumentParser(description="Bake 4-view outfit drawings onto set_hero_base.glb's UV atlas.")
    ap.add_argument("outfits", nargs="*", help="Outfit names under public/assets/reference/outfits/")
    ap.add_argument("--all", action="store_true", help="Bake all outfits found under public/assets/reference/outfits/")
    ap.add_argument("--out-dir", type=Path, default=OUTFITS_OUT_DIR, help="Output root for <name>/atlas_2k.jpg")
    ap.add_argument("--glb-dir", type=Path, default=None, help="Optional directory to write drop-in painted <name>.glb files")
    ap.add_argument("--preview-dir", type=Path, default=None, help="Optional directory to write 4-view 3D turntable previews")
    ap.add_argument("--check-dir", type=Path, default=None, help="Write, per outfit, the mask laid over the outfit: 3D views and the atlas")
    ap.add_argument("--strict", action="store_true", help="Exit 1 when a mask fails its check (hands, head or irises)")
    args = ap.parse_args()

    names = sorted(p.name for p in OUTFITS_REF_DIR.iterdir() if p.is_dir() and (p / "front.png").exists()) if args.all else args.outfits
    if not names:
        ap.error("Specify one or more outfit names or --all")

    t0 = time.time()
    proj = HeroProjector()
    failed = 0
    for name in names:
        ts = time.time()
        neck_y = NECK_Y.get(name, 1.365)
        atlas_im, raw_atlas = proj.bake(name, neck_y=neck_y)
        out_path = args.out_dir / name / "atlas_2k.jpg"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        atlas_im.save(out_path, format="JPEG", quality=92, optimize=True)
        mask_im, rep = proj.bake_masks()
        mask_im.save(args.out_dir / name / "mask_2k.png", optimize=True)
        line = "  ".join(f"{k} {v}" for k, v in rep.items() if k != "ok")
        print(f"  {name:14s}    mask: {line}{'' if rep['ok'] else '  FAILED'}")
        failed += 0 if rep["ok"] else 1
        if args.check_dir:
            import outfit_masks as om
            args.check_dir.mkdir(parents=True, exist_ok=True)
            over = om.overlay(om.np.asarray(atlas_im), om.np.asarray(mask_im))
            over_buf = (ctypes.c_uint8 * len(over.tobytes())).from_buffer_copy(over.tobytes())
            top = proj.render_turntable(name, raw_atlas)
            low = proj.render_turntable(name + " skin (magenta) and irises (cyan)", over_buf)
            sheet = Image.new("RGB", (top.width, top.height * 2))
            sheet.paste(top, (0, 0))
            sheet.paste(low, (0, top.height))
            sheet.save(args.check_dir / f"{name}_mask.png", optimize=True)
            Image.fromarray(over).resize((1024, 1024)).save(args.check_dir / f"{name}_mask_atlas.jpg", quality=88)
        if args.glb_dir:
            save_glb_with_new_image(BASE_GLB, args.glb_dir / f"{name}.glb", atlas_im, f"{name}_atlas_2k")
        if args.preview_dir:
            args.preview_dir.mkdir(parents=True, exist_ok=True)
            prev = proj.render_turntable(name, raw_atlas)
            prev.save(args.preview_dir / f"{name}_3d.png", optimize=True)
        print(f"  {name:14s} -> {out_path.resolve().relative_to(REPO_ROOT) if out_path.resolve().is_relative_to(REPO_ROOT) else out_path} ({time.time() - ts:.2f}s)")
    print(f"Baked {len(names)} outfit(s) in {time.time() - t0:.2f}s.")
    if failed:
        print(f"{failed} mask(s) failed their check (see above).")
    return 1 if failed and args.strict else 0


if __name__ == "__main__":
    sys.exit(main())
