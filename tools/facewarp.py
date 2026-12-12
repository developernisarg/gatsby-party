# Moving-least-squares (affine) face warps with hand-placed control points. numpy + PIL only.
import numpy as np, sys, math
from PIL import Image, ImageOps

def mls_warp(img, src, dst, box, alpha=1.0):
    """Output pixel at dst_i shows what was at src_i. box = region warped (outside untouched)."""
    a = np.asarray(img).astype(np.float32); H, W = a.shape[:2]
    x0, y0, x1, y1 = box
    # pin the box border so the warp fades out inside the box
    ring = [(x, y0) for x in np.linspace(x0, x1, 12)] + [(x, y1) for x in np.linspace(x0, x1, 12)] + \
           [(x0, y) for y in np.linspace(y0, y1, 12)] + [(x1, y) for y in np.linspace(y0, y1, 12)]
    P = np.array(list(dst) + ring, np.float32)   # where control points end up
    Q = np.array(list(src) + ring, np.float32)   # where they come from
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    V = np.stack([xx.ravel(), yy.ravel()], 1)
    d2 = ((V[:, None, :] - P[None]) ** 2).sum(2)
    w = 1.0 / np.maximum(d2, 1e-6) ** alpha
    sw = w.sum(1, keepdims=True)
    ps = (w @ P) / sw; qs = (w @ Q) / sw
    ph = P[None] - ps[:, None]; qh = Q[None] - qs[:, None]
    # M = (sum w ph^T ph)^-1 (sum w ph^T qh)
    A = np.einsum('ni,nij,nik->njk', w, ph, ph)
    B = np.einsum('ni,nij,nik->njk', w, ph, qh)
    A[:, 0, 0] += 1e-6; A[:, 1, 1] += 1e-6
    M = np.linalg.solve(A, B)
    src_xy = np.einsum('nj,njk->nk', V - ps, M) + qs
    exact = d2.min(1) < 1e-6
    if exact.any():
        src_xy[exact] = Q[d2[exact].argmin(1)]
    sx = src_xy[:, 0].reshape(xx.shape); sy = src_xy[:, 1].reshape(xx.shape)
    # bilinear sample
    sx = np.clip(sx, 0, W - 1.001); sy = np.clip(sy, 0, H - 1.001)
    ix = sx.astype(int); iy = sy.astype(int); fx = (sx - ix)[..., None]; fy = (sy - iy)[..., None]
    c = a[iy, ix] * (1 - fx) * (1 - fy) + a[iy, ix + 1] * fx * (1 - fy) + a[iy + 1, ix] * (1 - fx) * fy + a[iy + 1, ix + 1] * fx * fy
    out = a.copy(); out[y0:y1, x0:x1] = c
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))

def mv(points, dx, dy):
    return [(x, y) for x, y in points], [(x + dx, y + dy) for x, y in points]

def build(spec):
    src, dst = [], []
    for pts, dx, dy in spec:
        s, d = mv(pts, dx, dy); src += s; dst += d
    return src, dst
