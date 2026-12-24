"""Qishloq 3D modellari (rangsiz, kulrang).

Ishga tushirish:
  blender -b --factory-startup -P models/src/build_village.py
  blender -b --factory-startup -P models/src/build_village.py -- uy quduq   (faqat tanlanganlar)

Natija: models/glb/*.glb, models/preview/*.png, models/qishloq.blend
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import materials
from materials import M

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB_DIR = os.path.join(ROOT, "glb")
PNG_DIR = os.path.join(ROOT, "preview")
PI = math.pi


# ---------------------------------------------------------------- asosiy shakllar
def _obj(bm, smooth=False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("p")
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(40))
    ob = bpy.data.objects.new("p", me)
    bpy.context.collection.objects.link(ob)
    return ob


def _place(bm, loc, rot):
    m = Matrix.Translation(Vector(loc)) @ (
        Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X")
    )
    bm.transform(m)


def box(size, loc, rot=(0, 0, 0), bevel=0.012, jitter=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if jitter:
        for v in bm.verts:
            v.co += Vector([random.uniform(-jitter, jitter) for _ in range(3)])
    # mayda taxta va gishtlarda qirra silliqlash korinmaydi, ammo uchburchakni 4 baravar kopaytiradi
    b = min(bevel, min(size) * 0.3) if min(size) >= 0.18 else 0
    if b > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=1, affect="EDGES", profile=0.5)
    _place(bm, loc, rot)
    return _obj(bm)


def tube(points, radii, seg=10, caps=True):
    pts = [Vector(p) for p in points]
    if not isinstance(radii, (list, tuple)):
        radii = [radii] * len(pts)
    bm = bmesh.new()
    rings, ref = [], None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if ref is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        ref = (ref - t * ref.dot(t)).normalized()
        side = t.cross(ref)
        rings.append([
            bm.verts.new(p + (ref * math.cos(2 * PI * k / seg) + side * math.sin(2 * PI * k / seg)) * radii[i])
            for k in range(seg)
        ])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    if caps:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    return _obj(bm, smooth=True)


def lathe(profile, loc=(0, 0, 0), seg=24, rot=(0, 0, 0), wobble=0.0):
    """profile: [(radius, z), ...] pastdan tepaga."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        ring = []
        for k in range(seg):
            a = 2 * PI * k / seg
            rr = r * (1 + wobble * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, z * 4))))
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    if profile[0][0] > 0.002:
        bm.faces.new(rings[0][::-1])
    if profile[-1][0] > 0.002:
        bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0015)
    _place(bm, loc, rot)
    return _obj(bm, smooth=True)


def blob(radius, loc, scale=(1, 1, 1), rough=0.15, sub=3, smooth=True, ribs=0, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=radius)
    off = Vector((random.random() * 9, random.random() * 9, random.random() * 9))
    for v in bm.verts:
        d = v.co.normalized()
        k = 1 + rough * noise.noise(d * 1.8 + off)
        if ribs:
            k *= 1 - 0.07 * abs(math.sin(math.atan2(d.y, d.x) * ribs / 2)) ** 0.5
        v.co *= k
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    _place(bm, loc, rot)
    return _obj(bm, smooth)


def leaves(centers, count, size, spread, flat=0.8):
    """Haqiqiy barg shaklidagi mayda yuzalar toplami."""
    bm = bmesh.new()
    for c, r in centers:
        for _ in range(count):
            while True:
                d = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1)))
                if 0.35 < d.length <= 1:
                    break
            p = Vector(c) + Vector((d.x, d.y, d.z * flat)) * r * spread
            s = size * random.uniform(0.7, 1.25)
            m = (Matrix.Translation(p)
                 @ Matrix.Rotation(random.uniform(0, 2 * PI), 4, "Z")
                 @ Matrix.Rotation(random.uniform(-0.9, 0.9), 4, "X")
                 @ Matrix.Rotation(random.uniform(-0.6, 0.6), 4, "Y"))
            shape = [(0, -s), (s * 0.55, -s * 0.3), (s * 0.4, s * 0.5), (0, s), (-s * 0.4, s * 0.5), (-s * 0.55, -s * 0.3)]
            vs = [bm.verts.new(m @ Vector((x, y, abs(x) * 0.35))) for x, y in shape]
            bm.faces.new((vs[0], vs[1], vs[2], vs[3]))
            bm.faces.new((vs[0], vs[3], vs[4], vs[5]))
    me = bpy.data.meshes.new("leaves")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("leaves", me)
    bpy.context.collection.objects.link(ob)
    return ob


def beam(p0, p1, w, h, bevel=0.012):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    yaw = math.atan2(d.y, d.x)
    pitch = -math.atan2(d.z, math.hypot(d.x, d.y))
    return box((d.length, w, h), (p0 + p1) / 2, (0, pitch, yaw), bevel)


# ---------------------------------------------------------------- qurilish qismlari
def wall(x0, x1, y, z0, height, thick, openings):
    """XZ tekisligidagi devor; openings: (markaz_x, eni, pastki_z, boyi)."""
    parts, cur = [], x0
    for cx, w, sill, h in sorted(openings):
        left = cx - w / 2
        parts.append(box((left - cur, thick, height), ((cur + left) / 2, y, z0 + height / 2), bevel=0.02))
        if sill > 0:
            parts.append(box((w, thick, sill), (cx, y, z0 + sill / 2), bevel=0.0))
        top = height - sill - h
        if top > 0:
            parts.append(box((w, thick, top), (cx, y, z0 + height - top / 2), bevel=0.0))
        cur = cx + w / 2
    parts.append(box((x1 - cur, thick, height), ((cur + x1) / 2, y, z0 + height / 2), bevel=0.02))
    return parts


def window(cx, y, z, w, h, shutters=True):
    f, parts = 0.08, []
    parts += [box((w + f, 0.1, f), (cx, y, z)), box((w + f, 0.1, f), (cx, y, z + h)),
              box((f, 0.1, h), (cx - w / 2, y, z + h / 2)), box((f, 0.1, h), (cx + w / 2, y, z + h / 2)),
              box((0.045, 0.05, h), (cx, y + 0.02, z + h / 2)),
              box((w, 0.05, 0.045), (cx, y + 0.02, z + h * 0.66)),
              box((w, 0.02, h), (cx, y + 0.09, z + h / 2), bevel=0),
              box((w + 0.28, 0.2, 0.07), (cx, y - 0.06, z - 0.06)),
              box((w + 0.3, 0.16, 0.1), (cx, y - 0.02, z + h + 0.09))]
    M("boyoq_kok", parts[:6])
    M("shisha", parts[6])
    M("yogoch", parts[7:])
    if shutters:
        for s in (-1, 1):
            sw = w / 2
            hx = cx + s * (w / 2 + sw / 2 + 0.06)
            parts.append(M("boyoq_kok", box((sw, 0.045, h), (hx, y - 0.1, z + h / 2))))
            for dz in (0.12, h / 2, h - 0.12):
                parts.append(M("yogoch", box((sw - 0.06, 0.02, 0.07), (hx, y - 0.13, z + dz), bevel=0.006)))
    return parts


