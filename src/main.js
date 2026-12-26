import * as THREE from "three";
import { buildWorld, clay, loadModels } from "./world.js";
import { createPhysics } from "./physics.js";
import { Herd, Hero, Horse, Stable } from "./actors.js";
import { clone as cloneModel } from "three/addons/utils/SkeletonUtils.js";
import { Realm } from "./xonlik.js";
import { Urush } from "./urush.js";
import { OTLAR, Usta } from "./usta.js";
import { NightThieves } from "./tungi.js";
import { Court } from "./yigin.js";
import { Jarchi } from "./jarchi.js";
import { Hamroh } from "./hamroh.js";
import { Army } from "./jang.js";
import { cityModels } from "./shahar.js";
import { carveDoors, Doors } from "./doors.js";
import { cutPanes, Windows } from "./derazalar.js";
import { Riding } from "./riding.js";
import { Villagers } from "./people.js";
import { Social } from "./social.js";
import { Chat } from "./chat.js";
import { Nav } from "./nav.js";
import { Work } from "./work.js";
import { Homes } from "./homes.js";
import { Law } from "./law.js";
import { Crowd } from "./crowd.js";
import { Events, monthOf, upcoming, spin } from "./events.js";
import { Birga } from "./birga.js";
import { newCode, normalize, supported } from "./aloqa.js";
import { settings } from "./sozlama.js";
import { Lod } from "./sodda.js";
import { KeyMenu, own } from "./kalit.js";
import { Raid } from "./reja.js";
import { Panic } from "./vahima.js";
import { grade, Ambience, Contacts, AutoScale } from "./real.js";
import { hush, keysChanged, server, why } from "./talk.js";
import { playIntro } from "./kirish.js";
import { prepare, renew } from "./kinoovoz.js";
import { Mic } from "./mic.js";
import { TOUCH, touchControls, touchText } from "./touch.js";
import { Thieves } from "./ogrilar.js";
import { quality, setQuality } from "./sifat.js";
import { Wildlife } from "./hayvonot.js";
import { Wood } from "./otin.js";
import { Hunt } from "./ov.js";
import { choreProp } from "./family.js";
import { Savdo } from "./savdo.js";
import { Avlod } from "./avlod.js";
import { Bazaar, makeGoat, marketAnimals } from "./bazaar.js";
import { Bubbles } from "./bubbles.js";
import { Sounds } from "./sounds.js";
import { FarmView } from "./farm.js";
import { UI } from "./ui.js";
import { add, bake, bump, meal, water as jar, market, CELL, CROPS, eat, Farm, isNight, ITEMS, newLife, price, sleep, startingFarm, take, tick, TOOLS } from "./life.js";
import { Quests } from "./quests.js";
import { QuestHud } from "./questhud.js";
import { FURNITURE, height, HOME, makeMap, soriSeats, WORLD } from "./layout.js";
import { Canal, DAM } from "./canal.js";
import { Water } from "./suv.js";
import { KANAL, MANBA, nearDitch } from "./suvtarmogi.js";
import { ANHOR, anhorX, HOVUZ, inWater, KOL, quyosh } from "./tabiat.js";
import { stepLegs } from "./legs.js";
import { Story } from "./voqealar.js";
import { Weather } from "./obhavo.js";
import { LENGTHS, seasonLength, setLength, useCalendar, yearT } from "./fasl.js";
import { active, keyFor, pending, SAVE as BASE } from "./slots.js";
import { MainMenu } from "./menyu.js";
import { inMeadow, Mowers } from "./orim.js";
import { Poverty } from "./kambag.js";
import { around, BACK, Cargo, describe, gather, HORSE, isCrop, load as cargoOf, store, takeOut, toHorse, total } from "./yuk.js";

const $ = (id) => document.getElementById(id);
const canvas = $("scene");
const loading = $("loading");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const SAVE = keyFor(BASE); // tanlangan saqlash o'rni

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (error) {
  loading.textContent = "Brauzeringizda 3D (WebGL) ishlamayapti. Chrome yoki Edge’ni yangilab ko‘ring.";
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
grade(renderer); // neytral egri chiziq ustiga kino rang ishlovi

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c8ea);
scene.fog = new THREE.Fog(0xa9c8ea, 150, 1450);
const camera = new THREE.PerspectiveCamera(50, 1, 0.25, 1800);
const sky = new THREE.HemisphereLight(0xd2e2ff, 0xa4815a, 1.55); // pastdan iliq: loy tuproqdan qaytgan nur
const sun = new THREE.DirectionalLight(0xfff0d8, 2.3);
const lamp = new THREE.PointLight(0xffffff, 0, 12, 1.6);
lamp.position.set(HOME.x, 2.4, HOME.z);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
sun.shadow.radius = 2.5; // soya chetlari yumshoq
// xona ichini yorituvchi chiroq: soni o'zgarmasin deb doim sahnada turadi
const roomLight = new THREE.PointLight(0xffffff, 0, 11, 1.3);
scene.add(sky, sun, sun.target, lamp, roomLight);
const ambience = new Ambience(renderer, scene);
const contacts = new Contacts(scene);
const lod = new Lod(scene); // uzoqdagi odam va hayvonlar soddaroq chiziladi

const autoScale = new AutoScale(() => setRatio());
function setRatio() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality.cap) * quality.ratio * autoScale.scale);
}

/** Tanlangan grafika sifatini qo'llaydi. */
function applyQuality() {
  setRatio();
  sun.castShadow = quality.shadows;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  renderer.shadowMap.needsUpdate = true;
}
applyQuality();
let frame = 0;
function nextQuality() {
  const order = ["past", "orta", "yuqori"];
  setQuality(order[(order.indexOf(quality.level) + 1) % order.length]);
  applyQuality();
  if (world && state.ready) world.update(camera.position, camera.position, true);
  return quality.name;
}

let riding, doors;
const state = {
  playing: false, ready: false, pose: null, action: null, inside: false, room: null, indoor: 0,
  get mount() { return riding?.horse ?? null; }, // minib turgan ot
  yaw: Math.PI, pitch: 0.28, distance: 5.6, lastDrag: -10, time: 0, fed: 0,
  heroSpeed: 0, horseSpeed: 0, sleeping: 0, dance: null,
  fpv: false, fp: false, heading: 0, sneak: false, faint: null, fades: [],
};
const keys = new Set();
const map = makeMap();
let kit, hamroh, jarchi, court, night, usta, world, physics, hero, stable, herd, people, farmView, walker, rider, roof, coat, hats, tools, social, chat, work;
let homes, law, crowd, events, bazaar, raid, panic;
let questHud, wild, wood, hunt, savdo, avlod, horseVoices, birga;
const sounds = new Sounds();
let spoken = null; // mikrofonda aytayotgan suhbatdosh
const mic = new Mic({
  state: (now) => {
    const text = now === "yozmoqda" ? "Gapiring… (to‘xtatish: yana bosing)" : now === "tanimoqda" ? "Tinglanmoqda…" : "";
    $("mic-state").textContent = text;
    $("mic-state").hidden = !text;
    document.body.classList.toggle("listening", now === "yozmoqda");
  },
  text: (text) => {
    if (!chat.who || chat.who !== spoken) return ui.toast("Suhbatdosh uzoqlashib ketdi.");
    $("chat-input").value = text;
    chat.send();
  },
  error: (text) => ui.toast(text, 5),
});

/** B yoki mikrofon tugmasi: yaqindagi odam bilan ovoz bilan gaplashish. */
function voice() {
  if (!state.playing || state.faint || state.sleeping) return;
  if (mic.active) return mic.stop();
  if (!chat.who) talkTo();
  if (!chat.who) return;
  spoken = chat.who;
  if (TOUCH) $("chat-input").blur(); // telefonda klaviatura ochilib qolmasin
  hush();
  mic.start();
}
const bubbles = new Bubbles(camera, $("bubbles"));
const knocked = { x: 0, z: 0, t: 0 }; // zarbadan orqaga surilish

// ---------------------------------------------------------------- saqlash
function load() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE));
    return data?.life?.inv ? data : null;
  } catch {
    return null;
  }
}
let canal, cargo, story, mowers, poverty, windows, suv, weather, thieves, army, realm, urush;
const wade = { water: null, sink: 0, walked: 0, still: 0, x: 0, z: 0 };
const saved = load();
const life = { ...newLife(), ...saved?.life };
useCalendar((life.fasl ??= { len: 6, shift: 0 })); // fasl uzunligi saqlanadi
const begin = pending(); // menyudan tanlangan bo'lsa o'yin darrov boshlanadi
if (begin?.profile) life.profile = begin.profile;
const farm = saved ? new Farm(saved.cells) : startingFarm();
let wiped = false;

function save() {
  if (!state.ready || wiped) return;
  const pos = state.mount ? state.mount.root.position : walker.pos;
  try {
    localStorage.setItem(SAVE, JSON.stringify({ life, cells: farm.list(), piles: farmView.piles, pos: [pos.x, pos.z, pos.y], at: Date.now() }));
  } catch { /* saqlash ruxsat etilmagan bolsa oyin baribir ishlayveradi */ }
}

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const down = (...codes) => codes.some((c) => keys.has(c));
const player = () => (state.mount ?? hero).root;
const near = (pos, spot, reach) => Math.hypot(pos.x - spot.x, pos.z - spot.z) < reach;

const ui = new UI({
  life: () => life,
  changed: () => { dress(); save(); },
  pick: (id) => selectTool(id),
  repay: (id) => law.repay(id),
  buyAnimal: (kind) => bazaar.buy(kind),
  sellAnimal: (uid) => bazaar.sellAnimal(uid),
  book: () => avlod.book(),
  plant: (id) => {
    // ko'chat o'yinchi oldiga o'tqaziladi
    const at = hero.root.position, turn = hero.root.rotation.y, x = at.x + Math.sin(turn) * 1.3, z = at.z + Math.cos(turn) * 1.3;
    const spot = new THREE.Vector3(x, 0, z);
    world.grid.collide(spot, 0.6);
    if (state.mount || state.room || state.inside || Math.hypot(spot.x - x, spot.z - z) > 0.01 || farm.at(x, z) || canal.has(x, z)) return ui.toast("Bu yerga ko‘chat o‘tqazib bo‘lmaydi: ochiq joyga chiqing.", 4);
    if ((life.kochat ?? []).some((t) => Math.hypot(t.x - x, t.z - z) < 2.5)) return ui.toast("Ko‘chatlar orasi kamida 2.5 metr bo‘lsin.", 4);
    if (!take(life, id)) return;
    (life.kochat ??= []).push({ species: ITEMS[id].sapling, x: +x.toFixed(2), z: +z.toFixed(2), day: life.day + life.time });
    bump(life, "planted");
    save();
    ui.toast("Ko‘chat o‘tqazildi. 16 kunda katta daraxt bo‘ladi, 12-kundan yozda meva beradi.", 5);
  },
  season: () => {
    setLength(life.fasl, life.day, LENGTHS[(LENGTHS.indexOf(seasonLength()) + 1) % LENGTHS.length]);
    save();
    ui.toast(`Endi bir fasl ${seasonLength()} o‘yin kuni.`);
  },
  horseNear: () => near(player().position, stable.horses[0].root.position, 20),
  reset: () => { wiped = true; try { localStorage.removeItem(SAVE); } catch { /* */ } Social.reset(); location.reload(); },
});

// ---------------------------------------------------------------- yorug'lik: kecha va kunduz
const DAY_SKY = new THREE.Color(0xa9c8ea), NIGHT_SKY = new THREE.Color(0x0e1626), DUSK_SKY = new THREE.Color(0xe3a878);
const NOON_SUN = new THREE.Color(0xffeac4), LOW_SUN = new THREE.Color(0xff9a4a), MOON = new THREE.Color(0x9ab4e8);
let daylight = 1;

function light(at, time = life.time) {
  const a = (time - 0.25) * Math.PI * 2;
  daylight = THREE.MathUtils.smoothstep(Math.sin(a), -0.12, 0.35);
  const moon = daylight < 0.05;
  // quyosh sharqdan chiqib g'arbga botadi; tushda ~55°, soyalar uzunroq va hajm aniqroq
  const east = moon ? 25 : Math.cos(a) * 55, up = moon ? Math.abs(Math.sin(a)) * 48 : Math.sin(a) * 48;
  sun.position.set(at.x + east, at.y + Math.max(15, up), at.z + 34);
  sun.target.position.copy(at);
  quyosh.dir.value.set(east, moon ? Math.max(15, up) : up, 34).normalize();
  quyosh.day.value = daylight;
  // quyosh kuchli, osmon yorug'i yumshoq: soyalar aniq, hajm ko'rinadi
  sun.intensity = 0.45 + 3.7 * daylight;
  // tong va shomda quyosh qizg'ish, tunda oy ko'kish
  const high = THREE.MathUtils.smoothstep(Math.sin(a), 0, 0.55);
  if (moon) sun.color.copy(MOON);
  else sun.color.lerpColors(LOW_SUN, NOON_SUN, high);
  quyosh.color.value.copy(sun.color);
  sky.intensity = 0.85 + 0.72 * daylight;
  scene.background.lerpColors(NIGHT_SKY, DAY_SKY, daylight);
  scene.background.lerp(DUSK_SKY, (1 - high) * daylight * (1 - daylight) * 2.6);
  scene.fog.color.copy(scene.background);
  lamp.intensity = 14 * (1 - daylight);
  weather?.tint(scene, sun, sky, daylight);
  // "Past (tez)" darajada muhit xaritasisiz; boshqalarda osmon yorug'ining bir qismini u beradi
  if (quality.level === "past") ambience.off();
  else {
    sky.intensity *= 0.72 + 0.6 * (1 - daylight); // tunda yo'l ko'rinib tursin
    ambience.update(scene.background, sun, quyosh.dir.value, daylight, state.indoor);
  }
}

/** Yaqindagi odam va mollar ostiga soya qo'yadi. */
function ground() {
  if (!state.ready) return;
  contacts.begin(daylight);
  const near = (p, reach = 34) => Math.abs(p.x - camera.position.x) < reach && Math.abs(p.z - camera.position.z) < reach;
  if (!state.mount && hero.root.visible && !state.pose && !state.sleeping && !state.faint && walker.grounded) {
    const p = hero.root.position;
    contacts.add(p.x, p.y, p.z, 0.46);
  }
  for (const c of social.all()) {
    const p = c.body.root.position;
    if (c.body.root.visible && !c.person?.seat && !c.asleep && near(p)) contacts.add(p.x, p.y, p.z, c.child ? 0.34 : 0.46);
  }
  for (const a of herd.list) if (a.model.visible && near(a.model.position)) contacts.add(a.model.position.x, a.model.position.y, a.model.position.z, a.radius * 1.15);
  for (const horse of stable.horses) if (horse.root.visible && near(horse.root.position)) contacts.add(horse.root.position.x, horse.root.position.y, horse.root.position.z, 1.05);
  contacts.end();
}

// ---------------------------------------------------------------- kirish sahnasi (scroll)
const shots = [
  { at: 0, pos: v(-90, 150, 300), look: v(10, 0, 0) },
  { at: 0.34, pos: v(62, 15, 70), look: v(22, 1, 38) },
  { at: 0.67, pos: v(150, 70, 130), look: v(280, 0, -40) },
  { at: 1, pos: v(0, 3.6, -3), look: v(0.3, 1.2, -13) },
];

function introPose() {
  const max = document.documentElement.scrollHeight - innerHeight;
  const p = reduced.matches || max <= 0 ? 0 : THREE.MathUtils.clamp(scrollY / max, 0, 1);
  let i = 0;
  while (i < shots.length - 2 && p > shots[i + 1].at) i++;
  const a = shots[i], b = shots[i + 1];
  const t = THREE.MathUtils.smoothstep(p, a.at, b.at);
  camera.position.lerpVectors(a.pos, b.pos, t);
  const look = new THREE.Vector3().lerpVectors(a.look, b.look, t);
  // keng ekranda matn chapda: kadrni ongga suramiz
  const side = innerWidth > 800 ? innerWidth * 0.16 * (1 - THREE.MathUtils.smoothstep(p, 0.9, 1)) : 0;
  if (side) camera.setViewOffset(innerWidth, innerHeight, -side, 0, innerWidth, innerHeight);
  else camera.clearViewOffset();
  camera.lookAt(look);
  weather?.update(0, camera, look);
  light(look, 0.42); // kirish sahnasi doim kunduzi
  roof.visible = true;
  world.update(camera.position, look);
  people.update(0, look);
  doors.update(0, look, camera.position);
}

