"""Jangchilar va o'g'rilar: MakeHuman kiyim to'plamlari (CC0) o'yin skeletiga tikiladi.

  blender -b --factory-startup -P models/src/build_jangchi.py

Kiyimlar yuklangan/ papkasida (git'ga qo'shilmaydi). Har bir jangchi bitta mesh, bitta material:
barcha teksturalar bitta atlasga yig'iladi, shuning uchun har biri bitta chizishda chiziladi.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import asos
import build_characters as bc
import build_village as v
import kiyim
from build_village import PI, blob, box, lathe, tube

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PACKS = os.path.join(ROOT, "yuklangan")
TEX = os.path.join(ROOT, "models", "textures")
OUT = os.path.join(ROOT, "models", "glb")
SHOTS = os.environ.get("RASM", "")
ATLAS = 1024


# ---------------------------------------------------------------- manbalar
class Look:
    """Bitta qismning ko'rinishi: rasm (yoki tekis rang), rang ko'paytmasi, gadir-budurlik va metall."""

    def __init__(self, image=None, tint=(255, 255, 255), rough=0.9, metal=0.0, size=256, tile=None):
        self.image, self.tint, self.rough, self.metal, self.size, self.tile = image, tint, rough, metal, size, tile


def pack_dir(kind, name):
    return os.path.join(PACKS, *kind.split("/"), name)


_pixels = {}


def pixels(path):
    """Rasm: (balandlik, eni, 3), pastdan tepaga (UV bilan bir xil yo'nalishda). Tayyor massiv ham bo'ladi."""
    if isinstance(path, np.ndarray):
        return path
    if path not in _pixels:
        img = bpy.data.images.load(path, check_existing=True)
        w, h = img.size
        buf = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(buf)
        _pixels[path] = buf.reshape(h, w, 4)[:, :, :3].copy()
    return _pixels[path]


def resize(a, w, h):
    """Kichraytirish: avval butun karrali o'rtacha, keyin ikki chiziqli."""
    ky, kx = max(1, a.shape[0] // h), max(1, a.shape[1] // w)
    if ky > 1 or kx > 1:
        a = a[: a.shape[0] // ky * ky, : a.shape[1] // kx * kx]
        a = a.reshape(a.shape[0] // ky, ky, a.shape[1] // kx, kx, 3).mean(axis=(1, 3))
    y = np.clip((np.arange(h) + 0.5) * a.shape[0] / h - 0.5, 0, a.shape[0] - 1)
    x = np.clip((np.arange(w) + 0.5) * a.shape[1] / w - 0.5, 0, a.shape[1] - 1)
    y0, x0 = y.astype(int), x.astype(int)
    y1, x1 = np.minimum(y0 + 1, a.shape[0] - 1), np.minimum(x0 + 1, a.shape[1] - 1)
    fy, fx = (y - y0)[:, None, None], (x - x0)[None, :, None]
    top = a[y0][:, x0] * (1 - fx) + a[y0][:, x1] * fx
    bottom = a[y1][:, x0] * (1 - fx) + a[y1][:, x1] * fx
    return top * (1 - fy) + bottom * fy


# ---------------------------------------------------------------- mesh yordamchilari
def link(name, me):
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def mesh_uv(name, points, faces, uvs):
    """faces: nuqta raqamlari; uvs: har yuz uchun [(u, v), ...]."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(points, [], faces)
    layer = me.uv_layers.new(name="UVMap")
    li = 0
    for poly, face_uv in zip(me.polygons, uvs):
        for k, loop in enumerate(poly.loop_indices):
            layer.data[loop].uv = face_uv[k]
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return link(name, me)


def rigid(ob, bone):
    ob.vertex_groups.clear()
    ob.vertex_groups.new(name=bone).add(range(len(ob.data.vertices)), 1.0, "REPLACE")
    return ob


def weigh(ob, weights):
    ob.vertex_groups.clear()
    groups = {}
    for vert, w in zip(ob.data.vertices, weights):
        total = sum(w.values()) or 1.0
        for bone, value in w.items():
            if value / total > 0.01:
                group = groups.get(bone) or groups.setdefault(bone, ob.vertex_groups.new(name=bone))
                group.add([vert.index], value / total, "REPLACE")
    return ob


def thin(ob, limit):
    """Uchburchaklar soni limit'dan oshsa soddalashtiradi."""
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris <= limit:
        return ob
    mod = ob.modifiers.new("yengil", "DECIMATE")
    mod.ratio = limit / tris
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return ob


# ---------------------------------------------------------------- MakeHuman kiyimi (.mhclo)
def read_obj(path):
    verts, uvs, faces = [], [], []
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.split()
            if not p:
                continue
            if p[0] == "v":
                verts.append(Vector(map(float, p[1:4])))
            elif p[0] == "vt":
                uvs.append((float(p[1]), float(p[2])))
            elif p[0] == "f":
                corners = [x.split("/") for x in p[1:]]
                faces.append(([int(c[0]) - 1 for c in corners], [int(c[1]) - 1 if len(c) > 1 and c[1] else 0 for c in corners]))
    return verts, uvs, faces


def read_mhclo(folder):
    name = next(f for f in os.listdir(folder) if f.endswith(".mhclo"))
    obj, scales, fit, reading = None, {}, [], False
    with open(os.path.join(folder, name), encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.split()
            if not p or p[0].startswith("#"):
                continue
            if reading:
                if len(p) == 1 and p[0].isdigit():
                    fit.append(((int(p[0]),) * 3, (1.0, 0.0, 0.0), (0.0, 0.0, 0.0)))
                elif len(p) >= 9:
                    fit.append((tuple(map(int, p[:3])), tuple(map(float, p[3:6])), tuple(map(float, p[6:9]))))
                else:
                    reading = False
            elif p[0] == "obj_file":
                obj = p[1]
            elif p[0] in ("x_scale", "y_scale", "z_scale"):
                scales[p[0][0]] = (int(p[1]), int(p[2]), float(p[3]))
            elif p[0] == "verts":
                reading = True
    return read_obj(os.path.join(folder, obj)), scales, fit


def garment(form, folder, name):
    """Kiyimni tana asosiga kiydirib, o'yin turishiga o'tkazadi va suyaklarga bog'laydi."""
    (verts, uvs, faces), scales, fit = read_mhclo(folder)
    body = form.body
    raw = body.raw
    # asosdagi mashtab: kiyim chetlanishlari shu tananing o'lchamiga qarab cho'ziladi
    size = [abs(raw[scales[k][0]][i] - raw[scales[k][1]][i]) / scales[k][2] if k in scales else 1.0 for i, k in enumerate("xyz")]
    origin = body.points[0] - Vector((raw[0].x * 0.1, -raw[0].z * 0.1, raw[0].y * 0.1))
    points, weights = [], []
    for ids, bary, off in fit[: len(verts)]:
        p = sum((raw[i] * w for i, w in zip(ids, bary)), Vector()) + Vector((off[0] * size[0], off[1] * size[1], off[2] * size[2]))
        rest = origin + Vector((p.x * 0.1, -p.z * 0.1, p.y * 0.1))
        mix = {}
        for i, w in zip(ids, bary):
            for bone, value in form.weights[i].items():
                mix[bone] = mix.get(bone, 0.0) + value * max(0.0, w)
        if not mix:
            mix = {"hips": 1.0}
        points.append(form.pose(rest, mix))
        weights.append(mix)
    ob = mesh_uv(name, points, [f[0] for f in faces], [[uvs[i] if uvs else (0, 0) for i in f[1]] for f in faces])
    return weigh(ob, weights)


def hang(ob, waist):
    """Uzun etak: beldan pastdagi uchlar ikki oyoqqa ergashadi (kiyim.sway kabi)."""
    for vert in ob.data.vertices:
        x, z = vert.co.x, vert.co.z
        if z > waist or abs(x) > 0.3:
            continue
        legs = max(0.0, min(1.0, (waist - z) / 0.3)) * 0.9
        left = max(0.0, min(1.0, 0.5 + x / 0.16))
        low = kiyim.smooth01(0.6, 0.38, z) * 0.55
        wanted = {"hips": 1 - legs, "thighL": legs * left * (1 - low), "thighR": legs * (1 - left) * (1 - low),
                  "shinL": legs * left * low, "shinR": legs * (1 - left) * low}
        for g in [g.group for g in vert.groups]:
            ob.vertex_groups[g].remove([vert.index])
        for bone, value in wanted.items():
            if value > 0.01:
                (ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)).add([vert.index], value, "REPLACE")
    return ob


# ---------------------------------------------------------------- bosh va qo'llar (teri teksturasi bilan)
def base_uv():
    uvs, faces = [], []
    with open(os.path.join(asos.DIR, "base.obj"), encoding="utf-8") as f:
        for line in f:
            p = line.split()
            if p and p[0] == "vt":
                uvs.append((float(p[1]), float(p[2])))
            elif p and p[0] == "f":
                faces.append([int(x.split("/")[1]) - 1 for x in p[1:]])
    return uvs, faces


def skin_part(form, name, pick, shape=None):
    """Tana asosidan tanlangan yuzalar. pick(yuz, markaz) -> olinadimi; shape(nuqta) -> joyini tuzatish."""
    uvs, face_uv = base_uv()
    order, faces, out_uv = {}, [], []
    for number, (group, face) in enumerate(form.body.faces):
        if group != "body":
            continue
        centre = sum((form.points[i] for i in face), Vector()) / len(face)
        if not pick(face, centre):
            continue
        faces.append([order.setdefault(i, len(order)) for i in face])
        out_uv.append([uvs[i] for i in face_uv[number]])
    points = [form.points[i].copy() for i in order]
    if shape:
        points = [shape(p) for p in points]
    ob = mesh_uv(name, points, faces, out_uv)
    return weigh(ob, [form.weights[i] for i in order])


def head(form):
    def pick(face, c):
        return not (c.z < asos.NECK_CUT or (c.z < 1.545 and math.hypot(c.x, c.y - 0.012) > 0.062))

    def neck(p):  # bo'yin tubi yoqa ichida tugaydi
        x, y = p.x, p.y - 0.012
        r = math.hypot(x, y)
        if (p.z < 1.545 or (p.z < 1.572 and y > -0.04)) and r > 0.061:
            p.x, p.y = x * 0.061 / r, 0.012 + y * 0.061 / r
        return p

    ob = skin_part(form, "bosh", pick, neck)
    ob.vertex_groups.clear()
    return bc.neck_weights(ob)


CURL = 0.026  # musht ichidagi dasta radiusi


def knuckles(form, side):
    """Panja o'qlari: bo'g'imlar o'rtasi k, barmoq yo'nalishi d, bosh barmoq tomoni a, kaft normali n."""
    low, bone = side.lower(), {"hand" + side: 1.0}
    at = lambda name: form.pose(form.body.joint(f"{low}-{name}"), bone)
    index, little = at("finger-2-1"), at("finger-5-1")
    k = (index + little) / 2
    d = (at("finger-3-4") - at("finger-3-1")).normalized()
    a = (index - little) - d * (index - little).dot(d)
    spread = a.length / 2
    a.normalize()
    n = d.cross(a).normalized()
    if (at("finger-1-3") - k).dot(n) < 0:
        n.negate()
    return k, d, a, n, spread


def curl(ob, form, side):
    """Barmoqlarni dasta atrofiga bukadi (bosh barmoq o'z joyida qoladi)."""
    k, d, a, n, spread = knuckles(form, side)
    for vert in ob.data.vertices:
        rel = vert.co - k
        s, c, h = rel.dot(d), rel.dot(a), rel.dot(n)
        if s <= 0 or c > spread + 0.014:
            continue
        theta = min(1.35 * PI, s / CURL)
        over = s - theta * CURL
        r = CURL - h
        vert.co = (k + a * c + d * (r * math.sin(theta) + over * math.cos(theta))
                   + n * (CURL - r * math.cos(theta) + over * math.sin(theta)))
    return ob


def hand(form, side):
    sign = 1 if side == "L" else -1
    wrist = Vector((kiyim.WRIST[0] * sign, *kiyim.WRIST[1:]))
    ob = skin_part(form, "panja" + side, lambda f, c: c.x * sign > 0.2 and c.z < wrist.z + 0.035 and c.z > 0.6)
    return rigid(curl(ob, form, side), "hand" + side)


def eyes(body):
    parts = []
    colors = ((214, 204, 196), (70, 42, 26), (18, 12, 10))
    for ob in body.eyes():
        if ob.name.startswith("nur"):
            bpy.data.objects.remove(ob)
            continue
        index = [p.material_index for p in ob.data.polygons]
        for k, color in enumerate(colors):
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if index[f.index] != k], context="FACES")
            me = bpy.data.meshes.new("koz")
            bm.to_mesh(me)
            bm.free()
            piece = link("koz", me)
            rigid(piece, "head")
            parts.append((piece, Look(tint=color, rough=0.25, size=8)))
        bpy.data.objects.remove(ob)
    return parts


# ---------------------------------------------------------------- o'zimiz yasaydigan narsalar
def beard(body, color, length):
    """Soqol (length > 0) va mo'ylov: ingichka tolalar."""
    rnd = random.Random(31)
    mouth = body.mouth()
    strands = []
    for i in range(int(2600 * length)):
        x = rnd.uniform(-0.062, 0.062)
        edge = (x / 0.062) ** 2
        # iyak va jag': o'rtada lab ostidan, chetda yuqoriroqdan
        top, bottom = mouth - 0.013 + 0.05 * edge ** 2, mouth - 0.052 + 0.03 * edge
        if bottom > top:
            continue
        z = rnd.uniform(bottom, top)
        base = body.front(x, z, 0.0006)
        out = body.front(x * 1.01, z - 0.006, 0.004 + 0.006 * length * rnd.random())
        tip = out + Vector((0, -0.001, -0.008 - 0.03 * length * rnd.random() * (1 - edge)))
        strands.append((base, tip, 0.0034))
    obs = [asos._strands("soqol", strands)] if strands else []
    obs.append(body.moustache())
    for ob in obs:
        rigid(ob, "head")
    return [(ob, Look(tint=color, rough=0.85, size=8)) for ob in obs]


def salla(color):
    """Bosh atrofiga bir necha qavat o'ralgan mato."""
    random.seed(7)
    parts = []
    cap = blob(0.089, (0, 0.012, 1.772), (1.0, 1.12, 0.62), rough=0.05, sub=2)
    parts.append(rigid(cap, "head"))
    for k in range(5):
        z = 1.738 + k * 0.011
        tilt, phase = (0.012 if k % 2 else -0.012), k * 1.3
        ring = []
        for i in range(41):
            a = 2 * PI * i / 40
            p = bc.head_point(a, min(1.79, 1.752 + k * 0.006), False, 0.008 + 0.0012 * k, detail=False)
            ring.append(Vector((p.x, p.y, z + tilt * math.sin(a + phase) + 0.004 * math.sin(3 * a))))
        parts.append(rigid(tube(ring, 0.0125 - k * 0.0008, 7, caps=False), "head"))
    end = tube([(0.045, 0.105, 1.76), (0.055, 0.125, 1.68), (0.06, 0.118, 1.58)], [0.022, 0.026, 0.012], 6)
    parts.append(rigid(end, "head"))
    return [(ob, Look(os.path.join(TEX, "mato_color.jpg"), color, 0.95, size=128, tile=0.3)) for ob in parts]


def sword(form, long=True):
    """O'ng qo'ldagi qilich (yoki xanjar): tig'i oldinga, sal yuqoriga qaragan."""
    k, _, a, n, _ = knuckles(form, "R")
    grip = k + n * CURL
    along = a.normalized()
    side = along.cross(Vector((0, 0, 1))).normalized()
    up = along.cross(side).normalized()
    length, wide = (0.74, 0.028) if long else (0.34, 0.022)

    def at(t, a=0.0, b=0.0):
        return grip + along * t + up * a + side * b

    blade_pts = [at(0.085, wide), at(0.085, 0, 0.006), at(0.085, -wide), at(0.085, 0, -0.006),
                 at(length * 0.82, wide * 0.85), at(length * 0.82, 0, 0.005), at(length * 0.82, -wide * 0.85), at(length * 0.82, 0, -0.005),
                 at(length)]
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 8), (5, 6, 8), (6, 7, 8), (7, 4, 8), (0, 3, 2, 1)]
    me = bpy.data.meshes.new("tig")
    me.from_pydata(blade_pts, [], faces)
    blade = link("tig", me)
    guard = tube([at(0.07, 0.085 if long else 0.045), at(0.07, -(0.085 if long else 0.045))], 0.012, 8)
    handle = tube([at(-0.07), at(0.07)], 0.016, 8)
    pommel = blob(0.026, at(-0.085), rough=0, sub=2)
    out = [(blade, Look(tint=(188, 192, 198), rough=0.28, metal=0.85, size=8))]
    out += [(ob, Look(tint=(120, 108, 92), rough=0.45, metal=0.7, size=8)) for ob in (guard, pommel)]
    out.append((handle, Look(tint=(74, 46, 30), rough=0.7, size=8)))
    for ob, _ in out:
        rigid(ob, "handR")
    return out


