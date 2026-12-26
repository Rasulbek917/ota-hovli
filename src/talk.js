// Brauzer tomoni: sun'iy intellekt javobi va ovoz. O'yinchi o'z kalitini kiritgan bo'lsa so'rov xizmatga
// to'g'ridan-to'g'ri ketadi, aks holda serverdagi /api orqali (u yerdagi kalitlar brauzerga kelmaydi).
import { chat, hasVoice, isWav, provider, tidy, voiceChain } from "./aicore.js";
import { own } from "./kalit.js";
import { settings } from "./sozlama.js";

const WHY = {
  "telefon-aloqa": "Kompyuterga ulanmadi. TELEFON.bat ochiqmi, bir Wi-Fi’damisiz?",
  "ai-kalit": "AI kaliti noto‘g‘ri. Menyu → “AI kalitlari”ni tekshiring.",
  "ai-kalit-yoq": "AI kaliti kiritilmagan. Menyu → “AI kalitlari”.",
  "ovoz-kalit-yoq": "Ovoz uchun kalit kiritilmagan. Menyu → “AI kalitlari”.",
  "ai-limit": "AI hisobida limit yoki pul tugagan.",
  "ai-aloqa": "AI xizmatiga ulanib bo‘lmadi. Internetni tekshiring.",
  "ai-xato": "AI xizmati xato qaytardi. Model nomini tekshiring.",
  "ai-band": "AI hozir band. Birozdan keyin qayta yozing.",
  "ovoz-kalit": "Ovoz xizmati kaliti noto‘g‘ri yoki ruxsati yetarli emas.",
  "ovoz-limit": "Ovoz xizmatlarida limit tugagan. Bepul ovoz uchun OVOZLI-OYNASH.bat bilan oching.",
  "ovoz-tarif": "Tarifingiz bu ovozlarga ruxsat bermaydi.",
  "ovoz-aloqa": "Ovoz xizmatiga ulanib bo‘lmadi.",
  "ovoz-band": "Ovoz xizmati hozir band.",
  "ovoz-xato": "Ovoz chiqarib bo‘lmadi.",
};

export const status = { ai: null, ovoz: false };

/** Xato kodining o'yinchiga tushunarli izohi. */
export const why = (code) => WHY[code] ?? "Xizmatda xatolik.";

/** Kalitlar qo'shilganini tekshiradi (har suhbat ochilganda). */
export async function refresh() {
  const shared = await server(), c = own();
  return Object.assign(status, { ai: (c && provider(c)) || shared.ai, ovoz: !!((c && hasVoice(c)) || shared.ovoz) });
}

/** Serverning (kompyuterdagi kalitlar.env) imkoniyati. */
export async function server() {
  try {
    return await (await fetch("/api/holat", { cache: "no-store" })).json();
  } catch {
    return { ai: null, ovoz: false };
  }
}

/** To'g'ridan-to'g'ri so'rov xatosini o'yinchiga tushunarli gapga aylantiradi. */
async function direct(run) {
  try {
    return await run();
  } catch (error) {
    throw new Error(WHY[error.code] ?? "Xizmatda xatolik.");
  }
}

async function voiceBlob(data) {
  const c = own();
  if (!c || !hasVoice(c)) return (await post("/api/ovoz", data)).blob();
  const audio = await direct(() => voiceChain(c, { ...data, text: data.text.slice(0, 400) }));
  return new Blob([audio], { type: isWav(audio) ? "audio/wav" : "audio/mpeg" });
}

async function post(path, data) {
  let res;
  try {
    res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  } catch {
    throw new Error("O‘yin serveri javob bermayapti.");
  }
  if (res.ok) return res;
  const code = (await res.json().catch(() => ({}))).xato;
  throw new Error(WHY[code] ?? "Xizmatda xatolik.");
}

export async function reply(system, messages) {
  const c = own();
  if (c && provider(c)) return direct(() => chat(c, system.slice(0, 7000), tidy(messages)));
  return (await (await post("/api/suhbat", { system, messages })).json()).text;
}

