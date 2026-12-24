"""Omon qolish rejimi modellari: asboblar, uy ichi, bosh kiyimlar, o'z uyingiz. Rangsiz.

  blender -b --factory-startup -P models/src/build_life.py

Asboblar tik turadi: ish qismi pastda (z=0), sopi tepada, ish tomoni -Y.
Bosh kiyimlar odam boshiga mos joyda (z ~ 1.75) yasalgan.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
from mathutils import Matrix, Vector

import build_village as v
from build_village import PI, blob, box, lathe, tube
from build_village2 import move
from materials import M


def plate(outline, thick=0.006, curve=0.0):
    """XZ tekisligidagi yupqa metall (outline: (x, y, z))."""
    bm = bmesh.new()
    a = [bm.verts.new(q) for q in outline]
    b = [bm.verts.new((q[0], q[1] + thick, q[2])) for q in outline]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(len(a)):
        j = (i + 1) % len(a)
        bm.faces.new((a[i], b[i], b[j], a[j]))
    return v._obj(bm)


def arc_blade(center, radius, a0, a1, width, n=18, z=0.0):
    """Orak tigi: gorizontal yoysimon, uchi ingichka."""
    bm = bmesh.new()
    rows = []
    for i in range(n + 1):
        t = i / n
        a = a0 + (a1 - a0) * t
        w = width * (1 - t ** 2) + 0.003
        c, s = math.cos(a), math.sin(a)
        rows.append([bm.verts.new((center[0] + r * c, center[1] + r * s, z + dz)) for r, dz in ((radius - w, 0), (radius, 0.004), (radius, -0.004))])
    for r0, r1 in zip(rows, rows[1:]):
        for k in range(3):
            bm.faces.new((r0[k], r0[(k + 1) % 3], r1[(k + 1) % 3], r1[k]))
    return v._obj(bm)


def oroq():
    p = [tube([(0, 0, 0.05), (0, 0.004, 0.14), (0, 0, 0.23)], [0.019, 0.022, 0.018], 12)]
    p.append(M("temir", tube([(0, 0, 0.06), (0, -0.01, 0.02)], 0.012, 8)))
    p.append(M("polat", arc_blade((0.0, -0.17), 0.16, PI / 2, PI / 2 - 4.0, 0.042, z=0.02)))
    return p


def chalgi():
    p = [tube([(0, 0.02, 0.08), (0, 0.03, 0.75), (0, -0.02, 1.5)], [0.022, 0.021, 0.02], 10)]
    for z, x in ((1.0, 0.12), (1.35, -0.1)):
        p.append(tube([(0, 0.01, z), (x, -0.02, z + 0.02)], 0.016, 8))
    p.append(M("temir", tube([(0, 0.02, 0.1), (0, 0.02, 0.05)], 0.028, 10)))
    p.append(M("polat", arc_blade((-0.05, -0.62), 0.66, PI / 2 - 0.05, PI / 2 + 1.25, 0.085, z=0.05)))
    return p


def panshaxa():
    p = [tube([(0, 0, 0.32), (0, 0.008, 0.85), (0, 0, 1.38)], 0.02, 10)]
    p.append(tube([(-0.11, -0.02, 0.28), (0, 0, 0.34), (0.11, -0.02, 0.28)], 0.014, 8))
    for x in (-0.11, 0.0, 0.11):
        p.append(tube([(x, -0.005 if x == 0 else -0.02, 0.3), (x, -0.05, 0.16), (x, -0.09, 0.02)], [0.012, 0.009, 0.002], 8))
    return p


def karavot():
    """Toshakli karavot: uzunligi +-Y boyicha, bosh tomoni +Y."""
    p = []
    W, L = 1.15, 2.1
    for x in (-W / 2, W / 2):
        for y, h in ((-L / 2, 0.72), (L / 2, 1.0)):
            p.append(lathe([(0.035, 0), (0.055, 0.06), (0.04, 0.3), (0.05, h - 0.08), (0.065, h - 0.04), (0.0, h)], (x, y, 0), seg=10))
        p.append(box((0.08, L, 0.14), (x, 0, 0.34)))
    for y, h in ((-L / 2, 0.6), (L / 2, 0.88)):
        p.append(box((W, 0.07, 0.1), (0, y, h)))
        for k in range(9):
            p.append(box((0.05, 0.04, h - 0.4), (-W / 2 + (k + 1) * W / 10, y, (h + 0.4) / 2), bevel=0))
    p.append(M("mato_oq", box((W - 0.06, L - 0.06, 0.18), (0, 0, 0.45), bevel=0.06)))
    p.append(M("mato_kok", box((W + 0.04, L * 0.62, 0.06), (0, -L * 0.17, 0.55), bevel=0.025)))
    for k in range(6):
        p.append(M("mato_sariq", box((W + 0.05, 0.025, 0.02), (0, -L * 0.46 + k * 0.22, 0.585), bevel=0)))
    p.append(M("mato_oq", blob(0.18, (0, L / 2 - 0.3, 0.62), (2.0, 1.0, 0.55), rough=0.04)))
    return p


def xontaxta():
    p = [box((1.25, 0.85, 0.05), (0, 0, 0.34), bevel=0.016), box((1.1, 0.7, 0.05), (0, 0, 0.29))]
    for x in (-0.52, 0.52):
        for y in (-0.32, 0.32):
            p.append(lathe([(0.04, 0), (0.028, 0.06), (0.052, 0.16), (0.035, 0.24), (0.055, 0.31)], (x, y, 0), seg=10))
    return p


def sandiq():
    p = [box((1.15, 0.62, 0.55), (0, 0, 0.37), bevel=0.02)]
    for x in (-0.53, 0.53):
        for y in (-0.26, 0.26):
            p.append(M("yogoch_toq", box((0.09, 0.09, 0.1), (x, y, 0.05))))
    bm_top = tube([(-0.575, 0, 0.64), (0.575, 0, 0.64)], 0.31, 20)
    bm_top.data.transform(Matrix.Translation((0, 0, 0.64)) @ Matrix.Scale(0.45, 4, (0, 0, 1)) @ Matrix.Translation((0, 0, -0.64)))
    p.append(bm_top)
    for x in (-0.42, 0, 0.42):
        p.append(M("mis", box((0.07, 0.64, 0.57), (x, 0, 0.37), bevel=0)))
        p.append(M("mis", tube([(x, 0.315 * math.cos(a * PI / 12), 0.64 + 0.145 * math.sin(a * PI / 12)) for a in range(13)], 0.018, 6)))
        for z in (0.18, 0.36, 0.54):
            p.append(M("mis", blob(0.018, (x, -0.325, z), rough=0, sub=1)))
    p.append(M("temir", box((0.12, 0.04, 0.14), (0, -0.33, 0.58), bevel=0.01)))
    return p


def pech():
    p = [box((1.0, 0.8, 0.85), (0, 0, 0.425), bevel=0.05), M("temir", box((1.12, 0.92, 0.08), (0, 0, 0.88), bevel=0.025))]
    p.append(M("temir", box((0.34, 0.08, 0.3), (-0.2, -0.41, 0.36), bevel=0.02)))
    p.append(M("polat", box((0.26, 0.05, 0.02), (-0.2, -0.46, 0.45), bevel=0)))
    p.append(M("temir", tube([(0.25, 0.15, 0.9), (0.25, 0.15, 3.3)], 0.1, 14)))
    p.append(M("chinni_kok", lathe([(0.0, 0.92), (0.14, 0.93), (0.2, 1.02), (0.17, 1.14), (0.08, 1.2), (0.1, 1.23), (0.0, 1.27)], (-0.18, -0.08, 0), seg=18)))
    p.append(M("chinni_kok", tube([(-0.02, -0.08, 1.05), (0.1, -0.08, 1.1), (0.15, -0.08, 1.2)], [0.03, 0.02, 0.012], 8)))
    return p


def piyola(x, y, z):
    return M("chinni", lathe([(0.0, 0), (0.035, 0), (0.042, 0.012), (0.075, 0.055), (0.068, 0.056), (0.036, 0.018), (0.0, 0.016)], (x, y, z), seg=16))


def jug(x, y, z, k=1.0):
    return M("sopol", lathe([(0.0, 0), (0.07 * k, 0), (0.12 * k, 0.09 * k), (0.1 * k, 0.2 * k), (0.05 * k, 0.27 * k), (0.062 * k, 0.32 * k), (0.0, 0.31 * k)], (x, y, z), seg=16))


def javon():
    """Devorga tiralgan javon, idishlar bilan (old tomoni -Y)."""
    p = [box((1.5, 0.04, 1.8), (0, 0.19, 0.9))]
    for x in (-0.74, 0.74):
        p.append(box((0.05, 0.42, 1.85), (x, 0, 0.925)))
    for z in (0.1, 0.7, 1.25, 1.82):
        p.append(box((1.48, 0.42, 0.04), (0, 0, z)))
    for x in (-0.55, -0.3, -0.05):
        p.append(piyola(x, -0.04, 1.27))
    p.append(jug(0.4, -0.02, 1.27))
    p.append(jug(-0.45, 0, 0.72, 1.4))
    p.append(jug(0.0, 0, 0.72, 1.1))
    for k in range(3):
        p.append(M("chinni_kok", lathe([(0.0, 0), (0.17, 0), (0.19, 0.03), (0.16, 0.045), (0.0, 0.035)], (0.45, 0, 0.72 + k * 0.045), seg=20)))
    for x in (-0.36, 0.36):
        p.append(box((0.68, 0.03, 0.55), (x, -0.215, 0.4), bevel=0.01))
        p.append(M("mis", blob(0.025, (x * 0.15, -0.24, 0.42), rough=0, sub=2)))
    return p


def gilam():
    p = [box((2.8, 2.0, 0.012), (0, 0, 0.012), bevel=0)]
    for w, h in ((2.6, 1.8), (2.3, 1.5), (1.2, 0.8)):
        for s in (-1, 1):
            trim = "mato_sariq" if w > 2.4 else ("mato_oq" if w > 2 else "mato_kok")
            p.append(M(trim, box((w, 0.045, 0.008), (0, s * h / 2, 0.022), bevel=0)))
            p.append(M(trim, box((0.045, h, 0.008), (s * w / 2, 0, 0.022), bevel=0)))
    for x in (-0.3, 0, 0.3):
        p.append(M("mato_sariq", box((0.2, 0.2, 0.006), (x, 0, 0.022), (0, 0, PI / 4), bevel=0)))
    for i in range(48):
        for s in (-1, 1):
            p.append(M("mato_oq", box((0.09, 0.012, 0.006), (s * 1.45, -0.98 + i * 0.0417, 0.008), bevel=0)))
    for x, y in ((-1.0, 0.0), (1.0, 0.0), (0.0, -0.78)):
        p.append(M("mato_qizil" if y < 0 else "mato_yashil", box((0.6, 0.45, 0.07), (x, y, 0.05), bevel=0.028)))
    return p


def choynak():
    p = [lathe([(0.0, 0), (0.06, 0), (0.1, 0.06), (0.095, 0.12), (0.06, 0.16), (0.03, 0.17), (0.035, 0.19), (0.0, 0.205)], seg=20)]
    p.append(tube([(0.08, 0, 0.06), (0.15, 0, 0.11), (0.17, 0, 0.17)], [0.022, 0.014, 0.009], 8))
    p.append(tube([(-0.08, 0, 0.13), (-0.15, 0, 0.12), (-0.14, 0, 0.05), (-0.08, 0, 0.045)], 0.011, 8))
    p += [piyola(0.25, -0.12, 0), piyola(-0.26, -0.14, 0)]
    return p


def non():
    p = []
    for x, y, z in ((0, 0, 0), (0.02, 0.01, 0.052)):
        p.append(lathe([(0.0, 0), (0.12, 0), (0.15, 0.025), (0.14, 0.05), (0.1, 0.055), (0.075, 0.028), (0.0, 0.026)], (x, y, z), seg=24, wobble=0.04))
    return p


def pichan():
    """Orilgan ot uyumi."""
    p = [blob(0.3, (0, 0, 0.08), (1.2, 1.2, 0.5), rough=0.45, sub=3, smooth=False)]
    for _ in range(170):
        a, r = random.uniform(0, 2 * PI), random.uniform(0.05, 0.42)
        base = Vector((r * math.cos(a), r * math.sin(a), max(0.02, 0.24 - r * 0.5)))
        d = Vector((math.cos(a + 1.6), math.sin(a + 1.6), random.uniform(-0.2, 0.35))).normalized()
        p.append(tube([base - d * 0.12, base + d * 0.12], [0.006, 0.002], 3, caps=False))
    return p


def urug_qop():
    p = [lathe([(0.0, 0), (0.11, 0), (0.14, 0.1), (0.11, 0.2), (0.06, 0.24), (0.085, 0.29), (0.07, 0.3), (0.0, 0.26)], seg=14, wobble=0.08)]
    p.append(M("arqon", tube([(0.064 * math.cos(a * PI / 8), 0.064 * math.sin(a * PI / 8), 0.24) for a in range(17)], 0.008, 6, caps=False)))
    return p


def telpak():
    p = [lathe([(0.118, 0.0), (0.138, 0.02), (0.142, 0.075), (0.125, 0.12), (0.07, 0.15), (0.0, 0.158)], (0, 0.008, 1.742), seg=28, wobble=0.05)]
    for _ in range(150):
        a, t = random.uniform(0, 2 * PI), random.uniform(0.0, 0.9)
        r = 0.142 * (1 - t ** 3 * 0.6)
        p.append(blob(0.017, (r * math.cos(a), 0.008 + r * math.sin(a), 1.75 + t * 0.13), rough=0.4, sub=1))
    return p


def salla():
    p = [blob(0.11, (0, 0.008, 1.79), (1.05, 1.05, 0.75), rough=0.03)]
    for k in range(9):
        z, tilt = 1.755 + k * 0.011, (0.022 if k % 2 else -0.022)
        r = 0.128 - abs(k - 3) * 0.006
        p.append(tube([(r * math.cos(a * PI / 16), 0.008 + r * math.sin(a * PI / 16), z + tilt * math.cos(a * PI / 16 + k)) for a in range(33)], 0.017, 8, caps=False))
    p.append(tube([(-0.11, 0.05, 1.79), (-0.135, 0.08, 1.68), (-0.13, 0.1, 1.55)], [0.025, 0.03, 0.02], 8))
    return p


# ---------------------------------------------------------------- oz uyingiz (ichiga kiriladi)
W, D, H, T = 10.0, 6.0, 2.9, 0.25


def uy_oila():
    p = [M("taxta", box((W, D, 0.02), (0, 0, 0.01), bevel=0))]
    for k in range(int(W / 0.4)):
        p.append(M("taxta", box((0.38, D - 2 * T, 0.008), (-W / 2 + 0.2 + k * 0.4, 0, 0.024), bevel=0)))
    fy, by = -D / 2 + T / 2, D / 2 - T / 2
    front = [(-2.9, 1.2, 0.9, 1.25), (0, 1.4, 0, 2.3), (2.9, 1.2, 0.9, 1.25)]
    p += move(v.wall(-W / 2, W / 2, 0, 0, H, T, front), (0, fy, 0))
    p += move(v.wall(-W / 2, W / 2, 0, 0, H, T, [(-2.0, 1.0, 1.1, 1.0), (2.9, 1.0, 1.1, 1.0)]), (0, by, 0))
    for s in (-1, 1):
        p += move(v.wall(-(D / 2 - T), D / 2 - T, 0, 0, H, T, [(0, 1.0, 1.0, 1.1)]), (s * (W / 2 - T / 2), 0, 0), PI / 2)
    # deraza romlari (ikki tomondan korinadi)
    for x, y, rz in ((-2.9, fy, 0), (2.9, fy, 0), (-2.0, by, PI), (2.9, by, PI)):
        h = 1.25 if rz == 0 else 1.0
        w = 1.2 if rz == 0 else 1.0
        sill = 0.9 if rz == 0 else 1.1
        frame = [box((w + 0.08, T + 0.06, 0.07), (0, 0, sill)), box((w + 0.08, T + 0.06, 0.07), (0, 0, sill + h)),
                 box((0.07, T + 0.04, h), (-w / 2, 0, sill + h / 2)), box((0.07, T + 0.04, h), (w / 2, 0, sill + h / 2)),
                 box((0.045, 0.05, h), (0, 0, sill + h / 2)), box((w, 0.05, 0.045), (0, 0, sill + h * 0.62))]
        p += move(M("boyoq_kok", frame), (x, y, 0), rz)
        p += move([M("shisha", box((w, 0.02, h), (0, 0, sill + h / 2), bevel=0))], (x, y, 0), rz)
    for s in (-1, 1):
        frame = [box((T + 0.06, 1.08, 0.07), (0, 0, 1.0)), box((T + 0.06, 1.08, 0.07), (0, 0, 2.1)), box((0.05, 0.05, 1.1), (0, 0, 1.55))]
        p += move(M("boyoq_kok", frame), (s * (W / 2 - T / 2), 0, 0))
        p.append(M("shisha", box((0.02, 1.0, 1.1), (s * (W / 2 - T / 2), 0, 1.55), bevel=0)))
    # eshik kesakisi va ichkariga ochilgan qanot
    for x in (-0.76, 0.76):
        p.append(M("yogoch_toq", box((0.12, T + 0.08, 2.3), (x, fy, 1.15))))
    p.append(M("yogoch_toq", box((1.75, T + 0.1, 0.14), (0, fy, 2.37))))
    leaf = [box((0.14, 0.05, 2.2), (0.07 + k * 0.145, 0, 1.13), bevel=0.008) for k in range(9)]
    leaf += [box((1.25, 0.03, 0.1), (0.65, -0.04, z), bevel=0.006) for z in (0.3, 1.15, 2.0)]
    p += move(leaf, (-0.7, fy + 0.14, 0), math.radians(100))
    # ayvon ustunlari
    for x in (-4.8, -1.6, 1.6, 4.8):
        p += v.column(x, -D / 2 - 1.6, 0, H)
    return p


def uy_oila_tom():
    p = []
    n = 24
    for i in range(n + 1):
        x = -W / 2 + 0.12 + i * (W - 0.24) / n
        p.append(tube([(x, D / 2 + 0.3, H + 0.07), (x, -D / 2 - 1.95, H + 0.07)], 0.06, 7))
    p.append(M("taxta", box((W + 0.3, D + 2.1, 0.08), (0, -0.85, H + 0.17))))
    p.append(M("loy", box((W + 0.18, D + 1.9, 0.24), (0, -0.85, H + 0.32), bevel=0.09)))
    p.append(box((W + 0.2, 0.17, 0.2), (0, -D / 2 - 1.6, H - 0.02)))
    p.append(M("gisht", box((0.45, 0.45, 0.7), (4.2, 1.6, H + 0.7), bevel=0.04)))
    return p


ASSETS = [oroq, chalgi, panshaxa, karavot, xontaxta, sandiq, pech, javon, gilam, choynak, non, pichan, urug_qop, telpak, salla, uy_oila, uy_oila_tom]

if __name__ == "__main__":
    v.main(ASSETS, sheet="_jihozlar", blend="jihozlar")
