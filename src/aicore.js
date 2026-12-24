// Sun'iy intellekt va ovoz xizmatlari bilan gaplashish. Bitta kod ikki joyda ishlaydi:
// serverda (ai.js, kalitlar.env) va brauzerda (o'yinchi o'zi kiritgan kalitlar, so'rov to'g'ridan-to'g'ri ketadi).

export const DEFAULTS = {
  OPENAI_MODEL: "gpt-6-luna",
  OPENAI_OVOZ_MODEL: "gpt-4o-mini-tts", // OpenAI buni 2027-01-06 da o'chiradi: keyin zanjir Gemini ovoziga o'tadi
  OPENAI_ESHITISH_MODEL: "gpt-transcribe",
  OPENROUTER_MODEL: "google/gemini-3.8-flash",
  GEMINI_MODEL: "gemini-3.5-flash-lite", // yengil model: uzun so'rovga ham bir necha soniyada javob beradi
  GEMINI_OVOZ_MODEL: "gemini-3.8-flash-lite-tts",
  OVOZ_MODEL: "eleven_v4_turbo",
};

export const hasVoice = (c) => !!(c.ELEVENLABS_API_KEY || c.OPENAI_API_KEY || c.GEMINI_API_KEY);
export const isWav = (bytes) => bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
const fromBase64 = (text) => Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0));
function toBase64(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}
/** O'yindan kelgan suhbatni xizmatlarga yuboriladigan shaklga keltiradi. */
export const tidy = (messages) => (Array.isArray(messages) ? messages : [])
  .slice(-20)
  .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content).slice(0, 600) }));

export const provider = (c) => (c.OPENAI_API_KEY ? "openai" : c.OPENROUTER_API_KEY ? "openrouter" : c.GEMINI_API_KEY ? "gemini" : null);

export class Fail extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

/** Tashqi xizmat xatosini o'yinga tushunarli kodga aylantiradi (kalit yoki javob matni chiqmaydi). */
async function send(url, options, who, ms = 20000) {
  let res;
  try {
    res = await fetch(url, { ...options, signal: AbortSignal.timeout(ms) });
  } catch {
    throw new Fail(502, `${who}-aloqa`);
  }
  if (res.ok) return res;
  const detail = (await res.text().catch(() => "")).slice(0, 300);
  console.warn(`${who}: ${res.status} ${detail}`);
  const code = /paid_plan_required/.test(detail) ? "tarif" : /quota_exceeded/.test(detail) ? "limit" : res.status === 401 || res.status === 403 || /API.?key not valid|invalid_api_key/i.test(detail) ? "kalit" : res.status === 402 || res.status === 429 || /quota|credit/i.test(detail) ? "limit" : res.status === 500 || res.status === 503 ? "band" : "xato";
  throw Object.assign(new Fail(502, `${who}-${code}`), { http: res.status, missing: /missing_permissions/.test(detail) });
}

// ---------------------------------------------------------------- zaxira zanjiri
const resting = new Map(); // ishlamay qolgan xizmat bir muddat chetlab o'tiladi

/**
 * Xizmatlarni navbat bilan sinaydi: biri tugasa yoki ishlamasa keyingisi javob beradi.
 * steps: [nom, kalit, ishga tushirish]. Kalit almashsa, xizmat darhol qayta sinaladi.
 */
async function chain(kind, steps) {
  const usable = steps.filter(([, key]) => key);
  const asleep = ([name, key]) => (resting.get(`${kind}|${name}|${key}`) > Date.now() ? 1 : 0);
  let failed = null;
  // dam olayotganlar oxiriga: boshqa hammasi ishlamasa baribir sinab ko'riladi
  for (const [name, key, run] of usable.sort((a, b) => asleep(a) - asleep(b))) {
    try {
      const out = await run();
      resting.delete(`${kind}|${name}|${key}`);
      return out;
    } catch (error) {
      failed = error;
      // puli tugagan yoki kaliti yaroqsiz bo'lsa uzoqroq, band bo'lsa qisqa dam
      resting.set(`${kind}|${name}|${key}`, Date.now() + (/-(limit|kalit|tarif)$/.test(error.code) ? 300_000 : 30_000));
      console.warn(`${kind}: ${name} ishlamadi (${error.code ?? error.message})`);
    }
  }
  throw failed;
}

