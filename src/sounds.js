// Hayvon, muhit va ish tovushlari. Fayl va internet kerak emas: hammasi shu yerda sintez qilinadi.
// Ovoz tovush paychasi (glotka) signali, "og'iz bo'shlig'i" rezonanslari (formant) va shovqindan yig'iladi.
import { height } from "./layout.js";
import { inWater } from "./tabiat.js";
import { BEAT, build, SAMPLE_RATE } from "./musiqa.js";
import { retry } from "./yuklash.js";
import { onSettings, settings } from "./sozlama.js";

const EVERY = { sigir: 22, qoy: 14, echki: 13, eshak: 45, tovuq: 9, xoroz: 26, ot: 34 }; // o'rtacha necha soniyada bir
const SR = 22050;
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, k) => a + (b - a) * Math.min(1, Math.max(0, k));
/** [[vaqt, qiymat], ...] bo'yicha silliq o'zgarish. */
const curve = (points) => (t) => {
  let i = 0;
  while (i < points.length - 2 && t > points[i + 1][0]) i++;
  const [t0, a] = points[i], [t1, b] = points[i + 1];
  return lerp(a, b, (t - t0) / (t1 - t0 || 1));
};
const fade = (t, length, rise = 0.04, fall = 0.12) => Math.max(0, Math.min(1, t / rise, (length - t) / fall));

function bandpass() {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, a1 = 0, a2 = 0;
  return {
    set(freq, q) {
      const w = (2 * Math.PI * Math.min(freq, SR * 0.45)) / SR, alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha;
      b0 = alpha / a0;
      a1 = (-2 * Math.cos(w)) / a0;
      a2 = (1 - alpha) / a0;
    },
    run(x) {
      const y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      return y;
    },
  };
}

/**
 * Jonli ovoz. pitch(t): Gts; env(t): balandlik; formants: [[Gts(t) yoki son, Q, kuch]];
 * noise: nafas shovqini ulushi; rough: [Gts, chuqurlik] - xirillash/titrash; vib: [Gts, ulush].
 */
function voice(out, at, length, { pitch, formants, env, noise = 0.08, rough, vib, gain = 1 }) {
  const start = Math.floor(at * SR), n = Math.min(out.length - start, Math.floor(length * SR));
  const filters = formants.map(() => bandpass());
  const shape = env ?? ((t) => fade(t, length));
  let phase = 0, last = 0, wob = 1;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (i % 48 === 0) {
      formants.forEach(([f, q], k) => filters[k].set(typeof f === "function" ? f(t) : f, q));
      wob = 1 + rand(-0.018, 0.018); // tabiiy beqarorlik
    }
    let f = (typeof pitch === "function" ? pitch(t) : pitch) * wob;
    if (vib) f *= 1 + Math.sin(2 * Math.PI * vib[0] * t) * vib[1];
    phase = (phase + f / SR) % 1;
    const pulse = phase < 0.62 ? Math.sin((Math.PI * phase) / 0.62) ** 2 : -0.12;
    const edge = (pulse - last) * 6 + pulse * 0.5;
    last = pulse;
    const source = edge * (1 - noise) + (Math.random() * 2 - 1) * noise * (0.4 + pulse);
    let y = 0;
    for (let k = 0; k < filters.length; k++) y += filters[k].run(source) * formants[k][2] * formants[k][1] * 0.35;
    const amp = rough ? 1 - rough[1] * (0.5 + 0.5 * Math.sin(2 * Math.PI * rough[0] * t * wob)) : 1;
    out[start + i] += y * amp * shape(t) * gain;
  }
}

/** Shovqin zarbasi. type: "low" | "high" | "band". */
function burst(out, at, length, freq, type = "low", gain = 1, q = 1) {
  const start = Math.floor(at * SR), n = Math.min(out.length - start, Math.floor(length * SR));
  const band = bandpass();
  band.set(freq, q);
  const k = 1 - Math.exp((-2 * Math.PI * freq) / SR);
  let low = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.random() * 2 - 1;
    low += (x - low) * k;
    const y = type === "low" ? low * 2 : type === "high" ? x - low : band.run(x) * 3;
    out[start + i] += y * Math.exp((-5 * i) / n) * Math.min(1, i / 40) * gain;
  }
}

/** So'nuvchi sof tovush (taqillash, tanga, qush). */
function ping(out, at, length, from, to, gain = 1, decay = 5) {
  const start = Math.floor(at * SR), n = Math.min(out.length - start, Math.floor(length * SR));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    phase += lerp(from, to, i / n) / SR;
    out[start + i] += Math.sin(2 * Math.PI * phase) * Math.exp((-decay * i) / n) * Math.min(1, i / 60) * gain;
  }
}