def mail():
    """Zanjir to'r rasmi: bir-biriga kirgan halqalar."""
    size, cell = 96, 12
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    out = np.zeros((size, size), dtype=np.float32)
    for dx, dy, light in ((0, 0, 1.0), (cell / 2, cell / 2, 0.72)):
        ux = (x + dx) % cell - cell / 2
        uy = (y + dy) % cell - cell / 2
        ring = np.clip(1.0 - np.abs(np.hypot(ux, uy) - cell * 0.36) / 1.3, 0, 1)
        out = np.maximum(out, ring * light * (0.75 + 0.25 * np.clip(uy / cell + 0.5, 0, 1)))
    return np.repeat((0.14 + 0.62 * out)[:, :, None], 3, axis=2)


def dubulga(color):
    """Uchli temir dubulg'a: gardish, burunlik va yelkaga tushgan zanjir to'r."""
    cy, z = 0.004, 1.752

    def width(th):
        p = bc.head_point(th, 1.757, False, 0.0, detail=False)
        return math.hypot(p.x, p.y - cy)

    rx = max(width(PI / 2), width(-PI / 2)) + 0.008
    front, back = width(0.0) + 0.008, width(PI) + 0.008
    ry, mid = (front + back) / 2, cy + (back - front) / 2
    dome = lathe([(1.0, 0.0), (0.985, 0.022), (0.9, 0.048), (0.68, 0.074), (0.38, 0.096), (0.13, 0.11), (0.07, 0.128), (0.085, 0.138), (0.0, 0.162)], seg=32)
    dome.data.transform(Matrix.Translation((0, mid, z)) @ Matrix.Diagonal((rx, ry, 1.0, 1.0)))

    def rim(a, lift, height):
        return Vector(((rx + lift) * math.sin(a), mid - (ry + lift) * math.cos(a), height))

    band = tube([rim(2 * PI * i / 40, 0.002, z + 0.006) for i in range(41)], 0.0085, 6, caps=False)
    nose = bc.BODY.front(0.0, 1.69, 0.008)
    nasal = tube([Vector((0, mid - ry - 0.006, z + 0.012)), Vector((0, nose.y - 0.002, 1.722)), Vector((0, nose.y - 0.008, 1.683))], [0.011, 0.009, 0.007], 6)
    crest = [tube([rim(a, 0.0, z), Vector((rx * 0.68 * math.sin(a), mid - ry * 0.68 * math.cos(a), z + 0.076)), Vector((0, mid, z + 0.124))], [0.005, 0.0042, 0.003], 5) for a in (0, PI / 2, PI, -PI / 2)]
    rows = []
    for j, (lift, height) in enumerate(((0.002, z), (0.012, 1.69), (0.026, 1.62), (0.055, 1.555), (0.085, 1.515))):
        row = []
        for i in range(29):
            a = math.radians(58) + (2 * PI - math.radians(116)) * i / 28
            wave = 0.006 * math.sin(i * 1.7) * j / 4
            row.append(rim(a, lift + wave, height - 0.012 * abs(math.sin(a)) * (j == 4)))
        rows.append(row)
    veil = kiyim._strip("tor", rows)
    iron = os.path.join(TEX, "temir_color.jpg")
    out = [(dome, Look(iron, color, 0.38, 0.8, size=200, tile=0.4))]
    out += [(ob, Look(tint=(176, 148, 92), rough=0.35, metal=0.85, size=8)) for ob in [band, nasal] + crest]
    for ob, _ in out:
        rigid(ob, "head")
    weigh(veil, [({"head": 1.0} if vert.co.z > 1.66 else {"neck": 1.0} if vert.co.z > 1.57 else {"chest": 1.0}) for vert in veil.data.vertices])
    out.append((veil, Look(mail(), (206, 208, 214), 0.45, 0.7, size=192, tile=0.09)))
    return out


