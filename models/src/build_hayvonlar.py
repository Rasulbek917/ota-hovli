"""Uy itlari, yovvoyi hayvonlar va ov/o'tin asboblari.

  blender -b --factory-startup -P models/src/build_hayvonlar.py

Hayvonlar +X tomonga qaraydi, oyoqlari z=0 da. Oyoq o'qlari src/legs.js dagi SPEC bilan bir xil.
Asboblar tik turadi: ish qismi pastda (z=0), sopi tepada, ish tomoni -Y (build_life.py kabi).
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from mathutils import Vector

import build_village as v
import materials
from build_village import PI, blob, box, lathe, tube
from build_village2 import ear, on, organic
from materials import M

materials.TEXTURED.update({
    "yung_it": ("mato", (196, 150, 92), 0.9, 0, 0.3),
    "yung_bori": ("mato", (128, 120, 108), 0.92, 0, 0.25),
    "yung_tulki": ("mato", (188, 96, 34), 0.9, 0, 0.3),
    "yung_ayiq": ("mato", (92, 62, 40), 0.95, 0, 0.22),
    "yung_jayron": ("mato", (190, 144, 92), 0.85, 0, 0.35),
    "yung_quyon": ("mato", (156, 134, 108), 0.95, 0, 0.25),
})


def beast(k):
    """To'rt oyoqli hayvon. k: o'lchamlar lug'ati (hamma narsa metrda)."""
    coat, pale, dark = k["mat"], k.get("belly", "yung_oq"), k.get("dark", "yung_toq")
    L, H, R = k["length"], k["height"], k["girth"]  # tana yarim uzunligi, markaz balandligi, qalinligi
    body = [blob(R, (0, 0, H), (L / R * 0.95, 0.82, 0.95), rough=0.02),
            blob(R * k.get("chest", 1.08), (L * 0.62, 0, H + R * 0.02), (1.0, 0.86, 1.05), rough=0.02),
            blob(R * k.get("rump", 0.96), (-L * 0.66, 0, H + R * 0.04), (1.05, 0.88, 1.0), rough=0.02)]
    hx, hz = k["head"]  # bosh markazi
    body.append(tube([(L * 0.6, 0, H + R * 0.1), ((L * 0.6 + hx) / 2, 0, (H + hz) / 2 + R * 0.12), (hx - 0.02, 0, hz)], [R * 0.78, R * 0.55, k["skull"] * 0.85], 14))
    fx, bx = k["legs"]
    wide, leg = k["wide"], k["leg"]
    for s in (-1, 1):
        y = s * wide
        body.append(blob(R * 0.55, (fx - 0.01, y * 0.9, H - R * 0.25), (0.85, 0.7, 1.35), rough=0))
        body.append(blob(R * 0.68, (bx + 0.02, y * 0.85, H - R * 0.15), (1.0, 0.68, 1.3), rough=0))
        body.append(tube([(fx, y, H - R * 0.3), (fx + 0.02, y, H * 0.5), (fx + 0.005, y, H * 0.22), (fx + 0.02, y, leg * 0.8)],
                         [leg * 1.9, leg * 1.15, leg, leg * 0.9], 12))
        body.append(tube([(bx, y, H - R * 0.2), (bx + L * 0.16, y, H * 0.56), (bx - L * 0.1, y, H * 0.3), (bx - L * 0.02, y, leg * 0.8)],
                         [leg * 2.3, leg * 1.35, leg * 0.95, leg * 0.9], 12))
    skin = organic(body, k.get("voxel", 0.018), 4, k.get("ratio", 0.22))
    for poly in skin.data.polygons:  # qorin va ko'krak och rang
        c = poly.center
        poly.material_index = 1 if (H - R * 1.2 < c.z < H - R * 0.45 and abs(c.y) < R * 0.55 and c.x > -L * 0.7) else 0
    p = [M(f"{coat}|{pale}", skin)]
    for s in (-1, 1):
        for x in (fx + 0.035, bx + 0.0):
            p.append(M(dark if k.get("socks") else coat, blob(leg * 1.45, (x, s * wide, leg * 0.75), (1.35, 1.0, 0.62), rough=0, sub=2)))
    # bosh va tumshuq
    s0 = k["skull"]
    mx, mz = k["muzzle"]
    head = organic([blob(s0, (hx, 0, hz), (1.08, 1.0, 0.96), rough=0),
                    tube([(hx, 0, hz - s0 * 0.1), ((hx + mx) / 2, 0, (hz + mz) / 2 - s0 * 0.05), (mx, 0, mz)], [s0 * 0.78, s0 * 0.5, s0 * k.get("snout", 0.34)], 16),
                    blob(s0 * k.get("snout", 0.34), (mx, 0, mz), rough=0)], k.get("head_voxel", 0.009), 3, 0.35)
    p.append(M(k.get("face", coat), head))
    ex, ez = k["ear"]
    for s in (-1, 1):
        base = (hx - s0 * 0.25, s * s0 * 0.62, hz + s0 * 0.6)
        tip = (hx - s0 * 0.25 + ex, s * s0 * k.get("ear_out", 0.95), hz + s0 * 0.6 + ez)
        p.append(M(k.get("ear_mat", coat), ear(base, tip, k["ear_w"], k["ear_w"] * 0.35)))
        p.append(M("koz", blob(s0 * 0.13, on(head, (hx + s0 * 0.75, s * s0 * 0.9, hz + s0 * 0.22), -s0 * 0.03), rough=0, sub=2)))
    p.append(M("koz", blob(s0 * 0.19, (mx + s0 * k.get("snout", 0.34) * 0.8, 0, mz + s0 * 0.04), (0.9, 1.15, 0.85), rough=0, sub=2)))
    p.append(M("koz", tube([on(head, (mx, y, mz - s0 * 0.4), 0.0) for y in (-s0 * 0.25, 0, s0 * 0.25)], s0 * 0.035, 5)))
    return p, head