def door(cx, y, z, w, h, double=True):
    parts = [box((0.12, 0.2, h), (cx - w / 2, y, z + h / 2)), box((0.12, 0.2, h), (cx + w / 2, y, z + h / 2)),
             box((w + 0.3, 0.22, 0.14), (cx, y, z + h + 0.04))]
    inner = w - 0.12
    leaf_w = inner / 2 if double else inner
    for i in range(2 if double else 1):
        x0 = cx - inner / 2 + i * leaf_w
        n = max(3, int(leaf_w / 0.14))
        for k in range(n):
            parts.append(M("yogoch", box((leaf_w / n - 0.006, 0.05, h - 0.04), (x0 + (k + 0.5) * leaf_w / n, y + 0.03, z + h / 2), bevel=0.006)))
        for dz in (0.28, h * 0.52, h - 0.28):
            parts.append(box((leaf_w - 0.08, 0.03, 0.09), (x0 + leaf_w / 2, y - 0.005, z + dz), bevel=0.008))
            for sx in (0.12, 0.5, 0.88):
                parts.append(M("temir", blob(0.017, (x0 + leaf_w * sx, y - 0.025, z + dz), rough=0, sub=1)))
        rx = x0 + (leaf_w - 0.1 if i == 0 else 0.1)
        ring = [(rx + 0.055 * math.cos(a * PI / 8), y - 0.045, z + h * 0.46 + 0.055 * math.sin(a * PI / 8)) for a in range(17)]
        parts.append(M("temir", tube(ring, 0.011, 6, caps=False)))
    return M("yogoch_toq", parts)


def column(x, y, z, h):
    """Ayvon ustuni: tosh poydevor, oyma shakl, bosh qismi."""
    parts = [M("tosh", box((0.34, 0.34, 0.12), (x, y, z + 0.06), bevel=0.025))]
    prof = [(0.13, 0.12), (0.16, 0.18), (0.165, 0.26), (0.11, 0.33), (0.085, 0.38), (0.1, 0.42), (0.085, 0.46),
            (0.1, 0.62), (0.105, h * 0.45), (0.082, h - 0.5), (0.07, h - 0.34), (0.1, h - 0.3), (0.072, h - 0.26),
            (0.09, h - 0.18), (0.13, h - 0.12)]
    parts.append(lathe(prof, (x, y, z), seg=12))
    parts.append(box((0.3, 0.3, 0.06), (x, y, z + h - 0.09)))
    parts.append(box((0.6, 0.16, 0.07), (x, y, z + h - 0.035), bevel=0.02))
    return M("yogoch", parts)


def bricks(x0, x1, y, z0, rows, bw=0.3, bh=0.09, depth=0.08):
    parts = []
    for r in range(rows):
        x = x0 - (bw / 2 if r % 2 else 0)
        while x < x1 - 0.02:
            a, b = max(x, x0), min(x + bw, x1)
            if b - a > 0.05:
                parts.append(box((b - a - 0.012, depth, bh - 0.012),
                                 ((a + b) / 2, y + random.uniform(-0.006, 0.006), z0 + bh * (r + 0.5)), bevel=0.008, jitter=0.003))
            x += bw
    return M("gisht", parts)


# ---------------------------------------------------------------- modellar
def uy():
    p = []
    W, D, H, T, base = 8.4, 4.2, 2.9, 0.3, 0.45
    # poydevor va gishtlar
    p.append(M("tosh", box((W + 0.3, D + 1.9, base), (0, -0.8, base / 2), bevel=0.02)))
    p += bricks(-W / 2 - 0.15, W / 2 + 0.15, -0.8 - (D + 1.9) / 2, 0.0, 5)
    front, back = -D / 2, D / 2
    p += wall(-W / 2, W / 2, front, base, H, T, [(-2.75, 1.0, 0.85, 1.25), (0, 1.3, 0, 2.2), (2.75, 1.0, 0.85, 1.25)])
    p += wall(-W / 2, W / 2, back, base, H, T, [(-2.0, 0.8, 1.0, 1.0), (2.0, 0.8, 1.0, 1.0)])
    for x in (-W / 2 + T / 2, W / 2 - T / 2):
        side_wall = wall(-(D - T) / 2, (D - T) / 2, 0, base, H, T, [(-0.85, 0.75, 0.95, 1.1), (0.85, 0.75, 0.95, 1.1)])
        for ob in side_wall:
            ob.data.transform(Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(PI / 2, 4, "Z"))
        p += side_wall
    for cx in (-2.75, 2.75):
        p += window(cx, front - 0.08, base + 0.85, 1.0, 1.25)
    p += door(0, front - 0.03, base, 1.3, 2.2)
    for s in (-1, 1):
        for y in (-0.85, 0.85):
            side = window(0, 0, 0, 0.75, 1.1, shutters=False)
            m = Matrix.Translation((s * (W / 2 + 0.03), y, base + 0.95)) @ Matrix.Rotation(s * PI / 2, 4, "Z")
            for ob in side:
                ob.data.transform(m)
            p += side
    # tom: yogoch tosinlar (vassa), taxta va loy qatlami
    roof_z = base + H
    for i in range(23):
        x = -W / 2 + 0.2 + i * (W - 0.4) / 22
        p.append(M("yogoch", tube([(x, back + 0.35, roof_z + 0.09), (x, front - 1.85, roof_z + 0.09)], 0.065, 8)))
    p.append(M("taxta", box((W + 0.45, D + 2.15, 0.09), (0, -0.72, roof_z + 0.2))))
    p.append(M("loy", box((W + 0.3, D + 2.0, 0.24), (0, -0.72, roof_z + 0.36), bevel=0.07)))
    for i in range(int((W + 0.45) / 0.17)):
        x = -(W + 0.45) / 2 + 0.085 + i * 0.17
        p.append(M("yogoch", box((0.15, 0.04, 0.2), (x, -0.72 - (D + 2.15) / 2, roof_z + 0.15), bevel=0.01)))
        p.append(M("yogoch_toq", blob(0.036, (x, -0.72 - (D + 2.15) / 2 - 0.005, roof_z + 0.04), (1, 0.55, 1), rough=0, sub=2)))
    # ayvon
    cy = front - 1.55
    p.append(M("yogoch", box((W + 0.2, 0.18, 0.2), (0, cy, roof_z - 0.02))))
    for x in (-3.95, -2.0, -0.95, 0.95, 2.0, 3.95):
        p += column(x, cy, base, H - 0.12)
    # panjara
    for a, b in ((-3.95, -2.0), (2.0, 3.95), (-2.0, -0.95), (0.95, 2.0)):
        p.append(M("yogoch", box((b - a, 0.07, 0.07), ((a + b) / 2, cy, base + 0.82))))
        p.append(M("yogoch", box((b - a, 0.05, 0.05), ((a + b) / 2, cy, base + 0.16))))
        n = int((b - a) / 0.16)
        for k in range(1, n):
            x = a + (b - a) * k / n
            p.append(M("yogoch", lathe([(0.018, 0), (0.035, 0.1), (0.016, 0.24), (0.04, 0.34), (0.016, 0.5), (0.022, 0.64)], (x, cy, base + 0.17), seg=8)))
    # zina
    for i in range(3):
        p.append(M("tosh", box((1.9, 0.32, base / 3 * (3 - i)), (0, -0.8 - (D + 1.9) / 2 - 0.17 - i * 0.32, base / 6 * (3 - i)), bevel=0.025)))
    # moira
    p.append(M("gisht", box((0.5, 0.5, 0.8), (2.9, 1.0, roof_z + 0.8), bevel=0.03)))
    p.append(M("tosh", box((0.64, 0.64, 0.09), (2.9, 1.0, roof_z + 1.24), bevel=0.02)))
    return p