let queued = false;
function drawIntro() {
  if (queued || state.playing || state.cine || !state.ready) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    if (state.playing || state.cine) return;
    introPose();
    renderer.render(scene, camera);
  });
}

/** Tik ekranda manzara tor bo'lib qolmasligi uchun linza kengayadi. */
const lens = (fp) => {
  const tall = camera.aspect < 1;
  if (fp) return tall ? 80 : 70;
  return tall ? Math.min(74, THREE.MathUtils.radToDeg(2 * Math.atan(0.364 / camera.aspect))) : 50;
};

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = lens(state.fp);
  camera.updateProjectionMatrix();
  if (state.playing || state.cine || !state.ready) return;
  introPose();
  renderer.render(scene, camera);
}
addEventListener("resize", resize);
addEventListener("scroll", drawIntro, { passive: true });
reduced.addEventListener("change", drawIntro);
addEventListener("pagehide", save);

// ---------------------------------------------------------------- oyin boshi va oxiri
let last = 0, keysTimer;
const camTarget = new THREE.Vector3(), camWant = new THREE.Vector3(), camRoom = new THREE.Vector3();
let lastRoom = null;

function start() {
  if (!state.ready || state.playing) return;
  state.playing = true;
  document.activeElement?.blur();
  document.body.classList.add("playing");
  $("hud").hidden = false;
  sounds.start();
  camera.clearViewOffset();
  state.yaw = player().rotation.y;
  camTarget.copy(player().position).y += state.mount ? 2.1 : 1.45;
  world.update(camTarget, player().position, true);
  last = performance.now();
  renderer.setAnimationLoop((now) => {
    autoScale.tick(now - last);
    const dt = Math.min(Math.max(now - last, 0) / 1000, 0.05);
    last = now;
    // o'rta sifatda soya har ikkinchi kadrda yangilanadi
    renderer.shadowMap.autoUpdate = quality.shadowEvery === 1;
    if (++frame % quality.shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    step(dt);
  });
  // tugmalar ro'yxati bir muddatdan keyin yig'iladi (K bilan qaytadi)
  keysTimer ??= setTimeout(() => { $("keys").hidden = true; }, 30000);
  if (!saved) ui.toast(TOUCH ? "Xush kelibsiz! Chap barmoq bilan yuring, o‘ngda suring — atrofga qaraysiz." : "Xush kelibsiz! Tomorqada bug‘doy pishgan: 6-tugma (o‘roq), keyin F.", 8);
}

function stop() {
  save();
  state.playing = false;
  keys.clear();
  ui.close();
  chat.close();
  closeFriendForm();
  mic.cancel();
  hush();
  bubbles.clear();
  sounds.stop();
  renderer.setAnimationLoop(null);
  renderer.shadowMap.autoUpdate = true;
  lod.reset(); // menyu va kirish videosida to'liq shakllar
  setFirstPerson(false);
  document.body.classList.remove("playing");
  aside = 0;
  $("hud").hidden = true;
  $("bigmap").hidden = true;
  scrollTo(0, 0);
  drawIntro();
}

// ---------------------------------------------------------------- do'st bilan o'ynash
function enterRoom(code) {
  sessionStorage.setItem("oyin-xona", code);
  birga.join(code);
}

/** Yangi xona: birinchi uzatgich ochilmasa, zaxirasiga o'tiladi. */
function createRoom() {
  const code = newCode(0);
  enterRoom(code);
  setTimeout(() => {
    if (birga.code === code && !birga.connected) enterRoom(newCode(1));
    mainMenu.refresh();
  }, 8000);
}

function leaveRoom() {
  sessionStorage.removeItem("oyin-xona");
  birga.leave();
}

/** Do'stning yoniga o'tish: qishloq katta, bir-birini topish qiyin. */
function visitFriend() {
  const friend = birga?.friends()[0];
  if (!friend || !state.playing) return "Avval o‘yinga kiring.";
  if (state.mount || riding.busy || state.sleeping || state.faint || state.pose || raid.carrying) return "Avval turing yoki otdan tushing.";
  const x = friend.x - Math.sin(friend.r) * 1.6, z = friend.z - Math.cos(friend.r) * 1.6;
  walker.teleport(x, Math.max(friend.y, height(x, z)), z);
  hero.root.position.copy(walker.pos);
  state.yaw = hero.root.rotation.y = friend.r; // do'stga qarab turadi
  return null;
}

function openFriendForm() {
  if (!birga?.count || state.sleeping) return;
  if (locked()) document.exitPointerLock();
  keys.clear();
  $("friend-form").hidden = false;
  $("friend-input").focus();
}

function closeFriendForm() {
  $("friend-form").hidden = true;
  $("friend-input").blur();
}

$("friend-open").addEventListener("click", openFriendForm);
$("friend-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const line = birga.say($("friend-input").value);
  if (line) {
    bubbles.say(hero, line, 5);
    ui.toast(`Siz: ${line}`, 3);
  }
  $("friend-input").value = "";
  closeFriendForm();
});
// yozayotganda o'yin tugmalari ishlamaydi
$("friend-form").addEventListener("keydown", (e) => {
  e.stopPropagation();
  if (e.code === "Escape") closeFriendForm();
});

// ---------------------------------------------------------------- kirish videosi
/** Video paytida qishloq jonli turadi, lekin o'yin vaqti va voqealari to'xtab turadi. */
function film(then) {
  if (!state.ready || state.playing || state.cine) return;
  state.cine = true;
  playIntro({
    camera, renderer, scene, hero, sounds, hats,
    models: kit, fields: map.fields,
    lights: { sky, sun, lamp, room: roomLight },
    name: life.profile ? `${life.profile.ism} ${life.profile.familiya}` : "",
    frame(dt, look, time) {
      weather.update(dt, camera, look, false);
      light(look, time);
      roof.visible = true;
      world.update(camera.position, look);
      world.hives.update(dt, look);
      people.update(dt, look, time * 24);
      herd.update(dt, look);
      stable.update(dt, look, false);
      doors.update(dt, look, camera.position);
    },
  }, () => {
    state.cine = false;
    then();
  });
}

/** O'yinga kirish: ochilgandan keyingi birinchi kirishda (va yangi o'yinda) avval video. */
function enter(fresh = false) {
  if (!state.ready || state.playing || state.cine) return;
  if (!fresh && sessionStorage.getItem("oyin-kino")) return start();
  sessionStorage.setItem("oyin-kino", "1");
  film(start);
}

// o'yin ochilishidan oldin o'yinchi o'z AI kalitini kiritadi: server egasining hisobidan ketmaydi
let filmVoices = null;
const keyMenu = new KeyMenu({
  changed: () => { keysChanged(); if (social) social.aiDown = 0; filmVoices = renew(); },
  // ElevenLabs kaliti ulangach kino ovozlari o'zi yaratiladi
  voices: async () => {
    const { ready, total, code } = await (filmVoices ?? prepare()).done;
    return code ? `Kino ovozlari yaratilmadi (${ready}/${total}): ${why(code)}` : `Kino ovozlari tayyor (${total}/${total}).`;
  },
  server: async () => !!(await server()).ai,
});
keyMenu.greet();
// kalit allaqachon ulangan bo'lsa ovozlar oldindan tayyorlanadi (saqlanganlari qayta so'ralmaydi)
if (own()?.ELEVENLABS_API_KEY) prepare();
else server().then((has) => has.ovoz && prepare());

const mainMenu = new MainMenu({
  friend: {
    state: () => ({
      ready: !!birga, supported: supported(), code: birga?.code ?? null, connected: !!birga?.connected,
      names: birga?.friends().map((f) => f.name) ?? [],
    }),
    create: createRoom,
    join: (text) => {
      const code = normalize(text);
      if (code) enterRoom(code);
      return !!code;
    },
    leave: leaveRoom,
    visit: visitFriend,
  },
  keys: () => keyMenu.show(),
  play: () => enter(),
  video: () => film(() => { resize(); mainMenu.show(); }),
  quality: nextQuality,
  // o'chiriladigan o'rin hozirgisi bo'lsa, sahifa yopilayotganda qayta yozib qo'ymaymiz
  abandon: (slot) => { if (slot === active()) wiped = true; },
});
for (const button of document.querySelectorAll(".play")) button.addEventListener("click", () => mainMenu.show(button.dataset.view));

/** Esc: o'yin ichidagi menyu. */
function pauseMenu() {
  keys.clear();
  ui.show("Menyu", () => [
    ui.row(life.profile ? `${life.profile.ism} ${life.profile.familiya}` : "O‘yin", `${life.day}-kun · o‘yin o‘zi ham saqlanib boradi`, "Davom etish", true, () => ui.close()),
    ui.row("Do‘st bilan o‘ynash", birga.code ? `Xona: ${birga.code}` : "Uzoqda bo‘lsangiz ham, xona kodi bilan", "Ochish", true, () => { ui.close(); if (locked()) document.exitPointerLock(); mainMenu.show("friend"); }),
    ...(urush.present ? [ui.row(urush.war ? "Urush ketyapti" : "Do‘st bilan urush", urush.war ? "Qo‘shinlaringiz bir-biriga qarshi." : "Hozir ittifoqchisiz. Urush ikkovingiz rozi bo‘lsa boshlanadi.", urush.label, true, () => urush.toggle())] : []),
    ui.row("Saqlash", "Hozirgi holat yozib qo‘yiladi", "Saqlash", true, () => { save(); ui.toast("O‘yin saqlandi."); }),
    ui.row("Sozlamalar", "Sezgirlik, tovush, grafika, to‘liq ekran", "Ochish", true, () => { ui.close(); if (locked()) document.exitPointerLock(); mainMenu.show("tune"); }),
    ui.row("AI kalitlari", "O‘zingizning OpenRouter, OpenAI, Gemini, ElevenLabs kalitlaringiz", "Ochish", true, () => { ui.close(); keyMenu.show(); }),
    ui.row("Saqlab chiqish", "Bosh menyuga qaytasiz", "Chiqish", true, () => { stop(); mainMenu.show(); }),
  ]);
}
$("chat-mic").addEventListener("click", voice);
const stick = { on: false, x: 0, y: 0 }; // telefon joystigi
const touch = touchControls($("hud"), {
  mic: voice, keys, stick,
  look: (dx, dy) => {
    state.yaw -= dx * 0.007 * settings.sens;
    state.pitch = THREE.MathUtils.clamp(state.pitch + dy * 0.005 * settings.sens * (settings.invert ? -1 : 1), state.fp ? -0.75 : -0.1, 1.3);
    state.lastDrag = state.time;
  },
  zoom: (k) => { state.distance = THREE.MathUtils.clamp(state.distance * k, 2.8, 20); },
});

// ---------------------------------------------------------------- kiyim va asbob
function dress() {
  if (!hero) return;
  if (hero.hatName !== life.hat) {
    hero.hatName = life.hat;
    hero.wear(hats[life.hat] ?? null);
  }
  if (coat) coat.visible = life.coat;
}

const GRIP = { ketmon: 0.9, belkurak: 0.9, panshaxa: 0.95, chalgi: 1.02, oroq: 0.15, leyka: 0.39, urug: 0.28, bolta: 0.66, miltiq: 0.78 };
const HOLD = { ketmon: -0.3, belkurak: -0.3, panshaxa: -0.3, chalgi: -0.15, oroq: -0.5, leyka: 0, urug: 0, bolta: -0.3, miltiq: -0.55 };

function buildTools(models) {
  const out = {};
  for (const [id] of TOOLS) {
    if (id === "qol") continue;
    const model = models[id === "urug" ? "urug_qop" : id].clone(true);
    const material = clay();
    model.traverse((n) => { if (n.isMesh) { n.material = material; n.castShadow = true; } });
    model.position.y = -GRIP[id];
    const turn = new THREE.Group();
    turn.add(model);
    if (id === "leyka") turn.rotation.y = -Math.PI / 2;
    const pivot = new THREE.Group();
    pivot.add(turn);
    pivot.rotation.order = "YXZ";
    pivot.visible = false;
    scene.add(pivot);
    out[id] = pivot;
  }
  return out;
}

const handAt = new THREE.Vector3();
function placeTool() {
  const shown = !state.mount && !state.pose && life.tool !== "qol" && state.action?.kind !== "musht" ? life.tool : null;
  for (const [id, pivot] of Object.entries(tools)) pivot.visible = id === shown;
  if (!shown) return;
  const pivot = tools[shown];
  let pitch = shown === "oroq" && crouch.k > 0.5 ? -1.35 : HOLD[shown], sweep = 0;
  const act = state.action;
  if (act && act.kind === shown) {
    const t = act.t / act.dur, lerp = THREE.MathUtils.lerp;
    if (shown === "ketmon" || shown === "belkurak" || shown === "panshaxa") {
      const top = shown === "ketmon" ? -2.7 : -1.8;
      pitch = t < 0.4 ? lerp(HOLD[shown], top, t / 0.4) : t < 0.63 ? lerp(top, -0.6, (t - 0.4) / 0.23) : lerp(-0.6, HOLD[shown], (t - 0.63) / 0.37);
    } else if (shown === "oroq" || shown === "chalgi") {
      pitch = shown === "oroq" ? -1.35 : -0.55;
      sweep = -Math.cos(t * Math.PI * 2) * 0.9;
    } else if (shown === "leyka") pitch = Math.sin(t * Math.PI) * 0.7;
    else if (shown === "miltiq") {
      const aim = THREE.MathUtils.smoothstep(t, 0, 0.3) - THREE.MathUtils.smoothstep(t, 0.86, 1);
      const kick = THREE.MathUtils.smoothstep(t, 0.6, 0.64) - THREE.MathUtils.smoothstep(t, 0.68, 0.84);
      pitch = lerp(HOLD.miltiq, -Math.PI / 2, aim) - kick * 0.3;
    }
    else if (shown === "bolta") {
      // yonlama zarba: orqaga siltab, tanaga uradi
      const back = THREE.MathUtils.smoothstep(t, 0, 0.42) - THREE.MathUtils.smoothstep(t, 0.45, 0.62);
      const out = THREE.MathUtils.smoothstep(t, 0.45, 0.62) - THREE.MathUtils.smoothstep(t, 0.75, 1);
      pitch = lerp(HOLD.bolta, -1.45, Math.min(1, back + out));
      sweep = -back * 1.5 + out * 0.25;
    }
  }
  hero.hand(handAt);
  pivot.position.copy(handAt);
  pivot.rotation.set(pitch, hero.root.rotation.y + sweep, 0);
}

function selectTool(id) {
  if (id === "miltiq" && !life.inv.miltiq) return;
  life.tool = id;
  if (state.action) return;
  if (id === "urug") ui.toast(`${CROPS[life.seed].name} urug‘i. R — boshqa urug‘.`);
}

function nextSeed() {
  const list = Object.keys(CROPS);
  life.seed = list[(list.indexOf(life.seed) + 1) % list.length];
  life.tool = "urug";
  ui.toast(`${CROPS[life.seed].name} urug‘i: ${life.inv[`urug_${life.seed}`] ?? 0} ta`);
}

// ---------------------------------------------------------------- dehqonchilik
const fieldAt = (x, z) => map.fields.find((f) => Math.abs(x - f.x) < 16.6 && Math.abs(z - f.z) < 16.6);
const lift = (x, z) => (fieldAt(x, z)?.crop === "shudgor" ? 0.13 : 0);
const probe = new THREE.Vector3();

function whyNot(x, z) {
  if (map.roads.some((r) => Math.abs(x - r.x) < r.w / 2 + 0.6 && Math.abs(z - r.z) < r.d / 2 + 0.6)) return "Yo‘lda ekib bo‘lmaydi.";
  if (nearDitch(x, z, 1.4)) return "Ariq ustini chopib bo‘lmaydi.";
  if (canal?.has(x, z)) return "Bu yer ariq. Ariqni ko‘mish uchun belkurak oling (3).";
  if (Math.abs(x - HOME.x) < 5.6 && z > HOME.z - 3.4 && z < HOME.z + 5.2) return "Uy va ayvon ostiga ekilmaydi.";
  const field = fieldAt(x, z);
  if (field && field.crop !== "shudgor") return "Bu qo‘shnining ekini. Bo‘sh shudgorga boring.";
  if (height(x, z) > 0.5) return "Qiya tog‘ yeriga ekib bo‘lmaydi.";
  probe.set(x, 0, z);
  world.grid.collide(probe, 0.45);
  if (Math.hypot(probe.x - x, probe.z - z) > 0.01) return "Bu yer band.";
  return null;
}

