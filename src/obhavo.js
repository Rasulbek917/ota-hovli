// Ob-havo va faslning ko'rinishi: yomg'ir, qor, tomchi halqalari, to'kilayotgan barg, chaqmoq,
// tuman, mo'ri tutuni va daraxtdagi mevalar. Mantiq fasl.js da.
import * as THREE from "three";
import { weather as U } from "./material.js";
import { advance, look, newHavo, WEATHER, yearT, curve } from "./fasl.js";
import { HOUSES } from "./houses.js";
import { saplingMesh } from "./tabiat.js";
import { height, HOME } from "./layout.js";

const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
const phone = matchMedia("(pointer: coarse)").matches;
const SPAN = 600, TEXELS = 1536; // tom niqobi: [-600, 600] metr

const CROP_H = [[0, 0.25], [0.5, 0.55], [1.2, 1], [2.2, 1], [2.45, 0.18], [3, 0.08], [3.9, 0.08], [4, 0.25]];
const CROP_TINT = [[0, 0.75, 1.12, 0.62], [1, 0.95, 1.05, 0.85], [1.6, 1.1, 1.02, 0.85], [2.4, 1.1, 0.95, 0.72], [3, 0.78, 0.68, 0.56], [3.9, 0.78, 0.68, 0.56], [4, 0.75, 1.12, 0.62]];

/** Xonalar va ayvonlar ustidagi shift balandligi: ostida yomg'ir ham, qor ham yo'q. */
function shelterMask(items) {
  const data = new Uint8Array(TEXELS * TEXELS), k = TEXELS / (SPAN * 2);
  const rect = (cx, cz, hw, hd, rot, top) => {
    const c = Math.cos(rot), s = Math.sin(rot), reach = Math.hypot(hw, hd);
    const value = Math.min(255, Math.round((top / 32) * 255));
    for (let j = Math.floor((cz - reach + SPAN) * k); j <= (cz + reach + SPAN) * k; j++)
      for (let i = Math.floor((cx - reach + SPAN) * k); i <= (cx + reach + SPAN) * k; i++) {
        const x = (i + 0.5) / k - SPAN - cx, z = (j + 0.5) / k - SPAN - cz;
        if (i < 0 || j < 0 || i >= TEXELS || j >= TEXELS || Math.abs(x * c - z * s) > hw || Math.abs(x * s + z * c) > hd) continue;
        data[j * TEXELS + i] = Math.max(data[j * TEXELS + i], value);
      }
  };
  for (const it of items) {
    if (it.name === "rasta") rect(it.x, it.z, 1.35, 0.95, it.rot, height(it.x, it.z) + 2.15); // rasta soyaboni
    const house = HOUSES[it.name];
    if (!house) continue;
    const c = Math.cos(it.rot), s = Math.sin(it.rot), size = it.scale ?? 1;
    for (const room of house.rooms) {
      const x = (room.x0 + room.x1) / 2, z = (room.z0 + room.z1) / 2;
      rect(it.x + (x * c + z * s) * size, it.z + (-x * s + z * c) * size, ((room.x1 - room.x0) / 2 + 0.1) * size, ((room.z1 - room.z0) / 2 + 0.1) * size, it.rot, height(it.x, it.z) + (room.y1 + 0.2) * size);
    }
  }
  rect(HOME.x, HOME.z, HOME.hw, HOME.hd, 0, 3.1);
  const texture = new THREE.DataTexture(data, TEXELS, TEXELS, THREE.RedFormat);
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  U.uShelter.value = texture;
  U.uShelterRect.value.set(-SPAN, -SPAN, 1 / (SPAN * 2));
  return (x, z) => {
    const i = Math.floor((x + SPAN) * k), j = Math.floor((z + SPAN) * k);
    return i < 0 || j < 0 || i >= TEXELS || j >= TEXELS ? 0 : (data[j * TEXELS + i] / 255) * 32;
  };
}