def ombor():
    p = []
    W, D, H = 4.6, 3.4, 2.4
    def planks(x0, x1, y, z0, h):
        n = max(1, round((x1 - x0) / 0.19))
        for k in range(n):
            w = (x1 - x0) / n
            p.append(box((w - 0.01, 0.06, h + random.uniform(-0.01, 0.01)), (x0 + (k + 0.5) * w, y, z0 + h / 2), bevel=0.008, jitter=0.003))

    planks(-W / 2, W / 2, D / 2, 0, H)
    planks(-W / 2, -0.93, -D / 2, 0, H)
    planks(0.93, W / 2, -D / 2, 0, H)
    planks(-0.93, 0.93, -D / 2, 2.1, H - 2.1)
    for x in (-W / 2, W / 2):
        for k in range(18):
            y = -D / 2 + (k + 0.5) * D / 18
            p.append(box((0.06, D / 18 - 0.012, H), (x, y, H / 2), bevel=0.008, jitter=0.004))
        # uchburchak qism
        for k in range(18):
            y = -D / 2 + (k + 0.5) * D / 18
            gh = max(0.08, (1 - abs(y) / (D / 2)) * 1.15)
            p.append(box((0.06, D / 18 - 0.012, gh), (x, y, H + gh / 2), bevel=0.006))
    for x in (-W / 2, W / 2):
        for y in (-D / 2, D / 2):
            p.append(M("yogoch_toq", box((0.16, 0.16, H + 0.1), (x, y, H / 2 + 0.05), bevel=0.02)))
    # eshik qanotlari
    for s in (-1, 1):
        cx = s * 0.47
        for k in range(6):
            p.append(M("yogoch_toq", box((0.145, 0.05, 2.04), (cx - 0.375 + k * 0.15, -D / 2 - 0.02, 1.04), bevel=0.008)))
        for dz in (0.25, 1.82):
            p.append(box((0.9, 0.035, 0.11), (cx, -D / 2 - 0.06, dz)))
        p.append(M("yogoch_toq", beam((cx - 0.4, -D / 2 - 0.06, 0.3), (cx + 0.4, -D / 2 - 0.06, 1.77), 0.035, 0.11)))
    p.append(M("yogoch_toq", box((2.1, 0.14, 0.14), (0, -D / 2 - 0.02, 2.14))))
    # tom: qavat-qavat taxtachalar
    rise, half = 1.2, D / 2 + 0.35
    slope = math.atan2(rise, D / 2)
    length = half / math.cos(slope)
    rows = 9
    for s in (-1, 1):
        for r in range(rows):
            t = (r + 0.5) / rows
            y = s * half * (1 - t)
            z = H + rise - (half * (1 - t)) * math.tan(slope) + 0.08 + r * 0.001
            x = -W / 2 - 0.3 + (0.12 if r % 2 else 0)
            while x < W / 2 + 0.28:
                wdt = random.uniform(0.2, 0.32)
                wdt = min(wdt, W / 2 + 0.3 - x)
                p.append(M("yogoch_toq", box((wdt - 0.012, length / rows * 1.35, 0.035), (x + wdt / 2, y, z + 0.025),
                             (-s * (slope - 0.07), 0, 0), bevel=0.008, jitter=0.004)))
                x += wdt
    p.append(tube([(-W / 2 - 0.32, 0, H + rise + 0.15), (W / 2 + 0.32, 0, H + rise + 0.15)], 0.08, 8))
    return p


def quduq():
    p = []
    R = 0.85
    for row in range(6):
        n = 18
        for k in range(n):
            a = 2 * PI * (k + 0.5 * (row % 2)) / n
            p.append(M("tosh", box((0.19, 2 * PI * R / n - 0.02, 0.14), (R * math.cos(a), R * math.sin(a), 0.075 + row * 0.145),
                         (0, 0, a), bevel=0.028, jitter=0.012)))
    for k in range(14):
        a = 2 * PI * k / 14
        p.append(M("tosh", box((0.3, 2 * PI * R / 14 - 0.012, 0.08), (R * math.cos(a), R * math.sin(a), 0.93), (0, 0, a), bevel=0.02, jitter=0.006)))
    p.append(M("suv", lathe([(0.74, 0.02), (0.74, 0.3), (0.0, 0.3)], seg=32)))
    for x in (-1.02, 1.02):
        p.append(box((0.13, 0.13, 2.25), (x, 0, 1.125), bevel=0.018))
        for s in (-1, 1):
            p.append(beam((x, 0, 1.85), (x * 0.68, 0, 2.2), 0.06, 0.06))
    p.append(box((2.3, 0.14, 0.12), (0, 0, 2.27)))
    p.append(tube([(-1.2, 0, 1.6), (1.2, 0, 1.6)], 0.075, 14))
    p.append(M("temir", tube([(1.2, 0, 1.6), (1.34, 0, 1.6), (1.34, 0, 1.36), (1.52, 0, 1.36)], 0.022, 8)))
    for i in range(9):
        x = -0.12 + i * 0.03
        ring = [(x, 0.088 * math.cos(a * PI / 8), 1.6 + 0.088 * math.sin(a * PI / 8)) for a in range(17)]
        p.append(M("arqon", tube(ring, 0.014, 5, caps=False)))
    p.append(M("arqon", tube([(0, -0.09, 1.6), (0, -0.095, 1.3)], 0.012, 6)))
    p += bucket_parts((0, -0.095, 0.99))
    for s in (-1, 1):
        for r in range(5):
            t = r / 5
            p.append(M("taxta", box((2.55, 0.2, 0.03), (0, s * (0.75 - t * 0.72), 2.34 + t * 0.42 + 0.04),
                         (-s * math.atan2(0.42, 0.72), 0, 0), bevel=0.007, jitter=0.004)))
        for x in (-1.1, 0, 1.1):
            p.append(beam((x, s * 0.8, 2.3), (x, 0, 2.76), 0.06, 0.07))
    p.append(tube([(-1.3, 0, 2.83), (1.3, 0, 2.83)], 0.05, 8))
    return p


