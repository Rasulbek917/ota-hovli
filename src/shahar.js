// Shahar binolari: devor, burj, darvoza, minora, madrasa, saroy va taxt. Hammasi kodda yasaladi va
// o'yinning sirt teksturalari (loy, g'isht, yog'och) bilan bo'yaladi.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { paint } from "./material.js";

const LOY = 0xdcb88a, LOY2 = 0xc9a374, GISHT = 0xd9b184, KOK = 0x1f5c9e, FIRUZA = 0x2a9c98, OQ = 0xe9e2cf,
  TILLA = 0xd9a53c, YOGOCH = 0x8a5a38, TOQ = 0x3a2a20, QIZIL = 0x8d2a24;

/** Bitta binoning bo'laklarini yig'ib, bitta shaklga qo'shadi. */
class Shape {
  constructor() { this.parts = []; }
  add(geometry, set, tint, rough = 1, metal = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.clearGroups();
    this.parts.push(paint(g, set, tint, rough, metal));
    return this;
  }
  box(w, h, d, x, y, z, set, tint, rough, metal, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    return this.add(g.translate(x, y + h / 2, z), set, tint, rough, metal);
  }
  cyl(top, bottom, h, x, y, z, set, tint, seg = 12, rough, metal) {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, seg).translate(x, y + h / 2, z), set, tint, rough, metal);
  }
  dome(r, x, y, z, tint, tall = 1.15) {
    const g = new THREE.SphereGeometry(r, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(1, tall, 1);
    this.add(g.translate(x, y, z), null, tint, 0.35, 0.15);
    return this.cyl(0.05, 0.09, r * 0.5, x, y + r * tall - 0.02, z, null, TILLA, 6, 0.3, 0.35)
      .add(new THREE.SphereGeometry(r * 0.09 + 0.05, 8, 6).translate(x, y + r * tall + r * 0.5, z), null, TILLA, 0.3, 0.35);
  }
  /** Uchli ravoq shaklidagi yassi bo'lak (tokcha, eshik o'rni). */
  arch(w, spring, top, depth, x, y, z, set, tint, rough) {
    const s = new THREE.Shape();
    archPath(s, w / 2, spring, top);
    return this.add(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 }).translate(x, y, z), set, tint, rough);
  }
  /** Ravoq atrofidagi koshin hoshiya: mayda rangli g'ishtchalar. */
  frame(w, h, x, y, z, step = 0.42) {
    const colors = [KOK, FIRUZA, OQ, KOK];
    let n = 0;
    const tile = (tx, ty) => this.box(step * 0.92, step * 0.92, 0.08, tx, ty, z, null, colors[n++ % 4], 0.3, 0.1);
    for (let ty = y; ty < y + h; ty += step) { tile(x - w / 2, ty); tile(x + w / 2, ty); }
    for (let tx = x - w / 2; tx <= x + w / 2 + 0.01; tx += step) tile(tx, y + h);
    return this;
  }
  mesh() {
    const merged = mergeGeometries(this.parts);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(merged));
    return group;
  }
}

function archPath(path, half, spring, top) {
  path.moveTo(-half, 0);
  path.lineTo(-half, spring);
  path.quadraticCurveTo(-half, spring + (top - spring) * 0.72, 0, top);
  path.quadraticCurveTo(half, spring + (top - spring) * 0.72, half, spring);
  path.lineTo(half, 0);
  path.lineTo(-half, 0);
}

/** Yumaloq uchli kungura. */
function merlon(s, x, y, z, ry = 0, tint = LOY) {
  s.box(0.72, 0.55, 0.5, x, y, z, "loy", tint, 1, 0, ry);
  const cap = new THREE.CylinderGeometry(0.36, 0.36, 0.5, 8, 1, false, -Math.PI / 2, Math.PI);
  cap.rotateX(-Math.PI / 2);
  cap.rotateY(ry);
  s.add(cap.translate(x, y + 0.55, z), "loy", tint);
}