/** Har bir tur: [davomiylik, chizuvchi]. k: har safar biroz boshqacha balandlik. */
export const BANK = {
  // choy ho'plash
  hoplash: [0.6, (o, k) => { burst(o, 0, 0.3, 1700 * k, "band", 0.45, 2.5); burst(o, 0.07, 0.22, 3400 * k, "high", 0.2, 1); burst(o, 0.36, 0.12, 600 * k, "band", 0.25, 3); }],
  sigir: [1.9, (o, k) => voice(o, 0, 1.8, {
    pitch: curve([[0, 92 * k], [0.4, 132 * k], [1.3, 118 * k], [1.8, 84 * k]]), noise: 0.1, rough: [31, 0.18],
    formants: [[curve([[0, 260], [0.35, 420], [1.8, 330]]), 5, 1], [curve([[0, 700], [0.4, 920], [1.8, 760]]), 7, 0.55], [2300, 8, 0.08]],
    env: (t) => fade(t, 1.8, 0.22, 0.5),
  })],
  qoy: [1.1, (o, k) => voice(o, 0, 1, {
    pitch: curve([[0, 290 * k], [0.25, 300 * k], [1, 255 * k]]), vib: [8.5, 0.06], rough: [8.5, 0.5], noise: 0.14,
    formants: [[720, 6, 1], [1350, 8, 0.75], [2600, 9, 0.3]], env: (t) => fade(t, 1, 0.09, 0.25),
  })],
  echki: [0.8, (o, k) => voice(o, 0, 0.7, {
    pitch: curve([[0, 430 * k], [0.15, 470 * k], [0.7, 390 * k]]), vib: [13, 0.08], rough: [13, 0.65], noise: 0.18,
    formants: [[950, 6, 1], [1900, 8, 0.85], [3100, 9, 0.35]], env: (t) => fade(t, 0.7, 0.03, 0.16),
  })],
  eshak: [2.9, (o, k) => {
    for (let i = 0; i < 3; i++) {
      voice(o, i * 0.9, 0.36, { pitch: curve([[0, 470 * k], [0.36, 640 * k]]), noise: 0.3, formants: [[1000, 4, 1], [2300, 6, 0.6]] });
      voice(o, i * 0.9 + 0.38, 0.46, { pitch: curve([[0, 250 * k], [0.46, 170 * k]]), noise: 0.45, rough: [34, 0.5], formants: [[600, 4, 1], [1100, 6, 0.55]], gain: i === 2 ? 0.7 : 1 });
    }
  }],
  ot: [1.6, (o, k) => voice(o, 0, 1.5, {
    pitch: curve([[0, 700 * k], [0.18, 1250 * k], [0.7, 940 * k], [1.5, 420 * k]]), vib: [11, 0.11], rough: [11, 0.45], noise: 0.3,
    formants: [[1150, 3, 1], [2400, 5, 0.65], [3600, 6, 0.2]], env: (t) => fade(t, 1.5, 0.06, 0.5),
  })],
  tovuq: [0.9, (o, k) => [0, 0.16, 0.31, 0.52].forEach((at, i) => voice(o, at, i === 3 ? 0.26 : 0.075, {
    pitch: curve([[0, (i === 3 ? 640 : 520) * k], [i === 3 ? 0.26 : 0.075, (i === 3 ? 420 : 330) * k]]), noise: 0.2,
    formants: [[1100, 5, 1], [2450, 7, 0.55]], env: (t) => fade(t, i === 3 ? 0.26 : 0.075, 0.008, 0.03),
  }))],
  xoroz: [1.7, (o, k) => [[0, 0.16, 500, 640], [0.22, 0.13, 640, 760], [0.4, 0.22, 720, 980], [0.62, 0.95, 1060, 620]].forEach(([at, len, a, b]) => voice(o, at, len, {
    pitch: curve([[0, a * k], [len * 0.3, b * 1.04 * k], [len, b * k]]), noise: 0.18, rough: [29, len > 0.5 ? 0.35 : 0.1], vib: [6, 0.015],
    formants: [[1350, 5, 1], [2700, 7, 0.8], [3900, 8, 0.2]], env: (t) => fade(t, len, 0.02, len * 0.35),
  }))],
  it: [0.75, (o, k) => [0, 0.34].forEach((at) => {
    voice(o, at, 0.19, { pitch: curve([[0, 560 * k], [0.04, 620 * k], [0.19, 280 * k]]), noise: 0.45, rough: [55, 0.4], formants: [[620, 3, 1], [1350, 4, 0.7], [2700, 5, 0.25]], env: (t) => fade(t, 0.19, 0.008, 0.11) });
    burst(o, at, 0.04, 900, "band", 0.5, 1.2);
  })],
  it_irillash: [1.6, (o, k) => voice(o, 0, 1.5, {
    pitch: curve([[0, 82 * k], [0.7, 104 * k], [1.5, 78 * k]]), noise: 0.5, rough: [27, 0.82],
    formants: [[430, 3, 1], [1050, 4, 0.6], [2300, 5, 0.2]], env: (t) => fade(t, 1.5, 0.2, 0.4),
  })],
  it_angillash: [0.45, (o, k) => voice(o, 0, 0.4, { pitch: curve([[0, 1250 * k], [0.4, 620 * k]]), noise: 0.25, formants: [[1500, 4, 1], [3000, 6, 0.4]] })],
  it_erkalanish: [0.9, (o, k) => [0, 0.42].forEach((at) => voice(o, at, 0.34, {
    pitch: curve([[0, 620 * k], [0.16, 880 * k], [0.34, 700 * k]]), noise: 0.12, formants: [[900, 6, 1], [1800, 7, 0.4]], env: (t) => fade(t, 0.34, 0.06, 0.14), gain: 0.55,
  }))],
  bori: [4.4, (o, k) => voice(o, 0, 4.2, {
    pitch: curve([[0, 300 * k], [0.7, 520 * k], [2.6, 495 * k], [3.4, 430 * k], [4.2, 310 * k]]), vib: [5, 0.014], noise: 0.05,
    formants: [[680, 5, 1], [1150, 6, 0.55], [2350, 8, 0.12]], env: (t) => fade(t, 4.2, 0.5, 1.4),
  })],
  bori_irillash: [1.2, (o, k) => voice(o, 0, 1.1, {
    pitch: curve([[0, 110 * k], [0.4, 190 * k], [1.1, 120 * k]]), noise: 0.65, rough: [36, 0.75],
    formants: [[520, 3, 1], [1300, 4, 0.8], [2800, 5, 0.35]], env: (t) => fade(t, 1.1, 0.05, 0.3),
  })],
  tulki: [1.1, (o, k) => [0, 0.34, 0.66].forEach((at) => voice(o, at, 0.2, {
    pitch: curve([[0, 820 * k], [0.07, 1320 * k], [0.2, 700 * k]]), noise: 0.3, rough: [62, 0.35],
    formants: [[1400, 4, 1], [2900, 5, 0.5]], env: (t) => fade(t, 0.2, 0.01, 0.09),
  }))],
  ayiq: [2.4, (o, k) => voice(o, 0, 2.2, {
    pitch: curve([[0, 76 * k], [0.5, 128 * k], [1.4, 100 * k], [2.2, 62 * k]]), noise: 0.6, rough: [23, 0.6],
    formants: [[curve([[0, 280], [0.5, 480], [2.2, 300]]), 3, 1], [curve([[0, 640], [0.5, 900], [2.2, 650]]), 4, 0.7], [1600, 5, 0.3]],
    env: (t) => fade(t, 2.2, 0.15, 0.8),
  })],
  jayron: [0.4, (o) => { burst(o, 0, 0.12, 1400, "band", 1, 2); burst(o, 0.18, 0.2, 900, "band", 0.8, 2); }],
  kulgi: [1.2, (o, k) => [0, 0.17, 0.34, 0.5, 0.68].forEach((at, i) => voice(o, at, 0.12, {
    pitch: curve([[0, (k > 1 ? 340 : 190) * (1.15 - i * 0.05)], [0.12, (k > 1 ? 300 : 165) * (1.1 - i * 0.05)]]), noise: 0.3,
    formants: [[760, 6, 1], [1250, 7, 0.6], [2600, 8, 0.2]], env: (t) => fade(t, 0.12, 0.02, 0.06), gain: 1 - i * 0.12,
  }))],
  hoy: [0.8, (o, k) => voice(o, 0, 0.7, {
    pitch: curve([[0, 170 * k], [0.2, 260 * k], [0.7, 205 * k]]), noise: 0.1,
    formants: [[curve([[0, 500], [0.7, 420]]), 6, 1], [850, 7, 0.7], [2500, 8, 0.15]], env: (t) => fade(t, 0.7, 0.07, 0.25),
  })],
  qush: [1.3, (o, k) => {
    let at = 0;
    for (let i = 0; i < 6; i++) { ping(o, at, 0.08, rand(3200, 4200) * k, rand(3800, 5200) * k, 0.6, 2.5); at += rand(0.09, 0.22); }
  }],
  qadam: [0.12, (o, k) => { burst(o, 0, 0.09, 380 * k, "low", 1.3); burst(o, 0.01, 0.05, 1800 * k, "band", 0.15, 1); }],
  suv_qadam: [0.42, (o, k) => {
    burst(o, 0, 0.18, 1500 * k, "band", 0.8, 0.8); burst(o, 0.02, 0.3, 4200, "high", 0.25);
    for (let i = 0; i < 4; i++) ping(o, 0.05 + rand(0, 0.2), 0.06, rand(700, 1400) * k, rand(1500, 2600) * k, 0.16, 4);
  }],
  sachrash: [1.2, (o, k) => {
    burst(o, 0, 0.45, 800 * k, "low", 1.6); burst(o, 0, 0.7, 2600 * k, "band", 0.8, 0.7);
    for (let i = 0; i < 14; i++) burst(o, rand(0.15, 0.9), rand(0.02, 0.07), rand(1500, 4500), "band", rand(0.15, 0.5), 3);
    for (let i = 0; i < 7; i++) ping(o, rand(0.1, 0.8), 0.07, rand(500, 900), rand(1100, 1900), 0.22, 4);
  }],
  darvoza: [1.2, (o) => { ping(o, 0, 0.25, 180, 130, 0.8, 6); burst(o, 0.05, 0.2, 900, "band", 0.8, 2); burst(o, 0.3, 0.85, 1100, "band", 0.55, 0.6); }],
  chigirtka: [1.6, (o) => {
    for (let c = 0; c < 4; c++) for (let p = 0; p < 4; p++) ping(o, c * 0.38 + p * 0.028, 0.02, 4300, 4250, 0.5, 2);
  }],
  chop: [1.1, (o) => [0, 0.42, 0.84].forEach((at) => { burst(o, at, 0.12, 420); ping(o, at, 0.1, 150, 90, 0.7); })],
  sandon: [0.6, (o, k) => { burst(o, 0, 0.035, 4200, "high", 0.7); ping(o, 0, 0.45, 2100 * k, 2075 * k, 0.55, 6); ping(o, 0, 0.3, 3380 * k, 3340 * k, 0.3, 8); ping(o, 0, 0.14, 760 * k, 700 * k, 0.5, 6); }],
  sharpen: [0.9, (o) => [0, 0.3, 0.6].forEach((at) => burst(o, at, 0.22, 3800, "high", 0.5))],
  bolta: [0.6, (o, k) => { burst(o, 0, 0.09, 2500 * k, "band", 1, 2); ping(o, 0, 0.28, 190 * k, 120 * k, 1.2, 7); ping(o, 0, 0.14, 430 * k, 360 * k, 0.5, 6); burst(o, 0.02, 0.3, 600, "low", 0.4); }],
  qulash: [2.4, (o, k) => {
    for (let i = 0; i < 16; i++) burst(o, i * 0.06 + rand(0, 0.04), 0.05, rand(900, 2600) * k, "band", 0.25 + i * 0.03, 3);
    burst(o, 1.05, 0.9, 260, "low", 1.6); ping(o, 1.05, 0.5, 90, 45, 1.2, 4); burst(o, 1.1, 1.2, 3000, "high", 0.35);
  }],
  miltiq: [1.8, (o) => { burst(o, 0, 0.09, 5200, "high", 1.6); burst(o, 0, 0.5, 700, "low", 2); ping(o, 0, 0.4, 130, 40, 1.4, 5); burst(o, 0.18, 1.5, 900, "low", 0.55); burst(o, 0.55, 1.1, 600, "low", 0.25); }],
  pul: [0.9, (o, k) => {
    for (let i = 0; i < 5; i++) burst(o, i * 0.07 + rand(0, 0.03), 0.06, rand(2800, 5000), "band", 0.45, 1.5);
    for (let i = 0; i < 4; i++) ping(o, 0.45 + i * 0.09, 0.18, rand(4200, 6200) * k, rand(4200, 6200) * k, 0.28, 6);
  }],
  eshik: [1, (o, k) => voice(o, 0, 0.85, {
    pitch: curve([[0, 150 * k], [0.5, 290 * k], [0.85, 210 * k]]), noise: 0.15, rough: [19, 0.7], formants: [[1100, 14, 1], [2350, 18, 0.6]], env: (t) => fade(t, 0.85, 0.1, 0.3),
  })],
  musht: [0.35, (o, k) => { burst(o, 0, 0.12, 320 * k, "low", 1.8); ping(o, 0, 0.16, 140 * k, 70 * k, 1.2, 9); burst(o, 0, 0.04, 1900 * k, "band", 0.5, 1.5); }],
  // qilich: po'latning jarangi; qalqon: yog'och va temir gardishning to'mtoq zarbi
  qilich: [0.7, (o, k) => { burst(o, 0, 0.05, 5200 * k, "high", 1.1); ping(o, 0, 0.55, 2400 * k, 2350 * k, 0.5, 9); ping(o, 0.006, 0.4, 3650 * k, 3600 * k, 0.32, 10); ping(o, 0, 0.3, 1270 * k, 1240 * k, 0.3, 8); }],
  qalqon: [0.45, (o, k) => { burst(o, 0, 0.1, 500 * k, "low", 1.8); ping(o, 0, 0.18, 210 * k, 130 * k, 1.1, 8); ping(o, 0.004, 0.25, 1850 * k, 1800 * k, 0.18, 9); }],
  yog_och: [0.5, (o, k) => { ping(o, 0, 0.2, 320 * k, 250 * k, 1, 8); ping(o, 0.09, 0.2, 410 * k, 330 * k, 0.7, 8); burst(o, 0, 0.08, 1500, "band", 0.6, 2); }],
  olov: [3, (o) => {
    burst(o, 0, 3, 500, "low", 0.1);
    for (let i = 0; i < 45; i++) burst(o, rand(0, 2.9), rand(0.008, 0.03), rand(1500, 5000), "band", rand(0.2, 0.9), 2);
  }],
};