def bucket_parts(loc):
    x, y, z = loc
    p = [M("yogoch", lathe([(0.0, 0.02), (0.11, 0.02), (0.11, 0.0), (0.12, 0.0), (0.16, 0.27), (0.168, 0.29), (0.15, 0.29), (0.108, 0.035), (0.0, 0.035)], loc, seg=20))]
    for h, r in ((0.06, 0.13), (0.22, 0.154)):
        p.append(tube([(x + r * math.cos(a * PI / 12), y + r * math.sin(a * PI / 12), z + h) for a in range(25)], 0.008, 6, caps=False))
    p.append(tube([(x + 0.163 * math.cos(a * PI / 12), y, z + 0.27 + 0.15 * math.sin(a * PI / 12)) for a in range(13)], 0.007, 6))
    return M("temir", p)


def chelak():
    return bucket_parts((0, 0, 0))


def tandir():
    p = [M("tosh", box((1.7, 1.7, 0.35), (0, 0, 0.175), bevel=0.05, jitter=0.02))]
    p += bricks(-0.85, 0.85, -0.85, 0.0, 4, bw=0.28, bh=0.088)
    outer = [(0.7, 0.35), (0.76, 0.55), (0.74, 0.8), (0.62, 1.05), (0.45, 1.22), (0.34, 1.3), (0.36, 1.36), (0.3, 1.38),
             (0.27, 1.3), (0.38, 1.18), (0.54, 1.0), (0.62, 0.75), (0.6, 0.5), (0.0, 0.45)]
    p.append(lathe(outer, seg=36, wobble=0.035))
    for x in (-0.45, -0.3, -0.15):
        p.append(M("yogoch", tube([(x, -1.25, 0.05), (x + random.uniform(-0.05, 0.05), -0.85, 0.06)], 0.045, 7)))
    return p


def sori():
    p = []
    W, D, H = 2.4, 2.0, 0.55
    for x in (-W / 2, W / 2):
        for y in (-D / 2, D / 2):
            p.append(lathe([(0.04, 0), (0.07, 0.08), (0.045, 0.16), (0.065, 0.3), (0.06, H - 0.08), (0.06, H + 0.45), (0.085, H + 0.49), (0.0, H + 0.56)], (x, y, 0), seg=10))
    for y in (-D / 2, D / 2):
        p.append(box((W, 0.09, 0.12), (0, y, H - 0.06)))
    for x in (-W / 2, W / 2):
        p.append(box((0.09, D, 0.12), (x, 0, H - 0.06)))
    for k in range(14):
        p.append(box((W / 14 - 0.01, D - 0.02, 0.04), (-W / 2 + (k + 0.5) * W / 14, 0, H + 0.01), bevel=0.008))
    # suyanchiq
    for y0, along_x in ((D / 2, True), (-W / 2, False), (W / 2, False)):
        length = W if along_x else D
        def pt(t, z):
            return (t, y0, z) if along_x else (y0, t, z)
        p.append(tube([pt(-length / 2, H + 0.42), pt(length / 2, H + 0.42)], 0.03, 8))
        n = int(length / 0.17)
        for k in range(1, n):
            t = -length / 2 + length * k / n
            p.append(lathe([(0.016, 0), (0.03, 0.08), (0.014, 0.18), (0.03, 0.28), (0.016, 0.4)], pt(t, H + 0.02), seg=7))
    # korpacha, yostiq, xontaxta
    for x in (-0.78, 0.78):
        p.append(M("mato_qizil" if x < 0 else "mato_kok", box((0.62, D - 0.2, 0.09), (x, 0, H + 0.075), bevel=0.04)))
        p.append(M("mato_sariq", blob(0.2, (x, D / 2 - 0.2, H + 0.3), (1.4, 0.55, 1.0), rough=0.05)))
    p.append(box((0.82, 0.82, 0.05), (0, 0, H + 0.34)))
    for x in (-0.32, 0.32):
        for y in (-0.32, 0.32):
            p.append(lathe([(0.03, 0), (0.05, 0.07), (0.028, 0.15), (0.045, 0.29)], (x, y, H + 0.03), seg=8))
    z = H + 0.365
    p.append(M("chinni_kok", lathe([(0.04, 0), (0.09, 0.03), (0.11, 0.09), (0.09, 0.15), (0.05, 0.17), (0.055, 0.19), (0.02, 0.2), (0.03, 0.23), (0.0, 0.24)], (-0.08, 0.05, z), seg=20)))
    p.append(M("chinni_kok", tube([(0.0, 0.05, z + 0.06), (0.1, 0.05, z + 0.1), (0.15, 0.05, z + 0.17)], [0.028, 0.018, 0.012], 8)))
    p.append(M("chinni_kok", tube([(-0.17, 0.05, z + 0.15), (-0.25, 0.05, z + 0.12), (-0.23, 0.05, z + 0.05), (-0.18, 0.05, z + 0.04)], 0.012, 6)))
    for x, y in ((0.22, -0.18), (-0.22, -0.22), (0.24, 0.2)):
        p.append(M("chinni", lathe([(0.025, 0), (0.03, 0.006), (0.055, 0.055), (0.048, 0.055), (0.024, 0.015), (0.0, 0.015)], (x, y, z), seg=16)))
    return p