const crouch = { k: 0, hold: 0 }; // o'roqda cho'kkalab turish (ketma-ket o'rganda turib ketmaydi)
/** Tom ostidami (uy yoki xona ichida, ayvonda). */
const sheltered = () => state.inside || !!state.room || (!!weather && !weather.exposed(player().position));

/** Sovuq va jazirama: kiyim, pana joy va pechka hisobga olinadi. */
function comfort() {
  const air = life.havo, under = sheltered(), night = isNight(life.time);
  let cold = 0;
  if (!under) {
    if (!life.coat) cold += Math.max(0, 12 - air.temp) / 14 + (night && air.temp < 18 ? 0.35 : 0);
    else cold += Math.max(0, -2 - air.temp) / 14;
    cold += Math.max(0, air.rain - 0.15) * (life.coat ? 0.4 : 0.8) + air.snow * 0.2;
  } else if (air.temp < 0 && !wood?.burning("pech")) cold += Math.min(0.5, -air.temp / 16); // isitilmagan uy
  const heat = under ? 0 : Math.max(0, air.temp - 29) / 12 + (life.coat && air.temp > 26 ? 0.5 : 0);
  if (cold > 0.6 && state.time > (state.chilled ?? 0)) {
    state.chilled = state.time + 60;
    ui.toast(air.rain > 0.15 ? "Ivib ketdingiz: pana joyga o‘ting." : "Sovqotyapsiz: issiq kiying yoki uyga kiring.", 4);
  }
  return { cold: Math.min(1.5, cold), heat };
}

/** Suvga tushish: sachrash, to'lqin, qadam tovushi va oyoqlarning suvga botib turishi. */
function wading(dt) {
  const at = state.mount ? player().position : walker.pos;
  const found = state.room || state.pose || state.faint || state.sleeping ? null : suv.depthAt(at, canal);
  const moved = Math.hypot(at.x - wade.x, at.z - wade.z), speed = moved < 1 ? moved / Math.max(dt, 1e-3) : 0;
  wade.x = at.x;
  wade.z = at.z;
  const pan = () => (Math.random() - 0.5) * 0.3;
  if (found && !wade.water) {
    const power = 0.55 + found.depth * 0.6 + Math.min(0.5, speed * 0.1) + (walker.vy < -1.5 ? 0.5 : 0);
    suv.splash.burst(at.x, found.level, at.z, Math.round(14 + power * 22), power);
    suv.splash.ripple(at.x, found.level, at.z, 1.1, 1.3);
    sounds.play("sachrash", Math.min(1, power * 0.8));
    wade.walked = 0;
  } else if (!found && wade.water) {
    suv.splash.burst(at.x, wade.water.level, at.z, 8, 0.6);
    suv.splash.ripple(at.x, wade.water.level, at.z, 0.7);
    sounds.play("suv_qadam", 0.6, pan());
  }
  if (speed > 0.3 && (found || (walker.grounded && !state.mount))) {
    wade.walked += moved;
    if (wade.walked > (speed > 3.5 ? 1.2 : 0.68)) {
      wade.walked = 0;
      if (found) {
        suv.splash.burst(at.x, found.level, at.z, Math.round(5 + speed * 2 + found.depth * 8), 0.45 + speed * 0.08);
        suv.splash.ripple(at.x, found.level, at.z);
        sounds.play("suv_qadam", Math.min(1, 0.45 + speed * 0.1), pan());
      } else if (!state.room) {
        const ground = sheltered() ? "qadam" : life.havo.cover > 0.25 ? "qor_qadam" : life.havo.wet > 0.55 ? "loy_qadam" : "qadam";
        sounds.play(ground, speed > 3.5 ? 0.5 : 0.3, pan());
      }
      else sounds.play("qadam", 0.35, pan());
    }
  } else if (found && (wade.still -= dt) < 0) {
    wade.still = 1.3;
    suv.splash.ripple(at.x, found.level, at.z, 0.5, 1.5);
  }
  wade.water = found;
  // chuqur joyda gavda suvga botib turadi (yer tekis bo'lgani uchun faqat ko'rinishda)
  const sink = found && !state.mount ? Math.max(0, found.depth - (found.level - height(at.x, at.z))) : 0;
  wade.sink += (sink - wade.sink) * Math.min(1, dt * 8);
  if (!state.mount && !state.pose && !state.faint) hero.root.position.y = walker.pos.y - wade.sink;
}

function squat(dt, moving) {
  if (moving || state.pose || state.mount || riding.busy) crouch.hold = 0;
  else if (state.action?.kind === "oroq") crouch.hold = 1.4;
  else crouch.hold = state.action ? 0 : Math.max(0, crouch.hold - dt);
  crouch.k = THREE.MathUtils.clamp(crouch.k + (crouch.hold > 0 ? dt * 3.2 : -dt * 3.2), 0, 1);
}

function perform(kind, dur, fn, during) {
  state.action = { kind, t: 0, dur, fn, during, done: false };
}

/** Savdo oynasi o'ngni egallaganda manzara chapga suriladi: sotuvchi va qo'llar ko'rinib turadi. */
let tradeShift = 0;
function frameTrade(dt) {
  const panel = $("panel"), docked = !panel.hidden && panel.classList.contains("savdo");
  const want = docked ? Math.min(panel.offsetWidth / 2, innerWidth * 0.3) : 0;
  tradeShift += (want - tradeShift) * Math.min(1, dt * 8);
  if (tradeShift < 1 && !want) {
    if (camera.view?.enabled) camera.clearViewOffset();
    tradeShift = 0;
  } else camera.setViewOffset(innerWidth, innerHeight, tradeShift, 0, innerWidth, innerHeight);
}

/** Bozor savdosi: pul va mol qo'ldan qo'lga o'tadi. */
function makeSavdo() {
  const note = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.02, 0.085), new THREE.MeshStandardMaterial({ color: 0x5f9a78, roughness: 0.8 }));
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 0.95 }));
  sack.scale.set(1, 0.85, 0.9);
  note.visible = sack.visible = false;
  note.castShadow = sack.castShadow = true;
  scene.add(note, sack);
  const mine = new THREE.Vector3(), theirs = new THREE.Vector3();
  let busy = false, held = null;
  const move = (mesh, from, to, t, a, b) => {
    mesh.visible = t > a - 0.06 && t < b + 0.12;
    mesh.position.lerpVectors(from, to, THREE.MathUtils.smoothstep(t, a, b));
  };
  return new Savdo({ ui, life, social, law, ITEMS, price, add, take, bump, isCrop: (id) => !!CROPS[id] }, {
    perform, acting: () => state.action?.kind === "uzat", changed: () => { dress(); save(); },
    buyAnimal: (kind, sum) => bazaar.buy(kind, sum),
    loads: (person, id) => ui.shop(person.name, (person.shop ?? []).filter((i) => ITEMS[i].animal), id, true),
    face: (person) => {
      const at = person.body.root.position, me = hero.root.position;
      hero.root.rotation.y = Math.atan2(at.x - me.x, at.z - me.z);
      if (!person.busy) person.body.root.rotation.y = Math.atan2(me.x - at.x, me.z - at.z);
      person.talk = 4;
    },
    stage: (deal, t) => {
      const person = deal.person;
      if (held !== person) { held = person; busy = !!person.busy; person.busy = true; }
      person.body.work("uzat", t);
      hero.hand(mine);
      person.body.hand(theirs);
      const buying = deal.side > 0;
      move(buying ? note : sack, mine, theirs, t, 0.18, 0.45);
      move(buying ? sack : note, theirs, mine, t, 0.55, 0.8);
    },
    end: (person) => {
      note.visible = sack.visible = false;
      if (held === person) { person.busy = busy; held = null; }
      person.body.animate(0, 0);
    },
  });
}

/** Oroq yoki chalgi yoy chizib yuradi: ot faqat tig otgan joyda orilib boradi. */
function sweepMow(reach, width, x, z) {
  const at = hero.root.position.clone(), yaw = hero.root.rotation.y;
  let cut = 0, done = false;
  return (t) => {
    if (done) return;
    const turn = yaw - Math.cos(Math.min(t, 0.5) * Math.PI * 2) * 0.9; // asbob chizmadagi burchak bilan bir xil
    let cells = 0;
    for (let r = width; r <= reach; r += width) cells += world.mow(at.x + Math.sin(turn) * r, at.z + Math.cos(turn) * r, width * 0.6, state.time);
    const forHire = mowers.hired && inMeadow(at); // brigada uchun orilgan pichan sizniki emas, haqi to'lanadi
    if (cells) { cut += cells; if (forHire) mowers.count(cells); world.redrawGrass(at); }
    if (t >= 0.5) {
      done = true;
      if (cut && !forHire) farmView.addPile(x, z, Math.max(1, Math.round(cut / 3)));
    }
  };
}

function useTool() {
  if (!state.playing || state.action || ui.open || state.sleeping || riding.busy || state.faint) return;
  if (state.mount) return ui.toast("Ishlash uchun otdan tushing (E).");
  if (state.pose) return stand();
  if (raid.carrying) return ui.toast("Avval yelkadagini qo‘ying (E).");
  const at = hero.root.position, turn = hero.root.rotation.y;
  const reach = life.tool === "chalgi" ? 1.4 : 0.95;
  const x = at.x + Math.sin(turn) * reach, z = at.z + Math.cos(turn) * reach;
  const cell = farm.at(x, z);
  // majburiy mehnat: har bir zarb hisoblanadi
  if (life.jail?.atWork && ["oroq", "chalgi", "ketmon", "belkurak"].includes(life.tool)) {
    const kind = life.tool;
    return perform(kind, kind === "oroq" ? 1.3 : 0.95, () => {
      life.energy = Math.max(0, life.energy - 0.6);
      law.worked(kind);
      if (kind === "oroq" || kind === "chalgi") { if (world.mow(x, z, 0.8, state.time)) world.redrawGrass(at); }
    });
  }
  if (life.energy < 4 && life.tool !== "qol") return ui.toast("Kuchingiz qolmadi. Dam oling yoki ovqatlaning.");
  // oldingizda odam bo'lsa, chap tugma asbob bilan uradi
  if (STRIKE.has(life.tool) && life.tool !== "bolta" && social.target(at, turn)) return punch();
  const swung = ["ketmon", "belkurak", "panshaxa", "chalgi", "oroq"].includes(life.tool);
  if (swung && physics.blocked(v(at.x, at.y + 0.6, at.z), v(x, at.y + 0.45, z))) return ui.toast("Oldinda devor bor: asbobni siltab bo‘lmaydi.");
  const sweeps = life.tool === "oroq" || life.tool === "chalgi";
  const work = (kind, dur, cost, fn, during) => perform(kind, dur, () => {
    life.energy = Math.max(0, life.energy - cost);
    fn();
    // zarb yoliga tushgan chelak, qop, yashik turtiladi (yoy boylab yoki oldinga)
    if (swung) {
      const side = sweeps ? turn + Math.PI / 2 : turn;
      physics.strike(x, at.y + 0.25, z, life.tool === "chalgi" ? 0.9 : 0.45, Math.sin(side), Math.cos(side));
    }
  }, during);
  const reap = () => {
    const got = farm.harvest(x, z, life);
    if (got) ui.toast(`${CROPS[got.crop].name} bog‘lami yerga tushdi (${got.n}). E bilan ko‘taring.`);
    else if (farm.at(x, z)?.dead) ui.toast("Ekin qurib qolgan: belkurak (3) bilan sug‘urib tashlang.");
  };

  switch (life.tool) {
    case "bolta": return wood.chop();
    case "miltiq": return raid.threaten() || hunt.fire();
    case "qol": {
      const horse = stable.nearest(at, 2.4);
      if (horse && !horse.sale && life.inv.pichan) return perform("ol", 1.1, () => { take(life, "pichan"); state.fed = 90; ui.toast("Ot pichan yedi: 90 soniya tezroq chopadi."); });
      const person = social.target(at, turn) ?? social.target(at, state.yaw);
      if (!person && cell?.crop && cell.g >= 1) {
        if (cell.crop === "bugdoy") return ui.toast("Bug‘doy o‘roq bilan o‘riladi (6).");
        return perform("ol", 1, reap);
      }
      return punch();
    }
    case "ketmon": {
      if (cell && (cell.weed ?? 0) > 0.3) return work("ketmon", 0.95, 1.4, () => { farm.weed(x, z); ui.toast("Begona o‘tlar chopib tashlandi."); });
      if (cell) return ui.toast(cell.dead ? "Ekin qurib qolgan: belkurak (3) bilan sug‘urib tashlang." : "Bu yer chopilgan. Urug‘ seping (4).");
      const reason = whyNot(x, z);
      if (reason) return ui.toast(reason);
      return work("ketmon", 0.95, 2.2, () => { farm.till(x, z); world.redrawGrass(at); });
    }
    case "belkurak":
      if (canal.has(x, z)) return work("belkurak", 0.95, 1.6, () => { if (canal.fill(x, z)) world.redrawGrass(at); else ui.toast("Ariqning bosh qismini ko‘mib bo‘lmaydi."); });
      if (!cell && canal.canDig(x, z)) {
        probe.set(x, 0, z);
        world.grid.collide(probe, 0.3);
        if (Math.hypot(probe.x - x, probe.z - z) > 0.01) return ui.toast("Bu yer band.");
        return work("belkurak", 0.95, 2, () => { canal.dig(x, z); world.redrawGrass(at); ui.toast("Ariq qazildi."); });
      }
      if (!cell) return ui.toast("Belkurak egatni tekislaydi. Ariq qazish uchun mavjud ariq yonidan boshlang.");
      return work("belkurak", 0.95, 1.6, () => { farm.dig(x, z); world.redrawGrass(at); });
    case "urug":
      if (!cell) return ui.toast("Avval ketmon bilan yer choping (2).");
      if (cell.crop) return ui.toast("Bu egat band.");
      if (!life.inv[`urug_${life.seed}`]) return ui.toast(`${CROPS[life.seed].name} urug‘i qolmadi. Bozordan oling yoki R bosing.`);
      if (Farm.offSeason(life.seed, life.day)) return ui.toast(Farm.offSeason(life.seed, life.day), 4);
      return work("urug", 0.75, 0.5, () => farm.sow(x, z, life));
    case "leyka": {
      if (waterAt(at)) return refill();
      if (!life.can) return ui.toast("Leyka bo‘sh. Quduq yoki ariq oldida E bosing.");
      if (!cell) return ui.toast("Sug‘oradigan egat yo‘q.");
      return work("leyka", 1.1, 0.8, () => {
        life.can -= 1;
        if ([[0, 0], [CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]].some(([dx, dz]) => farm.at(x + dx, z + dz)?.crop)) bump(life, "watered");
        for (const [dx, dz] of [[0, 0], [CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]]) farm.water(x + dx, z + dz);
      });
    }
    case "oroq":
      if (cell?.crop) {
        if (cell.g < 1) return ui.toast("Hali pishmagan.");
        return work("oroq", 1.3, 1.2, reap);
      }
      return work("oroq", 1.3, 1.2, () => {}, sweepMow(1.5, 0.5, x, z));
    case "chalgi":
      return work("chalgi", 1.2, 2.4, () => {}, sweepMow(2.8, 0.7, x, z));
    case "panshaxa":
      return work("panshaxa", 0.9, 1.2, () => {
        const got = farmView.gather(x, z, 1.7);
        if (got) { add(life, "pichan", got); ui.toast(`+${got} pichan`); }
        else ui.toast("Bu yerda pichan uyumi yo‘q. Avval o‘t o‘ring.");
      });
  }
}

// ---------------------------------------------------------------- odamlar
/** T: yaqindagi odam bilan gaplashish yoki eshik taqillatish. */
function talkTo() {
  if (state.mount || riding.busy) return ui.toast("Gaplashish uchun otdan tushing (E).");
  const at = hero.root.position;
  let person = social.nearest(at, 2.6);
  // ergashib yurgan Sherzod: boshqa odamga yuzlanmagan bo'lsangiz T uni chaqiradi
  const ham = hamroh.c.body.root.position;
  if (life.hamroh.follow && hamroh.c.body.root.visible && near(hero.root.position, hamroh.c.body.root.position, 4.5)) {
    const other = person && person !== hamroh.c ? person.body.root.position : null;
    const yaw = hero.root.rotation.y;
    if (!other || (other.x - at.x) * Math.sin(yaw) + (other.z - at.z) * Math.cos(yaw) < 0.5 * Math.hypot(other.x - at.x, other.z - at.z)) person = hamroh.c;
  }
  if (person) return chat.show(person);
  const door = social.knockTarget(at);
  if (!door) return ui.toast("Yaqin atrofda gaplashadigan odam yo‘q.");
  social.knock(door, at);
  chat.show(door.owner);
}