// ---------------------------------------------------------------- ob-havo
Object.assign(BANK, {
  // momaqaldiroq: avval qarsillash (yaqinda), keyin uzoq gumburlash
  momaqaldiroq: [5.2, (o, k) => {
    for (let i = 0; i < 5; i++) burst(o, rand(0, 0.25), rand(0.05, 0.2), rand(1800, 3800), "band", rand(0.3, 0.7), 1.2);
    for (let i = 0; i < 14; i++) burst(o, 0.08 + rand(0, 3), rand(0.7, 2), rand(45, 170) * k, "low", rand(0.25, 0.9) * (1 - i / 20));
  }],
  momaqaldiroq_uzoq: [5.5, (o, k) => {
    for (let i = 0; i < 16; i++) burst(o, rand(0, 3.2), rand(0.8, 2.2), rand(35, 110) * k, "low", rand(0.3, 0.8));
  }],
  // qorda g'irchillash va loyda shalop-shulup
  qor_qadam: [0.22, (o, k) => { for (let i = 0; i < 26; i++) burst(o, rand(0, 0.14), rand(0.008, 0.03), rand(1800, 5200) * k, "band", rand(0.3, 1), 3); }],
  loy_qadam: [0.3, (o, k) => {
    burst(o, 0, 0.16, 320 * k, "low", 1);
    voice(o, 0.07, 0.16, { pitch: curve([[0, 70 * k], [0.16, 130 * k]]), noise: 0.85, formants: [[380, 3, 1], [900, 4, 0.5]], gain: 0.7 });
    burst(o, 0.12, 0.1, 1500 * k, "band", 0.25, 2);
  }],
});

