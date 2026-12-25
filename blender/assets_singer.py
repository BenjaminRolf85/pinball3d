"""Roxy, the singer of RIFFGEWITTER, and the little show stage she stands on.

An original character in the glamour style of the 1950s: platinum waves, a pleated white halter dress,
red pumps, a relaxed contrapposto with the knees together. She stands on a ventilation grate; the ball
rolls through the arch underneath, and the gust makes her dress billow (shape key "flare" of the skirt).

Unlike the older toys she is sculpted as a signed distance field: limbs, muscles, cloth and curls are
smoothly blended volumes that are meshed at a fraction of a millimetre and then reduced.

Units are millimetres, z up, facing -Y; z = 0 is the top of the grate.
"""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from skimage.measure import marching_cubes

import assets as A
import materials
from assets import MM, Builder, R, S, T

materials.SPECS.update({
    "singer_skin":  ((0.93, 0.62, 0.48), 0.0, 0.46, None),
    "singer_dress": ((0.93, 0.915, 0.88), 0.0, 0.62, None),
    "singer_hair":  ((0.93, 0.76, 0.44), 0.0, 0.40, None),
    "singer_shoe":  ((0.62, 0.012, 0.03), 0.0, 0.14, None),
    "stage_brass":  ((0.95, 0.66, 0.26), 1.0, 0.24, None),
    "stage_red":    ((0.30, 0.008, 0.02), 0.0, 0.32, None),
    "glow_warm":    ((0.0, 0.0, 0.0), 0.0, 0.50, (1.00, 0.74, 0.36)),
})
FACE_PNG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "textures", "roxy_face.jpg")

V = lambda *a: np.array(a, dtype=np.float64)


# ------------------------------------------------------------------------------ distance fields
def ell(P, c, r, rot=None):
    q = P - np.asarray(c, float)
    if rot is not None:
        q = q @ rot
    r = np.asarray(r, float)
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (r * r), axis=1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def ball(P, c, r):
    return np.linalg.norm(P - np.asarray(c, float), axis=1) - r