// urishga yaraydigan asboblar: zarbasi qo'ldan kuchli
const STRIKE = new Set(["ketmon", "belkurak", "panshaxa", "chalgi", "oroq", "bolta"]);

/** Yiqilgan yoki orqasidan pusib yaqinlashilgan odamning puli (F). */
function lootPrompt(at) {
  if (state.mount || state.action || state.faint || state.sleeping || riding.busy || raid.carrying) return null;
  const target = panic?.lootTarget(at);
  return target && [`F — ${target.c.name}${target.down ? "ning pulini olish" : " cho‘ntagini kesish"}`, () => panic.loot(target)];
}

/** Yaqindagi odamga yuz buradi: kamera qayoqqa qarasa, o'sha tomondagisiga. */
function faceTarget() {
  const at = hero.root.position;
  const aim = social.target(at, hero.root.rotation.y) ?? social.target(at, state.yaw);
  if (aim) hero.root.rotation.y = Math.atan2(aim.body.root.position.x - at.x, aim.body.root.position.z - at.z);
}

/** G yoki chap tugma: urish - qo'l, oyoq yoki qo'ldagi asbob bilan. Urilgan odam javob qaytaradi va buni eslab qoladi. */
function punch() {
  // otda: jang paytida egardan qilich chopiladi
  if (state.mount && army.armed && !riding.busy && !riding.swing && !state.faint) {
    riding.swing = { t: 0, hit: (speed) => army.charge(state.mount.root.rotation.y, speed) };
    return;
  }
  if (state.mount || state.action || state.pose || riding.busy || state.sleeping || state.faint || raid.carrying) return;
  // jangda: oldingizdagi o'g'riga qilich uriladi
  const bandit = army.foe(hero.root.position, hero.root.rotation.y) ?? army.foe(hero.root.position, state.yaw);
  if (bandit || army.armed) {
    if (bandit) hero.root.rotation.y = Math.atan2(bandit.body.root.position.x - hero.root.position.x, bandit.body.root.position.z - hero.root.position.z);
    return perform("chopish", 0.7, () => {
      life.energy = Math.max(0, life.energy - 2);
      if (bandit) army.strike(bandit);
    });
  }
  const weapon = STRIKE.has(life.tool) ? life.tool : null;
  faceTarget();
  const friend = birga.target(hero.root.position, hero.root.rotation.y); // birga o'ynayotgan odam
  const target = social.target(hero.root.position, hero.root.rotation.y);
  // qo'l bo'sh bo'lsa: har uchinchi zarba tepki, odam bo'lmasa - oyoq bilan tepadi
  state.combo = (state.combo ?? 0) + 1;
  const kick = !weapon && (state.combo % 3 === 0 || (!target && !friend));
  perform(weapon ?? (kick ? "tepki" : "musht"), weapon ? 0.8 : 0.6, () => {
    life.energy = Math.max(0, life.energy - (weapon ? 3 : 2));
    const at = hero.root.position, yaw = hero.root.rotation.y, power = weapon ? 2 : 1;
    if (friend) {
      sounds.play("musht", 0.8);
      return birga.hit(friend, power);
    }
    if (target) {
      sounds.play("musht", 0.8);
      return social.hit(target, at, power);
    }
    if (wild.punch(at, yaw, power)) return sounds.play("musht", 0.8);
    const beast = herd.punch(at, yaw);
    if (!beast) {
      // chelak, qop, yashik kabi narsalar tepkidan uchadi
      const reach = weapon ? 0.9 : 0.7;
      physics.strike(at.x + Math.sin(yaw) * reach, at.y + (kick ? 0.3 : 0.9), at.z + Math.cos(yaw) * reach, 0.45, Math.sin(yaw), Math.cos(yaw), 3);
      return;
    }
    sounds.play("musht", 0.8);
    sounds.playAt(beast.name, beast.model.position, at, state.yaw, 30);
  });
}

/** Sizni urishdi. */
function hurt(amount, x, z) {
  if (state.faint) return;
  life.health = Math.max(1, life.health - amount);
  const at = player().position, d = Math.hypot(at.x - x, at.z - z) || 1;
  Object.assign(knocked, { x: ((at.x - x) / d) * 3, z: ((at.z - z) / d) * 3, t: 0.18 });
  if (state.pose) stand();
  if (life.health <= 20) knockout();
}

/** Kaltak yoki ochlik-chanqoqdan hushidan ketish: odamlar yig'ilib turg'azadi. */
function knockout(cause = "fight") {
  state.faint = { t: 0, time: 0, rise: false, cause };
  state.pose = state.action = null;
  state.heroSpeed = 0;
  keys.clear();
  if (state.mount || riding.busy) riding.drop();
  chat.close();
  ui.close();
  ui.toast("Ko‘z oldingiz qorong‘ilashdi… hushingizdan ketdingiz.", 5);
  if (cause === "fight") {
    army?.playerDown();
    urush?.playerDown();
  }
  const note = cause === "hunger" ? "yigit ochlik va chanqoqdan hushidan ketdi" : cause === "posbon" ? "posbon o‘g‘rilik qilgan yigitni urib yiqitdi" : "begona yigit janjalda kaltak yeb hushidan ketdi";
  crowd.start(walker.pos, null, note, () => { if (state.faint) state.faint.rise = true; });
}

/** Yotgan qahramon: odamlar turg'azguncha (yoki o'zi o'ziga kelguncha). */
function lieFainted(dt) {
  const f = state.faint;
  f.time += dt;
  if (f.time > 15 || (!crowd.active && f.time > 7)) f.rise = true;
  f.t = THREE.MathUtils.clamp(f.t + dt * (f.rise ? -0.7 : 1.4), 0, 1);
  hero.lie(dt, THREE.MathUtils.smoothstep(f.t, 0, 1));
  if (!f.rise || f.t > 0) return;
  life.health = Math.max(life.health, 45);
  if (f.cause === "hunger") {
    life.food = Math.max(life.food, 45);
    life.water = Math.max(life.water, 55);
  }
  ui.toast(f.cause === "hunger" ? "O‘zingizga keldingiz: odamlar suv va non berishdi. Ovqatlanishni unutmang." : "O‘zingizga keldingiz. Ovqatlanib, dam oling.", 5);
  state.faint = null;
}

/** Qanchalik shovqin qilyapsiz: 0 - yashiringan, 3 - yugurmoqda. */
function noise() {
  if (state.pose) return 0;
  if (state.heroSpeed < 0.2) return state.sneak ? 0 : 1;
  return state.sneak ? 1 : state.heroSpeed > 3.2 ? 3 : 2;
}

/** Ekran qorayib, voqea shu payt yuz beradi (qamoqqa olib ketish va h.k.). */
function fades(dt) {
  const f = state.fades[0];
  if (!f) return;
  if (f.t === 0) $("fade").classList.add("on");
  f.t += dt;
  if (!f.done && f.t > 1.4) { f.done = true; f.fn(); }
  if (f.t > 1.7) {
    state.fades.shift();
    if (!state.fades.length && !state.sleeping) $("fade").classList.remove("on");
  }
}

function teleport(x, y, z, yaw) {
  if (state.mount || riding.busy) riding.drop();
  state.pose = state.action = state.faint = null;
  state.heroSpeed = 0;
  walker.teleport(x, y, z);
  hero.root.position.copy(walker.pos);
  hero.root.rotation.y = state.yaw = yaw;
  camTarget.set(x, y + 1.45, z);
  world.update(camTarget, player().position, true);
}

/** AI uchun hozirgi holat: vaqt va joy. */
/** Odamlar suhbatda tayanadigan bilim: vaqt, bayram, bozor narxi, sotuvchining moli, tomorqa holati. */
function knowledge(c) {
  const day = life.day, market_ = {};
  for (const id of ["non", "gosht", "bugdoy", "qovun", "qoy", "sigir"]) market_[id] = price(id, day, !!ITEMS[id].buy);
  const soon = upcoming(day, 1)[0];
  const cells = [...farm.cells.values()].filter((cell) => cell.crop);
  return {
    hour: Math.floor(life.time * 24), day, month: monthOf(day), air: life.havo, thief: life.ogri?.news && day - life.ogri.news.day <= 3 ? life.ogri.news : null, holiday: events?.today?.name, player: life.profile?.name,
    next: soon && soon.in ? { in: soon.in, name: soon.holiday.name } : null, market: market_,
    crops: { ripe: cells.filter((cell) => cell.g >= 1).length, thirsty: cells.filter((cell) => cell.g < 1 && cell.wet <= 0).length },
    goods: savdo && c.person?.kind === "vendor" ? (c.person.shop ?? []).map((id) => ({ name: ITEMS[id].name, price: savdo.quote(c.person, id, c) })) : [],
  };
}

function situation() {
  const minutes = Math.floor(life.time * 24 * 60);
  const clock = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const honor = life.story?.honor ?? 0;
  const name = honor >= 3 ? "Mahallada uni hurmat qilishadi." : honor <= -2 ? "U haqida mahallada yomon gap yuradi." : "";
  const holiday = events?.today ? `Bugun ${events.today.name}.` : "";
  const p = life.profile;
  const who = p ? `Uning ismi ${p.ism} ${p.familiya}, ${p.yosh} yoshda, ${p.qishloq} qishlog‘idan; gohida ismini aytib murojaat qil.` : "";
  return `${who} Hozir ${life.day}-kun, soat ${clock}. Joy: ${$("place").textContent || "qishloq"}. ${holiday} ${name}`;
}

// ---------------------------------------------------------------- suv, ovqat, dam
const wells = map.items.filter((i) => i.name === "quduq");
const soris = map.items.filter((i) => i.name === "sori");
const waterAt = (pos) => (wells.some((w) => near(pos, w, 2)) ? "quduq" : suv?.wetNear(pos.x, pos.z, 1.6) || canal?.wetAt(pos) || inWater(pos.x, pos.z, 1) ? "ariq" : null);

function refill() {
  perform("ol", 1.1, () => { life.can = 10; ui.toast("Leyka to‘ldi."); });
}

function drink() {
  perform("ich", 1.6, () => { life.water = Math.min(100, life.water + 34); ui.toast("Muzdek suv ichdingiz."); });
}

function eatSomething() {
  if (state.action || riding.busy) return;
  const id = ["non", "qovun", "asal", "sut", "tuxum", "pomidor", "sabzi", "karam", "piyoz", "gosht"].find((i) => life.inv[i]);
  if (!id) return ui.toast("Yeydigan narsa yo‘q. Bozordan non oling yoki ekin yig‘ing.");
  perform("ich", 1.6, () => { eat(life, id); ui.toast("Ovqatlandingiz."); });
}

/** Orqada yoki oldinda otirsa boladigan yuza (yashik, zina, supa cheti) bormi. */
function seatNearby() {
  const at = walker.pos, yaw = hero.root.rotation.y;
  const chest = (x, z) => v(x, at.y + 1.05, z);
  for (const d of [-0.4, -0.55, 0.5, 0.65]) {
    const x = at.x + Math.sin(yaw) * d, z = at.z + Math.cos(yaw) * d;
    const top = physics.seat(x, at.y, z);
    if (top === null || physics.blocked(chest(at.x, at.z), chest(x, z))) continue;
    return { x, z, y: top - height(x, z), rot: d < 0 ? yaw : yaw + Math.PI, ground: false };
  }
  return null; // yerga chordana
}

/** Yaqindagi soridagi bosh va eng yaqin korpacha (yoki null). */
function soriSeat(reach) {
  const at = hero.root.position;
  const sori = soris.find((s) => near(at, s, reach));
  if (!sori) return null;
  const free = soriSeats(sori).filter((seat) => !people.list.some((p) => p.kind === "sit" && near(p.body.root.position, seat, 0.5)));
  return free.sort((a, b) => Math.hypot(at.x - a.x, at.z - a.z) - Math.hypot(at.x - b.x, at.z - b.z))[0] ?? null;
}

/** Yotishga boyiga joy bor yonalishni topadi. */
function lieSpot() {
  const at = walker.pos, base = hero.root.rotation.y;
  for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const yaw = base + turn, from = v(at.x, at.y + 0.3, at.z);
    const hits = (s) => physics.blocked(from, v(at.x + Math.sin(yaw) * s, at.y + 0.3, at.z + Math.cos(yaw) * s));
    if (!hits(0.95) && !hits(-0.95)) return { x: at.x, z: at.z, y: at.y - height(at.x, at.z), rot: yaw };
  }
  ui.toast("Bu yer tor: yotishga joy yetmaydi.");
  return false;
}

/** Otirish yoki yotish. spot berilsa (sori, karavot) oshanga bemalol otadi. */
function rest(type, spot) {
  if (state.mount || state.action || riding.busy || !walker.grounded) return;
  if (state.pose?.type === type && !state.pose.out && !spot) return stand();
  spot ??= type === "sit" ? soriSeat(1.9) ?? seatNearby() : lieSpot();
  if (spot === false) return;
  state.pose = { type, spot, t: 0, out: false, turn: hero.root.rotation.y };
  state.heroSpeed = 0;
}

/** Turish ham asta-sekin: holat step() ichida tugaydi. */
function stand() {
  if (state.pose) state.pose.out = true;
}

function goToSleep() {
  rest("lie", { x: FURNITURE.karavot.x, z: FURNITURE.karavot.z, y: 0.5, rot: Math.PI * 0 });
  state.sleeping = 3.2;
  $("fade").classList.add("on");
}

// ---------------------------------------------------------------- ot
function callHorse() {
  if (state.mount || riding.busy || state.faint) return;
  if (law.jailed) return ui.toast("Qamoqdasiz: ot chaqirib bo‘lmaydi.");
  const at = hero.root.position;
  if (state.inside || state.room) return ui.toast("Ot uyga kirmaydi. Tashqariga chiqib chaqiring.");
  const mine = usta.mine;
  const chest = (p) => v(p.x, p.y + 1, p.z);
  // avval yoningizdan, joy bolmasa boshqa tomondan joy qidiriladi
  for (const [turn, far] of [[1.57, 1.9], [-1.57, 1.9], [3.14, 2.2], [0, 2.4], [1.57, 3.4], [-1.57, 3.4]]) {
    const a = state.yaw + turn;
    const spot = v(at.x + Math.sin(a) * far, 0, at.z + Math.cos(a) * far);
    spot.y = height(spot.x, spot.z);
    const settled = spot.clone();
    riding.push(settled, state.yaw, mine);
    if (settled.distanceTo(spot) > 0.05 || physics.blocked(chest(at), chest(spot))) continue;
    mine.root.position.copy(spot);
    mine.root.rotation.y = state.yaw;
    mine.home.set(spot.x, spot.z);
    mine.range = 0;
    mine.target = null;
    return;
  }
  ui.toast("Bu yerda ot uchun joy yo‘q. Ochiqroq joyda chaqiring.");
}

/** Ot, mol va odamlarning fizik jismi: ular ichidan otib bolmaydi, ular narsalarni turtib yuboradi. */
function addBodies() {
  // ot (modeli +z ga qaragan): oldi, beli, sagrisi. minilgan otning jismi olib turiladi
  const horse = [[0, 0.86, 0.36], [0, 0.15, 0.4], [0, -0.56, 0.38]];
  for (const h of stable.horses) {
    physics.actor(horse, 1.6, () => (h === riding.horse || (riding.move?.horse === h && riding.move.type !== "walk") ? null : h.root), true);
  }
  // mollar modeli +x ga qaragan; parrandalar odamga tosiq bolmaydi
  const shape = { echki: [[[0.2, 0, 0.22], [-0.2, 0, 0.22]], 0.8], sigir: [[[0.45, 0, 0.4], [-0.45, 0, 0.4]], 1.4], eshak: [[[0.3, 0, 0.3], [-0.3, 0, 0.3]], 1.2], qoy: [[[0.2, 0, 0.28], [-0.2, 0, 0.28]], 0.85] };
  for (const a of herd.list) if (shape[a.name]) physics.actor(...shape[a.name], () => a.model);
  for (const p of people.list) physics.actor([[0, 0, p.child ? 0.2 : 0.26]], p.kind === "sit" || p.child ? 1.1 : 1.7, () => (p.gone ? null : p.body.root));
}