def shield(color):
    """Chap bilakdagi dumaloq qalqon: taxta, temir gardish va o'rtadagi qubba."""
    centre = Vector((0.385, -0.03, 1.02))
    disc = lathe([(0.0, 0.028), (0.1, 0.024), (0.2, 0.012), (0.265, -0.006), (0.262, -0.022), (0.0, -0.004)], seg=28)
    disc.data.transform(Matrix.Rotation(math.radians(90), 4, "Y"))
    disc.data.transform(Matrix.Translation(centre))
    ring = [centre + Vector((-0.012, 0.265 * math.cos(2 * PI * i / 32), 0.265 * math.sin(2 * PI * i / 32))) for i in range(33)]
    rim = tube(ring, 0.015, 6, caps=False)
    boss = blob(0.068, centre + Vector((0.026, 0, 0)), (0.62, 1, 1), rough=0, sub=2)
    out = [(disc, Look(os.path.join(TEX, "taxta_color.jpg"), color, 0.8, size=256, tile=0.7))]
    out += [(ob, Look(os.path.join(TEX, "temir_color.jpg"), (168, 168, 172), 0.45, 0.75, size=128, tile=0.5)) for ob in (rim, boss)]
    for k in range(8):
        a = 2 * PI * k / 8
        stud = blob(0.014, centre + Vector((0.018, 0.195 * math.cos(a), 0.195 * math.sin(a))), rough=0, sub=1)
        out.append((stud, Look(tint=(150, 128, 92), rough=0.4, metal=0.8, size=8)))
    for ob, _ in out:
        rigid(ob, "forearmL")
    return out


