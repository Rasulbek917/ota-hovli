// O'yinchining o'z AI kalitlari: shu qurilmada saqlanadi va so'rov faqat tegishli xizmatning o'ziga ketadi.
import { DEFAULTS } from "./aicore.js";

const STORE = "oyin-kalitlar", SKIPPED = "oyin-kalitsiz";

export const FIELDS = [
  { id: "OPENROUTER_API_KEY", name: "OpenRouter", gives: "suhbat", where: "openrouter.ai/keys" },
  { id: "OPENAI_API_KEY", name: "OpenAI", gives: "suhbat, ovoz, mikrofon", where: "platform.openai.com/api-keys" },
  { id: "GEMINI_API_KEY", name: "Gemini", gives: "suhbat, ovoz, mikrofon (bepul tarifi bor)", where: "aistudio.google.com/apikey" },
  { id: "ELEVENLABS_API_KEY", name: "ElevenLabs", gives: "eng tabiiy ovoz, mikrofon", where: "elevenlabs.io/app/settings/api-keys" },
];

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); return true; } catch { return false; } };

export function saved() {
  try { return JSON.parse(read(STORE)) ?? {}; } catch { return {}; }
}

/** O'yinchi kalitlari bilan sozlama; birorta ham kiritilmagan bo'lsa null (unda server ishlatiladi). */
export function own() {
  const keys = saved();
  return FIELDS.some((f) => keys[f.id]) ? { ...DEFAULTS, ...keys } : null;
}

// kalitning ko'rinishidan qaysi xizmatniki ekani bilinadi
const SHAPES = [
  ["OPENROUTER_API_KEY", /sk-or-[\w-]{20,}/],
  ["GEMINI_API_KEY", /AIza[\w-]{30,}|AQ\.[\w.-]{20,}/],
  ["ELEVENLABS_API_KEY", /sk_[A-Za-z0-9]{20,}/],
  ["OPENAI_API_KEY", /sk-(?!or-)[\w-]{20,}/],
];
export const owner = (key) => SHAPES.find(([, shape]) => new RegExp(`^(?:${shape.source})$`).test(key))?.[0] ?? null;
const nameOf = (id) => FIELDS.find((f) => f.id === id).name;

