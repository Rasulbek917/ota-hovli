// Saqlash o'rinlari: uchta alohida o'yin. Birinchi o'rin eski saqlangan o'yin kalitida qoladi.
export const SLOTS = [1, 2, 3];
export const SAVE = "oyin.save.v1";
export const PEOPLE = "oyin.odamlar.v1";
const ACTIVE = "oyin.slot";
const PENDING = "oyin.yangi";

const read = (store, key) => { try { return store.getItem(key); } catch { return null; } };
const write = (store, key, value) => {
  try {
    if (value === null) store.removeItem(key);
    else store.setItem(key, value);
  } catch { /* saqlash ruxsat etilmagan */ }
};

export const active = () => Number(read(globalThis.localStorage, ACTIVE)) || 1;
export const keyFor = (base, slot = active()) => (slot === 1 ? base : `${base}.${slot}`);

/** O'rindagi o'yin haqida qisqacha yoki null (bo'sh). */
export function info(slot) {
  try {
    const { life, at } = JSON.parse(read(localStorage, keyFor(SAVE, slot)));
    if (!life?.inv) return null;
    const p = life.profile;
    return { name: p ? `${p.ism} ${p.familiya}` : "Nomsiz o‘yin", day: life.day, money: life.money, at };
  } catch {
    return null;
  }
}

export function erase(slot) {
  write(localStorage, keyFor(SAVE, slot), null);
  write(localStorage, keyFor(PEOPLE, slot), null);
}

/** Boshqa o'ringa o'tib, sahifa yangilangach o'yin darrov boshlanadi. profile: yangi o'yin ma'lumoti. */
export function open(slot, profile = null) {
  write(localStorage, ACTIVE, String(slot));
  write(sessionStorage, PENDING, JSON.stringify({ profile }));
  location.reload();
}

/** Yuklangandan keyin bir marta: {profile} - o'yinni darrov boshlash kerak; aks holda null. */
export function pending() {
  const text = read(sessionStorage, PENDING);
  write(sessionStorage, PENDING, null);
  try { return JSON.parse(text); } catch { return null; }
}