/** Model qo'shimcha sozlamani tanimasa (400), ularsiz qayta so'raydi. */
async function tolerant(url, headers, body, extra, who, ms) {
  const post = (data) => send(url, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(data) }, who, ms);
  try {
    return await post(extra(body));
  } catch (error) {
    if (error.http !== 400) throw error;
    return post(body);
  }
}

const bearer = (key) => ({ Authorization: `Bearer ${key}` });
const gemUrl = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
const gemKey = (c) => ({ "x-goog-api-key": c.GEMINI_API_KEY });
const textOf = (data) => data.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("") ?? "";

const must = (text, who) => {
  if (!text?.trim()) throw new Fail(502, `${who}-xato`);
  return text;
};

// ---------------------------------------------------------------- suhbat
/** Xarakter, xotira va qoidalar o'yindan keladi: qaysi xizmat javob bersa ham bir xil. */
export async function chat(c, system, messages) {
  const all = [{ role: "system", content: system }, ...messages];
  const openai = async () => {
    const res = await tolerant("https://api.openai.com/v1/chat/completions", bearer(c.OPENAI_API_KEY),
      { model: c.OPENAI_MODEL, messages: all },
      (b) => ({ ...b, response_format: { type: "json_object" }, reasoning_effort: "none", max_completion_tokens: 900 }), "ai", 12000);
    return must((await res.json()).choices?.[0]?.message?.content, "ai");
  };
  const openrouter = async () => {
    const ask = async (tokens) => {
      const res = await send("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { ...bearer(c.OPENROUTER_API_KEY), "Content-Type": "application/json", "X-Title": "Qishloq oyini" },
        body: JSON.stringify({
          model: c.OPENROUTER_MODEL,
          messages: all,
          response_format: { type: "json_object" },
          reasoning: { effort: "minimal" },
          max_tokens: tokens, // javob qisqa; katta son balansdan ko'proq joy band qiladi
        }),
      }, "ai", 12000);
      return must((await res.json()).choices?.[0]?.message?.content, "ai");
    };
    try {
      return await ask(450);
    } catch (error) {
      if (error.http !== 402) throw error;
      return ask(220); // balans kam qolgan: qisqaroq javob so'raladi
    }
  };
  const gemini = (model) => async () => {
    const config = { responseMimeType: "application/json", maxOutputTokens: 2000 };
    const res = await tolerant(gemUrl(model), gemKey(c),
      { systemInstruction: { parts: [{ text: system }] }, contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })), generationConfig: config },
      (b) => ({ ...b, generationConfig: { ...config, thinkingConfig: { thinkingLevel: model.includes("lite") ? "minimal" : "low" } } }), "ai", 12000);
    return must(textOf(await res.json()), "ai");
  };
  return chain("suhbat", [
    ["openai", c.OPENAI_API_KEY, openai],
    ["openrouter", c.OPENROUTER_API_KEY, openrouter],
    ...[...new Set([c.GEMINI_MODEL, "gemini-flash-lite-latest", "gemini-3.8-flash"])].map((m) => [m, c.GEMINI_API_KEY, gemini(m)]),
  ]);
}

// ---------------------------------------------------------------- ovoz
let voiceCache = { key: "", list: null };
const locked = new Set(); // bu tarifda ishlamaydigan ovozlar (bepul tarif: kutubxona ovozlari)

// kalitda "Voices: Read" ruxsati bo'lmasa: har hisobda bor tayyor ovozlar
const PREMADE = [
  ...["JBFqnCBsd6RMkjVDRZzb", "onwK4e9ZLuTAKqWW03F9", "nPczCjzI2devNBz1zQrb", "cjVigY5qzO86Huf0OWal", "iP95p4xoKVk53GoZ742B", "TX3LPaxmHKxFdv7VOQHJ"].map((id) => ({ voice_id: id, category: "premade", labels: { gender: "male" } })),
  ...["EXAVITQu4vr4xnSDxMaL", "XrExE9yKIg1WjnnlVkGX", "Xb7hH8MSUJpSbSDYk0k2", "pFZP5JQG7iQjIM7Kbwwq", "cgSgspJ2msm6clMCkdW9"].map((id) => ({ voice_id: id, category: "premade", labels: { gender: "female" } })),
];