// ---------------------------------------------------------------- jonivorlar: har xil holat ovozlari
const bleat = (o, k, at, length, f0, rate, depth, formants) => voice(o, at, length, {
  pitch: curve([[0, f0 * k], [length * 0.2, f0 * 1.07 * k], [length, f0 * 0.86 * k]]), vib: [rate, 0.07], rough: [rate, depth], noise: 0.16,
  formants, env: (t) => fade(t, length, 0.06, length * 0.3),
});
Object.assign(BANK, {
  sigir_uzun: [2.8, (o, k) => voice(o, 0, 2.7, {
    pitch: curve([[0, 74 * k], [0.7, 116 * k], [1.9, 104 * k], [2.7, 70 * k]]), noise: 0.14, rough: [27, 0.24],
    formants: [[curve([[0, 240], [0.8, 380], [2.7, 280]]), 5, 1], [curve([[0, 640], [0.9, 860], [2.7, 690]]), 7, 0.5]], env: (t) => fade(t, 2.7, 0.45, 0.9),
  })],
  sigir_nafas: [1.3, (o, k) => [0, 0.6].forEach((at, i) => voice(o, at, 0.45, { pitch: 60 * k, noise: 0.96, formants: [[i ? 520 : 760, 1.4, 1], [1700, 2, 0.35]], env: (t) => fade(t, 0.45, 0.12, 0.25), gain: i ? 0.7 : 1 }))],
  qoy_qari: [1.4, (o, k) => bleat(o, k, 0, 1.3, 205, 7, 0.55, [[610, 6, 1], [1180, 8, 0.7], [2400, 9, 0.2]])],
  qozi: [0.9, (o, k) => [0, 0.45].forEach((at) => bleat(o, k, at, 0.34, 520, 10, 0.4, [[900, 6, 1], [1800, 8, 0.7], [3200, 9, 0.3]]))],
  uloq: [0.6, (o, k) => bleat(o, k, 0, 0.5, 640, 16, 0.55, [[1200, 6, 1], [2400, 8, 0.7], [3600, 9, 0.3]])],
  ot_pishqirish: [0.9, (o, k) => {
    voice(o, 0, 0.75, { pitch: 48 * k, noise: 0.93, rough: [23, 0.95], formants: [[420, 1.6, 1], [1250, 2.5, 0.6], [2600, 3, 0.25]], env: (t) => fade(t, 0.75, 0.03, 0.4) });
    burst(o, 0.02, 0.12, 2400, "band", 0.4, 1);
  }],
  tovuq_qoqoq: [1.5, (o, k) => [0, 0.3, 0.62, 0.9].forEach((at, i) => voice(o, at, 0.11 + (i === 3 ? 0.3 : 0), {
    pitch: curve([[0, 430 * k], [0.11, 360 * k], [0.41, 610 * k]]), noise: 0.24, formants: [[1000, 5, 1], [2300, 7, 0.5]], env: (t) => fade(t, 0.11 + (i === 3 ? 0.3 : 0), 0.01, 0.05), gain: i === 3 ? 1 : 0.65,
  }))],
  it_uvlash: [3.2, (o, k) => voice(o, 0, 3, {
    pitch: curve([[0, 340 * k], [0.6, 560 * k], [2.2, 520 * k], [3, 300 * k]]), noise: 0.14, vib: [5, 0.02],
    formants: [[760, 5, 1], [1500, 6, 0.45]], env: (t) => fade(t, 3, 0.4, 1),
  })],
  // tuyoq: tuproqda to'mtoq zarb
  tuyoq: [0.16, (o, k) => { burst(o, 0, 0.11, 260 * k, "low", 1.4); ping(o, 0, 0.07, 130 * k, 80 * k, 0.8, 6); burst(o, 0.004, 0.035, 1900 * k, "band", 0.45, 2); }],
  tuyoq_yumshoq: [0.1, (o, k) => { burst(o, 0, 0.07, 300 * k, "low", 1); burst(o, 0.006, 0.03, 1400 * k, "band", 0.2, 1.5); }],
  qanot: [0.7, (o, k) => { for (let i = 0; i < 8; i++) burst(o, i * 0.075 * k, 0.05, rand(700, 1500), "band", 1 - i * 0.09, 1.2); }],
  chuqish: [0.5, (o, k) => [0, 0.13, 0.31].forEach((at) => burst(o, at + rand(0, 0.03), 0.018, 2600 * k, "band", 1, 3))],
});