def tail(points, radii, mat, tip=None, fluffy=0):
    p = [M(mat, tube(points, radii, 10))]
    for i in range(fluffy):
        t = i / max(1, fluffy - 1)
        a, b = Vector(points[-2]), Vector(points[-1])
        c = a.lerp(b, t)
        p.append(M(mat if t < 0.7 or not tip else tip, blob(radii[-2] * (1.25 - 0.5 * t), tuple(c), rough=0.25, sub=2)))
    return p


def it():
    """Alabay uslubidagi qo'riqchi it."""
    p, _ = beast(dict(mat="yung_it", length=0.31, height=0.52, girth=0.17, chest=1.15, head=(0.56, 0.76), skull=0.115, muzzle=(0.73, 0.71), snout=0.52,
                      legs=(0.25, -0.25), wide=0.105, leg=0.036, ear=(-0.01, 0.085), ear_w=0.045, ear_out=1.05, ear_mat="yung_toq"))
    p += tail([(-0.32, 0, 0.6), (-0.48, 0, 0.72), (-0.56, 0, 0.86), (-0.47, 0, 0.93)], [0.055, 0.048, 0.042, 0.03], "yung_it")
    p.append(M("charm", tube([(0.45 + 0.1 * math.cos(a) * 0.45, 0.108 * math.sin(a), 0.665 - 0.1 * math.cos(a)) for a in [i * PI / 8 for i in range(17)]], 0.016, 6, caps=False)))
    return p


def bori():
    p, _ = beast(dict(mat="yung_bori", length=0.38, height=0.58, girth=0.165, chest=1.14, rump=0.9, head=(0.66, 0.8), skull=0.105, muzzle=(0.86, 0.73), snout=0.46,
                      legs=(0.31, -0.31), wide=0.095, leg=0.033, ear=(0.0, 0.11), ear_w=0.042, ear_out=0.85, socks=False))
    p += tail([(-0.34, 0, 0.64), (-0.52, 0, 0.56), (-0.66, 0, 0.42), (-0.73, 0, 0.29)], [0.055, 0.075, 0.062, 0.025], "yung_bori", "yung_toq", 7)
    return p


def tulki():
    p, _ = beast(dict(mat="yung_tulki", dark="kuya", length=0.23, height=0.32, girth=0.1, chest=1.05, rump=0.98, head=(0.39, 0.45), skull=0.072, muzzle=(0.54, 0.4), snout=0.31,
                      legs=(0.19, -0.19), wide=0.058, leg=0.019, ear=(0.0, 0.105), ear_w=0.036, ear_out=0.95, ear_mat="yung_tulki", socks=True, voxel=0.012, head_voxel=0.006))
    p += tail([(-0.2, 0, 0.34), (-0.34, 0, 0.3), (-0.5, 0, 0.27), (-0.62, 0, 0.27)], [0.038, 0.07, 0.072, 0.02], "yung_tulki", "yung_oq", 10)
    return p


def ayiq():
    """Tyan-Shan qo'ng'ir ayig'i."""
    p, _ = beast(dict(mat="yung_ayiq", belly="yung_ayiq", length=0.55, height=0.78, girth=0.37, chest=1.08, rump=1.04, head=(0.96, 0.98), skull=0.2, muzzle=(1.26, 0.86), snout=0.42,
                      legs=(0.46, -0.45), wide=0.21, leg=0.085, ear=(-0.01, 0.075), ear_w=0.07, ear_out=1.15, voxel=0.03, head_voxel=0.014, ratio=0.2))
    p.append(M("yung_ayiq", blob(0.24, (0.3, 0, 1.06), (1.2, 1.0, 0.8), rough=0.05)))  # o'rkach
    p.append(M("yung_ayiq", blob(0.09, (-0.76, 0, 0.84), rough=0.1, sub=2)))
    for s in (-1, 1):
        for x in (0.53, -0.4):
            for dy in (-0.05, 0, 0.05):
                p.append(M("shox", tube([(x + 0.1, s * 0.21 + dy, 0.04), (x + 0.15, s * 0.21 + dy, 0.012)], [0.012, 0.002], 6)))
    return p


