// Vazifalar: tomorqadan boshlab shahar yo'liga pul yig'ishgacha.
// Oxirgi summa sigir (≈900 000) olingandan keyin qisqa vaqtda yig'iladigan qilib tanlangan. Faqat mantiq (grafika yo'q).
import { ITEMS, price } from "./life.js";

const YARD = { x: 0, z: -6 };
const BAZAAR = { x: 30, z: 37.2 };
const LIVESTOCK = { x: 25, z: 151.4 };

const sum = (life, keys) => keys.reduce((total, key) => total + (life.stats[key] ?? 0), 0);
const owns = (kind) => (life) => (life.animals.some((a) => a.kind === kind) ? 1 : 0);
const penned = (kind) => (life) => (life.animals.some((a) => a.kind === kind && !a.follow && Math.abs(a.x) < 20 && a.z > -24 && a.z < 7) ? 1 : 0);

// stat: vazifa boshlangandan keyingi hisob; now: hozirgi holat (oldin bajarilgan bo'lsa ham o'tadi)
export const QUESTS = [
  { id: "orim", title: "Bug‘doy o‘ring", hint: "O‘roqni tanlang (6), pishgan bug‘doy oldida F bosing: bog‘lam yerga tushadi.", at: { x: 27.6, z: -18.6 }, stat: ["harvest_bugdoy"], need: 6, reward: 10000 },
  { id: "sotuv", title: "Bozorda bug‘doy soting", hint: "Bog‘lamni E bilan belga oling (yoki H: ot chaqirib, otga bog‘lang), bozorda rasta oldida E bosib soting.", at: BAZAAR, stat: ["sold_bugdoy"], need: 6, reward: 15000 },
  { id: "ekish", title: "Urug‘ eking", hint: "Urug‘ni tanlang (4), tomorqadagi chopilgan bo‘sh egatda F bosing.", at: { x: 35.4, z: -9 }, stat: ["sown"], need: 4, reward: 8000 },
  { id: "sugorish", title: "Ekinni sug‘oring", hint: "Tomorqa boshidagi to‘g‘onni oching (E): ariqdan suv keladi. Leyka (5) bilan ham bo‘ladi.", at: { x: 31.8, z: 10.8 }, stat: ["watered"], need: 3, reward: 8000 },
  { id: "tanishuv", title: "Mahalla bilan tanishing", hint: "Odamlar yoniga boring va T bosing: uchta gap ayting.", at: { x: -24, z: 36 }, stat: ["talked"], need: 3, reward: 10000 },
  { id: "ot", title: "Otda yaylovga boring", hint: "Hovlidagi otga E bilan mining va yaylovga chopib boring.", at: { x: -64, z: 180 }, now: (life, ctx) => (ctx.mounted && Math.hypot(ctx.x + 64, ctx.z - 180) < 20 ? 1 : 0), need: 1, reward: 20000 },
  { id: "tovuq", title: "Tovuq sotib oling", hint: "Chorva bozorida sotuvchi oldida E bosing.", at: LIVESTOCK, now: owns("tovuq"), need: 1, reward: 10000 },
  { id: "katak", title: "Tovuqni hovliga olib keling", hint: "Tovuq ortingizdan ergashadi. Hovlida uning yonida E bosib qoldiring.", at: YARD, now: penned("tovuq"), need: 1, reward: 15000 },
  { id: "uyqu", title: "Uyda uxlang", hint: "Uyga kiring va karavot oldida E bosing.", at: { x: -4, z: -19 }, stat: ["slept"], need: 1, reward: 10000 },
  { id: "tuxum", title: "Tuxum yoki sut soting", hint: "Hovlidagi mol har yangi kunda mahsulot beradi. Bozorda soting.", at: BAZAAR, stat: ["sold_tuxum", "sold_sut"], need: 1, reward: 15000 },
  { id: "asal", title: "Asal oling", hint: "Hovlingiz g‘arbidagi uyalar oldida E bosing: avval oching, keyin asal oling.", at: { x: -25.5, z: 5.2 }, stat: ["honey"], need: 1, reward: 30000 },
  { id: "jamgarma", title: "300 000 so‘m jamg‘aring", hint: "Ekin eking, asal oling va bozorda soting.", at: BAZAAR, now: (life) => life.money + (life.story?.paid ?? 0), need: 300000, reward: 40000, money: true },
  { id: "echki", title: "Echki sotib oling", hint: "Chorva bozoriga boring va E bosing.", at: LIVESTOCK, now: owns("echki"), need: 1, reward: 50000 },
  { id: "sigir", title: "Sigir sotib oling", hint: "Sigir har kuni sut beradi. Chorva bozoridan oling.", at: LIVESTOCK, now: owns("sigir"), need: 1, reward: 100000 },
  { id: "gosht", title: "Go‘sht savdosi qiling", hint: "Molni so‘yishxonaga yetaklang, qassobga topshiring, go‘shtni sotuvchining “Sotish” bo‘limida soting.", at: { x: 52, z: 20.6 }, stat: ["sold_gosht"], need: 5, reward: 100000 },
  { id: "shahar", title: "Shahar yo‘li puli: 1 000 000 so‘m", hint: "Qo‘lda 1 000 000 so‘m yig‘ing va qarzni to‘liq uzing: shunda shahar mashinasi keladi.", at: BAZAAR, now: (life) => life.money, need: 1000000, reward: 200000, money: true },
];