// ---------------------------------------------------------------- E tugmasi: yaqindagi ish
const HONEY_A_DAY = 6; // cheklovsiz bo'lsa asal boshqa hamma ishdan foydali bo'lib qoladi
function nearby() {
  const lender = story?.prompt(player().position);
  if (lender) return lender;
  if (state.action || state.sleeping || riding.busy || state.faint) return null;
  // yurib ketayotgan ot avval toxtaydi, keyin tushiladi
  if (state.mount) return [Math.abs(state.horseSpeed) < 0.3 ? "E — otdan tushish" : "", () => riding.dismount()];
  if (state.pose) return ["E — turish", stand];
  const at = hero.root.position;
  const purse = lootPrompt(at);
  if (purse) return purse;
  const robber = night.prompt(at) ?? hamroh.prompt(at) ?? thieves.prompt(at) ?? army.prompt(at) ?? realm.prompt(at);
  if (robber) return robber;
  const plot = raid.nearby(at);
  if (plot) return plot;
  if (life.jail?.locked && !life.jail.atWork && state.room?.house === law.house) return ["E — uxlash (ertalabgacha) · P — garov to‘lash", () => law.rest()];
  const bundle = cargoNearby(at);
  if (bundle) return bundle;
  const cattle = bazaar.nearby(at);
  if (cattle) return cattle;
  const game = hunt.nearby(at);
  if (game) return game;
  const creature = wild.nearby(at);
  if (creature) return creature;
  const timber = wood.nearby(at);
  if (timber) return timber;
  const hay = mowers.nearby(at);
  if (hay) return hay;
  const event = events.nearby(at);
  if (event) return event;
  const chest = chestNear(at);
  if (chest) return ["E — sandiqni titish (o‘g‘irlik)", () => law.stealChest(chest, at)];
  const awake = social.nearest(at, 2.3);
  const person = awake?.asleep ? null : awake; // uxlayotganni E bilan uyg'otmaydi
  const need = poverty.nearby(person);
  if (need) return need;
  if (person?.person?.trade === "otchi") return [`E — ot savdosi: ${person.name} · T — gaplashish`, () => usta.shop()];
  if (person?.person?.kind === "vendor") return [`E — savdo: ${person.name} · T — gaplashish · O — o‘g‘irlash`, () => savdo.open(person.person, person.id)];
  const match = person && avlod?.nearby(person);
  if (match) return match;
  const host = hostNear(at);
  if (host) return [`E — dasturxonga o‘tirib choy ichish (${host.name} uyida) · T — gaplashish`, () => visit(host)];
  if (person) return [`E — gaplashish: ${person.name}${work.label(person) ? ` (${work.label(person)})` : ""}`, () => chat.show(person)];
  if (near(at, FURNITURE.sandiq, 1.6)) return ["E — kiyinish", () => ui.wardrobe()];
  if (near(at, DAM, 1.5)) return [canal.open ? "E — to‘g‘onni yopish" : "E — to‘g‘onni ochish: suv tomorqaga oqadi", () => { canal.toggle(); ui.toast(canal.open ? "To‘g‘on ochildi: suv ariq bo‘ylab oqmoqda." : "To‘g‘on yopildi."); }];
  const sluice = suv.gateNear(at);
  if (sluice) {
    const open = suv.isOpen(sluice);
    return [`E — ${sluice.name}ni ${open ? "yopish" : "ochish"}`, () => perform("ol", 1.1, () => {
      suv.toggle(sluice);
      sounds.play("darvoza", 0.8);
      ui.toast(open ? `${sluice.name} yopildi: pastdagi ariq qurib boradi.`
        : suv.supplied(sluice) ? `${sluice.name} ochildi: suv ariq bo‘ylab oqmoqda.` : `${sluice.name} ochildi, lekin yuqoridan suv kelmayapti.`, 4);
    })];
  }
  if (near(at, FURNITURE.karavot, 1.8)) return ["E — uxlash", goToSleep];
  if (life.bucket && near(at, FURNITURE.xontaxta, 2.4)) return ["E — suvni ko‘zaga quyish", () => { life.bucket = false; jar(life); life.home.suv = Math.min(12, life.home.suv + 5); ui.toast(`Ko‘zada ${life.home.suv} kosa suv bor.`); }];
  if (near(at, FURNITURE.xontaxta, 1.5)) return [`E — dasturxon: non ${life.inv.non ?? 0}, suv ${jar(life)} kosa`, () => {
    const stocked = (life.inv.non ?? 0) > 0 || jar(life) > 0;
    rest("sit", { x: 0.2, z: -16.9, y: 0.03, rot: Math.PI, ground: true });
    if (state.pose) state.pose.dine = stocked;
    ui.toast(meal(life) ?? "Choy damlab, non ushatdingiz. Turish: X.", 4);
  }];
  if (near(at, TANDIR, 2)) {
    if (!life.inv.un) return ["Tandir: non yopish uchun un kerak (novvoyda bor).", () => {}];
    if (jar(life) < 1) return ["Tandir: xamir uchun uyda suv kerak.", () => {}];
    return ["E — tandirda non yopish (1 qop un, 1 kosa suv, 2 o‘tin)", () => perform("ol", 3, () => {
      if ((life.inv.otin ?? 0) < 2) return ui.toast("Tandirga o‘tin yo‘q: 2 ta g‘o‘la kerak. Daraxt kesib keling.", 4);
      if (bake(life)) { wood.burn("tandir", 2, 45); ui.toast("Tandirdan 8 ta issiq non uzdingiz."); }
    })];
  }
  const seat = soriSeat(1.9);
  if (seat) return ["E — sorida o‘tirib choy ichish", () => { rest("sit", seat); if (state.pose) state.pose.dine = true; }];
  const pane = windows.near(at);
  if (pane) return [pane.target > 0.5 ? "E — pardani yopish" : "E — pardani ochish", () => perform("ol", 0.8, () => windows.toggle(pane))];
  const door = doors.nearest(at);
  if (door?.locked && !door.open) {
    // ichkaridan ilgak shunchaki ochiladi, tashqaridan buzib kirish kerak
    if (state.room && !door.jail) return ["E — ilgakni tushirib eshikni ochish", () => { door.locked = false; door.picked = true; doors.toggle(door, at); }];
    return [door.jail ? "Qamoqxona eshigi qulflangan" : "Eshik ichkaridan ilingan · E — ilgakni ochib ko‘rish · T — taqillatish", () => law.pick(door, at)];
  }
  if (door) return [(door.open ? "E — eshikni yopish" : "E — eshikni ochish") + (social.knockTarget(at) ? " · T — egasini chaqirish" : ""), () => { if (!doors.toggle(door, at)) ui.toast("Eshik yopilishi uchun ostonadan chetga turing."); }];
  const gate = homes.nearestGate(at);
  if (gate?.mine) {
    return [gate.latched ? "E — darvoza ilgagini ochish" : "E — darvozani ilib qo‘yish", () => {
      homes.latch(gate, !gate.latched);
      sounds.play("darvoza", 0.8);
      ui.toast(!gate.latched ? "Darvoza ochildi." : homes.closed() ? "Hovli butunlay yopildi: odamlar kira olmaydi." : "Ilindi. Yana bitta ochiq joy bor: old darvoza va sharqdagi tomorqa eshigi ikkalasi ham ilinishi kerak.", 6);
      save();
    }];
  }
  if (gate && (homes.night || gate.shut)) return [gate.shut ? "E — darvoza ilgagini ochish" : "E — darvozani yopish", () => { gate.open = gate.shut; }];
  const stall = people.list.find((p) => p.kind === "vendor" && p.away && Math.hypot(p.day.x - at.x, p.day.z - at.z) < 2.3);
  if (stall) return ["Rasta yopiq: sotuvchi uyiga ketgan. Ertalab keling.", () => {}];
  const hive = world.hives.nearest(at, 1.6);
  if (hive) {
    if (!hive.open) return ["E — uyani ochish", () => { hive.open = true; }];
    const picked = life.honey?.day === life.day ? life.honey.n : 0;
    if (hive.taken !== life.day && picked < HONEY_A_DAY) return ["E — asal olish", () => perform("ol", 1.4, () => {
      hive.taken = life.day;
      life.honey = { day: life.day, n: picked + 1 };
      add(life, "asal");
      bump(life, "honey");
      ui.toast(picked + 1 < HONEY_A_DAY ? "+1 asal" : "+1 asal. Arilar bezovta bo‘ldi: ertaga keling.");
    })];
    return ["E — uyani yopish", () => { hive.open = false; }];
  }
  const water = waterAt(at);
  if (water) {
    if (life.tool === "leyka" && life.can < 10) return ["E — leykani to‘ldirish", refill];
    // chanqamagan bo'lsangiz chelakka olib, uydagi ko'zaga tashiysiz
    if (water === "quduq" && !life.bucket && life.water > 60 && jar(life) <= 7) return ["E — uyga chelakda suv olish", () => perform("ol", 1.4, () => { life.bucket = true; ui.toast("Chelak to‘ldi. Uyga olib borib ko‘zaga quying."); })];
    return ["E — suv ichish", drink];
  }
  const tree = weather?.fruitAt(at);
  if (tree) {
    const key = `${Math.round(tree.x)},${Math.round(tree.z)}`, name = ITEMS[tree.species].name.toLowerCase();
    if (life.picked?.day !== life.day) life.picked = { day: life.day, trees: [] };
    if (!life.picked.trees.includes(key)) return [`E — ${name} terish`, () => perform("ol", 1.6, () => {
      life.picked.trees.push(key);
      const n = 3 + Math.floor(Math.random() * 4);
      add(life, tree.species, n);
      bump(life, `harvest_${tree.species}`, n);
      ui.toast(`+${n} ${name}. Xurjunda (I): yeyish yoki bozorda sotish mumkin.`);
      save();
    })];
  }
  const horse = stable.nearest(at, 2.6);
  if (horse?.sale) {
    // sotuvchining o'ziga yaqin turilsa suhbat, ot yoniga borilsa savdo
    const offer = usta.nearby(horse);
    if (offer) return offer;
  }
  if (horse && !horse.sale) return ["E — otga minish", () => { state.pose = null; state.heroSpeed = 0; state.yaw = horse.root.rotation.y; wood.release(); riding.mount(horse); }];
  return null;
}

const OMBOR = { x: -13.5, z: -11 };
const TANDIR = { x: -13, z: -1.5 };

/** Hosil yuki: yerdan ko'tarish, otga bog'lash, omborga tushirish va ombordan ortish. */
function cargoNearby(at) {
  const horse = stable.horses[0].root.position, horseNear = near(at, horse, 3.5);
  const yuk = cargoOf(life), back = total(yuk.back), packed = total(yuk.horse);
  const act = (label, fn) => [label, () => perform("ol", 1, () => ui.toast(fn(), 3.5))];
  if (around(life, at).length) {
    if (horseNear && packed < HORSE) return act(`E — bog‘lamlarni otga bog‘lash (${packed}/${HORSE})`, () => `Otga ${gather(life, at, "horse")} dona bog‘landi. Otda: ${describe(yuk.horse)}.`);
    if (back < BACK) return act(`E — bog‘lamni belga ortish (${back}/${BACK})`, () => `${gather(life, at, "back")} dona belga ortildi. Belda: ${describe(yuk.back)}.`);
    return ["Belingiz to‘ldi: bozorga, omborga yoki otga olib boring.", () => {}];
  }
  if (near(at, OMBOR, 3.6)) {
    const horseHere = near(OMBOR, horse, 8);
    if (back || (horseHere && packed)) return act("E — yukni omborga tushirish", () => `Omborga ${store(life, horseHere)} dona tushirildi.`);
    if (Object.keys(life.inv).some(isCrop)) return act(`E — ombordan bozorga ${horseNear ? "otga" : "belga"} yuk ortish`, () => `${takeOut(life, horseNear ? "horse" : "back")} dona ortildi. Bozorga olib boring.`);
  }
  if (back && horseNear && packed < HORSE) return act("E — beldagi yukni otga bog‘lash", () => `${toHorse(life)} dona otga bog‘landi.`);
  return null;
}

/** Yoningizdagi begona uy sandig'i. */
function chestNear(at) {
  const house = state.room?.house;
  return house?.chest && house !== law.house && near(at, house.chest, 1) ? house : null;
}

/** Begona uyda xontaxta yonidasiz va uy egasi sizni mehmon qila oladi (do'st yoki taklif qilgan). */
function hostNear(at) {
  const house = state.room?.house, t = house?.table;
  if (!t || !near(at, t, 1.7)) return null;
  const entry = social.houses.find((e) => e.house === house);
  if (!entry?.family || entry.id === "uyim") return null;
  return entry.family.find((c) => !c.child && c.indoors && !c.asleep && c.mode === "tinch" && social.allowed(c)) ?? null;
}

function visit(host) {
  const house = state.room.house, t = house.table, at = hero.root.position;
  // xontaxta atrofidan orqasi bo'sh joy: avval siz turgan tomon, keyin yon tomonlar (karavotga kirib ketmasin)
  const base = Math.atan2(at.x - t.x, at.z - t.z), from = v(t.x, t.y + 0.46, t.z);
  const turn = [0, 1, -1, 2, -2, 3, -3, 4].map((i) => base + (i * Math.PI) / 4)
    .find((a) => !physics.blocked(from, v(t.x + Math.sin(a) * 1.25, t.y + 0.46, t.z + Math.cos(a) * 1.25))) ?? base;
  const x = t.x + Math.sin(turn) * 0.82, z = t.z + Math.cos(turn) * 0.82;
  rest("sit", { x, z, y: t.y - height(x, z), rot: Math.atan2(t.x - x, t.z - z), ground: true });
  if (!state.pose) return;
  state.pose.dine = true;
  if (house.fed === life.day) return social.shout(host, "Yana bir piyola quyib beraymi?", "xursand");
  house.fed = life.day;
  life.food = Math.min(100, life.food + 30);
  life.water = Math.min(100, life.water + 35);
  social.shout(host, "Xush kelibsiz! Marhamat, choy iching, nondan oling.", "xursand");
  save();
}

/** O: peshtaxtadan yoki sandiqdan so'ramay olish. */
function steal() {
  if (state.action || state.mount || state.faint || riding.busy) return;
  const at = hero.root.position;
  const person = social.nearest(at, 2.6);
  if (person?.person?.kind === "vendor") return law.stealGoods(person, at);
  const chest = chestNear(at);
  if (chest) return law.stealChest(chest, at);
  ui.toast("Bu yerda oladigan narsa yo‘q.");
}

// ---------------------------------------------------------------- tugmalar
const TOOL_KEYS = Object.fromEntries(TOOLS.map(([id], i) => [`Digit${(i + 1) % 10}`, id]));

