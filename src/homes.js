// Uylarning ichi (yotoq, xontaxta, sandiq, javon, gilam) va tunda ilinadigan darvozalar.
// Faqat tayyor modellar joylashtiriladi: model fayllari o'zgartirilmaydi.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { HOUSES } from "./houses.js";
import { height } from "./layout.js";
import { clay } from "./world.js";
import { paint } from "./material.js";

export const HOUSE_NAMES = new Set(["uy", "qoshni_uy", "uy_kichik", "uy_ayvonli", "uy_ikki_qavat", "uy_burchak", "uy_tunuka"]);
const FURNITURE_NAMES = ["karavot", "sandiq", "javon", "xontaxta", "gilam", "choynak", "non"];

const overlap = (a, b) => Math.abs(a.x - b.x) < a.hw + b.hw && Math.abs(a.z - b.z) < a.hd + b.hd;

/** Xona rejasi (uy koordinatasida): [{name, x, z, turn, y}] va uxlash, davra, sandiq joylari. */
function plan(name, room) {
  const { x0, x1, z0, z1 } = room, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2;
  // eshik oldi bo'sh turishi kerak (eshik qaysi devorda bo'lsa ham)
  const clear = HOUSES[name].doors.filter((q) => Math.abs(q.y0 - room.y0) < 0.15 && q.x > x0 - 0.6 && q.x < x1 + 0.6 && q.z > z0 - 0.6 && q.z < z1 + 0.6)
    .map((q) => {
      const x = Math.min(x1, Math.max(x0, q.x)), z = Math.min(z1, Math.max(z0, q.z));
      const onSide = Math.min(Math.abs(q.x - x0), Math.abs(q.x - x1)) < Math.min(Math.abs(q.z - z0), Math.abs(q.z - z1));
      return { x, z, hw: onSide ? 1.1 : 0.65, hd: onSide ? 0.65 : 1.1 };
    });
  const taken = [...clear];
  const free = (box) => box.x - box.hw > x0 - 0.01 && box.x + box.hw < x1 + 0.01 && box.z - box.hd > z0 - 0.01 && box.z + box.hd < z1 + 0.01 && !taken.some((t) => overlap(t, box));
  const items = [], beds = [];
  const put = (item, box) => { items.push({ name: item, x: box.x, z: box.z, turn: box.turn ?? 0, y: 0 }); taken.push(box); };

  // karavotlar orqa devor bo'ylab, chetlardan boshlab. Sayoz xonada yonlamasiga qo'yiladi.
  const side = d < 3.6, half = side ? 1.12 : 0.66, back = z0 + (side ? 0.66 : 1.14);
  const row = [];
  for (let i = 0; x0 + half + 0.02 + i * 0.1 <= x1 - half - 0.02; i++) row.push(x0 + half + 0.02 + i * 0.1);
  row.sort((a, b) => Math.abs(b - cx) - Math.abs(a - cx));
  for (const x of row) {
    if (beds.length >= (w > 6.5 ? 4 : 3)) break;
    const box = { x, z: back, hw: half, hd: side ? 0.66 : 1.12, turn: side ? Math.PI / 2 : 0 };
    if (!free(box)) continue;
    put("karavot", box);
    beds.push({ x, z: box.z, turn: box.turn });
  }
  // sandiq va javon old burchaklarda
  let chest = null;
  for (const x of [x1 - 0.62, x0 + 0.62]) {
    const box = { x, z: z1 - 0.36, hw: 0.6, hd: 0.34, turn: Math.PI };
    if (free(box)) { put("sandiq", box); chest = { x, z: box.z - 0.7 }; break; }
  }
  for (const x of [x0 + 0.8, x1 - 0.8]) {
    const box = { x, z: z1 - 0.27, hw: 0.78, hd: 0.24, turn: Math.PI };
    if (free(box)) { put("javon", box); break; }
  }
  // xontaxta: karavotlar orasida yoki bo'sh tomonda
  let table = { x: cx, z: (z0 + z1) / 2 };
  // bo'sh joy: o'rtadan boshlab qidiriladi
  const spots = [];
  for (let z = z0 + 0.5; z <= z1 - 0.48; z += 0.15)
    for (let x = x0 + 0.68; x <= x1 - 0.68; x += 0.2) spots.push([x, z]);
  spots.sort((a, b) => Math.hypot(a[0] - cx, a[1] - (z0 + d * 0.6)) - Math.hypot(b[0] - cx, b[1] - (z0 + d * 0.6)));
  for (const [x, z] of spots) {
    const box = { x, z, hw: 0.64, hd: 0.44 };
    if (!free(box)) continue;
    put("xontaxta", box);
    items.push({ name: "gilam", x, z, turn: 0, y: 0.005 }, { name: "choynak", x: x - 0.1, z, turn: 0, y: 0.37 }, { name: "non", x: x + 0.35, z: z + 0.15, turn: 0, y: 0.37 });
    table = { x, z };
    break;
  }
  return { items, beds, chest, table };
}