def panjara():
    p = []
    L = 3.0
    for x in (-L / 2, L / 2):
        p.append(tube([(x, 0, 0), (x + random.uniform(-0.02, 0.02), 0, 0.7), (x, 0, 1.3)], [0.085, 0.072, 0.062], 9))
    for z in (0.42, 0.95):
        p.append(tube([(-L / 2, 0.07, z), (0, 0.075, z + random.uniform(-0.04, 0.02)), (L / 2, 0.07, z)], 0.042, 8))
    n = 17
    for k in range(1, n):
        x = -L / 2 + L * k / n
        h = random.uniform(1.0, 1.2)
        lean = random.uniform(-0.04, 0.04)
        p.append(tube([(x, 0, 0.04), (x + lean / 2, random.uniform(-0.01, 0.01), h * 0.55), (x + lean, 0, h), (x + lean, 0, h + 0.07)],
                      [0.03, 0.027, 0.022, 0.002], 7))
    return p


def darvoza():
    p = []
    for x in (-1.55, 1.55):
        p.append(M("yogoch_toq", box((0.34, 0.34, 2.3), (x, 0, 1.15), bevel=0.03)))
        p.append(M("yogoch_toq", box((0.46, 0.46, 0.12), (x, 0, 2.36), bevel=0.04)))
        p.append(M("yogoch_toq", blob(0.11, (x, 0, 2.52), rough=0, sub=3)))
    for s in (-1, 1):
        for k in range(9):
            x = s * (0.07 + k * 0.155 + 0.02)
            h = 1.75 + 0.35 * math.cos((abs(x) / 1.4) * PI / 2)
            p.append(box((0.145, 0.06, h), (x, 0, 0.08 + h / 2), bevel=0.012, jitter=0.003))
        for z in (0.4, 1.5):
            p.append(M("yogoch_toq", box((1.36, 0.035, 0.13), (s * 0.72, -0.05, z))))
            for k in range(6):
                p.append(M("temir", blob(0.022, (s * (0.15 + k * 0.23), -0.075, z), rough=0, sub=1)))
        p.append(M("yogoch_toq", beam((s * 1.34, -0.05, 0.45), (s * 0.1, -0.05, 1.45), 0.03, 0.11)))
    return p


def tree_limbs(base, direction, length, radius, depth, out, tips):
    pts, cur, d = [Vector(base)], Vector(base), Vector(direction).normalized()
    for _ in range(3):
        d = (d + Vector((random.uniform(-0.25, 0.25), random.uniform(-0.25, 0.25), random.uniform(0.0, 0.2)))).normalized()
        cur = cur + d * (length / 3)
        pts.append(cur.copy())
    out.append(M("postloq", tube(pts, [radius, radius * 0.85, radius * 0.72, radius * 0.6], 9 if depth > 1 else 6)))
    if depth <= 0:
        tips.append((pts[-1], length * 0.75))
        tips.append((pts[2], length * 0.55))
        return
    start = random.uniform(0, 2 * PI)
    for i in range(3):
        a = start + i * 2 * PI / 3
        nd = d * 0.55 + Vector((math.cos(a), math.sin(a), 0.25)) * 0.8
        tree_limbs(pts[-1] if i else pts[-1], nd, length * 0.74, radius * 0.56, depth - 1, out, tips)


def urik():
    p, tips = [], []
    p.append(tube([(0, 0, 0), (0.02, 0.01, 0.12), (0, 0, 0.35)], [0.3, 0.19, 0.16], 14))
    for i in range(5):
        a = 2 * PI * i / 5 + 0.4
        p.append(tube([(0, 0, 0.3), (0.16 * math.cos(a), 0.16 * math.sin(a), 0.08), (0.3 * math.cos(a), 0.3 * math.sin(a), -0.03)], [0.09, 0.075, 0.03], 9))
    p.append(tube([(0, 0, 0.3), (0.05, -0.02, 0.9), (0.0, 0.03, 1.45)], [0.165, 0.14, 0.13], 12))
    for i in range(4):
        a = 2 * PI * i / 4 + 0.3
        tree_limbs((0, 0.03, 1.42), (math.cos(a) * 0.9, math.sin(a) * 0.9, 0.45), 1.05, 0.085, 2, p, tips)
    tree_limbs((0, 0.03, 1.42), (0.05, 0.0, 1), 1.15, 0.09, 2, p, tips)
    p.append(M("barg_urik", leaves(tips, 16, 0.14, 0.82, flat=1.0)))
    for c, r in tips[::3]:
        for _ in range(3):
            q = Vector(c) + Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-0.9, 0.2))) * r * 0.55
            p.append(M("urik_meva", blob(0.033, q, rough=0, sub=2)))
    return p


def terak():
    p, tips = [], []
    p.append(tube([(0, 0, 0), (0.03, 0, 2.5), (-0.02, 0.02, 4.8), (0, 0, 6.6)], [0.17, 0.12, 0.07, 0.015], 12))
    for i in range(46):
        z = 0.9 + i * 0.12
        a = i * 2.4
        reach = 0.62 * math.sin(PI * min(0.95, (z - 0.5) / 6.4)) + 0.1
        end = (math.cos(a) * reach * 0.7, math.sin(a) * reach * 0.7, z + 0.65)
        p.append(tube([(0, 0, z), (end[0] * 0.65, end[1] * 0.65, z + 0.26), end], [0.035, 0.022, 0.006], 5))
        tips.append(((end[0] * 0.75, end[1] * 0.75, z + 0.45), reach * 0.75))
    p.append(M("barg_terak", leaves(tips, 20, 0.11, 1.0, flat=1.3)))
    return p


def ketmon():
    p = [tube([(0, 0, 0.1), (0.0, 0.012, 0.6), (0, 0, 1.28)], [0.024, 0.021, 0.022], 12)]
    p.append(blob(0.027, (0, 0, 1.28), (1, 1, 0.8), rough=0, sub=2))
    p.append(M("temir", lathe([(0.036, 0.04), (0.04, 0.08), (0.033, 0.15), (0.027, 0.16)], (0, 0, 0), seg=12)))
    bm = bmesh.new()
    nx, ny = 14, 10
    front, back = [], []
    for j in range(ny + 1):
        v = j / ny
        fr, bk = [], []
        for i in range(nx + 1):
            u = i / nx * 2 - 1
            half = 0.055 + 0.095 * math.sin(min(1, v * 1.25) * PI / 2)
            x = u * half
            y = -0.02 - v * 0.26
            z = 0.095 - v * 0.085 - (0.02 * v ** 3) * (1 - u * u) + 0.02 * u * u * v
            th = 0.012 * (1 - v) + 0.0015
            fr.append(bm.verts.new((x, y, z + th / 2)))
            bk.append(bm.verts.new((x, y, z - th / 2)))
        front.append(fr)
        back.append(bk)
    for grid in (front, back):
        for j in range(ny):
            for i in range(nx):
                bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    edge = [(0, i) for i in range(nx + 1)] + [(j, nx) for j in range(1, ny + 1)] + \
           [(ny, i) for i in range(nx - 1, -1, -1)] + [(j, 0) for j in range(ny - 1, 0, -1)]
    for (j0, i0), (j1, i1) in zip(edge, edge[1:] + edge[:1]):
        bm.faces.new((front[j0][i0], front[j1][i1], back[j1][i1], back[j0][i0]))
    p.append(M("polat", _obj(bm, smooth=True)))
    p.append(M("temir", box((0.07, 0.07, 0.045), (0, -0.015, 0.095), bevel=0.012)))
    return p


