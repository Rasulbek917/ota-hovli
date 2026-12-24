"""Suyakli (skelet) modellar: odam va ot. Ikkalasi -Y tomonga qaraydi.

  blender -b --factory-startup -P models/src/build_characters.py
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
from build_village import PI, blob, box, lathe, tube
from build_village2 import ear, feather, on, organic
import asos
import materials
from materials import M


# ---------------------------------------------------------------- skelet va ogirliklar
def make_armature(name, bones):
    """bones: {nom: (ota, bosh, uch)}"""
    arm = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, arm)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    for bname, (parent, head, tail) in bones.items():
        b = arm.edit_bones.new(bname)
        b.head, b.tail = head, tail
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - a - ab * t).length


def skin(ob, bones, names, sharp=7.0):
    """Har bir uchni eng yaqin suyak(lar)ga boglaydi."""
    segs = [(n, Vector(bones[n][1]), Vector(bones[n][2])) for n in names]
    groups = {n: ob.vertex_groups.new(name=n) for n in names}
    for vert in ob.data.vertices:
        ws = [(n, 1.0 / max(seg_dist(vert.co, a, b), 0.004) ** sharp) for n, a, b in segs]
        total = sum(w for _, w in ws)
        ws = sorted(((n, w / total) for n, w in ws), key=lambda q: -q[1])[:3]
        top = sum(w for _, w in ws)
        for n, w in ws:
            if w / top > 0.01:
                groups[n].add([vert.index], w / top, "REPLACE")
    return ob


def rigid(parts, bones, name):
    return [skin(ob, bones, [name]) for ob in parts]


def wrinkle(ob, depth, folds=()):
    """Mato burmasi: sirt notekis, bukiladigan joyda (folds: balandlik, kenglik) ko'ndalang taramlar."""
    ob.data.update()
    moves = []
    for vert in ob.data.vertices:
        co = vert.co
        d = noise.noise(Vector((co.x * 34, co.y * 34, co.z * 13))) * depth
        for z, wide in folds:
            d += math.sin(co.z * 210 + co.x * 60 + co.y * 40) * depth * 0.9 * math.exp(-((co.z - z) / wide) ** 2)
        moves.append(vert.normal * d)
    for vert, move in zip(ob.data.vertices, moves):
        vert.co += move
    return ob


