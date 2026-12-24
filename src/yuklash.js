// Sekin yoki uzilib turadigan internet uchun: bir vaqtda oz fayl so'raladi, uzilgani qayta so'raladi.
const AT_ONCE = 8, TRIES = 5;
let busy = 0;
const waiting = [];

/** load() va'dasini navbat bilan bajaradi; xato bo'lsa kutib, yana urinadi. */
export async function retry(load) {
  // bo'shagan o'rin to'g'ridan-to'g'ri navbatdagiga o'tadi
  if (busy >= AT_ONCE) await new Promise((go) => waiting.push(go));
  else busy++;
  try {
    for (let i = 1; ; i++) {
      try {
        return await load();
      } catch (error) {
        if (i >= TRIES) throw error;
        await new Promise((done) => setTimeout(done, 800 * i));
      }
    }
  } finally {
    const next = waiting.shift();
    if (next) next();
    else busy--;
  }
}
