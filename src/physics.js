// Fizika: Jolt Physics (github.com/jrouwe/JoltPhysics, JoltPhysics.js) - yer, devorlar, eshiklar,
// personaj va ot harakati, hayvon va odamlar bilan toqnashuv, surilib yiqiladigan narsalar.
import initJolt from "jolt";
import * as THREE from "three";
import { LIMIT, height } from "./layout.js";
import { clay } from "./world.js";

const STEP = 1 / 60;
const GRAVITY = 17; // personaj uchun: sakrash ogir va tabiiy korinadi
const PAD = 0.02; // personaj devorlar bilan shuncha oraliq saqlaydi

// toqnashuv qatlamlari (jismlar)
const WALL = 0; // yer va katta tosiqlar: kamera ham uradi
const SMALL = 1; // mebel, ustun, mayda tosiqlar
const DOOR = 2; // eshik tabaqalari (kinematik)
const PROP = 3; // yashik, qop, chelak (dinamik)
const ACTOR = 4; // ot, mol, odam (kinematik)
const CAM = 5; // faqat kamera nuri uradi (uy tomlari)
// sorov qatlamlari (jism emas): kim nimani "koradi"
const Q_BODY = 6, Q_CLEAR = 7, Q_SOLID = 8, Q_EYE = 9, Q_PROP = 10, Q_SEAT = 11;
const COLLIDES = [
  [PROP, WALL], [PROP, SMALL], [PROP, DOOR], [PROP, PROP], [PROP, ACTOR],
  ...[WALL, SMALL, DOOR, PROP, ACTOR].map((l) => [Q_BODY, l]),
  ...[WALL, SMALL, DOOR, PROP].map((l) => [Q_CLEAR, l]),
  ...[WALL, SMALL, DOOR].map((l) => [Q_SOLID, l]),
  [Q_EYE, WALL], [Q_EYE, CAM], [Q_PROP, PROP],
  ...[WALL, SMALL, PROP].map((l) => [Q_SEAT, l]),
];
const LAYERS = 12;
const NEAR = 30; // shu radiusdan yaqin ot/mol/odamlarning jismi boladi

let Jolt;

export async function createPhysics(terrain, solids) {
  Jolt ??= await initJolt();
  return new Physics(terrain, solids);
}

class Physics {
  constructor(terrain, solids) {
    const pairs = new Jolt.ObjectLayerPairFilterTable(LAYERS);
    for (const [a, b] of COLLIDES) pairs.EnableCollision(a, b);
    // qozgalmas va qozgaluvchi jismlar alohida daraxtda: katta xaritada qadam arzon
    const broad = [new Jolt.BroadPhaseLayer(0), new Jolt.BroadPhaseLayer(1)];
    const map = new Jolt.BroadPhaseLayerInterfaceTable(LAYERS, 2);
    for (let l = 0; l < LAYERS; l++) map.MapObjectToBroadPhaseLayer(l, broad[l === DOOR || l === PROP || l === ACTOR ? 1 : 0]);
    const settings = new Jolt.JoltSettings();
    settings.mMaxBodies = 24000;
    settings.mMaxBodyPairs = 24000;
    settings.mMaxContactConstraints = 8000;
    settings.mObjectLayerPairFilter = pairs;
    settings.mBroadPhaseLayerInterface = map;
    settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(map, 2, pairs, LAYERS);
    this.jolt = new Jolt.JoltInterface(settings);
    Jolt.destroy(settings);
    this.system = this.jolt.GetPhysicsSystem();
    this.bodies = this.system.GetBodyInterface();
    this.query = this.system.GetNarrowPhaseQuery();

    // qayta ishlatiladigan vaqtinchalik obyektlar
    this.v = new Jolt.Vec3(0, 0, 0);
    this.w = new Jolt.Vec3(0, 0, 0);
    this.r = new Jolt.RVec3(0, 0, 0);
    this.quat = new Jolt.Quat(0, 0, 0, 1);
    this.one = new Jolt.Vec3(1, 1, 1);
    this.zero = new Jolt.RVec3(0, 0, 0);
    this.ray = new Jolt.RRayCast();
    this.raySettings = new Jolt.RayCastSettings();
    this.raySettings.mTreatConvexAsSolid = false;
    this.rayHit = new Jolt.CastRayClosestHitCollisionCollector();
    this.shapeSettings = new Jolt.CollideShapeSettings();
    this.anyHit = new Jolt.CollideShapeAnyHitCollisionCollector();
    this.allHits = new Jolt.CollideShapeAllHitCollisionCollector();
    this.bodyFilter = new Jolt.BodyFilter();
    this.shapeFilter = new Jolt.ShapeFilter();
    this.filters = [];
    this.capsules = new Map();
    this.boxes = new Map();

    this.movers = [];
    this.props = [];
    this.propById = new Map();
    this.doors = [];
    this.actors = [];
    this.rest = 0;

    this.addTerrain(terrain);
    for (const s of solids) {
      if (s.flag === "keep") continue; // faqat hayvon va otlar uchun chegara
      // kamera faqat katta tosiqlarda yaqinlashadi
      const big = s.r === undefined && s.h > 2.2 && Math.max(s.hw, s.hd) > 0.8;
      const layer = s.flag === "cam" ? CAM : big ? WALL : SMALL;
      const shape = s.r !== undefined ? this.cylinder(s.h / 2, s.r) : this.boxShape(s.hw, s.h / 2, s.hd);
      s.body = this.addBody(shape, s.x, s.base + s.h / 2, s.z, s.rot ?? 0, Jolt.EMotionType_Static, layer);
    }
    this.system.OptimizeBroadPhase();
  }