// zanjir tugagach: har kuni bitta buyurtma, ustama haq bilan
const ORDERS = [["bugdoy", 12], ["pomidor", 12], ["sabzi", 9], ["karam", 4], ["qovun", 4], ["asal", 2], ["tuxum", 6], ["sut", 4]];

export function rankOf(done) {
  return done >= 16 ? "Katta boy" : done >= 13 ? "Chorvador" : done >= 8 ? "Dehqon" : done >= 3 ? "Mahallaning yigiti" : "Yangi kelgan";
}

export class Quests {
  /** hooks: done(vazifa), next(vazifa) */
  constructor(life, hooks = {}) {
    this.life = life;
    this.hooks = hooks;
    if (!life.quest) life.quest = { i: 0, base: 0 };
  }

  get done() { return Math.min(this.life.quest.i, QUESTS.length); }

  /** Hozirgi vazifa (zanjirdagi yoki bugungi buyurtma). */
  get current() {
    const q = this.life.quest;
    if (q.i < QUESTS.length) return QUESTS[q.i];
    if (q.order?.day !== this.life.day) {
      const [item, need] = ORDERS[this.life.day % ORDERS.length];
      q.order = { day: this.life.day, item, need, paid: false };
      q.base = sum(this.life, [`sold_${item}`]);
    }
    const { item, need, paid } = q.order;
    const name = ITEMS[item].name.replace(/ \(kg\)/, "").toLowerCase();
    if (paid) return { id: "tanaffus", title: "Bugungi buyurtma bajarildi", hint: "Ertaga yangi buyurtma bo‘ladi.", at: null, now: () => 0, need: 1, reward: 0 };
    return { id: "buyurtma", title: `Buyurtma: ${need} ta ${name} soting`, hint: "Bugun ulgursangiz, ustama haq olasiz.", at: BAZAAR, stat: [`sold_${item}`], need, reward: Math.round((price(item, this.life.day, false) * need) / 2) };
  }

  /** ctx: {x, z, mounted} */
  progress(ctx, quest = this.current) {
    const value = quest.stat ? sum(this.life, quest.stat) - this.life.quest.base : quest.now(this.life, ctx);
    return Math.max(0, Math.min(quest.need, value));
  }

  update(ctx) {
    const quest = this.current;
    if (this.progress(ctx, quest) < quest.need) return false;
    const q = this.life.quest;
    this.life.money += quest.reward;
    if (q.i < QUESTS.length) {
      q.i += 1;
      const next = QUESTS[q.i];
      q.base = next?.stat ? sum(this.life, next.stat) : 0;
    } else q.order.paid = true;
    this.hooks.done?.(quest);
    return true;
  }
}