/** Nusxa olishda qo'shilib qoladigan bo'shliq, ko'rinmas belgi, qo'shtirnoq, izoh va "NOMI=" qismini olib tashlaydi. */
export function clean(text) {
  const raw = String(text ?? "").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").trim();
  const joined = raw.replace(/^[A-Z_]+\s*[=:]\s*/, "").replace(/^Bearer\s+/i, "").replace(/^["'`“”«]+|["'`“”».,;]+$/g, "").replace(/\s+/g, "");
  if (owner(joined)) return joined;
  // kalit gap ichida kelgan bo'lsa, o'zini ajratib oladi
  for (const [, shape] of SHAPES) {
    const found = shape.exec(raw);
    if (found) return found[0];
  }
  return joined;
}

/** Boshqa xizmatning maydoniga yozilgan kalitlarni o'z joyiga o'tkazadi. Nima ko'chirilganini qaytaradi. */
export function sort(changes) {
  const moved = [];
  for (const [id, key] of Object.entries(changes)) {
    const real = owner(key);
    if (!real || real === id || changes[real]) continue;
    changes[real] = key;
    changes[id] = "";
    moved.push(`${nameOf(real)} kaliti ${nameOf(id)} maydoniga yozilgan ekan — o‘z joyiga o‘tkazdim.`);
  }
  return moved;
}

export function save(changes) {
  const keys = saved();
  for (const { id } of FIELDS) {
    if (!(id in changes)) continue;
    if (changes[id]) keys[id] = changes[id];
    else delete keys[id];
  }
  return write(STORE, Object.keys(keys).length ? JSON.stringify(keys) : null);
}

// ---------------------------------------------------------------- tekshirish
const good = (text) => ({ ok: true, text });
const bad = (text) => ({ ok: false, text });
const SAMPLE = "Faqat “ok” deb yoz.";

async function ask(url, headers, data) {
  const res = await fetch(url, {
    method: data ? "POST" : "GET",
    headers: data ? { ...headers, "Content-Type": "application/json" } : headers,
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(25000),
  });
  return { status: res.status, ok: res.ok, body: await res.text().catch(() => "") };
}

/** Xizmatning o'z javobi (kalit yashirilgan): foydalanuvchi sababini ko'radi. */
function quote(body, key) {
  let text = body;
  try {
    const data = JSON.parse(body);
    text = data.error?.message ?? data.detail?.message ?? data.error ?? body;
  } catch { /* JSON emas */ }
  return String(text).split(key).join("…").replace(/(sk-|sk_|AIza|AQ\.)[\w*.-]{6,}/g, "$1…").replace(/\s+/g, " ").trim().slice(0, 160);
}

/** Muvaffaqiyatsiz javob nimani anglatishini aytadi. "Noto'g'ri" faqat xizmat kalitni tanimaganda. */
function explain({ status, body }, key) {
  const why = quote(body, key), tail = why ? ` Xizmat javobi: “${why}”` : "";
  if (/invalid_api_key|API_KEY_INVALID|API key not valid|API key is invalid|Incorrect API key|API key expired|API_KEY_EXPIRED|No auth credentials|User not found/i.test(body)) {
    return bad(`Kalit noto‘g‘ri yoki o‘chirilgan: xizmat uni tanimadi. To‘liq nusxalang yoki yangisini yarating.${tail}`);
  }
  if (/missing_permissions|insufficient permissions|Missing scopes|PERMISSION_DENIED|SERVICE_DISABLED/i.test(body)) {
    return bad(`Kalit to‘g‘ri, lekin unga ruxsat yetmaydi. Xizmat saytida kalit ruxsatlarini yoqing.${tail}`);
  }
  const day = /requests per day|RPD\b|PerDay/i.test(body);
  if (day) {
    const limit = /Limit (\d+)/.exec(body)?.[1];
    return bad(`Kalit to‘g‘ri, lekin bugungi so‘rov limiti tugagan${limit ? ` (kuniga ${limit} ta)` : ""}. Keyinroq yana ishlaydi.${tail}`);
  }
  if (status === 402 || /insufficient_quota|quota_exceeded|exceeded your current quota|insufficient credits|billing/i.test(body)) {
    return bad(`Kalit to‘g‘ri, lekin hisobda pul yoki limit tugagan.${tail}`);
  }
  if (status === 429) return good("Kalit to‘g‘ri. Hozir so‘rovlar ko‘p, birozdan keyin ishlaydi.");
  if (/location is not supported|unsupported_country/i.test(body)) return bad(`Xizmat sizning hududingizda ishlamayapti.${tail}`);
  if (status === 401) return bad(`Kalit qabul qilinmadi.${tail}`);
  return bad(`Tekshirib bo‘lmadi (${status}).${tail}`);
}

const CHECKS = {
  async OPENAI_API_KEY(key) {
    const res = await ask("https://api.openai.com/v1/chat/completions", { Authorization: `Bearer ${key}` },
      { model: DEFAULTS.OPENAI_MODEL, messages: [{ role: "user", content: SAMPLE }], max_completion_tokens: 64, reasoning_effort: "none" });
    return res.ok ? good("Kalit to‘g‘ri, suhbat ishlayapti.") : explain(res, key);
  },
  async OPENROUTER_API_KEY(key) {
    const res = await ask("https://openrouter.ai/api/v1/chat/completions", { Authorization: `Bearer ${key}` },
      { model: DEFAULTS.OPENROUTER_MODEL, messages: [{ role: "user", content: SAMPLE }], max_tokens: 220 });
    return res.ok ? good("Kalit to‘g‘ri, suhbat ishlayapti.") : explain(res, key);
  },
  async GEMINI_API_KEY(key) {
    let res;
    for (const model of [DEFAULTS.GEMINI_MODEL, "gemini-flash-lite-latest"]) {
      res = await ask(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { "x-goog-api-key": key },
        { contents: [{ parts: [{ text: SAMPLE }] }], generationConfig: { maxOutputTokens: 64 } });
      if (![404, 500, 503].includes(res.status)) break;
    }
    return res.ok ? good("Kalit to‘g‘ri, suhbat ishlayapti.") : explain(res, key);
  },
  async ELEVENLABS_API_KEY(key) {
    const headers = { "xi-api-key": key };
    // bo'sh matn: belgi sarflanmaydi, lekin ovoz chiqarish ruxsati bor-yo'qligi bilinadi
    const tts = await ask("https://api.elevenlabs.io/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb", headers, { text: "", model_id: DEFAULTS.OVOZ_MODEL });
    if (/permission text_to_speech/i.test(tts.body)) {
      return bad("Kalit to‘g‘ri, lekin “Text to Speech” ruxsati o‘chiq, ovoz chiqmaydi. elevenlabs.io → API Keys → kalitni tahrirlab shu ruxsatni (va Voices: Read) yoqing.");
    }
    if (tts.status === 401 || tts.status === 402 || tts.status === 429 || /invalid_api_key|quota_exceeded/i.test(tts.body)) return explain(tts, key);
    const res = await ask("https://api.elevenlabs.io/v1/user/subscription", headers);
    if (!res.ok) return good("Kalit to‘g‘ri, ovoz chiqarish ruxsati bor.");
    const { character_count: used, character_limit: limit } = JSON.parse(res.body);
    if (!Number.isFinite(limit)) return good("Kalit to‘g‘ri, ovoz chiqarish ruxsati bor.");
    return limit > used ? good(`Kalit to‘g‘ri, ${limit - used} belgi qoldi.`) : bad("Kalit to‘g‘ri, lekin ovoz limiti tugagan.");
  },
};

/** Kalit haqiqatan ishlashini juda kichik sinov so'rovi bilan tekshiradi. */
export async function verify(id, key) {
  try {
    return await CHECKS[id](key);
  } catch {
    return bad("Xizmatga ulanib bo‘lmadi: internetni (kerak bo‘lsa VPN ni) tekshiring.");
  }
}

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const button = (text, run, className = "") => el("button", { type: "button", textContent: text, className, onclick: run });

export class KeyMenu {
  /** hooks: changed() - kalitlar saqlandi yoki o'chirildi; server() - kompyuterda kalit bor-yo'qligi */
  constructor(hooks) {
    this.hooks = hooks;
    this.form = el("form", { className: "menu-body", noValidate: true });
    this.dialog = el("dialog", { id: "key-menu" }, el("header", {}, el("h2", { id: "key-title", textContent: "AI kalitlari" }), button("Yopish", () => this.close())), this.form);
    this.dialog.setAttribute("aria-labelledby", "key-title");
    this.dialog.addEventListener("cancel", () => write(SKIPPED, "1"));
    // oynada yozayotganda o'yin tugmalari (W, E, T...) ishlab ketmasin
    this.dialog.addEventListener("keydown", (e) => e.stopPropagation());
    this.form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.submit();
    });
    document.body.append(this.dialog);
  }

  /** O'yin ochilganda bir marta: kalit ham, "kalitsiz o'ynash" tanlovi ham bo'lmasa. */
  greet() {
    if (!own() && !read(SKIPPED)) this.show();
  }

  close() {
    write(SKIPPED, "1");
    this.dialog.close();
  }

  show() {
    const keys = saved();
    this.rows = FIELDS.map((f) => {
      const input = el("input", { type: "password", name: f.id, autocomplete: "new-password", spellcheck: false, placeholder: keys[f.id] ? `saqlangan: …${keys[f.id].slice(-4)}` : "kalitni shu yerga qo‘ying" });
      const state = el("p", { className: "note" });
      state.setAttribute("role", "status");
      const remove = button("O‘chirish", () => {
        save({ [f.id]: "" });
        this.hooks.changed();
        this.show();
      });
      remove.hidden = !keys[f.id];
      const box = el("div", { className: "key-row" },
        el("label", {}, `${f.name} — ${f.gives}`, input),
        el("div", { className: "key-under" }, el("small", { textContent: `Olish: ${f.where}` }), remove), state);
      return { id: f.id, input, state, box };
    });
    const pc = el("p", { className: "note" });
    this.hooks.server().then((has) => {
      if (has) pc.textContent = "Bu kompyuterda kalitlar.env dagi kalitlar bor: maydonlarni bo‘sh qoldirsangiz o‘shalar ishlaydi. Wi-Fi’dagi do‘stingizga ular berilmaydi.";
    });
    this.note = el("p", { className: "note" });
    this.form.replaceChildren(
      el("p", { textContent: "Odamlar gapirishi uchun o‘z kalitingizni kiriting. Bittasi ham yetadi; bir nechtasi bo‘lsa, biri tugaganda keyingisi ishlaydi. Kalit faqat shu qurilmada saqlanadi. Tekshirishda har xizmatga bitta juda kichik sinov so‘rovi ketadi." }),
      pc,
      ...this.rows.map((r) => r.box),
      this.note,
      el("button", { type: "submit", textContent: "Saqlash va tekshirish", className: "primary" }),
      button("Kalitsiz o‘ynash", () => this.close()),
    );
    if (!this.dialog.open) this.dialog.showModal();
  }

  async submit() {
    const changes = {};
    for (const { id, input } of this.rows) if (clean(input.value)) changes[id] = clean(input.value);
    // oldin noto'g'ri maydonga saqlangan kalit ham joyiga o'tadi
    const before = saved();
    for (const [id, key] of Object.entries(before)) if (!(id in changes) && owner(key) && owner(key) !== id) changes[id] = key;
    const moved = sort(changes);
    if (!save(changes)) return void (this.note.textContent = "Brauzer xotirasi yopiq: kalit saqlanmadi.");
    const keys = saved();
    const filled = this.rows.filter((r) => keys[r.id]);
    for (const r of this.rows) {
      r.input.value = "";
      if (keys[r.id]) continue;
      r.input.placeholder = "kalitni shu yerga qo‘ying";
      r.state.textContent = "";
      r.box.querySelector("button").hidden = true;
    }
    if (!filled.length) return void (this.note.textContent = "Kamida bitta kalit kiriting yoki “Kalitsiz o‘ynash”ni bosing.");
    write(SKIPPED, "1");
    this.hooks.changed();
    this.note.textContent = [...moved, "Tekshirilmoqda…"].join(" ");
    const results = await Promise.all(filled.map(async (r) => {
      r.input.value = "";
      r.input.placeholder = `saqlangan: …${keys[r.id].slice(-4)}`;
      r.box.querySelector("button").hidden = false;
      r.state.textContent = "Tekshirilmoqda…";
      const result = await verify(r.id, keys[r.id]);
      r.state.textContent = result.text;
      r.state.className = `note ${result.ok ? "good" : "bad"}`;
      return result.ok;
    }));
    const summary = [...moved, results.some(Boolean) ? "Tayyor. “Yopish”ni bosib o‘ynang." : "Birorta kalit ishlamadi. Har birining ostidagi sababni o‘qing."].join(" ");
    this.note.textContent = summary;
    // ElevenLabs kaliti ishlasa, kino ovozlari darhol yaratiladi va natijasi aytiladi
    const eleven = filled.findIndex((r) => r.id === "ELEVENLABS_API_KEY");
    if (eleven < 0 || !results[eleven] || !this.hooks.voices) return;
    this.note.textContent = `${summary} Kino ovozlari yaratilmoqda…`;
    this.note.textContent = `${summary} ${await this.hooks.voices()}`;
  }
}
