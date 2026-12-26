// Qahramon, ot va hovlidagi hayvonlar harakati.
import * as THREE from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { clay } from "./world.js";
import { clothFor, paint } from "./material.js";
import { height } from "./layout.js";
import { rig as rigLegs } from "./legs.js";

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/** Ketmon, belkurak va panshaxa dastasining zarb paytidagi qiyaligi: gavda harakati bilan bir ritmda. t: 0..1 */
export function swing(id, t) {
  const top = id === "ketmon" ? -2.7 : -1.8, lerp = THREE.MathUtils.lerp;
  return t < 0.4 ? lerp(-0.3, top, t / 0.4) : t < 0.63 ? lerp(top, -0.6, (t - 0.4) / 0.23) : lerp(-0.6, -0.3, (t - 0.63) / 0.37);
}

/** Suyakli modelni tayyorlaydi. pose() model oqlari boyicha buradi: x - oldinga/orqaga. */
function rig(model, shade, cull = false) {
  let female = false;
  model.traverse((node) => { female ||= !!node.geometry?.userData.female; });
  const material = clay(0xffffff, { cloth: clothFor(shade, female) });
  const bones = {};
  model.updateMatrixWorld(true);
  model.traverse((node) => {
    if (node.isMesh) {
      if (!node.userData.keep) node.material = material; // jangchilarning o'z teksturali materiali qoladi
      node.castShadow = true;
      node.receiveShadow = true;
      // kadrdan tashqaridagi personajlar chizilmaydi (suyak harakati uchun keng zaxira bilan)
      node.frustumCulled = cull;
      if (cull && node.isSkinnedMesh) node.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2.8);
    }
    if (node.isBone) {
      const parent = node.parent.getWorldQuaternion(new THREE.Quaternion());
      bones[node.name] = { node, rest: node.quaternion.clone(), restPos: node.position.clone(), parent, inv: parent.clone().invert() };
    }
  });
  const qx = new THREE.Quaternion(), qy = new THREE.Quaternion(), qz = new THREE.Quaternion();
  const pose = (name, x = 0, y = 0, z = 0) => {
    const b = bones[name];
    qy.setFromAxisAngle(Y, y).multiply(qz.setFromAxisAngle(Z, z)).multiply(qx.setFromAxisAngle(X, x));
    b.node.quaternion.copy(b.inv).multiply(qy).multiply(b.parent).multiply(b.rest);
  };
  return { bones, pose, long: female }; // long: uzun ko'ylak - qadam kalta bo'ladi
}

const fadeTo = new THREE.Quaternion(), fadeLean = new THREE.Quaternion(), fadeTo3 = new THREE.Vector3();
// piyolani og'izga olib borish: o'ng yelka va tirsak burchaklari (o'yinda o'lchab tanlangan)
const SIP = { upperarmR: [-1.3, 0.5, -0.3], forearmR: [-1.9, 0.5] };
const ease = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
// qarsakda kaftlar uchrashadigan burchaklar [yelka x, y, z, tirsak x, y]: chap qo'l uchun (o'ngi ko'zgu)
const CLAP = [-0.52, -0.43, 0.3, -1.5, -0.7];

export class Hero {
  constructor(model, shade = 0x5e5e5e, cull = false) {
    this.root = new THREE.Group();
    this.root.rotation.order = "YXZ";
    this.model = model;
    this.root.add(model);
    this.rig = rig(model, shade, cull);
    // oyoq uzunligi: qadam shunga mos tashlanadi, ot ustida esa son suyagi egarga qoyiladi
    model.updateMatrixWorld(true);
    this.hipHeight = this.rig.bones.hips.node.getWorldPosition(new THREE.Vector3()).y || 0.95;
    const joint = (name) => this.rig.bones[name].node.getWorldPosition(new THREE.Vector3());
    this.thighLength = joint("thighL").distanceTo(joint("shinL"));
    this.shinLength = joint("shinL").distanceTo(joint("footL"));
    this.phase = 0;
    this.blend = 0;
    this.time = 0;
  }

  /** Bosh kiyim: bosh suyagiga biriktiriladi. */
  wear(source) {
    this.hat?.removeFromParent();
    this.hat = null;
    if (!source) return;
    // suyaklar tinch holatda bolishi shart
    for (const b of Object.values(this.rig.bones)) { b.node.quaternion.copy(b.rest); b.node.position.copy(b.restPos); }
    const hat = new THREE.Mesh(source.geometry, clay());
    hat.castShadow = true;
    source.updateWorldMatrix(true, false);
    hat.applyMatrix4(source.matrixWorld);
    hat.position.y -= 0.016; // bosh kiyim peshonaga tegib tursin
    // bosh yashirilgan (odam ko'zi bilan qarash) paytda ham kiyim to'g'ri o'tiradi
    const head = this.rig.bones.head.node, size = head.scale.x;
    head.scale.setScalar(1);
    this.root.updateWorldMatrix(true, true);
    hat.applyMatrix4(this.model.matrixWorld);
    head.attach(hat);
    head.scale.setScalar(size);
    this.hat = hat;
  }

  hand(out) {
    this.root.updateWorldMatrix(true, true);
    return this.rig.bones.handR.node.getWorldPosition(out);
  }

  /**
   * Holat almashsa (turish, o'tirish, ishga tushish) oldingi ko'rinish eslab qolinadi va undan silliq o'tiladi.
   * Yangi holatni yozishdan oldin chaqiriladi.
   */
  enter(mode) {
    if (mode === this.mode) return;
    const was = this.mode;
    this.mode = mode;
    if (mode !== "sit" && this.props) this.holds(null);
    if (was === undefined) return;
    const bones = this.rig.bones, from = this.from ??= new Map();
    for (const name in bones) (from.get(name) ?? from.set(name, new THREE.Quaternion()).get(name)).copy(bones[name].node.quaternion);
    (this.fromHips ??= new THREE.Vector3()).copy(bones.hips.node.position);
    (this.fromModel ??= new THREE.Vector3()).copy(this.model.position);
    this.fromTilt = this.model.rotation.x;
    this.was = was;
    // o'tirib-turish sekinroq, zarba va boshqa ish harakatlari deyarli darhol
    this.fadeTime = was === "sit" || mode === "sit" ? 0.55 : mode === "musht" || mode === "tepki" || mode === "zarba" || mode === "tipir" || mode === "chopish" ? 0.08 : 0.22;
    this.since = performance.now();
  }

  /** Yangi holat yozilgach: eski ko'rinish bilan aralashtiradi. */
  settle() {
    if (!this.since) return;
    const t = (performance.now() - this.since) / 1000 / this.fadeTime;
    if (t >= 1) { this.since = 0; return; }
    const k = t * t * (3 - 2 * t), bones = this.rig.bones;
    for (const name in bones) {
      const q = bones[name].node.quaternion;
      fadeTo.copy(q);
      q.copy(this.from.get(name)).slerp(fadeTo, k);
    }
    bones.hips.node.position.lerpVectors(this.fromHips, fadeTo3.copy(bones.hips.node.position), k);
    this.model.position.lerpVectors(this.fromModel, fadeTo3.copy(this.model.position), k);
    this.model.rotation.x = THREE.MathUtils.lerp(this.fromTilt, this.model.rotation.x, k);
    if (this.was === "sit") {
      // o'rindan turayotganda gavda oldinga engashadi
      const lean = Math.sin(Math.PI * k) * 0.42, spine = bones.spine;
      spine.node.quaternion.premultiply(fadeTo.copy(spine.inv).multiply(fadeLean.setFromAxisAngle(X, lean)).multiply(spine.parent));
    }
  }