def chopon(form, color, trim):
    """Uzun chopon (oldi ochiq), jiyak va belbog' - o'yindagi qishloqi choponi usulida."""
    opening = lambda z: 0.014 + bc.wedge(z) * 1.25
    over = bc.top_garment(form, "chopon_tepa", False, 0.012, opening)
    skirt, edges = kiyim.skirt(form, 1.085, 0.5, 0.045, 0.08, True, folds=1.1)
    skirt = kiyim.sway(skirt)
    collar, inner = kiyim.collar(over, False, 0.018)
    cloth = [over, skirt, collar]
    jiyak = [kiyim.follow(tube(inner, 0.0048, 6, caps=False), over)]
    jiyak += [kiyim.ribbon(over, lambda z, s=s: s * opening(z), 1.06, 1.47, s * 0.002, s * 0.03) for s in (-1, 1)]
    jiyak += [kiyim.sway(tube(edge, 0.009, 6)) for edge in edges]
    belt = bc.sash(form)
    for ob in belt:
        rigid(ob, "hips")
    shirt = bc.top_garment(form, "koylak", False)  # chopon ostidagi ko'ylak
    mato = os.path.join(TEX, "mato_color.jpg")
    out = [(thin(ob, n), Look(mato, color, 0.92, size=256, tile=0.45)) for ob, n in zip(cloth, (2600, 1300, 400))]
    out.append((thin(shirt, 900), Look(mato, (232, 224, 206), 0.92, size=128, tile=0.45)))
    out += [(thin(ob, 220), Look(tint=trim, rough=0.8, size=8)) for ob in jiyak]
    out += [(thin(ob, 260), Look(mato, (150, 40, 34), 0.9, size=64, tile=0.3)) for ob in belt]
    return out