  /** Kesilgan daraxt tanasi: to'qnashuvdan vaqtincha olib tashlanadi. */
  removeSolid(s) {
    if (s.off) return;
    s.off = true;
    if (s.body) this.bodies.RemoveBody(s.body);
  }

  restoreSolid(s) {
    if (!s.off) return;
    s.off = false;
    if (s.body) this.bodies.AddBody(s.body, Jolt.EActivation_DontActivate);
  }

  /** Yer: 150 m li bolaklarga bolingan uchburchakli tor (chetlari avtomatik silliqlanadi). */
  addTerrain({ vertices, indices }) {
    const cells = new Map();
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
      const key = `${Math.floor((vertices[a] + vertices[b] + vertices[c]) / 450)},${Math.floor((vertices[a + 2] + vertices[b + 2] + vertices[c + 2]) / 450)}`;
      (cells.get(key) ?? cells.set(key, []).get(key)).push(a, b, c);
    }
    for (const tri of cells.values()) {
      const list = new Jolt.TriangleList();
      list.resize(tri.length / 3);
      for (let k = 0; k < tri.length / 3; k++) {
        const t = list.at(k);
        for (let q = 0; q < 3; q++) {
          const v = t.get_mV(q), at = tri[k * 3 + q];
          v.x = vertices[at];
          v.y = vertices[at + 1];
          v.z = vertices[at + 2];
        }
      }
      const materials = new Jolt.PhysicsMaterialList();
      const settings = new Jolt.MeshShapeSettings(list, materials);
      this.addBody(settings.Create().Get(), 0, 0, 0, 0, Jolt.EMotionType_Static, WALL);
      Jolt.destroy(settings);
      Jolt.destroy(materials);
      Jolt.destroy(list);
    }
  }

  boxShape(hw, hh, hd) {
    const key = `${hw.toFixed(3)},${hh.toFixed(3)},${hd.toFixed(3)}`;
    let shape = this.boxes.get(key);
    if (!shape) {
      this.v.Set(hw, hh, hd);
      shape = new Jolt.BoxShape(this.v, Math.min(0.02, hw * 0.5, hh * 0.5, hd * 0.5));
      shape.AddRef();
      this.boxes.set(key, shape);
    }
    return shape;
  }

  cylinder(half, radius) {
    return new Jolt.CylinderShape(half, radius, Math.min(0.02, radius * 0.5, half * 0.5));
  }

  capsule(half, radius) {
    const key = `${half},${radius}`;
    let shape = this.capsules.get(key);
    if (!shape) {
      shape = new Jolt.CapsuleShape(half, radius);
      shape.AddRef();
      this.capsules.set(key, shape);
    }
    return shape;
  }

  addBody(shape, x, y, z, rot, motion, layer) {
    this.r.Set(x, y, z);
    this.quat.Set(0, Math.sin(rot / 2), 0, Math.cos(rot / 2));
    const settings = new Jolt.BodyCreationSettings(shape, this.r, this.quat, motion, layer);
    const id = this.bodies.CreateAndAddBody(settings, Jolt.EActivation_DontActivate);
    // qaytgan qiymat vaqtinchalik: nusxasini saqlaymiz
    const copy = new Jolt.BodyID(id.GetIndexAndSequenceNumber());
    Jolt.destroy(settings);
    return copy;
  }

  /** Shu qatlam nimani korishini belgilaydigan filtrlar (bir marta yaratiladi). */
  filter(layer) {
    return (this.filters[layer] ??= [
      new Jolt.DefaultBroadPhaseLayerFilter(this.jolt.GetObjectVsBroadPhaseLayerFilter(), layer),
      new Jolt.DefaultObjectLayerFilter(this.jolt.GetObjectLayerPairFilter(), layer),
      this.bodyFilter,
      this.shapeFilter,
    ]);
  }

  /** from dan to gacha nur: birinchi urilgan joy ulushi (0..1) yoki null. */
  cast(x, y, z, dx, dy, dz, layer) {
    this.r.Set(x, y, z);
    this.v.Set(dx, dy, dz);
    this.ray.mOrigin = this.r;
    this.ray.mDirection = this.v;
    this.rayHit.Reset();
    this.query.CastRay(this.ray, this.raySettings, this.rayHit, ...this.filter(layer));
    return this.rayHit.HadHit() ? this.rayHit.mHit.mFraction : null;
  }

  overlap(shape, x, y, z, collector, layer) {
    this.r.Set(x, y, z);
    collector.Reset();
    this.query.CollideShape(shape, this.one, Jolt.RMat44.prototype.sTranslation(this.r), this.shapeSettings, this.zero, collector, ...this.filter(layer));
    return collector.HadHit();
  }

  /** Surib, turtib yuborsa boladigan narsalar (yashik, qop, chelak). */
  addProps(scene, models, list) {
    const byName = new Map();
    for (const item of list) (byName.get(item.name) ?? byName.set(item.name, []).get(item.name)).push(item);
    for (const [name, items] of byName) {
      let mesh;
      models[name].updateMatrixWorld(true);
      models[name].traverse((n) => { if (n.isMesh) mesh = n; });
      const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geometry.computeBoundingBox();
      const size = geometry.boundingBox.getSize(new THREE.Vector3()), mid = geometry.boundingBox.getCenter(new THREE.Vector3());
      const inst = new THREE.InstancedMesh(geometry, clay(), items.length);
      inst.castShadow = inst.receiveShadow = true;
      inst.frustumCulled = false;
      scene.add(inst);

      this.v.Set(size.x / 2 * 0.94, size.y / 2, size.z / 2 * 0.94);
      const box = new Jolt.BoxShapeSettings(this.v, 0.02);
      this.w.Set(mid.x, mid.y, mid.z);
      this.quat.Set(0, 0, 0, 1);
      const offset = new Jolt.RotatedTranslatedShapeSettings(this.w, this.quat, box);
      const shape = offset.Create().Get();
      shape.AddRef();
      const mass = size.x * size.y * size.z * (name === "qop" ? 130 : 55); // haqiqiy ogirlik

      items.forEach((it, i) => {
        const y = height(it.x, it.z) + it.level * (size.y + 0.005) + 0.005;
        this.r.Set(it.x, y, it.z);
        this.quat.Set(0, Math.sin(it.rot / 2), 0, Math.cos(it.rot / 2));
        const settings = new Jolt.BodyCreationSettings(shape, this.r, this.quat, Jolt.EMotionType_Dynamic, PROP);
        settings.mFriction = 0.75;
        settings.mRestitution = 0.15;
        settings.mLinearDamping = 0.2;
        settings.mAngularDamping = 0.4;
        settings.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
        settings.mMassPropertiesOverride.mMass = mass;
        const body = this.bodies.CreateBody(settings);
        Jolt.destroy(settings);
        this.bodies.AddBody(body.GetID(), Jolt.EActivation_DontActivate);
        const key = body.GetID().GetIndexAndSequenceNumber();
        const prop = {
          body, id: new Jolt.BodyID(key), mass, inst, i, moving: false,
          p: new THREE.Vector3(it.x, y, it.z), q: new THREE.Quaternion(0, this.quat.GetY(), 0, this.quat.GetW()),
          at: new THREE.Vector3(), turn: new THREE.Quaternion(),
        };
        prop.at.copy(prop.p);
        prop.turn.copy(prop.q);
        this.props.push(prop);
        this.propById.set(key, prop);
        this.sync(prop, 1);
      });
    }
    this.system.OptimizeBroadPhase();
  }

  /** alpha: oldingi va hozirgi fizika qadami orasidagi ulush. */
  sync({ inst, i, p, q, at, turn }, alpha) {
    inst.setMatrixAt(i, M.compose(P.lerpVectors(p, at, alpha), Q.slerpQuaternions(q, turn, alpha), ONE));
    inst.instanceMatrix.needsUpdate = true;
  }

  read({ body, at, turn }) {
    const p = body.GetPosition();
    at.set(p.GetX(), p.GetY(), p.GetZ());
    const r = body.GetRotation();
    turn.set(r.GetX(), r.GetY(), r.GetZ(), r.GetW());
  }

  mover(radius, half, mass, climb, strength) {
    const mover = new Mover(this, radius, half, mass, climb, strength);
    this.movers.push(mover);
    return mover;
  }

  /** Qo'zg'almas quti (jihoz, tungi darvoza). enable(false) bilan olib turiladi. */
  solid(hw, hh, hd, x, y, z, rot = 0) {
    const id = this.addBody(this.boxShape(hw, hh, hd), x, y, z, rot, Jolt.EMotionType_Static, SMALL);
    let on = true;
    return {
      enable: (want) => {
        if (want === on) return;
        on = want;
        if (want) this.bodies.AddBody(id, Jolt.EActivation_DontActivate);
        else this.bodies.RemoveBody(id);
      },
    };
  }

  /** Burib qoyiladigan eshik tabaqasi: burilayotganda narsa va odamni haqiqiy itaradi. */
  door(hw, hh, hd) {
    const id = this.addBody(this.boxShape(hw, hh, hd), 0, -100, 0, 0, Jolt.EMotionType_Kinematic, DOOR);
    const door = { id, x: 0, y: 0, z: 0, q: new THREE.Quaternion(), placed: false, pending: false, moving: false };
    this.doors.push(door);
    return {
      set: (x, y, z, q) => {
        Object.assign(door, { x, y, z });
        door.q.copy(q);
        if (door.placed) { door.pending = true; return; }
        door.placed = true;
        this.r.Set(x, y, z);
        this.quat.Set(q.x, q.y, q.z, q.w);
        this.bodies.SetPositionAndRotation(id, this.r, this.quat, Jolt.EActivation_DontActivate);
      },
    };
  }

  stepDoors() {
    for (const door of this.doors) {
      if (door.pending) {
        this.r.Set(door.x, door.y, door.z);
        this.quat.Set(door.q.x, door.q.y, door.q.z, door.q.w);
        this.bodies.MoveKinematic(door.id, this.r, this.quat, STEP);
        door.pending = false;
        door.moving = true;
      } else if (door.moving) {
        this.stop(door.id);
        door.moving = false;
      }
    }
  }

  /** Kinematik jismning tezligini nolga tushiradi. */
  stop(id) {
    this.v.Set(0, 0, 0);
    this.bodies.SetLinearAndAngularVelocity(id, this.v, this.v);
    this.bodies.DeactivateBody(id);
  }

  /**
   * Ot, mol yoki odam jismi. parts: [[x, z, radius], ...] - modelning ozining koordinatasida,
   * tall: boyi. get(): joyi va burilishi olinadigan obyekt yoki null (jism olib turiladi).
   */
  actor(parts, tall, get, horse = false) {
    const compound = new Jolt.StaticCompoundShapeSettings();
    this.quat.Set(0, 0, 0, 1);
    for (const [x, z, radius] of parts) {
      this.w.Set(x, tall / 2, z);
      compound.AddShapeShape(this.w, this.quat, this.capsule(Math.max(0.02, tall / 2 - radius), radius), 0);
    }
    let shape;
    if (parts.length > 1) shape = compound.Create().Get();
    else {
      const [x, z, radius] = parts[0];
      this.w.Set(x, tall / 2, z);
      const one = new Jolt.RotatedTranslatedShapeSettings(this.w, this.quat, new Jolt.CapsuleShapeSettings(Math.max(0.02, tall / 2 - radius), radius));
      shape = one.Create().Get();
    }
    shape.AddRef();
    const id = this.addBody(shape, 0, -100, 0, 0, Jolt.EMotionType_Kinematic, ACTOR);
    this.bodies.RemoveBody(id);
    Jolt.destroy(compound);
    this.actors.push({ id, get, parts, tall, horse, added: false, moving: false, x: 0, y: 0, z: 0, yaw: 0 });
  }

  /** Yaqindagi mol va odamlar doiralari (ot gavdasi ular ichiga kirmasligi uchun). */
  circles(x, z, reach, out = []) {
    for (const a of this.actors) {
      if (a.horse || !a.added || Math.abs(a.x - x) > reach || Math.abs(a.z - z) > reach) continue;
      const c = Math.cos(a.yaw), s = Math.sin(a.yaw);
      for (const [px, pz, r] of a.parts) out.push({ x: a.x + px * c + pz * s, z: a.z - px * s + pz * c, r, top: a.y + a.tall });
    }
    return out;
  }

  /** Chopayotgan ot yolidagi yashik va qoplarni uchirib yuboradi (yonga va oldinga). */
  shove(x, y, z, radius, fx, fz, speed) {
    this.sphere ??= new Map();
    let shape = this.sphere.get(radius);
    if (!shape) {
      shape = new Jolt.SphereShape(radius);
      shape.AddRef();
      this.sphere.set(radius, shape);
    }
    if (!this.overlap(shape, x, y, z, this.allHits, Q_PROP)) return;
    const hits = this.allHits.mHits;
    const struck = new Set();
    for (let k = 0; k < hits.size(); k++) struck.add(hits.at(k).mBodyID2.GetIndexAndSequenceNumber());
    for (const key of struck) {
      const prop = this.propById.get(key);
      const v = this.bodies.GetLinearVelocity(prop.id);
      if (v.GetX() * fx + v.GetZ() * fz > speed * 0.6) continue; // allaqachon uchib ketyapti
      // qaysi tomonda tursa, oshanga otiladi
      const side = (prop.at.x - x) * fz - (prop.at.z - z) * fx < 0 ? -0.6 : 0.6;
      const push = prop.mass * Math.min(7, speed * 0.8);
      this.v.Set((fx + fz * side) * push, push * 0.3, (fz - fx * side) * push);
      this.bodies.AddImpulse(prop.id, this.v);
    }
  }

  /** Yaqindagi jonzotlarning jismini ularning ketidan yurgizadi. */
  stepActors(focus) {
    for (const a of this.actors) {
      const root = a.get();
      const p = root?.position;
      const want = !!p && root.visible !== false && !!focus && Math.abs(p.x - focus.x) < NEAR && Math.abs(p.z - focus.z) < NEAR;
      if (!want) {
        if (a.added) { this.bodies.RemoveBody(a.id); a.added = false; }
        continue;
      }
      const yaw = root.rotation.y;
      const moved = Math.abs(p.x - a.x) + Math.abs(p.y - a.y) + Math.abs(p.z - a.z) + Math.abs(yaw - a.yaw);
      const jumped = !a.added || Math.abs(p.x - a.x) + Math.abs(p.z - a.z) > 1.2;
      if (!jumped && moved < 0.002) {
        if (a.moving) { this.stop(a.id); a.moving = false; }
        continue;
      }
      this.r.Set(p.x, p.y, p.z);
      this.quat.Set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
      if (jumped) {
        this.bodies.SetPositionAndRotation(a.id, this.r, this.quat, Jolt.EActivation_DontActivate);
        if (!a.added) { this.bodies.AddBody(a.id, Jolt.EActivation_DontActivate); a.added = true; }
        this.stop(a.id);
        a.moving = false;
      } else {
        this.bodies.MoveKinematic(a.id, this.r, this.quat, STEP);
        a.moving = true;
      }
      a.x = p.x; a.y = p.y; a.z = p.z; a.yaw = yaw;
    }
  }

  /** Shu joyga odam (kapsula) sigadimi: devor, mebel yoki yashik yoqmi. */
  clear(x, y, z, radius = 0.3, half = 0.55) {
    return !this.overlap(this.capsule(half, radius), x, y + radius + half + 0.08, z, this.anyHit, Q_CLEAR);
  }

  /** Ikki nuqta orasida devor bormi (jonzot va narsalarsiz). */
  blocked(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    if (Math.hypot(dx, dy, dz) < 0.01) return false;
    return this.cast(from.x, from.y, from.z, dx, dy, dz, Q_SOLID) !== null;
  }

  /** Kamera uchun: from dan to gacha devor/yer bormi. 0..1 qaytaradi. */
  sight(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const length = Math.hypot(dx, dy, dz);
    if (length < 0.01) return 1;
    const hit = this.cast(from.x, from.y, from.z, dx, dy, dz, Q_EYE);
    return hit === null ? 1 : Math.max(0.12, hit - 0.3 / length);
  }

  /** (x, z) da y dan 0.25..0.8 m balandda otirsa boladigan yuza bormi: balandligini qaytaradi. */
  seat(x, y, z) {
    const hit = this.cast(x, y + 0.95, z, 0, -0.95, 0, Q_SEAT);
    if (hit === null) return null;
    const rise = 0.95 * (1 - hit);
    return rise > 0.22 && rise < 0.82 ? y + rise : null; // yashik balandligi ~0.76 m
  }

  /** Asbob zarbasi: shu nuqta atrofidagi yashik, qop, chelaklar haqiqiy turtiladi. */
  strike(x, y, z, radius, dx, dz, speed = 1.6) {
    this.sphere ??= new Map();
    let shape = this.sphere.get(radius);
    if (!shape) {
      shape = new Jolt.SphereShape(radius);
      shape.AddRef();
      this.sphere.set(radius, shape);
    }
    this.overlap(shape, x, y, z, this.allHits, Q_PROP);
    const hits = this.allHits.mHits;
    const struck = new Set();
    for (let k = 0; k < hits.size(); k++) struck.add(hits.at(k).mBodyID2.GetIndexAndSequenceNumber());
    for (const key of struck) {
      const prop = this.propById.get(key);
      const push = Math.min(45, prop.mass * speed); // ogir qop kam siljiydi
      this.v.Set(dx * push, push * 0.25, dz * push);
      this.bodies.AddImpulse(prop.id, this.v);
    }
    return struck.size;
  }

  /**
   * Qatiy 1/60 qadam bilan yuritadi, korinish esa ikki qadam orasida silliqlanadi:
   * kadr tezligi qanday bolsa ham harakat tekis korinadi.
   */
  step(dt, focus) {
    this.rest += Math.min(dt, 0.1);
    while (this.rest >= STEP - 1e-6) {
      this.rest -= STEP;
      this.stepDoors();
      this.stepActors(focus);
      for (const mover of this.movers) mover.advance(STEP);
      for (const prop of this.props) {
        const active = prop.body.IsActive();
        if (!active && !prop.moving) continue;
        prop.moving = true;
        prop.p.copy(prop.at);
        prop.q.copy(prop.turn);
      }
      this.jolt.Step(STEP, 1);
      for (const prop of this.props) {
        if (!prop.moving && !prop.body.IsActive()) continue;
        if (!prop.moving) { prop.moving = true; prop.p.copy(prop.at); prop.q.copy(prop.turn); }
        this.read(prop);
        const { at } = prop;
        // yerdan otib ketgan bolsa qaytaramiz
        if (at.y < height(at.x, at.z) - 2) {
          this.r.Set(at.x, height(at.x, at.z) + 1, at.z);
          this.bodies.SetPosition(prop.id, this.r, Jolt.EActivation_Activate);
        }
      }
    }
    const alpha = THREE.MathUtils.clamp(this.rest / STEP, 0, 1);
    for (const mover of this.movers) mover.pos.lerpVectors(mover.prev, mover.curr, alpha);
    for (const prop of this.props) {
      if (!prop.moving) continue;
      if (prop.body.IsActive()) this.sync(prop, alpha);
      else {
        // toxtadi: oxirgi holatini chizib qoyamiz
        prop.moving = false;
        this.sync(prop, 1);
        prop.p.copy(prop.at);
        prop.q.copy(prop.turn);
      }
    }
  }
}

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