  /** Barcha suyaklar uchun burchaklar: [x, y, z]. Berilmaganlari tinch. */
  apply(angles, drop = 0) {
    const { pose, bones } = this.rig;
    for (const name in bones) {
      const a = angles[name];
      if (a) pose(name, a[0] ?? 0, a[1] ?? 0, a[2] ?? 0);
      else pose(name);
    }
    bones.hips.node.position.copy(bones.hips.restPos);
    bones.hips.node.position.y -= drop;
    this.model.rotation.x = 0;
    this.model.position.set(0, 0, 0);
  }

  /** Otirish: yerda chordana (ground=true) yoki stul/karavot chetida. */
  sit(dt, ground, k, dining = false) {
    this.time += dt;
    if (k === undefined) {
      // o'tirib turganlar (o'yin ochilganda) darhol o'tiradi, yurib kelganlar asta cho'kadi
      if (this.mode !== "sit") this.sat = this.mode === undefined ? 1 : 0;
      this.sat = Math.min(1, (this.sat ?? 1) + dt * 1.15);
      k = THREE.MathUtils.smoothstep(this.sat, 0, 1);
    }
    this.enter("sit");
    const b = Math.sin(this.time * 1.6) * 0.015;
    const angles = { spine: [0.06 + b], chest: [b], head: [-0.03, Math.sin(this.time * 0.4) * 0.25] };
    for (const [side, o] of [["L", 1], ["R", -1]]) {
      angles["thigh" + side] = ground ? [-1.45, o * 0.85] : [-1.5, o * 0.1];
      angles["shin" + side] = ground ? [1.1, o * 0.85, -o * 1.5] : [1.5];
      angles["foot" + side] = [ground ? 0.4 : 0];
      angles["upperarm" + side] = [-0.35, 0, o * 0.1];
      angles["forearm" + side] = [-0.85, -o * 0.15];
    }
    // k: 0 = tik turibdi, 1 = otirgan
    if (k < 1) {
      for (const a of Object.values(angles)) for (let i = 0; i < a.length; i++) a[i] *= k;
      angles.spine[0] += Math.sin(Math.PI * k) * 0.5; // otirayotib oldinga engashadi
    }
    const food = dining && k > 0.98 ? this.dine(angles) : null;
    this.apply(angles, (ground ? 0.82 : 0.92) * k);
    this.settle();
    this.holds(food);
  }

  /** Dasturxonda: navbat bilan piyoladan ho'playdi va non tishlaydi. Qaytaradi: qo'lda nima bor. */
  dine(angles) {
    const t = this.time + (this.seed ??= Math.random() * 100), p = t % 6.5;
    const food = Math.floor(t / 6.5) % 2 ? "non" : "choy";
    const lift = ease(p, 0.3, 1.2) - ease(p, 2.4, 3.3);
    for (const name in SIP) angles[name] = SIP[name].map((to, i) => THREE.MathUtils.lerp(angles[name][i] ?? 0, to, lift));
    angles.head = [angles.head[0] - (food === "choy" ? 0.16 : -0.05) * lift * ease(p, 1.1, 1.6), (angles.head[1] ?? 0) * (1 - lift)];
    this.sipping = lift > 0.97;
    return p < 3.6 ? food : null;
  }

  /** O'ng qo'ldagi piyola yoki non bo'lagi: har doim tik turadi. */
  holds(food) {
    if (!food && !this.props) return;
    const props = (this.props ??= {});
    if (food && !props[food]) props[food] = this.grip(food);
    for (const name in props) props[name].visible = name === food;
    if (!food) { this.sipping = false; return; }
    const hand = this.rig.bones.handR.node;
    hand.updateWorldMatrix(true, false);
    hand.getWorldQuaternion(fadeTo).invert();
    props[food].quaternion.copy(fadeTo);
  }