# ---------------------------------------------------------------- atlas
def box_uv(ob, tile):
    """UV yo'q qismni quti usulida yoyadi; qaytaradi: (u, v) necha marta takrorlanadi."""
    me = ob.data
    layer = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap")
    co = [vert.co for vert in me.vertices]
    span = max(max(c[i] for c in co) - min(c[i] for c in co) for i in range(3)) or 1.0
    low = [min(c[i] for c in co) for i in range(3)]
    for poly in me.polygons:
        n = poly.normal
        a = max(range(3), key=lambda i: abs(n[i]))
        u, w = ((1, 2), (0, 2), (0, 1))[a]
        for li in poly.loop_indices:
            p = co[me.loops[li].vertex_index]
            layer.data[li].uv = ((p[u] - low[u]) / span, (p[w] - low[w]) / span)
    return max(1.0, span / tile)


def region(ob, look):
    """Qismning teksturadagi bo'lagi: (piksellar, uv -> bo'lak ichidagi ulush)."""
    me = ob.data
    if look.image is None:
        data = np.empty((look.size, look.size, 3), dtype=np.float32)
        data[:] = np.array(look.tint, dtype=np.float32) / 255
        layer = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap")
        for item in layer.data:
            item.uv = (0.5, 0.5)
        return data, None
    tint = np.array(look.tint, dtype=np.float32) / 255
    image = pixels(look.image)
    if look.tile:
        repeat = box_uv(ob, look.tile)
        small = resize(image, max(8, int(look.size / repeat)), max(8, int(look.size / repeat)))
        reps = int(math.ceil(repeat))
        data = np.tile(small, (reps, reps, 1))
        side = max(8, int(round(small.shape[0] * repeat)))
        return data[:side, :side] * tint, lambda u, w: (u, w)
    uv = np.array([item.uv[:] for item in me.uv_layers["UVMap"].data])
    uv = uv - np.floor(uv.min(axis=0) + 1e-6)  # butun birlikka siljigan yoyilma qaytariladi
    H, W = image.shape[:2]
    x0, y0 = np.maximum(np.floor(uv.min(axis=0) * (W, H)).astype(int) - 3, 0)
    x1, y1 = np.minimum(np.ceil(uv.max(axis=0) * (W, H)).astype(int) + 3, (W, H))
    crop = image[y0:y1, x0:x1]
    k = look.size / max(crop.shape[0], crop.shape[1])
    data = resize(crop, max(8, int(crop.shape[1] * k)), max(8, int(crop.shape[0] * k))) * tint
    for item, value in zip(me.uv_layers["UVMap"].data, uv):
        item.uv = tuple(value)
    return data, lambda u, w: ((u * W - x0) / (x1 - x0), (w * H - y0) / (y1 - y0))