/** Personaj (odam yoki otliq): Jolt CharacterVirtual - devorda sirpanadi, zinaga chiqadi, narsani suradi. */
class Mover {
  constructor(physics, radius, half, mass, climb, strength = mass * 4) {
    this.physics = physics;
    this.radius = radius;
    this.climb = climb;

    const settings = new Jolt.CharacterVirtualSettings();
    const up = new Jolt.Vec3(0, half + radius, 0), none = new Jolt.Quat(0, 0, 0, 1);
    const shape = new Jolt.RotatedTranslatedShapeSettings(up, none, new Jolt.CapsuleShapeSettings(half, radius));
    settings.mShape = shape.Create().Get();
    settings.mSupportingVolume = new Jolt.Plane(Jolt.Vec3.prototype.sAxisY(), -radius);
    settings.mMaxSlopeAngle = 0.87;
    settings.mMass = mass;
    settings.mMaxStrength = strength; // narsalarni shuncha kuch bilan suradi (N)
    settings.mCharacterPadding = PAD;
    settings.mEnhancedInternalEdgeRemoval = true; // tekis yerda uchburchak chetiga ilinmaydi
    this.character = new Jolt.CharacterVirtual(settings, physics.zero, none, physics.system);
    this.extended = new Jolt.ExtendedUpdateSettings();
    this.extended.mWalkStairsStepUp = new Jolt.Vec3(0, climb, 0);
    this.extended.mStickToFloorStepDown = new Jolt.Vec3(0, -0.45, 0);
    // yashik yoki chelak yonida "zinaga chiqish" ochiriladi: ustiga chiqib ketmasdan suriladi
    this.flat = new Jolt.ExtendedUpdateSettings();
    this.flat.mWalkStairsStepUp = new Jolt.Vec3(0, 0, 0);
    this.flat.mStickToFloorStepDown = new Jolt.Vec3(0, -0.45, 0);
    this.lift = half + radius;
    this.wide = new Jolt.CapsuleShape(half, radius + 0.12);
    this.wide.AddRef();
    this.gravity = new Jolt.Vec3(0, -GRAVITY, 0);
    this.velocity = new Jolt.Vec3(0, 0, 0);
    this.at = new Jolt.RVec3(0, 0, 0);

    this.vx = this.vz = this.vy = 0;
    this.speed = 0;
    this.grounded = true;
    this.airTime = 0;
    this.enabled = true;
    this.constrain = null; // (keyingi oyoq nuqtasi) => ozgartirishi mumkin
    this.pos = new THREE.Vector3(); // ekranda korinadigan (silliqlangan) joy
    this.prev = new THREE.Vector3();
    this.curr = new THREE.Vector3();
  }