  grip(food) {
    const tea = food === "choy";
    const geometry = tea ? new THREE.CylinderGeometry(0.04, 0.024, 0.036, 12) : new THREE.CylinderGeometry(0.062, 0.056, 0.024, 12);
    const mesh = new THREE.Mesh(paint(geometry, null, tea ? 0xe6e8ee : 0xc7863a, tea ? 0.25 : 0.8), clay());
    const hand = this.rig.bones.handR.node, at = new THREE.Vector3();
    // tinch holatdagi qo'l bo'yicha barmoqlar uchiga joylanadi (keyin suyak bilan yuradi)
    const bones = this.rig.bones;
    const saved = Object.values(bones).map((b) => b.node.quaternion.clone());
    for (const b of Object.values(bones)) b.node.quaternion.copy(b.rest);
    hand.updateWorldMatrix(true, false);
    hand.getWorldPosition(at);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()));
    at.addScaledVector(down, 0.085);
    hand.worldToLocal(at);
    mesh.position.copy(at);
    mesh.scale.setScalar(1 / hand.getWorldScale(new THREE.Vector3()).x);
    hand.add(mesh);
    Object.values(bones).forEach((b, i) => b.node.quaternion.copy(saved[i]));
    return mesh;
  }

  /** Chalqancha yotish. */
  lie(dt, k = 1, fight = 0) {
    this.time += dt;
    this.enter("lie");
    const b = Math.sin(this.time * 1.2) * 0.02;
    // fight: tutilgan odam tipirchilaydi - oyoq tepadi, qo'l siltaydi, boshini buradi
    const s = Math.sin(this.time * 9) * fight, c = Math.sin(this.time * 6.3 + 1) * fight;
    const kickL = Math.max(0, s), kickR = Math.max(0, -s);
    this.apply({
      chest: [b, c * 0.3], spine: [0, c * 0.2], head: [0.05 + Math.abs(c) * 0.2, s * 0.6],
      upperarmL: [-Math.abs(c) * 0.9, 0, 0.12 * k + kickR * 0.6], upperarmR: [-Math.abs(s) * 0.9, 0, -0.12 * k - kickL * 0.6],
      forearmL: [-kickL], forearmR: [-kickR],
      thighL: [-kickL * 0.9, 0, 0.04], thighR: [-kickR * 0.9, 0, -0.04], shinL: [kickL * 1.3], shinR: [kickR * 1.3],
    });
    this.model.rotation.x = (-Math.PI / 2) * k;
    this.model.position.set(0, 0.16 * k, 0.9 * k);
    this.settle();
  }

  /** O'roq o'rish: cho'kkalab o'tirib, chap qo'l bilan poyani tutib, o'ng qo'l bilan tortadi. k: 0 tik, 1 o'tirgan. */
  squat(t, k = 1) {
    this.enter("cho'kkalash");
    const sway = -Math.cos(t * Math.PI * 2);
    const a = {
      spine: [0.55], chest: [0.2, sway * 0.22], head: [-0.3],
      upperarmR: [-0.75, sway * 0.65, -0.15], forearmR: [-0.35],
      upperarmL: [-1.0, 0.22 - sway * 0.08, 0.1], forearmL: [-0.45],
    };
    let drop = 0;
    for (const [side, thigh, shin] of [["L", -1.65, 2.35], ["R", -1.3, 2.3]]) {
      a["thigh" + side] = [thigh];
      a["shin" + side] = [shin];
      a["foot" + side] = [-(thigh + shin)]; // oyoq kafti yerda tekis turadi
      drop += (this.thighLength + this.shinLength - this.thighLength * Math.cos(thigh * k) - this.shinLength * Math.cos((shin + thigh) * k)) / 2;
    }
    for (const angles of Object.values(a)) for (let i = 0; i < angles.length; i++) angles[i] *= k;
    this.apply(a, drop);
    this.settle();
  }

  /** Yoqasidan tutilgan odam tik turib tortishadi: gavdasini buradi, qo'llarini siltaydi, oyog'i bilan tipirchilaydi. */
  tipir(t) {
    this.enter("tipir");
    const s = Math.sin(t * Math.PI * 2 * 1.7), c = Math.sin(t * Math.PI * 2 * 2.9 + 1);
    this.apply({
      spine: [0.18 + c * 0.12, s * 0.45], chest: [0.05, s * 0.3], head: [0.15, -s * 0.5],
      upperarmR: [0.35 + c * 0.5, 0, -0.35 - Math.abs(s) * 0.4], forearmR: [-0.7 - c * 0.4],
      upperarmL: [0.35 - c * 0.5, 0, 0.35 + Math.abs(c) * 0.4], forearmL: [-0.7 + c * 0.4],
      thighR: [-Math.max(0, s) * 0.7], shinR: [Math.max(0, s) * 1.1], thighL: [-Math.max(0, -s) * 0.7], shinL: [Math.max(0, -s) * 1.1],
    });
    this.settle();
  }

  /** Asbob bilan ish harakati. t: 0..1 */
  work(kind, t, k = 1) {
    if (kind === "oroq") return this.squat(t, k);
    if (kind === "tipir") return this.tipir(t);
    this.enter(kind);
    const ease = (a, b) => THREE.MathUtils.smoothstep(t, a, b);
    const lift = ease(0, 0.4) - ease(0.42, 0.66), bend = ease(0.42, 0.66) - ease(0.75, 1);
    const sway = -Math.cos(t * Math.PI * 2);
    const a = {};
    const legs = (k) => {
      a.thighL = [-0.35 * k]; a.shinL = [0.4 * k]; a.thighR = [0.05 * k]; a.shinR = [0.25 * k];
    };
    if (kind === "ketmon" || kind === "belkurak" || kind === "panshaxa") {
      const high = kind === "ketmon" ? 1 : 0.55;
      a.spine = [0.18 - lift * 0.22 * high + bend * 0.45];
      a.chest = [bend * 0.15];
      for (const [side, o] of [["L", 1], ["R", -1]]) {
        a["upperarm" + side] = [-0.6 - lift * 1.6 * high, 0, -o * 0.12];
        a["forearm" + side] = [-0.6 - lift * 0.6, -o * 0.2];
      }
      legs(0.4 + bend * 0.6);
    } else if (kind === "bolta") {
      // bolta: gavda o'ngga buriladi, keyin ikki qo'llab uriladi
      const back = ease(0, 0.42) - ease(0.45, 0.62), out = ease(0.45, 0.62) - ease(0.75, 1);
      a.spine = [0.14 + out * 0.22, -back * 0.55 + out * 0.4];
      a.chest = [0.05, -back * 0.35 + out * 0.3];
      a.upperarmR = [-1.0 - back * 0.45, 0, -0.3 - back * 0.45];
      a.forearmR = [-0.6 - back * 0.6 + out * 0.3];
      a.upperarmL = [-1.05 - back * 0.2, -0.3, -0.15 - back * 0.35];
      a.forearmL = [-0.75 - back * 0.4 + out * 0.3, -0.35];
      legs(0.55);
    } else if (kind === "supur") {
      // supurgi bilan: engashib, qo'llarni yonma-yon yurgizadi
      const k = Math.sin(t * Math.PI * 2);
      a.spine = [0.42, k * 0.22];
      a.chest = [0.12, k * 0.18];
      a.head = [-0.2, -k * 0.1];
      a.upperarmR = [-0.75, k * 0.35, -0.12];
      a.forearmR = [-0.35];
      a.upperarmL = [-0.95, k * 0.3 - 0.25, 0.05];
      a.forearmL = [-0.6, -0.35];
      legs(0.45);
    } else if (kind === "uzat") {
      // pul yoki molni qo'ldan qo'lga uzatish
      const k = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
      a.spine = [0.14 * k];
      a.head = [0.08 * k];
      a.upperarmR = [-1.2 * k, 0, -0.06];
      a.forearmR = [-0.3 * k];
      a.upperarmL = [-0.35 * k, 0, 0.08];
      a.forearmL = [-0.6 * k, -0.2];
      legs(0.15 * k);
    } else if (kind === "miltiq") {
      // miltiqni yelkaga tirab nishonga olish, otganda orqaga silkinish
      const aim = ease(0, 0.3) - ease(0.86, 1), kick = ease(0.6, 0.64) - ease(0.68, 0.84);
      a.spine = [0.04 - kick * 0.14, -0.22 * aim];
      a.chest = [-kick * 0.08, -0.16 * aim];
      a.head = [0.06 * aim, 0.3 * aim];
      a.upperarmR = [-1.15 * aim, 0, -0.45 * aim];
      a.forearmR = [-1.35 * aim - kick * 0.2];
      a.upperarmL = [-1.45 * aim, -0.25 * aim, -0.28 * aim];
      a.forearmL = [-0.3 * aim, -0.35 * aim];
      legs(0.35);
    } else if (kind === "chalgi") {
      a.spine = [0.3, sway * 0.3];
      a.chest = [0.1, sway * 0.55];
      a.upperarmR = [-0.6, 0, -0.1];
      a.forearmR = [-0.5];
      a.upperarmL = [-0.9, -0.2, -0.25];
      a.forearmL = [-0.7, -0.4];
      legs(0.6);
    } else if (kind === "musht") {
      // o'ng qo'l orqaga tortiladi, keyin oldinga uriladi
      const back = ease(0, 0.3) - ease(0.3, 0.5), out = ease(0.3, 0.5) - ease(0.65, 1);
      a.spine = [0.08 + out * 0.2, back * 0.35 - out * 0.45];
      a.chest = [0, back * 0.2 - out * 0.25];
      a.upperarmR = [-0.5 + back * 0.5 - out * 1.05, 0, -0.15];
      a.forearmR = [-1.7 + out * 1.6];
      a.upperarmL = [-0.7, 0, 0.2];
      a.forearmL = [-1.7, -0.3];
      legs(0.5);
    } else if (kind === "chopish") {
      // qilich: o'ng qo'l yelka orqasiga ko'tariladi, keyin qiya chopib tushadi; chap qo'ldagi qalqon oldinda
      const back = ease(0, 0.4) - ease(0.4, 0.6), out = ease(0.4, 0.6) - ease(0.74, 1);
      a.spine = [0.05 + out * 0.28, back * 0.45 - out * 0.55];
      a.chest = [0, back * 0.25 - out * 0.3];
      a.head = [0, -back * 0.3 + out * 0.3];
      a.upperarmR = [-0.4 - back * 2.1 - out * 1.0, 0, -0.25 - back * 0.4 + out * 0.45];
      a.forearmR = [-0.8 - back * 0.9 + out * 0.6];
      a.upperarmL = [-0.75, 0, 0.18];
      a.forearmL = [-1.25, -0.4];
      legs(0.7);
    } else if (kind === "qalqon") {
      // himoya turishi: qalqon ko'krak oldida, qilich tayyor
      a.spine = [0.14, -0.12];
      a.upperarmL = [-1.15, -0.25, 0.1];
      a.forearmL = [-1.25, -0.6];
      a.upperarmR = [-0.35, 0, -0.25];
      a.forearmR = [-1.0];
      legs(0.55);
    } else if (kind === "hayrat") {
      // og'zi ochilib qolgan: qo'llari yuzida, sal orqaga tislangan
      a.spine = [-0.1];
      a.head = [-0.14];
      a.upperarmR = [-0.75, 0, -0.1];
      a.upperarmL = [-0.75, 0, 0.1];
      a.forearmR = [-2.0];
      a.forearmL = [-2.0];
    } else if (kind === "tepki") {
      // o'ng oyoq tizzadan bukilib ko'tariladi, keyin oldinga tepadi
      const back = ease(0, 0.3) - ease(0.3, 0.5), out = ease(0.3, 0.5) - ease(0.65, 1);
      a.spine = [-out * 0.2 + back * 0.1];
      a.upperarmR = [out * 0.4, 0, -0.15 - out * 0.45];
      a.upperarmL = [-out * 0.6, 0, 0.15 + out * 0.3];
      a.forearmR = [-0.6];
      a.forearmL = [-0.6];
      a.thighR = [-back * 0.7 - out * 1.35];
      a.shinR = [back * 1.5 + out * 0.15];
      a.footR = [-out * 0.3];
      a.thighL = [-0.05];
      a.shinL = [0.1];
    } else if (kind === "taslim") {
      // qo'llar yuqorida
      a.upperarmR = [-2.7, 0, -0.3];
      a.upperarmL = [-2.7, 0, 0.3];
      a.forearmR = [-0.45];
      a.forearmL = [-0.45];
      a.head = [0.2];
      a.spine = [0.05];
    } else if (kind === "zarba") {
      // zarbadan gandiraklash: gavda orqaga, qo'llar muvozanat uchun yoyiladi, bir oyoq orqaga
      const k = Math.sin(Math.min(1, t) * Math.PI);
      a.spine = [-0.4 * k, 0.15 * k];
      a.head = [-0.3 * k];
      a.upperarmR = [-0.5 * k, 0, -0.9 * k];
      a.upperarmL = [-0.3 * k, 0, 0.75 * k];
      a.forearmR = [-0.6 * k];
      a.forearmL = [-0.5 * k];
      a.thighR = [0.45 * k]; a.shinR = [0.35 * k]; a.thighL = [-0.2 * k]; a.shinL = [0.3 * k];
    } else if (kind === "jahl") {
      // jahl bilan qo'l siltab gapirish
      const k = Math.sin(t * Math.PI * 2);
      a.spine = [0.1];
      a.head = [0.05, k * 0.08];
      a.upperarmR = [-1.0 - k * 0.45, 0, -0.3];
      a.forearmR = [-1.1 + k * 0.5];
      a.upperarmL = [-0.35, 0, 0.4];
      a.forearmL = [-1.5, -0.6];
      legs(0.15);
    } else if (kind === "raqs") {
      // Lazgi uslubi (t: 16 zarblik davr): zarbga tizza bukiladi, qo'llar navbat bilan ko'tariladi,
      // bilaklar aylanadi, davrning ikkinchi yarmida yelkalar qaltiraydi
      const beat = t * 16, hop = Math.abs(Math.sin(Math.PI * beat)), sway = Math.sin((Math.PI * beat) / 2);
      const shake = beat % 8 >= 4 ? Math.sin(beat * Math.PI * 4) : 0;
      a.spine = [0.02, sway * 0.18, sway * 0.09];
      a.chest = [-0.06, 0, shake * 0.11];
      a.head = [-0.06, sway * 0.22, -sway * 0.15];
      for (const [side, o] of [["R", -1], ["L", 1]]) {
        const up = THREE.MathUtils.clamp(0.5 + 0.6 * sway * o, 0, 1); // bir qo'l tepada, ikkinchisi yonda
        a["upperarm" + side] = [-0.3 - up * 0.45, 0, o * (1.1 + up * 0.75 + shake * 0.08)];
        a["forearm" + side] = [-0.55 - up * 0.4 - hop * 0.2, -o * 0.3, o * up * 0.55];
        a["hand" + side] = [-0.25 + 0.35 * Math.sin(beat * Math.PI * 2 + o), o * Math.sin(beat * Math.PI) * 0.9];
        const lift = Math.max(0, Math.sin(Math.PI * beat) * o);
        a["thigh" + side] = [-0.13 - hop * 0.1 - lift * 0.3];
        a["shin" + side] = [0.26 + hop * 0.2 + lift * 0.5];
        a["foot" + side] = [-0.13 - hop * 0.1];
      }
    } else if (kind === "qarsak") {
      // zarbga qarsak: kaftlar har zarbda ko'krak oldida uriladi
      const beat = t * 16, clap = Math.max(0, Math.cos(beat * Math.PI * 2)) ** 3, sway = Math.sin((Math.PI * beat) / 2);
      a.spine = [0.04, 0, sway * 0.05];
      a.head = [-0.02, 0, sway * 0.09];
      for (const [side, o] of [["R", -1], ["L", 1]]) {
        a["upperarm" + side] = [CLAP[0], o * CLAP[1], o * (CLAP[2] + (1 - clap) * 0.1)];
        a["forearm" + side] = [CLAP[3], o * (CLAP[4] + (1 - clap) * 0.5)];
      }
      legs(0.05);
    } else if (kind === "urug") {
      const k = Math.sin(t * Math.PI);
      a.spine = [0.25];
      a.upperarmR = [-0.3 - k * 0.7, -0.5 + t, -0.2];
      a.forearmR = [-0.8 + k * 0.6];
      a.upperarmL = [-0.3, 0, 0.1];
      a.forearmL = [-1.2, -0.4];
      legs(0.3);
    } else if (kind === "leyka") {
      const k = Math.sin(t * Math.PI);
      a.spine = [0.2 * k];
      a.upperarmR = [-0.75 * Math.min(1, k * 2), 0, -0.08];
      a.forearmR = [-0.35];
      legs(0.3 * k);
    } else {
      // qol bilan olish / ichish
      const k = Math.sin(t * Math.PI);
      const sip = kind === "ich" ? ease(0.45, 0.65) - ease(0.85, 1) : 0;
      a.spine = [0.75 * k * (1 - sip)];
      a.head = [-sip * 0.3];
      for (const [side, o] of [["L", 1], ["R", -1]]) {
        a["upperarm" + side] = [-0.5 * k - sip * 0.5, 0, -o * 0.1];
        a["forearm" + side] = [-0.3 - sip * 1.9, -o * 0.3 * sip];
      }
      legs(k * (1 - sip));
    }
    this.apply(a, (a.thighL?.[0] ?? 0) * -0.07);
    this.settle();
  }

  /** bend: 0..1 - pusib yurish. */
  animate(dt, speed, bend = 0) {
    this.enter("yurish");
    const { pose, bones } = this.rig;
    this.model.rotation.x = 0;
    this.model.position.set(0, 0, 0);
    this.time += dt;
    this.blend += (Math.min(1, speed / 1.2) - this.blend) * Math.min(1, dt * 10);
    const run = THREE.MathUtils.clamp((speed - 2.4) / 2.2, 0, 1);
    // bir siklda (ikki qadam) bosib otiladigan masofa: yurganda 1.45 m, chopganda 3.1 m
    const stride = THREE.MathUtils.lerp(Math.max(0.9, Math.min(1.45, 0.75 + speed * 0.3)), 3.1, run);
    this.phase += dt * speed * ((Math.PI * 2) / stride);
    const k = this.blend, p = this.phase;
    // har bir odamning o'z maromi: hammasi bir vaqtda nafas olib, bir tomonga qaramaydi
    const seed = (this.seed ??= Math.random() * 100), t = this.time + seed;
    const breathe = Math.sin(t * 1.8) * 0.012, calm = 1 - k;
    this.chatting = Math.max(0, (this.chatting ?? 0) - dt);
    const talk = this.chatting > 0 ? calm * Math.min(1, this.chatting * 5) : 0;
    const legs = this.thighLength + this.shinLength;
    let reach = 0;
    for (const [side, offset, out] of [["L", 0, 1], ["R", Math.PI, -1]]) {
      const s = Math.sin(p + offset), c = Math.cos(p + offset);
      // c > 0: oyoq havoda oldinga o'tyapti; c < 0: yerda tayanch
      // uzun ko'ylakda tizza baland ko'tarilmaydi: aks holda etik etakdan "uzilib" chiqib qoladi
      const long = this.rig.long;
      const thigh = -k * s * (0.46 + run * 0.36) * (long ? 0.6 : 1) - bend * 0.6;
      const knee = k * (Math.max(0, c) * (0.95 + run * 0.85) + Math.max(0, -c) * Math.max(0, s) * (0.22 + run * 0.3) + 0.05) * (long ? 0.35 : 1) + bend * 1.1;
      // kaft yerda tekis: tovon bilan qo'nadi, uchi bilan itarilib uziladi
      const roll = k * (-0.3 * Math.max(0, s) ** 3 + 0.22 * Math.max(0, -s) ** 3);
      pose("thigh" + side, thigh, 0, out * calm * 0.015);
      pose("shin" + side, knee);
      pose("foot" + side, -(thigh + knee) * (c > 0 ? 0.55 : 1) + roll);
      reach = Math.max(reach, this.thighLength * Math.cos(thigh) + this.shinLength * Math.cos(thigh + knee));
      // qo'llar: o'ng oyoq bilan chap qo'l oldinga; gapirayotganda imo-ishora
      const wave = talk * (side === "R" ? 1 : 0.4);
      pose("upperarm" + side, k * s * (0.38 + run * 0.5) * (1 - 0.75 * (this.tuck ?? 0)) - wave * (0.35 + 0.22 * Math.sin(t * 2.3 + offset)), 0, out * (0.02 + breathe));
      pose("forearm" + side, -0.14 - k * (0.18 + run * 1.1 + Math.max(0, -s) * 0.28) - wave * (0.85 + 0.35 * Math.sin(t * 3.7 + offset)));
      pose("hand" + side);
    }
    // tos qadamga qarab buriladi va tayanch oyoqqa og'adi; turganda og'irlik oyoqdan oyoqqa o'tadi
    const shift = calm * Math.sin(t * 0.55) * 0.022;
    pose("hips", 0, k * Math.sin(p) * 0.09, k * Math.cos(p) * 0.035 + shift);
    pose("spine", k * (0.05 + run * 0.17) + breathe + bend * 0.4, 0, -k * Math.cos(p) * 0.025 - shift);
    pose("chest", breathe, -k * Math.sin(p) * 0.15);
    pose("neck", -k * run * 0.08);
    const gaze = calm * Math.sin(t * 0.37) * Math.sin(t * 0.13) * (1 - talk);
    pose("head", -k * run * 0.05 - bend * 0.3 + talk * Math.sin(t * 3.1) * 0.06, k * Math.sin(p) * 0.05 + gaze * 0.55);
    // tos balandligi tayanch oyoqdan hisoblanadi: oyoq yerga botmaydi ham, muallaq ham qolmaydi
    const hips = bones.hips;
    hips.node.position.copy(hips.restPos);
    hips.node.position.y += reach - legs + run * k * 0.075 * Math.abs(Math.sin(p));
    this.settle();
  }

  /** Havoda: tizzalar bukiladi, qollar kotariladi. */
  air(dt) {
    const { pose, bones } = this.rig;
    this.model.rotation.x = 0;
    this.model.position.set(0, 0, 0);
    this.time += dt;
    for (const [side, out] of [["L", 1], ["R", -1]]) {
      pose("thigh" + side, side === "L" ? -0.9 : -0.35);
      pose("shin" + side, side === "L" ? 1.25 : 0.7);
      pose("foot" + side, 0.15);
      pose("upperarm" + side, -0.55, 0, out * 0.35);
      pose("forearm" + side, -0.7);
      pose("hand" + side);
    }
    pose("hips");
    pose("spine", 0.14);
    pose("chest");
    pose("neck");
    pose("head", -0.08);
    bones.hips.node.position.copy(bones.hips.restPos);
  }

  /** Ot ustida. gait: "walk" | "trot" | "canter" | "gallop"; air: -1..1 sakrashda. */
  ride(speed, phase, gait = "walk", air = 0, slash) {
    const angles = rideAngles(speed, phase, gait, air);
    if (slash !== undefined) {
      // egarda qilich chopish: o'ng qo'l yelka ortiga ko'tarilib, qiya tushadi
      const ease = (a, b) => THREE.MathUtils.smoothstep(slash, a, b);
      const back = ease(0, 0.4) - ease(0.4, 0.6), out = ease(0.4, 0.6) - ease(0.74, 1);
      angles.spine = [(angles.spine?.[0] ?? 0) + out * 0.25, back * 0.45 - out * 0.55];
      angles.upperarmR = [-0.4 - back * 2.1 - out * 1.0, 0, -0.25 - back * 0.5 + out * 0.2];
      angles.forearmR = [-0.8 - back * 0.9 + out * 0.6];
    }
    this.apply(angles);
    this.rig.bones.hips.node.position.y += rideLift(speed, phase, gait, air);
  }

  /**
   * Otga minish / tushish harakati. t: 0 (yerda) .. 1 (egarda). side: +1 otning chap tomonidan.
   * Yaqin oyoq uzangiga qoyiladi, gavda kotariladi, narigi oyoq ot ustidan otadi.
   */
  mounting(t, side) {
    const near = side > 0 ? "L" : "R", far = side > 0 ? "R" : "L";
    const sign = (leg) => (leg === "L" ? 1 : -1);
    const stirrup = { spine: [0.12], head: [-0.1] };
    stirrup["thigh" + near] = [-1.35, 0, sign(near) * 0.12];
    stirrup["shin" + near] = [1.55];
    const swing = { spine: [0.55], chest: [0.1], head: [-0.35] };
    swing["thigh" + near] = [-0.25];
    swing["shin" + near] = [0.3];
    swing["thigh" + far] = [0.35, 0, sign(far) * 1.25];
    swing["shin" + far] = [0.55];
    for (const [leg, o] of [["L", 1], ["R", -1]]) {
      stirrup["upperarm" + leg] = [-1.3, 0, o * 0.15];
      stirrup["forearm" + leg] = [-0.45];
      swing["upperarm" + leg] = [-0.75, 0, o * 0.1];
      swing["forearm" + leg] = [-0.55];
    }
    const keys = [[0, {}], [0.32, stirrup], [0.64, swing], [1, rideAngles(0, 0, "walk", 0)]];
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const [t0, from] = keys[i], [t1, to] = keys[i + 1];
    const k = THREE.MathUtils.smoothstep(t, t0, t1);
    const angles = {};
    for (const name of new Set([...Object.keys(from), ...Object.keys(to)]))
      angles[name] = [0, 1, 2].map((n) => THREE.MathUtils.lerp(from[name]?.[n] ?? 0, to[name]?.[n] ?? 0, k));
    this.apply(angles);
  }
}