const cache = new Map(); // bir xil gap qayta so'ralmaydi (kredit tejaladi)
let playing = null, ticket = 0, broken = 0, told = false;

// Brauzerning o'z ovozi bepul va limitsiz. O'zbekcha ovoz Edge'da bor: Madina (ayol) va Sardor (erkak).
const synth = globalThis.speechSynthesis;
const uzbek = () => synth?.getVoices().filter((v) => v.lang.toLowerCase().startsWith("uz")) ?? [];
synth?.getVoices(); // ro'yxat oldindan yuklana boshlaydi
const TONES = { gazabda: [1.22, 1.1], jahldor: [1.12, 1.05], xursand: [1.06, 1.08], xafa: [0.9, 0.92], tinch: [1, 1], shivir: [0.9, 0.82] }; // [tezlik, balandlik]

export const freeVoice = () => uzbek().length > 0;

/** Faqat bepul ovoz (kredit ketmaydi): bo'lmasa jim, gap pufakchada ko'rinadi. */
export function sayFree(text, opts) {
  if (opts.volume <= 0.04 || !freeVoice()) return;
  if (!synth.speaking && !synth.pending) speakFree(text, opts);
}

function speakFree(text, { female, voice, mood, volume }) {
  const list = uzbek();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = list.find((v) => /Madina/.test(v.name) === !!female) ?? list[0];
  u.lang = u.voice.lang;
  const [rate, pitch] = TONES[mood] ?? TONES.tinch;
  u.rate = rate;
  u.pitch = pitch + ((Math.abs(Math.trunc(Number(voice)) || 0) % 7) - 3) * 0.05; // har odamda biroz boshqacha
  u.volume = Math.min(1, volume) * settings.voice * settings.volume;
  synth.speak(u);
}

/** Gapni ovoz chiqarib aytadi. Oldingi ovoz to'xtaydi. onError bir marta xabar beradi. */
export async function say(text, { female, voice, mood, volume = 1 }, onError) {
  // ovoz o'chirilgan bo'lsa xizmatdan so'ralmaydi (kredit ketmaydi)
  if (volume <= 0.02 || !(settings.voice * settings.volume)) return;
  if (freeVoice()) {
    synth.cancel();
    return speakFree(text, { female, voice, mood, volume });
  }
  // ovoz yo'q bo'lsa jim: tushunarsiz tovush chiqarilmaydi
  if (!status.ovoz || performance.now() < broken) return;
  const mine = ++ticket;
  const key = `${voice}|${female}|${mood}|${text}`;
  try {
    let url = cache.get(key);
    if (!url) {
      url = URL.createObjectURL(await voiceBlob({ text, female, voice, mood }));
      cache.set(key, url);
      if (cache.size > 60) {
        const [old, gone] = cache.entries().next().value;
        cache.delete(old);
        URL.revokeObjectURL(gone);
      }
    }
    if (mine !== ticket) return; // bu orada boshqa gap aytildi
    playing?.pause();
    playing = new Audio(url);
    playing.volume = Math.min(1, volume) * settings.voice * settings.volume;
    await playing.play();
  } catch (error) {
    if (error.name === "AbortError") return;
    broken = performance.now() + 300000; // limit tugagan bo'lsa 5 daqiqa urinmaydi
    if (!told) onError?.(error.message); // o'yinchiga bir marta aytiladi
    told = true;
  }
}

export function hush() {
  ticket++;
  playing?.pause();
  synth?.cancel();
}

/** Kalitlar almashganda: oldingi xatolar va ovozlar unutiladi. */
export function keysChanged() {
  broken = 0;
  told = false;
  for (const url of cache.values()) URL.revokeObjectURL(url);
  cache.clear();
}

/** Bozor gaplari: yozib olingan ovoz yo'q bo'lsa faqat brauzerning bepul ovozi (AI kvotasi sarflanmaydi). */
export function ambient(text, { female, voice, volume = 0.5 }) {
  if (volume <= 0.04 || !freeVoice() || synth.speaking || synth.pending) return;
  speakFree(text, { female, voice, mood: "tinch", volume });
}