/** Hisobdagi ovozlar jinsi bo'yicha. kalitlar.env da OVOZ_ERKAK / OVOZ_AYOL bilan tanlab qo'yish mumkin. */
async function voices(c, female) {
  const fixed = female ? c.OVOZ_AYOL : c.OVOZ_ERKAK;
  if (fixed) return fixed.split(",").map((s) => s.trim()).filter(Boolean);
  if (voiceCache.key !== c.ELEVENLABS_API_KEY) {
    let list;
    try {
      const res = await send("https://api.elevenlabs.io/v2/voices?page_size=100", { headers: { "xi-api-key": c.ELEVENLABS_API_KEY } }, "ovoz");
      list = (await res.json()).voices ?? [];
    } catch (error) {
      if (!error.missing) throw error;
      list = PREMADE;
    }
    voiceCache = { key: c.ELEVENLABS_API_KEY, list };
    locked.clear();
  }
  const gender = female ? "female" : "male";
  const open = voiceCache.list.filter((v) => !locked.has(v.voice_id));
  const match = open.filter((v) => v.labels?.gender === gender);
  const pool = match.length ? match : open;
  const premade = pool.filter((v) => v.category === "premade"); // tayyor ovozlar har qanday tarifda ishlaydi
  return (premade.length ? premade : pool).map((v) => v.voice_id);
}

const TAGS = { gazabda: "[shouting][angry] ", jahldor: "[angry] ", xursand: "[cheerful] ", xafa: "[sad] ", shivir: "[whispers] " };

async function speech(c, data) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const list = await voices(c, !!data.female);
    if (!list.length) break;
    const id = list[Math.abs(Math.trunc(Number(data.voice)) || 0) % list.length];
    try {
      return await record(c, id, data);
    } catch (error) {
      if (error.code !== "ovoz-tarif") throw error;
      locked.add(id); // keyingi ovoz sinab ko'riladi
    }
  }
  throw new Fail(502, "ovoz-tarif");
}

async function record(c, id, { text, mood }) {
  const tag = /^eleven_v[34]/.test(c.OVOZ_MODEL) ? TAGS[mood] ?? "" : "";
  const res = await send(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(id)}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": c.ELEVENLABS_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ text: tag + text, model_id: c.OVOZ_MODEL, language_code: "uz" }),
  }, "ovoz");
  return new Uint8Array(await res.arrayBuffer());
}

const OPENAI_VOICES = { false: ["ash", "ballad", "echo", "onyx", "verse", "cedar"], true: ["coral", "nova", "sage", "shimmer", "marin", "alloy"] };
const GEMINI_VOICES = { false: ["Puck", "Charon", "Fenrir", "Orus", "Enceladus", "Iapetus"], true: ["Kore", "Leda", "Aoede", "Callirrhoe", "Autonoe", "Despina"] };
const MOODS = { gazabda: "g‘azab bilan baqirib", jahldor: "jahl bilan", xursand: "quvnoq", xafa: "xafa ohangda", tinch: "xotirjam", shivir: "past ovozda shivirlab, o‘g‘ridek sir aytgandek" };
/** Har odamning o'z ovozi bor: raqami bir xil bo'lsa ovoz ham bir xil. */
const pickVoice = (list, data) => list[!!data.female][Math.abs(Math.trunc(Number(data.voice)) || 0) % 6];

async function openaiSpeech(c, data) {
  const res = await send("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { ...bearer(c.OPENAI_API_KEY), "Content-Type": "application/json" },
    body: JSON.stringify({ model: c.OPENAI_OVOZ_MODEL, input: data.text, voice: pickVoice(OPENAI_VOICES, data), response_format: "mp3", instructions: `O‘zbek tilida, qishloq odamidek tabiiy gapir, ${MOODS[data.mood] ?? MOODS.tinch}.` }),
  }, "ovoz");
  return new Uint8Array(await res.arrayBuffer());
}