export class Homes {
  constructor(scene, models, doors, physics, map) {
    const placed = Object.fromEntries(FURNITURE_NAMES.map((n) => [n, []]));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);

    this.boxes = [];
    for (const house of doors.houses) {
      const { item, c, s, k, ground } = house;
      if (!HOUSE_NAMES.has(item.name)) continue;
      house.rooms.forEach((room, index) => {
        const world = (x, z) => ({ x: item.x + (x * c + z * s) * k, y: ground + room.y0 * k, z: item.z + (-x * s + z * c) * k });
        const { items, beds, chest, table } = plan(item.name, room);
        // oila asosiy xonada yashaydi; boshqa xonalar ham jihozlanadi
        if (!index) {
          house.beds = beds.map((b) => ({ ...world(b.x, b.z), lift: 0.52 * k, yaw: item.rot + b.turn }));
          house.table = world(table.x, table.z);
          house.chest = chest ? world(chest.x, chest.z) : null;
        }
        for (const f of items) {
          const at = world(f.x, f.z), rot = item.rot + f.turn;
          placed[f.name].push({ x: at.x, y: at.y + f.y * k, z: at.z, rot, sx: f.name === "gilam" ? Math.min(1, (room.x1 - room.x0) / 4.5) : 1 });
          const size = { karavot: [0.62, 0.3, 1.08], sandiq: [0.57, 0.4, 0.34], javon: [0.76, 0.9, 0.23], xontaxta: [0.62, 0.19, 0.42] }[f.name];
          if (!size) continue;
          physics.solid(size[0] * k, size[1] * k, size[2] * k, at.x, at.y + size[1] * k, at.z, rot);
          // eshik ochilganda jihozga urilmasligi uchun (doors.fit)
          this.boxes.push({ x: at.x, z: at.z, base: at.y, hw: size[0] * k, hd: size[2] * k, rot, h: size[1] * 2 * k });
        }
      });
    }

