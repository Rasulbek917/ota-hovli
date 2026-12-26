// Kirish kinosining ovozlari: faqat ElevenLabs. Har gap bir marta yaratiladi va qurilmada saqlanadi
// (kredit qayta sarflanmaydi). O'yinchining o'z kaliti bo'lsa so'rov to'g'ridan-to'g'ri ketadi,
// aks holda kompyuterdagi kalitlar.env orqali (/api/ovoz).
import { voiceChain } from "./aicore.js";
import { own } from "./kalit.js";

const narrator = (text) => ({ text, female: true, voice: 0, mood: "tinch" });
const father = (text) => ({ text, female: false, voice: 0, mood: "xafa" });

/** Kino gaplari, kadrlar tartibida. */
export const LINES = [
  narrator("Xorazm. Tog‘ etagidagi kichik qishloq."),
  father("Yer mehnatni yaxshi ko‘radi, o‘g‘lim. Unga bersang, senga qaytaradi."),
  narrator("Bir kuni kechqurun otangiz dalada yiqildi."),
  father("O‘g‘lim… yaqinroq kel. Vaqtim oz qoldi."),
  father("Shu hovlini sotma. G‘ani boydan qarzim bor — uni uzgin, el oldida yuzing yorug‘ bo‘lsin."),
  father("Yerni tashlama. Hech kimga yomonlik qilma. Men sendan roziman, bolam…"),
  narrator("O‘sha tunda otangiz olamdan o‘tdi."),
  narrator("Ertasiga butun mahalla uni so‘nggi yo‘lga kuzatdi."),
  { text: "Boshing sog‘ bo‘lsin, yigit. Lekin qarz qoldi: olti kunda yuz ming so‘m berasan.", female: false, voice: 3, mood: "tinch" },
  narrator("Endi hammasi o‘zingizga bog‘liq."),
];

// ---------------------------------------------------------------- qurilma xotirasi
let base = null;
const open = () => (base ??= new Promise((resolve) => {
  try {
    const req = indexedDB.open("oyin-ovoz", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("gap");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  } catch {
    resolve(null);
  }
}));

/** Xotira yopiq bo'lsa (maxfiy oyna) ovoz har safar qayta so'raladi, o'yin to'xtamaydi. */
async function store(mode, run) {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = run(db.transaction("gap", mode).objectStore("gap"));
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
const id = (line) => JSON.stringify([line.female, line.voice, line.mood, line.text]);

// ---------------------------------------------------------------- yaratish
async function ask(line) {
  const c = own();
  // boshqa xizmat ovozi ishlatilmaydi: faqat ElevenLabs
  if (c?.ELEVENLABS_API_KEY) return voiceChain({ ...c, OPENAI_API_KEY: "", GEMINI_API_KEY: "" }, line);
  const res = await fetch("/api/ovoz", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...line, keep: true, only: "elevenlabs" }) });
  if (!res.ok) throw Object.assign(new Error("ovoz"), { code: (await res.json().catch(() => ({}))).xato ?? "ovoz-kalit-yoq" });
  return new Uint8Array(await res.arrayBuffer());
}

let current = null, last = Promise.resolve();

/**
 * Gaplarni navbat bilan tayyorlaydi (bepul tarif bir vaqtda ikkitagina so'rov oladi).
 * lines[i] - i-gapning mp3 baytlari yoki null; done - { ready, total, code }.
 */
export function prepare() {
  if (current) return current;
  const give = [];
  const lines = LINES.map((_, i) => new Promise((resolve) => { give[i] = resolve; }));
  const before = last;
  const done = (async () => {
    await before; // oldingi urinish tugasin: bir gap ikki marta yaratilmaydi
    let ready = 0, code = null;
    for (const [i, line] of LINES.entries()) {
      let audio = await store("readonly", (s) => s.get(id(line)));
      if (!audio && !code) {
        try {
          audio = await ask(line);
          await store("readwrite", (s) => s.put(audio, id(line)));
        } catch (error) {
          code = error.code ?? "ovoz-aloqa"; // limit yoki kalit xatosi: qolganlari so'ralmaydi
        }
      }
      if (audio) ready++;
      give[i](audio ?? null);
    }
    if (code && current?.done === done) current = null; // keyingi safar qayta uriniladi
    return { ready, total: LINES.length, code };
  })();
  last = done.catch(() => {});
  return (current = { lines, done });
}

/** Kalit almashganda: yo'q gaplar yangi kalit bilan yaratiladi. */
export function renew() {
  current = null;
  return prepare();
}
