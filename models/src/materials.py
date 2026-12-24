"""Haqiqiy (PBR) materiallar: jadval, UV yoyish va GLB ichiga yozish.

Teksturalar models/textures ichida (Poly Haven, CC0), har biri uch xil: rang, normal, arm
(R = soya, G = gadir-budurlik, B = metall). GLB fayllar ularga nisbiy yol bilan ishora qiladi,
shuning uchun bitta rasm 91 ta modelga nusxalanmaydi.
"""
import json
import os
import struct

import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX_DIR = os.path.join(ROOT, "textures")

# ---------------------------------------------------------------- jadval
# teksturali: nom: (toplam, rang koeffitsienti (sRGB), rough koeffitsienti, metall koeffitsienti, takrorlanish metri)
_W = (255, 255, 255)
TEXTURED = {
    "suvoq": ("suvoq", _W, 1, 0, 2.2),
    "suvoq_sariq": ("suvoq", (255, 228, 188), 1, 0, 2.2),
    "suvoq_kok": ("suvoq", (206, 224, 242), 1, 0, 2.2),
    "suvoq_toq": ("suvoq", (176, 164, 148), 1, 0, 2.2),
    "beton": ("suvoq", (196, 196, 196), 1, 0, 3.0),
    "terak_postloq": ("suvoq", (190, 188, 166), 1, 0, 0.6),
    "loy": ("loy", _W, 1, 0, 1.8),
    "gisht": ("gisht", _W, 1, 0, 1.6),
    "gisht_sariq": ("gisht", (255, 226, 176), 1, 0, 1.6),
    "yogoch": ("yogoch", _W, 1, 0, 1.0),
    "yogoch_toq": ("yogoch", (172, 150, 132), 1, 0, 1.0),
    "taxta": ("taxta", _W, 1, 0, 1.6),
    "cherepitsa": ("cherepitsa", _W, 1, 0, 1.6),
    "shifer": ("shifer", _W, 1, 0, 1.8),
    "tunuka": ("tunuka", _W, 0.85, 0.65, 1.4),
    "tunuka_yashil": ("tunuka", (150, 212, 186), 0.85, 0.45, 1.4),
    "temir": ("temir", _W, 1, 0.75, 0.8),
    "tosh": ("tosh", _W, 1, 0, 1.4),
    "somon": ("somon", _W, 1, 0, 1.0),
    "postloq": ("postloq", _W, 1, 0, 0.7),
    "tuproq": ("tuproq", _W, 1, 0, 1.8),
    "gilam": ("gilam", _W, 1, 0, 0.45),
    # mato: tekstura oqish, rang koeffitsienti bilan bo'yaladi
    "mato_oq": ("mato", (255, 250, 240), 0.95, 0, 0.5),
    "mato_qizil": ("mato", (196, 52, 46), 0.95, 0, 0.5),
    "mato_kok": ("mato", (58, 88, 142), 0.95, 0, 0.5),
    "mato_yashil": ("mato", (60, 122, 86), 0.95, 0, 0.5),
    "mato_sariq": ("mato", (232, 180, 62), 0.95, 0, 0.5),
    "mato_qora": ("mato", (46, 44, 50), 0.95, 0, 0.5),
    "mato_qop": ("mato", (204, 170, 112), 1, 0, 0.3),
    "mato_shim": ("mato", (60, 58, 68), 0.95, 0, 0.5),
    # odam kiyimi: o'yinda har kimga boshqa rang beriladi (cloth)
    "kiyim_kok": ("mato", (52, 76, 128), 0.95, 0, 0.45),
    "kiyim_yashil": ("mato", (68, 112, 80), 0.95, 0, 0.45),
    "kiyim_qizil": ("mato", (188, 56, 68), 0.92, 0, 0.45),
    "kiyim_uzun": ("mato", (44, 58, 104), 0.92, 0, 0.45),
    # hayvon juni
    "jun_qoy": ("mato", (156, 116, 84), 1, 0, 0.25),
    "jun_qora": ("mato", (48, 40, 36), 1, 0, 0.2),
    "yung_mol": ("mato", (148, 90, 52), 0.85, 0, 0.3),
    "yung_oq": ("mato", (238, 230, 214), 0.9, 0, 0.3),
    "yung_toq": ("mato", (70, 46, 34), 0.9, 0, 0.3),
    "yung_eshak": ("mato", (152, 140, 126), 0.9, 0, 0.3),
    "yung_ot": ("mato", (142, 82, 44), 0.75, 0, 0.3),
}

