// Server tomondagi vositachi: shu kompyuterdagi o'yin uchun kalitlar.env dagi kalitlar ishlatiladi.
// Kalitlar brauzerga hech qachon yuborilmaydi. Xizmatlar bilan ishlash: src/aicore.js.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AUDIO, chat, DEFAULTS, Fail, hasVoice, isWav, latin, listen, provider, tidy, voiceChain } from "./src/aicore.js";

/** Har so'rovda qayta o'qiladi: kalit yozilgandan keyin serverni o'chirib yoqish shart emas. */
function config(root) {
  const out = { ...DEFAULTS };
  try {
    for (const line of readFileSync(join(root, "kalitlar.env"), "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m && m[2]) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch { /* fayl yo'q: AI o'chiq */ }
  return out;
}

// ---------------------------------------------------------------- so'rovlar
function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(data));
}

async function body(req, limit = 24000) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    if ((size += part.length) > limit) throw new Fail(413, "katta");
    parts.push(part);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch {
    throw new Fail(400, "json");
  }
}

/** /api/... so'rovlari. Boshqa saytlar kalit hisobidan foydalana olmasin: faqat shu o'yin sahifasidan. */
export async function api(req, res, path, root, { hosts, scheme }) {
  try {
    const host = req.headers.host;
    if (!hosts.includes(host)) throw new Fail(403, "begona");
    // kalitlar.env faqat shu kompyuterdagi o'yin uchun (http, 127.0.0.1). Wi-Fi'dan kirganlar va telefon
    // o'z kalitini kiritadi: ularning so'rovi server egasining hisobidan ketmaydi.
    const c = scheme === "http" ? config(root) : { ...DEFAULTS };
    if (path === "/api/holat" && req.method === "GET") return json(res, 200, { ai: provider(c), ovoz: hasVoice(c) });
    if (req.method !== "POST" || req.headers.origin !== `${scheme}://${host}` || !req.headers["content-type"]?.startsWith("application/json")) throw new Fail(403, "begona");
    const data = await body(req, path === "/api/eshit" ? 1_500_000 : 24000);
    if (path === "/api/eshit") {
      const type = AUDIO.has(data.type) ? data.type : null;
      const audio = typeof data.audio === "string" ? Buffer.from(data.audio, "base64") : null;
      if (!type || !audio?.length) throw new Fail(400, "bosh");
      if (!hasVoice(c)) throw new Fail(503, "eshitish-kalit-yoq");
      return json(res, 200, { text: latin((await listen(c, audio, type)).trim()).slice(0, 300) });
    }
    if (path === "/api/suhbat") {
      if (!provider(c)) throw new Fail(503, "ai-kalit-yoq");
      const messages = tidy(data.messages);
      if (typeof data.system !== "string" || !messages.length) throw new Fail(400, "bosh");
      return json(res, 200, { text: await chat(c, data.system.slice(0, 7000), messages) });
    }
    if (path === "/api/ovoz") {
      // kino ovozi faqat ElevenLabs'dan so'raladi: boshqa xizmatga o'tib ketmaydi
      const speaker = data.only === "elevenlabs" ? { ...c, OPENAI_API_KEY: "", GEMINI_API_KEY: "" } : c;
      if (!hasVoice(speaker)) throw new Fail(503, "ovoz-kalit-yoq");
      if (typeof data.text !== "string" || !data.text.trim()) throw new Fail(400, "bosh");
      const text = data.text.slice(0, 400);
      // takrorlanadigan bozor gaplari diskda saqlanadi: ElevenLabs krediti bir marta ketadi
      const dir = join(root, "ovoz_kesh");
      const file = data.keep === true && join(dir, `${createHash("sha1").update(`${c.OVOZ_MODEL}|${!!data.female}|${Number(data.voice) || 0}|${text}`).digest("hex")}.mp3`);
      let audio = null;
      if (file) try { audio = readFileSync(file); } catch { /* hali yo'q */ }
      if (!audio) {
        audio = Buffer.from(await voiceChain(speaker, { ...data, text }));
        if (file) try { mkdirSync(dir, { recursive: true }); writeFileSync(file, audio); } catch { /* saqlanmasa ham ovoz chiqadi */ }
      }
      const format = isWav(audio) ? "audio/wav" : "audio/mpeg";
      res.writeHead(200, { "Content-Type": format, "Cache-Control": "no-store" }).end(audio);
      return;
    }
    throw new Fail(404, "topilmadi");
  } catch (error) {
    if (!(error instanceof Fail)) console.error(error);
    if (!res.headersSent) json(res, error.status ?? 500, { xato: error.code ?? "server" });
  }
}