/** Jonivor qaysi ovozlarni chiqaradi (takrorlanmasin). */
const VARIANTS = {
  sigir: ["sigir", "sigir", "sigir_uzun", "sigir_nafas"], qoy: ["qoy", "qoy", "qoy_qari", "qozi"], echki: ["echki", "echki", "uloq"],
  eshak: ["eshak"], ot: ["ot", "ot_pishqirish", "ot_pishqirish"], tovuq: ["tovuq", "tovuq", "tovuq_qoqoq", "chuqish"], xoroz: ["xoroz"],
};
/** Qadam tovushi: necha metrda bir va qanchalik qattiq. */
const STEPS = { sigir: [0.55, 0.5], qoy: [0.34, 0.25], echki: [0.34, 0.25], eshak: [0.45, 0.45] };

/** Tovush namunalari (balandligi 0.85 ga keltirilgan). */
export function synth(kind, k = 1) {
  const [length, draw] = BANK[kind];
  const data = new Float32Array(Math.floor(length * SR));
  draw(data, k);
  let peak = 0.001;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  for (let i = 0; i < data.length; i++) data[i] *= 0.85 / peak;
  return data;
}

/** Uzluksiz muhit: ikki uchi ulanadigan 4 soniyalik bo'lak. */
export function loop(kind) {
  const length = 4, overlap = 0.5, out = new Float32Array(Math.floor((length + overlap) * SR));
  if (kind === "yomgir") {
    // yomg'ir shitiri: yuqori shovqin va alohida tomchilar
    let low = 0, soft = 0;
    for (let i = 0; i < out.length; i++) {
      const x = Math.random() * 2 - 1;
      low += (x - low) * 0.12;
      soft += (x - low - soft) * 0.55;
      out[i] = soft * 0.34 + low * 0.16;
    }
    for (let i = 0; i < 900; i++) burst(out, rand(0, length), rand(0.004, 0.012), rand(1400, 6000), "band", rand(0.05, 0.4), 4);
  } else if (kind === "suv") {
    const band = bandpass();
    for (let i = 0; i < out.length; i++) {
      if (i % 700 === 0) band.set(rand(500, 1900), 2.5);
      out[i] = band.run(Math.random() * 2 - 1) * 0.5;
    }
    for (let i = 0; i < 70; i++) ping(out, rand(0, length), rand(0.02, 0.06), rand(500, 1400), rand(900, 2200), rand(0.02, 0.09), 3);
  } else {
    let low = 0, low2 = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR, gust = 0.55 + 0.45 * Math.sin((2 * Math.PI * t) / length) * Math.sin((2 * Math.PI * 3 * t) / length);
      low += (Math.random() * 2 - 1 - low) * (0.03 + 0.05 * gust);
      low2 += (low - low2) * 0.2;
      out[i] = low2 * 3 * (0.4 + gust * 0.6);
    }
  }
  const n = Math.floor(length * SR), tail = out.length - n, result = out.slice(0, n);
  for (let i = 0; i < tail; i++) result[i] = result[i] * (i / tail) + out[n + i] * (1 - i / tail);
  return result;
}