# tekis rangli: nom: (rang sRGB, rough, metall)
FLAT = {
    "koz_oq": ((214, 204, 196), 0.25, 0), "soqol": ((104, 78, 62), 0.85, 0),
    "teri_soqol": ((178, 129, 102), 0.66, 0), "lab_ich": ((100, 52, 46), 0.55, 0), "koz_jigar": ((78, 46, 26), 0.2, 0),
    "teri": ((190, 138, 104), 0.62, 0), "lab": ((152, 84, 74), 0.5, 0), "soch": ((34, 27, 24), 0.7, 0),
    "soch_nur": ((66, 52, 42), 0.62, 0), "koz": ((24, 17, 13), 0.18, 0), "charm": ((112, 66, 36), 0.48, 0), "charm_toq": ((54, 34, 24), 0.5, 0),
    "doppi": ((28, 27, 30), 0.85, 0), "rezina": ((28, 28, 30), 0.85, 0), "kuya": ((24, 21, 19), 0.95, 0),
    "shox": ((176, 160, 128), 0.45, 0), "tuyoq": ((52, 43, 36), 0.5, 0), "pushti": ((186, 130, 118), 0.55, 0),
    "tumshuq": ((214, 164, 62), 0.45, 0), "toj": ((184, 34, 28), 0.5, 0),
    "pat_tovuq": ((170, 108, 56), 0.75, 0), "pat_toq": ((106, 62, 34), 0.7, 0),
    "pat_xoroz": ((172, 72, 28), 0.6, 0), "pat_qora": ((24, 50, 46), 0.35, 0.3),
    "barg": ((74, 112, 40), 0.72, 0), "barg_och": ((112, 148, 52), 0.72, 0), "barg_tok": ((92, 126, 46), 0.7, 0),
    "barg_urik": ((82, 120, 38), 0.68, 0), "barg_terak": ((88, 126, 52), 0.6, 0), "barg_archa": ((44, 76, 52), 0.85, 0),
    "barg_karam": ((128, 166, 108), 0.6, 0), "poya": ((108, 126, 54), 0.75, 0),
    "bugdoy": ((206, 168, 78), 0.7, 0), "bugdoy_barg": ((162, 148, 72), 0.75, 0), "somon_sariq": ((198, 168, 92), 0.8, 0),
    "paxta": ((236, 235, 230), 0.95, 0), "makka": ((112, 142, 58), 0.7, 0),
    "pomidor": ((188, 38, 26), 0.32, 0), "urik_meva": ((232, 142, 38), 0.45, 0), "qovun": ((212, 178, 72), 0.5, 0),
    "sabzi": ((218, 106, 28), 0.55, 0), "karam": ((160, 190, 126), 0.55, 0), "piyoz": ((182, 114, 62), 0.38, 0),
    "uzum": ((152, 164, 72), 0.3, 0), "kartoshka": ((172, 136, 86), 0.7, 0), "non": ((190, 132, 64), 0.7, 0),
    "asal": ((206, 148, 40), 0.35, 0), "arqon": ((156, 126, 78), 0.9, 0),
    "polat": ((132, 134, 138), 0.38, 0.9), "tunuka_silliq": ((156, 162, 168), 0.42, 0.8),
    "temir_qora": ((46, 46, 48), 0.5, 0.75), "qozon": ((44, 40, 38), 0.55, 0.6), "mis": ((196, 138, 72), 0.3, 0.95),
    "shisha": ((66, 92, 112), 0.07, 0.35), "suv": ((58, 98, 108), 0.05, 0.15), "suv_oq": ((186, 212, 226), 0.12, 0),
    "sopol": ((164, 92, 56), 0.45, 0), "chinni": ((228, 230, 232), 0.18, 0), "chinni_kok": ((44, 74, 142), 0.2, 0),
    "koshin": ((34, 138, 156), 0.28, 0.1), "koshin_toq": ((28, 80, 138), 0.3, 0.1),
    "boyoq_kok": ((62, 112, 152), 0.55, 0), "boyoq_oq": ((226, 224, 216), 0.5, 0), "boyoq_qizil": ((158, 42, 38), 0.45, 0),
    "boyoq_yashil": ((62, 114, 90), 0.5, 0), "boyoq_sariq": ((206, 164, 64), 0.55, 0),
    "mashina": ((222, 226, 232), 0.24, 0.35), "chiroq": ((244, 236, 204), 0.12, 0.2), "qizil_chiroq": ((156, 22, 16), 0.15, 0.1),
}

# tola yo'nalishi: qismning eng uzun tomoni teksturaning shu o'qiga qo'yiladi
GRAIN = {"yogoch": "v", "postloq": "v", "taxta": "u"}

