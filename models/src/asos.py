"""Haqiqiy odam shaklidagi bosh va qo'llar.

Asos: MakeHuman / MPFB basemesh va irq shakllari (CC0, models/src/asos/LITSENZIYA.txt).
O'lchami va joyi o'yin skeletiga moslanadi: ko'z balandligi 1.70 m.
"""
import gzip
import json
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from build_village import tube
from materials import M

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "asos")
EYE_Z, EYE_Y = 1.700, -0.072
NECK_CUT = 1.5


def _read():
    verts, faces = [], []
    group = None
    with open(os.path.join(DIR, "base.obj"), encoding="utf-8") as f:
        for line in f:
            p = line.split()
            if not p:
                continue
            if p[0] == "v":
                verts.append(Vector(map(float, p[1:4])))
            elif p[0] == "g":
                group = p[1]
            elif p[0] == "f":
                faces.append((group, [int(x.split("/")[0]) - 1 for x in p[1:]]))
    return verts, faces


def _target(verts, name, weight):
    with gzip.open(os.path.join(DIR, name + ".target.gz"), "rt") as f:
        for line in f:
            p = line.split()
            if len(p) == 4 and not line.startswith("#"):
                verts[int(p[0])] += Vector(map(float, p[1:4])) * weight


def _region(name):
    with gzip.open(os.path.join(DIR, name + ".json.gz"), "rt") as f:
        return {int(k) for k in json.load(f)}


def _object(name, points, faces, index=None):
    """points: {eski raqam: nuqta}; faces: [[eski raqam,...]]; index: har yuzning material raqami."""
    order = {}
    for face in faces:
        for i in face:
            order.setdefault(i, len(order))
    me = bpy.data.meshes.new(name)
    me.from_pydata([points[i] for i in order], [], [[order[i] for i in face] for face in faces])
    me.polygons.foreach_set("use_smooth", [True] * len(faces))
    if index:
        me.polygons.foreach_set("material_index", index)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


