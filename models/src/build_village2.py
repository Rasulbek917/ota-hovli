"""Ikkinchi toplam: hayvonlar, binolar, ekin bosqichlari (rangsiz).

  blender -b --factory-startup -P models/src/build_village2.py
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
from build_village import PI, beam, blob, box, lathe, leaves, tube
from materials import M


def move(parts, loc, rz=0.0):
    m = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, "Z")
    for ob in parts:
        ob.data.transform(m)
    return parts


def organic(parts, voxel=0.025, smooth=8, ratio=0.25):
    """Shakllarni bitta silliq tanaga birlashtiradi."""
    ob = v.join(parts, "tana")
    mod = ob.modifiers.new("r", "REMESH")
    mod.mode = "VOXEL"
    mod.voxel_size = voxel
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for _ in range(smooth):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.55, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(ob.data)
    bm.free()
    mod = ob.modifiers.new("d", "DECIMATE")
    mod.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=mod.name)
    ob.data.polygons.foreach_set("use_smooth", [True] * len(ob.data.polygons))
    ob.data.set_sharp_from_angle(angle=math.radians(60))
    return ob


def hoof(x, y, r):
    return lathe([(r * 1.15, 0), (r * 1.1, r * 0.5), (r * 0.85, r * 1.7), (0.0, r * 1.8)], (x, y, 0), seg=14)


def ear(base, tip, w, th):
    b, t = Vector(base), Vector(tip)
    return tube([b, b.lerp(t, 0.45), b.lerp(t, 0.8), t], [th, w, w * 0.65, 0.004], 9)


# ---------------------------------------------------------------- hayvonlar
def on(ob, point, lift=0.0):
    """Mayda detalni tana sirtiga yopishtiradi."""
    bpy.context.view_layer.update()
    ok, loc, nor, _ = ob.closest_point_on_mesh(Vector(point))
    return loc + nor * lift


def feather(base, tip, w, bend=0.02, side=(0, 1, 0)):
    """Yassi, barg shaklidagi pat."""
    b, t, side = Vector(base), Vector(tip), Vector(side)
    d = t - b
    across = d.cross(side).normalized()
    bm = bmesh.new()
    n = 10
    rows = []
    for i in range(n + 1):
        u = i / n
        c = b + d * u + side * bend * math.sin(PI * u)
        half = w * math.sin(PI * (0.08 + 0.9 * u)) ** 0.6
        rows.append([bm.verts.new(c - across * half), bm.verts.new(c + side * w * 0.25), bm.verts.new(c + across * half)])
    for a, c in zip(rows, rows[1:]):
        bm.faces.new((a[0], a[1], c[1], c[0]))
        bm.faces.new((a[1], a[2], c[2], c[1]))
    return v._obj(bm, smooth=True)


def sigir():
    body = [blob(0.42, (0.0, 0, 1.0), (1.7, 0.84, 1.0), rough=0.02),
            blob(0.33, (-0.56, 0, 1.09), (1.05, 0.98, 1.0), rough=0.02),
            blob(0.34, (0.46, 0, 1.03), (1.0, 0.88, 1.12), rough=0.02),
            tube([(0.52, 0, 1.08), (0.84, 0, 1.27), (1.08, 0, 1.4)], [0.3, 0.21, 0.165], 16),
            tube([(0.66, 0, 0.9), (0.9, 0, 1.08), (1.06, 0, 1.3)], [0.15, 0.09, 0.07], 12),
            blob(0.16, (1.13, 0, 1.41), (1.05, 1.02, 0.95), rough=0),
            tube([(1.14, 0, 1.4), (1.3, 0, 1.27), (1.43, 0, 1.16)], [0.14, 0.11, 0.1], 16),
            blob(0.11, (1.43, 0, 1.15), (1.0, 1.2, 0.9), rough=0),
            blob(0.18, (-0.3, 0, 0.66), (1.15, 1.0, 0.8), rough=0)]
    for y in (-0.21, 0.21):
        body.append(blob(0.17, (0.46, y * 0.85, 0.92), (0.95, 0.75, 1.35), rough=0))
        body.append(blob(0.21, (-0.56, y * 0.82, 0.96), (1.0, 0.72, 1.35), rough=0))
        body.append(tube([(0.48, y, 0.9), (0.53, y, 0.64), (0.55, y, 0.47), (0.53, y, 0.26), (0.55, y, 0.05)], [0.13, 0.088, 0.085, 0.062, 0.07], 14))
        body.append(tube([(-0.55, y, 0.95), (-0.51, y, 0.73), (-0.71, y, 0.5), (-0.67, y, 0.27), (-0.63, y, 0.05)], [0.16, 0.11, 0.088, 0.062, 0.07], 14))
    skin = organic(body, 0.02, 4, 0.22)
    for poly in skin.data.polygons:  # oq dog'lar
        poly.material_index = 1 if noise.noise(poly.center * 2.3 + Vector((3.1, 1.7, 5.2))) > 0.16 else 0
    p = [M("yung_mol|yung_oq", skin)]
    for y in (-0.21, 0.21):
        for x in (0.555, -0.625):
            p.append(M("tuyoq", lathe([(0.082, 0), (0.078, 0.04), (0.064, 0.11), (0.05, 0.13), (0.0, 0.135)], (x, y, 0), seg=16)))
    for s in (-1, 1):
        p.append(M("yung_mol", ear((1.08, s * 0.11, 1.49), (1.02, s * 0.37, 1.46), 0.068, 0.022)))
        p.append(M("shox", tube([(1.12, s * 0.08, 1.52), (1.11, s * 0.19, 1.6), (1.15, s * 0.23, 1.68), (1.21, s * 0.21, 1.73)], [0.038, 0.028, 0.017, 0.002], 10)))
        p.append(M("koz", blob(0.028, on(skin, (1.23, s * 0.4, 1.4), -0.008), rough=0, sub=2)))
        p.append(M("yung_toq", tube([on(skin, (x, s * 0.4, z), 0.004) for x, z in ((1.19, 1.43), (1.225, 1.452), (1.265, 1.425))], 0.011, 6)))
        p.append(M("koz", blob(0.022, on(skin, (1.7, s * 0.09, 1.2), -0.012), (0.8, 1, 1), rough=0, sub=2)))
    p.append(M("koz", tube([on(skin, (1.6, y, 1.08 + 0.01 * abs(y) * 10), 0.0) for y in (-0.09, -0.045, 0, 0.045, 0.09)], 0.007, 6)))
    for x, y in ((-0.23, -0.075), (-0.23, 0.075), (-0.38, -0.075), (-0.38, 0.075)):
        p.append(M("pushti", tube([(x, y, 0.58), (x, y, 0.48)], [0.024, 0.014], 8)))
    p.append(M("yung_mol", tube([(-0.84, 0, 1.32), (-0.96, 0, 1.08), (-0.97, 0.02, 0.72), (-0.95, 0.02, 0.52)], [0.048, 0.028, 0.02, 0.018], 10)))
    p.append(M("yung_toq", blob(0.05, (-0.95, 0.02, 0.43), (0.8, 0.8, 2.2), rough=0.5, sub=3, smooth=False)))
    return p


def qoy():
    """Hisor zotli, dumbali qoy."""
    body = [blob(0.3, (0, 0, 0.65), (1.45, 0.98, 1.0), rough=0.03),
            blob(0.21, (-0.4, 0, 0.67), (0.9, 1.2, 1.08), rough=0.02),
            blob(0.22, (0.28, 0, 0.68), rough=0.02),
            tube([(0.22, 0, 0.68), (0.45, 0, 0.84), (0.56, 0, 0.93)], [0.2, 0.14, 0.11], 14)]
    for s in (-1, 1):
        for x in (0.27, -0.29):
            body.append(tube([(x, s * 0.14, 0.62), (x, s * 0.15, 0.4)], [0.11, 0.055], 10))
    for _ in range(1100):
        d = Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1))).normalized()
        q = Vector((-0.02 + d.x * 0.45, d.y * 0.29, 0.66 + d.z * 0.29))
        body.append(blob(random.uniform(0.022, 0.034), q, rough=0, sub=1))
    p = [M("jun_qoy", organic(body, 0.012, 1, 0.14))]
    head = organic([blob(0.11, (0.6, 0, 0.94), (1.1, 0.95, 1.0), rough=0),
                    tube([(0.6, 0, 0.94), (0.72, 0, 0.86), (0.82, 0, 0.77)], [0.1, 0.072, 0.056], 16),
                    blob(0.056, (0.82, 0, 0.765), (1, 1.05, 0.95), rough=0)], 0.01, 3, 0.3)
    p.append(M("yung_toq", head))
    for s in (-1, 1):
        p.append(M("yung_toq", ear((0.6, s * 0.09, 0.97), (0.58, s * 0.25, 0.8), 0.052, 0.018)))
        p.append(M("koz", blob(0.018, on(head, (0.7, s * 0.3, 0.94), -0.005), rough=0, sub=2)))
        p.append(M("koz", blob(0.013, on(head, (0.98, s * 0.05, 0.79), -0.007), rough=0, sub=2)))
        for x in (0.27, -0.29):
            p.append(M("yung_toq", tube([(x, s * 0.15, 0.46), (x + 0.012, s * 0.15, 0.27), (x, s * 0.15, 0.04)], [0.052, 0.036, 0.034], 10)))
            p.append(M("tuyoq", lathe([(0.042, 0), (0.04, 0.025), (0.03, 0.065), (0.0, 0.07)], (x, s * 0.15, 0), seg=12)))
    p.append(M("koz", tube([on(head, (0.98, y, 0.72), 0.0) for y in (-0.03, 0, 0.03)], 0.005, 5)))
    return p


def eshak():
    body = [blob(0.29, (0, 0, 0.9), (1.65, 0.84, 1.0), rough=0.02),
            blob(0.25, (-0.39, 0, 0.96), rough=0.02),
            blob(0.25, (0.34, 0, 0.91), (1, 0.9, 1.12), rough=0.02),
            tube([(0.36, 0, 0.98), (0.6, 0, 1.2), (0.76, 0, 1.36)], [0.21, 0.135, 0.11], 16),
            blob(0.115, (0.8, 0, 1.37), rough=0),
            tube([(0.8, 0, 1.36), (0.95, 0, 1.22), (1.06, 0, 1.08)], [0.105, 0.078, 0.07], 16),
            blob(0.078, (1.06, 0, 1.075), (1, 1.12, 0.95), rough=0)]
    for y in (-0.155, 0.155):
        body.append(blob(0.14, (-0.4, y * 0.85, 0.86), (1.0, 0.72, 1.35), rough=0))
        body.append(tube([(0.36, y, 0.86), (0.4, y, 0.6), (0.405, y, 0.43), (0.385, y, 0.22), (0.4, y, 0.04)], [0.095, 0.064, 0.064, 0.045, 0.052], 14))
        body.append(tube([(-0.38, y, 0.88), (-0.35, y, 0.67), (-0.51, y, 0.45), (-0.48, y, 0.23), (-0.455, y, 0.04)], [0.115, 0.078, 0.062, 0.045, 0.052], 14))
    skin = organic(body, 0.016, 4, 0.2)
    p = [M("yung_eshak", skin)]
    for y in (-0.155, 0.155):
        for x in (0.405, -0.45):
            p.append(M("tuyoq", lathe([(0.06, 0), (0.057, 0.035), (0.046, 0.095), (0.035, 0.11), (0.0, 0.115)], (x, y, 0), seg=14)))
    for s in (-1, 1):
        p.append(M("yung_eshak", ear((0.78, s * 0.06, 1.44), (0.7, s * 0.16, 1.79), 0.055, 0.024)))
        p.append(M("koz", blob(0.021, on(skin, (0.89, s * 0.3, 1.35), -0.006), rough=0, sub=2)))
        p.append(M("koz", blob(0.016, on(skin, (1.3, s * 0.07, 1.12), -0.009), rough=0, sub=2)))
    p.append(M("koz", tube([on(skin, (1.2, y, 0.99), 0.0) for y in (-0.05, 0, 0.05)], 0.005, 5)))
    for i in range(90):
        t = i / 89
        a = on(skin, (0.82 - 0.44 * t, random.uniform(-0.015, 0.015), 1.75 - 0.36 * t), -0.006)
        p.append(M("yung_toq", tube([a, a + Vector((-0.045, random.uniform(-0.014, 0.014), 0.062))], [0.011, 0.001], 4)))
    p.append(M("yung_eshak", tube([(-0.6, 0, 1.06), (-0.7, 0, 0.9), (-0.72, 0, 0.58)], [0.038, 0.022, 0.014], 9)))
    p.append(M("yung_toq", blob(0.038, (-0.72, 0, 0.5), (0.8, 0.8, 2.3), rough=0.5, sub=3, smooth=False)))
    return p


def bird(rooster):
    body = [blob(0.13, (0, 0, 0.26), (1.35, 0.95, 1.0), rough=0.02),
            blob(0.085, (-0.12, 0, 0.3), (1.2, 0.8, 0.9), rough=0),
            tube([(0.08, 0, 0.29), (0.15, 0, 0.38), (0.17, 0, 0.45)], [0.09, 0.047, 0.036], 12),
            blob(0.045, (0.18, 0, 0.465), (1.15, 0.9, 1.0), rough=0)]
    skin = organic(body, 0.007, 4, 0.2)
    plume = "pat_xoroz" if rooster else "pat_tovuq"
    p = [M(plume, skin)]
    p.append(M("tumshuq", tube([(0.218, 0, 0.466), (0.245, 0, 0.462), (0.268, 0, 0.447)], [0.017, 0.01, 0.001], 8)))
    comb = 0.026 if rooster else 0.011
    for i in range(5 if rooster else 3):
        x = 0.215 - i * 0.02
        h = comb * (1 - 0.18 * abs(i - (2 if rooster else 1)))
        p.append(M("toj", blob(h, on(skin, (x, 0, 0.7), h * 0.55), (0.75, 0.3, 1.35), rough=0, sub=2)))
    for s in (-1, 1):
        p.append(M("koz", blob(0.008, on(skin, (0.21, s * 0.2, 0.477), -0.001), rough=0, sub=2)))
        p.append(M("toj", blob(0.013 if rooster else 0.007, (0.212, s * 0.012, 0.424 if rooster else 0.432), (0.75, 0.4, 1.7), rough=0, sub=2)))
        # qanot: tanaga yopishgan yassi shakl va uchki patlar
        p.append(M(plume, blob(0.08, (-0.01, s * 0.108, 0.278), (1.3, 0.3, 0.72), rough=0, sub=3, rot=(0, -0.12, 0))))
        for i in range(5):
            a = (0.01 - i * 0.012, s * (0.13 - i * 0.002), 0.305 - i * 0.017)
            tip = (-0.17 + i * 0.012, s * 0.112, 0.288 - i * 0.016)
            p.append(M("pat_toq", feather(a, tip, 0.013, 0.012, (0, s, 0))))
        p.append(M("tumshuq", tube([(0.0, s * 0.055, 0.18), (0.015, s * 0.055, 0.09), (0.0, s * 0.055, 0.015)], [0.024, 0.01, 0.009], 8)))
        for dx, dy in ((0.058, 0.0), (0.047, 0.032), (0.047, -0.032), (-0.03, 0)):
            p.append(M("tumshuq", tube([(0, s * 0.055, 0.014), (dx, s * 0.055 + dy, 0.005)], [0.008, 0.003], 6)))
    count = 15 if rooster else 11
    for i in range(count):
        t = i / (count - 1)
        y = (t * 2 - 1) * 0.04 + random.uniform(-0.008, 0.008)
        side = (0, 1 if y >= 0 else -1, 0)
        a = Vector((-0.14, y * 0.6, 0.31))
        if rooster:
            lift, reach = random.uniform(0.1, 0.2), random.uniform(0.14, 0.26)
            top = a + Vector((-reach * 0.55, y, lift))
            end = a + Vector((-reach, y * 1.6, lift * random.uniform(-0.3, 0.45)))
            p.append(M("pat_qora", feather(a, top, 0.02, 0.006, side)))
            p.append(M("pat_qora", feather(top - Vector((-0.02, 0, 0.01)), end, 0.018, 0.006, side)))
        else:
            p.append(M("pat_toq", feather(a, a + Vector((-random.uniform(0.09, 0.13), y * 1.3, random.uniform(0.05, 0.12))), 0.024, 0.008, side)))
    k = 1.15 if rooster else 1.0
    for ob in p:
        ob.data.transform(Matrix.Scale(k, 4))
    return p


def tovuq():
    return bird(False)


def xoroz():
    return bird(True)


# ---------------------------------------------------------------- binolar
def straw(count, sample, length=(0.08, 0.2), r=0.006, mat="somon_sariq"):
    p = []
    for _ in range(count):
        a, d = sample()
        d = (Vector(d) + Vector((random.uniform(-0.6, 0.6), random.uniform(-0.6, 0.6), random.uniform(-0.2, 0.2)))).normalized()
        p.append(tube([a, Vector(a) + d * random.uniform(*length)], [r, 0.001], 3, caps=False))
    return M(mat, p)


def slates(W, half, H, rise, over=0.3):
    """Ikki nishabli tom, taxtacha qatorlari bilan."""
    p = []
    slope = math.atan2(rise, half)
    out = half + 0.35
    length = out / math.cos(slope)
    rows = 11
    for s in (-1, 1):
        for r in range(rows):
            t = (r + 0.5) / rows
            y = s * out * (1 - t)
            z = H + rise - out * (1 - t) * math.tan(slope) + 0.1 + r * 0.001
            x = -W / 2 - over + (0.12 if r % 2 else 0)
            while x < W / 2 + over - 0.03:
                w = min(random.uniform(0.2, 0.3), W / 2 + over - x)
                p.append(box((w - 0.012, length / rows * 1.35, 0.035), (x + w / 2, y, z), (-s * (slope - 0.07), 0, 0), bevel=0.008, jitter=0.004))
                x += w
    p.append(tube([(-W / 2 - over - 0.03, 0, H + rise + 0.14), (W / 2 + over + 0.03, 0, H + rise + 0.14)], 0.08, 8))
    return p


def gable(x, D, H, rise, thick=0.22):
    bm = bmesh.new()
    a = [bm.verts.new((x - thick / 2, y, z)) for y, z in ((-D / 2, H), (D / 2, H), (0, H + rise))]
    b = [bm.verts.new((x + thick / 2, q.co.y, q.co.z)) for q in a]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(3):
        bm.faces.new((a[i], b[i], b[(i + 1) % 3], a[(i + 1) % 3]))
    return v._obj(bm)


def qoshni_uy():
    p = []
    W, D, H, T, base, rise = 6.0, 4.0, 2.7, 0.28, 0.4, 1.5
    p.append(M("tosh", box((W + 0.2, D + 0.2, base), (0, 0, base / 2), bevel=0.02)))
    p += v.bricks(-W / 2 - 0.1, W / 2 + 0.1, -D / 2 - 0.1, 0.0, 4, bh=0.1)
    f = -D / 2 + T / 2
    p += v.wall(-W / 2, W / 2, f, base, H, T, [(-1.9, 1.0, 0.85, 1.15), (0.1, 1.05, 0, 2.1), (1.95, 1.0, 0.85, 1.15)])
    p += v.wall(-W / 2, W / 2, -f, base, H, T, [(0, 0.9, 0.9, 1.0)])
    for s in (-1, 1):
        x = s * (W / 2 - T / 2)
        p += move(v.wall(-(D / 2 - T), D / 2 - T, 0, base, H, T, [(0, 0.8, 0.9, 1.05)]), (x, 0, 0), PI / 2)
        p.append(gable(x, D, base + H, rise, T))
        p += move(v.window(0, 0, 0, 0.8, 1.05, shutters=False), (s * (W / 2 + 0.03), 0, base + 0.9), s * PI / 2)
    for cx in (-1.9, 1.95):
        p += v.window(cx, -D / 2 + 0.06, base + 0.85, 1.0, 1.15)
    p += v.door(0.1, -D / 2 + 0.1, base, 1.05, 2.1, double=False)
    p += M("shifer", slates(W, D / 2, base + H, rise))
    for i in range(2):
        p.append(M("tosh", box((1.5, 0.34, base / 2 * (2 - i)), (0.1, -D / 2 - 0.27 - i * 0.34, base / 4 * (2 - i)), bevel=0.025)))
    p.append(M("gisht", box((0.42, 0.42, 1.1), (-1.9, 0.7, base + H + rise - 0.1), bevel=0.02)))
    p.append(M("tosh", box((0.54, 0.54, 0.09), (-1.9, 0.7, base + H + rise + 0.48), bevel=0.02)))
    return p


def samovar(loc):
    x, y, z = loc
    p = [M("yogoch", box((0.28, 0.28, 0.04), (x, y, z + 0.02)))]
    p.append(lathe([(0.06, 0.04), (0.05, 0.1), (0.14, 0.16), (0.18, 0.3), (0.17, 0.46), (0.11, 0.55), (0.12, 0.58), (0.06, 0.6), (0.045, 0.72), (0.07, 0.75), (0.0, 0.77)], loc, seg=24))
    p.append(tube([(x, y - 0.17, z + 0.23), (x, y - 0.27, z + 0.23), (x, y - 0.27, z + 0.18)], 0.018, 8))
    for s in (-1, 1):
        p.append(tube([(x + s * 0.17, y, z + 0.44), (x + s * 0.26, y, z + 0.4), (x + s * 0.18, y, z + 0.3)], 0.014, 7))
    return M("mis", p)


def choyxona():
    p = []
    W, D, base, H = 7.2, 4.6, 0.55, 3.0
    p.append(M("suvoq_toq", box((W, D, base), (0, 0, base / 2), bevel=0.02)))
    p += v.bricks(-W / 2, W / 2, -D / 2 - 0.03, 0.0, 5, bh=0.11)
    p.append(M("tosh", box((W + 0.12, D + 0.12, 0.08), (0, 0, base + 0.01), bevel=0.025)))
    p += v.wall(-W / 2 + 0.1, W / 2 - 0.1, D / 2 - 0.2, base, H, 0.24, [(-2.2, 1.1, 0.9, 1.3), (0, 1.3, 0, 2.3), (2.2, 1.1, 0.9, 1.3)])
    for cx in (-2.2, 2.2):
        p += v.window(cx, D / 2 - 0.34, base + 0.9, 1.1, 1.3, shutters=False)
    p += v.door(0, D / 2 - 0.3, base, 1.3, 2.3)
    xs = [-W / 2 + 0.25 + i * (W - 0.5) / 4 for i in range(5)]
    for x in xs:
        p += v.column(x, -D / 2 + 0.25, base + 0.04, H - 0.04)
    for x in (-W / 2 + 0.25, W / 2 - 0.25):
        p += v.column(x, 0.1, base + 0.04, H - 0.04)
    top = base + H
    for y in (-D / 2 + 0.25, D / 2 - 0.2):
        p.append(M("yogoch", box((W, 0.18, 0.2), (0, y, top + 0.1))))
    for i in range(24):
        x = -W / 2 + 0.15 + i * (W - 0.3) / 23
        p.append(M("yogoch", tube([(x, D / 2 + 0.2, top + 0.26), (x, -D / 2 - 0.3, top + 0.26)], 0.062, 8)))
    p.append(M("taxta", box((W + 0.4, D + 0.55, 0.08), (0, -0.05, top + 0.37))))
    p.append(M("loy", box((W + 0.24, D + 0.4, 0.22), (0, -0.05, top + 0.52), bevel=0.07)))
    for x in (-2.2, 2.2):
        parts = M("yogoch", v.sori())
        for ob in parts:
            ob.data.transform(Matrix.Scale(0.95, 4))
        p += move(parts, (x, -0.3, base + 0.05))
    p += samovar((0, -0.2, base + 0.55))
    p.append(M("yogoch", box((0.5, 0.5, 0.55), (0, -0.2, base + 0.27), bevel=0.02)))
    for i in range(3):
        p.append(M("tosh", box((1.8, 0.32, base / 3 * (3 - i)), (0, -D / 2 - 0.19 - i * 0.32, base / 6 * (3 - i)), bevel=0.025)))
    return p


def ogil():
    """Molxona: ayvon, oxur, poxol."""
    p = []
    W, D = 4.4, 3.0
    for x in (-W / 2, 0, W / 2):
        for y, h in ((-D / 2, 2.0), (D / 2, 2.6)):
            p.append(tube([(x, y, 0), (x + 0.02, y, h * 0.5), (x, y, h)], [0.1, 0.085, 0.08], 10))
    for y, h in ((-D / 2, 2.02), (D / 2, 2.62)):
        p.append(tube([(-W / 2 - 0.25, y, h), (W / 2 + 0.25, y, h)], 0.08, 10))
    n = 25
    slope = math.atan2(0.6, D)
    for k in range(n):
        x = -W / 2 - 0.25 + (k + 0.5) * (W + 0.5) / n
        p.append(M("yogoch_toq", box(((W + 0.5) / n - 0.012, D + 0.7, 0.04), (x, 0, 2.41 + random.uniform(0, 0.015)), (slope, 0, 0), bevel=0.008, jitter=0.004)))
    for k in range(9):
        p.append(box((W, 0.05, 0.19), (0, D / 2 + 0.07, 0.15 + k * 0.215), bevel=0.01, jitter=0.005))
    for x in (-W / 2, W / 2):
        for z in (0.45, 0.85, 1.2):
            p.append(tube([(x, -D / 2, z), (x, 0, z - 0.03), (x, D / 2, z)], 0.045, 8))
    # oxur
    p.append(box((W - 0.5, 0.5, 0.05), (0, D / 2 - 0.35, 0.4), bevel=0.01))
    for s in (-1, 1):
        p.append(box((W - 0.5, 0.05, 0.32), (0, D / 2 - 0.35 + s * 0.28, 0.54), (-s * 0.25, 0, 0), bevel=0.01))
    for x in (-W / 2 + 0.4, 0, W / 2 - 0.4):
        p.append(box((0.1, 0.45, 0.4), (x, D / 2 - 0.35, 0.2), bevel=0.015))
    p += straw(700, lambda: ((random.uniform(-1.8, 1.8), D / 2 - 0.35 + random.uniform(-0.2, 0.2), random.uniform(0.46, 0.66)), (1, 0, 0)))
    p += straw(1200, lambda: ((random.uniform(-2.1, 2.1), random.uniform(-1.6, 0.9), random.uniform(0.005, 0.05)), (random.uniform(-1, 1), random.uniform(-1, 1), 0)))
    return p


def garam():
    prof = [(1.05, 0.0), (1.2, 0.25), (1.18, 0.6), (1.0, 1.05), (0.72, 1.45), (0.4, 1.75), (0.12, 1.92), (0.0, 1.96)]
    p = [lathe(prof, seg=48, wobble=0.09)]

    def sample():
        i = random.randrange(len(prof) - 1)
        t = random.random()
        r = prof[i][0] * (1 - t) + prof[i + 1][0] * t
        z = prof[i][1] * (1 - t) + prof[i + 1][1] * t
        a = random.uniform(0, 2 * PI)
        return (r * math.cos(a), r * math.sin(a), z + 0.02), (math.cos(a) * 0.5, math.sin(a) * 0.5, -0.75)

    p += straw(2600, sample, (0.12, 0.3), 0.007)
    p.append(M("yogoch", tube([(0, 0, 1.8), (0.02, 0, 2.35)], [0.05, 0.03], 8)))
    return p


def koprik():
    p = []
    L, W = 2.6, 1.3
    def z(x):
        return 0.16 + 0.2 * math.cos(x / L * PI)
    n = 17
    for k in range(n):
        x = -L / 2 + (k + 0.5) * L / n
        tilt = math.atan(0.2 * PI / L * math.sin(x / L * PI))
        p.append(box((L / n - 0.014, W, 0.06), (x, 0, z(x)), (0, tilt, 0), bevel=0.012, jitter=0.004))
    for s in (-1, 1):
        y = s * (W / 2 - 0.07)
        pts = [(-L / 2 + L * i / 10, y, z(-L / 2 + L * i / 10) - 0.08) for i in range(11)]
        p.append(M("yogoch_toq", tube(pts, 0.07, 10)))
        for x in (-1.15, -0.4, 0.4, 1.15):
            p.append(box((0.09, 0.09, 0.85), (x, s * (W / 2 + 0.02), z(x) + 0.34), bevel=0.014))
        rail = [(-1.2 + 2.4 * i / 10, s * (W / 2 + 0.02), z(-1.2 + 2.4 * i / 10) + 0.74) for i in range(11)]
        p.append(tube(rail, 0.04, 8))
    return p


def ariq():
    """2 m sugorish arigi bolagi."""
    bm = bmesh.new()
    nx, ny = 8, 18
    prof = lambda y: 0.2 * math.exp(-((abs(y) - 0.34) / 0.13) ** 2) + 0.03
    grid = []
    for j in range(ny + 1):
        y = -0.65 + 1.3 * j / ny
        row = []
        for i in range(nx + 1):
            x = -1 + 2 * i / nx
            n = 0.025 * noise.noise(Vector((x * 7, y * 9, 0))) + 0.01 * noise.noise(Vector((x * 25, y * 25, 2)))
            edge = min(1.0, (0.65 - abs(y)) * 8)
            row.append(bm.verts.new((x, y, max(0.0, (prof(y) + n) * edge))))
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    p = [v._obj(bm, smooth=True)]
    for _ in range(16):
        s = random.choice((-1, 1))
        p.append(M("tosh", blob(random.uniform(0.015, 0.045), (random.uniform(-0.95, 0.95), s * random.uniform(0.17, 0.24), 0.06), (1.2, 1, 0.7), rough=0.3, sub=1, smooth=False)))
    p += straw(40, lambda: ((random.uniform(-0.95, 0.95), random.choice((-1, 1)) * random.uniform(0.38, 0.58), 0.05), (0, 0, 1)), (0.06, 0.16), 0.006, "barg")
    return p


# ---------------------------------------------------------------- ekinlar
def rows():
    for x in (-0.6, -0.2, 0.2, 0.6):
        for y in (-0.6, -0.2, 0.2, 0.6):
            yield x + random.uniform(-0.04, 0.04), y + random.uniform(-0.04, 0.04)


def blade(base, tip, w):
    b, t = Vector(base), Vector(tip)
    mid = b.lerp(t, 0.55) + Vector((0, 0, (t - b).length * 0.18))
    return tube([b, mid, t], [w * 0.5, w, 0.001], 4)


def nihol():
    p = []
    for x, y in rows():
        p.append(M("poya", tube([(x, y, 0), (x + 0.004, y, 0.04), (x, y, 0.07)], [0.007, 0.005, 0.004], 6)))
        a = random.uniform(0, PI)
        for s in (-1, 1):
            p.append(blob(0.024, (x + s * 0.026 * math.cos(a), y + s * 0.026 * math.sin(a), 0.078), (1.35, 0.8, 0.2), rough=0, sub=2, rot=(0, -s * 0.3, a)))
        p.append(M("tuproq", blob(0.05, (x, y, 0.0), (1, 1, 0.3), rough=0.3, sub=2, smooth=False)))
    return p


def bugdoy_yosh():
    p = []
    for x, y in rows():
        for _ in range(14):
            a, h = random.uniform(0, 2 * PI), random.uniform(0.16, 0.3)
            r = random.uniform(0.04, 0.12)
            p.append(blade((x + random.uniform(-0.03, 0.03), y + random.uniform(-0.03, 0.03), 0), (x + r * math.cos(a), y + r * math.sin(a), h), 0.008))
    return p


def pomidor_yosh():
    p, tips = [], []
    p.append(tube([(0, 0, 0), (0.008, 0, 0.14), (0, 0.004, 0.27)], [0.011, 0.008, 0.003], 8))
    for i in range(6):
        a, z = i * 2.4, 0.06 + i * 0.035
        end = (0.11 * math.cos(a), 0.11 * math.sin(a), z + 0.05)
        p.append(tube([(0, 0, z), end], [0.005, 0.002], 5))
        tips.append((end, 0.06))
    p.append(M("barg", leaves(tips, 9, 0.032, 1.0, flat=0.5)))
    p.append(M("tuproq", blob(0.1, (0, 0, 0), (1, 1, 0.22), rough=0.3, sub=2, smooth=False)))
    return p


def rosette(x, y, count, reach, height, size):
    """Ildiz tepasidagi barglar dastasi."""
    p, tips = [], []
    for i in range(count):
        a = 2 * PI * i / count + random.uniform(-0.3, 0.3)
        end = (x + reach * math.cos(a) * random.uniform(0.5, 1), y + reach * math.sin(a) * random.uniform(0.5, 1), height * random.uniform(0.7, 1))
        p.append(M("poya", tube([(x, y, 0.04), ((x + end[0]) / 2, (y + end[1]) / 2, end[2] * 0.85), end], [0.006, 0.004, 0.002], 5)))
        tips.append((end, size * 2))
        tips.append((((x + end[0]) / 2, (y + end[1]) / 2, end[2] * 0.85), size * 1.6))
    p.append(M("barg", leaves(tips, 8, size, 0.8)))
    return p


def sabzi():
    p = []
    for x in (-0.3, -0.1, 0.1, 0.3):
        p.append(lathe([(0.004, -0.04), (0.022, 0.0), (0.038, 0.045), (0.034, 0.062), (0.012, 0.07), (0.0, 0.07)], (x, random.uniform(-0.02, 0.02), 0), seg=16, wobble=0.05))
        p += rosette(x, 0, 7, 0.11, 0.3, 0.02)
    # yonida sugurib olingan sabzilar
    for i in range(3):
        base = Vector((-0.15 + i * 0.09, -0.34 + i * 0.012, 0.035))
        d = Vector((1, 0.35, 0)).normalized()
        p.append(tube([base, base + d * 0.04, base + d * 0.13, base + d * 0.22], [0.03, 0.033, 0.018, 0.002], 12))
        for _ in range(5):
            p.append(M("somon_sariq", tube([base, base - d * random.uniform(0.09, 0.15) + Vector((0, random.uniform(-0.05, 0.05), random.uniform(0, 0.02)))], [0.005, 0.001], 4)))
    return p


def cup_leaf(angle, reach, height, width):
    """Karam bargi: kosadek egilgan yuza va ortasidagi tomir."""
    bm = bmesh.new()
    n = 12
    grid, rib = [], []
    for j in range(n + 1):
        t = j / n
        row = []
        for i in range(n + 1):
            u = i / n * 2 - 1
            w = width * (0.25 + 0.75 * math.sin(PI * (0.04 + t * 0.7))) * math.sqrt(max(0.06, 1 - t ** 6))
            r = 0.025 + reach * math.sin(t * PI * 0.56)
            h = height * t ** 1.7 * (1 - 0.42 * u * u * t ** 2) + u * u * 0.022 * (1 - t)
            h += 0.006 * noise.noise(Vector((u * 2.5, t * 3, angle * 5)))
            row.append(bm.verts.new((r - u * u * w * w / max(r, 0.08) * 0.45, u * w, h)))
        grid.append(row)
        rib.append(row[n // 2].co + Vector((0, 0, 0.003)))
    for j in range(n):
        for i in range(n):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    vein = tube(rib[:-2], [0.008 * (1 - k / len(rib)) + 0.001 for k in range(len(rib) - 2)], 5)
    parts = [v._obj(bm, smooth=True), vein]
    for ob in parts:
        ob.data.transform(Matrix.Rotation(angle, 4, "Z"))
    return M("barg_karam", parts)


def karam():
    p = [blob(0.115, (0, 0, 0.15), (1, 1, 0.92), rough=0.04, sub=4)]
    layers = ((0.11, 0.25, 0.09), (0.15, 0.2, 0.12), (0.21, 0.13, 0.14), (0.27, 0.07, 0.15))
    for k, (reach, height, width) in enumerate(layers):
        count = 3 if k == 0 else 4
        for i in range(count):
            p += cup_leaf(2 * PI * i / count + k * 0.8, reach, height, width)
    p.append(M("poya", tube([(0, 0, 0), (0, 0, 0.06)], 0.035, 10)))
    return p


def piyoz():
    p = []
    for x in (-0.24, -0.08, 0.08, 0.24):
        p.append(lathe([(0.008, -0.01), (0.04, 0.012), (0.05, 0.045), (0.036, 0.075), (0.012, 0.095), (0.0, 0.1)], (x, 0, 0), seg=20))
        for _ in range(6):
            a, r = random.uniform(0, 2 * PI), random.uniform(0.04, 0.14)
            top = (x + r * math.cos(a), r * math.sin(a), random.uniform(0.25, 0.4))
            p.append(M("barg_och", tube([(x, 0, 0.085), (x + r * 0.3 * math.cos(a), r * 0.3 * math.sin(a), top[2] * 0.7), top], [0.011, 0.009, 0.001], 7)))
    return p


def darvoza_ochiq():
    """Qanotlari ichkariga ochilgan darvoza."""
    parts = v.darvoza()
    for ob in parts:
        x = sum(q.co.x for q in ob.data.vertices) / len(ob.data.vertices)
        if abs(x) < 1.4:
            s = 1 if x > 0 else -1
            hinge = Vector((s * 1.4, 0, 0))
            ob.data.transform(Matrix.Translation(hinge) @ Matrix.Rotation(-s * math.radians(100), 4, "Z") @ Matrix.Translation(-hinge))
    return parts


ASSETS = [darvoza_ochiq, sigir, qoy, eshak, tovuq, xoroz, qoshni_uy, choyxona, ogil, garam, koprik, ariq, nihol, bugdoy_yosh, pomidor_yosh, sabzi, karam, piyoz]

if __name__ == "__main__":
    v.main(ASSETS, sheet="_hammasi2", blend="qishloq2")