/** Kamera atrofida takrorlanadigan zarralar (yomg'ir, qor, barg): harakati to'liq GPU'da. */
function fallers({ count, box, vertices, material, points }) {
  const geometry = new THREE.BufferGeometry(), seed = new Float32Array(count * vertices * 3), tip = new Float32Array(count * vertices);
  for (let i = 0; i < count; i++) {
    const s = [Math.random(), Math.random(), Math.random()];
    for (let v = 0; v < vertices; v++) {
      seed.set(s, (i * vertices + v) * 3);
      tip[i * vertices + v] = v;
    }
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * vertices * 3), 3));
  geometry.setAttribute("seed", new THREE.BufferAttribute(seed, 3));
  geometry.setAttribute("tip", new THREE.BufferAttribute(tip, 1));
  const uniforms = {
    uEye: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3(0, -10, 0) }, uMove: { value: new THREE.Vector3() },
    uBox: { value: new THREE.Vector3(...box) }, uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 1 }, uScale: { value: 500 },
    uShelter: U.uShelter, uShelterRect: U.uShelterRect, uTime: U.uTime,
  };
  const shader = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, ...material });
  const object = points ? new THREE.Points(geometry, shader) : new THREE.LineSegments(geometry, shader);
  object.frustumCulled = false;
  object.visible = false;
  object.renderOrder = 5;
  return { object, uniforms, count, vertices, move: uniforms.uMove.value };
}

const PLACE = `
  uniform vec3 uEye, uDrift, uMove, uBox, uShelterRect;
  uniform sampler2D uShelter;
  uniform float uTime, uScale;
  attribute vec3 seed;
  attribute float tip;
  varying float vSeen;
  vec3 place(float low) {
    vec3 origin = uEye - uBox * 0.5 + vec3(0.0, low, 0.0);
    return mod(seed * uBox + uMove - origin, uBox) + origin;
  }
  float open(vec3 p) {
    float roof = texture2D(uShelter, (p.xz - uShelterRect.xy) * uShelterRect.z).r * 32.0;
    return step(max(roof, -0.05), p.y);
  }`;

const RAIN = {
  vertexShader: `${PLACE}
    uniform float uAlpha;
    void main() {
      vec3 p = place(3.0);
      vec3 along = normalize(uDrift);
      p -= along * tip * (0.35 + seed.x * 0.25);
      vSeen = open(p) * (1.0 - tip * 0.75);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vSeen;
    void main() { if (vSeen <= 0.01) discard; gl_FragColor = vec4(uColor, uAlpha * vSeen); }`,
};
const SNOW = {
  vertexShader: `${PLACE}
    void main() {
      vec3 p = place(3.0);
      p.x += sin(uTime * (0.7 + seed.x) + seed.z * 31.0) * 0.45;
      p.z += cos(uTime * (0.6 + seed.z) + seed.x * 23.0) * 0.45;
      vSeen = open(p);
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_PointSize = clamp((0.022 + seed.y * 0.03) * uScale / -mv.z, 1.0, 9.0);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vSeen;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      if (vSeen <= 0.01 || d > 0.5) discard;
      gl_FragColor = vec4(uColor, uAlpha * smoothstep(0.5, 0.15, d));
    }`,
};
const LEAF = {
  vertexShader: `${PLACE}
    varying float vPick; varying float vTurn;
    void main() {
      vec3 p = place(0.0);
      p.y = mod(seed.y * 6.5 + uMove.y, 6.5);
      p.x += sin(uTime * (0.9 + seed.x) + seed.z * 17.0) * 0.7;
      p.z += cos(uTime * (0.8 + seed.z) + seed.x * 13.0) * 0.7;
      vSeen = open(p);
      vPick = fract(seed.x * 7.0 + seed.z * 3.0);
      vTurn = uTime * (2.0 + seed.y * 3.0) + seed.x * 6.28;
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_PointSize = clamp(0.085 * uScale / -mv.z, 1.0, 14.0);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vSeen; varying float vPick; varying float vTurn;
    void main() {
      vec2 q = gl_PointCoord - 0.5;
      q = vec2(q.x * cos(vTurn) - q.y * sin(vTurn), q.x * sin(vTurn) + q.y * cos(vTurn));
      if (vSeen <= 0.01 || length(q * vec2(1.0, 2.1)) > 0.5) discard;
      vec3 colour = uColor.r > 0.99 && uColor.b > 0.8 ? uColor : mix(mix(vec3(0.75, 0.5, 0.04), vec3(0.6, 0.2, 0.02), step(0.55, vPick)), vec3(0.3, 0.16, 0.05), step(0.82, vPick));
      gl_FragColor = vec4(colour * (0.8 + 0.3 * cos(vTurn * 1.3)), uAlpha);
    }`,
};

