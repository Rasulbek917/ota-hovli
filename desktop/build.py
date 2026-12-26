"""Kompyuter dasturini yig'adi (Windows'da ishga tushiriladi):  python desktop/build.py

Kerak: dasturlar/kesh/ ichida Electron'ning rasmiy arxivlari (github.com/electron/electron/releases).
Natija dasturlar/ papkasida: Windows o'rnatgichi va Mac (Apple Silicon) arxivi.
AI kalitlari qo'shilmaydi: dasturni do'stga bersa bo'ladi, har kim o'z kalitini o'yinda kiritadi.
"""
import ctypes
import json
import plistlib
import re
import shutil
import stat
import struct
import subprocess
import sys
import time
import zipfile
from ctypes import wintypes
from pathlib import Path

from PIL import Image, ImageDraw

VERSION = "45.8.2"
NAME = "Ota Hovli"
APP_ID = "uz.qishloq.otahovli"
ROOT = Path(__file__).resolve().parent.parent
HERE = ROOT / "desktop"
OUT = ROOT / "dasturlar"
KESH = OUT / "kesh"
TMP = OUT / "tmp"
CSC = Path(r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe")


def electron(platform):
    path = KESH / f"electron-v{VERSION}-{platform}.zip"
    if not path.exists():
        sys.exit(f"Yo'q: {path}\nOling: https://github.com/electron/electron/releases/tag/v{VERSION}")
    return path


def app_files():
    """Dastur ichiga kiradigan fayllar: (ichki yo'l, mazmun)."""
    yield "package.json", json.dumps({"name": "ota-hovli", "productName": NAME, "version": "1.0.0", "main": "main.js"}).encode()
    yield "main.js", (HERE / "main.js").read_bytes()
    yield "icon.ico", (TMP / "icon.ico").read_bytes()
    for file in sorted((ROOT / "dist").rglob("*")):
        if file.is_file():
            yield f"web/{file.relative_to(ROOT / 'dist').as_posix()}", file.read_bytes()


def icons():
    art = Image.open(ROOT / "icons" / "icon-512.png").convert("RGBA").resize((1024, 1024), Image.LANCZOS)

    def rounded(size, radius):
        mask = Image.new("L", (size * 4, size * 4), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius * 4, fill=255)
        tile = art.resize((size, size), Image.LANCZOS)
        tile.putalpha(mask.resize((size, size), Image.LANCZOS))
        return tile

    sizes = [(s, s) for s in (16, 24, 32, 48, 64, 128, 256)]
    rounded(256, 48).save(TMP / "icon.ico", sizes=sizes, bitmap_format="bmp")
    mac = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))  # Mac belgisi atrofida bo'sh joy bilan turadi
    mac.alpha_composite(rounded(824, 185), (100, 100))
    mac.save(TMP / "oyin.icns")