/** Yorg'ada egardan kotarilish (posting), chopishda uzangida turish. */
function rideLift(speed, phase, gait, air) {
  if (Math.abs(air) > 0.01) return 0.1;
  if (gait === "trot") return Math.max(0, Math.sin(phase)) * 0.085;
  if (gait === "canter") return Math.max(0, Math.sin(phase + 0.6)) * 0.035;
  if (gait === "gallop" && speed > 6) return 0.09 + Math.sin(phase * 1) * 0.012;
  return 0;
}

function rideAngles(speed, phase, gait, air) {
  const moving = Math.min(1, Math.abs(speed));
  const lift = rideLift(speed, phase, gait, air);
  let lean = 0.06, sway = 0, rock = 0;
  if (gait === "walk") { sway = Math.sin(phase) * 0.05 * moving; rock = Math.sin(phase * 2) * 0.025 * moving; }
  else if (gait === "trot") lean = 0.16;
  else if (gait === "canter") { lean = 0.2; rock = Math.sin(phase) * 0.09; }
  else { lean = 0.46; rock = Math.sin(phase) * 0.04; }
  if (Math.abs(air) > 0.01) lean = 0.35 + air * 0.25; // kotarilishda oldinga, tushishda orqaga
  const a = {
    hips: [0, sway], spine: [lean + rock, -sway], chest: [lean * 0.25], neck: [-lean * 0.35], head: [-lean * 0.45 - rock * 0.5],
  };
  for (const [side, o] of [["L", 1], ["R", -1]]) {
    a["thigh" + side] = [-0.98 + lift * 3.2, o * 0.55, o * 0.14];
    a["shin" + side] = [0.55 - lift * 2.2, o * 0.5, -o * 0.08];
    a["foot" + side] = [-0.1, o * 0.25];
    a["upperarm" + side] = [-0.45 - (lean - 0.06) * 0.9 + rock * 0.6, 0, o * 0.05];
    a["forearm" + side] = [-0.95 + (lean - 0.06) * 0.7, -o * 0.25];
  }
  return a;
}

