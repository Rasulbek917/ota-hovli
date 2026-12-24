"""APK yig'ish: python android/build.py  ->  Qishloq.apk

Gradle kerak emas: faqat JDK va Android SDK (build-tools, platforms).
O'yin fayllari APK ichiga joylanadi, shuning uchun o'yin kompyutersiz ham ochiladi.

kalitlar.env dagi AI kalitlari ham APK'ga qo'shiladi (ilova ichida "AI kalitlari" oynasida almashtirsa bo'ladi).
APK faylini olgan har kim bu kalitlarni ajratib olishi mumkin. Kalitsiz yig'ish: python android/build.py --kalitsiz
"""
import hashlib
import json
import os
import posixpath
import re
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
BUILD = HERE / "build"
OUT = ROOT / "Qishloq.apk"
CERT = ROOT / ".tsert" / "sertifikat.pem"
KEYSTORE = Path.home() / ".android" / "debug.keystore"  # Android'ning odatdagi sinov imzosi
IMPORTS = {"three": "node_modules/three/build/three.module.js", "three/addons/": "node_modules/three/examples/jsm/",
           "jolt": "node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js"}


def sdk():
    for place in (os.environ.get("ANDROID_HOME"), "C:/Android", Path(os.environ.get("LOCALAPPDATA", "")) / "Android/Sdk"):
        if place and (Path(place) / "build-tools").is_dir():
            return Path(place)
    sys.exit("Android SDK topilmadi (build-tools kerak).")


SDK = sdk()
TOOLS = sorted((SDK / "build-tools").iterdir())[-1]
ANDROID_JAR = sorted((SDK / "platforms").iterdir())[-1] / "android.jar"
EXE, BAT = (".exe", ".bat") if os.name == "nt" else ("", "")


def run(*args):
    subprocess.run([str(a) for a in args], check=True)


def modules(entry):
    """Sahifa import qiladigan barcha JS fayllar (keraksiz kutubxona fayllari APK'ga kirmaydi)."""
    found, queue = set(), [entry]
    pattern = re.compile(r"""(?:^|[\s;}])(?:import|export)\s*(?:[\w*{}\s,$]*?\sfrom\s*)?["']([^"'\n]+)["']|import\(\s*["']([^"'\n]+)["']\s*\)""", re.M)
    while queue:
        path = queue.pop()
        if path in found:
            continue
        found.add(path)
        for a, b in pattern.findall((ROOT / path).read_text(encoding="utf-8")):
            name = a or b
            if name.startswith("."):
                target = posixpath.normpath(posixpath.join(posixpath.dirname(path), name))
            elif name in IMPORTS:
                target = IMPORTS[name]
            elif name.startswith("three/addons/"):
                target = IMPORTS["three/addons/"] + name[len("three/addons/"):]
            else:
                continue  # node uchun yozilgan shartli importlar (fs, path...)
            if (ROOT / target).is_file():
                queue.append(target)
    return sorted(found)


def assets():
    web = BUILD / "assets" / "web"
    files = modules("src/main.js") + ["style.css"] + [f"models/glb/{p.name}" for p in sorted((ROOT / "models/glb").glob("*.glb"))] + [f"models/textures/{p.name}" for p in sorted((ROOT / "models/textures").glob("*.jpg"))] + [f"sounds/{p.name}" for p in sorted((ROOT / "sounds").glob("*")) if p.suffix in (".ogg", ".mp3", ".json")]
    for name in files:
        (web / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, web / name)
    page = (ROOT / "index.html").read_text(encoding="utf-8")
    scripts = '<script src="android.js"></script>\n'
    if keys(web):
        scripts += '<script src="kalit-boshi.js"></script>\n'
    page = page.replace('<script type="importmap">', scripts + '<script type="importmap">', 1)
    (web / "index.html").write_text(page, encoding="utf-8")
    shutil.copyfile(HERE / "web" / "android.js", web / "android.js")
    if CERT.is_file():
        shutil.copyfile(CERT, BUILD / "assets" / "pin.pem")  # ochiq sertifikat, maxfiy kalit emas
    else:
        print("Diqqat: avval bir marta TELEFON.bat ni ishga tushiring, aks holda APK kompyuterga ulanolmaydi.")
    return len(files) + 2 + (web / "kalit-boshi.js").is_file()