def set_exe_icon(exe, ico):
    """electron.exe ichidagi belgini o'yinnikiga almashtiradi (Windows'ning o'z API'si)."""
    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.LoadLibraryExW.restype = wintypes.HMODULE
    k.LoadLibraryExW.argtypes = [wintypes.LPCWSTR, wintypes.HANDLE, wintypes.DWORD]
    name_cb = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HMODULE, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p)
    lang_cb = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HMODULE, ctypes.c_void_p, ctypes.c_void_p, wintypes.WORD, ctypes.c_void_p)
    k.EnumResourceNamesW.argtypes = [wintypes.HMODULE, ctypes.c_void_p, name_cb, ctypes.c_void_p]
    k.EnumResourceLanguagesW.argtypes = [wintypes.HMODULE, ctypes.c_void_p, ctypes.c_void_p, lang_cb, ctypes.c_void_p]
    k.FreeLibrary.argtypes = [wintypes.HMODULE]
    k.BeginUpdateResourceW.restype = wintypes.HANDLE
    k.BeginUpdateResourceW.argtypes = [wintypes.LPCWSTR, wintypes.BOOL]
    k.UpdateResourceW.argtypes = [wintypes.HANDLE, ctypes.c_void_p, ctypes.c_void_p, wintypes.WORD, ctypes.c_char_p, wintypes.DWORD]
    k.EndUpdateResourceW.argtypes = [wintypes.HANDLE, wintypes.BOOL]
    RT_ICON, RT_GROUP_ICON = 3, 14

    module = k.LoadLibraryExW(str(exe), None, 0x2)
    if not module:
        raise ctypes.WinError(ctypes.get_last_error())
    groups = []  # (nomi: son yoki matn, tili)

    def on_name(_m, _t, name, _p):
        key = name if name < 0x10000 else ctypes.wstring_at(name)

        def on_lang(_m2, _t2, _n2, lang, _p2):
            groups.append((key, lang))
            return True

        k.EnumResourceLanguagesW(module, RT_GROUP_ICON, name, lang_cb(on_lang), None)
        return True

    k.EnumResourceNamesW(module, RT_GROUP_ICON, name_cb(on_name), None)
    k.FreeLibrary(module)

    data = ico.read_bytes()
    count = struct.unpack_from("<H", data, 4)[0]
    images, directory = [], struct.pack("<HHH", 0, 1, count)
    for i in range(count):
        head = data[6 + i * 16: 18 + i * 16]  # o'lcham, rang, bit va hajm
        size, offset = struct.unpack_from("<II", data, 14 + i * 16)
        images.append(data[offset: offset + size])
        directory += head + struct.pack("<H", i + 1)

    update = k.BeginUpdateResourceW(str(exe), False)
    if not update:
        raise ctypes.WinError(ctypes.get_last_error())
    ok = True
    for key, lang in groups or [(1, 1033)]:
        name = ctypes.c_void_p(key) if isinstance(key, int) else ctypes.cast(ctypes.c_wchar_p(key), ctypes.c_void_p)
        for i, image in enumerate(images):
            ok &= bool(k.UpdateResourceW(update, RT_ICON, i + 1, lang, image, len(image)))
        ok &= bool(k.UpdateResourceW(update, RT_GROUP_ICON, name, lang, directory, len(directory)))
    if not k.EndUpdateResourceW(update, False) or not ok:
        raise ctypes.WinError(ctypes.get_last_error())


def compile_cs(source, out, extra=()):
    refs = ["System.Windows.Forms.dll", "System.Drawing.dll", "Microsoft.CSharp.dll", "System.Core.dll",
            "System.IO.Compression.dll", "System.IO.Compression.FileSystem.dll"]
    cmd = [str(CSC), "/nologo", "/target:winexe", "/optimize+", "/codepage:65001", f"/out:{out}",
           f"/win32icon:{TMP / 'icon.ico'}", *[f"/r:{r}" for r in refs], *extra, str(source)]
    done = subprocess.run(cmd, capture_output=True, text=True, errors="replace")
    if done.returncode:
        sys.exit(done.stdout + done.stderr)


