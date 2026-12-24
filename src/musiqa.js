// Bayram kuyi: o'yin uchun yozilgan o'z kuyimiz (Lazgi ruhida). Fayl yuklanmaydi, bir marta hisoblanib, aylanib chalinadi.
// Sozlar: surnay (kuy), dutor (jo'r), doira (usul), qarsak; to'yda karnay ham.

export const BPM = 132;
export const BEAT = 60 / BPM; // bir zarb, soniya
const RATE = 22050;
const EIGHTH = BEAT / 2;

// har qatorda bir takt (8 ta nimchorak): raqam - parda (0 = Re), "-" cho'zish, "." sukut
const A = [
  "4 4 5 4 3 - 2 3", "4 - 4 5 6 5 4 -", "5 5 6 5 4 - 3 4", "3 2 1 2 3 - - .",
  "4 4 5 4 3 - 2 3", "4 5 6 7 6 5 4 -", "5 4 3 2 3 4 2 1", "0 - 0 1 0 - - .",
];
const B = [
  "7 - 7 8 7 6 5 6", "7 8 9 8 7 - - .", "9 9 8 7 8 - 6 7", "6 5 4 5 6 - - .",
  "7 - 7 8 7 6 5 6", "7 6 5 4 5 - 3 4", "5 4 3 2 3 4 2 1", "0 1 0 - 0 . . .",
];
const SONG = [...A, ...A, ...B, ...A];
export const LENGTH = SONG.length * 8 * EIGHTH;

const STEPS = [0, 2, 3, 5, 7, 9, 10]; // Dorian pardalari
const freq = (degree) => 293.66 * 2 ** ((Math.floor(degree / 7) * 12 + STEPS[((degree % 7) + 7) % 7]) / 12);

/** Taktlarni notalarga aylantiradi: [boshlanish (s), davomiylik (s), parda]. */
export function notes() {
  const out = [];
  SONG.forEach((bar, b) => bar.split(" ").forEach((token, i) => {
    if (token === ".") return;
    if (token === "-") { if (out.length) out[out.length - 1][1] += EIGHTH; return; }
    out.push([(b * 8 + i) * EIGHTH, EIGHTH, Number(token)]);
  }));
  return out;
}

/** Halqali yozish: oxiriga sig'magan quyruq boshiga o'tadi, shunda takrorlanganda uzilmaydi. */
function put(out, at, seconds, sample) {
  const start = Math.floor(at * RATE), n = Math.floor(seconds * RATE);
  for (let i = 0; i < n; i++) out[(start + i) % out.length] += sample(i / RATE, i);
}

// surnay: o'tkir, burundan chiqqandek tovush (garmonikalar 1200-2500 Hz atrofida kuchli)
// bir davrli to'lqin jadvalga hisoblab qo'yiladi: har namunada 8 ta sin hisoblash o'yinni qotirardi
const wave = (partials) => Float32Array.from({ length: 2048 }, (_, i) => partials.reduce((v, level, k) => v + level * Math.sin((2 * Math.PI * (k + 1) * i) / 2048), 0));
const SURNAY = wave([0.55, 0.7, 1, 0.85, 0.6, 0.42, 0.25, 0.16]);
const KARNAY = wave([1 / 2.4, 1 / 1.7, 1, 1 / 1.7, 1 / 2.4, 1 / 3.1, 1 / 3.8, 1 / 4.5, 1 / 5.2]);
function surnay(out, at, length, degree, grace) {
  const f = freq(degree), up = freq(degree + 1);
  let phase = 0;
  put(out, at, length + 0.03, (t) => {
    const g = grace && t < 0.045 ? up : f; // bezak: yuqori pardadan sirg'alib tushadi
    const vib = 1 + 0.012 * Math.min(1, Math.max(0, t - 0.14) * 6) * Math.sin(2 * Math.PI * 6 * t);
    phase += (2048 * g * vib) / RATE;
    const v = SURNAY[(phase | 0) & 2047];
    const env = Math.min(1, t / 0.018) * Math.min(1, Math.max(0, length + 0.03 - t) / 0.05);
    return v * env * 0.085;
  });
}

