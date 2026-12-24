// Kambag'allik: pul topmagan odam ozib, xor bo'ladi va yolvorib qarz so'raydi. Sizdan ham so'rashadi.
const DUE = 4; // qarzni qaytarish muddati (kun)
const HANDOUT = 5000;
const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const PLEAS = [
  "Uka, yolvoraman, ozgina qarz berib turing, bolalarim och…",
  "Ikki kundan beri tuz totganim yo‘q. Besh ming bo‘lsa ham bering.",
  "Ish topolmayapman, uka. Qarzga besh ming bering, Xudo haqi qaytaraman.",
];

export class Poverty {
  /** hooks: toast(), shout(c, matn, kayfiyat), perform(clip, sekund, keyin), honor(n), changed() */
  constructor({ social, people, hero, life, hooks }) {
    Object.assign(this, { social, people, hero, life, hooks });
    life.loans ??= {}; // siz olgan qarzlar
    life.lent ??= []; // siz bergan qarzlar
    this.asked = new Map(); // odam -> oxirgi so'rov kuni
    people.poor = () => this.poor;
  }

  /** Ketma-ket ikki kun to'liq pul topmagan va cho'ntagi bo'sh. */
  get poor() {
    return (this.life.toil?.idle ?? 0) >= 3 && this.life.money < 15000;
  }

  track() {
    const life = this.life, earned = life.stats?.earned ?? 0;
    const toil = (life.toil ??= { day: life.day, earned, idle: 0 });
    if (earned > toil.earned) Object.assign(toil, { earned, idle: 0 });
    if (life.day !== toil.day) {
      toil.idle += Math.max(0, life.day - toil.day);
      toil.day = life.day;
    }
  }

  update(player) {
    this.track();
    const poor = this.poor;
    if (poor !== this.was) {
      if (poor) this.hooks.toast("Ikki kundan beri pul topmadingiz: ozib, xor bo‘lib qoldingiz. Ishlang yoki odamlardan qarz so‘rang.", 8);
      else if (this.was) this.hooks.toast("Qaddingizni rostladingiz. Ishlagan odam xor bo‘lmaydi.", 5);
      this.was = poor;
      this.hero.root.scale.set(poor ? 0.85 : 1, 1, poor ? 0.85 : 1);
      document.body.classList.toggle("poor", poor);
    }
    const day = this.life.day;
    // kambag'al qishloqdosh yoningizga kelib yolvoradi
    for (const c of this.social.villagers) {
      const p = c.person;
      if (!p.poor || p.busy || p.gone || p.away || !c.body.root.visible || this.asked.get(c.id) === day) continue;
      const at = c.body.root.position;
      if (Math.hypot(at.x - player.x, at.z - player.z) > 4.5) continue;
      this.asked.set(c.id, day);
      p.hi = 9;
      p.mate = player;
      c.begging = day;
      this.hooks.shout(c, pick(PLEAS), "xafa");
      break;
    }
    // bergan qarzingiz ba'zan qaytadi
    for (const debt of this.life.lent) {
      if (debt.done || day < debt.day + 3) continue;
      debt.done = true;
      if ((debt.day + debt.name.length) % 2) {
        this.life.money += debt.sum + 1000;
        this.hooks.toast(`${debt.name} qarzini qaytardi: ${som(debt.sum + 1000)}. “Barakasini bersin!”`, 6);
      }
    }
    // muddati o'tgan qarzingiz obro'ni tushiradi
    for (const loan of Object.values(this.life.loans)) {
      if (loan.late || day <= loan.day + DUE) continue;
      loan.late = true;
      this.hooks.honor(-1);
      this.hooks.toast(`${loan.name}: qarzni vaqtida bermadingiz, mahallada gap tarqaldi. (${som(loan.sum)})`, 7);
    }
  }

  /** E tugmasi: c - yoningizdagi odam. [yozuv, ish] yoki null. */
  nearby(c) {
    if (!c || c.child || c.puppet || c.officer || !c.person) return null;
    const life = this.life, loan = life.loans[c.id];
    if (loan && life.money >= loan.sum) return [`E — qarzni qaytarish (${som(loan.sum)}) · T — gaplashish`, () => {
      life.money -= loan.sum;
      delete life.loans[c.id];
      if (!loan.late) this.hooks.honor(1);
      this.hooks.shout(c, "Rahmat, uka. So‘zingizda turdingiz.", "xursand");
      this.hooks.changed();
    }];
    if (c.person.poor) {
      if (c.begging !== life.day) return null;
      return [`E — ${som(HANDOUT)} qarz berish · T — gaplashish`, () => {
        if (life.money < HANDOUT) return this.hooks.toast("Afsus, o‘zingizda ham yo‘q.");
        life.money -= HANDOUT;
        c.begging = 0;
        life.lent.push({ name: c.name, sum: HANDOUT, day: life.day });
        this.hooks.honor(1);
        this.hooks.shout(c, "Xudo sizdan rozi bo‘lsin, uka!", "xursand");
        this.hooks.changed();
      }];
    }
    if (!this.poor || loan || this.asked.get(c.id) === life.day || c.person.kind === "vendor") return null;
    return [`E — yolvorib qarz so‘rash: ${c.name} · T — gaplashish`, () => this.beg(c)];
  }

  beg(c) {
    const life = this.life, honor = life.story?.honor ?? 0;
    this.asked.set(c.id, life.day);
    this.hooks.perform("ol", 1.8, () => {
      if (Math.random() < Math.min(0.9, Math.max(0.15, 0.55 + 0.1 * honor))) {
        const sum = 1000 * (5 + Math.floor(Math.random() * 16));
        life.money += sum;
        life.loans[c.id] = { sum, day: life.day, name: c.name };
        this.hooks.shout(c, `Mayli, mana ${som(sum)}. To‘rt kunda qaytaring.`, "xursand");
        this.hooks.changed();
      } else {
        this.hooks.shout(c, pick(honor < 0 ? ["Sizga ishonmayman. Boring!", "Yigit kishi qarz so‘rab yurmaydi, ishlang!"] : ["Yo‘q, uka, o‘zimizga zo‘rg‘a yetyapti.", "Bugun menda ham yo‘q, ayb qilmang."]), "jahldor");
      }
    });
  }
}