def windows():
    stage = TMP / "win"
    with zipfile.ZipFile(electron("win32-x64")) as z:
        z.extractall(stage)
    (stage / "resources" / "default_app.asar").unlink()
    for pak in (stage / "locales").glob("*.pak"):  # Chromium'ning o'z matnlari: inglizcha va ruscha yetadi
        if pak.stem not in ("en-US", "ru"):
            pak.unlink()
    for name, data in app_files():
        target = stage / "resources" / "app" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    exe = stage / f"{NAME}.exe"
    (stage / "electron.exe").rename(exe)
    set_exe_icon(exe, TMP / "icon.ico")
    compile_cs(HERE / "Ochirish.cs", stage / "Ochirish.exe")
    payload = TMP / "app.zip"
    with zipfile.ZipFile(payload, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for file in sorted(stage.rglob("*")):
            if file.is_file():
                z.write(file, file.relative_to(stage).as_posix())
    setup = OUT / "Ota-Hovli-Setup.exe"
    compile_cs(HERE / "Setup.cs", setup, [f"/resource:{payload},app.zip"])
    return setup


GUIDE = """OTA HOVLI - Mac uchun o'rnatish

1. Shu arxivni oching (ikki marta bosing).
2. "Ota Hovli" ni "Applications" (Dasturlar) papkasiga suring.
3. Terminal dasturini oching, quyidagi qatorni qo'yib, Enter bosing:

xattr -cr "/Applications/Ota Hovli.app" && codesign --force --deep --sign - "/Applications/Ota Hovli.app"

4. "Ota Hovli" ni oching.

3-qadam nega kerak: dastur Apple'da ro'yxatdan o'tkazilmagan (bu pullik), shuning uchun macOS uni
"buzilgan" yoki "noma'lum dasturchi" deb to'sadi. Buyruq shu belgini olib, dasturni shu Mac uchun imzolaydi.

Bu arxiv M1/M2/M3/M4 li (Apple Silicon) Mac uchun. Eski Intel Mac'da ishlamaydi.
Boshqaruv: to'liq ekran - F11 yoki View menyusi. Chiqish - Cmd+Q.
"""


def mac_name(path):
    """Electron.app ichidagi yo'lni o'yin nomiga o'tkazadi (yordamchi dasturlar ham)."""
    if path == "Contents/MacOS/Electron":
        return f"Contents/MacOS/{NAME}"
    helper = re.match(r"Contents/Frameworks/Electron Helper( \(\w+\))?\.app/(.*)$", path)
    if not helper:
        return path
    full = f"{NAME} Helper{helper[1] or ''}"
    rest = helper[2].replace(f"Contents/MacOS/Electron Helper{helper[1] or ''}", f"Contents/MacOS/{full}")
    return f"Contents/Frameworks/{full}.app/{rest}"


def mac_plist(path, data):
    helper = re.match(r"Contents/Frameworks/Electron Helper( \(\w+\))?\.app/Contents/Info\.plist$", path)
    if path != "Contents/Info.plist" and not helper:
        return data
    info = plistlib.loads(data)
    if helper:
        kind = helper[1] or ""
        full = f"{NAME} Helper{kind}"
        info.update(CFBundleName=full, CFBundleDisplayName=full, CFBundleExecutable=full,
                    CFBundleIdentifier=f"{APP_ID}.helper{''.join(c for c in kind if c.isalpha()).lower()}")
    else:
        info.update(CFBundleName=NAME, CFBundleDisplayName=NAME, CFBundleExecutable=NAME, CFBundleIdentifier=APP_ID,
                    CFBundleIconFile="oyin.icns", CFBundleShortVersionString="1.0.0", CFBundleVersion="1.0.0",
                    NSMicrophoneUsageDescription="Qishloqdagilar bilan ovoz chiqarib gaplashish uchun mikrofon kerak.")
        info.pop("ElectronAsarIntegrity", None)
    return plistlib.dumps(info)


def mac(arch, label):
    target = OUT / f"Ota-Hovli-Mac-{label}.zip"
    bundle = f"{NAME}.app/"
    # arxiv yoyilmasdan qayta yoziladi: Windows'da yoyilsa havolalar va ishga tushirish huquqi yo'qoladi
    with zipfile.ZipFile(electron(f"darwin-{arch}")) as src, zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as out:
        now = time.localtime()[:6]

        def put(name, data, attr, date=now):
            info = zipfile.ZipInfo(name, date_time=date)
            info.create_system = 3  # unix: huquqlar va havolalar saqlanadi
            info.external_attr = attr
            plain = stat.S_ISREG(attr >> 16)
            info.compress_type = zipfile.ZIP_DEFLATED if plain else zipfile.ZIP_STORED
            out.writestr(info, data)

        regular = (stat.S_IFREG | 0o644) << 16
        for item in src.infolist():
            if item.filename in ("LICENSE", "LICENSES.chromium.html"):
                put(f"{bundle}Contents/Resources/{item.filename}", src.read(item), regular)
            if not item.filename.startswith("Electron.app/"):
                continue
            path = item.filename[len("Electron.app/"):]
            if path in ("Contents/Resources/default_app.asar", "Contents/Resources/electron.icns"):
                continue
            put(bundle + mac_name(path), mac_plist(path, src.read(item)), item.external_attr, item.date_time)
        for name, data in app_files():
            if name != "icon.ico":
                put(f"{bundle}Contents/Resources/app/{name}", data, regular)
        put(f"{bundle}Contents/Resources/oyin.icns", (TMP / "oyin.icns").read_bytes(), regular)
        put("Ornatish yoriqnomasi.txt", GUIDE.encode("utf-8-sig"), regular)
    return target


def main():
    subprocess.run(["node", "web-build.mjs"], cwd=ROOT, check=True)
    shutil.rmtree(TMP, ignore_errors=True)
    TMP.mkdir(parents=True)
    icons()
    # "python desktop/build.py" hammasini, "... windows" yoki "... mac" bittasini yig'adi
    wanted = sys.argv[1:] or ["windows", "mac"]
    makers = {"windows": windows, "mac": lambda: mac("arm64", "AppleSilicon")}  # eski Intel Mac kerak emas
    for kind in wanted:
        made = makers[kind]()
        print(f"Tayyor: {made.relative_to(ROOT).as_posix()} ({made.stat().st_size / 1e6:.0f} MB)")


if __name__ == "__main__":
    main()