function wall() {
  const s = new Shape();
  // etagi keng, tepaga torayadigan paxsa devor
  const side = new THREE.Shape();
  side.moveTo(-1.35, 0);
  side.lineTo(-0.95, 5.8);
  side.lineTo(0.95, 5.8);
  side.lineTo(1.35, 0);
  s.add(new THREE.ExtrudeGeometry(side, { depth: 8.04, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-4.02, 0, 0), "loy", LOY);
  s.box(8.04, 0.14, 2.06, 0, 5.15, 0, "gisht", LOY2);
  for (let i = 0; i < 6; i++) for (const z of [-0.66, 0.66]) merlon(s, -3.35 + i * 1.34, 5.8, z);
  for (let i = 0; i < 4; i++) s.box(0.16, 0.16, 2.6, -3 + i * 2, 4.4, 0, "yogoch", YOGOCH);
  return s.mesh();
}

function tower() {
  const s = new Shape();
  s.cyl(2.55, 3.15, 7.6, 0, 0, 0, "loy", LOY, 14);
  s.cyl(2.75, 2.6, 0.45, 0, 7.6, 0, "gisht", LOY2, 14);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    merlon(s, Math.sin(a) * 2.45, 8.05, Math.cos(a) * 2.45, a);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    s.box(0.28, 0.8, 0.2, Math.sin(a) * 2.72, 5.2, Math.cos(a) * 2.72, null, TOQ, 1, 0, a);
  }
  return s.mesh();
}

function gate() {
  const s = new Shape();
  for (const x of [-4.9, 4.9]) {
    s.cyl(2.2, 2.55, 9.4, x, 0, 0, "gisht", GISHT, 16);
    for (const y of [3.1, 6.4]) s.cyl(2.4, 2.42, 0.3, x, y, 0, null, y > 4 ? FIRUZA : KOK, 16, 0.3, 0.1);
    s.cyl(2.45, 2.25, 0.5, x, 9.4, 0, "gisht", LOY2, 16);
    s.dome(1.9, x, 9.9, 0, FIRUZA);
  }
  // o'rtadagi devor: pastida uchli ravoqli yo'lak
  const face = new THREE.Shape();
  face.moveTo(-3.2, 0);
  face.lineTo(-3.2, 8.2);
  face.lineTo(3.2, 8.2);
  face.lineTo(3.2, 0);
  face.lineTo(2.7, 0);
  face.lineTo(2.7, 3.7);
  face.quadraticCurveTo(2.7, 5.2, 0, 5.8);
  face.quadraticCurveTo(-2.7, 5.2, -2.7, 3.7);
  face.lineTo(-2.7, 0);
  s.add(new THREE.ExtrudeGeometry(face, { depth: 2.8, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -1.4), "gisht", GISHT);
  for (const z of [1.45, -1.45]) {
    s.frame(5.9, 6.3, 0, 0.1, z);
    s.box(5.6, 0.7, 0.1, 0, 7, z, null, KOK, 0.3, 0.1);
    for (let i = -6; i <= 6; i++) s.box(0.22, 0.34, 0.12, i * 0.42, 7.18, z, null, i % 2 ? OQ : TILLA, 0.35, 0.15);
  }
  for (let i = -2; i <= 2; i++) for (const z of [-0.9, 0.9]) merlon(s, i * 1.25, 8.2, z, 0, GISHT);
  // ochiq tabaqalar
  for (const x of [-2.55, 2.55]) {
    s.box(0.16, 3.9, 2.3, x, 0, -0.4, "taxta", YOGOCH);
    for (const y of [0.5, 1.9, 3.3]) s.box(0.22, 0.14, 2.3, x, y, -0.4, "temir", 0x5a5048, 0.6, 0.35);
  }
  return s.mesh();
}

/** Kalta Minor uslubi: yo'g'on, koshinli minora. */
function minaret() {
  const s = new Shape();
  const bands = [[2.6, "gisht", GISHT], [0.5, null, OQ], [2.4, null, FIRUZA], [0.45, null, KOK], [2.2, "gisht", GISHT], [0.5, null, OQ], [3, null, KOK],
    [0.5, null, FIRUZA], [2.4, null, FIRUZA], [0.45, null, OQ], [2.6, null, KOK], [0.6, null, TILLA], [1.6, null, FIRUZA]];
  const radius = (y) => 4.3 - (y / 19.8) * 1.3;
  let y = 0;
  for (const [h, set, tint] of bands) {
    s.cyl(radius(y + h), radius(y), h, 0, y, 0, set, tint, 24, set ? 1 : 0.3, set ? 0 : 0.12);
    y += h;
  }
  s.cyl(3.35, 3.05, 0.6, 0, y, 0, "gisht", LOY2, 24);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const [h, tint] of [[3.6, OQ], [12.4, TILLA], [16.6, OQ]]) s.box(0.3, 0.7, 0.1, Math.sin(a) * radius(h), h, Math.cos(a) * radius(h), null, tint, 0.3, 0.1, a);
  }
  s.arch(1.3, 1.6, 2.5, 0.3, 0, 0, 4.0, "taxta", TOQ);
  return s.mesh();
}