function softDot() {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - 31.5, y - 31.5) / 31.5;
      data.set([255, 255, 255, 255 * Math.max(0, 1 - d) ** 1.6], (y * n + x) * 4);
    }
  const texture = new THREE.DataTexture(data, n, n);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export class Weather {
  /** hooks: thunder(uzoqlik_m), toast(matn) */
  constructor({ scene, map, life, trees, hooks = {} }) {
    Object.assign(this, { scene, life, hooks });
    this.roofAt = shelterMask(map.items);
    this.clock = 0;
    this.shown = null;
    life.havo ??= newHavo(yearT(life.day, life.time), life.time * 24);

    this.rain = fallers({ count: phone ? 1400 : 3600, box: [34, 16, 34], vertices: 2, material: RAIN });
    this.snow = fallers({ count: phone ? 1500 : 4200, box: [40, 16, 40], vertices: 1, points: true, material: SNOW });
    this.leaves = fallers({ count: phone ? 220 : 600, box: [46, 7, 46], vertices: 1, points: true, material: LEAF });
    scene.add(this.rain.object, this.snow.object, this.leaves.object);

    // tomchi urilgan joyda halqa
    this.splashes = new THREE.InstancedMesh(new THREE.RingGeometry(0.55, 1, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xcfe0ee, transparent: true, opacity: 0.4, depthWrite: false }), phone ? 60 : 160);
    this.splashes.frustumCulled = false;
    this.splashes.visible = false;
    this.drops = Array.from({ length: this.splashes.count }, () => ({ x: 0, y: -9, z: 0, age: Math.random() }));
    scene.add(this.splashes);

    // chaqmoq: siniq chiziq va yorqin chaqnash
    this.bolt = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(80 * 3), 3)),
      new THREE.LineBasicMaterial({ color: 0xeaf1ff, transparent: true, fog: false, depthWrite: false }));
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    scene.add(this.bolt);
    this.flash = 0;
    this.strikeIn = 6;
    this.pending = [];

    // mo'ri tutuni (sovuqda)
    this.chimneys = map.items.filter((i) => HOUSES[i.name]?.rooms.length && !["ombor", "choyxona"].includes(i.name)).map((i) => {
      const room = HOUSES[i.name].rooms[0], size = i.scale ?? 1;
      return { x: i.x + Math.cos(i.rot) * room.x0 * 0.6 * size, z: i.z - Math.sin(i.rot) * room.x0 * 0.6 * size, y: height(i.x, i.z) + (room.y1 + 1.15) * size, wait: Math.random() };
    });
    this.smoke = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softDot(), color: 0xb9bcc2, transparent: true, opacity: 0.34, depthWrite: false }), 90);
    this.smoke.frustumCulled = false;
    this.puffs = Array.from({ length: 90 }, () => ({ age: 9, life: 5, x: 0, y: -9, z: 0 }));
    this.puffAt = 0;
    scene.add(this.smoke);

    this.fruit = this.growFruit(trees ?? []);
    this.saplings = [];
  }

  /** Ko'chatlar: 16 o'yin kunida katta daraxtga aylanadi. */
  grow() {
    const list = this.life.kochat ?? [], m = new THREE.Matrix4(), now = this.life.day + this.life.time;
    while (this.saplings.length < list.length) {
      const mesh = saplingMesh(list[this.saplings.length].species);
      this.scene.add(mesh);
      this.saplings.push(mesh);
    }
    list.forEach((t, i) => {
      const s = 0.16 + 0.84 * clamp((now - t.day) / 16, 0, 1);
      m.makeScale(s, s, s).setPosition(t.x, height(t.x, t.z), t.z);
      this.saplings[i].setMatrixAt(0, m);
      this.saplings[i].instanceMatrix.needsUpdate = true;
    });
  }

  /** O'rik va tut daraxtlariga meva nuqtalari: yozda ko'rinadi, o'yinchi terishi mumkin. */
  growFruit(trees) {
    const own = trees.filter((t) => t.species === "urik" || t.species === "tut");
    const cells = new Map();
    for (const t of own) {
      const key = `${Math.floor(t.x / 56)},${Math.floor(t.z / 56)},${t.species}`;
      (cells.get(key) ?? cells.set(key, []).get(key)).push(t);
    }
    const ball = new THREE.IcosahedronGeometry(0.03, 0);
    const skins = { urik: new THREE.MeshLambertMaterial({ color: 0xf0901c, emissive: 0x3a1c00 }), tut: new THREE.MeshLambertMaterial({ color: 0x5c1a3c }) };
    const m = new THREE.Matrix4(), per = phone ? 24 : 60;
    const groups = [...cells.values()].map((list) => {
      const mesh = new THREE.InstancedMesh(ball, skins[list[0].species], list.length * per);
      let i = 0;
      for (const t of list) {
        const [cy, cr, ch] = t.species === "urik" ? [2.85, 1.95, 1.3] : [3.2, 2, 1.35];
        for (let k = 0; k < per; k++) {
          // tojning tashqi va pastki qismida: barg orasidan ko'rinsin
          const a = Math.random() * 6.283, r = cr * (0.35 + Math.random() * 0.45), dy = (Math.random() - 0.75) * ch * 1.1;
          m.makeTranslation(t.x + Math.cos(a) * r * t.s, height(t.x, t.z) + (cy + dy) * t.s, t.z + Math.sin(a) * r * t.s);
          mesh.setMatrixAt(i++, m);
        }
      }
      mesh.computeBoundingSphere();
      mesh.visible = false;
      this.scene.add(mesh);
      return { mesh, x: list.reduce((a, t) => a + t.x, 0) / list.length, z: list.reduce((a, t) => a + t.z, 0) / list.length };
    });
    this.fruitTrees = own;
    return groups;
  }

  /** Yaqindagi mevali daraxt (yoz fasli). */
  fruitAt(pos, reach = 2.6) {
    if (look("fruit", this.t ?? 0) < 0.5) return null;
    const near = (t) => Math.hypot(t.x - pos.x, t.z - pos.z) < reach;
    const grown = (t) => this.life.day + this.life.time - t.day >= 12;
    return this.fruitTrees.find(near) ?? (this.life.kochat ?? []).find((t) => near(t) && grown(t)) ?? null;
  }

  get sky() { return this.life.havo; }
  get info() { return WEATHER[this.sky.kind]; }
  /** Shu nuqtaga yomg'ir/qor tegadimi (tom ostida emasmi). */
  exposed(pos) { return pos.y + 1.6 > this.roofAt(pos.x, pos.z); }

  strike(focus) {
    const a = Math.random() * 6.283, d = 90 + Math.random() ** 1.6 * 700;
    const x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
    const p = this.bolt.geometry.attributes.position;
    let px = x, py = 190, pz = z, n = 0;
    const seg = (ax, ay, az, bx, by, bz) => { p.setXYZ(n++, ax, ay, az); p.setXYZ(n++, bx, by, bz); };
    for (let i = 0; i < 24 && n < 78; i++) {
      const nx = px + (Math.random() - 0.5) * 16, ny = py - 8, nz = pz + (Math.random() - 0.5) * 16;
      seg(px, py, pz, nx, ny, nz);
      if (i % 6 === 3) seg(nx, ny, nz, nx + (Math.random() - 0.5) * 40, ny - 22, nz + (Math.random() - 0.5) * 40);
      px = nx; py = ny; pz = nz;
    }
    for (; n < 80; n++) p.setXYZ(n, px, py, pz);
    p.needsUpdate = true;
    this.flashFor = 0;
    this.pending.push({ in: d / 340, distance: d }); // tovush yorug'likdan kech keladi
  }

  /** dt - haqiqiy soniya. focus - o'yinchi, indoors - tom ostidami. */
  update(dt, camera, focus, indoors = false) {
    const life = this.life, sky = advance(this.sky, life.day, life.time);
    this.clock += dt;
    this.indoors = indoors;
    const t = (this.t = yearT(life.day, life.time));
    U.uTime.value = this.clock % 1000;
    this.season(t, sky);
    this.grow();

    const eye = camera.position, scale = (innerHeight * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const wx = Math.sin(sky.dir) * sky.wind, wz = Math.cos(sky.dir) * sky.wind;
    const falls = (part, amount, vx, vy, vz, alpha) => {
      part.object.visible = amount > 0.03;
      if (!part.object.visible) return;
      const u = part.uniforms;
      u.uEye.value.copy(eye);
      u.uScale.value = scale;
      u.uDrift.value.set(vx, vy, vz);
      part.move.x = (part.move.x + vx * dt) % u.uBox.value.x;
      part.move.y = (part.move.y + vy * dt) % (u.uBox.value.y * 100);
      part.move.z = (part.move.z + vz * dt) % u.uBox.value.z;
      u.uAlpha.value = alpha;
      part.object.geometry.setDrawRange(0, Math.floor(part.count * Math.min(1, amount)) * part.vertices);
    };
    const rain = sky.temp > 0.5 ? sky.rain : 0;
    const lit = 0.25 + 0.75 * (this.daylight ?? 1);
    falls(this.rain, rain, wx * 9, -15, wz * 9, 0.28 + rain * 0.3);
    this.rain.uniforms.uColor.value.setRGB(0.72 * lit, 0.8 * lit, 0.9 * lit);
    falls(this.snow, sky.snow, wx * 7, -1.5 - sky.wind, wz * 7, 0.95);
    this.snow.uniforms.uColor.value.setScalar(0.35 + 0.65 * lit);
    const petals = look("blossom", t) * 0.4, leaves = Math.max(look("falling", t), petals) * (0.45 + sky.wind);
    falls(this.leaves, leaves, wx * 4, -0.55 - sky.wind * 0.5, wz * 4, 0.95);
    this.leaves.uniforms.uColor.value.setRGB(...(petals > look("falling", t) ? [1, 0.86, 0.9] : [0.7, 0.45, 0.05]));

    this.splash(dt, focus, rain);
    this.lightning(dt, focus, rain);
    this.chimney(dt, camera, focus, wx, wz);
    for (const g of this.fruit) g.mesh.visible = look("fruit", t) > 0.5 && Math.hypot(g.x - eye.x, g.z - eye.z) < 75;
    if (this.shown !== sky.kind) {
      if (this.shown !== null) this.hooks.toast?.(`${this.info.icon} ${this.info.name}`);
      this.shown = sky.kind;
    }
  }

  /** Fasl va yer holati barcha materiallarga uzatiladi. */
  season(t, sky) {
    U.uLeaf.value = look("leaf", t);
    U.uYellow.value = look("yellow", t);
    U.uBlossom.value = look("blossom", t);
    U.uGreen.value = clamp(look("green", t) + sky.wet * 0.15, 0, 1);
    U.uTall.value = look("tall", t);
    U.uCropH.value = curve(CROP_H, t);
    U.uCropTint.value.setRGB(curve(CROP_TINT.map((r) => [r[0], r[1]]), t), curve(CROP_TINT.map((r) => [r[0], r[2]]), t), curve(CROP_TINT.map((r) => [r[0], r[3]]), t));
    U.uSnow.value = sky.cover;
    U.uWet.value = sky.wet * (1 - smooth(sky.cover, 0.2, 0.6) * 0.7);
    U.uRain.value = sky.temp > 0.5 ? sky.rain : 0;
    U.uWind.value = sky.wind;
    U.uIce.value = smooth(-sky.temp, 1, 6);
  }

  splash(dt, focus, rain) {
    this.splashes.visible = rain > 0.04;
    if (!this.splashes.visible) return;
    const m = new THREE.Matrix4(), live = Math.floor(this.drops.length * Math.min(1, rain));
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      d.age += dt * 3.2;
      if (d.age >= 1) {
        d.age = Math.random() * 0.3;
        const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 14;
        d.x = focus.x + Math.cos(a) * r;
        d.z = focus.z + Math.sin(a) * r;
        const roof = this.roofAt(d.x, d.z);
        d.y = roof > 0 ? -9 : height(d.x, d.z) + 0.035;
      }
      const s = i < live ? 0.02 + d.age * 0.09 : 0;
      m.makeScale(s, 1, s).setPosition(d.x, d.y, d.z);
      this.splashes.setMatrixAt(i, m);
    }
    this.splashes.instanceMatrix.needsUpdate = true;
  }

  lightning(dt, focus, rain) {
    if (this.info.thunder && rain > 0.6) {
      if ((this.strikeIn -= dt) <= 0) {
        this.strikeIn = 5 + Math.random() * 16;
        this.strike(focus);
      }
    }
    this.flash = 0;
    if (this.flashFor !== undefined) {
      this.flashFor += dt;
      const f = this.flashFor;
      this.flash = f < 0.09 ? 1 : f < 0.16 ? 0.15 : f < 0.26 ? 0.75 : Math.max(0, 0.5 - (f - 0.26) * 2);
      if (f > 0.55) this.flashFor = undefined;
    }
    this.bolt.visible = this.flashFor !== undefined && this.flashFor < 0.28;
    for (const p of this.pending.splice(0)) {
      if ((p.in -= dt) > 0) this.pending.push(p);
      else this.hooks.thunder?.(p.distance);
    }
  }

  chimney(dt, camera, focus, wx, wz) {
    const cold = this.sky.temp < 9;
    if ((this.smokeScan = (this.smokeScan ?? 0) - dt) <= 0) {
      this.smokeScan = 1.5;
      this.near = cold ? this.chimneys.filter((c) => Math.hypot(c.x - focus.x, c.z - focus.z) < 65).slice(0, 12) : [];
    }
    for (const c of this.near ?? []) {
      if ((c.wait -= dt) > 0) continue;
      c.wait = 0.55 + Math.random() * 0.3;
      Object.assign(this.puffs[this.puffAt++ % this.puffs.length], { age: 0, x: c.x, y: c.y, z: c.z, life: 4.5 + Math.random() });
    }
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3();
    let alive = false;
    this.puffs.forEach((q, i) => {
      let size = 0;
      if (q.age < q.life) {
        alive = true;
        q.age += dt;
        q.x += (wx * 3.2 + 0.08) * dt;
        q.z += wz * 3.2 * dt;
        q.y += Math.max(0.15, 0.75 - this.sky.wind * 0.6) * dt;
        size = (0.25 + q.age * 0.33) * Math.min(1, (q.life - q.age) * 1.2);
      }
      m.compose(p.set(q.x, q.y, q.z), camera.quaternion, s.setScalar(Math.max(0, size)));
      this.smoke.setMatrixAt(i, m);
    });
    this.smoke.visible = alive;
    this.smoke.instanceMatrix.needsUpdate = true;
    this.smoke.material.color.setScalar(0.3 + 0.45 * (this.daylight ?? 1));
  }

  /** light() dan keyin: bulut, tuman, yomg'ir va chaqnash yorug'likni o'zgartiradi. */
  tint(scene, sun, hemi, daylight) {
    const sky = this.sky;
    this.daylight = daylight;
    const cloud = sky.cloud, fog = sky.fog, dust = sky.temp > 24 ? smooth(sky.wind, 0.45, 1) : 0;
    sun.intensity *= 1 - 0.83 * cloud - 0.1 * dust;
    hemi.intensity *= 1 - 0.2 * cloud * (1 - sky.cover * 0.8);
    const grey = new THREE.Color(sky.snow > 0.1 || sky.cover > 0.4 ? 0xbfc7d2 : 0x8b97a5).multiplyScalar(0.12 + 0.88 * daylight);
    if (sky.rain > 0.5) grey.multiplyScalar(1 - (sky.rain - 0.5) * 0.45);
    scene.background.lerp(grey, cloud * 0.85);
    if (dust > 0) scene.background.lerp(new THREE.Color(0xc9a875).multiplyScalar(0.15 + 0.85 * daylight), dust * 0.7);
    // tuman, yomg'ir pardasi, qor va chang ko'rish masofasini qisqartiradi
    let near = 150, far = 1450;
    const veil = (k, n, f) => { near = Math.min(near, lerp(150, n, k)); far = Math.min(far, 1450 * Math.pow(f / 1450, k)); };
    veil(fog, 2, 62);
    veil(sky.rain, 40, 380);
    veil(sky.snow, 20, 230);
    veil(dust, 30, 320);
    if (this.flash > 0) {
      scene.background.lerp(new THREE.Color(0xdfe8ff), this.flash * 0.75);
      hemi.intensity += this.flash * 5;
    }
    scene.fog.near = near;
    scene.fog.far = far;
    scene.fog.color.copy(scene.background);
    U.uSky.value.copy(scene.background);
    if (U.uCloud) { U.uCloud.value = cloud; U.uDark.value = Math.max(0, cloud - 0.6) * 2 * (sky.snow > 0.1 ? 0.2 : 1); }
  }
}