def keys(web):
    """kalitlar.env kalitlarini ilovaning birinchi ochilishida xotiraga yozadigan fayl. Qiymatlar ekranga chiqarilmaydi."""
    if "--kalitsiz" in sys.argv:
        return 0
    names = ("OPENROUTER_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", "ELEVENLABS_API_KEY")
    found = {}
    try:
        for line in (ROOT / "kalitlar.env").read_text(encoding="utf-8-sig").splitlines():
            name, sep, value = line.partition("=")
            value = value.strip().strip("\"'")
            if sep and name.strip() in names and value:
                found[name.strip()] = value
    except OSError:
        return 0
    if not found:
        return 0
    data = json.dumps(found)
    mark = hashlib.sha256(data.encode()).hexdigest()[:12]
    # bir marta yoziladi: keyin o'yinchi almashtirsa yoki o'chirsa, o'zicha qoladi
    (web / "kalit-boshi.js").write_text(
        "(() => { try {\n"
        f"  if (localStorage.getItem('oyin-kalit-boshi') === '{mark}') return;\n"
        "  const eski = JSON.parse(localStorage.getItem('oyin-kalitlar') || '{}');\n"
        f"  localStorage.setItem('oyin-kalitlar', JSON.stringify({{ ...eski, ...{data} }}));\n"
        "  localStorage.setItem('oyin-kalitsiz', '1');\n"
        f"  localStorage.setItem('oyin-kalit-boshi', '{mark}');\n"
        "} catch { /* xotira yopiq */ } })();\n", encoding="utf-8")
    print(f"APK'ga {len(found)} ta AI kaliti qo'shildi: {', '.join(n.split('_')[0] for n in found)}.")
    return len(found)


def computer():
    """Ulanish oynasiga oldindan yoziladigan manzil: shu kompyuterning Wi-Fi IP'si."""
    import socket
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.168.255.255", 1))  # hech narsa yuborilmaydi
            return f"{s.getsockname()[0]}:5443"
        except OSError:
            return ""


def pair():
    """TELEFON.bat bilan juftlik kaliti: ilova kod so'ramasdan shu kompyuterga ulanadi."""
    try:
        token = json.loads((ROOT / ".tsert" / "kirish.json").read_text(encoding="utf-8"))["token"]
    except (OSError, ValueError, KeyError):
        return ""
    return f"oyin={token}" if re.fullmatch(r"[0-9a-f]{48}", token) else ""


def main():
    if not KEYSTORE.is_file():
        sys.exit(f"Imzo fayli yo'q: {KEYSTORE} (Android Studio bir marta ochilsa paydo bo'ladi).")
    shutil.rmtree(BUILD, ignore_errors=True)
    (BUILD / "classes").mkdir(parents=True)
    (BUILD / "dex").mkdir()
    shutil.copytree(HERE / "res", BUILD / "res")
    (BUILD / "res" / "values").mkdir()
    (BUILD / "res" / "values" / "strings.xml").write_text(
        f'<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="computer">{computer()}</string><string name="pair">{pair()}</string></resources>\n', encoding="utf-8")
    count = assets()

    version = int(time.time()) // 60  # har yig'ishda oshadi: ustidan o'rnatish mumkin
    run(TOOLS / f"aapt2{EXE}", "compile", "--dir", BUILD / "res", "-o", BUILD / "res.zip")
    run(TOOLS / f"aapt2{EXE}", "link", "-o", BUILD / "base.apk", "-I", ANDROID_JAR, "--manifest", HERE / "AndroidManifest.xml",
        "--java", BUILD / "gen", "-A", BUILD / "assets", "--min-sdk-version", "24", "--target-sdk-version", "34",
        "--version-code", version, "--version-name", "1.0", BUILD / "res.zip")
    sources = [*(HERE / "java").rglob("*.java"), *(BUILD / "gen").rglob("*.java")]
    run("javac", "-encoding", "utf-8", "-source", "8", "-target", "8", "-Xlint:-options", "-nowarn",
        "-classpath", ANDROID_JAR, "-d", BUILD / "classes", *sources)
    run(TOOLS / f"d8{BAT}", "--release", "--min-api", "24", "--lib", ANDROID_JAR, "--output", BUILD / "dex",
        *(BUILD / "classes").rglob("*.class"))
    with zipfile.ZipFile(BUILD / "base.apk", "a", zipfile.ZIP_DEFLATED) as apk:
        apk.write(BUILD / "dex" / "classes.dex", "classes.dex")
    run(TOOLS / f"zipalign{EXE}", "-f", "-p", "4", BUILD / "base.apk", BUILD / "aligned.apk")
    run(TOOLS / f"apksigner{BAT}", "sign", "--ks", KEYSTORE, "--ks-key-alias", "androiddebugkey",
        "--ks-pass", "pass:android", "--key-pass", "pass:android", "--out", OUT, BUILD / "aligned.apk")
    run(TOOLS / f"apksigner{BAT}", "verify", OUT)
    OUT.with_suffix(".apk.idsig").unlink(missing_ok=True)
    shutil.rmtree(BUILD, ignore_errors=True)  # ichida kalitlar ochiq turmasin
    print(f"Tayyor: {OUT} ({OUT.stat().st_size / 1e6:.1f} MB, {count} ta o'yin fayli)")


if __name__ == "__main__":
    main()
