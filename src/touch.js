// Telefon boshqaruvi (yotiq ekran): chap barmoq — yurish, o'ng barmoq — qarash, ikki barmoq — masofa.
// Tugmalar klaviatura bilan bir xil ishlaydi.
export const TOUCH = matchMedia("(pointer: coarse)").matches || new URLSearchParams(location.search).has("telefon");

const NAMES = { E: "Ekrandagi tugma", F: "«Ish»", T: "«Gap»", P: "Menyu → Garov", R: "Menyu → Urug‘" };

/** Matnlardagi klaviatura harflarini telefondagi tugma nomlariga almashtiradi. */
export function touchText(text) {
  if (!TOUCH) return text;
  return String(text)
    .replace(/: 2–8\./, ".")
    .replace(/ \([2-8]\)/g, "")
    .replace(/R — boshqa urug‘/g, "Boshqasi: Menyu → Urug‘")
    .replace(/R bilan/g, "Menyu → Urug‘ bilan")
    .replace(/\bE bosing/g, "ekrandagi tugmani bosing")
    .replace(/\b([FTPR]) bosing/g, (_, k) => `${NAMES[k]} tugmasini bosing`)
    .replace(/\bE (bilan|bosib)/g, "ekrandagi tugmani $1")
    .replace(/\b([EFTPR]) —/g, (_, k) => `${NAMES[k]} —`)
    .replace(/\(([EFTPR])\)/g, (_, k) => `(${NAMES[k]})`);
}

const ICONS = {
  ish: "M4 20L15 9M13 5l6 6M13 5c2-2 6-2 8 1-3-1-5 0-6 1",
  sakra: "M12 20V5M5 12l7-7 7 7",
  urish: "M7 11V8a1.7 1.7 0 013.4 0V7a1.7 1.7 0 013.4 0v1a1.7 1.7 0 013.4 0v7a5 5 0 01-5 5h-1a5 5 0 01-4.2-2.3L5 14a1.6 1.6 0 012.5-2z",
  mik: "M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v4M8 21h8",
  xurjun: "M5 8h14v12H5zM9 8V5h6v3M5 13h14",
  pus: "M13 6a2 2 0 100-4 2 2 0 000 4zM12 8l-3 6 6 2-1 5M9 14l-4 6M12 9l6 3",
  yot: "M5 14a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM9 14h7l5 3M12 14l3-4",
  menyu: "M4 7h16M4 12h16M4 17h16",
};

// "Amal" (E) alohida tugma emas: yaqinda ish bo'lsa, ekranda chiqadigan yozuvning o'zi bosiladi
const MAIN = [["ish", "Ish", "KeyF"], ["sakra", "Sakra", "Space"], ["urish", "Urish", "KeyG"], ["pus", "Pusish", "KeyC"], ["yot", "Yotish", "KeyZ"]];
const MORE = [
  ["Vazifalar", "KeyJ"], ["Daftar", "KeyL"], ["Xurjun", "KeyI"], ["Xarita", "KeyM"], ["Taqvim", "KeyN"], ["Ot chaqirish", "KeyH"], ["Yeyish", "KeyQ"], ["Urug‘", "KeyR"],
  ["O‘tirish", "KeyX"], ["Yotish", "KeyZ"], ["Ko‘z bilan", "KeyV"], ["Pusish", "KeyC"], ["O‘g‘irlash", "KeyO"],
  ["Garov", "KeyP"], ["Chiqish", "Escape"],
];
const QUICK = ["Assalomu alaykum", "Ahvollar qalay?", "Bozorga yo‘l ko‘rsating", "Men bilan yuring", "Shu yerda turing", "Narxi qancha?", "Kechirasiz"];
const RUN = 1.35; // joystik shu chegaradan nari tortilsa yuguradi

const press = (code) => window.dispatchEvent(new KeyboardEvent("keydown", { code }));
const release = (code) => window.dispatchEvent(new KeyboardEvent("keyup", { code }));
const tap = (code) => { press(code); release(code); };
const buzz = () => navigator.vibrate?.(12); // tugma bosilganda yengil titrash
const el = (tag, id, text) => {
  const node = document.createElement(tag);
  if (id) node.id = id;
  if (text) node.textContent = text;
  return node;
};

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