  setEnabled(on) {
    this.enabled = on;
  }

  place(x, y, z) {
    this.at.Set(x, y, z);
    this.character.SetPosition(this.at);
  }

  refresh() {
    this.character.RefreshContacts(...this.physics.filter(Q_BODY), this.physics.jolt.GetTempAllocator());
  }

  teleport(x, y, z) {
    this.place(x, y, z);
    this.velocity.Set(0, 0, 0);
    this.character.SetLinearVelocity(this.velocity);
    this.refresh();
    this.pos.set(x, y, z);
    this.prev.copy(this.pos);
    this.curr.copy(this.pos);
    this.vx = this.vz = this.vy = this.speed = this.airTime = 0;
    this.grounded = true;
  }

  /** Tezlikni saqlagan holda ozgina surish (burilganda devordan yon berish). */
  teleportKeep(feet) {
    this.place(feet.x, feet.y, feet.z);
    const dx = feet.x - this.curr.x, dz = feet.z - this.curr.z;
    this.prev.x += dx;
    this.prev.z += dz;
    this.curr.copy(feet);
    this.pos.x += dx;
    this.pos.z += dz;
  }

  /** Yerdan uzilgandan keyin ham qisqa muddat sakrashga ruxsat beriladi. */
  jump(power) {
    if (this.grounded || (this.airTime < 0.12 && this.vy <= 0)) {
      this.vy = power;
      this.grounded = false;
      this.airTime = 1;
      return true;
    }
    return false;
  }