addEventListener("keydown", (e) => {
  if (!state.playing || e.ctrlKey || e.metaKey || e.altKey) return;
  // yozayotganda o'yin tugmalari ishlamaydi
  if (e.target instanceof HTMLInputElement) {
    if (e.code === "Escape") chat.close();
    // bo'sh yozuv qatorida B ham mikrofonni yoqadi
    else if (e.code === "KeyB" && !e.target.value && !e.repeat) { e.preventDefault(); voice(); }
    return;
  }
  if (e.code === "Escape") {
    // kursorni qaytargan Esc menyuni ochib yubormaydi
    if (locked() || performance.now() - unlockedAt < 250) return void (locked() && document.exitPointerLock());
    if (chat.open) chat.close();
    else if (ui.open) ui.close();
    else if (!$("bigmap").hidden) $("bigmap").hidden = true;
    else pauseMenu();
    return;
  }
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (ui.open) {
    if ((e.code === "KeyI" || e.code === "KeyN" || e.code === "KeyJ" || e.code === "KeyL") && !e.repeat) ui.close();
    return;
  }
  if (state.sleeping || state.faint) return;
  if (!e.repeat) {
    if (TOOL_KEYS[e.code]) selectTool(TOOL_KEYS[e.code]);
    else if (e.code === "KeyE") nearby()?.[1]();
    else if (e.code === "KeyF") { const purse = lootPrompt(hero.root.position); if (purse) purse[1](); else useTool(); }
    else if (e.code === "KeyT") { e.preventDefault(); keys.clear(); talkTo(); return; }
    else if (e.code === "KeyG") punch();
    else if (army.key(e.code)) e.preventDefault();
    else if (e.code === "KeyB") { e.preventDefault(); keys.clear(); voice(); return; }
    else if (e.code === "KeyR") nextSeed();
    else if (e.code === "KeyQ") eatSomething();
    else if (e.code === "KeyX") rest("sit");
    else if (e.code === "KeyZ") rest("lie");
    else if (e.code === "KeyI") { ui.sure = false; ui.bag(); keys.clear(); return; }
    else if (e.code === "KeyH") callHorse();
    else if (e.code === "KeyM") toggleMap();
    else if (e.code === "Enter" && birga.count) { e.preventDefault(); openFriendForm(); return; }
    else if (e.code === "KeyK") { clearTimeout(keysTimer); $("keys").hidden = !$("keys").hidden; }
    else if (e.code === "KeyC" && state.mount) riding.toggleWalk();
    else if (e.code === "KeyC") { state.sneak = !state.sneak; ui.toast(state.sneak ? "Pusib yuribsiz: kam shovqin." : "Oddiy yurish."); }
    else if (e.code === "KeyV") state.fpv = !state.fpv;
    else if (e.code === "KeyO") steal();
    else if (e.code === "KeyP") law.pay();
    else if (e.code === "KeyN") { ui.calendar(); keys.clear(); return; }
    else if (e.code === "KeyJ") { questHud.open(); keys.clear(); return; }
    else if (e.code === "KeyL") { story.book(); keys.clear(); return; }
    else if (e.code === "Space" && !state.pose && !riding.busy) state.mount ? riding.jump() : walker.jump(5.4);
  }
  keys.add(e.code);
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => keys.clear());

// sichqoncha: bir marta bossangiz kursor yashirinadi va surilganda atrofga qaraysiz, Esc - kursor qaytadi
let drag = null, unlockedAt = 0, everLocked = false, noLock = false;
const locked = () => document.pointerLockElement === canvas;
/** Kursor kerak bo'ladigan oyna ochiqmi. */
const needsCursor = () => !state.playing || ui.open || chat.open || !$("bigmap").hidden || !$("friend-form").hidden;
function look(dx, dy) {
  state.yaw -= dx * 0.006 * settings.sens;
  state.pitch = THREE.MathUtils.clamp(state.pitch + dy * 0.004 * settings.sens * (settings.invert ? -1 : 1), state.fp ? -0.75 : -0.1, 1.3);
  state.lastDrag = state.time;
}
document.addEventListener("pointerlockchange", () => {
  drag = null;
  if (locked()) return void (everLocked = true);
  unlockedAt = performance.now();
});
// brauzer kursorni yashirishga umuman ruxsat bermasa, chertish va sudrash eskicha ishlaydi
document.addEventListener("pointerlockerror", () => { if (!everLocked) noLock = true; if (drag) drag.lock = false; });
document.addEventListener("mousemove", (e) => { if (locked()) look(e.movementX * 0.5, e.movementY * 0.5); });
canvas.addEventListener("pointerdown", (e) => {
  if (!state.playing || e.button !== 0) return;
  if (locked()) return void (needsCursor() || useTool());
  const lock = e.pointerType === "mouse" && !noLock && !!canvas.requestPointerLock && !needsCursor();
  drag = { x: e.clientX, y: e.clientY, moved: 0, lock };
  try { canvas.setPointerCapture(e.pointerId); } catch { /* kursor allaqachon qulflangan: suraverish baribir ishlaydi */ }
  // brauzer ruxsat bermasa, eskicha: bosib turib suriladi
  if (lock) canvas.requestPointerLock()?.catch?.(() => {});
});
canvas.addEventListener("pointermove", (e) => {
  if (!drag) return;
  drag.moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y);
  look(e.clientX - drag.x, e.clientY - drag.y);
  drag.x = e.clientX;
  drag.y = e.clientY;
});
canvas.addEventListener("pointerup", (e) => { if (drag && !drag.lock && drag.moved < 5 && !chat.open && e.pointerType !== "touch") useTool(); drag = null; });
for (const type of ["pointercancel", "lostpointercapture"]) canvas.addEventListener(type, () => { drag = null; });
canvas.addEventListener("wheel", (e) => {
  if (!state.playing) return;
  e.preventDefault();
  state.distance = THREE.MathUtils.clamp(state.distance * Math.exp(e.deltaY * 0.001), 2.8, 45);
}, { passive: false });

// ---------------------------------------------------------------- bitta kadr
let slow = 0, saveIn = 8;

function step(dt, draw = true) {
  state.time += dt;
  if (document.pointerLockElement && needsCursor()) document.exitPointerLock();
  // joystik istalgan tomonga yuritadi, klaviatura 8 tomonga
  const forward = stick.on ? -stick.y : (down("KeyW", "ArrowUp") ? 1 : 0) - (down("KeyS", "ArrowDown") ? 1 : 0);
  const right = stick.on ? stick.x : (down("KeyD", "ArrowRight") ? 1 : 0) - (down("KeyA", "ArrowLeft") ? 1 : 0);
  const moving = !ui.open && !state.sleeping && !state.faint && (forward || right);
  const sprint = down("ShiftLeft", "ShiftRight") && life.energy > 8;
  if (state.pose && moving) stand();

  if (state.mount) {
    // otda: W/S tezlik, A/D burilish
    const horse = state.mount.root;
    const step3 = (value) => (moving && Math.abs(value) > 0.3 ? Math.sign(value) : 0);
    riding.drive(dt, { forward: step3(forward), turn: step3(right), sprint, boost: state.fed > 0 ? 1.15 : 1 });
    state.horseSpeed = riding.speed;
    if (!drag && state.time - state.lastDrag > 1.2 && (right || Math.abs(state.horseSpeed) > 0.3))
      state.yaw += angle(horse.rotation.y - state.yaw) * Math.min(1, dt * 3);
  } else if (!riding.busy) {
    let want = 0;
    // odam ko'zi bilan: gavda qarash tomonga buriladi, A/D yonga qadam
    if (state.fp && !state.pose && !state.faint) hero.root.rotation.y = state.yaw;
    if (moving && !state.action && !state.pose) {
      const heading = state.yaw + Math.atan2(-right, forward);
      if (!state.fp) hero.root.rotation.y += angle(heading - hero.root.rotation.y) * Math.min(1, dt * 12);
      state.heading = heading;
      want = sprint ? 5.6 : state.sneak ? 1.15 : life.energy < 5 ? 1.4 : 2.3;
      if (wood.pulling) want = Math.min(want, 1.9); // arava og'ir
      if (poverty.poor) want *= 0.7; // och-nahor, holsiz
      if (wade.water) want *= 1 - Math.min(0.6, wade.water.depth * 0.55); // suv qancha chuqur bo'lsa shuncha og'ir yuriladi
      if (!sheltered()) want *= 1 - 0.2 * life.havo.cover - 0.1 * Math.max(0, life.havo.wet - 0.55); // qor va loyda oyoq og'ir
      if (stick.on && !sprint) want *= THREE.MathUtils.clamp(Math.hypot(stick.x, stick.y) / 0.75, 0.45, 1);
      if (total(cargoOf(life).back) > 12) want = Math.min(want, 1.7); // og'ir yuk bilan yugurib bo'lmaydi
      if (raid?.carrying) want = Math.min(want, 1.8); // yelkada odam bor
      // telefonda kamera yurish tomonga o'zi sekin buriladi
      if (stick.on && !state.fp && forward > 0.3 && state.time - state.lastDrag > 1.2) state.yaw += angle(heading - state.yaw) * Math.min(1, dt * 1.1);
    }
    state.heroSpeed += THREE.MathUtils.clamp(want - state.heroSpeed, -dt * 18, dt * 12);
    const course = state.fp ? state.heading : hero.root.rotation.y;
    walker.vx = Math.sin(course) * state.heroSpeed;
    walker.vz = Math.cos(course) * state.heroSpeed;
    if (knocked.t > 0) {
      knocked.t -= dt;
      walker.vx += knocked.x;
      walker.vz += knocked.z;
    }
  }

  physics.step(dt, player().position);
  doors.update(dt, player().position, camera.position);

  if (state.action) {
    const act = state.action;
    act.t += dt;
    act.during?.(act.t / act.dur);
    if (!act.done && act.t > act.dur * 0.6) { act.done = true; act.fn(); }
    if (act.t >= act.dur) state.action = null;
  }

  if (state.mount) {
    state.horseSpeed = riding.speed;
    riding.pose(dt);
  } else if (riding.busy) {
    state.horseSpeed = 0;
    riding.step(dt);
  } else if (state.faint) {
    hero.root.position.copy(walker.pos);
    lieFainted(dt);
  } else if (state.pose) {
    const pose = state.pose, { type, spot } = pose;
    pose.t = THREE.MathUtils.clamp(pose.t + dt * (pose.out ? -2.2 : type === "lie" ? 1.3 : 1.9), 0, 1);
    const k = THREE.MathUtils.smoothstep(pose.t, 0, 1);
    if (spot) {
      hero.root.position.lerpVectors(walker.pos, v(spot.x, height(spot.x, spot.z) + spot.y, spot.z), k);
      hero.root.rotation.y = pose.turn + angle(spot.rot - pose.turn) * k;
    } else hero.root.position.copy(walker.pos);
    if (type === "lie") hero.lie(dt, k);
    else {
      hero.sit(dt, spot?.ground ?? true, k, pose.dine && !pose.out);
      if (hero.sipping && !pose.sipped) sounds.play("hoplash", 0.5);
      pose.sipped = hero.sipping;
    }
    if (pose.out && pose.t <= 0) state.pose = null;
  } else {
    hero.root.position.copy(walker.pos);
    squat(dt, moving);
    if (state.action?.kind === "oroq") hero.work("oroq", state.action.t / state.action.dur, crouch.k);
    else if (!state.action && crouch.k > 0.01) hero.work("oroq", 0.25, crouch.k);
    else if (state.action) hero.work(state.action.kind, state.action.t / state.action.dur);
    else if (state.dance && !moving && events.festival) {
      const beat = sounds.beat(), dance = state.dance;
      hero.root.rotation.y = dance.yaw + spin(beat);
      hero.work("raqs", (beat / 16) % 1);
      // davrada bir oz o'ynagan yigitni mahalla olqishlaydi (bayramda bir marta)
      if ((dance.time += dt) > 12 && life.danced !== life.day) {
        life.danced = life.day;
        if (life.story) market.honor = life.story.honor += 1;
        ui.toast("Mahalla olqishladi: “Barakalla, yigit!” Obro‘yingiz oshdi.", 5);
        save();
      }
    }
    else if (walker.grounded || (walker.vy > -3 && walker.vy < 0.5)) hero.animate(dt, Math.min(state.heroSpeed, walker.speed + 0.3), state.sneak ? 1 : 0);
    else hero.air(dt);
  }
  placeTool();

  // ehtiyojlar va vaqt
  state.fed = Math.max(0, state.fed - dt);
  if (state.dance && (moving || state.pose || state.mount || state.faint || !events.festival)) state.dance = null;
  if (state.sleeping) {
    const before = state.sleeping;
    state.sleeping = Math.max(0, state.sleeping - dt);
    if (before > 1.6 && state.sleeping <= 1.6) { sleep(life); wood.slept(); $("fade").classList.remove("on"); save(); }
    if (!state.sleeping) {
      stand();
      // ertalabki nonushta: uydagi zaxiradan
      const lacking = meal(life);
      ui.toast(`Yangi kun muborak! ${life.day}-kun. ${lacking ?? "Nonushta qildingiz."}`, lacking ? 6 : 4);
    }
  }
  state.inside = Math.abs(hero.root.position.x - HOME.x) < HOME.hw && Math.abs(hero.root.position.z - HOME.z) < HOME.hd;
  state.room = state.inside || state.mount ? null : doors.roomAt(hero.root.position);
  const fainted = tick(life, dt, {
    running: sprint && (moving ? !state.mount : false),
    rest: state.pose ? (state.pose.type === "lie" ? 2.6 : 1.6) : 0,
    ...comfort(),
  });
  if (fainted && law.jailed) {
    life.health = 50;
    life.food = life.water = 60;
    teleport(law.cell.x, law.cell.y, law.cell.z, law.house.item.rot);
    ui.toast("Holsizlandingiz: qamoqda ovqat va suv berishdi.", 6);
  } else if (fainted) {
    // o'yin boshidan boshlanmaydi: yiqilgan joyingizda qolasiz, odamlar yordamga keladi
    life.health = 30;
    life.food = Math.max(life.food, 30);
    life.water = Math.max(life.water, 30);
    life.energy = Math.max(life.energy, 25);
    if (!state.faint) knockout("hunger");
  }
  const air = life.havo;
  farm.update(dt, { temp: air.temp, cloud: air.cloud, rain: air.rain, wind: air.wind, night: isNight(life.time) });
  wading(dt);
  suv.update(dt, player().position);
  canal.update(dt);
  windows.update(dt, life.time * 24);
  cargo.update();
  farmView.draw(farm, player().position);
  slow += dt;
  if (slow > 2) {
    slow = 0;
    if (world.regrow(state.time)) world.redrawGrass(hero.root.position);
  }
  if ((saveIn -= dt) < 0) { saveIn = 8; save(); }

  const focus = player().position;
  stable.update(dt, focus, riding.taken);
  herd.update(dt, focus);
  stepLegs(dt);
  const hour = life.time * 24;
  social.update(dt, focus, { busy: state.sleeping > 0 || riding.busy || !!state.faint });
  work.update(dt);
  crowd.update(dt);
  story.update(dt, player().position, farm);
  homes.update(hour, doors, focus, social.all(), dt);
  law.update(player().position);
  thieves.update(dt, player().position);
  events.update(dt, focus);
  mowers.update(focus);
  poverty.update(focus);
  chat.update(focus);
  bazaar.update(dt, player().position);
  usta.update(dt, player().position);
  night.update(dt, player().position);
  court.update(dt, player().position);
  jarchi.update(dt, player().position);
  hamroh.update(dt, player().position);
  army.update(dt);
  urush.update(dt);
  realm.update(dt);
  wild.update(dt, player().position, hour);
  wood.update(dt, player().position);
  hunt.update(dt, player().position);
  raid.update(dt);
  panic.update(dt);
  savdo.update();
  avlod.update(dt);
  frameTrade(dt);
  people.update(dt, focus, hour);
  hero.tuck = THREE.MathUtils.clamp((1.3 - people.nearest) / 0.5, 0, 1);
  fades(dt);
  world.hives.update(dt, focus);
  weather.update(dt, camera, focus, sheltered());
  birga.update(dt);
  ground();
  updateCamera(dt);
  bubbles.update(dt, focus);
  for (const h of stable.horses) {
    if (h.hoofs && h.root.visible) sounds.hoof(h.root.position, focus, state.yaw, h.speedNow);
    h.hoofs = 0;
  }
  horseVoices ??= stable.horses.map((h) => ({ name: "ot", model: h.root }));
  sounds.update(dt, focus, state.yaw, [...bazaar.animals(), ...horseVoices], Math.hypot(focus.x - 30, focus.z - 42), hour, chat.open || !!state.sleeping);
  sounds.music(dt, events.loudness(focus), events.today?.wedding);
  world.update(camera.position, focus);
  questHud.update(dt, { x: focus.x, z: focus.z, mounted: !!state.mount });
  ui.update(life, dt);
  if (!draw) return;
  lod.update(camera.position, quality.lod);
  renderer.render(scene, camera);
  hud();
}

let aside = 0; // 0..1: suhbat oynasi uchun joy bo'shatish
const eyeAt = new THREE.Vector3();

function setFirstPerson(on) {
  if (!hero || state.fp === on) return;
  state.fp = on;
  hero.rig.bones.head.node.scale.setScalar(on ? 0.001 : 1);
  camera.near = on ? 0.06 : 0.25;
  camera.fov = lens(on);
  camera.updateProjectionMatrix();
}

/** Xona ichida chiroq yonadi (uxlayotganlar bor bo'lsa xira). */
function lightRoom() {
  if (state.room) {
    const { house, room } = state.room;
    const at = social.spot(house, room, (room.x0 + room.x1) / 2, (room.z0 + room.z1) / 2);
    roomLight.position.set(at.x, at.y + (room.y1 - room.y0) * house.k - 0.4, at.z);
    roomLight.intensity = 3.5 + 5 * daylight;
  } else if (state.inside) {
    roomLight.position.set(HOME.x, 2.5, HOME.z);
    roomLight.intensity = 6 * daylight;
  } else roomLight.intensity = 0;
}

let roofBox; // uyingiz tomi egallagan joy