/** hooks: mic(), keys - bosilgan tugmalar, stick - joystik holati, look(dx, dy), zoom(karra) */
export function touchControls(hud, { mic, keys, stick, look, zoom }) {
  if (!TOUCH) return null;
  document.body.classList.add("touch");
  addEventListener("contextmenu", (e) => e.preventDefault()); // uzoq bosganda menyu chiqmasin

  // ---- ekranning bo'sh joyi: yurish, qarash, masofa
  const zone = el("div", "zone"), joy = el("div", "joy"), knob = el("i");
  joy.append(knob);
  let walk = null; // { id, x, y }
  const looks = new Map();
  const spread = () => {
    const [a, b] = [...looks.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const steer = (e) => {
    const r = joy.offsetWidth / 2;
    const x = (e.clientX - walk.x) / r, y = (e.clientY - walk.y) / r, d = Math.hypot(x, y);
    const k = d > 1 ? 1 / d : 1;
    knob.style.transform = `translate(${x * k * r * 0.62}px, ${y * k * r * 0.62}px)`;
    Object.assign(stick, { on: d > 0.2, x: x * k, y: y * k });
    const want = { KeyW: y * k < -0.3, KeyS: y * k > 0.3, KeyA: x * k < -0.35, KeyD: x * k > 0.35, ShiftLeft: d > RUN };
    for (const [code, on] of Object.entries(want)) on ? keys.add(code) : keys.delete(code);
    joy.classList.toggle("run", d > RUN);
  };
  const halt = () => {
    walk = null;
    Object.assign(stick, { on: false, x: 0, y: 0 });
    knob.style.transform = "";
    joy.style.left = joy.style.top = "";
    joy.classList.remove("run", "held");
    for (const code of ["KeyW", "KeyS", "KeyA", "KeyD", "ShiftLeft"]) keys.delete(code);
  };
  zone.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    closeSheets();
    zone.setPointerCapture(e.pointerId);
    if (!walk && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.4) {
      // joystik barmoq tushgan joyda paydo bo'ladi
      const half = joy.offsetWidth / 2;
      walk = { id: e.pointerId, x: Math.max(e.clientX, half + 6), y: Math.min(e.clientY, innerHeight - half - 6) };
      joy.style.left = `${walk.x - half}px`;
      joy.style.top = `${walk.y - half}px`;
      joy.classList.add("held");
      steer(e);
    } else looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  zone.addEventListener("pointermove", (e) => {
    if (walk?.id === e.pointerId) return steer(e);
    const p = looks.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    const before = looks.size === 2 ? spread() : 0;
    p.x = e.clientX;
    p.y = e.clientY;
    if (before) zoom(before / Math.max(spread(), 1));
    else look(dx, dy);
  });
  const lift = (e) => {
    if (walk?.id === e.pointerId) halt();
    looks.delete(e.pointerId);
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) zone.addEventListener(type, lift);
  addEventListener("blur", () => { halt(); looks.clear(); });

  // ---- tugmalar
  const button = (label, run, cls = "", name = null) => {
    const b = el("button");
    b.type = "button";
    b.className = cls;
    if (name) b.append(icon(name));
    b.append(el("span", "", label));
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); buzz(); run(); });
    return b;
  };
  const hotbar = document.getElementById("hotbar");
  const more = el("div", "more");
  more.hidden = true;
  const closeSheets = () => { more.hidden = true; };
  for (const [label, code] of MORE) more.append(button(label, () => { more.hidden = true; tap(code); }));
  // APK ichida: kompyuter manzili o'zgarsa qayta ulash
  if (window.OyinNative) more.append(button("Ulanish", () => { more.hidden = true; window.OyinNative.settings(); }));

  const pad = el("div", "pad");
  for (const [name, label, code] of MAIN) pad.append(button(label, () => { closeSheets(); tap(code); }, `b-${name}`, name));
  // bitta gap tugmasi: odam bilan suhbatni ochadi va darrov mikrofonni yoqadi
  pad.append(button("Gap", () => { closeSheets(); mic(); }, "b-mic", "mik"));
  const menu = button("Menyu", () => { more.hidden = !more.hidden; }, "", "menyu");
  menu.id = "menu";
  const bag = button("Xurjun", () => { closeSheets(); tap("KeyI"); }, "", "xurjun");
  bag.id = "bag";
  hotbar.addEventListener("click", closeSheets);

  // brauzerda telefon tik ushlansa, yon tomonga burishni so'raydi (ilova o'zi yotiq ochiladi)
  const rotate = el("div", "rotate", "Telefonni yon tomonga buring");

  hud.prepend(zone); // eng pastda: qolgan hamma narsa uning ustida turadi
  hud.append(joy, pad, bag, menu, more, rotate);

  // ---- xarita va yozuvlar bosiladi
  document.getElementById("map").addEventListener("pointerdown", () => tap("KeyM"));
  document.getElementById("bigmap").addEventListener("pointerdown", () => tap("KeyM"));
  document.getElementById("prompt").addEventListener("pointerdown", () => { buzz(); tap("KeyE"); });

  // ---- suhbatda yozmasdan javob berish uchun tayyor gaplar
  const form = document.getElementById("chat-form"), input = document.getElementById("chat-input");
  const chips = el("div", "chips"); // bir qatorda, yon tomonga suriladi
  for (const text of QUICK) {
    const chip = el("button", "", text);
    chip.type = "button";
    chip.addEventListener("click", () => { input.value = text; form.requestSubmit(); });
    chips.append(chip);
  }
  form.before(chips);
  input.placeholder = "Xabar yozing";

  const ish = pad.querySelector(".b-ish span");
  return {
    update(tool) {
      if (ish.textContent !== tool) ish.textContent = tool;
    },
  };
}
