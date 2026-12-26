"""Kiyim: haqiqiy odam shakli ustiga tikiladi.

asos.py dagi tana (MakeHuman, CC0) o'yin skeleti turishiga keltiriladi (qo'l pastda, oyoqlar tik), so'ng
undagi "tights" to'ridan ko'ylak, yeng va shim olinadi: sirtdan biroz ko'tariladi, silliqlanadi va
tanaga kirib ketmasligi tekshiriladi. Suyak og'irliklari ham o'sha paketdan.
"""
import gzip
import json
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

import asos
from build_village import tube

# o'yin skeletidagi bo'g'imlar (chap tomon; o'ngi ko'zgu)
ELBOW, WRIST = (0.292, 0.005, 1.16), (0.333, -0.021, 0.902)
HIP, KNEE, ANKLE = (0.1, 0.0, 0.95), (0.11, -0.012, 0.52), (0.11, 0.012, 0.1)
SIDES = (("L", "l", 1), ("R", "r", -1))


def smooth01(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _interp(v, pts):
    if v <= pts[0][0]:
        return pts[0][1] + (v - pts[0][0])
    for (a, x), (b, y) in zip(pts, pts[1:]):
        if v <= b:
            return x + (y - x) * (v - a) / (b - a)
    return v


def _move(a0, b0, a1, b1):
    """a0-b0 kesmani a1-b1 ga o'tkazadigan almashtirish (bo'yiga cho'ziladi va buriladi)."""
    d0, d1 = b0 - a0, b1 - a1
    axis = d0.normalized()
    k = d1.length / d0.length - 1.0
    stretch = Matrix([[(1.0 if i == j else 0.0) + k * axis[i] * axis[j] for j in range(3)] for i in range(3)])
    turn = d0.rotation_difference(d1).to_matrix() @ stretch
    return lambda p: a1 + turn @ (p - a0)


class Form:
    """O'yin turishidagi tana: nuqtalar, suyak og'irliklari va sirt."""

    def __init__(self, body):
        self.body = body
        with gzip.open(os.path.join(asos.DIR, "weights.json.gz"), "rt") as f:
            data = json.load(f)
        self.weights = [dict() for _ in body.points]
        for bone, pairs in data.items():
            for i, w in pairs:
                self.weights[i][bone] = w
        arm = [sum(v for b, v in w.items() if b.startswith(("upperarm", "forearm", "hand"))) / max(1e-6, sum(w.values()))
               for w in self.weights]

        # gavda va oyoq balandligi o'yin skeletiga: to'piq 0.1, tizza 0.52, son 0.95
        marks = [(body.joint("l-ankle").z, ANKLE[2]), (body.joint("l-knee").z, KNEE[2]), (body.joint("l-upper-leg").z, HIP[2]), (1.45, 1.45)]

        def remap(p, keep):
            z = p.z + (_interp(p.z, marks) - p.z) * keep
            y = p.y - 0.018 * smooth01(1.52, 1.4, p.z) * keep
            return Vector((p.x, y, z))

        moves = {}
        for bone, mh, s in SIDES:
            flip = lambda c: Vector((c[0] * s, c[1], c[2]))
            shoulder, elbow, wrist = (body.joint(f"{mh}-{n}") for n in ("shoulder", "elbow", "hand"))
            moves["upperarm" + bone] = _move(shoulder, elbow, shoulder, flip(ELBOW))
            moves["forearm" + bone] = moves["hand" + bone] = _move(elbow, wrist, flip(ELBOW), flip(WRIST))
            hip, knee, ankle = (remap(body.joint(f"{mh}-{n}"), 1.0) for n in ("upper-leg", "knee", "ankle"))
            top = Vector((HIP[0] * s, hip.y, HIP[2]))
            moves["thigh" + bone] = _move(hip, knee, top, flip(KNEE))
            moves["shin" + bone] = moves["foot" + bone] = _move(knee, ankle, flip(KNEE), flip(ANKLE))

        self._remap, self._moves = remap, moves
        self.points = [self.pose(p, self.weights[i], arm[i]) for i, p in enumerate(body.points)]

        faces = [f for g, f in body.faces if g == "body"]
        self.skin = BVHTree.FromPolygons(self.points, faces)
        # etak uchun: qo'lsiz gavda va oyoqlar
        self.trunk = BVHTree.FromPolygons(self.points, [f for f in faces if max(arm[i] for i in f) < 0.35])

    def pose(self, p, weights, arm=None):
        """Tinch turishdagi nuqtani o'yin turishiga o'tkazadi. weights: {suyak: og'irlik}."""
        if arm is None:
            arm = sum(v for b, v in weights.items() if b.startswith(("upperarm", "forearm", "hand"))) / max(1e-6, sum(weights.values()))
        q = self._remap(p, 1.0 - arm)
        total, out = 0.0, Vector()
        for bone, w in weights.items():
            move = self._moves.get(bone)
            out += (move(p if bone.startswith(("upperarm", "forearm", "hand")) else q) if move else q) * w
            total += w
        return out / total if total else q

    def share(self, i, *names):
        w = self.weights[i]
        total = sum(w.values()) or 1.0
        return sum(v for b, v in w.items() if b.startswith(names)) / total

    def radius(self, angle, z, default=0.0):
        """z balandlikda, angle yo'nalishida gavda o'qidan sirtgacha masofa."""
        out = Vector((math.cos(angle), math.sin(angle), 0))
        loc = self.trunk.ray_cast(Vector((0, 0, z)) + out * 0.7, -out, 0.7)[0]
        return math.hypot(loc.x, loc.y) if loc is not None else default


def _link(name, me):
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _weigh(ob, weights):
    """weights: har uchga {suyak: og'irlik}. Kiyim panja va oyoqqacha bormaydi."""
    groups = {}
    for vert, w in zip(ob.data.vertices, weights):
        merged = {}
        for bone, v in w.items():
            bone = bone.replace("hand", "forearm").replace("foot", "shin").replace("head", "neck")
            merged[bone] = merged.get(bone, 0.0) + v
        total = sum(merged.values()) or 1.0
        for bone, v in merged.items():
            if v / total > 0.01:
                group = groups.get(bone) or groups.setdefault(bone, ob.vertex_groups.new(name=bone))
                group.add([vert.index], v / total, "REPLACE")
    return ob


def garment(form, name, keep, gap, rounds=8, level=1, index=None):
    """keep(yuz uchlari, markaz) -> olinadimi; gap(raqam, nuqta) -> sirtdan masofa; index(markaz, normal) -> material."""
    faces = []
    for group, face in form.body.faces:
        if group != "helper-tights":
            continue
        centre = sum((form.points[i] for i in face), Vector()) / len(face)
        if keep(face, centre):
            faces.append(face)
    order = {}
    for face in faces:
        for i in face:
            order.setdefault(i, len(order))
    ids = list(order)
    me = bpy.data.meshes.new(name)
    me.from_pydata([form.points[i] for i in ids], [], [[order[i] for i in face] for face in faces])

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    bm.verts.ensure_lookup_table()
    for v in bm.verts:
        v.co += v.normal * gap(ids[v.index], v.co)
    for _ in range(rounds):
        moved = []
        for v in bm.verts:
            edges = [e for e in v.link_edges if e.is_boundary] if v.is_boundary else v.link_edges
            near = [e.other_vert(v).co for e in edges]
            moved.append(v.co.lerp(sum(near, Vector()) / len(near), 0.55) if near else v.co.copy())
        for v, co in zip(bm.verts, moved):
            v.co = co
    # silliqlashda tanaga kirib qolgan joylar qaytariladi
    for v in bm.verts:
        loc, normal, _, _ = form.skin.find_nearest(v.co)
        if loc is not None:
            least = gap(ids[v.index], v.co) * 0.75
            if (v.co - loc).dot(normal) < least:
                v.co = loc + normal * least
    bm.to_mesh(me)
    bm.free()
    ob = _link(name, me)
    _weigh(ob, [form.weights[i] for i in ids])
    if level:
        sub = ob.modifiers.new("silliq", "SUBSURF")
        sub.levels = sub.render_levels = level
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=sub.name)
    me = ob.data
    me.update()
    if index:
        me.polygons.foreach_set("material_index", [index(p.center, p.normal) for p in me.polygons])
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return ob


