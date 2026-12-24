"""Qishloq uylari va hovli qismlari (rangsiz). Eshik tomoni -Y.

  blender -b --factory-startup -P models/src/build_houses.py
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

import build_village as v
from build_village import PI, beam, blob, box, leaves, lathe, tube
from build_village2 import gable, move, slates
from materials import M


def shell(W, D, H, base, T, front, back=((0, 0.8, 1.0, 0.9),), cy=0.0, cx=0.0):
    """Poydevor va tort devor; old devorda ochiq joylar, derazalar bilan."""
    p = [M("tosh", box((W + 0.24, D + 0.24, base), (cx, cy, base / 2), bevel=0.03))]
    fy, by = cy - D / 2 + T / 2, cy + D / 2 - T / 2
    p += move(v.wall(-W / 2, W / 2, 0, base, H, T, list(front)), (cx, fy, 0))
    p += move(v.wall(-W / 2, W / 2, 0, base, H, T, list(back)), (cx, by, 0))
    for s in (-1, 1):
        # yon devorda deraza o'rni ochiq: oynadan ichkari ko'rinadi
        p += move(v.wall(-(D / 2 - T), D / 2 - T, 0, base, H, T, [(0, 0.7, 1.0, 0.9)]), (cx + s * (W / 2 - T / 2), cy, 0), PI / 2)
    for x, w, sill, h in front:
        if sill > 0:
            p += v.window(cx + x, cy - D / 2 + 0.05, base + sill, w, h, shutters=False)
        else:
            p += v.door(cx + x, cy - D / 2 + 0.1, base, w, h, double=w > 1.1)
    for x, w, sill, h in back:
        p += move(v.window(0, 0, 0, w, h, shutters=False), (cx - x, cy + D / 2 - 0.05, base + sill), PI)
    for s in (-1, 1):
        p += move(v.window(0, 0, 0, 0.7, 0.9, shutters=False), (cx + s * (W / 2 + 0.03), cy, base + 1.0), s * PI / 2)
    return p


def flat_roof(W, D, z, cx=0.0, cy=0.0, over=0.45):
    """Loy tom: yogoch tosinlar (vassa) va qalin qatlam."""
    p = []
    n = max(2, int(W / 0.42))
    for i in range(n + 1):
        x = cx - W / 2 + 0.12 + i * (W - 0.24) / n
        p.append(M("yogoch", tube([(x, cy + D / 2 + over * 0.7, z + 0.07), (x, cy - D / 2 - over, z + 0.07)], 0.06, 7)))
    p.append(M("taxta", box((W + 0.3, D + over, 0.08), (cx, cy - over * 0.15, z + 0.17))))
    p.append(M("loy", box((W + 0.18, D + over * 0.7, 0.24), (cx, cy - over * 0.15, z + 0.32), bevel=0.09)))
    return p


def rubble(W, D, base, cy=0.0, cx=0.0):
    """Poydevor tagidagi toshlar."""
    p = []
    for y in (cy - D / 2 - 0.13, cy + D / 2 + 0.13):
        x = cx - W / 2
        while x < cx + W / 2:
            r = random.uniform(0.11, 0.2)
            p.append(M("tosh", blob(r, (x + r, y, r * 0.55), (1.2, 0.6, 0.8), rough=0.35, sub=1, smooth=False)))
            x += r * 2.2
    return p


def uy_kichik():
    """Kichik eski paxsa uy."""
    W, D, H, base = 5.4, 3.8, 2.5, 0.3
    p = shell(W, D, H, base, 0.34, [(-1.5, 0.75, 1.0, 0.8), (0.5, 0.95, 0, 1.9)])
    p += flat_roof(W, D, base + H)
    p += rubble(W, D, base)
    # paxsa qavatlari va suv novi
    for k in range(1, 4):
        z = base + k * H / 4
        for s in (-1, 1):
            p.append(box((0.04, D + 0.02, 0.05), (s * (W / 2 + 0.005), 0, z), bevel=0.012, jitter=0.008))
        for x0, x1 in ((-W / 2, -1.9), (1.0, W / 2)):
            p.append(box((x1 - x0, 0.04, 0.05), ((x0 + x1) / 2, -D / 2 - 0.005, z), bevel=0.012, jitter=0.008))
    for s in (-1, 1):
        p.append(M("yogoch", tube([(s * 2.2, -D / 2, base + H + 0.34), (s * 2.2, -D / 2 - 0.9, base + H + 0.24)], 0.045, 7)))
    p.append(box((0.4, 0.4, 0.8), (1.7, 0.8, base + H + 0.75), bevel=0.06, jitter=0.01))
    p.append(M("tosh", box((1.5, 0.5, 0.2), (0.5, -D / 2 - 0.35, 0.1), bevel=0.04)))
    return p


def uy_ayvonli():
    """Uzun ayvonli uy, panjarali."""
    W, D, H, base = 10.0, 4.0, 2.8, 0.5
    p = shell(W, D, H, base, 0.3, [(-3.6, 0.95, 0.85, 1.2), (-1.7, 1.0, 0, 2.15), (0.4, 0.95, 0.85, 1.2), (2.0, 0.95, 0.85, 1.2), (3.8, 1.0, 0, 2.15)], cy=0.9)
    p.append(M("tosh", box((W + 0.24, 2.0, base), (0, -2.0, base / 2), bevel=0.03)))
    p += v.bricks(-W / 2 - 0.12, W / 2 + 0.12, -3.03, 0.0, 5, bw=0.42, bh=0.1)
    p += flat_roof(W, D + 1.9, base + H, cy=-0.05)
    xs = [-4.85, -2.9, -0.95, 0.95, 2.9, 4.85]
    for x in xs:
        p += v.column(x, -2.8, base, H - 0.02)
    for a, b in zip(xs, xs[1:]):
        if a < 0 < b:
            continue
        p.append(M("boyoq_kok", box((b - a, 0.07, 0.07), ((a + b) / 2, -2.8, base + 0.8))))
        for k in range(1, 9):
            p.append(M("boyoq_kok", box((0.045, 0.045, 0.68), (a + (b - a) * k / 9, -2.8, base + 0.45))))
    for i in range(3):
        p.append(M("tosh", box((1.7, 0.32, base / 3 * (3 - i)), (0, -3.2 - i * 0.32, base / 6 * (3 - i)), bevel=0.025)))
    p.append(M("gisht", box((0.45, 0.45, 0.8), (3.2, 1.8, base + H + 0.75), bevel=0.04)))
    return p


def uy_ikki_qavat():
    """Ikki qavatli, yuqorida ayvoncha."""
    W, D, H, base = 7.6, 4.6, 2.7, 0.4
    p = shell(W, D, H, base, 0.3, [(-2.4, 1.0, 0.85, 1.2), (0.2, 1.1, 0, 2.15), (2.5, 1.0, 0.85, 1.2)])
    z2 = base + H
    p.append(M("yogoch", box((W + 0.1, D + 1.3, 0.22), (0, -0.65, z2 + 0.11), bevel=0.03)))
    for i in range(18):
        p.append(M("yogoch", tube([(-W / 2 + 0.15 + i * (W - 0.3) / 17, -D / 2 + 0.2, z2 - 0.05), (-W / 2 + 0.15 + i * (W - 0.3) / 17, -D / 2 - 1.45, z2 - 0.05)], 0.055, 7)))
    upper = shell(W, D, 2.5, 0.22, 0.28, [(-2.4, 1.1, 0.7, 1.2), (0, 1.0, 0, 2.0), (2.4, 1.1, 0.7, 1.2)])
    p += move(upper, (0, 0, z2))
    y = -D / 2 - 1.2
    for x in (-3.75, -1.25, 1.25, 3.75):
        p += v.column(x, y, z2 + 0.22, 2.45)
        p.append(M("yogoch", box((0.15, 0.15, z2), (x, y, z2 / 2), bevel=0.02)))
    p.append(M("boyoq_kok", box((W, 0.08, 0.08), (0, y, z2 + 1.08))))
    for k in range(43):
        p.append(M("boyoq_kok", box((0.05, 0.05, 0.82), (-W / 2 + 0.05 + k * (W - 0.1) / 42, y, z2 + 0.64), bevel=0.008)))
    top = z2 + 0.22 + 2.5
    p.append(M("yogoch", box((W + 0.2, D + 1.4, 0.14), (0, -0.6, top + 0.07))))
    for s in (-1, 1):
        p.append(gable(s * (W / 2 - 0.12), D, top + 0.14, 1.35, 0.2))
    p += M("cherepitsa", slates(W, D / 2, top + 0.14, 1.35))
    # tashqi zina
    for i in range(14):
        h = z2 * (i + 1) / 14
        p.append(M("taxta", box((0.95, 0.3, 0.08), (W / 2 + 0.62, 1.8 - i * 0.28, h - 0.04), bevel=0.012)))
    for x in (W / 2 + 0.18, W / 2 + 1.06):
        p.append(M("yogoch", beam((x, 2.0, 0.05), (x, -2.0, z2 - 0.05), 0.06, 0.2)))
    p.append(M("taxta", box((1.2, 0.8, 0.14), (W / 2 + 0.55, -2.3, z2 + 0.05))))
    return p


def uy_burchak():
    """Gamma shaklidagi hovli uy."""
    H, base = 2.7, 0.4
    p = shell(8.0, 3.8, H, base, 0.3, [(-2.3, 1.0, 0.85, 1.15), (0.1, 1.0, 0, 2.1), (2.0, 0.9, 0.85, 1.15)], cy=1.6)
    p += flat_roof(8.0, 3.8, base + H, cy=1.6)
    wing = shell(4.4, 3.4, H, base, 0.3, [(-0.9, 0.9, 0.85, 1.1), (1.0, 0.95, 0, 2.05)])
    wing += flat_roof(4.4, 3.4, base + H)
    p += move(wing, (-2.3, -2.0, 0), PI / 2)
    for x in (0.4, 2.2, 3.9):
        p += v.column(x, -1.3, 0.12, H + base - 0.12)
    p.append(M("tosh", box((4.4, 1.6, 0.12), (1.9, -0.55, 0.06), bevel=0.03)))
    p.append(M("yogoch", box((4.6, 1.85, 0.16), (1.9, -0.62, base + H + 0.26), bevel=0.05)))
    p.append(M("yogoch", box((4.5, 0.16, 0.18), (1.9, -1.3, base + H + 0.1))))
    p += rubble(8.0, 3.8, base, cy=1.6)
    return p


def uy_tunuka():
    """Tunuka tomli uy, kichik ayvoncha bilan."""
    W, D, H, base, rise = 7.0, 5.0, 2.8, 0.5, 1.7
    p = shell(W, D, H, base, 0.3, [(-2.2, 1.0, 0.85, 1.25), (0, 1.05, 0, 2.15), (2.2, 1.0, 0.85, 1.25)])
    p += v.bricks(-W / 2 - 0.12, W / 2 + 0.12, -D / 2 - 0.14, 0.0, 4, bw=0.4, bh=0.12)
    top = base + H
    slope = math.atan2(rise, D / 2)
    out = D / 2 + 0.45
    length = out / math.cos(slope)
    for s in (-1, 1):
        x = s * (W / 2 - 0.12)
        p.append(gable(x, D, top, rise, 0.2))
        cy, cz = s * out / 2, top + rise - out / 2 * math.tan(slope) + 0.1
        p.append(M("tunuka_yashil", box((W + 0.8, length, 0.03), (0, cy, cz), (-s * slope, 0, 0), bevel=0.006)))
        for k in range(int((W + 0.8) / 0.3) + 1):
            rx = -(W + 0.8) / 2 + k * 0.3
            p.append(M("tunuka_yashil", box((0.045, length, 0.045), (min(rx, (W + 0.8) / 2), cy, cz + 0.025), (-s * slope, 0, 0), bevel=0.012)))
    p.append(M("temir", tube([(-W / 2 - 0.42, 0, top + rise + 0.12), (W / 2 + 0.42, 0, top + rise + 0.12)], 0.07, 10)))
    # eshik ustidagi soyabon
    p.append(M("tunuka", box((2.4, 1.3, 0.04), (0, -D / 2 - 0.62, top - 0.22), (0.24, 0, 0), bevel=0.008)))
    for s in (-1, 1):
        p.append(M("yogoch", box((0.11, 0.11, top - 0.4), (s * 1.05, -D / 2 - 1.15, (top - 0.4) / 2), bevel=0.016)))
    for i in range(3):
        p.append(M("tosh", box((1.8, 0.32, base / 3 * (3 - i)), (0, -D / 2 - 0.28 - i * 0.32, base / 6 * (3 - i)), bevel=0.025)))
    p.append(M("gisht", box((0.42, 0.42, 1.2), (-2.0, 0.9, top + rise - 0.2), bevel=0.03)))
    return p


# ---------------------------------------------------------------- hovli qismlari
def loy_devor():
    """4 m paxsa devor bolagi."""
    bm = bmesh.new()
    n = 16
    prof = [(-0.24, 0.0), (-0.2, 0.55), (-0.19, 0.6), (-0.17, 1.15), (-0.16, 1.2), (-0.14, 1.55), (-0.21, 1.6), (-0.13, 1.74), (0, 1.8),
            (0.13, 1.74), (0.21, 1.6), (0.14, 1.55), (0.16, 1.2), (0.17, 1.15), (0.19, 0.6), (0.2, 0.55), (0.24, 0.0)]
    rings = []
    for i in range(n + 1):
        x = -2.0 + 4.0 * i / n
        ring = []
        for y, z in prof:
            k = noise.noise(Vector((x * 1.7, z * 3, y * 3))) * 0.03
            ring.append(bm.verts.new((x, y + k, z + (k if z > 0 else 0))))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(len(prof) - 1):
            bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    return [v._obj(bm)]


def darvoza_tomli():
    """Tomchali qishloq darvozasi, qanotlari ochiq. Kirish eni 3 m."""
    p = []
    for s in (-1, 1):
        p.append(M("gisht", box((0.5, 0.55, 2.5), (s * 1.75, 0, 1.25), bevel=0.05, jitter=0.006)))
        p.append(M("tosh", box((0.6, 0.66, 0.3), (s * 1.75, 0, 0.15), bevel=0.04)))
        hinge = Vector((s * 1.5, 0, 0))
        leaf = []
        for k in range(10):
            x = s * (1.5 - 0.075 - k * 0.148)
            leaf.append(box((0.14, 0.07, 2.2), (x, 0, 1.17), bevel=0.012))
        for z in (0.35, 1.15, 2.0):
            leaf.append(box((1.45, 0.04, 0.11), (s * 0.76, -0.055, z)))
            for k in range(7):
                leaf.append(M("temir", blob(0.024, (s * (0.15 + k * 0.2), -0.085, z), rough=0, sub=1)))
        ring = [(s * 0.2 + 0.07 * math.cos(a * PI / 8), -0.09, 1.35 + 0.07 * math.sin(a * PI / 8)) for a in range(17)]
        leaf.append(M("temir", tube(ring, 0.012, 6, caps=False)))
        m = Matrix.Translation(hinge) @ Matrix.Rotation(-s * math.radians(105), 4, "Z") @ Matrix.Translation(-hinge)
        for ob in leaf:
            ob.data.transform(m)
        p += leaf
    p.append(M("yogoch_toq", box((4.3, 0.5, 0.26), (0, 0, 2.62), bevel=0.04)))
    for s in (-1, 1):
        for r in range(4):
            t = r / 4
            p.append(M("cherepitsa", box((4.7, 0.2, 0.035), (0, s * (0.55 - t * 0.48), 2.82 + t * 0.34), (-s * 0.61, 0, 0), bevel=0.007, jitter=0.004)))
    p.append(M("cherepitsa", tube([(-2.36, 0, 3.2), (2.36, 0, 3.2)], 0.06, 8)))
    return p


def oshxona():
    """Yozgi oshxona: ayvon, ochoq va qozon."""
    p = []
    W, D = 3.4, 2.6
    for x in (-W / 2, W / 2):
        for y, h in ((-D / 2, 2.3), (D / 2, 2.5)):
            p.append(tube([(x, y, 0), (x, y, h)], 0.08, 8))
    slope = math.atan2(0.2, D)
    for k in range(17):
        p.append(M("yogoch_toq", box((0.2, D + 0.5, 0.04), (-W / 2 - 0.15 + k * 0.23, 0, 2.45), (slope, 0, 0), bevel=0.008, jitter=0.004)))
    p += M("loy", v.wall(-W / 2, W / 2, D / 2, 0, 1.6, 0.22, []))
    p.append(M("loy", box((1.3, 0.8, 0.62), (-0.7, D / 2 - 0.55, 0.31), bevel=0.09)))
    p.append(M("kuya", box((0.34, 0.1, 0.3), (-0.7, D / 2 - 0.95, 0.22), bevel=0.04)))
    p.append(M("qozon", lathe([(0.0, 0.42), (0.2, 0.46), (0.34, 0.6), (0.39, 0.72), (0.42, 0.73), (0.38, 0.74), (0.0, 0.66)], (-0.7, D / 2 - 0.55, 0), seg=28)))
    p.append(M("temir", tube([(-0.7, D / 2 - 0.25, 0.6), (-0.7, D / 2 - 0.2, 3.1)], 0.11, 12)))
    p.append(box((1.1, 0.55, 0.06), (0.8, D / 2 - 0.45, 0.78)))
    for x in (0.34, 1.26):
        p.append(box((0.07, 0.45, 0.76), (x, D / 2 - 0.45, 0.38)))
    for x, r in ((0.5, 0.12), (0.83, 0.09), (1.15, 0.14)):
        p.append(M("sopol", lathe([(r * 0.5, 0), (r, r * 0.6), (r * 0.9, r * 1.4), (r * 0.5, r * 1.8), (r * 0.6, r * 2.1), (0.0, r * 2.0)], (x, D / 2 - 0.45, 0.81), seg=18)))
    for i in range(10):
        p.append(tube([(0.9 + random.uniform(-0.05, 0.05), -0.75 + i * 0.001, 0.05 + (i % 4) * 0.085), (1.55, -0.7 + (i // 4) * 0.12, 0.05 + (i % 4) * 0.085)], 0.042, 6))
    return p


def tok():
    """Uzum soriga chiqarilgan tok."""
    p = []
    W, D, H = 4.6, 3.2, 2.4
    for x in (-W / 2, 0, W / 2):
        for y in (-D / 2, D / 2):
            p.append(tube([(x, y, 0), (x, y, H)], 0.055, 7))
        p.append(tube([(x, -D / 2 - 0.25, H), (x, D / 2 + 0.25, H)], 0.035, 6))
    for k in range(9):
        y = -D / 2 + k * D / 8
        p.append(tube([(-W / 2 - 0.25, y, H + 0.05), (W / 2 + 0.25, y, H + 0.05)], 0.02, 5))
    tips = []
    for x in (-W / 2, W / 2):
        stem = [(x + 0.08, D / 2, 0), (x + 0.02, D / 2 + 0.05, 0.8), (x + 0.12, D / 2 - 0.03, 1.6), (x, D / 2, 2.45)]
        p.append(M("postloq", tube(stem, [0.075, 0.055, 0.045, 0.035], 8)))
        for i in range(3):
            pts = [Vector((x, D / 2, 2.45))]
            for k in range(4):
                pts.append(Vector((x + (-x) * (k + 1) / 5 + random.uniform(-0.5, 0.5), D / 2 - (k + 1) * D / 4 + (i - 1) * 0.3, H + 0.13)))
            p.append(M("postloq", tube(pts, [0.03, 0.022, 0.016, 0.011, 0.006], 5)))
    for i in range(46):
        tips.append(((random.uniform(-W / 2, W / 2), random.uniform(-D / 2, D / 2), H + 0.17), 0.3))
    p.append(M("barg_tok", leaves(tips, 9, 0.11, 1.0, flat=0.28)))
    for _ in range(13):
        x, y = random.uniform(-W / 2 + 0.2, W / 2 - 0.2), random.uniform(-D / 2 + 0.2, D / 2 - 0.2)
        for row, n in enumerate((6, 5, 4, 2, 1)):
            for k in range(n):
                a = 2 * PI * k / n + row
                rr = 0.012 * n
                p.append(M("uzum", blob(0.028, (x + rr * math.cos(a), y + rr * math.sin(a), H - 0.04 - row * 0.042), rough=0, sub=1)))
    return p


ASSETS = [uy_kichik, uy_ayvonli, uy_ikki_qavat, uy_burchak, uy_tunuka, loy_devor, darvoza_tomli, oshxona, tok]

if __name__ == "__main__":
    v.main(ASSETS, sheet="_uylar", blend="uylar")