// Oyoqlar tartibi: qadam (4 zarbli), yorga (diagonal), yengil chopish (3 zarbli), chopish (4 zarbli)
const GAITS = {
  walk: { legBL: 0, legFL: 0.25, legBR: 0.5, legFR: 0.75 },
  trot: { legFL: 0, legFR: 0.5, legBL: 0.5, legBR: 0 },
  canter: { legBL: 0, legBR: 0.3, legFL: 0.3, legFR: 0.6 },
  gallop: { legBL: 0, legBR: 0.12, legFL: 0.5, legFR: 0.64 },
};
const LEGS = ["legFL", "legFR", "legBL", "legBR"];
// [tezlik, bir sikldagi masofa]
const STRIDE = [[0, 1.3], [1.7, 1.55], [4, 2.5], [6.8, 3.3], [11.8, 4.7], [20, 5.5]];
function strideAt(v) {
  let i = 0;
  while (i < STRIDE.length - 2 && v > STRIDE[i + 1][0]) i++;
  const [v0, s0] = STRIDE[i], [v1, s1] = STRIDE[i + 1];
  return s0 + (s1 - s0) * THREE.MathUtils.clamp((v - v0) / (v1 - v0), 0, 1);
}
const PIVOT = new THREE.Vector3(0, 1.15, 0); // ot gavdasi shu nuqta atrofida egiladi

