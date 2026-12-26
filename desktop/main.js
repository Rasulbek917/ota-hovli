// Kompyuter dasturi (Windows va Mac): o'yin fayllari dastur ichidan "app://" manzilida ochiladi.
// Shunda saqlangan o'yin qoladi, do'st bilan aloqa va mikrofon brauzerdagidek ishlaydi.
const { app, BrowserWindow, Menu, protocol, session, shell, systemPreferences } = require("electron");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const ROOT = path.join(__dirname, "web");
const ORIGIN = "app://ota-hovli";
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".mp3": "audio/mpeg",
  ".wasm": "application/wasm",
};

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);
app.setName("Ota Hovli");
app.setAppUserModelId("uz.qishloq.otahovli");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

if (!app.requestSingleInstanceLock()) app.quit();

// faqat o'yin fayllari beriladi: "web" papkasidan tashqariga chiqib bo'lmaydi
async function serve(request) {
  const url = new URL(request.url);
  const file = path.join(ROOT, path.normalize(decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)));
  const type = TYPES[path.extname(file)];
  if (url.host !== "ota-hovli" || !file.startsWith(ROOT + path.sep) || !type) return new Response(null, { status: 404 });
  try {
    return new Response(await readFile(file), { headers: { "Content-Type": type } });
  } catch {
    return new Response(null, { status: 404 });
  }
}

const outside = (url) => { if (url.startsWith("https://")) shell.openExternal(url); };

function open() {
  const win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 900, minHeight: 560,
    title: "Ota Hovli", backgroundColor: "#2e3e68", autoHideMenuBar: true, show: false,
    icon: process.platform === "win32" ? path.join(__dirname, "icon.ico") : undefined,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  win.once("ready-to-show", () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { outside(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith(`${ORIGIN}/`)) return;
    event.preventDefault();
    outside(url);
  });
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || input.key !== "F11") return;
    event.preventDefault();
    win.setFullScreen(!win.isFullScreen());
  });
  win.on("close", () => session.defaultSession.flushStorageData()); // saqlangan o'yin diskka yozilsin
  win.loadURL(`${ORIGIN}/index.html`);
}

app.on("second-instance", () => {
  const [win] = BrowserWindow.getAllWindows();
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  protocol.handle("app", serve);
  // o'yinga kerakli ruxsatlargina: mikrofon, sichqonchani ushlash, to'liq ekran, havolani nusxalash
  const allowed = new Set(["media", "pointerLock", "fullscreen", "clipboard-sanitized-write"]);
  const ours = (url) => String(url ?? "").startsWith(ORIGIN);
  session.defaultSession.setPermissionCheckHandler((_wc, permission, origin) => ours(origin) && allowed.has(permission));
  session.defaultSession.setPermissionRequestHandler(async (wc, permission, done, details) => {
    let ok = ours(details.requestingUrl || wc.getURL()) && allowed.has(permission) && !details.mediaTypes?.includes("video");
    if (ok && permission === "media" && process.platform === "darwin") ok = await systemPreferences.askForMediaAccess("microphone");
    done(ok);
  });
  // Mac'da menyu kerak: busiz Cmd+V bilan kalit yoki xona kodini qo'yib bo'lmaydi
  Menu.setApplicationMenu(process.platform === "darwin"
    ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }, { role: "viewMenu" }, { role: "windowMenu" }])
    : null);
  open();
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) open(); });
});

app.on("window-all-closed", () => app.quit());
