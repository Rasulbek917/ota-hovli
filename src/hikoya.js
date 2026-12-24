// Hikoya qoidalari: otadan qolgan qarz, muddatlar, raqib va kutilmagan voqealar.
// Faqat mantiq (grafika yo'q), shuning uchun alohida sinash mumkin.
import { add, bump, CROPS, ITEMS, market, take } from "./life.js";

export const DEBT = [[6, 100000], [12, 200000], [18, 350000], [24, 550000]]; // [kun, to'lov]
export const TOTAL = DEBT.reduce((sum, [, n]) => sum + n, 0);

const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;

// start: hikoya boshlangan kun - muddatlar shu kundan sanaladi (eski saqlangan o'yinda ham)
export const newStory = (start = 1) => ({ start, paid: 0, extra: 0, stage: 0, honor: 0, day: 0, intro: false, news: [], choice: null, boost: null, thief: 0, rain: 0, invest: null, bet: null, suspect: 0, last: "", free: false });

/** Joriy bosqich muddati (kun). To'rt muddatdan keyin ham qolsa, har 6 kunda. */
export const dueDay = (s, stage) => (s.start ?? 1) - 1 + (DEBT[stage]?.[0] ?? 24 + 6 * (stage - DEBT.length + 1));
export const deadline = (s) => dueDay(s, s.stage);
export const left = (s) => TOTAL + s.extra - s.paid;
/** Joriy muddatgacha yana qancha to'lash shart. */
export const owed = (s) => Math.max(0, Math.min(left(s), DEBT.slice(0, s.stage + 1).reduce((sum, [, n]) => sum + n, 0) + s.extra - s.paid));

export function pay(life, amount) {
  const s = life.story, n = Math.min(Math.floor(amount), life.money, left(s));
  if (n <= 0) return 0;
  life.money -= n;
  s.paid += n;
  if (left(s) <= 0 && !s.free) {
    s.free = true;
    s.honor += 5;
  }
  return n;
}

/** Raqib Davlatning boyligi va sizniki (naqd + to'langan qarz + mol). */
export const rivalWorth = (day) => 60000 + (day - 1) * 48000 + ((day * 7919) % 5) * 9000;
export const worth = (life) => life.money + (life.story?.paid ?? 0) + life.animals.reduce((sum, a) => sum + ITEMS[a.kind].sell, 0);

/** Muddat o'tdi: qarz beruvchi mol yoki pulni olib ketadi. {text, uid} */
function penalty(life) {
  const s = life.story, due = owed(s);
  let uid = null, got = 0, what = "";
  const beast = [...life.animals].sort((a, b) => ITEMS[b.kind].sell - ITEMS[a.kind].sell)[0];
  if (beast) {
    uid = beast.uid;
    got = Math.min(left(s), Math.round(ITEMS[beast.kind].sell / 2));
    what = `${ITEMS[beast.kind].name.toLowerCase()}ingizni olib ketdi`;
  } else {
    got = Math.min(due, Math.floor(life.money / 2));
    life.money -= got;
    what = got ? `hamyoningizdan ${som(got)} olib ketdi` : "quruq qaytmadi";
  }
  s.paid += got;
  let grown = 0;
  if (got < due) {
    grown = Math.ceil((due - got) / 10000) * 1000;
    s.extra += grown;
  }
  s.honor -= 2;
  return { uid, text: `Muddat o‘tdi! G‘ani boyning odamlari ${what}.${grown ? ` Qarzga yana ${som(grown)} qo‘shildi.` : ""}` };
}

/** Kechasi qo'riqsiz qolgan ombor. */
export function rob(life) {
  const crop = Object.keys(CROPS).sort((a, b) => (life.inv[b] ?? 0) - (life.inv[a] ?? 0))[0];
  const have = life.inv[crop] ?? 0;
  if (have >= 2) {
    const n = Math.ceil(have / 2);
    take(life, crop, n);
    return `O‘g‘ri ombordan ${n} dona ${CROPS[crop].name.toLowerCase()} o‘g‘irlab ketdi.`;
  }
  const sum = Math.min(40000, Math.floor(life.money / 5));
  life.money -= sum;
  return sum ? `O‘g‘ri uydan ${som(sum)} o‘g‘irlab ketdi.` : "O‘g‘ri kirdi, lekin oladigan narsa topolmadi.";
}