// ------------------------------------------------------------------ ot terisi, yoli va dumi
let hair = null; // bir marta yasaladi, hamma otlar bo'lishadi

/** Teriga tabiiy rang: oyoq va tumshuq to'qroq, qorin ochroq, tuk dog'lari. */
function coat(geometry, points) {
  const surf = geometry.attributes.surf;
  if (!surf || geometry.userData.coat) return;
  geometry.userData.coat = true;
  for (let i = 0; i < surf.count; i++) {
    const r = surf.getX(i), g = surf.getY(i), b = surf.getZ(i), p = points[i];
    if (!(r > g && g >= b)) continue; // faqat jun: egar, ko'z va tuyoqlarga tegilmaydi
    const grain = Math.sin(p.x * 91 + p.y * 47) * Math.sin(p.z * 73 - p.y * 61) * 0.05 + Math.sin(p.x * 13 + p.y * 9 + p.z * 11) * 0.07;
    const legs = 1 - 0.55 * (1 - THREE.MathUtils.smoothstep(p.y, 0.45, 0.85));
    const muzzle = 1 - 0.45 * THREE.MathUtils.smoothstep(p.z, 1.12, 1.32);
    const back = 1 - 0.14 * THREE.MathUtils.smoothstep(p.y, 1.3, 1.6);
    const belly = p.z > -0.55 && p.z < 0.35 ? 1 + 0.16 * (1 - THREE.MathUtils.smoothstep(p.y, 0.95, 1.2)) : 1;
    const k = legs * muzzle * back * belly * (1 + grain);
    surf.setXYZ(i, r * k, g * k, b * k);
  }
  surf.needsUpdate = true;
}