def belkurak():
    p = [tube([(0, 0, 0.3), (0, 0, 1.2)], 0.02, 12)]
    p.append(tube([(-0.075, 0, 1.3), (-0.05, 0, 1.24), (0, 0, 1.18), (0.05, 0, 1.24), (0.075, 0, 1.3)], 0.014, 8))
    p.append(tube([(-0.09, 0, 1.3), (0.09, 0, 1.3)], 0.019, 10))
    p.append(M("temir", lathe([(0.026, 0.24), (0.03, 0.3), (0.024, 0.4)], seg=12)))
    bm = bmesh.new()
    outline = [(-0.11, 0.3), (0.11, 0.3), (0.112, 0.12), (0.08, 0.04), (0, 0), (-0.08, 0.04), (-0.112, 0.12)]
    a = [bm.verts.new((x, -0.006 - 0.028 * (1 - (x / 0.115) ** 2), z)) for x, z in outline]
    b = [bm.verts.new((v.co.x, v.co.y + 0.007, v.co.z)) for v in a]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(len(a)):
        j = (i + 1) % len(a)
        bm.faces.new((a[i], b[i], b[j], a[j]))
    p.append(M("polat", _obj(bm)))
    return p


def leyka():
    p = [lathe([(0.0, 0), (0.13, 0), (0.138, 0.012), (0.132, 0.03), (0.132, 0.25), (0.14, 0.262), (0.13, 0.272), (0.085, 0.29), (0.08, 0.3), (0.075, 0.288), (0.0, 0.288)], seg=28)]
    p.append(tube([(0.11, 0, 0.06), (0.25, 0, 0.17), (0.36, 0, 0.3)], [0.032, 0.022, 0.015], 12))
    p.append(lathe([(0.015, 0), (0.05, 0.05), (0.052, 0.062), (0.0, 0.066)], (0.355, 0, 0.29), rot=(0, 0.7, 0), seg=16))
    p.append(tube([(-0.12, 0, 0.08), (-0.22, 0, 0.14), (-0.21, 0, 0.26), (-0.11, 0, 0.26)], 0.014, 8))
    p.append(tube([(-0.09, 0, 0.27), (-0.06, 0, 0.39), (0.05, 0, 0.39), (0.08, 0, 0.29)], 0.014, 8))
    return p


def arava():
    p = []
    R = 0.62
    for s in (-1, 1):
        y = s * 0.72
        rim = [(R * math.cos(a * PI / 18), y, R + R * math.sin(a * PI / 18)) for a in range(37)]
        p.append(M("yogoch_toq", tube(rim, 0.04, 8, caps=False)))
        inner = [((R - 0.07) * math.cos(a * PI / 18), y, R + (R - 0.07) * math.sin(a * PI / 18)) for a in range(37)]
        p.append(M("yogoch_toq", tube(inner, 0.035, 8, caps=False)))
        p.append(M("yogoch_toq", tube([(0, y - 0.09, R), (0, y + 0.09, R)], 0.1, 14)))
        p.append(M("temir", tube([(0, y - 0.13, R), (0, y + 0.13, R)], 0.05, 10)))
        for k in range(14):
            a = 2 * PI * k / 14
            p.append(tube([(0.08 * math.cos(a), y, R + 0.08 * math.sin(a)), ((R - 0.08) * math.cos(a), y, R + (R - 0.08) * math.sin(a))], [0.028, 0.02], 7))
    p.append(M("temir", tube([(0, -0.8, R), (0, 0.8, R)], 0.045, 10)))
    for k in range(9):
        p.append(box((1.7, 0.128, 0.05), (0, -0.53 + k * 0.133, R + 0.14), bevel=0.01, jitter=0.004))
    for s in (-1, 1):
        y = s * 0.6
        for x in (-0.83, -0.28, 0.28, 0.83):
            p.append(box((0.055, 0.055, 0.45), (x, y, R + 0.37)))
        for z in (R + 0.33, R + 0.52):
            p.append(box((1.75, 0.035, 0.12), (0, y, z), bevel=0.01, jitter=0.003))
        p.append(tube([(-0.8, s * 0.34, R + 0.09), (0.9, s * 0.34, R + 0.09), (2.25, s * 0.3, R + 0.16)], 0.045, 9))
    for z in (R + 0.33, R + 0.52):
        p.append(box((0.035, 1.18, 0.12), (-0.86, 0, z), bevel=0.01))
    p.append(tube([(2.15, -0.38, R + 0.16), (2.15, 0.38, R + 0.16)], 0.032, 8))
    p.append(tube([(1.6, 0, R + 0.08), (1.6, 0, 0.02)], 0.035, 8))
    return p


