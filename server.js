// Lokal server. Oddiy rejimda faqat shu kompyuterdan ochiladi.
// "node server.js --telefon": bir Wi-Fi'dagi telefon uchun HTTPS va kirish kodi bilan.
import { execFileSync } from "node:child_process";
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createSecureServer } from "node:https";
import { networkInterfaces } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { api } from "./ai.js";
import { tarmoq } from "./tarmoq.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT) || 5180;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json", ".ogg": "audio/ogg", ".mp3": "audio/mpeg",
  ".webmanifest": "application/manifest+json",
  ".apk": "application/vnd.android.package-archive",
};

function handle(req, res, options) {
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (path === "/api/tarmoq") return tarmoq(req, res, options);
  if (path.startsWith("/api/")) return api(req, res, path, root, options);
  if (path === "/") path = "/index.html";
  const file = resolve(join(root, path));
  // yashirin fayl va papkalar (.claude, sertifikat) hech qachon berilmaydi
  // android/ (yig'ish papkasi) ham berilmaydi: unda APK'ga qo'shiladigan kalitlar bo'lishi mumkin
  const hidden = file.slice(resolve(root).length).split(sep).some((part) => part.startsWith(".") || part.toLowerCase() === "android");
  const allowed = file.startsWith(resolve(root) + sep) && !hidden && types[extname(file)];
  try {
    if (!allowed || !statSync(file).isFile()) throw new Error("yoq");
  } catch {
    res.writeHead(404).end("Topilmadi");
    return;
  }
  res.writeHead(200, { "Content-Type": types[extname(file)], "Cache-Control": "no-cache" });
  createReadStream(file).pipe(res);
}

createServer((req, res) => handle(req, res, { hosts: [`localhost:${port}`, `127.0.0.1:${port}`], scheme: "http" }))
  .on("error", (error) => {
    // o'yin allaqachon ochiq bo'lsa ham telefon serveri ishga tushaveradi
    if (error.code !== "EADDRINUSE" || !process.argv.includes("--telefon")) throw error;
    console.log(`Kompyuterdagi o'yin allaqachon ochiq: http://localhost:${port}`);
    console.log("Do'stlar bilan birga o'ynash uchun avval boshqa o'yin oynalarini yoping va BIRGA-OYNASH.bat ni qayta oching.");
  })
  .listen(port, "127.0.0.1", () => console.log(`Oyin: http://localhost:${port}`));

// ---------------------------------------------------------------- telefon
/** O'z-o'ziga imzolangan sertifikat (mikrofon faqat HTTPS'da ishlaydi). openssl Git bilan birga keladi. */
function certificate(addresses) {
  const dir = join(root, ".tsert");
  const key = join(dir, "kalit.pem"), cert = join(dir, "sertifikat.pem");
  if (!existsSync(cert)) {
    mkdirSync(dir, { recursive: true });
    const names = ["DNS:localhost", "IP:127.0.0.1", ...addresses.map((a) => `IP:${a}`)].join(",");
    const tools = ["openssl", "C:/Program Files/Git/usr/bin/openssl.exe", "C:/Program Files/Git/mingw64/bin/openssl.exe"];
    const args = ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-days", "825", "-subj", "/CN=oyin", "-addext", `subjectAltName=${names}`];
    const made = tools.some((tool) => {
      try { execFileSync(tool, args, { stdio: "ignore" }); return true; } catch { return false; }
    });
    if (!made) throw new Error("openssl topilmadi: Git for Windows o'rnating.");
  }
  return { key: readFileSync(key), cert: readFileSync(cert) };
}

/** Kirish kodi bir marta tuziladi: telefon ilovasi server qayta yoqilganda ham ulanib qolaveradi. */
function access() {
  const file = join(root, ".tsert", "kirish.json");
  try {
    const saved = JSON.parse(readFileSync(file, "utf8"));
    if (/^\d{6}$/.test(saved.code) && /^[0-9a-f]{48}$/.test(saved.token)) return saved;
  } catch { /* birinchi ishga tushirish */ }
  const made = { code: String(randomInt(100000, 1000000)), token: randomBytes(24).toString("hex") };
  mkdirSync(join(root, ".tsert"), { recursive: true });
  writeFileSync(file, JSON.stringify(made));
  return made;
}

function phone() {
  const securePort = Number(process.env.TELEFON_PORT) || 5443;
  const addresses = Object.values(networkInterfaces()).flat()
    .filter((n) => n && n.family === "IPv4" && !n.internal && !n.address.startsWith("169.254."))
    .map((n) => n.address);
  const { code, token } = access();
  const hosts = ["127.0.0.1", "localhost", ...addresses].map((a) => `${a}:${securePort}`);
  let wrong = 0;
  const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

  createSecureServer(certificate(addresses), (req, res) => {
    const given = /(?:^|;\s*)oyin=([0-9a-f]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "";
    if (same(given, token)) return handle(req, res, { hosts, scheme: "https" });
    // Wi-Fi'dagi begonalar o'yinga (va AI kreditiga) kira olmaydi: kod so'raladi
    const kod = new URL(req.url, "https://localhost").searchParams.get("kod");
    if (kod && wrong < 10) {
      if (same(kod, code)) {
        res.writeHead(302, { Location: "/", "Set-Cookie": `oyin=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400` }).end();
        return;
      }
      wrong++;
    }
    res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" }).end(
      `<!doctype html><meta name="viewport" content="width=device-width"><body style="font:18px system-ui;padding:24px">
<p>${wrong >= 10 ? "Juda ko‘p noto‘g‘ri urinish. Serverni qayta ishga tushiring." : "Kompyuter oynasidagi 6 xonali kodni kiriting."}</p>
<form><input name="kod" inputmode="numeric" autocomplete="off" style="font-size:24px;width:7em"> <button style="font-size:20px">Kirish</button></form>`);
  }).listen(securePort, process.env.TELEFON_HOST || "0.0.0.0", () => {
    console.log("\nTelefon uchun (telefon va kompyuter bitta Wi-Fi'da bo'lsin):");
    if (!addresses.length) console.log("  Tarmoq topilmadi. Wi-Fi'ga ulaning va qayta ishga tushiring.");
    for (const a of addresses) console.log(`  https://${a}:${securePort}/?kod=${code}`);
    console.log(`Kirish kodi: ${code}`);
    if (existsSync(join(root, "Qishloq.apk")) && addresses.length) console.log(`Ilovani telefonga yuklash: kod bilan kirgach https://${addresses[0]}:${securePort}/Qishloq.apk`);
    console.log("Telefon 'xavfsiz emas' desa: Qo'shimcha -> Davom etish (sertifikat shu kompyuterniki).");
    console.log("Windows ruxsat so'rasa, faqat xususiy (uy) tarmog'iga ruxsat bering.\n");
  });
}

if (process.argv.includes("--telefon")) phone();