def pack(sizes, pad):
    """Bo'laklarni eng past bo'sh joyga teradi. Qaytaradi: {raqam: (x, y)}, band balandlik."""
    skyline = np.zeros(ATLAS, dtype=np.int32)
    places, used = {}, 0
    for i in sorted(range(len(sizes)), key=lambda i: (-sizes[i][0], -sizes[i][1])):
        h, w = sizes[i][0] + 2 * pad, sizes[i][1] + 2 * pad
        x = min(range(0, ATLAS - w + 1, 4), key=lambda x: (skyline[x:x + w].max(), x))
        y = int(skyline[x:x + w].max())
        places[i] = (x + pad, y + pad)
        skyline[x:x + w] = y + h
        used = max(used, y + h)
    return places, used


def atlas(name, parts):
    """parts: [(obyekt, Look)] -> bitta material. UV lar atlasga ko'chiriladi."""
    pieces, seen = [], {}
    for ob, look in parts:
        key = None if look.image is not None else (look.tint, look.rough, look.metal)
        if key in seen:  # bir xil tekis rang bitta katakni ishlatadi
            for item in (ob.data.uv_layers.get("UVMap") or ob.data.uv_layers.new(name="UVMap")).data:
                item.uv = (0.5, 0.5)
            pieces[seen[key]][0].append(ob)
            continue
        data, mapping = region(ob, look)
        if key:
            seen[key] = len(pieces)
        pieces.append(([ob], data, mapping, look))
    pad = 4
    while True:
        places, used = pack([p[1].shape[:2] for p in pieces], pad)
        if used <= ATLAS:
            break
        # sig'masa hamma bo'lak biroz kichrayadi
        pieces = [(obs, resize(data, max(8, int(data.shape[1] * 0.93)), max(8, int(data.shape[0] * 0.93))) if data.shape[0] > 16 else data, mapping, look)
                  for obs, data, mapping, look in pieces]
    color = np.full((ATLAS, ATLAS, 4), 1.0, dtype=np.float32)
    orm = np.full((ATLAS, ATLAS, 4), 1.0, dtype=np.float32)
    for i, (obs, data, mapping, look) in enumerate(pieces):
        px, py = places[i]
        h, w = data.shape[:2]
        wide = np.pad(data, ((pad, pad), (pad, pad), (0, 0)), mode="edge")
        color[py - pad:py + h + pad, px - pad:px + w + pad, :3] = np.clip(wide, 0, 1)
        orm[py - pad:py + h + pad, px - pad:px + w + pad, :3] = (1.0, look.rough, look.metal)
        for ob in obs:
            for item in ob.data.uv_layers["UVMap"].data:
                u, t = mapping(*item.uv) if mapping else (0.5, 0.5)
                item.uv = ((px + u * w) / ATLAS, (py + t * h) / ATLAS)

    def image(suffix, data, space, size):
        img = bpy.data.images.new(f"{name}_{suffix}", size, size, alpha=True)
        img.colorspace_settings.name = space
        if size != ATLAS:
            data = data[:: ATLAS // size, :: ATLAS // size]
        img.pixels.foreach_set(data.ravel().astype(np.float32))
        img.pack()
        return img

    m = bpy.data.materials.new("jangchi_" + name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    base = nodes.new("ShaderNodeTexImage")
    base.image = image("rang", color, "sRGB", ATLAS)
    links.new(base.outputs["Color"], bsdf.inputs["Base Color"])
    packed = nodes.new("ShaderNodeTexImage")
    packed.image = image("orm", orm, "Non-Color", 256)
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(packed.outputs["Color"], split.inputs["Color"])
    links.new(split.outputs["Green"], bsdf.inputs["Roughness"])
    links.new(split.outputs["Blue"], bsdf.inputs["Metallic"])
    for ob, _ in parts:
        ob.data.materials.clear()
        ob.data.materials.append(m)
        for poly in ob.data.polygons:
            poly.material_index = 0
    return used


# ---------------------------------------------------------------- jangchilar
def clothing(form, folder, look, limit=2600, long_from=None, grow=0.0):
    ob = garment(form, folder, os.path.basename(folder))
    if grow:
        ob.data.update()
        for vert, n in [(vert, vert.normal.copy()) for vert in ob.data.vertices]:
            vert.co += n * grow
    if long_from:
        hang(ob, long_from)
    return (thin(ob, limit), look)


def image_in(folder, name=None):
    if name:
        return os.path.join(folder, name)
    for f in os.listdir(folder):
        if f.endswith(".mhmat"):
            with open(os.path.join(folder, f), encoding="utf-8", errors="replace") as fh:
                for line in fh:
                    p = line.split()
                    if p and p[0] == "diffuseTexture":
                        return os.path.join(folder, p[1])
    raise RuntimeError("rasm topilmadi: " + folder)


def wear(form, kind, name, tint=(255, 255, 255), size=256, rough=0.9, metal=0.0, limit=2600, **kw):
    folder = pack_dir(kind, name)
    return clothing(form, folder, Look(image_in(folder), tint, rough, metal, size), limit, **kw)


SUITS, SKINS = "suits02/clothes", "skins02/skins"
TUNIC, PANTS, BOOTS = "rehmanpolanski_viking_tunic", "rehmanpolanski_viking_pants", "rehmanpolanski_viking_boots"

WARRIORS = {
    # sizning tomon
    "navkar": {"beard": ((44, 32, 26), 0.35), "skin": ("jartur69_middleage_slavic_male_with_genitals_and_beard", (226, 196, 170)), "tunic": (255, 250, 240), "pants": (210, 190, 165), "helmet": (215, 212, 205), "sword": True, "shield": (176, 120, 84)},
    "sipoh": {"beard": ((30, 24, 20), 0.6), "skin": ("toigo_light_skin_male_bronze", (232, 204, 180)), "chopon": ((48, 78, 132), (214, 166, 60)), "pants": (110, 100, 96), "salla": (245, 240, 228), "sword": True, "shield": (120, 150, 170)},
    "yigit": {"skin": ("onlytheghosts_old_eurasian_male", (228, 196, 168)), "chopon": ((62, 112, 74), (200, 160, 72)), "pants": (150, 128, 104), "salla": (222, 208, 178), "sword": False},
    # o'g'rilar
    "qaroqchi": {"beard": ((112, 104, 98), 1.0), "skin": ("jartur69_old_slavic_male_with_genitals_and_beard", (206, 172, 148)), "robe": (150, 134, 122), "hood": (140, 124, 112), "sword": False},
    "kallakesar": {"beard": ((52, 36, 26), 0.8), "skin": ("mindfront_aksel_skin", (206, 170, 144)), "tunic": (122, 100, 84), "pants": (96, 82, 70), "hood": (105, 92, 84), "sword": True},
    # xon va dushman lashkari
    "xon": {"beard": ((150, 146, 140), 0.9), "skin": ("jartur69_middleage_slavic_male_with_genitals_and_beard", (224, 192, 168)), "chopon": ((138, 28, 40), (232, 180, 62)), "pants": (60, 44, 70), "salla": (252, 248, 238), "sword": None},
    "lashkar": {"beard": ((34, 26, 22), 0.7), "skin": ("toigo_light_skin_male_bronze", (214, 180, 158)), "tunic": (158, 44, 34), "pants": (66, 54, 50), "helmet": (120, 112, 104), "sword": True, "shield": (134, 36, 28)},
    "ataman": {"beard": ((24, 20, 18), 1.0), "skin": ("jartur69_middleage_slavic_male_with_genitals_and_beard", (188, 150, 126)), "tunic": (150, 82, 66), "pants": (70, 62, 58), "helmet": (110, 102, 94), "sword": True, "shield": (92, 62, 48)},
}


def bones():
    out = {
        "root": (None, (0, 0, 0), (0, 0, 0.2)), "hips": ("root", (0, 0, 0.96), (0, 0, 1.1)), "spine": ("hips", (0, 0, 1.1), (0, 0, 1.28)),
        "chest": ("spine", (0, 0, 1.28), (0, 0, 1.5)), "neck": ("chest", (0, 0, 1.5), (0, 0, 1.6)), "head": ("neck", (0, 0, 1.6), (0, 0, 1.82)),
    }
    for side, s in (("L", 1), ("R", -1)):
        out["upperarm" + side] = ("chest", (s * 0.225, 0, 1.44), (s * 0.29, 0.005, 1.16))
        out["forearm" + side] = ("upperarm" + side, (s * 0.29, 0.005, 1.16), (s * 0.325, -0.02, 0.9))
        out["hand" + side] = ("forearm" + side, (s * 0.315, -0.02, 0.9), (s * 0.33, -0.03, 0.76))
        out["thigh" + side] = ("hips", (s * 0.1, 0, 0.95), (s * 0.11, -0.012, 0.52))
        out["shin" + side] = ("thigh" + side, (s * 0.11, -0.012, 0.52), (s * 0.11, 0.012, 0.1))
        out["foot" + side] = ("shin" + side, (s * 0.11, 0.012, 0.1), (s * 0.11, -0.15, 0.04))
    return out


def build(name, spec, cam):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _pixels.clear()
    cam = v.setup_render()
    body = asos.Body(False)
    bc.BODY = body
    form = kiyim.Form(body)
    bc.yuz(False)  # bosh sirti (salla shu sirtga qarab o'raladi)
    for ob in list(bpy.context.scene.collection.objects):
        if ob.type == "MESH":
            bpy.data.objects.remove(ob)

    skin_name, skin_tint = spec["skin"]
    skin_image = image_in(pack_dir(SKINS, skin_name))
    parts = [(thin(head(form), 2600), Look(skin_image, skin_tint, 0.62, size=512))]
    parts += [(thin(hand(form, side), 700), Look(skin_image, skin_tint, 0.62, size=160)) for side in ("L", "R")]
    parts += eyes(body)
    if "beard" in spec:
        parts += beard(body, *spec["beard"])

    if "pants" in spec:
        parts.append(wear(form, SUITS, PANTS, spec["pants"], 256, limit=1400))
    parts.append(wear(form, SUITS, BOOTS, (235, 225, 215), 256, 0.75, limit=1600, grow=0.004))
    if "tunic" in spec:
        parts.append(wear(form, SUITS, TUNIC, spec["tunic"], 512, 0.6, 0.25, limit=3400, long_from=1.0))
    if "robe" in spec:
        folder = pack_dir(SUITS, "donitz_monk_robe")
        parts.append(clothing(form, folder, Look(image_in(folder, "robe_brown__diffuse.png"), spec["robe"], 0.95, size=512), 3600, long_from=1.0))
    if "chopon" in spec:
        parts += chopon(form, *spec["chopon"])
    if "hood" in spec:
        folder = pack_dir(SUITS, "donitz_monk_robe_hood")
        parts.append(clothing(form, folder, Look(image_in(folder, "robe_brown__diffuse.png"), spec["hood"], 0.95, size=256), 1600))
    if "helmet" in spec:
        parts += dubulga(spec["helmet"])
    if "salla" in spec:
        parts += salla(spec["salla"])
    if spec["sword"] is not None:  # None: qurolsiz (xon)
        parts += sword(form, spec["sword"])
    if "shield" in spec:
        parts += shield(spec["shield"])

    used = atlas(name, parts)
    obs = [ob for ob, _ in parts]
    for ob in obs:
        ob.data.polygons.foreach_set("use_smooth", [True] * len(ob.data.polygons))
        if ob.data.uv_layers.get("UVMap") is None:
            raise RuntimeError("UV yo'q: " + ob.name)
    mesh = v.join(obs, name + "_mesh")
    arm = bc.make_armature(name, bones())
    mesh.parent = arm
    mesh.modifiers.new("skelet", "ARMATURE").object = arm
    if SHOTS:
        v.shoot(cam, [mesh], os.path.join(SHOTS, name + ".png"), (0.45, -1.0, 0.12))
        v.shoot(cam, [mesh], os.path.join(SHOTS, name + "_orqa.png"), (-0.6, 1.0, 0.2))
        for tag, at, far in (("_yuz", (0, 0, 1.69), 1.5),):
            d = Vector((0.35, -1.0, 0.1)).normalized()
            cam.location = Vector(at) + d * far
            cam.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
            bpy.context.scene.render.filepath = os.path.join(SHOTS, name + tag + ".png")
            bpy.ops.render.render(write_still=True)
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    path = os.path.join(OUT, "j_" + name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_materials="EXPORT", export_image_format="JPEG",
                              export_jpeg_quality=86, export_yup=True, export_skins=True, export_animations=False)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f"ASSET {name}: {tris} uchburchak, atlas {used}px, {os.path.getsize(path) / 1e6:.2f} MB", flush=True)


def main():
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name, spec in WARRIORS.items():
        if not only or name in only:
            build(name, spec, None)


if __name__ == "__main__":
    main()