function madrasa() {
  const s = new Shape();
  s.box(22, 6.8, 6, 0, 0, -1.5, "gisht", GISHT);
  s.box(22.3, 0.45, 6.3, 0, 6.8, -1.5, "gisht", LOY2);
  for (const x of [-9.1, -6.2, 6.2, 9.1]) {
    for (const y of [0.25, 3.5]) {
      s.arch(2.1, 1.6, 2.7, 0.08, x, y, 1.5, null, TOQ);
      s.frame(2.45, 2.85, x, y, 1.6, 0.34);
      s.arch(0.9, 1.1, 1.7, 0.08, x, y, 1.62, "taxta", YOGOCH);
    }
  }
  // peshtoq
  s.box(8.6, 11, 1.6, 0, 0, 1, "gisht", GISHT);
  s.arch(5.6, 5.6, 8.8, 0.1, 0, 0, 1.8, null, 0x4a3626);
  s.frame(6.3, 9.3, 0, 0.1, 1.92, 0.45);
  s.frame(8, 10.4, 0, 0.1, 1.85, 0.5);
  s.arch(2.2, 2.6, 3.9, 0.12, 0, 0, 1.92, "taxta", YOGOCH);
  s.box(5.8, 0.5, 0.1, 0, 9.55, 1.92, null, KOK, 0.3, 0.1);
  for (const x of [-11.3, 11.3]) {
    s.cyl(1.05, 1.3, 9.2, x, 0, 1, "gisht", GISHT, 14);
    for (const y of [3.4, 6.6]) s.cyl(1.2, 1.22, 0.35, x, y, 1, null, KOK, 14, 0.3, 0.1);
    s.dome(1.05, x, 9.2, 1, FIRUZA, 1.25);
  }
  s.cyl(2.4, 2.4, 1.6, -6.4, 7, -1.8, "gisht", GISHT, 18).dome(2.4, -6.4, 8.6, -1.8, FIRUZA);
  s.cyl(2.4, 2.4, 1.6, 6.4, 7, -1.8, "gisht", GISHT, 18).dome(2.4, 6.4, 8.6, -1.8, FIRUZA);
  return s.mesh();
}

function mausoleum() {
  const s = new Shape();
  s.box(9, 6.4, 9, 0, 0, 0, "gisht", GISHT);
  s.box(9.3, 0.4, 9.3, 0, 6.4, 0, "gisht", LOY2);
  s.arch(3.8, 3.2, 5, 0.1, 0, 0, 4.5, null, 0x4a3626);
  s.frame(4.6, 5.3, 0, 0.1, 4.62);
  s.arch(1.6, 1.8, 2.7, 0.12, 0, 0, 4.62, "taxta", YOGOCH);
  s.cyl(3.3, 3.4, 2.2, 0, 6.8, 0, "gisht", GISHT, 20);
  s.cyl(3.45, 3.45, 0.55, 0, 8.3, 0, null, KOK, 20, 0.3, 0.1);
  s.dome(3.3, 0, 9, 0, FIRUZA, 1.3);
  return s.mesh();
}