function updateCamera(dt) {
  // keng ekranda oyna o'ngda (manzara chapga), tor ekranda pastda (manzara tepaga) suriladi
  const want = chat.open ? 1 : 0;
  if (aside !== want) {
    aside += (want - aside) * Math.min(1, dt * 8);
    if (Math.abs(want - aside) < 0.01) aside = want;
    const wide = TOUCH ? innerWidth > innerHeight : innerWidth > 1000;
    if (aside) camera.setViewOffset(innerWidth, innerHeight, wide ? aside * (TOUCH ? innerWidth * 0.24 : 200) : 0, wide ? 0 : aside * innerHeight * 0.24, innerWidth, innerHeight);
    else camera.clearViewOffset();
  }
  const who = player();
  const lifted = state.mount ? 2.1 : state.pose ? 0.7 : 1.45;
  const goal = v(who.position.x, who.position.y + lifted, who.position.z);
  camTarget.lerp(goal, 1 - Math.exp(-dt * 14));
  // uy ichida odam ko'zi bilan qaraladi (V bilan hamma joyda)
  setFirstPerson((state.fpv || state.inside || !!state.room) && !state.mount && !riding.busy && !state.faint);
  roof.visible = !state.inside || state.fp;
  if (state.fp) {
    hero.root.updateWorldMatrix(true, true);
    hero.rig.bones.head.node.getWorldPosition(eyeAt);
    const look = THREE.MathUtils.clamp(state.pitch - 0.28, -1, 1.05);
    const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
    camera.position.set(eyeAt.x + fx * 0.12, eyeAt.y + 0.08, eyeAt.z + fz * 0.12);
    camera.lookAt(camera.position.x + fx * Math.cos(look), camera.position.y - Math.sin(look), camera.position.z + fz * Math.cos(look));
    light(camTarget);
    lightRoom();
    return;
  }
  const distance = state.inside ? Math.min(state.distance, 5) : state.distance + (state.mount ? 1.4 : 0);
  const pitch = state.inside ? Math.max(state.pitch, 1.12) : state.pitch;
  const flat = Math.cos(pitch) * distance;
  camWant.set(camTarget.x - Math.sin(state.yaw) * flat, camTarget.y + Math.sin(pitch) * distance, camTarget.z - Math.cos(state.yaw) * flat);
  // uyda kamera devor tashqarisiga chiqmaydi
  if (state.inside) {
    camWant.x = THREE.MathUtils.clamp(camWant.x, HOME.x - HOME.hw + 0.45, HOME.x + HOME.hw - 0.45);
    camWant.z = THREE.MathUtils.clamp(camWant.z, HOME.z - HOME.hd + 0.45, HOME.z + HOME.hd - 0.45);
  }
  camera.position.lerpVectors(camTarget, camWant, state.inside ? 1 : physics.sight(camTarget, camWant));
  // boshqa uylarda kamera xona ichida, shiftdan pastda turadi
  if (state.room) lastRoom = state.room;
  state.indoor += ((state.room ? 1 : 0) - state.indoor) * Math.min(1, dt * 7);
  if (lastRoom && state.indoor > 0.002) {
    const d = Math.min(state.distance, 3.2), p = THREE.MathUtils.clamp(state.pitch, 0.36, 0.85);
    camRoom.set(camTarget.x - Math.sin(state.yaw) * Math.cos(p) * d, camTarget.y + Math.sin(p) * d, camTarget.z - Math.cos(state.yaw) * Math.cos(p) * d);
    const top = doors.clampToRoom(lastRoom, camRoom, 0.3);
    // devorga taqalganda kamera boshning ustiga kotariladi
    if (Math.hypot(camRoom.x - camTarget.x, camRoom.z - camTarget.z) < 0.9) camRoom.y = top;
    camera.position.lerp(camRoom, state.indoor);
  }
  camera.position.y = Math.max(height(camera.position.x, camera.position.z) + 0.35, camera.position.y);
  camera.lookAt(camTarget);
  // hovlida uyga orqa qilsangiz kamera tom ichiga kirib ekranni to'sib qo'ymasin
  if ((roofBox ??= new THREE.Box3().setFromObject(roof).expandByScalar(0.4)).containsPoint(camera.position)) roof.visible = false;
  light(camTarget);
  lightRoom();
}

// ---------------------------------------------------------------- ekran yozuvlari va xarita
const prompt = $("prompt");
const placeLabel = $("place");
const mapCtx = $("map").getContext("2d");
const bigCtx = $("bigmap").getContext("2d");
let chart, lastHud = 0;

/** Butun olam xaritasi bir marta chiziladi (1 piksel = 1 m). */
function drawChart() {
  const size = WORLD * 2;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  g.fillStyle = "#6d7a3c";
  g.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 6)
    for (let z = 0; z < size; z += 6) {
      const h = height(x - WORLD, z - WORLD);
      if (h < 1) continue;
      const k = Math.min(1, h / 130);
      g.fillStyle = `rgb(${182 - 40 * k},${160 - 42 * k},${116 - 32 * k})`;
      g.fillRect(x, z, 6, 6);
    }
  const rect = (x, z, w, d, color) => { g.fillStyle = color; g.fillRect(WORLD + x - w / 2, WORLD + z - d / 2, w, d); };
  for (const f of map.fields) rect(f.x, f.z, 32, 32, { bugdoy_dala: "#c4a24e", paxta_dala: "#8c9c66", makka_dala: "#5c7c32", shudgor: "#7a5a3c" }[f.crop]);
  for (const r of map.roads) rect(r.x, r.z, r.w, r.d, "#c2b08a");
  g.strokeStyle = "#3e7a9a";
  for (const e of KANAL) {
    g.lineWidth = 1.4 * e.scale;
    g.beginPath();
    for (const [x, z] of e.pts) g.lineTo(WORLD + x, WORLD + z);
    g.stroke();
  }
  rect(MANBA.x, MANBA.z, 7, 7, "#3e7a9a");
  g.strokeStyle = g.fillStyle = "#3e7a9a";
  g.lineWidth = ANHOR.half * 2;
  g.beginPath();
  for (let z = ANHOR.z0; z <= ANHOR.z1; z += 8) g.lineTo(WORLD + anhorX(z), WORLD + z);
  g.stroke();
  for (const [x, z, rx, rz] of [[KOL.x, KOL.z, KOL.rx, KOL.rz], [HOVUZ.x, HOVUZ.z, HOVUZ.r, HOVUZ.r]]) {
    g.beginPath();
    g.ellipse(WORLD + x, WORLD + z, rx, rz, 0, 0, Math.PI * 2);
    g.fill();
  }
  rect(anhorX(ANHOR.bridge), ANHOR.bridge, 13, 4, "#c2b08a");
  for (const p of map.plots) { g.strokeStyle = "#8b8e90"; g.lineWidth = 1; g.strokeRect(WORLD + p.x - p.w / 2, WORLD + p.z - p.d / 2, p.w, p.d); }
  const sizes = { uy_oila: [10, 7], uy: [9, 6], qoshni_uy: [6, 5], uy_kichik: [5, 4], uy_ayvonli: [10, 6], uy_ikki_qavat: [8, 6], uy_burchak: [8, 8], uy_tunuka: [7, 6], choyxona: [6, 7], ombor: [5, 4], rasta: [3, 2], asal_uya: [2, 2], tok: [4, 2], urik: [3, 3], terak: [2, 2], archa: [3, 3] };
  // shahar va qo'rg'on devorlari
  g.lineWidth = 3;
  for (const it of map.items) {
    if (it.name === "sh_devor") {
      const half = 4 * it.scale * (it.sx ?? 1), dx = Math.cos(it.rot) * half, dz = -Math.sin(it.rot) * half;
      g.strokeStyle = "#8a6a44";
      g.beginPath();
      g.moveTo(WORLD + it.x - dx, WORLD + it.z - dz);
      g.lineTo(WORLD + it.x + dx, WORLD + it.z + dz);
      g.stroke();
    } else if (it.name === "sh_burj" || it.name === "sh_darvoza") rect(it.x, it.z, 6 * it.scale, 6 * it.scale, "#6e5234");
    else if (it.name === "sh_saroy") rect(it.x, it.z - 4, 32, 10, "#1f5c9e");
    else if (it.name === "sh_minora" || it.name === "sh_gumbaz") rect(it.x, it.z, 7, 7, "#2a9c98");
    else if (it.name === "sh_madrasa") rect(it.x, it.z, 7, 22, "#2a9c98");
  }
  for (const it of map.items) {
    const s = sizes[it.name];
    if (s) rect(it.x, it.z, s[0], s[1], it.name === "urik" || it.name === "terak" || it.name === "archa" || it.name === "tok" ? "#35501e" : "#e8e0d0");
  }
  return c;
}