class Body:
    """Bitta jins uchun shakllangan asos (Blender o'qlarida)."""

    def __init__(self, female):
        self.female = female
        verts, self.faces = _read()
        sex = "female" if female else "male"
        # o'rta osiyoliklarga yaqin qiyofa: ikki irq shaklining aralashmasi
        _target(verts, f"asian-{sex}-young", 0.45)
        _target(verts, f"caucasian-{sex}-young", 0.55)
        self.raw = verts
        self.groups = {}
        for group, face in self.faces:
            self.groups.setdefault(group, set()).update(face)
        eye = self._centre("helper-l-eye", verts)
        dz = EYE_Z - eye.y * 0.1
        dy = EYE_Y + eye.z * 0.1
        self.points = [Vector((v.x * 0.1, -v.z * 0.1 + dy, v.y * 0.1 + dz)) for v in verts]
        self._bvh = None

    def _centre(self, group, points):
        ids = self.groups[group]
        return sum((points[i] for i in ids), Vector()) / len(ids)

    def joint(self, name):
        return self._centre("joint-" + name, self.points)

    # ------------------------------------------------------------ bosh
    def mouth(self):
        """Lablar orasidagi chiziq balandligi (lab bo'lagining o'rtasi)."""
        row = []
        for number in _region("lips_solid"):
            face = self.faces[number][1]
            c = sum((self.points[i] for i in face), Vector()) / len(face)
            if abs(c.x) < 0.0045:
                row.append(c.z)
        return sum(row) / len(row)

    def head(self, hairline):
        """Bosh va bo'yin terisi; lab va soch alohida materialda. hairline(x, y) -> soch boshlanadigan balandlik."""
        lips, mouth = _region("lips_solid"), self.mouth()
        faces, index = [], []
        for number, (group, face) in enumerate(self.faces):
            if group != "body":
                continue
            c = sum((self.points[i] for i in face), Vector()) / len(face)
            if c.z < NECK_CUT or (c.z < 1.545 and math.hypot(c.x, c.y - 0.012) > 0.062):  # yelka terisi kiyimdan chiqmasin
                continue
            faces.append(face)
            taper = math.sqrt(max(0.0, 1.0 - (c.x / 0.0265) ** 2))
            if number in lips and mouth - 0.009 * taper < c.z < mouth + 0.0088 * taper:
                index.append(1)
            elif c.z > hairline(c.x, c.y) + 0.001:
                index.append(2)
            else:
                index.append(0)
        ob = _object("bosh_teri", self.points, faces, index)
        limit = 0.052 if self.female else 0.061  # bo'yin tubi yoqa ichida tugaydi
        for vert in ob.data.vertices:
            x, y = vert.co.x, vert.co.y - 0.012
            r = math.hypot(x, y)
            if (vert.co.z < 1.545 or (vert.co.z < 1.572 and y > -0.04)) and r > limit:
                vert.co.x, vert.co.y = x * limit / r, 0.012 + y * limit / r
        ob["terisi"] = True
        self._bvh = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
        return M("teri|lab|soch", ob)

    def hit(self, origin, direction):
        """Bosh sirtiga nur: nuqta va normal (tegmasa None)."""
        loc, normal, _, _ = self._bvh.ray_cast(Vector(origin), Vector(direction).normalized())
        return (loc, normal) if loc is not None else None

    def front(self, x, z, lift=0.0):
        found = self.hit((x, -0.5, z), (0, 1, 0))
        return found[0] + found[1] * lift if found else Vector((x, EYE_Y, z))

    # ------------------------------------------------------------ ko'z, qosh, mo'ylov
    def eyes(self):
        parts = []
        for side in ("l", "r"):
            group = f"helper-{side}-eye"
            centre = self._centre(group, self.points)
            radius = sum((self.points[i] - centre).length for i in self.groups[group]) / len(self.groups[group]) * 0.985
            bm = bmesh.new()
            bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=24, radius=radius)
            bm.transform(Matrix.Rotation(math.pi / 2, 4, "X"))  # qutblari oldga qarasin: halqalar aylana bo'ladi
            index = []
            for f in bm.faces:
                angle = math.degrees(f.calc_center_median().angle(Vector((0, -1, 0))))
                index.append(2 if angle < 12 else 1 if angle < 30 else 0)
            bm.transform(Matrix.Translation(centre))
            me = bpy.data.meshes.new("koz_" + side)
            bm.to_mesh(me)
            bm.free()
            me.polygons.foreach_set("material_index", index)
            me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
            ob = bpy.data.objects.new("koz_" + side, me)
            bpy.context.scene.collection.objects.link(ob)
            parts.append(M("koz_oq|koz_jigar|koz", ob))
            # ko'z nuri: jonli ko'rinadi
            glint = centre + Vector((0.0022, -radius - 0.0001, 0.0024))
            parts.append(M("koz_oq", _quad("nur", glint, Vector((0.0008, 0, 0)), Vector((0, 0, 0.0008)))))
        return parts

    def lashes(self):
        """Kiprik: asosdagi kiprik tasmasi qovoqqa qarab qisqartiriladi."""
        skin = [self.points[i] for i in self.groups["body"] if self.points[i].z > 1.67 and self.points[i].y < -0.04]
        parts = []
        for side in ("l", "r"):
            # erkakda faqat yuqori qovoq, kalta; ayolda uzunroq
            for level, keep in (((2, 0.3),) if self.female else ((2, 0.17),)):
                group = f"helper-{side}-eyelashes-{level}"
                faces = [face for g, face in self.faces if g == group]
                points = {}
                for i in self.groups[group]:
                    p = self.points[i]
                    root = min(skin, key=lambda q: (q - p).length_squared)
                    points[i] = root.lerp(p, keep) + Vector((0, -0.0003, 0))
                parts.append(M("soch", _object("kiprik", points, faces)))
        return parts

    def brows(self):
        rnd = random.Random(5 if self.female else 4)
        parts = []
        eye = self._centre("helper-l-eye", self.points)
        for s in (-1, 1):
            strands = []
            for i in range(160 if self.female else 280):
                t = rnd.random()
                x = eye.x - 0.0185 + 0.042 * t
                arch = 0.0042 * math.sin(math.pi * min(1.0, t * 0.82))
                thick = (0.0032 if self.female else 0.0052) * (1.0 - 0.6 * t)
                z = eye.z + 0.0168 + arch + (rnd.random() - 0.5) * thick
                base = self.front(s * x, z, 0.0006)
                tip = self.front(s * (x + 0.0052), z + 0.0012 * (1.0 - 1.8 * t), 0.0009)
                strands.append((base, tip, 0.0007 if self.female else 0.001))
            parts.append(M("soch", _strands("qosh", strands)))
        return parts

    def moustache(self):
        rnd = random.Random(11)
        lips = [self.points[i] for n, (g, f) in enumerate(self.faces) if n in _region("lips_solid") for i in f]
        top = max(p.z for p in lips if abs(p.x) < 0.004)
        strands = []
        for i in range(420):
            s = -1 if i % 2 else 1
            t = rnd.random()
            x = 0.001 + 0.026 * t
            z = top + 0.0062 - 0.0075 * t * t + (rnd.random() - 0.5) * 0.0062 * (1.0 - 0.5 * t)
            base = self.front(s * x, z, 0.0007)
            tip = self.front(s * (x + 0.0055), z - 0.0022 - 0.0016 * t, 0.0016)
            strands.append((base, tip, 0.00065))
        return M("soch", _strands("muylov", strands))

    def locks(self, surface, hairline):
        """Tarilgan soch tolalari: farqdan yon va orqaga. surface(burchak, balandlik, ko'tarish) -> nuqta."""
        rnd = random.Random(21 if self.female else 22)
        strands = []
        for _ in range(900 if self.female else 700):
            th = rnd.uniform(-math.pi, math.pi)
            low = hairline(math.degrees(abs(th)))
            if low > 1.80:
                continue
            z = low + (1.812 - low) * rnd.random() ** 1.4
            turn = math.copysign(rnd.uniform(0.09, 0.2), th) if self.female else rnd.uniform(-0.05, 0.05)
            drop = rnd.uniform(0.006, 0.014) if self.female else rnd.uniform(0.008, 0.02)
            lift = 0.0072 + rnd.random() * 0.0016
            a = surface(th, z, lift)
            b = surface(th + turn, max(low - 0.004, z - drop), lift + 0.0006)
            strands.append((a, b, 0.0022))
        return M("soch_nur|soch", _strands("tola", strands, lambda i: 0 if i % 4 == 0 else 1))

    # ------------------------------------------------------------ qo'l
    def hand(self, side, wrist_to, along_to):
        """side: 'l' | 'r'. Panja asosdan kesib olinib, bilak yo'nalishiga buriladi."""
        sign = 1 if side == "l" else -1
        wrist, elbow = self.joint(f"{side}-hand"), self.joint(f"{side}-elbow")
        axis = (wrist - elbow).normalized()
        across = self.joint(f"{side}-finger-2-1") - self.joint(f"{side}-finger-5-1")
        source = _frame(axis, across)
        target = _frame(along_to, Vector((0, -1, 0)))
        turn = target @ source.transposed()
        faces = []
        for group, face in self.faces:
            if group != "body":
                continue
            pts = [self.points[i] for i in face]
            if all(p.x * sign > 0.2 and (p - wrist).dot(axis) > -0.03 and (p - wrist).length < 0.26 for p in pts):
                faces.append(face)
        points = {i: wrist_to + turn @ (self.points[i] - wrist) for face in faces for i in face}
        return M("teri", _object("panja_" + side, points, faces))


def _frame(forward, up):
    f = forward.normalized()
    u = (up - f * up.dot(f)).normalized()
    return Matrix((f, u, f.cross(u))).transposed()


def _quad(name, centre, right, up):
    points = [centre - right - up, centre + right - up, centre + right + up, centre - right + up]
    return _object(name, dict(enumerate(points)), [[0, 1, 2, 3]])


def _strands(name, strands, shade=None):
    """Har bir tola: asosi enli, uchi ingichka yassi uchburchak. shade(i) -> material raqami."""
    points, faces = {}, []
    for base, tip, width in strands:
        along = (tip - base).normalized()
        side = along.cross(Vector((0, -1, 0))).normalized() * width / 2
        k = len(points)
        points[k], points[k + 1], points[k + 2] = base - side, base + side, tip
        faces.append([k, k + 1, k + 2])
    return _object(name, points, faces, [shade(i) for i in range(len(faces))] if shade else None)