# ---------------------------------------------------------------- odam
def skirt(bones, length=0.38, open_front=True, flare=1.0):
    """Chopon yoki koylak etagi: son suyaklariga ergashadi."""
    seg, rows = 56, 16
    bm = bmesh.new()
    grid = []
    for j in range(rows + 1):
        t = j / rows
        z = 1.06 - length * t
        row = []
        for k in range(seg + 1):
            gap = 0.09 + 0.2 * t if open_front else 0.0
            a = -PI / 2 + gap + (2 * PI - 2 * gap) * k / seg
            fold = 1 + 0.06 * t * math.sin(a * 11 + 2.2 * math.sin(a * 3)) + 0.025 * t * math.sin(a * 23)
            rx, ry = (0.172 + 0.028 * t * flare) * fold, (0.134 + 0.04 * t * flare) * fold
            row.append(bm.verts.new((rx * math.cos(a), ry * math.sin(a), z)))
        grid.append(row)
    for a, b in zip(grid, grid[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    hem = [p.co.copy() for p in grid[-1]]
    edge_a = [row[0].co.copy() for row in grid]
    edge_b = [row[-1].co.copy() for row in grid]
    ob = v._obj(bm, smooth=True)
    pieces = [ob, tube(hem, 0.012, 6), tube(edge_a, 0.012, 6), tube(edge_b, 0.012, 6)]
    ob = v.join(pieces, "etak")
    groups = {n: ob.vertex_groups.new(name=n) for n in ("hips", "thighL", "thighR")}
    for vert in ob.data.vertices:
        x, z = vert.co.x, vert.co.z
        follow = max(0.0, min(1.0, (1.0 - z) / 0.3)) * 0.9
        left = max(0.0, min(1.0, 0.5 + x / 0.16))
        for n, w in (("hips", 1 - follow), ("thighL", follow * left), ("thighR", follow * (1 - left))):
            if w > 0.005:
                groups[n].add([vert.index], w, "REPLACE")
    return ob


# ---------------------------------------------------------------- bosh: haqiqiy odam asosi (asos.py)
YC = 0.004  # bosh o'qining y o'rni (old tomon -Y)
BODY = None  # hozir yasalayotgan jins uchun asos


def _span(a, b, step):
    return [a + step * i for i in range(int(round((b - a) / step)) + 1)]


def interp(v, pts):
    if v <= pts[0][0]:
        return pts[0][1]
    for (a, x), (b, y) in zip(pts, pts[1:]):
        if v <= b:
            return x + (y - x) * (v - a) / (b - a)
    return pts[-1][1]


def gauss(v, c, s):
    return math.exp(-((v - c) / s) ** 2)


def head_point(th, z, female, lift=0.0, detail=True):
    """th: burchak (0 = yuz o'rtasi), z: balandlik, lift: sirtdan ko'tarish. Bosh sirtiga tashqaridan nur."""
    out = Vector((math.sin(th), -math.cos(th), 0))
    axis = Vector((0, YC, z))
    found = BODY.hit(axis + out * 0.35, -out)
    p = found[0] if found else axis.copy()
    if lift:
        p = p + (p - Vector((0, YC, max(1.665, min(1.735, z))))).normalized() * lift
    return p


def angles(n, dense):
    """Aylana bo'ylab nuqtalar: yuz tomonda zichroq."""
    return [t - dense * math.sin(t) for t in (-PI + 2 * PI * i / n for i in range(n))]


def mesh_object(bm, name):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob["bosh"] = True
    return ob


# chegara chiziqlari: (burchak gradusda, balandlik)
SOCH_ER = [(0, 1.771), (30, 1.769), (52, 1.752), (66, 1.747), (72, 1.690), (83, 1.693), (88, 1.729), (100, 1.723), (116, 1.694), (140, 1.648), (180, 1.636)]
SOCH_AYOL = [(0, 1.753), (25, 1.748), (45, 1.729), (62, 1.690), (78, 1.662), (95, 1.700), (180, 1.700)]
ROMOL = [(0, 1.771), (25, 1.766), (45, 1.748), (62, 1.700), (78, 1.645), (95, 1.606), (130, 1.598), (180, 1.598)]
DOPPI = [(0, 1.758), (60, 1.755), (90, 1.751), (180, 1.743)]


def shell(female, line, offset, name, mat):
    """Boshga mos qobiq (soch, ro'mol, do'ppi). offset(th, z, chegara) -> nuqta."""
    n = 96
    ths = angles(n, 0.3)
    levels = _span(1.596, 1.806, 0.007) + [1.813, 1.819]
    low = [interp(abs(math.degrees(th)), line) for th in ths]
    bm, cache = bmesh.new(), {}

    def vert(i, j):
        key = (i % n, j)
        if key not in cache:
            z = max(levels[j], low[key[0]])
            cache[key] = bm.verts.new(offset(ths[key[0]], z, low[key[0]]))
        return cache[key]

    for j in range(len(levels) - 1):
        for i in range(n):
            if levels[j + 1] > low[i] or levels[j + 1] > low[(i + 1) % n]:
                bm.faces.new((vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)))
    bm.faces.new([vert(i, len(levels) - 1) for i in range(n)])
    return M(mat, mesh_object(bm, name))


def hair(female):
    def offset(th, z, low):
        edge = min(1.0, 0.15 + (z - low) / 0.012)
        lock = noise.noise(Vector((th * 26, z * 22, 0.5))) * 0.55 + noise.noise(Vector((th * 60, z * 40, 2.5))) * 0.3
        part = 1 - 0.55 * gauss(th, 0, 0.05) if female else 1.0  # ayolda o'rtadan farq
        return head_point(th, z, female, (0.0058 if female else 0.0066) * edge * part * (1 + lock), detail=False)

    return shell(female, SOCH_AYOL if female else SOCH_ER, offset, "soch", "soch")


def scarf():
    def offset(th, z, low):
        side = min(1.0, abs(th) / 1.2)
        fold = noise.noise(Vector((th * 5, z * 18, 4.0)))
        return head_point(th, z, True, 0.0125 + side * max(0.0, 1.69 - z) * 0.3 + fold * 0.003, detail=False)

    return shell(True, ROMOL, offset, "romol", "mato_yashil")


def cap_point(th, z, lift):
    """Do'ppi sirti: tort qirrali, tepasi bir oz baland."""
    p = head_point(th, z, False, lift, detail=False)
    k = 1 + 0.05 * (0.5 - 0.5 * math.cos(4 * th))
    return Vector((p.x * k, YC + (p.y - YC) * k, p.z + max(0.0, p.z - 1.79) * 0.18))


def doppi():
    parts = [shell(False, DOPPI, lambda th, z, low: cap_point(th, z, 0.0095), "doppi", "doppi")]
    for mat, up, radius in (("doppi", 0.001, 0.0034), ("mato_oq", 0.0065, 0.0016)):
        ring = [cap_point(th, interp(abs(math.degrees(th)), DOPPI) + up, 0.0108) for th in (-PI + 2 * PI * i / 48 for i in range(49))]
        parts.append(M(mat, tube(ring, radius, 6, caps=False)))
    drop = ((-0.12, 1.768), (0.06, 1.766), (0.17, 1.773), (0.14, 1.783), (0.01, 1.790), (-0.09, 1.798))
    for turn in (0, PI / 2, PI, -PI / 2):  # to'rt tomonda qalampir naqshi
        parts.append(M("mato_oq", tube([cap_point(turn + th, z, 0.0105) for th, z in drop], [0.0008, 0.0028, 0.0042, 0.0034, 0.0022, 0.0007], 6)))
    for ob in parts:
        ob["bosh"] = True
    return parts


def smooth_path(points, n):
    pts = [Vector(p) for p in points]
    out = []
    for i in range(n):
        u = i / (n - 1) * (len(pts) - 1)
        k = min(int(u), len(pts) - 2)
        t = u - k
        p0, p1, p2, p3 = pts[max(k - 1, 0)], pts[k], pts[k + 1], pts[min(k + 2, len(pts) - 1)]
        out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return out


def braids(torso):
    """Ikki o'rim soch: yelkadan oshib ko'krakka tushadi."""
    parts = []
    for s in (-1, 1):
        path = smooth_path([(s * 0.062, 0.012, 1.625), (s * 0.085, -0.055, 1.53)] +
                           [on(torso, (s * x, -0.5, z), 0.028) for x, z in ((0.095, 1.45), (0.09, 1.39), (0.085, 1.33), (0.08, 1.26), (0.076, 1.19))], 40)
        for k in range(3):
            strand, radii = [], []
            for i, p in enumerate(path):
                t, phase = i / (len(path) - 1), i * 0.8 + k * 2 * PI / 3
                thin = 1 - 0.45 * t
                strand.append(p + Vector((math.sin(phase) * 0.0085, math.sin(phase * 2) * 0.0035, 0)) * thin)
                radii.append(0.0078 * thin)
            parts.append(M("soch", tube(strand, radii, 6)))
        parts.append(M("mato_qizil", blob(0.011, path[-1], (1.0, 1.0, 0.8), rough=0.2, sub=1)))
    return parts


def yuz(female):
    """Bosh, ko'z, kiprik, qosh, mo'ylov."""
    line = SOCH_AYOL if female else SOCH_ER
    head = BODY.head(lambda x, y: interp(abs(math.degrees(math.atan2(x, YC - y))), line))
    parts = BODY.eyes() + BODY.lashes() + BODY.brows()
    if not female:
        parts.append(BODY.moustache())
    for ob in parts:
        ob["yuz"] = True
    return [head] + parts


def neck_weights(ob):
    """Bosh qattiq, bo'yin pasti yumshoq egiladi."""
    neck, head = ob.vertex_groups.new(name="neck"), ob.vertex_groups.new(name="head")
    for vert in ob.data.vertices:
        t = max(0.0, min(1.0, (vert.co.z - 1.52) / 0.05))
        if t > 0:
            head.add([vert.index], t, "REPLACE")
        if t < 1:
            neck.add([vert.index], 1 - t, "REPLACE")
    return ob


def human(female=False, extras=None):
    bones = {
        "root": (None, (0, 0, 0), (0, 0, 0.2)),
        "hips": ("root", (0, 0, 0.96), (0, 0, 1.1)),
        "spine": ("hips", (0, 0, 1.1), (0, 0, 1.28)),
        "chest": ("spine", (0, 0, 1.28), (0, 0, 1.5)),
        "neck": ("chest", (0, 0, 1.5), (0, 0, 1.6)),
        "head": ("neck", (0, 0, 1.6), (0, 0, 1.82)),
    }
    for side, s in (("L", 1), ("R", -1)):
        bones["upperarm" + side] = ("chest", (s * 0.225, 0, 1.44), (s * 0.29, 0.005, 1.16))
        bones["forearm" + side] = ("upperarm" + side, (s * 0.29, 0.005, 1.16), (s * 0.325, -0.02, 0.9))
        bones["hand" + side] = ("forearm" + side, (s * 0.315, -0.02, 0.9), (s * 0.33, -0.03, 0.76))
        bones["thigh" + side] = ("hips", (s * 0.1, 0, 0.95), (s * 0.11, -0.012, 0.52))
        bones["shin" + side] = ("thigh" + side, (s * 0.11, -0.012, 0.52), (s * 0.11, 0.012, 0.1))
        bones["foot" + side] = ("shin" + side, (s * 0.11, 0.012, 0.1), (s * 0.11, -0.15, 0.04))
    parts = []
    coat = "kiyim_qizil" if female else ("kiyim_kok" if extras is not None else "kiyim_yashil")

    # tana: kalta chopon
    torso = organic([
        lathe([(0.0, 0.9), (0.17, 0.91), (0.166, 1.0), (0.155, 1.08)], seg=24),
        tube([(0, 0, 1.02), (0, 0, 1.2), (0, -0.005, 1.34)], [0.165, 0.17, 0.182], 20),
        blob(0.182, (0, -0.002, 1.335), (1.18, 0.72, 1.08), rough=0),
        blob(0.076, (0.182, 0, 1.41), (1.15, 0.95, 0.85), rough=0),
        blob(0.076, (-0.182, 0, 1.41), (1.15, 0.95, 0.85), rough=0),
        blob(0.062, (0.075, 0.008, 1.462), (1.7, 0.9, 0.62), rough=0),  # bo'yindan yelkaga qiyalik
        blob(0.062, (-0.075, 0.008, 1.462), (1.7, 0.9, 0.62), rough=0),
    ], 0.011, 3, 0.2)
    wrinkle(torso, 0.0042, ((1.09, 0.05),))
    parts.append(skin(M(coat, torso), bones, ["hips", "spine", "chest"]))
    # tik yoqa: bo'yin tubini yopadi
    neck_r = 0.06 if female else 0.068
    stand = tube([(0, 0.008, 1.455), (0, 0.01, 1.495), (0, 0.012, 1.525)], [neck_r + 0.03, neck_r + 0.008, neck_r - 0.002], 24, caps=False)
    stand["yuz"] = True  # soddalashtirilmaydi: yupqa halqa parchalanib ketadi
    parts.append(skin(M(coat, stand), bones, ["chest", "neck"]))
    hoshiya = []  # oldi pastroq; har balandlikda yoqa sirtining ustida yuradi
    for a in range(33):
        s, c = math.sin(a * PI / 16), math.cos(a * PI / 16)
        z = 1.523 - 0.028 * max(0.0, -s) ** 2
        r = neck_r + 0.001 + 0.01 * (1.525 - z) / 0.03
        hoshiya.append((r * c, 0.012 + r * s, z))
    yoqa = tube(hoshiya, 0.0065, 8, caps=False)
    yoqa["yuz"] = True
    parts.append(skin(M("mato_qora" if female else "mato_oq", yoqa), bones, ["chest", "neck"]))
    # belbog va chopon yoqasi
    belt = [tube([(0.17 * math.cos(a * PI / 16), 0.134 * math.sin(a * PI / 16), 1.04) for a in range(33)], 0.024, 8, caps=False),
            blob(0.035, (0.03, -0.14, 1.035), (1.2, 0.7, 1), rough=0),
            tube([(0.03, -0.155, 1.03), (0.055, -0.18, 0.93), (0.06, -0.188, 0.86)], [0.016, 0.02, 0.006], 8),
            tube([(0.015, -0.155, 1.03), (0.0, -0.178, 0.94), (-0.01, -0.188, 0.89)], [0.014, 0.018, 0.006], 8)]
    parts += rigid(M("mato_qizil", belt), bones, "hips")
    for s in (-1, 1):
        lapel = tube([on(torso, (s * x, -0.5, z), 0.004) for x, z in ((0.085, 1.485), (0.062, 1.42), (0.042, 1.3), (0.03, 1.18), (0.024, 1.07))], 0.012, 8)
        parts.append(skin(M("mato_sariq", lapel), bones, ["hips", "spine", "chest"]))

    if female:
        # uzun koylak
        parts.append(M(coat, skirt(bones, 0.84, False, 3.2)))
    else:
        parts.append(M(coat, skirt(bones)))
        if extras is not None:
            # sandiqdan kiyiladigan uzun chopon
            long_coat = skirt(bones, 0.66, True, 2.6)
            long_coat.data.transform(Matrix.Scale(1.09, 4, (1, 0, 0)) @ Matrix.Scale(1.11, 4, (0, 1, 0)))
            shell = organic([
                tube([(0, 0, 1.03), (0, 0, 1.2), (0, -0.005, 1.34)], [0.183, 0.188, 0.2], 20),
                blob(0.197, (0, -0.002, 1.34), (1.18, 0.74, 1.06), rough=0),
                blob(0.086, (0.18, 0, 1.415), (1.18, 1.0, 0.84), rough=0),
                blob(0.086, (-0.18, 0, 1.415), (1.18, 1.0, 0.84), rough=0),
                blob(0.075, (0.08, 0.008, 1.46), (1.75, 0.95, 0.62), rough=0),
                blob(0.075, (-0.08, 0.008, 1.46), (1.75, 0.95, 0.62), rough=0),
            ], 0.014, 3, 0.16)
            pieces = [long_coat, skin(shell, bones, ["hips", "spine", "chest"])]
            for side, x in (("L", 1), ("R", -1)):
                sleeve = tube([(x * 0.21, 0, 1.44), (x * 0.265, 0.003, 1.3), (x * 0.292, 0.005, 1.16), (x * 0.308, -0.004, 1.06), (x * 0.33, -0.019, 0.93)],
                              [0.086, 0.07, 0.06, 0.058, 0.05], 14, caps=False)
                pieces.append(skin(sleeve, bones, ["upperarm" + side, "forearm" + side], 9))
            extras["chopon"] = M("kiyim_uzun", pieces)

    # bosh va bo'yin
    global BODY
    BODY = asos.Body(female)
    head, *face = yuz(female)
    parts.append(neck_weights(head))
    face.append(hair(female))
    line = SOCH_AYOL if female else SOCH_ER
    strands = BODY.locks(lambda th, z, lift: head_point(th, z, female, lift), lambda deg: interp(deg, line))
    strands["yuz"] = True
    face.append(strands)
    if female:
        # romol, orqaga tushgan uchi va ikki o'rim
        face.append(scarf())
        tail = tube([(0, 0.1, 1.66), (0, 0.13, 1.56), (0, 0.155, 1.44), (0, 0.168, 1.32)], [0.055, 0.066, 0.048, 0.006], 10)
        for vert in tail.data.vertices:
            vert.co.y = 0.1 + (vert.co.y - 0.1) * 0.7
        tail["bosh"] = True
        face.append(M("mato_yashil", tail))
        parts += rigid(face, bones, "head")
        parts += rigid(braids(torso), bones, "chest")
        arms_and_legs(parts, bones, coat)
        return bones, parts
    face += doppi()
    parts += rigid(face, bones, "head")
    arms_and_legs(parts, bones, coat)
    return bones, parts


def arms_and_legs(parts, bones, coat):
    for side, s in (("L", 1), ("R", -1)):
        first = len(parts)
        arm = organic([
            tube([(s * 0.13, 0.004, 1.44), (s * 0.196, 0, 1.405), (s * 0.245, 0.003, 1.3), (s * 0.275, 0.005, 1.16)], [0.052, 0.058, 0.054, 0.049], 16),
            tube([(s * 0.275, 0.005, 1.16), (s * 0.29, -0.004, 1.07), (s * 0.314, -0.019, 0.91)], [0.049, 0.047, 0.035], 16),
        ], 0.008, 3, 0.2)
        wrinkle(arm, 0.0032, ((1.17, 0.05), (0.96, 0.035)))
        parts.append(skin(M(coat, arm), bones, ["upperarm" + side, "forearm" + side], 9))
        cuff = tube([(s * 0.3105, -0.017, 0.935), (s * 0.316, -0.021, 0.9)], 0.041, 16)
        parts += rigid(M("mato_sariq", [cuff]), bones, "forearm" + side)
        for ob in parts[first:]:
            ob.data.transform(Matrix.Translation((s * 0.016, 0, 0)))
        along = Vector((s * 0.035, -0.025, -0.26)).normalized()
        hand = BODY.hand("l" if side == "L" else "r", Vector((s * 0.332, -0.021, 0.902)), along)
        parts.append(skin(hand, bones, ["hand" + side]))

        leg = organic([
            blob(0.098, (s * 0.092, 0.004, 0.925), rough=0),
            tube([(s * 0.095, 0, 0.93), (s * 0.107, -0.008, 0.72), (s * 0.11, -0.012, 0.52)], [0.096, 0.08, 0.062], 18),
            tube([(s * 0.11, -0.012, 0.52), (s * 0.11, -0.002, 0.42), (s * 0.11, 0.008, 0.3)], [0.062, 0.066, 0.056], 18),
        ], 0.009, 3, 0.2)
        wrinkle(leg, 0.003, ((0.52, 0.05), (0.4, 0.035)))
        for poly in leg.data.polygons:  # etak ostidagi son kiyim rangida, chiqib qolsa bilinmaydi
            poly.material_index = 1 if poly.center.z > 0.66 else 0
        parts.append(skin(M("mato_shim|" + coat, leg), bones, ["thigh" + side, "shin" + side], 9))
        boot = organic([
            tube([(s * 0.11, 0.006, 0.38), (s * 0.11, 0.01, 0.2), (s * 0.11, 0.012, 0.09)], [0.066, 0.052, 0.055], 18),
            blob(0.054, (s * 0.11, -0.005, 0.062), (0.98, 1.25, 1.0), rough=0),
            blob(0.05, (s * 0.11, -0.095, 0.045), (1.0, 1.5, 0.85), rough=0),
        ], 0.007, 3, 0.25)
        parts.append(skin(M("charm_toq", boot), bones, ["shin" + side, "foot" + side], 10))
        trim = tube([(s * 0.11 + 0.069 * math.cos(a * PI / 12), 0.006 + 0.069 * math.sin(a * PI / 12), 0.38) for a in range(25)], 0.008, 6, caps=False)
        parts += rigid(M("charm", [trim]), bones, "shin" + side)
        sole = box((0.095, 0.2, 0.02), (s * 0.11, -0.055, 0.012), bevel=0.009)
        parts += rigid(M("rezina", [sole]), bones, "foot" + side)


def villager(female):
    return lambda: human(female)


# ---------------------------------------------------------------- ot
def horse():
    bones = {
        "root": (None, (0, 0, 0), (0, 0, 0.3)),
        "body": ("root", (0, 0.3, 1.27), (0, -0.45, 1.3)),
        "neck": ("body", (0, -0.55, 1.4), (0, -0.98, 1.9)),
        "head": ("neck", (0, -0.98, 1.9), (0, -1.36, 1.6)),
        "tail": ("body", (0, 0.78, 1.45), (0, 1.02, 0.75)),
    }
    for side, s in (("L", 1), ("R", -1)):
        bones["armF" + side] = ("body", (s * 0.19, -0.46, 1.12), (s * 0.19, -0.49, 0.63))
        bones["legF" + side] = ("armF" + side, (s * 0.19, -0.49, 0.63), (s * 0.19, -0.48, 0.06))
        bones["armB" + side] = ("body", (s * 0.2, 0.55, 1.18), (s * 0.2, 0.75, 0.66))
        bones["legB" + side] = ("armB" + side, (s * 0.2, 0.75, 0.66), (s * 0.2, 0.64, 0.06))
    parts = []

    body = organic([
        blob(0.33, (0, 0.05, 1.24), (0.95, 1.75, 1.0), rough=0.01),
        blob(0.34, (0, -0.4, 1.27), (0.95, 1.0, 1.08), rough=0),
        blob(0.35, (0, 0.5, 1.31), (0.98, 1.05, 1.0), rough=0),
        blob(0.2, (0.14, 0.55, 1.12), (0.8, 1.05, 1.35), rough=0),
        blob(0.2, (-0.14, 0.55, 1.12), (0.8, 1.05, 1.35), rough=0),
        blob(0.17, (0.12, -0.46, 1.1), (0.8, 1.0, 1.4), rough=0),
        blob(0.17, (-0.12, -0.46, 1.1), (0.8, 1.0, 1.4), rough=0),
    ], 0.022, 5, 0.2)
    parts.append(skin(M("yung_ot", body), bones, ["body"]))
    neck = organic([
        tube([(0, -0.48, 1.31), (0, -0.72, 1.55), (0, -0.9, 1.8), (0, -1.0, 1.93)], [0.27, 0.18, 0.135, 0.11], 18),
        blob(0.2, (0, -0.56, 1.38), (0.85, 1.0, 1.1), rough=0),
    ], 0.018, 4, 0.2)
    parts.append(skin(M("yung_ot", neck), bones, ["body", "neck"], 6))
    head = organic([
        blob(0.13, (0, -1.04, 1.9), (0.95, 1.05, 1.05), rough=0),
        tube([(0, -1.06, 1.89), (0, -1.22, 1.74), (0, -1.35, 1.6)], [0.12, 0.078, 0.066], 18),
        blob(0.075, (0, -1.35, 1.59), (1.05, 1.0, 0.95), rough=0),
        blob(0.085, (0, -1.08, 1.82), (0.9, 1.0, 0.95), rough=0),
    ], 0.012, 4, 0.22)
    face = [M("yung_ot", head)]
    for s in (-1, 1):
        face.append(M("yung_ot", ear((s * 0.07, -0.99, 1.98), (s * 0.12, -0.95, 2.17), 0.042, 0.018)))
        face.append(M("koz", blob(0.024, on(head, (s * 0.4, -1.12, 1.87), -0.008), rough=0, sub=2)))
        face.append(M("koz", blob(0.019, on(head, (s * 0.09, -1.6, 1.58), -0.011), rough=0, sub=2)))
        # yugan
        face.append(M("charm_toq", tube([on(head, (s * x, y, z), 0.008) for x, y, z in ((0.09, -0.98, 2.02), (0.4, -1.06, 1.86), (0.4, -1.18, 1.76), (0.4, -1.27, 1.66))], 0.011, 6)))
        face.append(M("temir", tube([(s * 0.082, -1.28, 1.65), (s * 0.095, -1.3, 1.63)], 0.03, 10)))
    face.append(M("charm_toq", tube([on(head, (0.09 * math.cos(a * PI / 8), -1.27 + 0.075 * math.sin(a * PI / 8), 1.66 + 0.075 * math.sin(a * PI / 8)), 0.006) for a in range(17)], 0.011, 6, caps=False)))
    face.append(M("koz", tube([on(head, (y, -1.6, 1.55), 0.0) for y in (-0.05, 0, 0.05)], 0.006, 5)))
    for i in range(14):
        a = Vector((random.uniform(-0.035, 0.035), -1.01, 2.01))
        face.append(M("yung_toq", tube([a, a + Vector((a.x * 0.6, -0.07, -0.01)), a + Vector((a.x, -0.12, -random.uniform(0.06, 0.12)))], [0.012, 0.009, 0.001], 4)))
    parts += rigid(face, bones, "head")
    # yol
    for i in range(130):
        t = i / 129
        q = Vector((0, -0.5 - 0.5 * t, 1.62 + 0.4 * t))
        a = on(neck, (random.uniform(-0.012, 0.012), q.y + 0.12, q.z + 0.3), -0.01)
        sd = 1 if random.random() < 0.8 else -1
        mid = a + Vector((sd * 0.07, 0.06, 0.02))
        end = mid + Vector((sd * random.uniform(0.04, 0.09), 0.05, -random.uniform(0.08, 0.2)))
        parts.append(skin(M("yung_toq", tube([a, mid, end], [0.013, 0.01, 0.001], 4)), bones, ["body", "neck"], 6))
    # dum
    tail = [tube([(0, 0.76, 1.46), (0, 0.9, 1.4), (0, 0.98, 1.2)], [0.07, 0.055, 0.03], 10)]
    for _ in range(150):
        a = Vector((random.uniform(-0.035, 0.035), 0.88 + random.uniform(-0.05, 0.08), 1.38 + random.uniform(-0.12, 0.04)))
        mid = a + Vector((random.uniform(-0.08, 0.08), random.uniform(0.08, 0.2), -0.28))
        end = mid + Vector((random.uniform(-0.06, 0.06), random.uniform(-0.04, 0.08), -random.uniform(0.25, 0.48)))
        tail.append(tube([a, mid, end], [0.009, 0.008, 0.001], 4))
    parts += rigid(M("yung_toq", tail), bones, "tail")

    for side, s in (("L", 1), ("R", -1)):
        front = organic([
            tube([(s * 0.18, -0.45, 1.14), (s * 0.19, -0.48, 0.86), (s * 0.19, -0.49, 0.65)], [0.13, 0.082, 0.062], 16),
            blob(0.068, (s * 0.19, -0.495, 0.62), rough=0),
            tube([(s * 0.19, -0.49, 0.62), (s * 0.19, -0.48, 0.35), (s * 0.19, -0.475, 0.17), (s * 0.19, -0.5, 0.09)], [0.056, 0.043, 0.052, 0.05], 16),
        ], 0.011, 3, 0.22)
        parts.append(skin(M("yung_ot", front), bones, ["armF" + side, "legF" + side], 10))
        back = organic([
            tube([(s * 0.18, 0.54, 1.2), (s * 0.2, 0.64, 0.94), (s * 0.2, 0.76, 0.66)], [0.17, 0.11, 0.065], 16),
            blob(0.068, (s * 0.2, 0.755, 0.66), rough=0),
            tube([(s * 0.2, 0.755, 0.66), (s * 0.2, 0.7, 0.4), (s * 0.2, 0.65, 0.18), (s * 0.2, 0.62, 0.09)], [0.056, 0.045, 0.052, 0.05], 16),
        ], 0.011, 3, 0.22)
        parts.append(skin(M("yung_ot", back), bones, ["armB" + side, "legB" + side], 10))
        for leg, y in (("legF", -0.52), ("legB", 0.6)):
            hoof = lathe([(0.082, 0), (0.078, 0.03), (0.06, 0.1), (0.048, 0.115), (0.0, 0.12)], (s * 0.19 if leg == "legF" else s * 0.2, y, 0), seg=16)
            parts += rigid(M("tuyoq", [hoof]), bones, leg + side)

    # egar, egarlik va uzangi
    saddle = []
    saddle.append(M("mato_qizil", blob(0.3, (0, -0.02, 1.53), (1.08, 1.1, 0.27), rough=0.02, sub=4)))
    saddle.append(blob(0.2, (0, 0.0, 1.6), (0.9, 1.35, 0.3), rough=0, sub=4))
    saddle.append(blob(0.075, (0, -0.24, 1.65), (1.3, 0.7, 1.0), rough=0))
    saddle.append(blob(0.09, (0, 0.25, 1.65), (1.7, 0.6, 0.9), rough=0))
    for s in (-1, 1):
        saddle.append(box((0.03, 0.62, 0.34), (s * 0.325, 0.02, 1.36), (0, s * 0.12, 0), bevel=0.012))
        saddle.append(M("charm_toq", tube([(s * 0.29, -0.06, 1.5), (s * 0.37, -0.07, 1.2), (s * 0.38, -0.08, 1.0)], 0.014, 7)))
        ring = [(s * 0.38, -0.08 + 0.055 * math.cos(a * PI / 8), 0.945 + 0.055 * math.sin(a * PI / 8)) for a in range(17)]
        saddle.append(M("temir", tube(ring, 0.01, 6, caps=False)))
    for y in (-0.26,):
        saddle.append(M("charm_toq", tube([(0.335 * math.cos(a * PI / 16), y, 1.25 + 0.34 * math.sin(a * PI / 16)) for a in range(33)], 0.018, 6, caps=False)))
    parts += rigid(M("charm", saddle), bones, "body")
    # jilov
    for s in (-1, 1):
        rein = tube([(s * 0.092, -1.29, 1.64), (s * 0.17, -0.95, 1.6), (s * 0.12, -0.55, 1.7), (s * 0.03, -0.28, 1.68)], 0.009, 6)
        parts.append(skin(M("charm_toq", rein), bones, ["head", "neck", "body"], 6))
    return bones, parts


# ---------------------------------------------------------------- yigish
def build(name, fn, cam, views, ratio=None, extras=None):
    random.seed(name)
    bones, parts = fn()
    default = materials.DEFAULT[name]
    groups = [[p for p in parts if not (p.get("yuz") or p.get("bosh") or p.get("terisi"))], [p for p in parts if p.get("bosh")],
              [p for p in parts if p.get("yuz")], [p for p in parts if p.get("terisi")]]
    meshes = []
    # olomon uchun yengil nusxa: bosh kamroq soddalashtiriladi, yuz qismlari o'z holicha qoladi
    for group, keep in zip(groups, (ratio, ratio and 0.17, None, ratio and 0.42)):
        if not group:
            continue
        mesh = v.join(materials.finish(group, default), name + "_qism")
        if keep:
            dec = mesh.modifiers.new("yengil", "DECIMATE")
            dec.ratio = keep
            bpy.context.view_layer.objects.active = mesh
            bpy.ops.object.modifier_apply(modifier=dec.name)
        meshes.append(mesh)
    ob = v.join(meshes, name + "_mesh")
    others = [v.join(materials.finish(list(pieces), default), key) for key, pieces in (extras or {}).items()]
    arm = make_armature(name, bones)
    for mesh in [ob] + others:
        mesh.parent = arm
        mod = mesh.modifiers.new("skelet", "ARMATURE")
        mod.object = arm
    for o in others:
        o.hide_render = True
    for tag, direction in views:
        v.shoot(cam, [ob], os.path.join(v.PNG_DIR, name + tag + ".png"), direction)
    bpy.ops.object.select_all(action="DESELECT")
    for mesh in [ob] + others:
        mesh.hide_set(False)
        mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    path = os.path.join(v.GLB_DIR, name + ".glb")
    v.export(path, export_skins=True, export_animations=False)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    print(f"ASSET {name}: {tris} uchburchak, {os.path.getsize(path) / 1e6:.2f} MB")
    for o in [ob, arm] + others:
        o.hide_render = True


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cam = v.setup_render()
    coat = {}
    build("odam", lambda: human(extras=coat), cam, (("", (0.45, -1.0, 0.18)), ("_orqa", (-0.6, 1.0, 0.25))), extras=coat)
    build("qishloqi", villager(False), cam, (("", (0.45, -1.0, 0.18)),), ratio=0.16)
    build("ayol", villager(True), cam, (("", (0.45, -1.0, 0.18)),), ratio=0.2)
    build("ot", horse, cam, (("", (1.0, -0.55, 0.22)),))


if __name__ == "__main__":
    main()
