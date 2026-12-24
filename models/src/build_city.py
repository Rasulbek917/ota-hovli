"""Shahar, dala va asalarizor modellari (rangsiz).

  blender -b --factory-startup -P models/src/build_city.py

Oynalar alohida faylda (*_oyna), oyinda ular toqroq korinadi.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import bpy
from mathutils import Matrix, Vector

import build_village as v
from build_village import PI, beam, blob, box, lathe, tube
from build_village2 import move
from materials import M


def facade(W, D, z0, floors, fh, bay, ground_door=True):
    """Tort devorga deraza romlari va oynalar. (romlar, oynalar) qaytaradi."""
    frames, glass = [], []
    for side, length, offset, rz in (("old", W, D / 2, 0), ("orqa", W, D / 2, PI), ("chap", D, W / 2, -PI / 2), ("ong", D, W / 2, PI / 2)):
        n = max(1, int(length / bay))
        step = length / n
        fr, gl = [], []
        for f in range(floors):
            z = z0 + f * fh + fh * 0.28
            for i in range(n):
                x = -length / 2 + step * (i + 0.5)
                if ground_door and side == "old" and f == 0 and i == n // 2:
                    continue
                w, h = step * 0.55, fh * 0.56
                gl.append(M("shisha", box((w, 0.04, h), (x, -offset - 0.005, z + h / 2), bevel=0)))
                fr += [box((w + 0.14, 0.14, 0.09), (x, -offset - 0.05, z), bevel=0),
                       box((w + 0.14, 0.1, 0.07), (x, -offset - 0.03, z + h), bevel=0),
                       box((0.07, 0.1, h), (x - w / 2, -offset - 0.03, z + h / 2), bevel=0),
                       box((0.07, 0.1, h), (x + w / 2, -offset - 0.03, z + h / 2), bevel=0),
                       box((0.05, 0.07, h), (x, -offset - 0.03, z + h / 2), bevel=0)]
        frames += move(M("boyoq_oq", fr), (0, 0, 0), rz)
        glass += move(gl, (0, 0, 0), rz)
    return frames, glass


def block(floors, W, D, balcony=True):
    fh, base = 3.0, 0.5
    H = floors * fh
    p = [M("suvoq_toq", box((W + 0.3, D + 0.3, base), (0, 0, base / 2), bevel=0.03)), box((W, D, H), (0, 0, base + H / 2), bevel=0.05)]
    frames, glass = facade(W, D, base, floors, fh, 2.4)
    p += frames
    for f in range(1, floors + 1):
        p.append(M("beton", box((W + 0.14, D + 0.14, 0.16), (0, 0, base + f * fh), bevel=0.02)))
    # tom parapeti va jihozlar
    for s in (-1, 1):
        p.append(M("suvoq_toq", box((W, 0.2, 0.6), (0, s * (D / 2 - 0.1), base + H + 0.35))))
        p.append(M("suvoq_toq", box((0.2, D - 0.4, 0.6), (s * (W / 2 - 0.1), 0, base + H + 0.35))))
    p.append(M("tunuka", box((2.4, 2.0, 1.4), (W * 0.2, 0, base + H + 0.7))))
    p.append(M("tunuka", box((1.0, 1.0, 0.7), (-W * 0.25, D * 0.15, base + H + 0.35))))
    # kirish
    p.append(M("beton", box((2.6, 1.3, 0.16), (0, -D / 2 - 0.6, base + 2.75), bevel=0.03)))
    for s in (-1, 1):
        p.append(M("temir_qora", box((0.16, 0.16, 2.7), (s * 1.15, -D / 2 - 1.1, base + 1.35))))
    p += v.door(0, -D / 2 - 0.05, base, 1.6, 2.4)
    if balcony:
        n = max(1, int(W / 2.4))
        for f in range(1, floors):
            for i in range(0, n, 3):
                x = -W / 2 + W / n * (i + 0.5)
                z = base + f * fh + 0.12
                p.append(M("beton", box((1.9, 0.9, 0.12), (x, -D / 2 - 0.45, z))))
                p.append(M("temir_qora", box((1.9, 0.07, 0.07), (x, -D / 2 - 0.86, z + 1.0), bevel=0)))
                for k in range(9):
                    p.append(M("temir_qora", box((0.04, 0.04, 1.0), (x - 0.9 + k * 0.225, -D / 2 - 0.86, z + 0.5), bevel=0)))
    return p, glass


def uy5():
    return block(5, 16, 9)[0]


def uy5_oyna():
    return block(5, 16, 9)[1]


def uy9():
    return block(9, 13, 11, balcony=False)[0]


def uy9_oyna():
    return block(9, 13, 11, balcony=False)[1]


def shop():
    W, D = 12.0, 7.0
    p = [box((W, D, 7.0), (0, 0, 3.5), bevel=0.05)]
    frames, glass = facade(W, D, 3.5, 1, 3.2, 2.2, ground_door=False)
    p += frames
    # birinchi qavat vitrinalari
    for x in (-4.2, -1.4, 1.4, 4.2):
        glass.append(M("shisha", box((2.3, 0.05, 2.3), (x, -D / 2 - 0.01, 1.5), bevel=0)))
        for dx in (-1.2, 0, 1.2):
            p.append(M("temir_qora", box((0.09, 0.12, 2.45), (x + dx, -D / 2 - 0.04, 1.5), bevel=0)))
        p.append(M("tosh", box((2.5, 0.16, 0.14), (x, -D / 2 - 0.05, 0.3), bevel=0)))
    p.append(M("boyoq_qizil", box((W + 0.3, 0.5, 0.75), (0, -D / 2 - 0.15, 3.15), bevel=0.06)))
    for i in range(48):
        p.append(M("mato_qizil" if i // 2 % 2 else "mato_oq", box((0.23, 1.4, 0.05), (-W / 2 + 0.125 + i * 0.25, -D / 2 - 0.95, 2.82), (0.28, 0, 0), bevel=0)))
    p.append(M("beton", box((W + 0.4, D + 0.4, 0.3), (0, 0, 7.15), bevel=0.06)))
    return p, glass


def dokon():
    return shop()[0]


def dokon_oyna():
    return shop()[1]


def arch(x, width, height, y, depth=0.5):
    pts = [(x - width / 2, y, 0)]
    for i in range(13):
        a = PI - i * PI / 12
        pts.append((x + width / 2 * math.cos(a), y, height - width / 2 + width / 2 * math.sin(a)))
    pts.append((x + width / 2, y, 0))
    return tube(pts, depth / 2, 6)


def gumbaz():
    """Gumbazli katta bozor."""
    p = []
    R = 12.0
    p.append(M("tosh", lathe([(R + 1.5, 0), (R + 1.5, 0.35), (R + 0.8, 0.35), (R + 0.8, 0.6), (0.0, 0.6)], seg=48)))
    n = 16
    for i in range(n):
        a = 2 * PI * i / n
        side = 2 * R * math.sin(PI / n)
        r = R * math.cos(PI / n)
        parts = [arch(0, side * 0.72, 4.6, -r, 0.42),
                 box((side * 0.99, 0.55, 1.3), (0, -r, 5.3), bevel=0.05),
                 M("suvoq", box((side * 1.02, 0.75, 0.22), (0, -r, 6.05), bevel=0.04))]
        for s in (-1, 1):
            parts.append(box((side * 0.13, 0.6, 4.7), (s * side * 0.44, -r, 2.35), bevel=0.06))
        for k in range(5):
            parts.append(M("koshin", box((0.22, 0.62, 0.42), (-side * 0.32 + k * side * 0.16, -r, 5.35), bevel=0.02)))
        p += move(parts, (0, 0, 0), a + PI / n)
    p.append(lathe([(R * 0.96, 6.1), (R * 0.9, 7.2), (R * 0.62, 7.3), (R * 0.6, 8.6)], seg=64))
    dome = [(R * 0.6, 8.6)] + [(R * 0.62 * math.cos(t * PI / 2), 8.6 + 7.0 * math.sin(t * PI / 2)) for t in [i / 14 for i in range(1, 15)]]
    p.append(M("koshin", lathe(dome, seg=64)))
    for i in range(24):
        a = 2 * PI * i / 24
        p.append(M("koshin_toq", tube([(rr * 1.008 * math.cos(a), rr * 1.008 * math.sin(a), z) for rr, z in dome], 0.11, 5, caps=False)))
    p.append(M("mis", lathe([(0.7, 15.5), (0.9, 16.1), (0.35, 16.6), (0.55, 17.0), (0.12, 17.6), (0.04, 19.0), (0.0, 19.1)], seg=16)))
    return p


def minora():
    """Soatli minora."""
    p = [M("tosh", box((6.4, 6.4, 1.0), (0, 0, 0.5), bevel=0.1))]
    p.append(box((5.0, 5.0, 8), (0, 0, 5), bevel=0.12))
    p.append(box((4.2, 4.2, 12), (0, 0, 15), bevel=0.12))
    for z, s in ((9.1, 5.6), (21.2, 5.2), (25.6, 4.6)):
        p.append(M("koshin", box((s, s, 0.45), (0, 0, z), bevel=0.08)))
    p.append(box((3.6, 3.6, 4), (0, 0, 23.3), bevel=0.1))
    for rz in (0, PI / 2, PI, -PI / 2):
        face = [M("chinni", lathe([(1.35, 0), (1.35, 0.12), (1.15, 0.12), (1.15, 0.06), (0.0, 0.06)], (0, -1.85, 23.3), seg=32, rot=(PI / 2, 0, 0)))]
        face.append(M("temir_qora", box((0.09, 0.08, 0.85), (0, -1.98, 23.65), bevel=0)))
        face.append(M("temir_qora", box((0.6, 0.08, 0.09), (0.26, -1.98, 23.3), bevel=0)))
        for k in range(12):
            a = k * PI / 6
            face.append(M("temir_qora", box((0.07, 0.07, 0.18), (0.95 * math.sin(a), -1.95, 23.3 + 0.95 * math.cos(a)), (0, a, 0), bevel=0)))
        face.append(M("suvoq", arch(0, 1.6, 6.2, -2.55, 0.3)))
        for z in (11, 14.5, 18):
            face.append(M("koshin_toq", arch(0, 1.0, 2.2, -2.15, 0.22)))
            face[-1].data.transform(Matrix.Translation((0, 0, z)))
        p += move(face, (0, 0, 0), rz)
    p.append(M("koshin", lathe([(1.9, 25.8), (1.8, 27.2), (1.0, 28.6), (0.15, 29.4), (0.05, 31.0), (0.0, 31.1)], seg=32)))
    return p


def zavod():
    p = []
    W, D, H = 22.0, 13.0, 7.0
    p.append(box((W, D, H), (0, 0, H / 2), bevel=0.08))
    for i in range(6):
        x = -W / 2 + W / 6 * i
        bm = bmesh.new()
        a = [bm.verts.new((x + dx, -D / 2, H + dz)) for dx, dz in ((0, 0), (W / 6, 0), (W / 6, 2.0))]
        b = [bm.verts.new((q.co.x, D / 2, q.co.z)) for q in a]
        bm.faces.new(a)
        bm.faces.new(b[::-1])
        for k in range(3):
            bm.faces.new((a[k], b[k], b[(k + 1) % 3], a[(k + 1) % 3]))
        p.append(M("shifer", v._obj(bm)))
    for i in range(12):
        x = -W / 2 + W / 12 * (i + 0.5)
        p.append(M("beton", box((0.3, 0.2, H), (x + W / 24, -D / 2 - 0.08, H / 2))))
        if abs(x) > 2.4:
            p.append(M("temir_qora", box((1.3, 0.14, 0.14), (x, -D / 2 - 0.07, 3.0), bevel=0)))
            p.append(M("temir_qora", box((1.3, 0.14, 0.14), (x, -D / 2 - 0.07, 5.4), bevel=0)))
    for k in range(20):
        p.append(M("boyoq_kok", box((4.4, 0.1, 0.19), (0, -D / 2 - 0.08, 0.15 + k * 0.215), bevel=0.02)))
    for x, h in ((W / 2 + 2.2, 17.0), (W / 2 + 5.0, 13.0)):
        p.append(tube([(x, 2, 0), (x, 2, h * 0.5), (x, 2, h)], [1.0, 0.85, 0.7], 20))
        for z in (h * 0.33, h * 0.66, h - 0.2):
            p.append(M("suvoq", lathe([(0.95, 0), (0.95, 0.3), (0.7, 0.3)], (x, 2, z), seg=20)))
    p.append(M("temir", tube([(W / 2, 2, 5), (W / 2 + 2.2, 2, 5)], 0.4, 12)))
    return p


def favvora():
    p = [lathe([(4.2, 0), (4.3, 0.5), (4.0, 0.62), (3.7, 0.5), (3.65, 0.18), (0.0, 0.18)], seg=48)]
    p.append(lathe([(0.7, 0.18), (0.45, 0.5), (0.3, 1.5), (0.55, 1.7), (1.7, 1.95), (1.75, 2.1), (1.5, 2.05), (0.3, 1.95), (0.2, 3.0), (0.3, 3.1), (0.9, 3.3), (0.95, 3.4), (0.75, 3.38), (0.12, 3.3), (0.1, 3.9), (0.22, 4.05), (0.0, 4.2)], seg=32))
    for i in range(14):
        a = 2 * PI * i / 14
        c, s = math.cos(a), math.sin(a)
        p.append(M("suv_oq", tube([(r * c, r * s, z) for r, z in ((1.72, 2.05), (2.1, 2.15), (2.5, 1.7), (2.75, 0.9), (2.85, 0.2))], [0.03, 0.04, 0.035, 0.025, 0.012], 5)))
    return p


def fonar():
    p = [lathe([(0.22, 0), (0.22, 0.12), (0.12, 0.3), (0.09, 0.9), (0.07, 1.0), (0.055, 4.2), (0.09, 4.3), (0.0, 4.35)], seg=12)]
    for s in (-1, 1):
        p.append(tube([(0, 0, 3.9), (s * 0.35, 0, 4.25), (s * 0.7, 0, 4.2)], 0.03, 8))
        p.append(M("chiroq", lathe([(0.0, 0), (0.1, 0.02), (0.17, 0.3), (0.21, 0.34), (0.06, 0.46), (0.0, 0.48)], (s * 0.72, 0, 3.72), seg=12)))
    return p


def skameyka():
    p = []
    for s in (-1, 1):
        x = s * 0.82
        p.append(M("temir_qora", tube([(x, -0.28, 0), (x, -0.25, 0.45), (x, 0.2, 0.45), (x, 0.3, 0)], 0.035, 8)))
        p.append(M("temir_qora", tube([(x, 0.18, 0.45), (x, 0.3, 0.95)], 0.035, 8)))
    for y in (-0.22, -0.07, 0.08):
        p.append(box((1.85, 0.12, 0.045), (0, y, 0.49), bevel=0.012))
    for z, y in ((0.68, 0.23), (0.86, 0.27)):
        p.append(box((1.85, 0.045, 0.13), (0, y, z), (-0.22, 0, 0), bevel=0.012))
    return p


def car():
    """Yengil mashina, uzunligi +Y / -Y (old tomoni -Y)."""
    def shell(profile, width, bevel):
        bm = bmesh.new()
        a = [bm.verts.new((-width / 2, y, z)) for y, z in profile]
        b = [bm.verts.new((width / 2, y, z)) for y, z in profile]
        bm.faces.new(a)
        bm.faces.new(b[::-1])
        for i in range(len(a)):
            j = (i + 1) % len(a)
            bm.faces.new((a[i], b[i], b[j], a[j]))
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=3, affect="EDGES", profile=0.5)
        return v._obj(bm, smooth=True)

    p = [shell([(-2.2, 0.36), (-2.18, 0.82), (-1.35, 0.95), (1.55, 1.02), (2.2, 0.95), (2.18, 0.36), (1.7, 0.3), (-1.7, 0.3)], 1.76, 0.09)]
    p.append(shell([(-1.0, 0.96), (-0.3, 1.48), (0.95, 1.5), (1.65, 1.02)], 1.56, 0.07))
    glass = []
    for s in (-1, 1):
        glass.append(shell([(-0.82, 1.03), (-0.27, 1.41), (0.3, 1.42), (0.3, 1.03)], 0.02, 0.004))
        glass[-1].data.transform(Matrix.Translation((s * 0.79, 0, 0)))
        glass.append(shell([(0.42, 1.03), (0.42, 1.42), (0.9, 1.42), (1.42, 1.04)], 0.02, 0.004))
        glass[-1].data.transform(Matrix.Translation((s * 0.79, 0, 0)))
        for y in (-1.4, 1.4):
            x = s * 0.84
            p.append(M("rezina", tube([(x - 0.13, y, 0.34), (x + 0.13, y, 0.34)], 0.34, 24)))
            p.append(M("polat", tube([(x + s * 0.13, y, 0.34), (x + s * 0.15, y, 0.34)], 0.19, 20)))
            p.append(tube([(x + s * 0.02, y + 0.4 * math.cos(a * PI / 10), 0.34 + 0.4 * math.sin(a * PI / 10)) for a in range(11)], 0.045, 6))
        p.append(M("rezina", box((0.22, 0.12, 0.1), (s * 0.95, -0.85, 1.08), bevel=0.03)))
        p.append(M("chiroq", box((0.4, 0.05, 0.13), (s * 0.58, -2.22, 0.72), bevel=0.02)))
        p.append(M("qizil_chiroq", box((0.4, 0.05, 0.13), (s * 0.6, 2.22, 0.78), bevel=0.02)))
    glass.append(box((1.4, 0.025, 0.68), (0, -0.665, 1.235), (-0.918, 0, 0), bevel=0))
    glass.append(box((1.4, 0.025, 0.68), (0, 1.32, 1.275), (0.956, 0, 0), bevel=0))
    for z in (0.46, 0.55, 0.64):
        p.append(M("temir_qora", box((0.7, 0.05, 0.04), (0, -2.22, z), bevel=0)))
    return p, M("shisha", glass)


def mashina():
    return car()[0]


def mashina_oyna():
    return car()[1]


def archa():
    """Togdagi archa."""
    p = [M("postloq", tube([(0, 0, 0), (0, 0, 2.0), (0, 0, 5.6)], [0.22, 0.13, 0.02], 8))]
    for k in range(12):
        t = k / 11
        z, r = 0.8 + t * 4.6, 1.75 * (1 - t) + 0.25
        bm = bmesh.new()
        n = 18
        top = bm.verts.new((0, 0, z + r * 0.75))
        ring = []
        for i in range(n):
            a = 2 * PI * i / n + k * 0.4
            rr = r * (1.0 if i % 2 else 0.55) * random.uniform(0.85, 1.12)
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z - (0.16 if i % 2 else -0.06))))
        for i in range(n):
            bm.faces.new((top, ring[i], ring[(i + 1) % n]))
        p.append(v._obj(bm))
    return p


# ---------------------------------------------------------------- asalarizor
def asal_uya():
    """Asalari uyasi (qopqoqsiz)."""
    p = []
    for x in (-0.24, 0.24):
        for y in (-0.19, 0.19):
            p.append(M("yogoch", box((0.06, 0.06, 0.28), (x, y, 0.14))))
    p.append(M("yogoch", box((0.62, 0.52, 0.05), (0, 0, 0.3))))
    for level in (0, 1):
        z = 0.47 + level * 0.3
        for s in (-1, 1):
            p.append(box((0.56, 0.035, 0.28), (0, s * 0.22, z), bevel=0.008))
            p.append(box((0.035, 0.41, 0.28), (s * 0.262, 0, z), bevel=0.008))
            p.append(box((0.18, 0.025, 0.04), (0, s * 0.245, z + 0.06), bevel=0.006))
    p.append(M("yogoch", box((0.3, 0.09, 0.02), (0, -0.28, 0.36), bevel=0.004)))
    p.append(M("kuya", box((0.2, 0.012, 0.035), (0, -0.238, 0.355), bevel=0)))
    return p


def uya_qopqoq():
    return [box((0.66, 0.56, 0.07), (0, 0, 0.035), bevel=0.012),
            box((0.6, 0.5, 0.03), (0, 0, 0.085), bevel=0.01),
            box((0.14, 0.03, 0.035), (0, 0, 0.115), bevel=0.006)]


def romka():
    """Uyadan olinadigan romka: asal mumi katakchalari."""
    p = M("yogoch", [box((0.48, 0.025, 0.03), (0, 0, 0.27), bevel=0.004), box((0.44, 0.025, 0.02), (0, 0, 0.01), bevel=0.004)])
    for s in (-1, 1):
        p.append(M("yogoch", box((0.022, 0.025, 0.27), (s * 0.22, 0, 0.14), bevel=0.004)))
    r = 0.017
    for j in range(9):
        for i in range(14):
            x, z = -0.2 + i * r * 1.75 + (r * 0.87 if j % 2 else 0), 0.04 + j * r * 1.52
            if x > 0.205 or z > 0.25:
                continue
            pts = [(x + r * math.cos(a * PI / 3 + PI / 6), 0, z + r * math.sin(a * PI / 3 + PI / 6)) for a in range(7)]
            p.append(tube(pts, 0.0035, 3, caps=False))
    return p


# ---------------------------------------------------------------- dala bolaklari (4x4 m)
def ribbon(bm, pts, w):
    """Yengil barg/poya: tekis tasma."""
    pts = [Vector(q) for q in pts]
    a = random.uniform(0, PI)
    side = Vector((math.cos(a), math.sin(a), 0))
    rows = [(bm.verts.new(q - side * w[i]), bm.verts.new(q + side * w[i])) for i, q in enumerate(pts)]
    for r0, r1 in zip(rows, rows[1:]):
        bm.faces.new((r0[0], r0[1], r1[1], r1[0]))


def mesh_from(bm):
    me = bpy.data.meshes.new("d")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("d", me)
    bpy.context.collection.objects.link(ob)
    return ob


def patch(n):
    for i in range(n):
        for j in range(n):
            yield -2 + 4 * (i + 0.5) / n + random.uniform(-0.12, 0.12), -2 + 4 * (j + 0.5) / n + random.uniform(-0.12, 0.12)


def bugdoy_dala():
    bm = bmesh.new()
    for x, y in patch(13):
        for _ in range(3):
            bx, by = x + random.uniform(-0.1, 0.1), y + random.uniform(-0.1, 0.1)
            h = random.uniform(0.6, 0.85)
            top = (bx + random.uniform(-0.12, 0.12), by + random.uniform(-0.12, 0.12), h)
            ribbon(bm, [(bx, by, 0), ((bx + top[0]) / 2, (by + top[1]) / 2, h * 0.55), top, (top[0], top[1], h + 0.14)], [0.008, 0.006, 0.022, 0.002])
    return [mesh_from(bm)]


def makka_dala():
    bm = bmesh.new()
    for x, y in patch(6):
        h = random.uniform(1.5, 2.0)
        ribbon(bm, [(x, y, 0), (x, y, h * 0.6), (x, y, h)], [0.025, 0.02, 0.006])
        for k in range(7):
            z = 0.2 + k * h / 8.5
            a = k * 2.4 + x
            d = Vector((math.cos(a), math.sin(a), 0))
            base = Vector((x, y, z))
            ribbon(bm, [base, base + d * 0.2 + Vector((0, 0, 0.2)), base + d * 0.42 + Vector((0, 0, 0.14)), base + d * 0.55 - Vector((0, 0, 0.04))], [0.012, 0.05, 0.035, 0.001])
        for k in range(5):
            a = k * 1.3
            ribbon(bm, [(x, y, h), (x + 0.14 * math.cos(a), y + 0.14 * math.sin(a), h + 0.2)], [0.006, 0.014])
    return [mesh_from(bm)]


def paxta_dala():
    p = []
    bm = bmesh.new()
    spots = []
    for x, y in patch(6):
        for k in range(6):
            a, z = k * 2.4 + y, 0.14 + k * 0.09
            tip = (x + 0.24 * math.cos(a), y + 0.24 * math.sin(a), z + 0.14)
            ribbon(bm, [(x, y, z), (x + 0.1 * math.cos(a), y + 0.1 * math.sin(a), z + 0.1), tip], [0.006, 0.07, 0.004])
            if k % 2 == 0:
                spots.append(tip)
        ribbon(bm, [(x, y, 0), (x, y, 0.7)], [0.014, 0.005])
    p.append(mesh_from(bm))
    for tip in spots:
        p.append(M("paxta", blob(0.045, (tip[0], tip[1], tip[2] + 0.03), rough=0.25, sub=1)))
    return p


ASSETS = [uy5, uy5_oyna, uy9, uy9_oyna, dokon, dokon_oyna, gumbaz, minora, zavod, favvora, fonar, skameyka,
          mashina, mashina_oyna, archa, asal_uya, uya_qopqoq, romka, bugdoy_dala, makka_dala, paxta_dala]

if __name__ == "__main__":
    v.main(ASSETS, sheet="_hammasi3", blend="shahar")