async function geminiSpeech(c, data) {
  const res = await send(gemUrl(c.GEMINI_OVOZ_MODEL), {
    method: "POST",
    headers: { ...gemKey(c), "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: data.text }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: pickVoice(GEMINI_VOICES, data) } } } },
    }),
  }, "ovoz", 30000);
  const part = (await res.json()).candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
  if (!part) throw new Fail(502, "ovoz-xato");
  const audio = fromBase64(part.data);
  return isWav(audio) ? audio : wav(audio, Number(/rate=(\d+)/.exec(part.mimeType)?.[1]) || 24000);
}

/** Boshsiz PCM (16 bit, mono) brauzer o'ynaydigan WAV faylga aylanadi. */
function wav(pcm, rate) {
  const out = new Uint8Array(44 + pcm.length), view = new DataView(out.buffer);
  const word = (at, text) => { for (let i = 0; i < text.length; i++) out[at + i] = text.charCodeAt(i); };
  word(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

export const voiceChain = (c, data) => chain("ovoz", [
  ["elevenlabs", c.ELEVENLABS_API_KEY, () => speech(c, data)],
  ["openai", c.OPENAI_API_KEY, () => openaiSpeech(c, data)],
  ["gemini", c.GEMINI_API_KEY, () => geminiSpeech(c, data)],
]);

// ---------------------------------------------------------------- eshitish (mikrofon)
export const AUDIO = new Set(["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg"]);
const KIRILL = { а: "a", б: "b", в: "v", г: "g", д: "d", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "s", ч: "ch", ш: "sh", щ: "sh", ъ: "’", ы: "i", ь: "", э: "e", ю: "yu", я: "ya", ё: "yo", ў: "o‘", қ: "q", ғ: "g‘", ҳ: "h" };

/** Buyruqlar lotin yozuvida tanilgani uchun kirillcha javob lotinga o'giriladi. */
export const latin = (text) => text.replace(/[а-яёўқғҳ]/gi, (ch, i, all) => {
  const low = ch.toLowerCase();
  const out = low === "е" ? (i === 0 || /[^а-яё]|[аеёиоуэюяўъь]/i.test(all[i - 1]) ? "ye" : "e") : KIRILL[low] ?? ch;
  return ch === low ? out : out.charAt(0).toUpperCase() + out.slice(1);
});

export function listen(c, audio, type) {
  const file = () => new Blob([audio], { type });
  const name = `gap.${type.split("/")[1]}`;
  const elevenlabs = async () => {
    const form = new FormData();
    form.append("model_id", c.ESHITISH_MODEL ?? "scribe_v1"); // v1 o'zbekchani lotinda va aniqroq yozadi
    form.append("language_code", "uzb");
    form.append("tag_audio_events", "false");
    form.append("file", file(), name);
    const res = await send("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": c.ELEVENLABS_API_KEY }, body: form }, "eshitish");
    return (await res.json()).text ?? "";
  };
  const openai = async () => {
    const ask = async (language) => {
      const form = new FormData();
      form.append("model", c.OPENAI_ESHITISH_MODEL);
      if (language) form.append("languages[]", language);
      form.append("file", file(), name);
      const res = await send("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: bearer(c.OPENAI_API_KEY), body: form }, "eshitish");
      return (await res.json()).text ?? "";
    };
    try {
      return await ask("uz");
    } catch (error) {
      if (error.http !== 400) throw error;
      return ask(null); // til kodi qabul qilinmasa o'zi aniqlaydi
    }
  };
  const gemini = async () => {
    const res = await send(gemUrl(c.GEMINI_MODEL), {
      method: "POST",
      headers: { ...gemKey(c), "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [
          { text: "Audiodagi o‘zbekcha gapni lotin yozuvida aynan yozib ber. Faqat gapning o‘zini yoz. Gap bo‘lmasa bo‘sh qaytar." },
          { inlineData: { mimeType: type, data: toBase64(audio) } },
        ] }],
        generationConfig: { maxOutputTokens: 1000 },
      }),
    }, "eshitish");
    return textOf(await res.json());
  };
  return chain("eshitish", [
    ["elevenlabs", c.ELEVENLABS_API_KEY, elevenlabs],
    ["openai", c.OPENAI_API_KEY, openai],
    ["gemini", c.GEMINI_API_KEY, gemini],
  ]);
}
