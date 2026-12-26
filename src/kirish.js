// Kirish kinosi: otaning so'nggi kunlari. Sahnalar o'yin dunyosining o'zida ijro etiladi
// (video fayl yuklanmaydi, telefonda ham ishlaydi); kuy shu yerda sintez qilinadi.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero, swing } from "./actors.js";
import { FURNITURE, height } from "./layout.js";
import { paint } from "./material.js";
import { clay } from "./world.js";

const el = (tag, className, text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const lerp = THREE.MathUtils.lerp;
const step = (t, a, b) => THREE.MathUtils.smoothstep(t, a, b);

// ---------------------------------------------------------------- personajlar
const HAIR = [new THREE.Color().setRGB(0.13, 0.11, 0.09, THREE.SRGBColorSpace), new THREE.Color().setRGB(0.26, 0.2, 0.16, THREE.SRGBColorSpace)];
const GREY = new THREE.Color(0x8f8b85);

/** Keksaytirish: soch va qosh oqaradi, oq soqol va mo'ylov qo'shiladi. */
function elder(body) {
  body.model.traverse((node) => {
    if (!node.isMesh || !node.geometry.attributes.surf) return;
    node.geometry = node.geometry.clone();
    const surf = node.geometry.attributes.surf;
    for (let i = 0; i < surf.count; i++) {
      const r = surf.getX(i), g = surf.getY(i), b = surf.getZ(i);
      if (HAIR.some((c) => Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b) < 0.002)) surf.setXYZ(i, GREY.r, GREY.g, GREY.b);
    }
    (body.aged ??= []).push(node.geometry);
  });
  const hair = (geometry) => new THREE.Mesh(paint(geometry, null, 0x9a968f, 1), clay());
  const beard = new THREE.Group();
  beard.add(hair(new THREE.SphereGeometry(0.045, 14, 10).scale(1.05, 1.2, 0.4).translate(0, 1.572, 0.07)));
  beard.add(hair(new THREE.SphereGeometry(0.014, 10, 6).scale(2.4, 0.42, 0.6).translate(0, 1.634, 0.099)));
  attach(body, beard);
}

/** Model koordinatalarida yasalgan bo'lakni bosh suyagiga biriktiradi. */
function attach(body, thing) {
  for (const b of Object.values(body.rig.bones)) { b.node.quaternion.copy(b.rest); b.node.position.copy(b.restPos); }
  body.model.rotation.set(0, 0, 0);
  body.model.position.set(0, 0, 0);
  body.root.updateWorldMatrix(true, true);
  thing.applyMatrix4(body.model.matrixWorld);
  body.rig.bones.head.node.attach(thing);
}

/** Ketmon: qo'lda ushlanadi. */
function hoe(models) {
  const model = models.ketmon.clone(true), material = clay();
  model.traverse((n) => { if (n.isMesh) { n.material = material; n.castShadow = true; } });
  model.position.y = -0.9;
  const pivot = new THREE.Group();
  pivot.rotation.order = "YXZ";
  pivot.add(model);
  return pivot;
}

/** Karavotdagi ko'rpa (yostiq karavot modelining o'zida bor). */
function bedding(x, y, z) {
  const group = new THREE.Group(), material = clay();
  const box = (w, h, d, color, py, pz, r) => {
    const mesh = new THREE.Mesh(paint(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, h / 2.1)), "mato", color, 0.95), material);
    mesh.position.set(0, py, pz);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  box(0.82, 0.2, 1.3, 0x8c2f2a, 0.19, 0.34, 0.09);
  for (const at of [-0.12, 0.34, 0.8]) box(0.84, 0.205, 0.09, 0xd8a43c, 0.19, at, 0.03);
  box(0.83, 0.208, 0.14, 0xe8e0d0, 0.19, -0.26, 0.05);
  group.position.set(x, y, z);
  return group;
}

// ---------------------------------------------------------------- holatlar
const hand = new THREE.Vector3();

/** Tik turib ketmon chopish. */
function digging(body, tool, t) {
  body.work("ketmon", t);
  body.hand(hand);
  tool.position.copy(hand);
  tool.rotation.set(swing("ketmon", t), body.root.rotation.y, 0);
}