def rasta():
    p = []
    W, D = 2.6, 1.2
    for k in range(5):
        p.append(box((W, D / 5 - 0.012, 0.05), (0, -D / 2 + (k + 0.5) * D / 5, 0.85), bevel=0.01, jitter=0.003))
    for x in (-W / 2 + 0.08, W / 2 - 0.08):
        for y, h in ((-D / 2 + 0.08, 2.15), (D / 2 - 0.08, 2.5)):
            p.append(box((0.09, 0.09, h), (x, y, h / 2), bevel=0.012))
        p.append(beam((x, -D / 2 + 0.08, 0.2), (x, D / 2 - 0.08, 0.75), 0.04, 0.07))
    for k in range(3):
        p.append(box((W - 0.14, 0.035, 0.2), (0, -D / 2 + 0.08, 0.2 + k * 0.23), bevel=0.008))
    # soyabon mato
    bm = bmesh.new()
    nx, ny = 48, 12
    grid = []
    for j in range(ny + 1):
        v = j / ny
        row = []
        for i in range(nx + 1):
            u = i / nx
            x = (u - 0.5) * (W + 0.3)
            y = -D / 2 - 0.35 + v * (D + 0.5)
            z = 2.1 + v * 0.5 - 0.055 * math.sin(PI * ((u * 4) % 1)) * math.sin(PI * v * 0.9 + 0.3) + 0.012 * noise.noise(Vector((u * 9, v * 5, 0)))
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])).material_index = (i // 6) % 2
    tri = []
    for i in range(nx + 1):
        c = grid[0][i].co
        drop = 0.08 + 0.1 * math.sin(PI * ((i / 6) % 1))
        tri.append(bm.verts.new((c.x, c.y - 0.005, c.z - drop)))
    for i in range(nx):
        bm.faces.new((tri[i], tri[i + 1], grid[0][i + 1], grid[0][i])).material_index = (i // 6) % 2
    p.append(M("mato_qizil|mato_oq", _obj(bm, smooth=True)))
    # mahsulot, yashik, tarozi
    p += yashik_parts((-0.82, -0.05, 0.875), 0.62, 0.5, 0.2)
    for _ in range(26):
        p.append(M("pomidor", blob(0.07, (-0.82 + random.uniform(-0.22, 0.22), -0.05 + random.uniform(-0.17, 0.17), 1.02 + random.uniform(-0.03, 0.08)), rough=0.04, sub=2)))
    p += yashik_parts((-0.05, -0.05, 0.875), 0.62, 0.5, 0.2)
    for _ in range(12):
        p.append(M("kartoshka", blob(0.085, (-0.05 + random.uniform(-0.2, 0.2), -0.05 + random.uniform(-0.15, 0.15), 1.03 + random.uniform(-0.02, 0.06)), (1.35, 0.95, 0.95), rough=0.08, sub=2, rot=(0, 0, random.random() * PI))))
    p.append(M("boyoq_yashil", box((0.24, 0.24, 0.12), (0.8, 0.05, 0.935), bevel=0.02)))
    p.append(M("polat", tube([(0.8, 0.05, 0.99), (0.8, 0.05, 1.18)], 0.018, 8)))
    p.append(M("polat", tube([(0.55, 0.05, 1.18), (1.05, 0.05, 1.18)], 0.012, 8)))
    for x in (0.55, 1.05):
        for dy in (-0.06, 0.06):
            p.append(M("polat", tube([(x, 0.05, 1.18), (x, 0.05 + dy, 1.02)], 0.003, 4)))
        p.append(M("mis", lathe([(0.0, 0), (0.1, 0.0), (0.13, 0.025), (0.12, 0.028), (0.095, 0.01), (0.0, 0.01)], (x, 0.05, 1.0), seg=18)))
    return p


def yashik_parts(loc, w, d, h):
    x, y, z = loc
    p = [box((w, d, 0.018), (x, y, z + 0.009), bevel=0.004)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.append(box((0.035, 0.035, h), (x + sx * (w / 2 - 0.018), y + sy * (d / 2 - 0.018), z + h / 2), bevel=0.006))
    for dz in (h * 0.3, h * 0.78):
        for sy in (-1, 1):
            p.append(box((w, 0.016, h * 0.34), (x, y + sy * d / 2, z + dz), bevel=0.004, jitter=0.002))
        for sx in (-1, 1):
            p.append(box((0.016, d - 0.02, h * 0.34), (x + sx * w / 2, y, z + dz), bevel=0.004, jitter=0.002))
    return M("yogoch", p)


def yashik():
    return yashik_parts((0, 0, 0), 0.7, 0.5, 0.36)


def qop():
    p = [lathe([(0.0, 0.0), (0.22, 0.01), (0.29, 0.09), (0.3, 0.26), (0.26, 0.45), (0.17, 0.58), (0.085, 0.64), (0.08, 0.67), (0.13, 0.73), (0.14, 0.76), (0.09, 0.75), (0.0, 0.7)], seg=40, wobble=0.14)]
    p.append(M("arqon", tube([(0.09 * math.cos(a * PI / 12), 0.09 * math.sin(a * PI / 12), 0.655) for a in range(25)], 0.014, 6, caps=False)))
    p.append(M("arqon", tube([(0.085, -0.03, 0.655), (0.14, -0.08, 0.58), (0.16, -0.09, 0.5)], 0.008, 5)))
    return p


def tosh():
    return [blob(0.45, (0, 0, 0.24), (1.25, 1.0, 0.7), rough=0.55, sub=4, smooth=False),
            blob(0.2, (0.6, -0.25, 0.1), (1.2, 1.0, 0.75), rough=0.6, sub=3, smooth=False),
            blob(0.11, (-0.55, -0.3, 0.06), rough=0.6, sub=3, smooth=False)]


def bugdoy():
    p = []
    for _ in range(30):
        a, r = random.uniform(0, 2 * PI), math.sqrt(random.random()) * 0.22
        x, y = r * math.cos(a), r * math.sin(a)
        h = random.uniform(0.62, 0.85)
        lx, ly = x * 0.55 + random.uniform(-0.05, 0.05), y * 0.55 + random.uniform(-0.05, 0.05)
        top = Vector((x + lx, y + ly, h))
        p.append(tube([(x, y, 0), (x + lx * 0.3, y + ly * 0.3, h * 0.55), top], [0.0055, 0.0045, 0.003], 5))
        d = Vector((lx * 0.7, ly * 0.7, 0.16)).normalized()
        for k in range(5):
            s = -1 if k % 2 else 1
            side = d.orthogonal().normalized() * s * 0.009
            q = top + d * (0.022 * k) + side
            p.append(blob(0.012, q, (1, 1, 2.0), rough=0, sub=1))
            p.append(tube([q, q + d * 0.085 + side * 1.5], [0.0012, 0.0004], 3, caps=False))
    for _ in range(22):
        a = random.uniform(0, 2 * PI)
        r = random.uniform(0.02, 0.2)
        base = (r * math.cos(a), r * math.sin(a), 0.02)
        p.append(M("bugdoy_barg", tube([base, (base[0] * 1.6, base[1] * 1.6, 0.25), (base[0] * 2.4, base[1] * 2.4, random.uniform(0.2, 0.34))], [0.006, 0.005, 0.001], 3)))
    return p


def pomidor():
    p = [tube([(0, 0, 0), (0.01, 0, 0.35), (-0.01, 0.01, 0.72)], [0.018, 0.012, 0.005], 8)]
    p.append(M("yogoch", tube([(0.05, 0.03, 0), (0.045, 0.028, 0.95)], 0.014, 7)))
    tips = []
    for i in range(9):
        a = i * 2.4
        z = 0.12 + i * 0.065
        end = (0.24 * math.cos(a), 0.24 * math.sin(a), z + 0.08)
        p.append(tube([(0, 0, z), (end[0] * 0.6, end[1] * 0.6, z + 0.11), end], [0.008, 0.006, 0.003], 5))
        tips.append((end, 0.13))
        if i % 2 == 0:
            for j in range(3):
                q = Vector((end[0] * 0.75, end[1] * 0.75, z)) + Vector((random.uniform(-0.05, 0.05), random.uniform(-0.05, 0.05), -0.02 * j))
                p.append(M("pomidor", blob(0.043, q, (1, 1, 0.88), rough=0.02, sub=3, ribs=6)))
    p.append(M("barg", leaves(tips, 26, 0.045, 1.0, flat=0.6)))
    return p


def qovun():
    p = [blob(0.19, (0, 0, 0.15), (1.45, 1, 0.95), rough=0.05, sub=4, ribs=14),
         blob(0.14, (0.45, 0.22, 0.11), (1.35, 1, 0.95), rough=0.05, sub=4, ribs=14, rot=(0, 0, 0.8))]
    vine = [(-0.55, 0.25, 0.01), (-0.35, 0.1, 0.03), (-0.27, 0.0, 0.17), (-0.33, -0.2, 0.03), (-0.1, -0.33, 0.015), (0.25, -0.28, 0.01), (0.5, -0.1, 0.02)]
    p.append(M("poya", tube(vine, 0.011, 7)))
    tips = []
    for q in vine[1:]:
        c = (q[0] + random.uniform(-0.08, 0.08), q[1] - 0.06, 0.12)
        p.append(M("poya", tube([q, c], 0.006, 5)))
        tips.append((c, 0.11))
    p.append(M("barg_och", leaves(tips, 6, 0.085, 1.0, flat=0.4)))
    return p


def egat():
    """Shudgorlangan yer bolagi (2x2 m)."""
    bm = bmesh.new()
    n = 16
    grid = []
    for j in range(n + 1):
        y = -1 + 2 * j / n
        row = []
        for i in range(n + 1):
            x = -1 + 2 * i / n
            edge = min(1, (1 - abs(x)) * 6, (1 - abs(y)) * 6)
            ridge = 0.075 * (0.5 - 0.5 * math.cos(x * PI * 4))
            clod = 0.022 * noise.noise(Vector((x * 9, y * 9, 0.3))) + 0.01 * noise.noise(Vector((x * 30, y * 30, 1.7)))
            row.append(bm.verts.new((x, y, max(0.0, (ridge + clod + 0.015) * edge))))
        grid.append(row)
    for j in range(n):
        for i in range(n):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    return [_obj(bm, smooth=False)]


ASSETS = [uy, ombor, quduq, tandir, sori, panjara, darvoza, urik, terak, ketmon, belkurak, leyka, chelak, arava, rasta, yashik, qop, tosh, bugdoy, pomidor, qovun, egat]


# ---------------------------------------------------------------- yigish, eksport, korik
def join(parts, name):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    return ob


def export(path, **extra):
    """Tanlanganlarni materiallari bilan GLB qiladi; teksturalar tashqi fayl bo'lib qoladi."""
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_materials="EXPORT",
                              export_image_format="NONE", export_yup=True, **extra)
    materials.patch_glb(path)


def bounds(ob):
    cs = [ob.matrix_world @ v.co for v in ob.data.vertices]
    lo = Vector([min(c[i] for c in cs) for i in range(3)])
    hi = Vector([max(c[i] for c in cs) for i in range(3)])
    return lo, hi


def setup_render():
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    sky = sc.world.node_tree.nodes["Background"]
    sky.inputs["Color"].default_value = (0.55, 0.65, 0.8, 1)
    sky.inputs["Strength"].default_value = 0.75
    sun = bpy.data.lights.new("quyosh", "SUN")
    sun.energy, sun.color, sun.angle = 3.2, (1.0, 0.95, 0.86), 0.05
    lamp = bpy.data.objects.new("quyosh", sun)
    lamp.rotation_euler = (math.radians(46), math.radians(8), math.radians(32))
    sc.collection.objects.link(lamp)
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x, sc.render.resolution_y = 1000, 800
    cam = bpy.data.cameras.new("cam")
    cam.lens = 70
    ob = bpy.data.objects.new("cam", cam)
    sc.collection.objects.link(ob)
    sc.camera = ob
    return ob


def shoot(cam, obs, path, direction=(0.55, -1.0, 0.5)):
    pts = []
    for ob in obs:
        lo, hi = bounds(ob)
        pts += [Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    center = (lo + hi) / 2
    d = Vector(direction).normalized()
    cam.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    cam.location = center + d * 10
    bpy.context.view_layer.update()
    co = [c for p in pts for c in p]
    loc, _ = cam.camera_fit_coords(bpy.context.evaluated_depsgraph_get(), co)
    cam.location = loc + d * (loc - center).length * 0.08
    cam.data.clip_end = 500
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main(assets=None, sheet="_hammasi", blend="qishloq"):
    assets = assets or ASSETS
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    os.makedirs(GLB_DIR, exist_ok=True)
    os.makedirs(PNG_DIR, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cam = setup_render()
    built = []
    for fn in assets:
        name = fn.__name__
        if only and name not in only:
            continue
        random.seed(name)
        ob = join(materials.finish(fn(), materials.DEFAULT[name]), name)
        for o in built:
            o.hide_render = True
        shoot(cam, [ob], os.path.join(PNG_DIR, name + ".png"))
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        export(os.path.join(GLB_DIR, name + ".glb"))
        lo, hi = bounds(ob)
        tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        size = os.path.getsize(os.path.join(GLB_DIR, name + ".glb")) / 1e6
        print(f"ASSET {name}: {tris} uchburchak, {hi.x - lo.x:.2f} x {hi.y - lo.y:.2f} x {hi.z - lo.z:.2f} m, {size:.2f} MB")
        built.append(ob)
    if only:
        return
    # hamma model bitta faylda, qatorlab joylangan
    x = y = row_depth = 0.0
    for ob in built:
        ob.hide_render = False
        lo, hi = bounds(ob)
        w = hi.x - lo.x
        if x + w > 24:
            x, y, row_depth = 0.0, y - row_depth - 1.5, 0.0
        ob.location = (x - lo.x, y - hi.y, 0)
        x += w + 1.2
        row_depth = max(row_depth, hi.y - lo.y)
    bpy.context.view_layer.update()
    bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = 1800, 1300
    shoot(cam, built, os.path.join(PNG_DIR, sheet + ".png"), direction=(0.25, -1.0, 0.85))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, blend + ".blend"))


if __name__ == "__main__":
    main()