def follow(ob, source):
    """Bezak (yoqa, jiyak) eng yaqin mato uchi bilan birga qimirlaydi."""
    verts = source.data.vertices
    tree = KDTree(len(verts))
    for v in verts:
        tree.insert(v.co, v.index)
    tree.balance()
    names = [g.name for g in source.vertex_groups]
    return _weigh(ob, [{names[g.group]: g.weight for g in verts[tree.find(v.co)[1]].groups} for v in ob.data.vertices])


def _strip(name, rows):
    """rows: bir xil uzunlikdagi nuqtalar qatorlari; qo'shni qatorlar orasiga yuzalar."""
    points = [p for row in rows for p in row]
    n = len(rows[0])
    faces = [[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(len(rows) - 1) for i in range(n - 1)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(points, [], faces)
    me.polygons.foreach_set("use_smooth", [True] * len(faces))
    return _link(name, me)


def on_cloth(ob, lift=0.004):
    """(x, z) nuqtaga old tomondan mato sirtida joy topuvchi funksiya."""
    tree = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())

    def point(x, z):
        loc = tree.ray_cast(Vector((x, -0.6, z)), Vector((0, 1, 0)))[0]
        if loc is None:
            loc = tree.find_nearest(Vector((x, -0.2, z)))[0]
        return loc + Vector((0, -lift, 0))

    return point


def ribbon(cloth, edge, z_low, z_high, inner, outer, lift=0.004, steps=28):
    """Old tomondagi jiyak: edge(z) chizig'i bo'ylab, inner/outer - ikki chetining siljishi (ishorasi tomonni bildiradi)."""
    point = on_cloth(cloth, lift)
    zs = [z_low + (z_high - z_low) * i / steps for i in range(steps + 1)]
    rows = [[point(edge(z) + d, z) for z in zs] for d in (inner, (inner + outer) / 2, outer)]
    return follow(_strip("jiyak", rows), cloth)


def collar(cloth, female, high=0.014):
    """Tik yoqa: matoning bo'yin o'yig'idan bo'yinga qarab ko'tariladi. Ichki chet nuqtalari ham qaytadi."""
    me = cloth.data
    bm = bmesh.new()
    bm.from_mesh(me)
    edge = [v.co.copy() for v in bm.verts if v.is_boundary and v.co.z > 1.4 and math.hypot(v.co.x, v.co.y - 0.012) < 0.16]
    bm.free()
    polar = sorted((math.atan2(p.y - 0.012, p.x), math.hypot(p.x, p.y - 0.012), p.z) for p in edge)
    polar = [(polar[-1][0] - 2 * math.pi, *polar[-1][1:])] + polar + [(polar[0][0] + 2 * math.pi, *polar[0][1:])]
    inner_r = 0.056 if female else 0.064
    outer, middle, inner = [], [], []
    for k in range(49):
        a = -math.pi + 2 * math.pi * k / 48
        near = [(r, z, 1.0 - abs(t - a) / 0.25) for t, r, z in polar if abs(t - a) < 0.25]
        if near:
            total = sum(w for *_, w in near) or 1.0
            r, z = sum(r * w for r, _, w in near) / total, sum(z * w for _, z, w in near) / total
        else:
            _, r, z = min(polar, key=lambda q: abs(q[0] - a))
        c, s = math.cos(a), math.sin(a)
        top = z + high
        outer.append(Vector(((r + 0.004) * c, 0.012 + (r + 0.004) * s, z - 0.006)))
        middle.append(Vector(((r + inner_r) / 2 * c * 1.04, 0.012 + (r + inner_r) / 2 * s * 1.04, z + high * 0.6)))
        inner.append(Vector((inner_r * c, 0.012 + inner_r * s, top)))
    return follow(_strip("yoqa", [outer, middle, inner]), cloth), inner


def cuffs(cloth, form, radius=0.0035):
    """Yeng uchidagi hoshiya: bilakdagi chetga moslanadi."""
    out = []
    bm = bmesh.new()
    bm.from_mesh(cloth.data)
    edge = [v.co.copy() for v in bm.verts if v.is_boundary and v.co.z < 1.05 and abs(v.co.x) > 0.22]
    bm.free()
    for bone, _, s in SIDES:
        elbow, wrist = Vector((ELBOW[0] * s, *ELBOW[1:])), Vector((WRIST[0] * s, *WRIST[1:]))
        axis = (wrist - elbow).normalized()
        ring = [p for p in edge if p.x * s > 0]
        centre = sum(ring, Vector()) / len(ring)
        u = axis.orthogonal().normalized()
        w = axis.cross(u)
        ring.sort(key=lambda p: math.atan2((p - centre).dot(w), (p - centre).dot(u)))
        band = tube(ring + ring[:1], radius * 2, 6, caps=False)
        _weigh(band, [{"forearm" + bone: 1.0}] * len(band.data.vertices))
        out.append(band)
    return out


def skirt(form, top, bottom, gap, flare, open_front=False, folds=1.0, waist=(0.15, 0.11)):
    """Etak: gavda shakliga o'tiradi va pastga kengayadi. Qaytadi: mato va cheti (jiyak uchun yo'llar)."""
    rows, seg = 18, 64
    grid, last = [], None
    for j in range(rows + 1):
        t = j / rows
        z = top - (top - bottom) * t
        angles = []
        for k in range(seg + 1):
            shut = 0.07 + 0.2 * t if open_front else 0.0
            angles.append(-math.pi / 2 + shut + (2 * math.pi - 2 * shut) * k / seg)
        hit = [form.radius(a, z) for a in angles]
        least = [last[k] + flare / rows if last else 1.0 / math.hypot(math.cos(a) / waist[0], math.sin(a) / waist[1]) for k, a in enumerate(angles)]
        ring = [max((h + gap) if h else 0.0, least[k]) for k, h in enumerate(hit)]
        for _ in range(4):
            soft = [(ring[max(k - 1, 0)] + 2 * ring[k] + ring[min(k + 1, seg)]) / 4 for k in range(seg + 1)]
            ring = [max(soft[k], (hit[k] + gap * 0.8) if hit[k] else 0.0) for k in range(seg + 1)]
        last = ring
        row = []
        for a, r in zip(angles, ring):
            wave = 0.055 * math.sin(a * 11 + 2.2 * math.sin(a * 3)) + 0.022 * math.sin(a * 23 + 1.0)
            r *= 1 + wave * folds * t ** 0.8
            row.append(Vector((r * math.cos(a), r * math.sin(a), z)))
        grid.append(row)
    ob = _strip("etak", grid)
    edges = [grid[-1], [row[0] for row in grid], [row[-1] for row in grid]]
    return ob, edges


def sway(ob):
    """Etak og'irligi: belda son suyagida, pastga qarab songa, tizzadan pastda boldirga ergashadi."""
    out = []
    for vert in ob.data.vertices:
        x, z = vert.co.x, vert.co.z
        legs = max(0.0, min(1.0, (1.0 - z) / 0.3)) * 0.9
        left = max(0.0, min(1.0, 0.5 + x / 0.16))
        low = smooth01(0.6, 0.38, z) * 0.55  # tizzadan pasti bukilgan oyoq bilan qaytadi
        out.append({"hips": 1 - legs, "thighL": legs * left * (1 - low), "thighR": legs * (1 - left) * (1 - low),
                    "shinL": legs * left * low, "shinR": legs * (1 - left) * low})
    return _weigh(ob, out)