# belgilanmagan qismlar shu materialni oladi
DEFAULT = {
    "uy": "suvoq", "ombor": "yogoch", "quduq": "yogoch", "chelak": "yogoch", "tandir": "loy", "sori": "yogoch",
    "panjara": "yogoch", "darvoza": "yogoch", "urik": "postloq", "terak": "terak_postloq", "ketmon": "yogoch", "belkurak": "yogoch",
    "leyka": "tunuka_silliq", "arava": "yogoch", "rasta": "yogoch", "yashik": "yogoch", "qop": "mato_qop", "tosh": "tosh",
    "bugdoy": "bugdoy", "pomidor": "poya", "qovun": "qovun", "egat": "tuproq", "darvoza_ochiq": "yogoch", "sigir": "yung_mol",
    "qoy": "jun_qoy", "eshak": "yung_eshak", "tovuq": "pat_tovuq", "xoroz": "pat_xoroz", "qoshni_uy": "suvoq_sariq", "choyxona": "suvoq",
    "ogil": "yogoch", "garam": "somon", "koprik": "yogoch", "ariq": "tuproq", "nihol": "barg_och", "bugdoy_yosh": "barg_och",
    "pomidor_yosh": "poya", "sabzi": "sabzi", "karam": "karam", "piyoz": "piyoz", "uy_kichik": "loy", "uy_ayvonli": "suvoq",
    "uy_ikki_qavat": "suvoq_sariq", "uy_burchak": "suvoq", "uy_tunuka": "suvoq_kok", "loy_devor": "loy", "darvoza_tomli": "yogoch", "oshxona": "yogoch",
    "tok": "yogoch", "oroq": "yogoch", "chalgi": "yogoch", "panshaxa": "yogoch", "karavot": "yogoch", "xontaxta": "yogoch",
    "sandiq": "boyoq_qizil", "pech": "suvoq", "javon": "yogoch", "gilam": "gilam", "choynak": "chinni_kok", "non": "non",
    "pichan": "somon_sariq", "urug_qop": "mato_qop", "telpak": "jun_qora", "salla": "mato_oq", "uy_oila": "suvoq", "uy_oila_tom": "yogoch",
    "uy5": "suvoq_sariq", "uy5_oyna": "shisha", "uy9": "beton", "uy9_oyna": "shisha", "dokon": "suvoq_sariq", "dokon_oyna": "shisha",
    "gumbaz": "gisht_sariq", "minora": "gisht_sariq", "zavod": "gisht", "favvora": "beton", "fonar": "temir_qora", "skameyka": "yogoch",
    "mashina": "mashina", "mashina_oyna": "shisha", "archa": "barg_archa", "asal_uya": "boyoq_sariq", "uya_qopqoq": "tunuka", "romka": "asal",
    "bugdoy_dala": "bugdoy", "makka_dala": "makka", "paxta_dala": "barg", "odam": "teri", "qishloqi": "teri", "ayol": "teri",
    "ot": "yung_ot",
}


def M(name, parts):
    """Qismga (yoki qismlar ro'yxatiga) material belgisi. Oldin belgilangani o'zgarmaydi."""
    for ob in parts if isinstance(parts, (list, tuple)) else [parts]:
        if "mat" not in ob:
            ob["mat"] = name
    return parts