// dutor: chertilgan tor (Karplus-Strong)
function dutor(out, at, f, level) {
  const size = Math.round(RATE / f), line = new Float32Array(size);
  for (let i = 0; i < size; i++) line[i] = Math.random() * 2 - 1;
  let k = 0;
  put(out, at, 0.45, (t) => {
    const next = (k + 1) % size, v = line[k];
    line[k] = (line[k] + line[next]) * 0.497;
    k = next;
    return v * level * Math.min(1, t / 0.004);
  });
}

// doira: "bum" - charmning o'rtasi, "tak" - chetidagi jarangdor zarb
function bum(out, at, level = 1) {
  let phase = 0;
  put(out, at, 0.32, (t) => {
    phase += (2 * Math.PI * (78 + 60 * Math.exp(-t * 28))) / RATE;
    return (Math.sin(phase) * Math.exp(-t * 11) + (Math.random() * 2 - 1) * Math.exp(-t * 60) * 0.25) * 0.5 * level;
  });
}
function tak(out, at, level = 1) {
  let last = 0;
  put(out, at, 0.12, (t) => {
    const noise = Math.random() * 2 - 1, high = noise - last;
    last = noise;
    return (high * 0.5 * Math.exp(-t * 55) + Math.sin(2 * Math.PI * 940 * t) * Math.exp(-t * 45) * 0.35) * 0.4 * level;
  });
}
function clap(out, at) {
  for (const delay of [0, 0.012, 0.025]) {
    let low = 0;
    put(out, at + delay, 0.07, (t) => {
      const noise = Math.random() * 2 - 1;
      low += (noise - low) * 0.45;
      return (noise - low) * Math.exp(-t * 65) * 0.16;
    });
  }
}
function karnay(out, at, length, f) {
  let phase = 0;
  put(out, at, length, (t) => {
    phase += (2048 * f * (1 - 0.05 * Math.exp(-t * 9))) / RATE;
    return KARNAY[(phase | 0) & 2047] * Math.min(1, t / 0.12) * Math.min(1, (length - t) / 0.25) * 0.075;
  });
}

/** Butun kuyni taktma-takt yig'adi (har taktdan keyin to'xtab turadi, o'yin qotmaydi). Oxirida Float32Array qaytaradi. */
export function* build(wedding = false) {
  const out = new Float32Array(Math.round(LENGTH * RATE)), melody = notes();
  for (let bar = 0; bar < SONG.length; bar++) {
    const t = bar * 8 * EIGHTH, last = bar % 8 === 7;
    for (const [at, length, degree] of melody)
      if (at >= t && at < t + 8 * EIGHTH) surnay(out, at, length * 0.94, degree, length > EIGHTH * 1.5 || Math.random() < 0.12);
    for (let i = 0; i < 8; i++) {
      dutor(out, t + i * EIGHTH, i % 2 ? 220 : 146.83, i % 4 ? 0.1 : 0.16);
      if (i === 0 || i === 4) bum(out, t + i * EIGHTH);
      if (i === 2 || i === 3 || i === 6) tak(out, t + i * EIGHTH, i === 3 ? 0.6 : 1);
    }
    if (last) for (let i = 8; i < 16; i++) tak(out, t + i * EIGHTH * 0.5, 0.35 + (i - 8) * 0.08); // jumla oxirida jo'shqin zarblar
    if (bar >= 16) { clap(out, t + 2 * EIGHTH); clap(out, t + 6 * EIGHTH); }
    if (wedding && bar % 4 === 0) karnay(out, t, BEAT * 3.6, bar % 8 ? 110 : 73.42);
    yield;
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < out.length; i++) out[i] *= 0.85 / peak;
  return out;
}

export function render(wedding = false) {
  const work = build(wedding);
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}
export const SAMPLE_RATE = RATE;