/** Xon saroyi: ochiq ayvonli taxt xonasi, ortida koshinli peshtoq. Old tomoni +z. */
function palace() {
  const s = new Shape();
  s.box(31.4, 0.04, 14, 0, 0, -0.6, "tosh", 0xd8c8a8);
  s.box(3.4, 0.03, 13.4, 0, 0.04, 1.2, "gilam", 0xb0302a);
  s.box(2.7, 0.035, 13.4, 0, 0.04, 1.2, "gilam", 0x7a1c1c);
  s.box(9, 0.02, 4.4, 0, 0.042, -4.4, "gilam", 0x9a2e22);
  // orqa devor va yon devorlar
  s.box(32, 9.4, 1.6, 0, 0, -8, "gisht", GISHT);
  s.box(32.3, 0.5, 1.9, 0, 9.4, -8, "gisht", LOY2);
  for (let i = -12; i <= 12; i++) if (Math.abs(i) > 5) merlon(s, i * 1.25, 9.9, -8, 0, GISHT);
  for (const x of [-11.8, -7.8, 7.8, 11.8]) {
    s.arch(2.6, 2.6, 4.3, 0.08, x, 0.6, -7.22, null, 0x1c3f6e, 0.3);
    s.frame(3, 4.6, x, 0.6, -7.12, 0.36);
  }
  // baland peshtoq
  s.box(12.6, 14.5, 1.8, 0, 0, -8.1, "gisht", GISHT);
  s.arch(8, 7, 11.4, 0.08, 0, 0, -7.18, null, 0x17365f, 0.3);
  s.arch(6.6, 6.2, 9.8, 0.06, 0, 0, -7.1, null, 0x1f5c9e, 0.3);
  s.frame(9, 12, 0, 0.1, -7.06, 0.5);
  s.frame(11.6, 13.6, 0, 0.1, -7.14, 0.55);
  for (let i = -8; i <= 8; i++) s.box(0.28, 0.5, 0.1, i * 0.55, 12.6, -7.1, null, i % 2 ? OQ : TILLA, 0.3, 0.2);
  for (const x of [-6.9, 6.9]) {
    s.cyl(0.9, 1.15, 15.4, x, 0, -7.8, "gisht", GISHT, 14);
    for (const y of [4, 8, 12]) s.cyl(1.05, 1.08, 0.3, x, y, -7.8, null, KOK, 14, 0.3, 0.1);
    s.dome(0.95, x, 15.4, -7.8, FIRUZA, 1.35);
  }
  for (const x of [-15.5, 15.5]) {
    s.box(1.2, 7, 11, x, 0, -2.5, "gisht", GISHT);
    s.box(1.45, 0.4, 11.2, x, 7, -2.5, "gisht", LOY2);
    s.cyl(0.95, 1.1, 8.6, x, 0, 3.2, "gisht", GISHT, 14).dome(0.95, x, 8.6, 3.2, FIRUZA, 1.3);
  }
  // o'yma yog'och ustunlar va shift
  for (const x of [-12, -5, 5, 12]) {
    for (const z of [-3, 3.4]) {
      s.cyl(0.34, 0.4, 0.45, x, 0, z, "tosh", 0xd8c8a8, 12);
      s.cyl(0.19, 0.27, 5.6, x, 0.45, z, "yogoch", 0xb07444, 10);
      for (const y of [0.8, 1.5, 5.2]) s.cyl(0.29, 0.29, 0.14, x, y, z, "yogoch", YOGOCH, 10);
      s.box(0.95, 0.32, 0.95, x, 6.05, z, "yogoch", YOGOCH);
    }
  }
  // taxt tepasi ochiq: o'rtada peshtoq ko'rinib turadi, ikki yon ayvon yopiq
  for (const x of [-10.2, 10.2]) {
    s.box(11.4, 0.35, 11.4, x, 6.37, -1.6, "yogoch", 0x9a623c);
    s.box(11.6, 0.55, 0.3, x, 6.2, 4.1, null, KOK, 0.35, 0.1);
    for (let i = -6; i <= 6; i++) s.box(0.3, 0.3, 0.1, x + i * 0.82, 6.32, 4.28, null, i % 2 ? TILLA : OQ, 0.3, 0.2);
    for (let i = -6; i <= 6; i++) s.box(0.16, 0.16, 11.2, x + i * 0.86, 6.2, -1.6, "yogoch", 0x70452a);
  }
  throne(s, -6.2);
  for (const x of [-3.2, 3.2]) {
    s.cyl(0.05, 0.06, 3.6, x, 0, -6.6, null, TILLA, 8, 0.35, 0.35);
    s.box(1, 1.9, 0.05, x, 1.6, -6.6, "mato", QIZIL);
    s.box(1, 0.1, 0.07, x, 1.6, -6.6, null, TILLA, 0.4, 0.3);
    s.cyl(0.32, 0.2, 0.8, x * 1.5, 0, -5.2, null, 0xb08a4a, 10, 0.35, 0.35);
  }
  return s.mesh();
}