/** Bir tizzada cho'kkalab o'tirish. k: 0 tik, 1 cho'kkan. head: boshning egilishi, grief: yig'idan qo'l yuzga ko'tarilishi. */
function kneel(body, k, time, head = 0.3, grief = 0) {
  const sob = grief * Math.sin(time * 7) * 0.035;
  body.apply({
    spine: [(0.2 + grief * 0.2) * k + sob], chest: [0.08 * k + sob], head: [(head + grief * 0.25) * k],
    thighR: [0.1 * k], shinR: [1.55 * k], footR: [0.3 * k],
    thighL: [-1.5 * k], shinL: [1.5 * k],
    upperarmR: [lerp(-0.75, -0.95, grief) * k, 0, -0.1 * k], forearmR: [lerp(-0.55, -2.15, grief) * k, 0.3 * grief],
    upperarmL: [lerp(-0.7, -0.95, grief) * k, 0, 0.1 * k], forearmL: [lerp(-0.65, -2.15, grief) * k, -0.3 * grief],
  }, 0.46 * k);
}

/** Otaning to'shakdagi holati. reach: o'g'liga uzatilgan qo'l (0..1), turn: boshi o'g'li tomonga, breath: nafas. */
function ailing(body, time, reach, turn, breath) {
  const b = Math.sin(time * 1.5) * 0.04 * breath;
  body.apply({
    chest: [-b], spine: [b * 0.5], head: [0.12 + b * 0.5, turn],
    upperarmL: [-0.42 * reach, 0, lerp(0.14, 1.05, reach)], forearmL: [-0.5 * reach - 0.05, -0.2 * reach],
    upperarmR: [-0.12, 0, -0.16], forearmR: [-0.2],
    thighL: [0, 0, 0.03], thighR: [0, 0, -0.03],
  });
  body.model.rotation.x = -Math.PI / 2;
  body.model.position.set(0, 0.16, 0.9);
}

/** Boshini quyi solib, qo'lini qovushtirib turish. */
function mourning(body, time, seed, bow = 1) {
  const b = Math.sin(time * 0.9 + seed) * 0.012;
  body.apply({
    spine: [0.07 * bow + b], head: [(0.2 + 0.18 * ((seed * 7) % 1)) * bow, (((seed * 13) % 1) - 0.5) * 0.3],
    upperarmL: [-0.22, 0, -0.03], forearmL: [-0.75, -0.75], upperarmR: [-0.22, 0, 0.03], forearmR: [-0.75, 0.75],
  });
}

// ---------------------------------------------------------------- kuy
/** Sokin mungli kuy (nay ohangida). quiet: kuy tinadigan oraliq, soniya. Qaytaradi: to'xtatish funksiyasi. */
function lament(sounds, { from, to, end }) {
  const ctx = sounds.ctx;
  if (!ctx) return () => {};
  const master = ctx.createGain(), echo = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter();
  master.gain.value = 0.5;
  echo.delayTime.value = 0.42;
  back.gain.value = 0.34;
  soft.type = "lowpass";
  soft.frequency.value = 2100;
  soft.connect(master);
  soft.connect(echo).connect(back).connect(echo);
  echo.connect(master);
  master.connect(sounds.out);
  const note = (freq, at, length, level, type = "triangle", vibrato = 0.007) => {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), wob = ctx.createOscillator(), depth = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    wob.frequency.value = 5.2;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(freq * vibrato, at + Math.min(0.9, length * 0.6));
    wob.connect(depth).connect(osc.frequency);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + Math.min(0.35, length * 0.3));
    gain.gain.setTargetAtTime(0, at + length * 0.75, length * 0.14);
    osc.connect(gain).connect(soft);
    for (const o of [osc, wob]) { o.start(at); o.stop(at + length + 0.8); }
  };
  const D = 293.66, E = (D * 9) / 8, F = (D * 6) / 5, Fs = (D * 5) / 4, G = (D * 4) / 3, A = (D * 3) / 2, Bb = (D * 8) / 5, C = (D * 16) / 9;
  // [chastota, davomiyligi]: o'zimizning ohang, re pardasida
  const tune = [[D, 1.9], [F, 0.9], [E, 0.9], [D, 2.4], [A, 1.8], [Bb, 0.8], [A, 0.9], [G, 2.6], [G, 1], [A, 1], [F, 1.8], [E, 0.9], [F, 0.9], [E, 1.2], [D, 3.2],
    [A, 1.6], [C, 1], [D * 2, 2.6], [C, 0.9], [Bb, 0.9], [A, 2.4], [G, 1], [F, 1], [Fs, 1.2], [G, 2], [F, 1.1], [E, 1.1], [D, 4]];
  const start = ctx.currentTime + 0.3;
  for (let at = 0, i = 0; at < end; i++) {
    const [freq, length] = tune[i % tune.length];
    // vafot lahzasida kuy tinadi, faqat past ohang qoladi
    if (at < from || at > to) note(freq, start + at, length * 1.08, 0.11);
    at += length;
  }
  for (let at = 0; at < end; at += 7.5) {
    note(D / 4, start + at, 8, 0.07, "sine", 0.002);
    note(A / 4, start + at + 0.4, 7.4, 0.035, "sine", 0.002);
  }
  return () => {
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    setTimeout(() => master.disconnect(), 1400);
  };
}

