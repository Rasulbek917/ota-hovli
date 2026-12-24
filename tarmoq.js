// Birga o'ynash: bitta Wi-Fi'dagi o'yinchilar bir-birini ko'radi. Holat faqat xotirada turadi,
// har o'yinchi sekundiga bir necha marta o'zinikini yuboradi va boshqalarnikini oladi.
const MAX = 8; // bir xonada ko'pi bilan
const GONE = 5000; // shuncha jim tursa chiqib ketgan hisoblanadi

const players = new Map(); // id -> { state, seen, inbox }

const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 100) / 100)) : 0);
const word = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").slice(0, max) : "");

/** Kelgan holatni tekshirib, faqat kerakli maydonlarni oladi. */
const clean = (id, d) => ({
  id,
  name: word(d.name, 24) || "Mehmon",
  x: num(d.x, -1000, 1000), y: num(d.y, -50, 200), z: num(d.z, -1000, 1000),
  r: num(d.r, -100, 100), v: num(d.v, 0, 12), t: num(d.t, 0, 1),
  a: word(d.a, 12), s: word(d.s, 8),
});

/** Bitta so'rov: o'zimnikini qabul qiladi, boshqalarni va menga tegishli zarbalarni qaytaradi. */
export function exchange(data, now = Date.now()) {
  const id = word(data?.id, 24);
  if (!/^[a-z0-9]{6,24}$/.test(id)) return null;
  for (const [key, p] of players) if (now - p.seen > GONE) players.delete(key);
  let me = players.get(id);
  if (!me) {
    if (players.size >= MAX) return { full: true, players: [], hits: [] };
    players.set(id, (me = { inbox: [] }));
  }
  me.state = clean(id, data);
  me.seen = now;
  for (const hit of (Array.isArray(data.hits) ? data.hits : []).slice(0, 4)) {
    const other = players.get(word(hit?.to, 24));
    if (!other || other === me || other.inbox.length > 8) continue;
    // zarba faqat yonma-yon turganda o'tadi
    if (Math.hypot(other.state.x - me.state.x, other.state.z - me.state.z) > 3) continue;
    other.inbox.push({ from: me.state.name, power: hit.power === 2 ? 2 : 1, x: me.state.x, z: me.state.z });
  }
  return { players: [...players.values()].filter((p) => p !== me).map((p) => p.state), hits: me.inbox.splice(0) };
}

/** POST /api/tarmoq. Xuddi AI so'rovlari kabi faqat shu o'yin sahifasidan qabul qilinadi. */
export async function tarmoq(req, res, { hosts, scheme }) {
  const json = (status, data) => res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(data));
  const host = req.headers.host;
  if (!hosts.includes(host) || req.method !== "POST" || req.headers.origin !== `${scheme}://${host}` || !req.headers["content-type"]?.startsWith("application/json"))
    return json(403, { xato: "begona" });
  let body = "";
  for await (const part of req) {
    if ((body += part).length > 2000) return json(413, { xato: "katta" });
  }
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return json(400, { xato: "json" });
  }
  const out = exchange(data);
  return out ? json(200, out) : json(400, { xato: "bosh" });
}