/** Ingichka tolalar to'plami: har biri uchiga borib torayadigan lenta. */
function strands(list) {
  const position = [], normal = [], index = [];
  const dir = new THREE.Vector3(), side = new THREE.Vector3(), face = new THREE.Vector3(), a = new THREE.Vector3();
  for (const { curve, width, across } of list) {
    const points = curve.getPoints(5), base = position.length / 3;
    points.forEach((p, k) => {
      dir.subVectors(points[Math.min(5, k + 1)], points[Math.max(0, k - 1)]).normalize();
      side.crossVectors(dir, across).normalize().multiplyScalar(width * (1 - (k / 5) * 0.85));
      face.crossVectors(side, dir).normalize();
      for (const s of [-1, 1]) {
        a.copy(p).addScaledVector(side, s);
        position.push(a.x, a.y, a.z);
        normal.push(face.x, face.y, face.z);
      }
    });
    for (let k = 0; k < 5; k++) {
      const n = base + k * 2;
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  return geometry;
}

function horseHair(points) {
  let seed = 7;
  const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  /** bo'yin qirrasining balandligi */
  const crest = (z) => {
    let top = 0;
    for (const p of points) if (Math.abs(p.x) < 0.07 && Math.abs(p.z - z) < 0.04 && p.y > top) top = p.y;
    return top;
  };
  const line = [];
  for (let z = 0.44; z <= 1.02; z += 0.02) line.push([z, crest(z)]);
  const mane = [], tail = [];
  for (let i = 0; i < 520; i++) {
    const [z, y] = line[Math.floor(rnd(0, line.length))];
    const x = rnd(-0.02, 0.03), len = rnd(0.12, 0.3), lean = rnd() < 0.8 ? 1 : -0.5;
    mane.push({ width: rnd(0.007, 0.012), across: X, curve: new THREE.CatmullRomCurve3([
      V(x, y - 0.02, z), V(x + lean * 0.06, y + 0.015, z - 0.03), V(x + lean * rnd(0.11, 0.14), y - len * 0.55, z - rnd(0.03, 0.09)), V(x + lean * rnd(0.12, 0.17), y - len, z - rnd(0.04, 0.12)),
    ]) });
  }
  for (let i = 0; i < 520; i++) {
    const x = rnd(-0.05, 0.05), y = 1.45 + rnd(-0.06, 0.03), z = -0.8 + rnd(-0.03, 0.03), end = rnd(0.45, 0.85);
    tail.push({ width: rnd(0.008, 0.014), across: i % 3 ? X : Z, curve: new THREE.CatmullRomCurve3([
      V(x, y, z), V(x * 1.6, y - 0.04, z - rnd(0.14, 0.24)), V(x * 3.2, (y + end) / 2 - 0.05, z - rnd(0.2, 0.34)), V(x * 2.6, end, z - rnd(0.12, 0.32)),
    ]) });
  }
  const material = new THREE.MeshStandardMaterial({ color: 0x1b110c, roughness: 0.62, side: THREE.DoubleSide });
  return { mane: strands(mane), tail: strands(tail), material };
}

/** Otning yoli va dumini suyaklarga biriktiradi (suyaklar tinch holatda bo'lishi kerak). */
function dressHorse(root, model, bones) {
  let skin = null;
  model.traverse((n) => { if (n.isSkinnedMesh) skin ??= n; });
  if (!skin) return;
  root.updateMatrixWorld(true);
  if (!hair) {
    const points = [], count = skin.geometry.attributes.position.count;
    for (let i = 0; i < count; i++) points.push(root.worldToLocal(skin.localToWorld(skin.getVertexPosition(i, new THREE.Vector3()))));
    coat(skin.geometry, points);
    hair = horseHair(points);
  }
  for (const [name, bone] of [["mane", "neck"], ["tail", "tail"]]) {
    const mesh = new THREE.Mesh(hair[name], hair.material);
    mesh.castShadow = true;
    root.add(mesh);
    root.updateMatrixWorld(true);
    bones[bone].node.attach(mesh);
  }
}

export class Horse {
  constructor(model, cull = false) {
    this.root = new THREE.Group();
    this.model = model;
    this.root.add(model);
    this.rig = rig(model, 0x787878, cull);
    dressHorse(this.root, model, this.rig.bones);
    this.phase = 0;
    this.time = 0;
    this.bob = 0;
    this.gait = "walk";
    this.offsets = { ...GAITS.walk };
    this.pitch = 0; // silliqlangan yakuniy egilish
    this.slope = 0; // yer qiyaligi (tashqaridan beriladi)
    this.lean = 0; // burilishda yonga engashish
  }

  /** Gavdani markazi atrofida egadi (oyoqlar ostidagi nuqta atrofida emas). */
  tilt(dt, pitch, roll, lift) {
    const k = dt ? Math.min(1, dt * 12) : 1;
    this.pitch += (pitch - this.pitch) * k;
    this.bob = lift;
    this.model.rotation.set(this.pitch, 0, roll);
    this.model.position.copy(PIVOT).applyEuler(this.model.rotation).negate().add(PIVOT);
    this.model.position.y += lift;
  }

  /** Egardagi chavandozning son suyagi turadigan joy (olam koordinatasi). */
  seat(position, quaternion, height) {
    this.root.updateWorldMatrix(true, true);
    position.set(0, height, 0).applyMatrix4(this.model.matrixWorld);
    this.model.getWorldQuaternion(quaternion);
  }

  /** Toliq sakrash holati: rise > 0 kotarilish, < 0 tushish. */
  leap(dt, rise) {
    const { pose } = this.rig;
    this.time += dt;
    const up = THREE.MathUtils.clamp(rise / 6, -1, 1);
    for (const side of ["L", "R"]) {
      // kotarilishda old oyoqlar bukiladi, tushishda oldinga chiziladi
      pose("armF" + side, -0.55 - up * 0.25);
      pose("legF" + side, 1.5 * Math.max(0.15, up + 0.45));
      pose("armB" + side, 0.55 + up * 0.2);
      pose("legB" + side, -0.35 - Math.max(0, -up) * 0.3);
    }
    pose("neck", 0.25 - up * 0.1);
    pose("head", -0.05);
    pose("tail", -0.8);
    this.tilt(dt, -up * 0.24, this.lean, 0);
  }

  /** speed: m/s (manfiy - orqaga), turn: burilish tezligi (rad/s). */
  animate(dt, speed, turn = 0) {
    const { pose } = this.rig;
    this.time += dt;
    const v = Math.abs(speed);
    // yurish turi (chegarada titramasligi uchun zaxira bilan)
    const up = { walk: 2.7, trot: 5.3, canter: 8.8, gallop: Infinity }, down = { walk: 0, trot: 2.3, canter: 4.8, gallop: 8.2 };
    const order = ["walk", "trot", "canter", "gallop"];
    let g = order.indexOf(this.gait);
    while (v > up[order[g]]) g++;
    while (v < down[order[g]]) g--;
    this.gait = order[g];
    // oyoqlar bir turdan ikkinchisiga sakramasdan otadi
    for (const leg of LEGS) {
      const d = ((((GAITS[this.gait][leg] - this.offsets[leg] + 0.5) % 1) + 1) % 1) - 0.5;
      this.offsets[leg] += THREE.MathUtils.clamp(d, -dt * 1.6, dt * 1.6);
    }
    const shuffle = v < 0.3 ? Math.min(1, Math.abs(turn) / 1.2) : 0; // joyida burilganda oyoq almashtiradi
    const amp = Math.max(Math.min(1, v / 1.3), shuffle * 0.55);
    const fast = THREE.MathUtils.clamp((v - 3) / 8, 0, 1);
    this.phase += dt * (Math.PI * 2 * v / strideAt(v)) * Math.sign(speed || 1) + dt * shuffle * 4.5;
    this.speedNow = v;
    for (const side of ["L", "R"]) {
      for (const [end, key] of [["F", "legF" + side], ["B", "legB" + side]]) {
        const a = this.phase + this.offsets[key] * Math.PI * 2;
        // oyoq oldinga chiqib yerga tekkan lahza: tuyoq tovushi shundan olinadi
        const air = Math.cos(a) > 0;
        if (amp > 0.2 && this["air" + key] && !air) this.hoofs = (this.hoofs ?? 0) + 1;
        this["air" + key] = air;
        const swing = -Math.sin(a) * amp * (0.34 + fast * 0.32);
        const lift = Math.max(0, Math.cos(a)) * amp * (0.7 + fast * 0.85);
        pose("arm" + end + side, swing - (end === "F" ? lift * 0.3 : -lift * 0.3));
        pose("leg" + end + side, end === "F" ? lift * 1.25 : -lift * 0.75);
      }
    }
    const beat = this.gait === "walk" || this.gait === "trot" ? 2 : 1;
    const nod = Math.sin(this.phase * beat) * amp * 0.06;
    // turganda nafas oladi, bir oyog'ini bo'shashtiradi, goh yer tepinadi
    const rest = v < 0.05 && !shuffle ? 1 : 0;
    if (rest) {
      const t = this.time * 0.23 + (this.seed ??= Math.random() * 20), cock = Math.max(0, Math.sin(t)) ** 3, paw = Math.max(0, Math.sin(t * 1.7 + 2)) ** 24;
      pose("armBL", -cock * 0.08);
      pose("legBL", -cock * 0.34);
      pose("armFR", -paw * 0.45);
      pose("legFR", paw * (0.8 + Math.sin(this.time * 11) * 0.3));
    }
    const graze = v < 0.05 && !shuffle ? Math.max(0, Math.sin(this.time * 0.35)) ** 6 : 0;
    // kishnaganda boshini ko'tarib silkiydi
    const voice = this.root.userData;
    voice.call = Math.max(0, (voice.call ?? 0) - dt);
    const neigh = Math.min(1, voice.call * 3, (1.6 - voice.call) * 5 + 0.05) * (voice.call > 0 ? 1 : 0);
    pose("neck", nod + fast * 0.28 + graze * 1.15 * (1 - neigh) + Math.sin(this.time * 1.3) * 0.015 - neigh * 0.45, Math.sin(this.time * 15) * neigh * 0.09);
    pose("head", -nod * 0.6 - fast * 0.1 - graze * 0.25 - neigh * 0.2);
    pose("tail", -fast * 0.9 - amp * 0.1, 0, Math.sin(this.time * 2.1) * (0.12 + (1 - amp) * 0.1));
    const bounce = { walk: 0.02, trot: 0.065, canter: 0.09, gallop: 0.13 }[this.gait];
    const lift = Math.abs(Math.sin((this.phase * beat) / 2)) * bounce * amp;
    const rock = this.gait === "canter" ? Math.sin(this.phase + 0.8) * 0.055 : this.gait === "gallop" ? Math.sin(this.phase + 0.8) * 0.065 : 0;
    this.tilt(dt, rock + this.slope, this.lean, lift);
  }
}

const near = (a, b, reach) => Math.abs(a.x - b.x) < reach && Math.abs(a.z - b.z) < reach;
const turnTo = (object, want, max) => {
  const d = Math.atan2(Math.sin(want - object.rotation.y), Math.cos(want - object.rotation.y));
  object.rotation.y += THREE.MathUtils.clamp(d, -max, max);
  return d;
};

/** Aylanib yuradigan hayvonlar (modellari +X tomonga qaragan). Uzoqdagilari korsatilmaydi. */
export class Herd {
  /** Oldingizdagi molni turtish: urilgani qochadi (bog'langani joyida qoladi). Qaytaradi: hayvon yoki null. */
  punch(from, yaw) {
    const a = this.list.find(({ model, radius }) => {
      const dx = model.position.x - from.x, dz = model.position.z - from.z, d = Math.hypot(dx, dz);
      return model.visible && d < 1.2 + radius && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / (d || 1) > 0.35;
    });
    if (!a) return null;
    if (!a.tied) {
      const p = a.model.position;
      a.target = new THREE.Vector2(p.x + Math.sin(yaw) * 5, p.z + Math.cos(yaw) * 5);
      a.wait = 0;
    }
    return a;
  }

  constructor(scene, models, spots, grid) {
    this.grid = grid;
    const speeds = { sigir: 0.45, qoy: 0.55, echki: 0.6, eshak: 0.4, tovuq: 0.7, xoroz: 0.7 };
    const materials = Object.fromEntries(Object.keys(speeds).map((name) => [name, clay()]));
    this.list = spots.map(({ name, x, z, range, tied }) => {
      const model = models[name].clone(true);
      model.traverse((n) => { if (n.isMesh) { n.material = materials[name]; n.castShadow = true; n.receiveShadow = true; } });
      rigLegs(model, name);
      model.position.set(x, height(x, z), z);
      model.rotation.y = Math.random() * 6.28;
      scene.add(model);
      const radius = name === "sigir" ? 0.8 : name === "tovuq" || name === "xoroz" ? 0.2 : 0.55;
      return { name, model, tied, home: new THREE.Vector2(x, z), range, speed: speeds[name], radius, target: null, wait: Math.random() * 4, t: Math.random() * 9 };
    });
  }

  update(dt, focus) {
    // yomg'ir va qorda panaga (o'z joyiga) qaytadi, jaziramada kam qimirlaydi, qishda uzoqqa ketmaydi
    const air = this.env?.() ?? { temp: 20, rain: 0, snow: 0, season: 0, dir: 0 };
    const bad = air.rain > 0.25 || air.snow > 0.4, hot = air.temp > 32, roam = air.season === 3 ? 0.45 : 1;
    for (const a of this.list) {
      const bird = a.name === "tovuq" || a.name === "xoroz";
      // jalada tovuqlar katakka kirib ketadi
      const coop = bird && (air.rain > 0.6 || air.snow > 0.75) && a.home.distanceTo({ x: a.model.position.x, y: a.model.position.z }) < 1;
      a.model.visible = !coop && near(a.model.position, focus, bird ? 55 : 120);
      if (!a.model.visible) continue;
      a.t += dt;
      const pos = a.model.position;
      if (bad && !a.tied) {
        const away = Math.hypot(a.home.x - pos.x, a.home.y - pos.z);
        if (away > 0.9) {
          if (!a.sheltering) { a.sheltering = true; a.target = a.home.clone(); a.wait = 0; }
        } else a.target = null;
      } else a.sheltering = false;
      // otliq yoki piyoda yaqinlashsa qochadi
      const scare = Math.hypot(pos.x - focus.x, pos.z - focus.z);
      if (scare < 2.6 && a.name !== "sigir" && !a.tied) {
        a.target = new THREE.Vector2(pos.x + (pos.x - focus.x) * 2, pos.z + (pos.z - focus.z) * 2);
        a.wait = 0;
      }
      if (!a.target) {
        a.wait -= dt;
        pos.y = height(pos.x, pos.z);
        // cho'qilayotgan parranda; ovoz chiqarayotgan mol boshini ko'taradi
        const voice = a.model.userData;
        voice.call = Math.max(0, (voice.call ?? 0) - dt);
        a.model.rotation.z = bird ? -Math.max(0, Math.sin(a.t * 5)) * 0.45 : Math.sin((Math.min(1.6, voice.call) / 1.6) * Math.PI) * 0.09;
        if (a.wait <= 0 && !bad) a.target = new THREE.Vector2(a.home.x + (Math.random() - 0.5) * a.range * 2 * roam, a.home.y + (Math.random() - 0.5) * a.range * 2 * roam);
        continue;
      }
      const dx = a.target.x - pos.x, dz = a.target.y - pos.z, d = Math.hypot(dx, dz);
      a.wait += dt;
      if (d < 0.3 || a.wait > (a.sheltering ? 25 : 9)) { a.target = null; a.wait = (2 + Math.random() * 6) * (hot ? 3 : 1); continue; }
      const speed = a.speed * (scare < 4 && a.name !== "sigir" ? 3 : a.sheltering ? 1.8 : hot ? 0.7 : 1);
      const px = pos.x, pz = pos.z;
      const turn = turnTo(a.model, Math.atan2(-dz, dx), dt * (scare < 4 ? 7 : 2.2));
      if (Math.abs(turn) < 0.8) {
        pos.x += Math.cos(a.model.rotation.y) * speed * dt;
        pos.z -= Math.sin(a.model.rotation.y) * speed * dt;
      }
      this.grid.collide(pos, a.radius);
      // odamga (yoki otga) tegib ketsa toxtaydi
      const gap = Math.hypot(pos.x - focus.x, pos.z - focus.z);
      if (gap < a.radius + 0.4 && gap < scare) { pos.x = px; pos.z = pz; a.target = null; a.wait = 1 + Math.random() * 2; }
      pos.y = height(pos.x, pos.z) + Math.abs(Math.sin(a.t * (bird ? 9 : 4))) * (bird ? 0.04 : 0.025);
      a.model.rotation.z = 0;
    }
  }
}

/** Hamma otlar: birinchisi ozingizniki, qolganlari yaylovda yuradi. */
export class Stable {
  constructor(scene, model, spots, grid) {
    this.grid = grid;
    const copies = spots.map((_, i) => (i ? cloneSkinned(model) : model));
    this.horses = spots.map((spot, i) => {
      const horse = new Horse(copies[i], true);
      horse.root.position.set(spot.x, height(spot.x, spot.z), spot.z);
      horse.root.rotation.y = spot.rot;
      horse.home = new THREE.Vector2(spot.x, spot.z);
      horse.range = spot.range;
      horse.wait = 2 + Math.random() * 8;
      horse.target = null;
      horse.speed = 0;
      horse.animate(0, 0);
      scene.add(horse.root);
      return horse;
    });
  }

  nearest(pos, reach) {
    let best = null, d = reach;
    for (const h of this.horses) {
      const k = Math.hypot(pos.x - h.root.position.x, pos.z - h.root.position.z);
      if (k < d) { d = k; best = h; }
    }
    return best;
  }

  update(dt, focus, ridden) {
    const air = this.env?.() ?? { temp: 20, rain: 0, snow: 0, season: 0, dir: 0 };
    const bad = air.rain > 0.25 || air.snow > 0.4;
    for (const h of this.horses) {
      if (h === ridden) { h.root.visible = true; continue; }
      const pos = h.root.position;
      h.root.visible = near(pos, focus, 150);
      if (!h.root.visible) continue;
      let speed = 0;
      // oz joyida turadi (range = 0) yoki yaylovda sekin yuradi
      if (bad) {
        // yomg'ir-qorda ot dumini shamolga berib turadi
        h.target = null;
        turnTo(h.root, air.dir ?? 0, dt * 0.8);
      } else if (h.range) {
        if (!h.target && (h.wait -= dt) <= 0) h.target = new THREE.Vector2(h.home.x + (Math.random() - 0.5) * h.range * 2, h.home.y + (Math.random() - 0.5) * h.range * 2);
        if (h.target) {
          const dx = h.target.x - pos.x, dz = h.target.y - pos.z;
          h.wait += dt;
          if (Math.hypot(dx, dz) < 0.6 || h.wait > 20) { h.target = null; h.wait = 5 + Math.random() * 12; }
          else if (Math.abs(turnTo(h.root, Math.atan2(dx, dz), dt * 1.4)) < 0.9) speed = 1.3;
        }
      }
      // yonidagi odam ustidan yurmaydi
      if (speed && Math.hypot(pos.x - focus.x, pos.z - focus.z) < 2.6) speed = 0;
      pos.x += Math.sin(h.root.rotation.y) * speed * dt;
      pos.z += Math.cos(h.root.rotation.y) * speed * dt;
      if (speed) this.grid.collide(pos, 0.7);
      pos.y = height(pos.x, pos.z);
      h.animate(dt, speed);
    }
  }
}
