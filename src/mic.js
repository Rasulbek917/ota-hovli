// Mikrofon: avval brauzerning o'zi matnga aylantiradi (bepul, limitsiz). U ishlamasa,
// gapingiz yozib olinadi va serverda matnga aylantiriladi (kalitlar brauzerga kelmaydi).
import { hasVoice, latin, listen } from "./aicore.js";
import { own } from "./kalit.js";

const QUIET = 1.4; // gap tugagach shuncha jimlikdan keyin o'zi to'xtaydi (s)
const WAIT = 6; // hech narsa eshitilmasa (s)
const LONGEST = 15;
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Yozilgan gapni matnga aylantiradi: o'z kaliti bilan yoki server orqali. Xatoda kod tashlaydi. */
async function recognize(blob, type) {
  const c = own();
  if (c && hasVoice(c)) return latin((await listen(c, new Uint8Array(await blob.arrayBuffer()), type)).trim()).slice(0, 300);
  const res = await fetch("/api/eshit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ audio: await toBase64(blob), type }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.xato ?? "xato");
  return String(data.text ?? "").trim();
}

export class Mic {
  /** hooks: state("yozmoqda" | "tanimoqda" | ""), text(matn), error(matn) */
  constructor(hooks) {
    this.hooks = hooks;
    this.recorder = null;
    this.pending = false;
    this.free = null; // brauzerning nutqni tanishi ishlayotgan bo'lsa
    this.noFree = false;
  }

  get active() { return this.recorder !== null || this.free !== null || this.pending; }

  toggle() {
    if (this.active && !this.pending) return this.stop();
    if (!this.pending) this.start();
  }

  start() {
    const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
    return Recognition && !this.noFree ? this.listen(Recognition) : this.record();
  }

  listen(Recognition) {
    const r = new Recognition();
    r.lang = "uz-UZ";
    r.interimResults = false;
    let text = "", failed = "";
    r.onresult = (e) => { text = [...e.results].map((x) => x[0].transcript).join(" ").trim(); };
    r.onerror = (e) => { failed = e.error; };
    r.onend = () => {
      if (this.free !== r) return; // bekor qilingan
      this.free = null;
      // bu brauzerda tanish ishlamaydi: shu zahoti yozib olishga o'tadi
      if (!text && (failed === "network" || failed === "service-not-allowed" || failed === "language-not-supported")) {
        this.noFree = true;
        return this.record();
      }
      this.hooks.state("");
      if (text) this.hooks.text(text);
      else if (failed === "not-allowed") this.hooks.error("Mikrofonga ruxsat berilmadi. Brauzer sozlamasidan ruxsat bering.");
      else if (failed === "audio-capture") this.hooks.error("Mikrofon topilmadi.");
      else this.hooks.error("Ovoz eshitilmadi.");
    };
    this.free = r;
    try { r.start(); } catch { this.free = null; this.noFree = true; return this.record(); }
    this.hooks.state("yozmoqda");
  }

  async record() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return this.hooks.error("Bu brauzerda mikrofon ishlamaydi. Telefonda o‘yinni TELEFON.bat bergan https manzil bilan oching.");
    this.pending = true;
    this.cancelled = false;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (error) {
      this.pending = false;
      return this.hooks.error(error.name === "NotAllowedError" ? "Mikrofonga ruxsat berilmadi. Brauzer sozlamasidan ruxsat bering." : "Mikrofon topilmadi.");
    }
    if (this.cancelled) return this.release(stream);
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    const parts = [];
    let heard = false;
    recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    recorder.onstop = () => {
      this.release(stream);
      this.finish(parts, recorder.mimeType, heard);
    };
    this.recorder = recorder;
    this.pending = false;
    recorder.start(250);
    this.hooks.state("yozmoqda");

    // ovoz balandligini kuzatib, gap tugaganini sezadi
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    this.ctx = new Audio();
    await this.ctx.resume().catch(() => {});
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 1024;
    this.ctx.createMediaStreamSource(stream).connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    const began = performance.now();
    let last = began, floor = 0.01;
    this.timer = setInterval(() => {
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += v * v;
      const level = Math.sqrt(sum / data.length), now = performance.now();
      if (now - began < 300) floor = Math.max(floor, level * 1.5); // xona shovqini
      if (level > Math.max(0.02, floor * 1.6)) { heard = true; last = now; }
      const silent = (now - last) / 1000, total = (now - began) / 1000;
      if ((heard && silent > QUIET) || (!heard && total > WAIT) || total > LONGEST) this.stop();
    }, 100);
  }

  stop() {
    this.free?.stop();
    clearInterval(this.timer);
    if (this.recorder?.state === "recording") this.recorder.stop();
    this.recorder = null;
  }

  cancel() {
    this.cancelled = true;
    const free = this.free;
    this.free = null;
    free?.abort();
    if (this.recorder) this.recorder.onstop = null;
    const stream = this.recorder?.stream;
    this.stop();
    if (stream) this.release(stream);
    this.pending = false;
    this.hooks.state("");
  }

  release(stream) {
    for (const track of stream.getTracks()) track.stop();
    if (this.ctx?.state !== "closed") this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.pending = false;
  }

  async finish(parts, type, heard) {
    const blob = new Blob(parts, { type });
    if (blob.size < 1500) return this.hooks.state("");
    this.hooks.state("tanimoqda");
    try {
      const text = await recognize(blob, type.split(";")[0]);
      this.hooks.state("");
      if (text) this.hooks.text(text);
      else this.hooks.error(heard ? "Gapingizni tushunib bo‘lmadi, yana ayting." : "Ovoz eshitilmadi.");
    } catch (error) {
      this.hooks.state("");
      const code = String(error.message);
      this.hooks.error(code.includes("telefon") || code.includes("kalit-yoq") ? "Mikrofon uchun “Menyu” → “AI kalitlari”ga OpenAI, Gemini yoki ElevenLabs kalitini kiriting." : code.includes("limit") ? "Ovozni tanish xizmatida limit tugagan." : code.includes("kalit") ? "Ovozni tanish uchun kalit yaroqsiz (ElevenLabs yoki Gemini)." : "Ovozni matnga aylantirib bo‘lmadi.");
    }
  }
}