/** Taxt: pog'onali supa ustida zarhal o'rindiq, baland suyanchiq. */
function throne(s, z) {
  s.box(4.8, 0.25, 2.6, 0, 0, z, "yogoch", 0x6a3a24);
  s.box(3.8, 0.25, 1.9, 0, 0.25, z - 0.2, "yogoch", 0x8a4a2c);
  s.box(3.4, 0.03, 1.5, 0, 0.5, z - 0.2, "gilam", 0x8a1f1f);
  s.box(1.5, 0.45, 0.9, 0, 0.5, z - 0.4, null, TILLA, 0.35, 0.35);
  s.box(1.3, 0.12, 0.8, 0, 0.95, z - 0.36, "mato", QIZIL);
  s.arch(1.7, 1.6, 2.5, 0.18, 0, 0.5, z - 1.02, null, TILLA, 0.35);
  s.arch(1.2, 1.3, 1.95, 0.05, 0, 0.75, z - 0.85, "mato", 0x6a1420);
  for (const x of [-0.85, 0.85]) {
    s.box(0.18, 0.75, 0.9, x, 0.5, z - 0.4, null, TILLA, 0.35, 0.35);
    s.add(new THREE.SphereGeometry(0.14, 10, 8).translate(x, 1.33, z + 0.05), null, TILLA, 0.3, 0.4);
    s.add(new THREE.SphereGeometry(0.12, 10, 8).translate(x, 3.05, z - 0.93), null, TILLA, 0.3, 0.4);
  }
}

function tent() {
  const s = new Shape();
  s.add(new THREE.ConeGeometry(2.1, 2.5, 8, 1, true).translate(0, 1.55, 0), "mato", 0xcbb083);
  s.cyl(1.95, 2.0, 0.5, 0, 0, 0, "mato", 0xa8895c, 8);
  s.cyl(0.04, 0.04, 0.7, 0, 2.7, 0, "yogoch", YOGOCH, 6);
  s.arch(0.9, 0.8, 1.3, 0.05, 0, 0, 1.82, null, TOQ);
  return s.mesh();
}

function flag() {
  const s = new Shape();
  s.cyl(0.07, 0.1, 6.6, 0, 0, 0, "yogoch", YOGOCH, 8);
  s.box(0.05, 1.5, 1.7, 0, 4.8, 0.9, "mato", 0x1d6e74);
  s.box(0.06, 0.14, 1.7, 0, 4.75, 0.9, null, TILLA, 0.4, 0.3);
  s.box(0.07, 0.5, 0.5, 0, 5.3, 0.9, null, TILLA, 0.4, 0.3);
  s.add(new THREE.SphereGeometry(0.14, 10, 8).translate(0, 6.7, 0), null, TILLA, 0.3, 0.4);
  return s.mesh();
}

/** loadModels natijasiga qo'shiladigan modellar. */
export function cityModels() {
  return {
    sh_devor: wall(), sh_burj: tower(), sh_darvoza: gate(), sh_minora: minaret(), sh_madrasa: madrasa(),
    sh_gumbaz: mausoleum(), sh_saroy: palace(), sh_chodir: tent(), sh_bayroq: flag(),
  };
}