/** Tanlovli voqealar. options: [tugma, izoh, bajarilsa_bo'ladimi, natija] */
export const CHOICES = {
  hamyon: {
    title: "Topilgan hamyon",
    text: "Ko‘chadan hamyon topdingiz: ichida 80 000 so‘m. Bu Nodir amakiniki, hamma joydan qidiryapti.",
    options: [
      ["Egasiga qaytarish", "Obro‘ oshadi", () => true, (life) => { life.story.honor += 2; add(life, "urug_qovun", 4); return "Nodir amaki duo qildi va 4 ta qovun urug‘i berdi. Mahallada obro‘yingiz oshdi."; }],
      ["O‘zimda qoldirish", "80 000 so‘m, lekin xavfli", () => true, (life, rnd) => { life.money += 80000; life.story.honor -= 2; if (rnd() < 0.5) life.story.suspect = life.day + 1; return "Pulni cho‘ntakka urdingiz. Kimdir ko‘rmaganmikin?"; }],
    ],
  },
  mehmon: {
    title: "Darvozada yo‘lovchi",
    text: "“Uzoqdan kelyapman, o‘g‘lim. Bir burda noning bo‘lsa, ber.”",
    options: [
      ["Non berish", "1 ta non", (life) => !!life.inv.non, (life) => { take(life, "non"); life.story.honor += 1; add(life, "urug_bugdoy", 8); return "Chol duo qildi va 8 dona sara bug‘doy urug‘ini tashlab ketdi."; }],
      ["Yo‘q deyish", "Obro‘ pasayadi", () => true, (life) => { life.story.honor -= 1; return "Chol indamay ketdi. Qo‘shnilar buni ko‘rib qoldi."; }],
    ],
  },
  kasal: {
    title: "Mol kasal",
    text: "Molingizdan biri kasal bo‘lib qoldi. Mol doktori 30 000 so‘m so‘rayapti.",
    options: [
      ["Davolatish", "30 000 so‘m", (life) => life.money >= 30000, (life) => { life.money -= 30000; return "Doktor dori berdi, mol oyoqqa turdi."; }],
      ["O‘zi tuzalar", "Yarim xavf", () => true, (life, rnd) => {
        const beast = life.animals[0];
        if (!beast || rnd() < 0.5) return "Omadingiz bor ekan, mol o‘zi tuzaldi.";
        life.story.lost = beast.uid;
        return `Afsus, ${ITEMS[beast.kind].name.toLowerCase()} o‘lib qoldi.`;
      }],
    ],
  },
  sherik: {
    title: "Savdogarning taklifi",
    text: "“100 000 so‘m bering, shahardan mol keltiraman. 3 kundan keyin 180 000 qaytaraman.” Uni yaxshi tanimaysiz.",
    options: [
      ["Pul berish", "100 000 so‘m, tavakkal", (life) => life.money >= 100000, (life) => { life.money -= 100000; life.story.invest = { day: life.day + 3 }; return "Savdogar pulni olib shaharga jo‘nadi."; }],
      ["Rad etish", "Pul joyida qoladi", () => true, () => "“Ixtiyoringiz”, dedi savdogar va ketdi."],
    ],
  },
  garov: {
    title: "Davlatning garovi",
    text: "“Kel, garov o‘ynaymiz: 3 kun ichida 150 000 so‘mlik mol sotolsang — 50 000 ingga 100 000 qo‘shib beraman. Sotolmasang, pul meniki.”",
    options: [
      ["Qabul qilish", "Garov: 50 000 so‘m", (life) => life.money >= 50000, (life) => { life.money -= 50000; life.story.bet = { day: life.day + 3, base: life.stats.earned ?? 0, need: 150000 }; return "Garov bog‘landi. 3 kun ichida 150 000 so‘mlik savdo qiling."; }],
      ["Rad etish", "Xavf yo‘q", () => true, () => "Davlat kuldi: “Qo‘rqding-a!”"],
    ],
  },
};

export function choose(life, index, rnd = Math.random) {
  const s = life.story, choice = CHOICES[s.choice], option = choice?.options[index];
  if (!option || !option[2](life)) return null;
  s.choice = null;
  return option[3](life, rnd);
}

