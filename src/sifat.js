// Grafika sifati va umumiy tezlashtirishlar.
import * as THREE from "three";

const phone = matchMedia("(pointer: coarse)").matches;
const KEY = "oyin-sifat";

/** cap: ekran zichligining yuqori chegarasi (telefonda tiniqlik shunga bog'liq); sight: odamlar chiziladigan masofa; lod: to'liq shakl masofasi koeffitsienti; shadowEvery: soya necha kadrda yangilanadi. */
export const LEVELS = {
  past: { name: "Past (tez)", sight: 40, lod: 0.65, shadows: false, shadowEvery: 1, shadowSize: 512, ratio: 0.75, cap: 1 },
  orta: { name: "O‘rta", sight: phone ? 50 : 65, lod: 0.9, shadows: true, shadowEvery: 2, shadowSize: 1024, ratio: 1, cap: phone ? 1.35 : 1 },
  yuqori: { name: "Yuqori", sight: phone ? 55 : 75, lod: 1, shadows: true, shadowEvery: phone ? 2 : 1, shadowSize: phone ? 1024 : 2048, ratio: 1, cap: phone ? 2 : 1.5 },
};

const saved = (() => { try { return localStorage.getItem(KEY); } catch { return null; } })();
export const quality = { level: "", ...LEVELS[LEVELS[saved] ? saved : "orta"] };
quality.level = LEVELS[saved] ? saved : "orta";

export function setQuality(level) {
  if (!LEVELS[level]) return;
  Object.assign(quality, LEVELS[level], { level });
  try { localStorage.setItem(KEY, level); } catch { /* xotira yopiq: faqat shu seansda */ }
}

// Ko'rinmaydigan shoxlarning matritsasi har kadrda qayta hisoblanmaydi (sahnada 7 mingga yaqin shunday obyekt bor).
// Qayta ko'ringanda o'sha kadrning o'zida yangilanadi.
const update = THREE.Object3D.prototype.updateMatrixWorld;
THREE.Object3D.prototype.updateMatrixWorld = function (force) {
  if (this.visible === false && this.parent !== null) return;
  update.call(this, force);
};