  advance(dt) {
    if (!this.enabled) return;
    this.vy = this.grounded && this.vy <= 0 ? 0 : Math.max(-30, this.vy - GRAVITY * dt);
    const c = this.character;
    this.velocity.Set(this.vx, this.vy, this.vz);
    c.SetLinearVelocity(this.velocity);
    const nearProp = this.physics.overlap(this.wide, this.curr.x, this.curr.y + this.lift + 0.04, this.curr.z, this.physics.anyHit, Q_PROP);
    // zinaga faqat yerda yurib chiqiladi: aks holda sakraganda baland devor ustidan oshib ketadi
    c.ExtendedUpdate(dt, this.gravity, nearProp || !this.grounded || this.vy > 0 ? this.flat : this.extended, ...this.physics.filter(Q_BODY), this.physics.jolt.GetTempAllocator());
    const q = c.GetPosition();
    const x = q.GetX(), y = q.GetY(), z = q.GetZ();
    this.grounded = this.vy <= 0 && c.GetGroundState() === Jolt.EGroundState_OnGround;
    const rose = y - this.curr.y;
    // shiftga urilsa yuqoriga harakat tugaydi; tosiqqa osilib qolsa tushish tezligi yigilmaydi
    if (this.vy > 0 && rose < this.vy * dt * 0.4) this.vy = 0;
    if (!this.grounded && this.vy < -4 && rose > this.vy * dt * 0.3) this.vy = -4;
    if (this.grounded) { this.vy = 0; this.airTime = 0; } else this.airTime += dt;
    this.speed = Math.hypot(x - this.curr.x, z - this.curr.z) / dt;

    const feet = F.set(THREE.MathUtils.clamp(x, -LIMIT, LIMIT), y, THREE.MathUtils.clamp(z, -LIMIT, LIMIT));
    // yer ostiga tushib ketmaydi. Tor uchburchaklari tog'da height() dan ancha past bolishi mumkin,
    // shuning uchun chegara pastroq: aks holda personaj havoda osilib qoladi
    feet.y = Math.max(feet.y, height(feet.x, feet.z) - 1.5);
    this.constrain?.(feet);
    if (Math.abs(feet.x - x) + Math.abs(feet.y - y) + Math.abs(feet.z - z) > 1e-4) this.place(feet.x, feet.y, feet.z);
    this.prev.copy(this.curr);
    this.curr.copy(feet);
  }
}

const F = new THREE.Vector3();