def cone(P, a, b, r1, r2):
    """Capsule with two radii."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    ba = b - a
    l2 = ba @ ba
    rr = r1 - r2
    a2 = l2 - rr * rr
    pa = P - a
    y = pa @ ba
    z = y - l2
    x2 = np.sum((pa * l2 - np.outer(y, ba)) ** 2, axis=1)
    y2, z2 = y * y * l2, z * z * l2
    k = np.sign(rr) * rr * rr * x2
    out = (np.sqrt(np.maximum(x2 * a2 / l2, 0)) + y * rr) / l2 - r1
    e1 = np.sign(z) * a2 * z2 > k
    e2 = np.sign(y) * a2 * y2 < k
    out = np.where(e2, np.sqrt(x2 + y2) / l2 - r1, out)
    return np.where(e1, np.sqrt(x2 + z2) / l2 - r2, out)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def path(P, pts, radii, k=0.6):
    d = None
    for i in range(len(pts) - 1):
        q = cone(P, pts[i], pts[i + 1], radii[i], radii[i + 1])
        d = q if d is None else smin(d, q, k)
    return d


def sculpt(f, lo, hi, vox, tris):
    """Mesh the zero level of f and reduce it; returns a bmesh in mm with outward normals."""
    lo = np.asarray(lo, float)
    n = [int(math.ceil((hi[i] - lo[i]) / vox)) + 1 for i in range(3)]
    gx, gy = np.meshgrid(lo[0] + np.arange(n[0]) * vox, lo[1] + np.arange(n[1]) * vox, indexing="ij")
    D = np.empty(n, dtype=np.float32)
    step = 12
    for k in range(0, n[2], step):
        zs = lo[2] + np.arange(k, min(n[2], k + step)) * vox
        P = np.stack([np.repeat(gx.ravel(), len(zs)), np.repeat(gy.ravel(), len(zs)), np.tile(zs, gx.size)], axis=1)
        D[:, :, k:k + len(zs)] = f(P).reshape(n[0], n[1], len(zs))
    vs, fs, _, _ = marching_cubes(D, 0.0, spacing=(vox,) * 3, gradient_direction="ascent")
    me = bpy.data.meshes.new("_sdf")
    me.from_pydata((vs + lo).tolist(), [], fs.tolist())
    ob = bpy.data.objects.new("_sdf", me)
    bpy.context.scene.collection.objects.link(ob)
    if len(fs) > tris:
        md = ob.modifiers.new("dec", 'DECIMATE')
        md.ratio = tris / len(fs)
        A._apply_modifiers(ob)
    bm = bmesh.new()
    ob.data.validate()
    bm.from_mesh(ob.data)
    A._remove(ob)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


# ------------------------------------------------------------------------------ body
SH_R, SH_L = V(-10.7, 0.9, 105.9), V(10.6, 0.9, 104.4)          # shoulders: her right one lifts with the arm
WAIST = (0.4, 0.4, 84.0)
NECK = (-0.4, 0.7, 108.7)


def torso(P, cloth=0.0):
    g = cloth
    d = ell(P, (0.4, 0.4, 84.5), (6.9 + g, 5.2 + g, 10))
    d = smin(d, ell(P, (1.2, 0.9, 72.5), (10.4 + g, 7.4 + g, 9.6)), 5)
    d = smin(d, ell(P, (-0.1, 0.6, 96.5), (8.3 + g, 5.7 + g, 10.6)), 4)
    for s in (-1, 1):
        d = smin(d, ell(P, (s * 3.9 - 0.1, -3.9, 97.2 + s * -0.25), (3.55 + g, 3.3 + g, 3.6 + g)), 1.9 + 1.4 * (cloth > 0))
    if cloth:
        return d
    d = smin(d, cone(P, (-8.4, 1.1, 105.3), (8.2, 1.1, 104.1), 2.7, 2.6), 3.2)
    d = smin(d, ball(P, SH_R, 2.65), 2.4)
    d = smin(d, ball(P, SH_L, 2.55), 2.6)
    d = smin(d, cone(P, (-0.2, 1.7, 103.6), (-0.4, 1.0, 108.6), 4.1, 2.4), 3.6)
    d = smin(d, cone(P, (-0.4, 1.0, 107.6), (-0.5, 0.3, 115.5), 2.35, 2.2), 1.0)
    return d


def arm(P, sh, el, wr, hand):
    sh, el, wr = np.asarray(sh, float), np.asarray(el, float), np.asarray(wr, float)
    d = ball(P, sh, 2.45)
    d = smin(d, cone(P, sh, el, 2.35, 1.66), 1.8)
    d = smin(d, cone(P, el, el + 0.36 * (wr - el), 1.68, 1.82), 1.3)
    d = smin(d, cone(P, el + 0.32 * (wr - el), wr, 1.8, 1.08), 1.6)
    # hand: palm and five relaxed fingers along `hand` = (forward, sideways, curl) directions
    f, s, c = (np.asarray(q, float) / np.linalg.norm(q) for q in hand)
    pc = wr + f * 2.5
    M = np.stack([s, c, f], axis=1)
    d = smin(d, ell(P, pc, (1.45, 0.7, 2.2), M), 0.9)
    for i, (off, ln) in enumerate(((-1.18, 3.3), (-0.4, 3.9), (0.4, 3.7), (1.16, 2.9))):
        b = pc + f * 1.7 + s * off
        m = b + f * ln * 0.55 + s * off * 0.18 + c * 0.35
        e = b + f * ln + s * off * 0.26 + c * 1.15
        d = smin(d, smin(cone(P, b, m, 0.52, 0.47), cone(P, m, e, 0.47, 0.36), 0.2), 0.32)
    b = pc - f * 0.6 - s * 1.25
    d = smin(d, smin(cone(P, b, b + f * 1.5 - s * 1.0 + c * 0.3, 0.62, 0.5), cone(P, b + f * 1.5 - s * 1.0 + c * 0.3, b + f * 3.0 - s * 1.15 + c * 0.7, 0.5, 0.38), 0.2), 0.5)
    return d


ARM_R = dict(sh=SH_R, el=(-20.6, -1.8, 113.6), wr=(-12.8, -1.2, 122.9), hand=((0.80, 0.18, 0.42), (0.40, -0.10, -0.90), (0.35, 0.9, 0.05)))
ARM_L = dict(sh=SH_L, el=(16.6, 3.0, 91.6), wr=(14.9, -5.9, 81.4), hand=((-0.40, -0.42, -0.86), (-0.85, -0.18, 0.48), (-0.35, 0.90, -0.2)))
KNEE_L, ANK_L, KNEE_R, ANK_R = (3.4, -1.0, 38.0), (2.0, 1.9, 10.4), (-1.9, -4.6, 38.6), (-4.7, -2.9, 10.6)
FEET = (((2.0, 1.9, 10.4), (2.0, 3.2, 6.6), (2.9, -5.6, 2.0), (3.4, -9.9, 1.55)),
        ((-4.7, -2.9, 10.6), (-4.4, -1.6, 6.7), (-6.6, -9.9, 2.0), (-7.8, -13.9, 1.55)))


def legs(P):
    out = None
    for hip, knee, ank, foot in (((5.4, 0.6, 68), KNEE_L, ANK_L, FEET[0]), ((-3.6, 0.2, 67), KNEE_R, ANK_R, FEET[1])):
        knee, ank = np.asarray(knee, float), np.asarray(ank, float)
        d = cone(P, hip, knee, 6.6, 3.3)
        d = smin(d, ell(P, knee + V(0, -0.5, -0.5), (3.15, 3.15, 3.6)), 1.6)
        low = knee + 0.16 * (ank - knee)
        d = smin(d, cone(P, low, ank, 2.85, 1.62), 1.6)
        d = smin(d, ell(P, knee + 0.33 * (ank - knee) + V(0, 1.25, 0), (3.0, 3.1, 8.2)), 1.8)       # calf
        d = smin(d, ball(P, np.asarray(foot[1]) + V(0, -0.2, 0.9), 1.55), 1.0)                       # heel
        d = smin(d, cone(P, ank + V(0, -0.4, -0.8), np.asarray(foot[2]) + V(0, 0.8, 0.9), 1.55, 1.15), 1.1)  # instep
        out = d if out is None else smin(out, d, 0.25)
    return out


def shoes(P):
    out = None
    for ank, heel, bal, toe in FEET:
        heel, bal, toe = V(*heel), V(*bal), V(*toe)
        fw = (toe - bal) / np.linalg.norm(toe - bal)
        d = smin(cone(P, bal + fw * -0.6, toe, 1.95, 1.05), cone(P, heel + V(0, 0, -0.5), bal + V(0, 0, 0.1), 1.95, 1.75), 1.2)
        # throat of the pump: cut away everything above a line from the heel collar to the vamp
        a, b = heel + V(0, 0, 1.7), bal + fw * 1.6 + V(0, 0, 1.0)
        ax = (b - a) / np.linalg.norm(b - a)
        up = np.cross(np.cross(ax, V(0, 0, 1)), ax)
        up /= np.linalg.norm(up)
        d = smax(d, (P - a) @ up - 0.1, 0.5)
        h = heel + V(0, 0.55, -1.2)
        d = smin(d, cone(P, h, (h[0], h[1] + 0.5, 0.45), 1.15, 0.42), 0.9)
        out = d if out is None else np.minimum(out, d)
    return np.maximum(out, 0.04 - P[:, 2])


# ------------------------------------------------------------------------------ dress
def pleat_fan(P):
    """Fine folds running from the neck strap over each cup."""
    x, z = P[:, 0], P[:, 2]
    s = np.where(x < 0, -1.0, 1.0)
    ang = np.arctan2(x - s * 4.0, 111.5 - z)
    return 0.15 * np.cos(ang * 46.0) * np.clip((z - 86) / 4, 0, 1) * np.clip((109 - z) / 3, 0, 1)


def bodice(P):
    x, y, z = P[:, 0] + 0.1, P[:, 1], P[:, 2]
    ax = np.abs(x)
    d = smin(torso(P, 0.7), torso(P) - 0.7, 1.4) + pleat_fan(P) * np.clip((ax - 0.36 * np.maximum(z - 91.6, 0)) / 1.2, 0, 1)
    outer = (ax - (11.0 - 0.60 * np.maximum(0, z - 95.0))) / 1.17
    neck = np.hypot(0.36 * np.maximum(z - 91.6, 0), 0.0) - ax
    neck = np.where(z > 91.6, neck / 1.06, -np.hypot(ax, 91.6 - z))
    back = (z - (96.5 - 3.4 * y)) / 3.5
    m = smax(smax(outer, neck, 0.5), back, 0.8)
    d = smax(d, m, 0.45)
    d = np.maximum(d, 83.2 - z)
    for s in (-1, 1):                                             # straps around the neck
        d = smin(d, path(P, [(s * 4.95 - 0.1, -2.6, 104.2), (s * 4.2 - 0.2, -1.5, 107.0), (s * 2.95 - 0.35, 0.8, 109.9), (s * 1.5 - 0.4, 2.8, 110.9), (-0.4, 3.2, 111.0)],
                         [0.95, 0.76, 0.62, 0.6, 0.6], 0.4), 0.9)
    return d


def belt(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    tilt = z + 0.05 * x
    d = torso(P, 1.25) - 0.17 * np.cos((tilt - 81.4) * 2 * math.pi / 1.5)
    d = smax(d, np.abs(tilt - 84.4) - 3.1, 0.5)
    # bow on her left hip
    c = V(6.4, -4.2, 84.2)
    for a, ln in ((28, 2.7), (-200, 2.5)):
        t = V(math.cos(math.radians(a)) * 0.86, math.cos(math.radians(a)) * 0.45, math.sin(math.radians(a)))
        d = smin(d, ell(P, c + t * ln * 0.85, (ln, 0.75, 1.35), np.stack([t / np.linalg.norm(t), V(0.45, -0.89, 0), np.cross(t / np.linalg.norm(t), V(0.45, -0.89, 0))], axis=1)), 0.35)
    d = smin(d, ball(P, c + V(0.2, -0.5, 0), 1.05), 0.3)
    return d


SKIRT = [(0.0, 7.75, 6.05, 82.6), (0.1, 9.2, 7.4, 79.8), (0.25, 12.0, 9.7, 74.6), (0.42, 14.5, 11.9, 67.5), (0.62, 17.2, 14.3, 58.6), (0.82, 19.9, 16.7, 49.6), (0.93, 21.3, 18.0, 45.0), (1.0, 22.2, 18.8, 42.2)]
FLARE = [(0.0, 7.75, 6.05, 82.6), (0.1, 9.9, 8.0, 80.6), (0.25, 15.4, 12.8, 77.2), (0.42, 21.6, 18.2, 72.6), (0.62, 28.0, 23.8, 66.4), (0.82, 32.4, 27.6, 58.4), (0.93, 33.8, 28.9, 53.4), (1.0, 34.0, 29.1, 50.4)]


def skirt(B, flare):
    SEG, RINGS, N = 130, 12, 26
    col = lambda prof, v, i: float(np.interp(v, [p[0] for p in prof], [p[i] for p in prof]))

    def point(v, u, inset=1.0):
        def shape(prof, k):
            rx, ry, z = (col(prof, v, i) for i in (1, 2, 3))
            fold = 1 + 0.055 * k * v ** 1.05 * math.cos(N * u) + 0.055 * k * v * v * math.cos(5 * u + 0.6) + 0.03 * k * v * v * math.cos(3 * u + 2.0)
            z += (1.1 + 1.5 * (k - 1) * 2) * v ** 3 * math.cos(5 * u + 0.6)
            return Vector((0.4 + 0.7 * v + rx * fold * inset * math.sin(u), 0.4 - 0.4 * v - ry * fold * inset * math.cos(u), z))
        p = shape(SKIRT, 1.0)
        if flare:
            q = shape(FLARE, 1.45)
            # her hand holds the front down on her left side
            du = (u - 0.72 + math.pi) % (2 * math.pi) - math.pi
            hold = 0.86 * math.exp(-(du / 0.62) ** 2)
            p = q.lerp(p, hold)
        return p

    bm = bmesh.new()
    vs = [i / (RINGS - 1) for i in range(RINGS)]
    vs = [v ** 1.15 for v in vs]
    rings = [[bm.verts.new(point(v, 2 * math.pi * j / SEG)) for j in range(SEG)] for v in vs]
    for i in range(RINGS - 1):
        for j in range(SEG):
            k = (j + 1) % SEG
            bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][k], rings[i][k]))
    # hem turned inwards and closed by a petticoat, also in the gust
    inner = [bm.verts.new(point(0.97, 2 * math.pi * j / SEG, 0.95) + Vector((0, 0, 0.6))) for j in range(SEG)]
    c = sum((q.co for q in inner), Vector()) / SEG
    hub = bm.verts.new((c.x, c.y, c.z + 7.0))
    for j in range(SEG):
        k = (j + 1) % SEG
        bm.faces.new((rings[-1][j], inner[j], inner[k], rings[-1][k]))
        bm.faces.new((inner[j], hub, inner[k]))
    B.add(bm, "singer_dress")


# ------------------------------------------------------------------------------ head
HEAD_ROT = np.array((Matrix.Rotation(math.radians(-13), 3, 'Z') @ Matrix.Rotation(math.radians(-8), 3, 'Y') @ Matrix.Rotation(math.radians(-5), 3, 'X')))


def face(q):
    d = ell(q, (0, 1.6, 13.1), (5.5, 6.6, 6.3))
    d = smin(d, ell(q, (0, -1.5, 10.4), (4.6, 4.9, 6.1)), 2.0)
    d = smin(d, ell(q, (0, -2.7, 6.9), (3.05, 3.1, 2.5)), 1.6)
    d = smin(d, ell(q, (0, -4.75, 5.45), (1.25, 1.15, 1.0)), 1.1)
    for s in (-1, 1):
        d = smin(d, ell(q, (s * 2.55, -3.75, 9.1), (1.55, 1.5, 1.45)), 1.3)
        d = smax(d, -ell(q, (s * 1.95, -6.75, 11.35), (1.35, 1.0, 0.72)), 0.8)
        d = smin(d, ell(q, (s * 1.95, -4.62, 11.25), (1.28, 1.2, 0.95)), 0.3)
    d = smin(d, cone(q, (0, -5.7, 11.9), (0, -6.95, 9.4), 0.36, 0.44), 0.8)
    d = smin(d, ball(q, (0, -7.05, 9.22), 0.55), 0.45)
    for s in (-1, 1):
        d = smin(d, ball(q, (s * 0.6, -6.42, 8.96), 0.38), 0.35)
        d = smin(d, ell(q, (s * 0.52, -5.98, 7.3), (0.92, 0.62, 0.36)), 0.32)
    d = smin(d, ell(q, (0, -5.85, 6.5), (1.12, 0.66, 0.44)), 0.35)
    d = smax(d, -ell(q, (0, -6.65, 6.93), (1.45, 0.55, 0.09)), 0.12)
    d = smin(d, cone(q, (0, 1.0, -0.5), (0, 0.0, 7.0), 2.3, 2.2), 1.3)
    return d


def _curl(q, c, r, ax, k=3.0, depth=0.30):
    """A pinned curl: a soft ball with a spiral groove, seen along `ax`."""
    c, ax = np.asarray(c, float), np.asarray(ax, float) / np.linalg.norm(ax)
    a = np.cross(ax, V(0, 0, 1.0))
    a /= np.linalg.norm(a)
    b = np.cross(ax, a)
    p = q - c
    u, v = p @ a, p @ b
    rho, th = np.hypot(u, v), np.arctan2(v, u)
    return np.linalg.norm(p, axis=1) - r + depth * np.cos(th + rho * k) * np.clip(rho / 0.6, 0, 1)


def hair(q):
    """Platinum bob set in finger waves: volumes, macro waves running around the head, fine strands
    along the flow, a big sweep from the side parting and a row of turned-in curls at the ends."""
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    ang = np.arctan2(x, -(y - 0.8))                              # 0 = front, +-pi = back
    d = ell(q, (0, 2.2, 13.8), (6.5, 7.3, 6.8))
    for s in (-1, 1):
        d = smin(d, ell(q, (s * 6.0, 0.9, 9.9), (2.35, 4.7, 5.4)), 1.6)
    d = smin(d, ell(q, (0, 5.7, 9.4), (6.4, 3.4, 6.0)), 2.0)
    # finger waves: ridges around the head, stronger towards the ends
    lower = np.clip((16.5 - z) / 7.0, 0, 1)
    d = d - 0.42 * lower * np.sin(z * 1.32 + 1.1 * np.sin(ang * 2.0) + 0.6)
    d = d + 0.11 * np.cos(ang * 40 + 2.2 * np.sin(z * 0.95 + 1.1 * np.sin(ang * 2.0)))
    d = smax(d, -ell(q, (0.0, -7.5, 9.2), (4.75, 5.0, 6.9)), 0.9)
    # sweep from the parting over the forehead to her right, a smaller one to her left
    sweep = path(q, [(2.6, -3.7, 18.0), (0.2, -5.4, 18.7), (-2.8, -5.7, 18.1), (-5.2, -4.5, 16.2), (-6.7, -3.1, 13.6), (-6.4, -2.5, 11.2), (-7.0, -2.0, 9.0)], [1.35, 1.95, 2.2, 2.1, 1.85, 1.6, 1.5], 0.9)
    sweep = sweep + 0.12 * np.cos((z * 1.5 + x * 0.55 + np.hypot(y + 5.0, z - 18.5) * 2.4) * 2.1)
    d = smin(d, sweep, 0.55)
    left = path(q, [(3.0, -3.6, 18.0), (5.2, -3.3, 16.6), (6.7, -2.3, 14.0), (6.5, -2.0, 11.6), (7.1, -1.7, 9.3)], [1.3, 1.75, 1.75, 1.5, 1.45], 0.9)
    d = smin(d, left + 0.10 * np.cos((z * 1.4 - x * 0.8 + y * 0.6) * 3.4), 0.55)
    front = V(0, -1, 0.1)
    ends = [((-6.5, -2.3, 6.9), 1.75, front), ((6.6, -2.0, 7.1), 1.75, front), ((-7.4, 0.3, 6.1), 1.85, (-0.8, -0.6, 0)), ((7.4, 0.6, 6.3), 1.85, (0.8, -0.6, 0)),
            ((-7.0, 3.2, 5.6), 1.9, (-1, 0.1, 0)), ((7.0, 3.4, 5.8), 1.9, (1, 0.1, 0)), ((-5.0, 5.9, 5.2), 1.95, (-0.6, 0.8, 0)), ((5.0, 6.0, 5.4), 1.95, (0.6, 0.8, 0)),
            ((-2.0, 7.0, 5.0), 1.95, (-0.2, 1, 0)), ((1.6, 7.0, 5.1), 1.95, (0.2, 1, 0))]
    for c, r, ax in ends:
        d = smin(d, _curl(q, c, r, ax, 2.6, 0.24), 0.5)
    return d


def _face_material():
    m = materials.mat("singer_face")
    b = materials._principled(m)
    if not m.get("painted") and os.path.exists(FACE_PNG):
        img = bpy.data.images.load(FACE_PNG)
        tex = m.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.extension = 'EXTEND'
        m.node_tree.links.new(tex.outputs["Color"], b.inputs["Base Color"])
        m["painted"] = True
    return m


materials.SPECS["singer_face"] = materials.SPECS["singer_skin"]
FACE_BOX = (-6.5, 6.5, 2.0, 22.0)                                 # x0, x1, z0, z1 of the painting (head frame)


def make_singer(name="roxy"):
    def part(builder, nm, pivot, parent, parent_pivot=(0, 0, 0), sharp=70):
        bmesh.ops.translate(builder.bm, vec=tuple(-c for c in pivot), verts=builder.bm.verts)
        return builder.finish(nm, origin=tuple(Vector(pivot) - Vector(parent_pivot)), parent=parent, sharp_deg=sharp)

    B = Builder()
    B.add(sculpt(legs, (-12, -16, 1.0), (14, 9, 70), 0.42, 1500), "singer_skin")
    B.add(sculpt(shoes, (-11, -17, -0.4), (7, 6, 9.5), 0.26, 1300), "singer_shoe")
    root = B.finish(name, sharp_deg=70)

    # skirt with the gust as a shape key
    ps = (WAIST[0], WAIST[1], 82.0)
    Sk = Builder()
    skirt(Sk, False)
    sk = part(Sk, name + "_skirt", ps, root, sharp=80)
    Sf = Builder()
    skirt(Sf, True)
    fl = part(Sf, "_flare", ps, None, sharp=80)
    sk.shape_key_add(name="Basis", from_mix=False)
    key = sk.shape_key_add(name="flare", from_mix=False)
    for i, v in enumerate(fl.data.vertices):
        key.data[i].co = v.co
    key.value = 0.0
    A._remove(fl)

    # torso with bodice, belt and the left arm that holds the dress
    Tb = Builder()
    Tb.add(sculpt(lambda P: smin(np.maximum(torso(P), 80 - P[:, 2]), arm(P, **ARM_L), 1.6), (-16, -14, 72), (22, 9, 114.5), 0.40, 3000), "singer_skin")
    Tb.add(sculpt(bodice, (-12, -10, 81.5), (12, 9, 112.5), 0.28, 4200), "singer_dress")
    Tb.add(sculpt(belt, (-11, -9, 80.4), (12, 9, 88.5), 0.28, 1300), "singer_dress")
    tor = part(Tb, name + "_torso", WAIST, root)

    # head
    def local(f):
        return lambda P: f((P - V(*NECK)) @ HEAD_ROT)

    H = Builder()
    fm = sculpt(local(face), (-9, -10, 107), (8, 9.5, 130), 0.24, 3200)
    uv = fm.loops.layers.uv.new("UVMap")
    rot = Matrix(HEAD_ROT.tolist()).transposed()
    x0, x1, z0, z1 = FACE_BOX
    for f in fm.faces:
        for lp in f.loops:
            q = rot @ (lp.vert.co - Vector(NECK))
            back = max(0.0, q.y - 0.5)                            # behind the ears only plain skin
            lp[uv].uv = ((q.x * (1 + 0.0 * back) - x0) / (x1 - x0) if back <= 0 else 0.02, (q.z - z0) / (z1 - z0) if back <= 0 else 0.02)
    _face_material()
    H.add(fm, "singer_face")
    H.add(sculpt(local(hair), (-13, -11, 108), (12, 13, 132), 0.25, 6800), "singer_hair")
    for s in (-1, 1):                                             # drop earrings
        c = Matrix(HEAD_ROT.tolist()) @ Vector((s * 5.0, -2.2, 7.4)) + Vector(NECK)
        H.sphere(0.5, tuple(c), "stage_brass", u=8, v=6)
        H.sphere(0.78, tuple(c + Vector((0, -0.1, -1.4))), "white_plastic", u=10, v=8)
    part(H, name + "_head", NECK, tor, WAIST, sharp=75)

    Ar = Builder()
    Ar.add(sculpt(lambda P: arm(P, **ARM_R), (-27, -7, 100), (-3, 7, 132), 0.30, 1500), "singer_skin")
    c = Vector(ARM_R["wr"]) + (Vector(ARM_R["el"]) - Vector(ARM_R["wr"])).normalized() * 1.6
    ax = (Vector(ARM_R["el"]) - Vector(ARM_R["wr"])).normalized()
    Ar.torus(1.55, 0.34, "stage_brass", segs=20, sides=6, M=T(*c) @ A._aim(ax))
    part(Ar, name + "_arm_R", tuple(SH_R), tor, WAIST)
    return root


# ------------------------------------------------------------------------------ show stage
STAGE_Z = 37.0


def make_show_stage(name="roxystage"):
    """Little brass stage with a ventilation grate. Ball tunnel underneath: |x| < 22, z < 30.
    Origin on the playfield in the middle of the tunnel. Extra objects: *_glow parts."""
    B, G, W = Builder(), Builder(), Builder()

    def slab(rx, ry, n=3.2, seg=40):
        return [(math.copysign(abs(math.cos(t)) ** (2 / n), math.cos(t)) * rx, math.copysign(abs(math.sin(t)) ** (2 / n), math.sin(t)) * ry) for t in (2 * math.pi * i / seg for i in range(seg))]

    X, Y, PIER = 37.6, 22.0, 30.0
    # two piers with rounded fronts, dark tunnel between them
    for s in (-1, 1):
        B.prism([(s * PIER + x, y) for x, y in slab(7.4, 17.5, 3.4, 28)], 0, 30.4, "stage_red", bevel=0.6)
        for z in (2.0, 28.4):
            B.tube([(s * PIER + x, y, z) for x, y in slab(7.7, 17.8, 3.4, 28)], 0.9, "stage_brass", sides=6, closed=True)
        for k in range(5):
            B.box((1.0, 0.7, 20), (s * PIER + (k - 2) * 2.6, -17.3 + abs(k - 2) ** 2 * 0.35, 15), "stage_brass", bevel=0.3)
    B.prism(slab(X, Y), 30.4, 35.2, "stage_red", bevel=0.5)
    B.tube([(x, y, 30.9) for x, y in slab(X + 0.3, Y + 0.3)], 0.95, "stage_brass", sides=6, closed=True)
    B.tube([(x, y, 35.4) for x, y in slab(X + 0.2, Y + 0.2)], 1.15, "stage_brass", sides=6, closed=True)
    # top: floor ring around the grate well
    gx, gy = 21.0, 14.5
    from shapely.geometry import Polygon
    ring = Polygon(slab(X - 0.6, Y - 0.6)).difference(Polygon(slab(gx, gy, 4)))
    outer, inner = list(ring.exterior.coords)[:-1], [list(r.coords)[:-1] for r in ring.interiors]
    from mathutils.geometry import tessellate_polygon
    loops = [[Vector((x, y, 0)) for x, y in lp] for lp in [outer] + inner]
    flat = [p for lp in loops for p in lp]
    bm = bmesh.new()
    vs = [bm.verts.new((p.x, p.y, 36.4)) for p in flat]
    for t in tessellate_polygon(loops):
        f = bm.faces.new([vs[i] for i in t])
        f.normal_update()
        if f.normal.z < 0:
            f.normal_flip()
    B.add(bm, "black_plastic")
    B.tube([(x, y, 36.6) for x, y in slab(gx, gy, 4)], 0.8, "stage_brass", sides=6, closed=True)
    # grate: slats with two cross bars, warm light from below
    for k in range(-9, 10):
        B.box((0.95, gy * 2 - 1.2 - (2.5 if abs(k) == 9 else 0), 1.7), (k * 2.2, 0, STAGE_Z - 0.85), "steel", bevel=0.2)
    for y in (-5.2, 5.2):
        B.box((gx * 2 - 1.6, 0.8, 1.1), (0, y, STAGE_Z - 1.4), "steel")
    G.prism(slab(gx - 0.4, gy - 0.4, 4, 40), 35.25, 35.45, "glow_warm")
    # chase bulbs along the front edge
    pts = [p for p in slab(X + 1.0, Y + 1.0, 3.2, 72) if p[1] < 7]
    for p in pts[::2]:
        W.sphere(1.15, (p[0], p[1], 33.2), "glow_warm", u=7, v=4)
    # name plate over the arch
    B.box((30, 1.6, 7.6), (0, -Y - 0.5, 33.0), "black_plastic", bevel=0.5)
    try:
        bm, w, h = A._text_solid("ROXY", 260, 1.0)
        k = 5.4 / h
        N = Builder()
        N.add(bm, "glow_red", T(0, -Y - 1.6, 33.0) @ R('X', 90) @ S(k, k, 0.8))
    except Exception as exc:  # the sign is decoration only
        print("WARNING roxy sign:", exc)
        N = None
    root = B.finish(name, sharp_deg=40)
    if N:
        N.finish(name + "_name_glow", parent=root, smooth=False)
    G.finish(name + "_grate_glow", parent=root, smooth=False)
    W.finish(name + "_bulbs_glow", parent=root)
    return root