def jayron():
    p, head = beast(dict(mat="yung_jayron", length=0.3, height=0.62, girth=0.14, chest=1.0, rump=1.04, head=(0.52, 0.96), skull=0.075, muzzle=(0.68, 0.9), snout=0.3,
                         legs=(0.24, -0.26), wide=0.075, leg=0.02, ear=(-0.04, 0.13), ear_w=0.032, ear_out=1.4, voxel=0.013, head_voxel=0.006))
    p.append(M("yung_oq", blob(0.12, (-0.33, 0, 0.64), (0.6, 0.95, 1.0), rough=0.03, sub=2)))
    for s in (-1, 1):
        p.append(M("kuya", tube([(0.53, s * 0.03, 1.02), (0.5, s * 0.07, 1.14), (0.46, s * 0.09, 1.25), (0.48, s * 0.06, 1.33)], [0.019, 0.014, 0.009, 0.002], 8)))
        for x in (0.265, -0.29):
            p.append(M("tuyoq", lathe([(0.026, 0), (0.024, 0.02), (0.016, 0.05), (0.0, 0.055)], (x, s * 0.075, 0), seg=10)))
    p += tail([(-0.31, 0, 0.68), (-0.4, 0, 0.62), (-0.42, 0, 0.54)], [0.03, 0.022, 0.014], "yung_toq")
    return p


def quyon():
    p, _ = beast(dict(mat="yung_quyon", length=0.12, height=0.17, girth=0.085, chest=0.9, rump=1.2, head=(0.18, 0.27), skull=0.055, muzzle=(0.25, 0.245), snout=0.42,
                      legs=(0.1, -0.09), wide=0.045, leg=0.016, ear=(-0.07, 0.16), ear_w=0.026, ear_out=0.9, voxel=0.008, head_voxel=0.005))
    p.append(M("yung_oq", blob(0.035, (-0.18, 0, 0.19), rough=0.3, sub=2)))
    return p


# ---------------------------------------------------------------- asboblar
def bolta():
    p = [tube([(0, 0, 0.05), (0, 0.012, 0.3), (0, 0, 0.62), (0, 0.006, 0.78)], [0.019, 0.018, 0.021, 0.025], 10)]
    p.append(M("temir_qora", box((0.042, 0.075, 0.085), (0, -0.01, 0.075), bevel=0.006)))
    blade = [(0, -0.045, 0.115), (0, -0.14, 0.15), (0, -0.175, 0.075), (0, -0.14, 0.0), (0, -0.045, 0.035)]
    import bmesh
    bm = bmesh.new()
    a = [bm.verts.new((0.016 if i in (0, 4) else 0.003, y, z)) for i, (_, y, z) in enumerate(blade)]
    b = [bm.verts.new((-(0.016 if i in (0, 4) else 0.003), y, z)) for i, (_, y, z) in enumerate(blade)]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(5):
        j = (i + 1) % 5
        bm.faces.new((a[i], b[i], b[j], a[j]))
    p.append(M("polat", v._obj(bm)))
    return p


def miltiq():
    """Qo'shaloq ov miltig'i: og'zi pastda, qo'ndog'i tepada."""
    p = []
    for x in (-0.016, 0.016):
        p.append(M("temir_qora", tube([(x, 0, 0.0), (x, 0, 0.66)], [0.015, 0.017], 12, caps=True)))
    p.append(M("temir_qora", box((0.07, 0.055, 0.17), (0, 0.004, 0.73), bevel=0.008)))
    p.append(tube([(0, -0.018, 0.36), (0, -0.022, 0.62)], [0.026, 0.03], 10))
    p.append(tube([(0, 0.01, 0.8), (0, 0.025, 0.9), (0, 0.055, 1.02), (0, 0.075, 1.14)], [0.028, 0.026, 0.042, 0.055], 12))
    p.append(M("temir_qora", box((0.05, 0.12, 0.02), (0, 0.078, 1.15), (0.25, 0, 0), bevel=0.004)))
    for z in (0.7, 0.74):
        p.append(M("temir_qora", tube([(0, -0.028, z), (0, -0.05, z + 0.012), (0, -0.048, z + 0.035)], 0.004, 6)))
    p.append(M("temir_qora", tube([(0, -0.028, 0.66), (0, -0.062, 0.71), (0, -0.062, 0.76), (0, -0.028, 0.8)], 0.005, 6)))
    return p


ASSETS = [it, bori, tulki, ayiq, jayron, quyon, bolta, miltiq]
materials.DEFAULT.update({"it": "yung_it", "bori": "yung_bori", "tulki": "yung_tulki", "ayiq": "yung_ayiq", "jayron": "yung_jayron",
                          "quyon": "yung_quyon", "bolta": "yogoch", "miltiq": "yogoch"})

if __name__ == "__main__":
    v.main(ASSETS, sheet="_hayvonlar", blend="hayvonlar")