const LOUD = { tuyoq: 0.6, tuyoq_yumshoq: 0.35, qanot: 0.5, chuqish: 0.25, sigir_nafas: 0.45, ot_pishqirish: 0.6, it_uvlash: 0.6, momaqaldiroq: 1.2, momaqaldiroq_uzoq: 0.9, qor_qadam: 0.5, loy_qadam: 0.55, ayiq: 1, bori: 0.8, miltiq: 1, chigirtka: 0.25, qadam: 0.4, suv_qadam: 0.65, sachrash: 0.95, darvoza: 0.75, qush: 0.3, eshik: 0.5, it_erkalanish: 0.6, pul: 0.7, kulgi: 0.6, hoy: 0.7, olov: 0.6, sandon: 0.45 };
const URGENT = new Set(["momaqaldiroq", "momaqaldiroq_uzoq", "ayiq", "miltiq", "bori_irillash", "qulash", "bolta", "pul"]);

export class Sounds {
  constructor() {
    this.ctx = null;
    this.busy = 0;
    this.timer = 0;
    this.buffers = new Map();
    this.last = {};
  }

  /** Brauzer tovushni faqat tugma bosilgandan keyin ruxsat beradi. */
  start() {
    if (this.ctx) return this.ctx.resume();
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;
    const ctx = (this.ctx = new Audio());
    this.out = ctx.createGain();
    this.out.gain.value = 0.55 * settings.volume;
    onSettings((s) => { this.out.gain.value = 0.55 * s.volume; });
    const limiter = ctx.createDynamicsCompressor(); // bir nechta tovush qo'shilganda xirillamaydi
    this.out.connect(limiter).connect(ctx.destination);
    // shovqin namunasi: bozor g'uvillashi va bayram doirasi uchun
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
    this.ambient = Object.fromEntries(["suv", "shamol", "yomgir"].map((kind) => [kind, this.buildLoop(kind)]));
    this.loadSamples();
  }

