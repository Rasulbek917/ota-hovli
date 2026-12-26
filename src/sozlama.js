// O'yinchi sozlamalari: shu qurilmada saqlanadi, o'zgargan zahoti ta'sir qiladi.
const STORE = "oyin-sozlama";
const DEFAULT = { sens: 1, volume: 1, voice: 1, invert: false };

const read = () => {
  try { return JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { return {}; }
};
const clamp = (v, lo, hi, or) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
const stored = read();

export const settings = {
  sens: clamp(stored.sens, 0.3, 2.5, DEFAULT.sens), // atrofga qarash sezgirligi
  volume: clamp(stored.volume, 0, 1, DEFAULT.volume), // umumiy tovush
  voice: clamp(stored.voice, 0, 1, DEFAULT.voice), // odamlar ovozi
  invert: stored.invert === true, // tepaga-pastga teskari
};

const listeners = [];
export const onSettings = (run) => listeners.push(run);

export function change(patch) {
  Object.assign(settings, patch);
  try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* xotira yopiq: shu safargacha */ }
  for (const run of listeners) run(settings);
}