const EVENTS = ["narx", "ogri", "hamyon", "yomgir", "mehmon", "garov", "kasal", "sherik"];

/** Yangi kun: muddat, qaytgan pullar va bitta kutilmagan voqea. {uid, report} */
export function morning(life, rnd = Math.random) {
  const s = life.story, news = [], out = { uid: null, report: null };
  s.day = life.day;
  s.boost = null;
  if (s.thief && s.thief < life.day) {
    news.push(rob(life));
    s.thief = 0;
  }
  if (!s.free && life.day > deadline(s)) {
    if (owed(s) > 0) {
      const hit = penalty(life);
      news.push(hit.text);
      out.uid = hit.uid;
    } else news.push("G‘ani boy: “Bu safar vaqtida to‘lading. Keyingi muddatni unutma.”");
    s.stage += 1;
  }
  if (!s.free) {
    const days = deadline(s) - life.day;
    if (days <= 2 && owed(s)) news.push(days ? `Qarz muddati: ${days} kun qoldi, ${som(owed(s))}.` : `Bugun muddat! Kechgacha ${som(owed(s))} to‘lang.`);
  }
  if (s.invest && life.day >= s.invest.day) {
    s.invest = null;
    if (rnd() < 0.65) { life.money += 180000; news.push("Savdogar qaytdi: 180 000 so‘m qo‘lingizda!"); }
    else news.push("Savdogardan darak yo‘q… 100 000 so‘mingiz kuydi.");
  }
  if (s.bet && life.day >= s.bet.day) {
    const sold = (life.stats.earned ?? 0) - s.bet.base;
    if (sold >= s.bet.need) { life.money += 150000; s.honor += 1; news.push("Garovni yutdingiz! Davlat tishini qisib 150 000 so‘m berdi."); }
    else news.push(`Garovni yutqazdingiz: ${som(sold)} lik savdo yetmadi.`);
    s.bet = null;
  }
  if (s.suspect && life.day >= s.suspect) {
    s.suspect = 0;
    out.report = "topilgan hamyonni o‘zlashtirib oldingiz";
    news.push("Nodir amaki hamyon sizda ekanini eshitib, posbonga boribdi!");
  }
  if (life.day % 6 === 0) {
    const mine = worth(life), his = rivalWorth(life.day);
    if (mine >= his) { s.honor += 1; news.push(`Mahallada gap: siz Davlatdan boyroqsiz (${som(mine)} / ${som(his)}).`); }
    else news.push(`Davlat maqtanyapti: “Men ${som(his)} lik odamman, sen-chi?” Sizda ${som(mine)}.`);
  }
  if (life.day >= 2 && !s.choice) {
    const open = EVENTS.filter((id) => id !== s.last
      && (id !== "kasal" || life.animals.length)
      && (id !== "sherik" || (!s.invest && life.money >= 100000))
      && (id !== "garov" || (!s.bet && life.money >= 50000))
      && (id !== "ogri" || life.day >= 3));
    const id = open[Math.floor(rnd() * open.length)];
    s.last = id;
    if (id === "narx") {
      const crop = Object.keys(CROPS)[Math.floor(rnd() * Object.keys(CROPS).length)];
      s.boost = { id: crop, day: life.day, k: 2 };
      news.push(`Bozorda ${CROPS[crop].name.toLowerCase()} narxi bugun ikki baravar! Ulgurib qoling.`);
    } else if (id === "yomgir") {
      s.rain = life.day;
      news.push("Tong saharda yomg‘ir boshlandi: ekinlar sug‘orildi.");
    } else if (id === "ogri") {
      s.thief = life.day;
      news.push("Mahallada o‘g‘ri yuribdi. Bu kecha uxlamang: ombor oldida poylang va uni urib ushlang.");
    } else s.choice = id;
  }
  apply(life);
  s.news = news;
  return out;
}

/** Narxga ta'sir qiladigan narsalarni narx hisobiga ulaydi. */
export function apply(life) {
  market.boost = life.story.boost;
  market.honor = life.story.honor;
}

/** O'g'ri ushlandi. */
export function caught(life) {
  life.story.thief = 0;
  life.story.honor += 2;
  life.money += 50000;
  bump(life, "thieves");
  apply(life);
}