/**
 * Kinoni ijro etadi, tugagach (yoki o'tkazib yuborilganda) done() chaqiriladi.
 * stage: {camera, renderer, scene, frame(dt, look, time), hero, models, hats, fields, lights, sounds, speak(matn, ovoz), name}
 */
export function playIntro(stage, done) {
  const { camera, renderer, scene, hero, sounds, models, hats, lights } = stage;
  const root = el("div", "kino"), shade = el("div", "kino-shade"), caption = el("p", "kino-text"), title = el("div", "kino-title"), skip = el("button", "kino-skip", "O‘tkazib yuborish ›");
  title.append(el("strong", "", "Ota Hovli"), el("span", "", stage.name ? `${stage.name}ning hikoyasi` : "Qishloqdan shahargacha"));
  title.hidden = true;
  skip.type = "button";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Kirish videosi");
  root.append(shade, caption, title, skip);
  document.body.append(root);
  document.body.classList.add("cine");

  const home = { position: hero.root.position.clone(), turn: hero.root.rotation.y, visible: hero.root.visible, hat: hero.hat?.visible };
  const roomColor = lights.room.color.clone();
  // saqlangan o'yindagi yuk (o'tin, chelak) kinoda ko'rinmaydi
  const carried = hero.root.children.filter((c) => c !== hero.model).map((c) => [c, c.visible]);

  // ---------- aktyorlar
  const cast = [];
  const actor = (female, shadeColor, hat, scale = 1) => {
    const body = new Hero(clone(models[female ? "ayol" : "qishloqi"]), shadeColor, true);
    if (hat) body.wear(hats[hat]);
    body.root.scale.setScalar(scale);
    body.animate(0, 0);
    scene.add(body.root);
    cast.push(body);
    return body;
  };
  const father = actor(false, 0x808080);
  const worker = actor(false, 0x808080, "salla"); // daladagi ota: boshida salla
  elder(father);
  elder(worker);
  const boy = actor(false, 0x5c5c5c, "salla", 1.07); // G'ani boy
  const men = Array.from({ length: 11 }, (_, i) => actor(false, [0x2e2e2e, 0x585858, 0x3c3c3c, 0x2e2e2e, 0x808080][i % 5], i % 3 === 0 ? "salla" : "telpak", 0.95 + ((i * 7) % 10) / 100));
  const women = [actor(true, 0x6a6a6a, null, 0.95), actor(true, 0x5c5c5c, null, 0.93)];
  const hoes = [hoe(models), hoe(models)];
  const bed = FURNITURE.karavot;
  const cover = bedding(bed.x, height(bed.x, bed.z) + 0.5, bed.z);
  scene.add(...hoes, cover);

  // otasi bilan ishlagan dala: uyga eng yaqin shudgor
  const field = stage.fields.filter((f) => f.crop === "shudgor").sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0] ?? { x: 34, z: 222 };

  const place = (body, x, z, turn, up = 0) => {
    body.root.position.set(x, height(x, z) + up, z);
    body.root.rotation.set(0, turn, 0);
    body.model.rotation.set(0, 0, 0);
    body.root.visible = true;
  };
  const F = (dx, y, dz) => [field.x + dx, y, field.z + dz];
  const sonBy = [bed.x + 0.8, bed.z + 0.15]; // karavot yonida cho'kkan o'g'il
  const bedside = () => {
    place(father, bed.x, bed.z, 0, 0.5);
    place(hero, ...sonBy, -2.15);
    cover.visible = true;
  };

  // ---------- kadrlar. [x, yerdan balandlik, z]; time - sutka ulushi (0.5 = tush)
  const SHOTS = [
    { seconds: 5.5, time: [0.272, 0.3], from: [-150, 62, 205], to: [-70, 38, 132], look: [[10, 0, 0], [0, 0, -5]], text: "Xorazm. Tog‘ etagidagi kichik qishloq." },
    {
      seconds: 8, time: [0.69, 0.705], from: F(3.6, 1.7, 4.4), to: F(2.4, 1.55, 3.4), look: [F(0, 1, 0), F(0, 1.1, 0)],
      who: "Otangiz", text: "Yer mehnatni yaxshi ko‘radi, o‘g‘lim. Unga bersang, senga qaytaradi.",
      setup() { place(worker, field.x - 0.9, field.z, 0.5); place(hero, field.x + 1, field.z - 0.5, 0.1); hoes[0].visible = hoes[1].visible = true; },
      act(t) { digging(worker, hoes[0], (t / 2.1) % 1); digging(hero, hoes[1], (t / 2.1 + 0.45) % 1); },
    },
    {
      seconds: 7.5, time: [0.72, 0.74], from: F(0.6, 1.6, 4.2), to: F(0.4, 1.35, 2.9), look: [F(-0.5, 1.05, 0), F(0.1, 0.4, -0.2)],
      text: "Bir kuni kechqurun otangiz dalada yiqildi.",
      setup() { place(worker, field.x - 0.9, field.z, Math.PI / 2); place(hero, field.x + 2.4, field.z - 1.2, -1.2); hoes[0].visible = hoes[1].visible = true; },
      act(t, p, dt) {
        const clutch = step(t, 1.4, 2.4), knees = step(t, 2.9, 4), fall = step(t, 4.2, 5.4);
        if (t < 1.4) digging(worker, hoes[0], (t / 2.1) % 1);
        else {
          worker.apply({
            spine: [0.25 * clutch * (1 - fall), Math.sin(t * 5) * 0.07 * clutch * (1 - fall)], head: [0.3 * clutch],
            upperarmR: [-0.55 * clutch * (1 - fall), 0, 0.15 * clutch], forearmR: [-1.9 * clutch * (1 - fall * 0.7), 0.6 * clutch],
            upperarmL: [-0.3 * knees, 0, 0.2 * clutch], forearmL: [-0.3 * knees],
            thighL: [-0.25 * knees * (1 - fall)], thighR: [0.05], shinL: [1.6 * knees * (1 - fall)], shinR: [1.6 * knees * (1 - fall)],
          }, 0.44 * knees * (1 - fall));
          worker.model.rotation.x = 1.5 * fall;
          worker.model.position.y = 0.12 * fall;
          // ketmon qo'ldan tushib, yerda yotadi
          const drop = step(t, 2.2, 2.9);
          hoes[0].position.set(field.x - 0.3, height(field.x, field.z) + lerp(0.9, 0.07, drop), field.z + 0.55);
          hoes[0].rotation.set(lerp(-0.3, -Math.PI / 2, drop), 2.1, 0);
        }
        // o'g'il ketmonni tashlab yugurib keladi va cho'kkalaydi
        const run = step(t, 2.6, 4.9), x = lerp(field.x + 2.4, field.x + 0.3, run), z = lerp(field.z - 1.2, field.z - 0.72, run);
        hero.root.position.set(x, height(x, z), z);
        hero.root.rotation.y = lerp(-1.2, -0.25, step(t, 4.3, 5.2));
        hoes[1].visible = t < 2.4;
        if (t < 2.4) digging(hero, hoes[1], (t / 2.1 + 0.45) % 1);
        else if (t < 4.9) hero.animate(dt, run > 0 && run < 1 ? 3.4 : 0);
        else kneel(hero, step(t, 4.9, 5.7), t, 0.35);
      },
    },
    {
      seconds: 9, indoor: true, time: [0.9, 0.905], from: [-1.4, 2.2, -19.85], to: [-2.1, 1.9, -19.95], look: [[-3.7, 0.7, -19.1], [-3.8, 0.75, -19.3]],
      who: "Otangiz", text: "O‘g‘lim… yaqinroq kel. Vaqtim oz qoldi.",
      setup: bedside,
      act(t) { ailing(father, t, step(t, 2.5, 5), 0.55 * step(t, 1, 3), 1); kneel(hero, 1, t, 0.3); },
    },
    {
      seconds: 9.5, indoor: true, time: [0.91, 0.915], from: [-2.8, 1.85, -19.9], to: [-3.05, 1.65, -19.85], look: [[-3.95, 0.72, -19.62], [-4, 0.72, -19.66]],
      who: "Otangiz", text: "Shu hovlini sotma. G‘ani boydan qarzim bor — uni uzgin, el oldida yuzing yorug‘ bo‘lsin.",
      setup: bedside,
      act(t) { ailing(father, t, 1, 0.6 + Math.sin(t * 0.8) * 0.05, 0.9); kneel(hero, 1, t, 0.35); },
    },
    {
      seconds: 8.5, indoor: true, time: [0.92, 0.925], from: [-4.75, 1.85, -20.35], to: [-4.65, 1.72, -20.2], look: [[-3.6, 0.75, -19.25], [-3.55, 0.8, -19.2]],
      who: "Otangiz", text: "Yerni tashlama. Hech kimga yomonlik qilma. Men sendan roziman, bolam…",
      setup: bedside,
      act(t) { ailing(father, t, 1, 0.6, 0.6); kneel(hero, 1, t, 0.4); },
    },
    {
      seconds: 9, indoor: true, dim: true, time: [0.93, 0.94], from: [-2.1, 1.9, -19.9], to: [-1.3, 2.4, -19.6], look: [[-3.85, 0.7, -19.3], [-3.7, 0.55, -19.1]],
      text: "O‘sha tunda otangiz olamdan o‘tdi.", later: 3.6, fadeOut: 1.8,
      setup: bedside,
      act(t) {
        const gone = step(t, 1.2, 3.4);
        ailing(father, t, 1 - gone, lerp(0.6, -0.15, gone), 0.5 * (1 - step(t, 0.5, 3)));
        kneel(hero, 1, t, 0.4, step(t, 4, 6));
      },
    },
    {
      seconds: 8, time: [0.31, 0.33], from: [7.5, 4.6, 17.5], to: [4.6, 3.1, 14.5], look: [[-0.3, 1, 9.5], [-0.2, 1.1, 9]],
      text: "Ertasiga butun mahalla uni so‘nggi yo‘lga kuzatdi.",
      setup() {
        place(hero, 0, 8.3, 0);
        men.forEach((m, i) => {
          const row = i < 6 ? 0 : 1, col = row ? i - 6 : i;
          place(m, -3 + col * 1.15 + row * 0.55 + (((i * 37) % 10) - 5) * 0.03, 10.6 + row * 1.25, Math.PI + (((i * 53) % 10) - 5) * 0.03);
        });
        women.forEach((w, i) => place(w, -2.6 - i * 0.9, 5.4 - i * 0.3, 0.5));
      },
      act(t) {
        men.forEach((m, i) => mourning(m, t, i * 0.317 + 0.1));
        women.forEach((w, i) => mourning(w, t, i * 0.53 + 0.2));
        mourning(hero, t, 0.11, 1.2);
      },
    },
    {
      seconds: 9, time: [0.4, 0.42], from: [-2.15, 1.8, 7.9], to: [-1.8, 1.72, 8.2], look: [[0.55, 1.42, 9.95], [0.6, 1.45, 10]],
      who: "G‘ani boy", text: "Boshing sog‘ bo‘lsin, yigit. Lekin qarz qoldi: olti kunda yuz ming so‘m berasan.", voice: 3,
      setup() { place(hero, 0, 8.9, 0.64); place(boy, 0.9, 10.1, Math.PI + 0.64); },
      act(t) {
        const g = Math.sin(t * 1.9) * step(t, 0.5, 1.5);
        boy.apply({ head: [0.02, Math.sin(t * 1.1) * 0.08], spine: [-0.04], upperarmR: [-0.55 - g * 0.15, 0, -0.12], forearmR: [-1.15 + g * 0.3, 0.2], upperarmL: [0.05, 0, 0.1], forearmL: [-0.25] });
        mourning(hero, t, 0.41, 0.7);
      },
    },
    {
      seconds: 7, time: [0.268, 0.285], from: [2.4, 1.75, 0.6], to: [1.0, 1.55, -1.4], look: [[0, 1.25, -5], [0, 1.4, -5]],
      text: "Endi hammasi o‘zingizga bog‘liq.", title: true, fadeOut: 0,
      setup() { place(hero, 0, -5, 0); },
      act(t, p, dt) { hero.animate(dt, 0); },
    },
  ];
  const before = (i) => SHOTS.slice(0, i).reduce((sum, s) => sum + s.seconds, 0);
  const death = SHOTS.findIndex((s) => s.dim);

  const from = new THREE.Vector3(), to = new THREE.Vector3(), look = new THREE.Vector3(), aim = new THREE.Vector3();
  const spot = (v, [x, y, z]) => v.set(x, height(x, z) + y, z);
  let index = -1, t = 0, last = 0, over = false, spoken = false, silence = () => {};

  // yozib qo'yilgan ovozlar (sounds/kino01.mp3 ...): telefonda ham eshitiladi
  let voices = [], voice = null;
  const record = (i) => fetch(`sounds/kino${String(i + 1).padStart(2, "0")}.mp3`)
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error("ovoz yo'q"))))
    .then((data) => sounds.ctx.decodeAudioData(data))
    .catch(() => null);
  function quiet() {
    voice?.stop();
    voice = null;
    globalThis.speechSynthesis?.cancel();
  }
  async function utter(shot, i) {
    const buffer = await voices[i];
    if (over || index !== i) return;
    // yozuv ochilmasa qurilmaning bepul ovozi (bo'lsa)
    if (!buffer) return stage.speak(shot.text, { voice: shot.voice ?? 0, mood: shot.who === "Otangiz" ? "shivir" : "tinch" });
    const source = sounds.ctx.createBufferSource(), level = sounds.ctx.createGain();
    source.buffer = buffer;
    level.gain.value = 1.5;
    source.connect(level).connect(sounds.out);
    source.start(sounds.ctx.currentTime + 0.35);
    voice = source;
  }

  function say(shot) {
    spoken = true;
    caption.replaceChildren();
    if (shot.who) caption.append(el("b", "kino-who", shot.who));
    caption.append(shot.who ? `“${shot.text}”` : shot.text);
    caption.classList.remove("on");
    void caption.offsetWidth; // matn har kadrda qaytadan paydo bo'ladi
    caption.classList.add("on");
    quiet();
    utter(shot, index);
  }

  function cut(i) {
    index = i;
    t = 0;
    const shot = SHOTS[i];
    caption.replaceChildren();
    quiet();
    spoken = false;
    for (const body of cast) body.root.visible = false;
    for (const tool of hoes) tool.visible = false;
    cover.visible = false;
    hero.root.visible = i > 0;
    title.hidden = !shot.title;
    shot.setup?.();
    if (!shot.later) say(shot);
  }

  function finish() {
    if (over) return;
    over = true;
    renderer.setAnimationLoop(null);
    removeEventListener("keydown", key, true);
    silence();
    scene.remove(...hoes, cover, ...cast.map((b) => b.root));
    for (const body of cast) {
      body.root.traverse((n) => { if (n.isMesh) n.material.dispose(); });
      for (const geometry of body.aged ?? []) geometry.dispose();
    }
    hero.root.position.copy(home.position);
    hero.root.rotation.set(0, home.turn, 0);
    hero.root.visible = home.visible;
    if (hero.hat) hero.hat.visible = home.hat;
    for (const [thing, was] of carried) thing.visible = was;
    hero.animate(0, 0);
    lights.room.color.copy(roomColor);
    lights.room.intensity = 0;
    quiet();
    root.remove();
    document.body.classList.remove("cine");
    done();
  }

  const key = (e) => {
    e.stopPropagation();
    if (["Escape", "Enter", "Space"].includes(e.code)) {
      e.preventDefault();
      finish();
    }
  };

  /** Bitta kadr: passed - haqiqatda o'tgan vaqt, soniya. */
  function frame(passed) {
    const dt = Math.min(passed, 0.05);
    // video vaqti soat bo'yicha: sekin qurilmada kadr siyrak bo'ladi, lekin cho'zilib ketmaydi
    t += Math.min(passed, 0.5);
    const shot = SHOTS[index], p = Math.min(1, t / shot.seconds);
    const k = calm.matches ? 0.5 : p * p * (3 - 2 * p);
    if (!spoken && t >= shot.later) say(shot);
    camera.position.lerpVectors(spot(from, shot.from), spot(to, shot.to), k);
    look.lerpVectors(spot(aim, shot.look[0]), spot(to, shot.look[1]), k);
    camera.lookAt(look);
    // qorayib almashadi
    const out = shot.fadeOut ?? 0.45;
    shade.style.opacity = Math.max(1 - t / 0.6, out ? 1 - (shot.seconds - t) / out : 0, 0).toFixed(2);
    stage.frame(dt, look, lerp(shot.time[0], shot.time[1], p));
    shot.act?.(t, p, dt);
    if (shot.indoor) {
      // xona: moychiroq yorug'i, vafotdan keyin so'nib boradi
      const flame = 1 + Math.sin(t * 11) * 0.05 + Math.sin(t * 27) * 0.04;
      const left = shot.dim ? 1 - 0.5 * step(t, 2, 5) : 1;
      lights.lamp.intensity = 0;
      lights.room.color.set(0xffa955);
      lights.room.position.set(bed.x + 1.1, height(bed.x, bed.z) + 1.75, bed.z + 0.15);
      lights.room.intensity = 3.2 * flame * left;
      lights.sky.intensity *= 0.45 * (0.6 + 0.4 * left);
      lights.sun.intensity *= 0.25;
    } else lights.room.intensity = 0;
    renderer.render(scene, camera);
    if (t < shot.seconds) return;
    if (index + 1 < SHOTS.length) cut(index + 1);
    else finish();
  }

  function begin() {
    sounds.start();
    if (sounds.ctx) voices = SHOTS.map((_, i) => record(i));
    silence = lament(sounds, { from: before(death) + 0.8, to: before(death) + 6.5, end: before(SHOTS.length) });
    camera.clearViewOffset();
    addEventListener("keydown", key, true);
    if (hero.hat) hero.hat.visible = false;
    for (const [thing] of carried) thing.visible = false;
    cut(0);
    last = performance.now();
    renderer.setAnimationLoop((now) => {
      const passed = Math.max(now - last, 0) / 1000;
      last = now;
      frame(passed);
    });
  }

  skip.addEventListener("click", finish);
  // tovush brauzerda faqat bosishdan keyin chiqadi: sahifa yangi ochilgan bo'lsa tugma ko'rsatiladi
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) {
    const go = el("button", "kino-play", "▶  Videoni boshlash");
    go.type = "button";
    shade.style.opacity = "1";
    root.append(go);
    go.addEventListener("click", () => { go.remove(); begin(); });
    go.focus();
  } else begin();
  return finish;
}