def _linear(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _image(tex, kind):
    path = os.path.join(TEX_DIR, f"{tex}_{kind}.jpg")
    img = bpy.data.images.load(path, check_existing=True)
    if kind != "color":
        img.colorspace_settings.name = "Non-Color"
    return img


def material(name):
    """Blender materiali (bir marta yasaladi)."""
    found = bpy.data.materials.get(name)
    if found:
        return found
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    m.use_backface_culling = False
    if name in FLAT:
        rgb, rough, metal = FLAT[name]
        color = (*[_linear(c) for c in rgb], 1)
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        m.diffuse_color, m.roughness, m.metallic = color, rough, metal
        return m
    tex, rgb, rough, metal, _ = TEXTURED[name]

    def texture(kind):
        node = nodes.new("ShaderNodeTexImage")
        node.image = _image(tex, kind)
        return node

    base = texture("color")
    mix = nodes.new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs["Factor"].default_value = 1
    mix.inputs[7].default_value = (*[_linear(c) for c in rgb], 1)
    links.new(base.outputs["Color"], mix.inputs[6])
    links.new(mix.outputs[2], bsdf.inputs["Base Color"])

    arm, split = texture("arm"), nodes.new("ShaderNodeSeparateColor")
    links.new(arm.outputs["Color"], split.inputs["Color"])
    for channel, factor, socket in (("Green", rough, "Roughness"), ("Blue", metal, "Metallic")):
        mult = nodes.new("ShaderNodeMath")
        mult.operation = "MULTIPLY"
        mult.inputs[1].default_value = factor
        links.new(split.outputs[channel], mult.inputs[0])
        links.new(mult.outputs[0], bsdf.inputs[socket])

    bump, normal_map = texture("normal"), nodes.new("ShaderNodeNormalMap")
    links.new(bump.outputs["Color"], normal_map.inputs["Color"])
    links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
    nodes.active = base
    return m


def _unwrap(ob, names):
    """Har bir yuzani uning tomoniga qarab (quti usulida) metr hisobida yoyadi."""
    me = ob.data
    uv = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap")
    co = [v.co.copy() for v in me.vertices]
    if not co:
        return
    size = [max(c[i] for c in co) - min(c[i] for c in co) for i in range(3)]
    long = max(range(3), key=lambda i: size[i])
    out = [(0.0, 0.0)] * len(me.loops)
    for poly in me.polygons:
        name = names[min(poly.material_index, len(names) - 1)]
        if name not in TEXTURED:
            continue
        tex, tile = TEXTURED[name][0], TEXTURED[name][4]
        n = poly.normal
        a = max(range(3), key=lambda i: abs(n[i]))
        u, w = ((1, 2), (0, 2), (0, 1))[a]
        grain = GRAIN.get(tex)
        if grain and long != a and ((grain == "v" and long == u) or (grain == "u" and long == w)):
            u, w = w, u
        for li in poly.loop_indices:
            p = co[me.loops[li].vertex_index]
            out[li] = (p[u] / tile, p[w] / tile)
    for li, value in enumerate(out):
        uv.data[li].uv = value


def finish(parts, default):
    """Qismlarga material va UV beradi (birlashtirishdan oldin chaqiriladi)."""
    for ob in parts:
        names = ob.get("mat", default).split("|")
        index = [p.material_index for p in ob.data.polygons]
        ob.data.materials.clear()
        for name in names:
            ob.data.materials.append(material(name))
        ob.data.polygons.foreach_set("material_index", [min(i, len(names) - 1) for i in index])
        _unwrap(ob, names)
    return parts


# ---------------------------------------------------------------- GLB
def patch_glb(path):
    """Eksportdan keyin: materiallarga tekstura havolalari va aniq PBR qiymatlarini yozadi."""
    with open(path, "rb") as f:
        data = f.read()
    length = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + length])
    rest = data[20 + length:]  # BIN bo'lagi o'zgarmaydi

    images, textures = [], []

    def texture(tex, kind):
        uri = f"../textures/{tex}_{kind}.jpg"
        for i, image in enumerate(images):
            if image["uri"] == uri:
                return i
        images.append({"uri": uri, "mimeType": "image/jpeg"})
        textures.append({"source": len(images) - 1, "sampler": 0})
        return len(textures) - 1

    flat = set()
    for i, mat in enumerate(doc.get("materials", [])):
        name = mat["name"]
        if name in FLAT:
            rgb, rough, metal = FLAT[name]
            pbr = {"baseColorFactor": [*[round(_linear(c), 5) for c in rgb], 1], "roughnessFactor": rough, "metallicFactor": metal}
            extras = {"set": "", "tint": [round(c / 255, 4) for c in rgb], "rough": rough, "metal": metal}
            out = {"name": name, "pbrMetallicRoughness": pbr, "extras": extras}
            flat.add(i)
        else:
            tex, rgb, rough, metal, _ = TEXTURED[name]
            pbr = {
                "baseColorFactor": [*[round(_linear(c), 5) for c in rgb], 1], "roughnessFactor": rough, "metallicFactor": metal,
                "baseColorTexture": {"index": texture(tex, "color")}, "metallicRoughnessTexture": {"index": texture(tex, "arm")},
            }
            extras = {"set": tex, "tint": [round(c / 255, 4) for c in rgb], "rough": rough, "metal": metal}
            out = {
                "name": name, "pbrMetallicRoughness": pbr, "extras": extras,
                "normalTexture": {"index": texture(tex, "normal")}, "occlusionTexture": {"index": texture(tex, "arm")},
            }
        if name.startswith("kiyim"):
            out["extras"]["cloth"] = True
        out["doubleSided"] = True
        doc["materials"][i] = out

    for mesh in doc.get("meshes", []):
        for prim in mesh["primitives"]:
            if prim.get("material") in flat:
                prim["attributes"].pop("TEXCOORD_0", None)
    for key in ("images", "textures", "samplers"):
        doc.pop(key, None)
    if images:
        doc["images"], doc["textures"] = images, textures
        doc["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]

    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(text) + len(rest)))
        f.write(struct.pack("<I4s", len(text), b"JSON"))
        f.write(text)
        f.write(rest)