    for (const name of FURNITURE_NAMES) {
      const list = placed[name];
      if (!list.length) continue;
      models[name].updateMatrixWorld(true);
      const material = clay();
      // mahalla bo'laklariga bo'lib: orqadagi va uzoqdagi uylarning jihozi chizilmaydi
      const blocks = new Map();
      for (const it of list) {
        const key = `${Math.floor(it.x / 40)},${Math.floor(it.z / 40)}`;
        (blocks.get(key) ?? blocks.set(key, []).get(key)).push(it);
      }
      models[name].traverse((n) => {
        if (!n.isMesh) return;
        const geometry = n.geometry.clone().applyMatrix4(n.matrixWorld);
        for (const block of blocks.values()) {
          const mesh = new THREE.InstancedMesh(geometry, material, block.length);
          block.forEach((it, i) => mesh.setMatrixAt(i, m.compose(p.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.rot), one.set(it.sx, 1, 1))));
          mesh.receiveShadow = true;
          mesh.computeBoundingSphere();
          scene.add(mesh);
          (this.furniture ??= []).push(mesh);
        }
      });
    }

    // ---------------- darvoza tabaqalari: kunduzi ochiq (ko'rinmaydi), kechqurun aylanib yopiladi
    const leaf = (side) => {
      const parts = [];
      const plank = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); parts.push(g); };
      plank(1.42, 2.15, 0.07, side * 0.73, 1.08, 0);
      for (const y of [0.3, 1.1, 1.9]) plank(1.3, 0.13, 0.05, side * 0.73, y, -0.07);
      return paint(mergeGeometries(parts), "taxta", 0xd8c4b0);
    };
    const gates = map.items.filter((i) => i.name === "darvoza_tomli");
    const wood = clay();
    this.hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    this.leaves = [-1, 1].map((side) => {
      const mesh = new THREE.InstancedMesh(leaf(side), wood, gates.length);
      mesh.userData.side = side;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      scene.add(mesh);
      return mesh;
    });
    this.gates = gates.map((it, i) => {
      const y = height(it.x, it.z);
      const body = physics.solid(1.45, 1.08, 0.06, it.x, y + 1.08, it.z, it.rot);
      body.enable(false);
      const base = new THREE.Matrix4().compose(new THREE.Vector3(it.x, y, it.z), new THREE.Quaternion().setFromAxisAngle(up, it.rot), one.set(1, 1, 1));
      // hovli ichi: darvozaning orqa tomoni
      const inner = { x: it.x - Math.sin(it.rot) * 1.3, z: it.z - Math.cos(it.rot) * 1.3 };
      // auto: oilasi ko'rinmayotgan uyning darvozasi shu soatda yopiladi
      return { x: it.x, z: it.z, y, rot: it.rot, inner, body, shut: false, open: false, hand: false, keeper: false, auto: 20.6 + (i % 9) * 0.1, swing: 0, index: i, base, mine: !!it.mine, latched: false };
    });
    this.gates.forEach((g) => this.place(g));
    // sizning darvozalaringiz alohida: o'zi yopilmaydi, faqat siz ilasiz
    this.all = this.gates;
    this.mine = this.all.filter((g) => g.mine);
    this.gates = this.all.filter((g) => !g.mine);
    this.night = false;

    // qaysi eshiklar oilaviy uyniki (tunda ilinadi)
    for (const door of doors.list) {
      const at = doors.roomAt({ x: door.x - door.nx * 0.7, y: door.y, z: door.z - door.nz * 0.7 });
      door.family = !!at && HOUSE_NAMES.has(at.house.item.name);
    }
  }

  set(gate, shut) {
    if (gate.shut === shut) return;
    gate.shut = shut;
    gate.body.enable(shut);
  }

  /** Tabaqalarni hozirgi ochilish darajasiga qo'yadi (swing: 0 ochiq, 1 yopiq). */
  place(gate) {
    for (const mesh of this.leaves) {
      const side = mesh.userData.side, angle = (1 - gate.swing) * 1.75 * -side;
      const m = gate.swing <= 0 ? this.hidden : new THREE.Matrix4().copy(gate.base)
        .multiply(new THREE.Matrix4().makeTranslation(side * 1.45, 0, 0))
        .multiply(new THREE.Matrix4().makeRotationY(angle))
        .multiply(new THREE.Matrix4().makeTranslation(-side * 1.45, 0, 0));
      mesh.setMatrixAt(gate.index, m);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Uyning old tomonidagi darvoza. */
  gateFor(house) {
    const { item } = house, fx = Math.sin(item.rot), fz = Math.cos(item.rot);
    let best = null, d = 40;
    for (const g of this.gates) {
      const dx = g.x - item.x, dz = g.z - item.z, k = Math.hypot(dx, dz);
      if (k < d && dx * fx + dz * fz > 0) { d = k; best = g; }
    }
    return best;
  }

  /** Darvozalaringizni yo'l topishga bog'laydi va saqlangan holatini tiklaydi. */
  bind(grid, nav, life) {
    Object.assign(this, { nav, life });
    this.mine.forEach((g, i) => {
      g.bar = { x: g.x, z: g.z, base: g.y, hw: 1.75, hd: 0.18, h: 2.2, rot: g.rot, off: true };
      grid.add(g.bar);
      if (life.yard?.[i]) this.latch(g, true);
    });
  }

  latch(gate, on) {
    if (on && gate.broken) return; // sindirilgan darvoza vahima bosilguncha ilinmaydi
    gate.latched = on;
    gate.bar.off = !on;
    this.nav.cache.clear();
    this.life.yard = this.mine.map((g) => g.latched);
  }

  /** Hovlingizning hamma ochiq joyi ilinganmi. */
  closed() { return this.mine.length > 0 && this.mine.every((g) => g.latched); }

  nearestGate(pos, reach = 1.8) {
    return this.all.find((g) => Math.abs(g.x - pos.x) < reach && Math.abs(g.z - pos.z) < reach && Math.hypot(g.x - pos.x, g.z - pos.z) < reach) ?? null;
  }

  /** Kech kirganda eshik va darvozalar ilinadi, tongda ochiladi. */
  update(hour, doors, player, people = [], dt = 0.016) {
    // jihozlar devor ortida: uzoqdagi mahallaniki chizilmaydi
    for (const mesh of this.furniture ?? []) {
      const s = mesh.boundingSphere;
      mesh.visible = Math.hypot(s.center.x - player.x, s.center.z - player.z) - s.radius < 45;
    }
    const night = hour >= 21.5 || hour < 6;
    if (night !== this.night) {
      this.night = night;
      for (const g of this.gates) { g.open = false; if (!night) g.hand = g.keeper = false; }
      if (!night) for (const d of doors.list) { d.locked = d.jail ?? false; d.picked = false; }
    }
    for (const g of this.gates) {
      // ostonada turgan odam ustiga yopilmaydi
      const near = Math.hypot(g.x - player.x, g.z - player.z) < 1.2;
      // yurib kelayotgan odam yopiq darvozani ochib o'tadi: tabaqadan o'tib ketmaydi
      g.pass = Math.max(0, (g.pass ?? 0) - dt);
      if ((g.shut || g.pass > 0) && people.some((c) => (c.speed > 0 || c.person?.stride > 0) && c.body.root.visible
        && Math.abs(c.body.root.position.x - g.x) < 2.4 && Math.abs(c.body.root.position.z - g.z) < 2.4)) g.pass = 1.5;
      const want = !g.open && !g.pass && (g.hand || night || (!g.keeper && hour >= g.auto));
      this.set(g, want && (g.shut || !near));
      const goal = g.shut ? 1 : 0;
      if (g.swing !== goal) {
        g.swing = goal > g.swing ? Math.min(1, g.swing + dt / 1.6) : Math.max(0, g.swing - dt / 1.6);
        this.place(g);
      }
    }
    for (const g of this.mine) {
      // ostonada turgan bo'lsangiz tabaqa o'tib ketguningizcha kutadi
      const along = Math.abs((player.x - g.x) * Math.sin(g.rot) + (player.z - g.z) * Math.cos(g.rot));
      this.set(g, g.latched && (g.shut || along > 0.5 || Math.hypot(g.x - player.x, g.z - player.z) > 2));
      const goal = g.shut ? 1 : 0;
      if (g.swing !== goal) {
        g.swing = goal > g.swing ? Math.min(1, g.swing + dt / 1.2) : Math.max(0, g.swing - dt / 1.2);
        this.place(g);
      }
    }
    if (!night) return;
    for (const door of doors.list) {
      if (!door.family || door.picked) continue;
      // ostonada kimdir turgan bo'lsa yopilmaydi: o'tib bo'lgach yopiladi
      if (door.open && (Math.hypot(door.x - player.x, door.z - player.z) < 1.6 || people.some((c) => !c.asleep && Math.hypot(door.x - c.body.root.position.x, door.z - c.body.root.position.z) < 1.5))) continue;
      door.open = false;
      door.locked = true;
    }
  }
}