  /** sounds/royxat.json da ko'rsatilgan yozuvlar sintez o'rniga chalinadi: {"sigir": ["sigir1.ogg"]}. */
  async loadSamples() {
    this.samples = new Map();
    const get = (url) => retry(async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      return res.arrayBuffer();
    });
    const list = await get("sounds/royxat.json").then((data) => JSON.parse(new TextDecoder().decode(data))).catch(() => ({}));
    this.lines = new Map();
    const { gaplar = {}, ...sets } = list;
    const named = new Map();
    for (const [kind, files] of Object.entries(sets))
      for (const file of files) {
        const buffer = await get(`sounds/${file}`).then((data) => this.ctx.decodeAudioData(data)).catch(() => null);
        if (!buffer) continue;
        named.set(file, buffer);
        (this.samples.get(kind) ?? this.samples.set(kind, []).get(kind)).push(buffer);
      }
    for (const [text, file] of Object.entries(gaplar)) if (named.has(file)) this.lines.set(text, named.get(file));
  }

  stop() { this.ctx?.suspend(); }

  /** Sintez qilingan bo'lak (har turdan uch xil nusxa, kerak bo'lganda yasaladi). */
  buffer(kind) {
    const real = this.samples?.get(kind);
    if (real?.length) return real[Math.floor(Math.random() * real.length)];
    if (!BANK[kind]) return null;
    const list = this.buffers.get(kind) ?? [];
    this.buffers.set(kind, list);
    if (list.length < 3 && (!list.length || Math.random() < 0.3)) {
      const data = synth(kind, rand(0.9, 1.12));
      const buffer = this.ctx.createBuffer(1, data.length, SR);
      buffer.getChannelData(0).set(data);
      list.push(buffer);
      return buffer;
    }
    return list[Math.floor(Math.random() * list.length)];
  }

  buildLoop(kind) {
    const data = loop(kind), buffer = this.ctx.createBuffer(1, data.length, SR);
    buffer.getChannelData(0).set(data);
    const src = this.ctx.createBufferSource(), level = this.ctx.createGain();
    src.buffer = buffer;
    src.loop = true;
    level.gain.value = 0;
    src.connect(level).connect(this.out);
    src.start();
    return level;
  }

  /** Vazifa bajarilganda qisqa jiring. */
  chime() {
    if (!this.ctx) return;
    this.tone(this.bus(0.5, 0), [[0, 0.2, 660, 660], [0.14, 0.35, 990, 990]], { type: "sine", band: 820, q: 0.4 });
  }

  bus(volume, pan) {
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    if (this.ctx.createStereoPanner) {
      const side = this.ctx.createStereoPanner();
      side.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(side).connect(this.out);
    } else gain.connect(this.out);
    return gain;
  }

  /** Bozor gapining yozuvi (matni aynan shu bo'lsa). Yozuv yo'q bo'lsa jim qoladi. */
  line(text, volume = 1) {
    const buffer = this.lines?.get(text);
    if (!buffer || !this.ctx || this.ctx.state !== "running" || volume < 0.04) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.bus(Math.min(1, volume), 0));
    src.start();
    return true;
  }

  /** notes: [[boshlanish, davomiylik, chastota boshida, oxirida]] */
  tone(bus, notes, { type = "sawtooth", band = 700, q = 2, wobble = 0, depth = 0 } = {}) {
    const ctx = this.ctx, now = ctx.currentTime;
    for (const [at, length, from, to] of notes) {
      const t = now + at, osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.linearRampToValueAtTime(to, t + length);
      filter.type = "bandpass";
      filter.frequency.value = band;
      filter.Q.value = q;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(1, t + Math.min(0.08, length / 3));
      env.gain.setValueAtTime(1, t + length * 0.65);
      env.gain.exponentialRampToValueAtTime(0.001, t + length);
      let tail = env;
      if (wobble) {
        const trem = ctx.createGain(), lfo = ctx.createOscillator(), amount = ctx.createGain();
        trem.gain.value = 1 - depth;
        lfo.frequency.value = wobble;
        amount.gain.value = depth;
        lfo.connect(amount).connect(trem.gain);
        lfo.start(t);
        lfo.stop(t + length);
        env.connect(trem);
        tail = trem;
      }
      osc.connect(filter).connect(env);
      tail.connect(bus);
      osc.start(t);
      osc.stop(t + length + 0.02);
    }
  }

  hiss(bus, notes, type, freq) {
    const ctx = this.ctx, now = ctx.currentTime;
    for (const [at, length, level = 1] of notes) {
      const t = now + at, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), env = ctx.createGain();
      src.buffer = this.noise;
      filter.type = type;
      filter.frequency.value = freq;
      env.gain.setValueAtTime(level, t);
      env.gain.exponentialRampToValueAtTime(0.001, t + length);
      src.connect(filter).connect(env).connect(bus);
      src.start(t, Math.random());
      src.stop(t + length);
    }
  }

  /**
   * kind: BANK dagi nom. Bir xil tovush ustma-ust chalinmaydi, birdaniga 6 tadan oshmaydi,
   * uzoqdagisi bo'g'iq eshitiladi (far: 0..1).
   */
  play(kind, volume = 1, pan = 0, far = 0, rate = 1) {
    if (!this.ctx || this.ctx.state !== "running" || volume < 0.02) return false;
    const urgent = URGENT.has(kind), now = this.ctx.currentTime;
    if (this.busy >= (urgent ? 9 : 6) || now < (this.last[kind] ?? 0)) return false;
    const buffer = this.buffer(kind);
    if (!buffer) return false;
    this.last[kind] = now + Math.min(1.2, buffer.duration * 0.7);
    const bus = this.bus(volume * (LOUD[kind] ?? 0.85), pan);
    const src = this.ctx.createBufferSource(), air = this.ctx.createBiquadFilter();
    src.buffer = buffer;
    src.playbackRate.value = rand(0.95, 1.05) * rate;
    air.type = "lowpass";
    air.frequency.value = 11000 - far * 9200;
    src.connect(air).connect(bus);
    src.start();
    this.busy++;
    src.onended = () => { this.busy--; bus.disconnect(); };
    return true;
  }

  /** Dunyodagi nuqtadan eshitiladi. */
  playAt(kind, pos, ear, yaw, reach = 34, level = 1, rate = 1) {
    const dx = pos.x - ear.x, dz = pos.z - ear.z, d = Math.hypot(dx, dz);
    if (d > reach) return false;
    const pan = d < 0.5 ? 0 : (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / d;
    return this.play(kind, level * (1 - d / reach) ** 1.5, pan * 0.8, d / reach, rate);
  }

  /**
   * Bayram kuyi (musiqa.js): maydonga yaqinlashgan sari balandlaydi. Yozuv kadrlar orasida
   * bo'lak-bo'lak tayyorlanadi, keyin aylanib chalinadi.
   */
  music(dt, level, wedding) {
    const kind = wedding ? "toy" : "bayram";
    if (!this.ctx || this.ctx.state !== "running") return;
    const on = level >= 0.03;
    if (this.song && (!on || this.song.kind !== kind)) {
      const { source, gain } = this.song;
      gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      source.stop(this.ctx.currentTime + 0.8);
      this.song = null;
    }
    if (!on) return;
    if (this.song) return this.song.gain.gain.setTargetAtTime(level * 0.75, this.ctx.currentTime, 0.25);
    const songs = (this.songs ??= {});
    if (!songs[kind]) {
      const job = ((this.jobs ??= {})[kind] ??= build(wedding));
      const step = job.next();
      if (!step.done) return;
      const buffer = this.ctx.createBuffer(1, step.value.length, SAMPLE_RATE);
      buffer.getChannelData(0).set(step.value);
      songs[kind] = buffer;
    }
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = songs[kind];
    source.loop = true;
    gain.gain.value = level * 0.75;
    source.connect(gain).connect(this.out);
    source.start();
    this.song = { kind, source, gain, start: this.ctx.currentTime };
  }

  /** Raqs uchun: kuy boshidan beri o'tgan zarblar soni (ovoz o'chiq bo'lsa ham yuradi). */
  beat() {
    return (this.song ? this.ctx.currentTime - this.song.start : performance.now() / 1000) / BEAT;
  }

  /** Atrofdagi joy: suv bo'yi, tog'/cho'l shamoli, daraxtzor. */
  zone(ear) {
    const { x, z } = ear;
    const water = Math.max(this.flow?.(x, z) ?? 0, inWater(x, z, 3) ? 1 : inWater(x, z, 14) ? 0.35 : 0);
    const edge = Math.sqrt(Math.sqrt(x ** 4 + z ** 4));
    const wind = Math.min(1, Math.max(0, (edge - 300) / 130) + height(x, z) / 18);
    const trees = (x < -200 && z < -30) || (x > -58 && x < -2 && z > 26 && z < 62) || (x < -14 && x > -181 && z > 175) ? 1 : edge < 200 ? 0.45 : 0.15;
    return { water, wind, trees, village: edge < 190 ? 1 : 0 };
  }

  /** animals: [{name, model}], crowd: bozor markazigacha masofa (m), quiet: suhbat ketyapti */
  update(dt, ear, yaw, animals, crowd, hour, quiet = false) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const day = hour >= 7 && hour < 20, night = hour < 5.5 || hour >= 20;
    const duck = quiet ? 0.3 : 1, now = this.ctx.currentTime;
    const zone = this.zone(ear);
    this.ambient.suv.gain.setTargetAtTime(zone.water * 0.2 * duck, now, 0.6);
    // ob-havo: shamol va yomg'ir (uy ichida bo'g'iqroq)
    const sky = this.weather?.() ?? { wind: 0, rain: 0, indoors: false, snow: 0 }, inside = sky.indoors ? 0.3 : 1;
    this.ambient.shamol.gain.setTargetAtTime((zone.wind * 0.12 + Math.max(0, sky.wind - 0.35) * 0.6) * duck * inside, now, 1.2);
    this.ambient.yomgir.gain.setTargetAtTime(Math.min(1, sky.rain * 1.15) * 0.62 * duck * (sky.indoors ? 0.45 : 1), now, 0.8);
    this.footsteps(dt, ear, yaw, animals);
    // bozor shovqini: odamlarning haqiqiy gaplari uzoqroqdan, bir-biriga ulanib eshitiladi
    if (day && !quiet && crowd < 34 && (this.chatter = (this.chatter ?? 0) - dt) <= 0) {
      const near = 1 - crowd / 34;
      this.chatter = rand(0.5, 1.6);
      this.last.bozor = 0;
      this.play("bozor", rand(0.16, 0.38) * (0.35 + near * 0.65), rand(-0.9, 0.9), rand(0.45, 0.75), rand(0.94, 1.08));
    }
    if ((this.timer -= dt) > 0) return;
    this.timer = 0.5;
    // qushlar kunduzi daraxtzorda, chigirtka tunda
    if (!quiet && sky.rain < 0.15 && sky.snow < 0.15) { // yomg'ir va qorda qush-chigirtka jim
      if (day && Math.random() < zone.trees * 0.14) this.play("qush", rand(0.15, 0.4), rand(-0.8, 0.8), 0.3);
      if (night && Math.random() < 0.34) this.play("chigirtka", rand(0.3, 0.7), rand(-0.8, 0.8), 0.2);
      // uzoqdagi qishloq: it hurishi va chaqiriqlar
      if (zone.village && night && Math.random() < 0.025) this.play(Math.random() < 0.2 ? "it_uvlash" : "it", rand(0.06, 0.18), rand(-1, 1), 0.85);
    }
    const dawn = hour >= 4.5 && hour < 8;
    for (const a of animals) {
      if (!a.model.visible || !(a.name in EVERY)) continue;
      // tunda jim, tongda xo'roz tez-tez qichqiradi
      let every = EVERY[a.name];
      if (a.name === "xoroz" && dawn) every = 6;
      else if (hour < 5 || hour >= 21) every *= 6;
      if (quiet) every *= 3;
      if (Math.random() < this.timer / every) {
        const list = VARIANTS[a.name];
        a.model.userData.pitch ??= rand(0.9, 1.12); // har bir jonivorning o'z ovozi bor
        if (this.playAt(list[Math.floor(Math.random() * list.length)], a.model.position, ear, yaw, 34, 1, a.model.userData.pitch)) a.model.userData.call = 1.6;
      }
    }
  }

  /** Yaqindagi jonivorlar yurganda tuyoq tovushi; hurkkan tovuq qanot qoqadi. Otlarniki alohida (hoof). */
  footsteps(dt, ear, yaw, animals) {
    for (const a of animals) {
      const bird = a.name === "tovuq" || a.name === "xoroz";
      if (!(bird || a.name in STEPS) || !a.model.visible) continue;
      const p = a.model.position, state = a.model.userData;
      if (Math.abs(p.x - ear.x) > 14 || Math.abs(p.z - ear.z) > 14) { state.from = null; continue; }
      const from = state.from ?? (state.from = { x: p.x, z: p.z, walked: 0 });
      const moved = Math.hypot(p.x - from.x, p.z - from.z), speed = moved / Math.max(dt, 1e-3);
      from.x = p.x;
      from.z = p.z;
      if (moved > 1) continue; // sakrab o'tdi
      if (bird) {
        if (speed > 1.2 && Math.random() < dt * 2.5) this.playAt("qanot", p, ear, yaw, 14);
        continue;
      }
      const [stride, level] = STEPS[a.name];
      if ((from.walked += moved) > stride) {
        from.walked = 0;
        this.playAt("tuyoq_yumshoq", p, ear, yaw, 12, level * 2);
      }
    }
  }

  /** Otning tuyog'i yerga tegdi. */
  hoof(pos, ear, yaw, speed) {
    this.playAt("tuyoq", pos, ear, yaw, 30, Math.min(1, 0.4 + speed * 0.08), 0.9 + Math.random() * 0.2);
  }
}