function dot(ctx, x, z, r) {
  ctx.save();
  ctx.fillStyle = "#3ddc6a";
  ctx.strokeStyle = "#16181a";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, z, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function marker(ctx, x, z, turn, scale) {
  ctx.save();
  ctx.translate(x, z);
  ctx.rotate(Math.PI - turn);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#16181a";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Vazifa manzili: oq halqa. */
function target(ctx, x, y, r) {
  ctx.save();
  for (const [width, color] of [[r * 0.7, "#16181a"], [r * 0.35, "#fff"]]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function toggleMap() {
  const big = $("bigmap");
  big.hidden = !big.hidden;
  if (big.hidden) return;
  chart ??= drawChart();
  const who = player();
  bigCtx.drawImage(chart, 0, 0, big.width, big.height);
  const k = big.width / (WORLD * 2);
  bigCtx.font = "600 15px system-ui, sans-serif";
  bigCtx.textAlign = "center";
  bigCtx.lineWidth = 4;
  bigCtx.strokeStyle = "#16181acc";
  bigCtx.fillStyle = "#fff";
  for (const [name, x0, x1, z0, z1] of map.places) {
    if (["Qishloq", "Choyxona", "Tomorqa", "Uyingiz ichida"].includes(name) || name.startsWith("Hovli orqasi")) continue;
    const x = (WORLD + (x0 + x1) / 2) * k, z = (WORLD + (z0 + z1) / 2) * k;
    bigCtx.strokeText(name, x, z);
    bigCtx.fillText(name, x, z);
  }
  const goal = questHud.goal;
  if (goal) target(bigCtx, (WORLD + goal.x) * k, (WORLD + goal.z) * k, 14);
  for (const f of birga.friends()) {
    const x = (WORLD + f.x) * k, z = (WORLD + f.z) * k;
    dot(bigCtx, x, z, 8);
    bigCtx.strokeText(f.name, x, z - 13);
    bigCtx.fillText(f.name, x, z - 13);
  }
  army.mark(bigCtx, (ax, az) => [(WORLD + ax) * k, (WORLD + az) * k], 10);
  realm.mark(bigCtx, (ax, az) => [(WORLD + ax) * k, (WORLD + az) * k], 8);
  marker(bigCtx, (WORLD + who.position.x) * k, (WORLD + who.position.z) * k, who.rotation.y, 1.4);
}

function hud() {
  const who = player();
  let text = ui.open || chat.open ? "" : nearby()?.[0] ?? "";
  if (TOUCH) text = text.replace(/^E — /, "").replace(/ · [TOP] — .*$/, "");
  prompt.hidden = !text;
  if (prompt.textContent !== text) prompt.textContent = text;
  touch?.update(TOOLS.find(([id]) => id === life.tool)?.[1] ?? "Ish");
  if (state.time - lastHud < 0.1) return;
  lastHud = state.time;
  const status = touchText(law.status() || raid.status() || hamroh.errands.status() || (state.sneak ? "Pusib yuribsiz" : ""));
  $("status").hidden = !status;
  if ($("status").textContent !== status) $("status").textContent = status;
  const { x, y, z } = who.position;
  const place = y > 4 ? "Tog‘lar" : map.places.find((p) => x >= p[1] && x <= p[2] && z >= p[3] && z <= p[4])?.[0] ?? "Dala yo‘li";
  if (placeLabel.textContent !== place) placeLabel.textContent = place;

  chart ??= drawChart();
  const span = 200, size = 190, k = size / span;
  mapCtx.fillStyle = "#565a5c";
  mapCtx.fillRect(0, 0, size, size);
  mapCtx.drawImage(chart, WORLD + x - span / 2, WORLD + z - span / 2, span, span, 0, 0, size, size);
  for (const h of stable.horses) {
    if (h === state.mount) continue;
    const p = h.root.position;
    mapCtx.fillStyle = h === stable.horses[0] ? "#fff" : "#c3c6c8";
    mapCtx.beginPath();
    mapCtx.arc(size / 2 + (p.x - x) * k, size / 2 + (p.z - z) * k, h === stable.horses[0] ? 4 : 2.5, 0, 7);
    mapCtx.fill();
  }
  // vazifa manzili uzoqda bo'lsa xaritaning chetida turadi
  const goal = questHud.goal;
  if (goal) {
    const edge = (d) => THREE.MathUtils.clamp(size / 2 + d * k, 10, size - 10);
    target(mapCtx, edge(goal.x - x), edge(goal.z - z), 7);
  }
  const plot = raid.mark();
  if (plot) {
    const edge = (d) => THREE.MathUtils.clamp(size / 2 + d * k, 10, size - 10);
    mapCtx.fillStyle = "#e23b2e";
    mapCtx.beginPath();
    mapCtx.arc(edge(plot.x - x), edge(plot.z - z), 6, 0, 7);
    mapCtx.fill();
  }
  {
    const edge = (d) => THREE.MathUtils.clamp(size / 2 + d * k, 10, size - 10);
    army.mark(mapCtx, (ax, az) => [edge(ax - x), edge(az - z)], 6);
    realm.mark(mapCtx, (ax, az) => [edge(ax - x), edge(az - z)], 4);
  }
  // do'st (yashil nuqta): uzoqda bo'lsa xaritaning chetida
  for (const f of birga.friends()) {
    const edge = (d) => THREE.MathUtils.clamp(size / 2 + d * k, 8, size - 8);
    dot(mapCtx, edge(f.x - x), edge(f.z - z), 5);
  }
  marker(mapCtx, size / 2, size / 2, who.rotation.y, 1);
}

// sinov uchun (brauzer konsolidan)
window.__game = {
  state, keys, renderer, scene, camera, map, life, farm, ui,
  quality: () => nextQuality(),
  get actors() { return { lod, weather, hero, stable, herd, people, world, physics, walker, rider, farmView, riding, doors, social, chat, work, homes, law, crowd, events, bazaar, usta, bubbles, sounds, mic, wild, wood, hunt, savdo, avlod, windows, suv, canal, wade, thieves, birga, raid, night, court, jarchi, hamroh, panic, army, realm, urush }; },
  run(seconds) { for (let t = 0; t < seconds; t += 1 / 60) step(1 / 60, false); renderer.render(scene, camera); hud(); },
  /** Qahramonni (yoki otni) berilgan joyga kochiradi. */
  go(x, z, yaw = state.yaw) {
    state.pose = null;
    if (riding.busy) riding.drop();
    riding.reset();
    (state.mount ? rider : walker).teleport(x, height(x, z), z);
    player().position.set(x, height(x, z), z);
    player().rotation.y = state.yaw = yaw;
    camTarget.set(x, height(x, z) + 1.5, z);
    world.update(camTarget, player().position, true);
  },
};

// ---------------------------------------------------------------- yuklash (fayl oxirida: yuqoridagi hammasi tayyor)
const animalNames = ["sigir", "qoy", "eshak", "tovuq", "xoroz"];
const wildNames = ["it", "bori", "tulki", "ayiq", "jayron", "quyon"];
const names = [...new Set([
  ...map.items.map((i) => i.name), ...map.dynamics.map((i) => i.name), ...animalNames, ...wildNames,
  ...map.fields.map((f) => f.crop).filter((c) => c !== "shudgor"),
  ...Object.values(CROPS).flatMap((c) => c.stages), "egat", "pichan",
  ...TOOLS.map(([id]) => id).filter((id) => id !== "qol" && id !== "urug"), "urug_qop",
  "odam", "qishloqi", "ayol", "telpak", "salla", "ot", "uya_qopqoq", "romka", "uy_oila_tom",
])];

try {
  const models = await loadModels(names.filter((n) => !n.startsWith("sh_")), (p) => { $("percent").textContent = Math.round(p * 100); });
  Object.assign(models, cityModels()); // shahar binolari kodda yasaladi (teksturalar yuklangandan keyin)
  kit = models; // kirish kinosi aktyorlari shu modellardan yasaladi
  loading.firstChild.textContent = "Xarita va fizika tayyorlanmoqda… ";
  const cut = carveDoors(models); // eshik tabaqalari devordan ajratiladi
  const panes = cutPanes(models); // xira oyna plastinkalari shaffof shishaga almashtiriladi
  world = buildWorld(scene, models, map);
  suv = new Water(scene, map.fields, life, farm, world.moisten);
  for (const solid of suv.solids) { world.solids.push(solid); world.grid.add(solid); }
  sounds.flow = (x, z) => suv.loudness(x, z);
  windows = new Windows(scene, map, panes, life);
  physics = await createPhysics(world.terrain, world.solids);
  doors = new Doors(scene, cut, map.items, physics);
  physics.addProps(scene, models, map.dynamics);
  hero = new Hero(models.odam);
  stable = new Stable(scene, models.ot, [...map.horses, ...OTLAR], world.grid);
  models.echki = makeGoat(models);
  herd = new Herd(scene, models, [...map.animals, ...marketAnimals()], world.grid);
  cargo = new Cargo(scene, models, hero, stable.horses[0], life);
  people = new Villagers(scene, models, world.grid, map.items.filter((i) => i.name === "sori"));
  people.tool = (id) => tools[id]?.clone(true);
  farmView = new FarmView(scene, models, lift);
  farmView.piles = saved?.piles ?? [];
  farmView.drawPiles();
  farmView.draw(farm);
  canal = new Canal(scene, farm, life, () => suv.wetNear(31.8, 13, 1.5));
  world.setTilled((x, z) => !!farm.at(x, z) || canal.has(x, z));

  roof = models.uy_oila_tom;
  const roofMaterial = clay();
  roof.traverse((n) => { if (n.isMesh) { n.material = roofMaterial; n.castShadow = n.receiveShadow = true; } });
  roof.position.set(HOME.x, 0, HOME.z);

  // sotuvchilar peshtaxtasidagi mollar
  const goodsMaterial = clay();
  for (const person of people.list) {
    if (!person.goods?.[1]) continue;
    const [name, count] = person.goods;
    for (let i = 0; i < count; i++) {
      const item = models[name].clone(true);
      item.traverse((n) => { if (n.isMesh) n.material = goodsMaterial; });
      // telpak bosh balandligida yasalgan: peshtaxtaga tushiramiz
      (person.stock ??= []).push(item);
      item.position.set(person.x - 0.9 + i * (1.8 / Math.max(1, count - 1)), name === "telpak" ? 0.88 - 1.74 : 0.88, person.z + 1.1);
      scene.add(item);
    }
  }

  hero.model.traverse((n) => { if (n.name === "chopon") coat = n; });
  if (coat) coat.traverse((n) => { if (n.isMesh) n.material = clay(0xffffff, { cloth: 0x3d5a94 }); });
  hats = {};
  for (const name of ["telpak", "salla"]) models[name].traverse((n) => { if (n.isMesh) hats[name] = n; });
  tools = buildTools(models);
  scene.add(hero.root, roof);
  walker = physics.mover(0.3, 0.55, 80, 0.45, 300);
  rider = physics.mover(0.62, 0.3, 450, 0.55, 2200);
  rider.setEnabled(false);
  riding = new Riding({ hero, stable, walker, rider, grid: world.grid, physics, toast: (text) => ui.toast(text) });
  addBodies();
  social = new Social({
    scene, models, people, doors, physics, grid: world.grid,
    hooks: { say: (name, text) => ui.toast(`${name}: ${text}`, 4.5), toast: (text) => ui.toast(text, 4), down: () => !!state.faint, hurt, situation, knowledge, noise, hour: () => life.time * 24, yaw: () => state.yaw, bubble: (c, text) => bubbles.say(c.body, text) },
  });
  work = social.work = new Work({
    scene, nav: new Nav(world.grid), farm, farmView, world, life, doors, social,
    hooks: {
      canTill: (x, z) => !whyNot(x, z),
      tool: (id) => tools[id]?.clone(true) ?? choreProp(id),
      say: (c, text, mood) => social.shout(c, text, mood),
      note: (text) => ui.toast(text, 3.5),
    },
  });
  homes = new Homes(scene, models, doors, physics, map);
  doors.fit([...world.solids, ...homes.boxes]);
  doors.creak = (door) => sounds.playAt("eshik", door, player().position, state.yaw, 16);
  social.homes = homes;
  // yo'lovchilarning maqsadli ishlari: quduqdan suv, bozordan xarid, choyxona, qo'shni
  const places = [
    ...wells.filter((w) => Math.abs(w.x) < 90 && w.z > -40 && w.z < 100).map((w) => ({ x: w.x, z: w.z + 1.4, doing: "quduqdan suv olgani", pose: "squat", look: w })),
    ...[12, 20, 28, 36, 44, 50].flatMap((x) => [{ x, z: 37.2, doing: "bozorga xarid qilgani", look: { x, z: 34 } }, { x, z: 45.7, doing: "bozorga xarid qilgani", look: { x, z: 48 } }]),
    ...[[-30, 35.5], [-18, 42], [-40, 42]].map(([x, z]) => ({ x, z, doing: "choyxonada gurunglashgani" })),
    ...homes.gates.filter((g) => Math.abs(g.x) < 80 && g.z > -40 && g.z < 90).filter((_, i) => i % 3 === 0).map((g) => ({ x: g.x, z: g.z, doing: "qo‘shnisini yo‘qlagani", look: g.inner })),
  ].filter((s) => work.nav.free(s.x, s.z));
  let lastDraw = 0;
  mowers = new Mowers({
    people, scene, life,
    hooks: {
      tool: () => tools.chalgi.clone(true), toast: (text, s) => ui.toast(text, s), changed: () => save(),
      mow: (x, z) => {
        if (world.mow(x, z, 0.8, state.time) && state.time - lastDraw > 0.7) { lastDraw = state.time; world.redrawGrass(hero.root.position); }
      },
    },
  });
  poverty = new Poverty({
    social, people, hero, life,
    hooks: {
      toast: (text, s) => ui.toast(text, s), perform, changed: () => save(),
      shout: (c, text, mood) => social.shout(c, text, mood),
      honor: (n) => { if (!life.story) return; life.story.honor += n; market.honor = life.story.honor; },
    },
  });
  homes.bind(world.grid, work.nav, life);
  Object.assign(people, { gates: homes.gates, nav: work.nav, places, say: (body, text) => bubbles.say(body, text, 3), honor: () => life.story?.honor ?? 0 }); // nav: kechqurun uyga qaytish uchun
  crowd = social.crowd = new Crowd(social, work);
  events = social.events = new Events({
    social, work, life,
    hooks: {
      toast: (text, s) => ui.toast(text, s), perform, chicken: () => bazaar.animalModel("tovuq"), talk: (c) => chat.show(c), changed: () => save(),
      honor: (n) => { if (!life.story) return; life.story.honor += n; market.honor = life.story.honor; },
      beat: () => sounds.beat(),
      dance: () => { state.dance = { time: 0, yaw: hero.root.rotation.y }; ui.toast("Kuyga mos o‘ynayapsiz. To‘xtash: yuring.", 4); },
    },
  });
  birga = new Birga(scene, models, () => {
    const p = player().position, action = state.action;
    return {
      name: life.profile?.ism, x: p.x, y: p.y, z: p.z, r: player().rotation.y,
      v: state.mount ? Math.abs(riding.speed) : state.heroSpeed, a: action ? action.kind : state.dance ? "raqs" : "",
      t: action ? Math.min(1, action.t / action.dur) : state.dance ? (sounds.beat() / 16) % 1 : 0,
      s: state.mount ? "ot" : state.faint || state.sleeping ? "lie" : state.pose?.type ?? "",
      ...urush?.snapshot(),
    };
  }, {
    toast: (text, s) => ui.toast(text, s), hurt,
    said: (body, text) => bubbles.say(body, text, 6),
    blow: (id, hit) => urush?.take(id, hit),
    changed: () => {
      $("friend-open").hidden = !birga.count;
      if (!birga.count) closeFriendForm();
      mainMenu.refresh();
    },
  });
  // havoladan (?xona=...) yoki sahifa yangilanishidan oldingi xona
  const room = normalize(new URLSearchParams(location.search).get("xona") ?? sessionStorage.getItem("oyin-xona"));
  if (room && supported()) {
    enterRoom(room);
    if (new URLSearchParams(location.search).has("xona")) mainMenu.show("friend");
  }
  chat = new Chat(social, {
    opened: (who) => {
      keys.clear();
      ui.close();
      // kamera suhbatdoshga buriladi (yelka ustidan ko'rinadi)
      const to = who.body.root.position, from = hero.root.position;
      state.yaw = Math.atan2(to.x - from.x, to.z - from.z) + (state.fp ? 0 : 0.6);
      if (state.fp) state.pitch = 0.36;
      state.lastDrag = state.time + 4;
    },
    sent: () => bump(life, "talked"),
  });
  social.onQuarrel = (wife) => { if (chat.who === wife) chat.close(); };
  const [px, pz, py] = saved?.pos ?? [0, -6];
  walker.teleport(px, Math.max(py ?? 0, height(px, pz)), pz);
  hero.root.position.copy(walker.pos);
  dress();
  hero.animate(0, 0);
  // qamoq holati saqlangan bo'lsa qahramon kamerada uyg'onadi
  law = social.law = new Law({
    social, work, doors, physics, life, map,
    hooks: { toast: (text, s) => ui.toast(text, s), fade: (fn) => state.fades.push({ t: 0, fn }), teleport, noise, yaw: () => state.yaw, hurt, fell: () => { if (!state.faint) knockout("posbon"); } },
  });
  bazaar = new Bazaar({
    scene, models, people, social, work, physics, life, herd, bubbles, sounds,
    hooks: { toast: (text, s) => ui.toast(text, s), yaw: () => state.yaw, changed: () => save() },
  });
  wild = new Wildlife({
    scene, models, grid: world.grid, physics, life, social, herd, sounds,
    hooks: {
      toast: (text, s) => ui.toast(text, s), hurt, yaw: () => state.yaw,
      sneaking: () => state.sneak || !!state.pose, mounted: () => !!state.mount,
      // uy egalaridan biri bilan do'st bo'lsangiz, itlari sizni tanib hurmaydi
      friendly: (entry) => (entry.family ?? []).some((c) => social.relation(c).f > 45),
    },
  });
  wood = new Wood({
    scene, models, world, physics, life, law, map, hero,
    hooks: {
      toast: (text, s) => ui.toast(text, s), perform,
      sound: (kind, at, reach) => sounds.playAt(kind, at, player().position, state.yaw, reach),
    },
  });
  usta = new Usta({
    scene, people, stable, physics, life, ui, social,
    hooks: { toast: (text, s) => ui.toast(text, s), changed: () => save(), sound: (kind, at, reach) => sounds.playAt(kind, at, player().position, state.yaw, reach) },
  });
  hunt = new Hunt({
    scene, models, social, law, physics, life, wild, hero, ui,
    hooks: {
      toast: (text, s) => ui.toast(text, s), perform, yaw: () => state.yaw, changed: () => save(), plan: () => raid.plan(),
      sound: (kind, at, reach) => sounds.playAt(kind, at, player().position, state.yaw, reach),
    },
  });
  law.hooks.confiscate = () => hunt.confiscate();
  raid = law.raid = events.raid = new Raid({
    scene, social, law, events, work, life, ui, physics, hero,
    hooks: { toast: (text, s) => ui.toast(text, s), perform, changed: () => save(), busy: () => !!(state.faint || state.sleeping || state.mount), closed: () => homes.closed(), knock: (at) => sounds.playAt("darvoza", at, player().position, state.yaw, 60) },
  });
  savdo = makeSavdo();
  panic = raid.panic = social.panic = new Panic({
    scene, social, work, law, life, raid, doors, homes, physics, hero,
    hooks: {
      toast: (text, s) => ui.toast(text, s), changed: () => save(), down: () => !!(state.faint || state.sleeping),
      sneaking: () => state.sneak || !!state.pose, announce: (text) => events.hooks.announce?.(text),
      sound: (kind, at, reach) => sounds.playAt(kind, at, player().position, state.yaw, reach),
    },
  });
  avlod = new Avlod({ social, doors, life, ui }, { toast: (text, s) => ui.toast(text, s), changed: () => save(), sleeping: () => !!state.sleeping, player: () => player().position });
  const quests = new Quests(life, {
    done: (quest) => { questHud.celebrate(quest); save(); },
  });
  questHud = new QuestHud($("hud"), quests, ui, camera, sounds);
  story = new Story({
    scene, social, work, life, ui,
    hooks: {
      toast: (text, s) => ui.toast(text, s), changed: () => save(), report: (reason) => law.report(reason), closed: () => homes.closed(),
      remove: (uid) => { const beast = bazaar.owned.find((a) => a.data.uid === uid); if (beast) bazaar.remove(beast); },
      free: () => state.playing && !state.sleeping && !state.faint && !state.action && !law.jailed && !chat.open && !riding.busy,
    },
  });
  thieves = new Thieves({
    scene, social, people, work, life, law,
    hooks: {
      toast: (text, s) => ui.toast(text, s), changed: () => save(),
      honor: (n) => { if (!life.story) return; life.story.honor += n; market.honor = life.story.honor; },
    },
  });
  const civic = (n) => { if (!life.story) return; life.story.honor += n; market.honor = life.story.honor; };
  night = new NightThieves({
    scene, social, people, work, life, law, homes,
    hooks: {
      toast: (text, s) => ui.toast(text, s), changed: () => save(), catch: (thief) => court.arrest(thief), closed: () => homes.closed(),
      sound: (kind, at, reach) => sounds.playAt(kind, at, player().position, state.yaw, reach),
    },
  });
  jarchi = new Jarchi({ scene, social, people, work, events, hooks: { toast: (text, s) => ui.toast(text, s) } });
  events.hooks.announce = (text) => jarchi.announce(text);
  court = new Court({
    scene, social, people, work, life, law, events, ui, night,
    hooks: {
      toast: (text, s) => ui.toast(text, s), changed: () => save(), honor: civic, teleport, fade: (fn) => state.fades.push({ t: 0, fn }),
      announce: (text) => jarchi.announce(text),
    },
  });
  hamroh = new Hamroh({
    scene, social, work, life, law, hunt, night, physics, world, raid, bazaar,
    hooks: { toast: (text, s) => ui.toast(text, s), changed: () => save(), yaw: () => state.yaw, horse: callHorse, closed: () => homes.closed() },
  });
  hamroh.panic = panic;
  army = new Army({
    scene, work, life, physics, ui, hero,
    hooks: {
      toast: (text, s) => ui.toast(text, s), changed: () => save(), hurt, honor: civic,
      say: (body, text) => bubbles.say(body, text), player: () => player(),
      down: () => !!(state.faint || state.sleeping), mounted: () => !!state.mount, indoors: () => !!state.room,
      dry: (x, z) => !inWater(x, z, 1),
      sound: (kind, at, reach) => sounds.playAt(kind, at, player().position, state.yaw, reach ?? 30),
      horse: () => new Horse(cloneModel(models.ot), true), limit: () => realm?.limit ?? 10, won: (group) => realm?.won(group),
    },
  });
  urush = new Urush(army, birga, life, {
    toast: (text, s) => ui.toast(text, s), hurt, changed: () => save(), down: () => !!(state.faint || state.sleeping),
  });
  realm = new Realm({
    scene, life, ui, army, physics,
    hooks: {
      toast: (text, s) => ui.toast(text, s), changed: () => save(), honor: civic,
      player: () => player(), down: () => !!(state.faint || state.sleeping),
    },
  });
  people.alarmed = () => panic.active || panic.fighting;
  weather = new Weather({
    scene, map, life, trees: world.trees,
    hooks: {
      toast: (text) => { if (state.playing) ui.toast(text, 3); },
      thunder: (far) => sounds.play(far < 260 ? "momaqaldiroq" : "momaqaldiroq_uzoq", Math.min(1, 1.15 - far / 900), (Math.random() - 0.5) * 0.8, Math.min(1, far / 700)),
    },
  });
  sounds.weather = () => ({ wind: life.havo.wind, rain: life.havo.temp > 0.5 ? life.havo.rain : 0, snow: life.havo.snow, indoors: sheltered() });
  people.env = herd.env = stable.env = bazaar.env = wild.env = () => ({ temp: life.havo.temp, rain: life.havo.temp > 0.5 ? life.havo.rain : 0, snow: life.havo.snow, wind: life.havo.wind, dir: life.havo.dir, season: Math.floor(yearT(life.day, life.time)) % 4 });
  state.ready = true;
  loading.hidden = true;
  sessionStorage.removeItem("oyin-qayta");
  for (const button of document.querySelectorAll(".play")) button.disabled = false;
  resize();
  lod.prepare(() => !state.playing); // soddalashtirish o'yin boshlanguncha bajarib qo'yiladi
  if (begin) {
    enter(!!begin.profile);
    // tovush brauzerda birinchi bosishdan keyin yonadi
    addEventListener("pointerdown", () => sounds.start(), { once: true });
  }
} catch (error) {
  console.error(error);
  loading.textContent = "O‘yin yuklanmadi. Internet uzilgan bo‘lishi mumkin. ";
  loading.append(Object.assign(document.createElement("button"), { type: "button", textContent: "Qayta urinish", onclick: () => location.reload() }));
}
