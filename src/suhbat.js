// AI ulanmagan yoki limiti tugagan paytdagi suhbat: kasb, vaqt, o'yin voqealari va eslab qolinganlarga qarab javob.
// Sof hisob (tashqi bog'lanishsiz), Node'da sinaladi.

const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;
const clean = (text) => String(text).toLowerCase().replace(/[ʻʼ‘’`´]/g, "'");

/** Kasb nomi (o'ziga aytadigan). */
export const JOB_NAMES = {
  sotuvchi: "bozorda savdo qilaman", qassob: "qassobman", chorvador: "mol boqib, sotaman", dehqon: "dehqonman", chopon: "cho‘ponman",
  rais: "mahalla raisiman", posbon: "posbonman, tartibni saqlayman", usta: "ustaman, g‘isht teraman", oqituvchi: "maktabda o‘qituvchiman",
  bogbon: "bog‘bonman", haydovchi: "aravakashman, yuk tashiyman", temirchi: "temirchiman", tikuvchi: "chevarman, chopon tikaman",
  uybekasi: "uy bekasiman", bola: "maktabda o‘qiyman", keksa: "nafaqadaman, nevaralarga qarayman", kambagal: "hozircha ishim yo‘q",
};

const TOPICS = [
  ["xayr", /\b(xayr|ko'rishguncha|sog' bo'l|yaxshi qoling|ketdim)/],
  ["eslash", /esla(y|ng|ys)|esingiz|yodingiz|o'sha kuni|\bkecha\b/],
  ["ism", /ism(ing|ingiz)|kim (deb|sa?n)|oting nima/],
  ["yosh", /necha yosh|yosh(ing|ingiz) (nechada|qancha)/],
  ["ov", /\bov(ga|chi|lash|)\b|miltiq|qurol|ayiq|bo'ri|tulki|jayron/],
  ["gosht", /go'sht|qassob|\bso'y/],
  ["chorva", /\bmol\b|\bqo'y|sigir|echki|tovuq|chorva|yaylov/],
  ["narx", /narx|qancha|necha pul|sotasan|sotasiz|bormi/],
  ["ekin", /ekin|hosil|\byer\b|urug'|sug'or|bug'doy|pomidor|qovun|dehqon|tomorqa|o'g'it/],
  ["suv", /\bsuv|quduq|ariq|to'g'on/],
  ["otin", /o'tin|bolta|daraxt|pechka|tandir/],
  ["qarz", /qarz|g'ani|boyvachcha/],
  ["bayram", /bayram|navro'z|hayit|to'y|sumalak/],
  ["rais", /\brais|majlis|hashar/],
  ["oila", /oila|bola(lar|ng|ngiz)|farzand|\ber(ing|ingiz)\b|xotin|turmush|ota-?onang/],
  ["ish", /nima ish|kasb|kim bo'lib|qayerda ishla/],
  ["hozir", /nima qil(yap|a)|nima bilan band|bandmi/],
  ["vaqt", /soat|vaqt necha|qaysi kun|qaysi oy/],
  ["ogri", /o'g'ri|o'g'irl/],
  ["havo", /havo|issiq|sovuq|yomg'ir/],
  ["hazil", /hazil|latifa|kuldir/],
  ["ahvol", /qalay|qandaysiz|qandaysan|ahvol|yaxshimi|charchamad/],
  ["maqtov", /zo'r|barakalla|yaxshi odam|chiroyli|mehribon/],
  ["rahmat", /rahmat|minnatdor/],
  ["salom", /salom|assalom/],
];
const AGAIN = /^(yana|yana-chi|nega|nimaga|rostdanmi|keyin-chi|va yana|davom)|o'zingiz-?chi|o'zing-?chi/;
/** Ma'lumot so'ralyaptimi (buyruq emas). */
export const isQuestion = (text) => /qancha|narx|necha|qachon|\bnima\b|qanaqa|qanday|\bkim\b|nega|bormi/.test(clean(text));

export function topicOf(text, last) {
  const low = clean(text);
  if (last && AGAIN.test(low.trim())) return last;
  return TOPICS.find(([, re]) => re.test(low))?.[0] ?? null;
}

const EVENT_LINES = {
  urdi: "mushtingizni hali unutganim yo‘q",
  otdi: "qishloqda o‘q uzganingiz — bolalar hali ham qo‘rqib yuribdi",
  daraxt: "daraxt kesganingizni ko‘rganman",
  qonun: "posbon bilan gapingiz bo‘lganini eshitdim",
  xarid: "mendan savdo qilgandingiz, rozi bo‘lib ketgansiz",
  yordam: "yordam berganingiz esimda",
};

// "kir yuvyapsan" (odamga aytiladi) → "kir yuvyapman" (o'zi aytadi)
const mine = (doing) => doing.replace(/san$/, "man");

function answers(ctx, topic) {
  const c = ctx, j = c.job, me = JOB_NAMES[j] ?? "oddiy odamman", out = [];
  const add = (...lines) => out.push(...lines);
  const sellsFor = () => c.goods.map((g) => `${g.name.toLowerCase()} — ${som(g.price)}`).join(", ");
  if (c.child) {
    const kid = {
      ism: [`Ismim ${c.name}!`], yosh: [`Men ${c.age ?? 8} yoshdaman!`], ish: ["Maktabda o‘qiyman, keyin o‘ynayman!"],
      ekin: ["Dadam ekin ekadi, men suv olib kelaman."], ov: ["Voy, bo‘ridan qo‘rqaman! Toqqa bormayman."],
      hazil: ["Tovuq nega yo‘ldan o‘tadi? Narigi tomonda don bor-da!"], salom: ["Assalomu alaykum, aka!"],
      hozir: ["O‘ynayapman! Siz ham o‘ynaysizmi?"], oila: ["Oyim chaqirsa yugurib boraman."],
    };
    return kid[topic] ?? ["Bilmadim, aka… dadamdan so‘rang.", "Voy, buni bilmayman!", "Aka, menga qurt olib bering!"];
  }
  switch (topic) {
    case "salom": add(c.friend >= 40 ? `Va alaykum assalom, do‘stim! Ko‘rinmay ketdingiz-ku.` : "Va alaykum assalom! Keling.", "Va alaykum assalom, omonmisiz?", `Assalomu alaykum! ${c.hour < 11 ? "Tongingiz xayrli bo‘lsin." : c.hour >= 18 ? "Kech kirdi, charchamadingizmi?" : "Ishlar qalay?"}`); break;
    case "ahvol": add("Shukur, yuribmiz. O‘zingiz-chi?", c.doing ? `Yaxshi, faqat ${mine(c.doing)} — qo‘l bo‘shamaydi.` : "Yaxshi, xudoga shukur.", c.hour >= 19 ? "Charchadim, kun bo‘yi oyoqda bo‘ldim." : "Ishlab yursak, sog‘ yursak — shu davlat.", ...(c.anger > 20 ? ["Ahvolimni so‘ramay qo‘ya qoling, kayfiyatim yo‘q."] : [])); break;
    case "ism": add(`Ismim ${c.name}.`, `${c.name} deyishadi. Siz-chi, ${c.player ?? "uka"}?`); break;
    case "yosh": add(c.age ? `Yoshim ${c.age} da.` : "Yoshni so‘ramang, ishlayversak yosharamiz!", c.age ? `${c.age} ga kirdim, vaqt tez o‘tar ekan.` : "Soch oqargani bilan yurak yosh."); break;
    case "ish": add(`Men ${me}.`, `${me[0].toUpperCase()}${me.slice(1)}. Ota kasbimiz.`, j === "dehqon" ? "Yer bilan tillashaman: chopaman, ekaman, sug‘oraman." : j === "qassob" ? "Sahardan so‘yishxonada, keyin rastada turaman." : "Halol mehnat qilib, ro‘zg‘or tebrataman."); break;
    case "hozir": add(c.doing ? `Hozir ${mine(c.doing)}.` : "Hech narsa, biroz nafas rostlayapman.", "Siz bilan gaplashyapman-da!", c.hour < 8 ? "Endi uyg‘ondim, choy damlayapmiz." : c.hour >= 20 ? "Darvozani ilib, yotishga tayyorlanyapman." : "Kunlik yumushlar bilan bandman."); break;
    case "oila": add(c.family ? `Oilam: ${c.family}.` : "Uyda bola-chaqam bor, ularga non topish kerak.", "Xudoga shukur, oilam tinch.", c.spouse ? `${c.spouse} bilan bir umr birga deb turmush qurganmiz.` : "Oila — katta boylik, uka. Siz ham uylanishni o‘ylang."); break;
    case "narx":
      if (c.goods.length) add(`Menda: ${sellsFor()}. Olasizmi? Savdolashsak bo‘ladi.`, `${c.goods[0].name} — ${som(c.goods[0].price)}. Yaqinroq keling, E bosib savdolashamiz.`);
      else if (j === "sotuvchi") add("Men olib sotarman: molingiz bo‘lsa olaman.", "Sotadigan narsangiz bormi? Ko‘raylik.");
      else add(`Bozorda non ${som(c.market.non)}, go‘sht kilosi ${som(c.market.gosht)} atrofida.`, `Kecha bozorda bug‘doyni ${som(c.market.bugdoy)}dan olishayotgan edi.`);
      break;
    case "gosht":
      if (j === "qassob") add(`Go‘sht yangi, kilosi ${som(c.market.gosht)}. Ertalab so‘yilgan.`, "Molingiz bo‘lsa so‘yishxonaga olib keling, halol so‘yib beraman.", "Sho‘rvaga suyaklisi, qovurdoqqa lahmi yaxshi.");
      else add(`Go‘shtni Tohir qassobdan oling, kilosi ${som(c.market.gosht)} atrofida.`, "Qassoblar bozorning sharqiy tomonida.");
      break;
    case "chorva":
      if (j === "chorvador" || j === "chopon") add(`Qo‘y ${som(c.market.qoy)}, sigir ${som(c.market.sigir)} atrofida turibdi.`, "Molni erta yaylovga chiqarsang, semiradi.", "Sigirni kuniga ikki sog‘amiz, qo‘yni kechqurun sanab kiritamiz.", "Tovuqqa don bilan toza suv bersangiz, tuxumni ayamaydi.");
      else add("Chorva bozori janubda, Normat akadan so‘rang.", "Mol boqish — erta turishni yaxshi ko‘radigan ish.");
      break;
    case "ekin": {
      if (c.crops?.ripe) add(`Tomorqangizda pishgan ekin bor ekan, o‘rib oling, to‘kilib qolmasin.`);
      if (c.crops?.thirsty > 2) add("Egatlaringiz qurib yotibdi, ariqdan suv oching yoki leyka bilan sug‘oring.");
      if (j === "dehqon" || j === "bogbon") add("Yerni ketmon bilan yumshat, urug‘ni sepib, darrov sug‘or — shunda unib chiqadi.", c.month === "May" || c.month === "Aprel" ? "Hozir ekish vaqti: pomidor bilan qovun yaxshi unadi." : "Bug‘doy chidamli ekin, boshlovchiga shu yaxshi.", "Sug‘orishni kechqurun qilsang, suv bug‘lanib ketmaydi.", `Qovun sabr talab qiladi, lekin bozorda ${som(c.market.qovun)} turadi.`);
      else add("Ekin-tikinni dehqonlardan so‘rang, lekin bilaman: suvsiz hosil bo‘lmaydi.", "Urug‘ni bozordagi urug‘ sotuvchidan olasiz.");
      break;
    }
    case "suv": add("Quduq suvi muzdek — chanqasangiz o‘shandan iching.", "To‘g‘onni ochsangiz, suv ariq bo‘ylab tomorqangizgacha boradi.", "Uyga suv olib kirib qo‘ying, kechqurun kerak bo‘ladi."); break;
    case "otin": add("O‘tinni tog‘ etagidagi daraxtlardan oling; qo‘shninikiga tegsangiz janjal.", "Qish oldidan o‘tinni hovliga taxlab qo‘yish kerak.", c.memory.includes("daraxt") ? "Daraxt kesganingizni bilaman — o‘rniga ko‘chat ekib qo‘ying." : "Quruq o‘tin tandirda yaxshi yonadi."); break;
    case "ov": add("Qishloqda o‘q uzish taqiqlangan, posbon eshitsa qamaydi.", "Ayiq bilan jayron himoyada, ularni otish og‘ir jinoyat.", "Toqqa miltiqsiz chiqmang deyishadi, lekin miltiq uchun posbondan ruxsat olish kerak.", "Kechasi tog‘ tomonda bo‘ri uvillaydi, yolg‘iz yurmang.");
      if (c.friend >= 30) add("Sizga aytsam: kechqurun sharqdagi toshloqda bir noma’lum odam qurol sotarmish. Lekin yaqinlashmaganingiz ma’qul.");
      break;
    case "qarz": add("G‘ani boy qarzni unutmaydi, vaqtida uzib qo‘ying.", "Qarz olgan kun kuladi, to‘lar kuni yig‘laydi.", c.job === "sotuvchi" ? "Tanigan odamimga nasiya beraman, lekin ertagayoq to‘lashi shart." : "Menda ortiqcha pul yo‘q, uka."); break;
    case "bayram": add(c.holiday ? `Bugun ${c.holiday}! Choyxona oldiga boring, dasturxon yozilgan.` : c.next ? `${c.next.name}ga ${c.next.in} kun qoldi.` : "Bayramni hammamiz birga o‘tkazamiz.", "Navro‘zda sumalak kavlash — ayollarga, o‘choq yoqish — erkaklarga."); break;
    case "rais": add("Rais Ilhom aka haftada bir majlis qiladi, bormasangiz jarima bor.", "Raisimiz qattiqqo‘l, lekin adolatli odam."); break;
    case "vaqt": add(`Soat ${c.hour}:00 lar bo‘ldi.`, `${c.day}-kun, ${c.month} oyi.`); break;
    case "ogri": {
      const t = c.thief;
      if (!t) add("Yaqinda eshitmadim, lekin bozorda cho‘ntakka ehtiyot bo‘ling.", "Xudoga shukur, mahallamiz tinch. Darvozani baribir ilib yoting.");
      else add(`Ha, eshitdim: ${t.name} bozorda ${t.what.toLowerCase()} o‘g‘irlabdi. ${t.caught ? "Posbon ushlab, qamab qo‘ydi." : "Hali topilgani yo‘q."}`);
      break;
    }
    case "havo": {
      const air = c.air ?? { temp: 18, rain: 0, snow: 0, cover: 0, wind: 0, fog: 0, wet: 0 };
      add(air.rain > 0.6 ? "Voy, jala quyyapti! Tezroq panaga o‘ting." : air.rain > 0.05 ? "Yomg‘ir yog‘yapti, ekinga foyda."
        : air.snow > 0.05 ? "Qor yog‘yapti, issiq kiyinib yuring." : air.fog > 0.6 ? "Tuman quyuq, yo‘lda ehtiyot bo‘ling."
        : air.wet > 0.5 ? "Kechagi yog‘indan keyin hamma yoq loy." : air.cover > 0.3 ? "Qor yaxshi yog‘di, bahorda suv mo‘l bo‘ladi."
        : air.wind > 0.55 ? "Shamol kuchli, tom-tunukani ko‘zdan kechirib qo‘ying."
        : air.temp > 32 ? "Jazirama! Ko‘p suv iching, ekinni kechqurun sug‘oring." : air.temp < 5 ? "Ayoz tushdi, molni pichan bilan boqing, pechkani yoqing."
        : c.hour >= 19 || c.hour < 6 ? "Kechasi salqin, chopon kiyib oling." : "Havo mayin, ishlashga zo‘r payt.", `Havo hozir ${Math.round(air.temp)} daraja. ${c.month} oyida shunaqa bo‘ladi.`);
      break;
    }
    case "hazil": add("Afandidan so‘rashibdi: «Oy foydalimi, quyoshmi?» — «Oy! Kechasi yoritadi, kunduzi shundoq ham yorug‘».", "Qo‘shnim eshagini sotdi, endi o‘zi hangraydi — sog‘inibdi.", "Dehqon yomg‘ir so‘rasa, g‘isht quyuvchi quyosh so‘raydi — xudo nima qilsin?"); break;
    case "maqtov": add("Rahmat, uka, og‘zingizga shakar.", "Voy, uyaltirmang!", "O‘zingiz ham yaxshi yigitsiz."); break;
    case "rahmat": add("Arzimaydi, qo‘ni-qo‘shni bir-biriga kerak-da.", "Sog‘ bo‘ling.", "Xizmat bo‘lsa aytavering."); break;
    case "xayr": add("Xayr, yaxshi boring!", "Ko‘rishguncha, ehtiyot bo‘ling.", c.friend >= 40 ? "Kechqurun choyxonaga o‘ting, kutaman." : "Sog‘-salomat bo‘ling."); break;
    case "eslash": {
      const known = c.memory.map((tag) => EVENT_LINES[tag]).filter(Boolean);
      if (known.length) add(`Eslayman: ${known.at(-1)}.`, `Ha, esimda — ${known[0]}.`);
      else if (c.lastUser) add(`Siz “${c.lastUser.slice(0, 40)}” degandingiz, to‘g‘rimi?`);
      else add("Bunaqa gapimiz bo‘lmagandek, shekilli.", "Esimga tushmayapti, ayting-chi?");
      break;
    }
    default: break;
  }
  return out;
}

const SMALL = {
  dehqon: ["Yerga qaragan odam och qolmaydi.", "Bu yil suv mo‘l bo‘lsa, hosil yaxshi bo‘ladi."],
  qassob: ["Pichoqni charxlab turmasa, ish yurmaydi.", "Bugun go‘sht tez ketdi, xaridor ko‘p."],
  chorvador: ["Mol boqqan boy bo‘ladi, erinmasa.", "Qo‘ylarim kechqurun suv ichishni yaxshi ko‘radi."],
  chopon: ["Bo‘ridan qo‘yni it bilan qo‘riqlaymiz.", "Yaylovda o‘t bu yil qalin."],
  sotuvchi: ["Savdo — baraka, gap — savdoning tuzi.", "Bugun bozor gavjum."],
  posbon: ["Qishloq tinch bo‘lsa, menga shu kifoya.", "Qoidani buzmagan odam mendan qo‘rqmaydi."],
  uybekasi: ["Non yopib, uy supurguncha kun o‘tadi.", "Qo‘shnichilik — eng katta boylik."],
  keksa: ["Bizning zamonda ariq suvi oynadek edi.", "Yoshlik g‘animat, bolam."],
  kambagal: ["Bir burda non bo‘lsa edi…", "Ish bo‘lsa aytinglar, qochmayman."],
};

/**
 * ctx: {name, job, child, age, friend, anger, hour, day, month, holiday, next, doing, family, spouse, goods, market, crops, memory, said, lastTopic, lastUser, player}
 * Natija: {javob, topic, kayfiyat, dostlik}
 */
export function talkBack(ctx, text, rnd = Math.random) {
  const topic = topicOf(text, ctx.lastTopic);
  let pool = topic ? answers(ctx, topic) : [];
  // narx so'ralsa, narx aytiladigan gap tanlanadi
  if (/qancha|narx|necha pul/.test(clean(text))) {
    const priced = pool.filter((line) => line.includes("so‘m"));
    if (priced.length) pool = priced;
  }
  if (!pool.length) {
    const small = SMALL[ctx.job] ?? ["Ha, shunaqa gaplar.", "Hayot bir maromda."];
    pool = ctx.child ? answers(ctx, "boshqa") : [
      `${small[0]} O‘zingizda nima gap?`, `${small[1]} Nima demoqchi edingiz?`,
      `Tushunmadim, qaytaring-chi. Men ${JOB_NAMES[ctx.job] ?? "oddiy odamman"} — shu haqda so‘rasangiz aytaman.`,
      "Narx, ekin, mol yoki ov haqida so‘rang, bilganimcha aytaman.", ...small,
    ];
  }
  const fresh = pool.filter((line) => !ctx.said.includes(line));
  const list = fresh.length ? fresh : pool;
  const javob = list[Math.floor(rnd() * list.length)];
  const happy = ["salom", "rahmat", "maqtov", "hazil", "xayr"].includes(topic);
  return { javob, topic, kayfiyat: happy ? "xursand" : "tinch", dostlik: happy ? 3 : topic ? 1 : 0 };
}

/** Ikki odamning o'zaro suhbati (AI yo'q paytda): biri ochadi, ikkinchisi javob beradi. */
export function pairTalk(a, b, news, rnd = Math.random) {
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const topics = [
    [`${b.name}, hosil qalay bu yil?`, "Suv yetsa yomon emas. Sizniki-chi?", "Bug‘doy boshoq tortdi, xudo xohlasa mo‘l.", "Ilohim, baraka bersin."],
    ["Bozorda go‘sht yana qimmatlabdimi?", `Ha, kilosi ${som(news.gosht)} bo‘libdi.`, "Voy-bo‘y, molni o‘zimiz boqmasak bo‘lmas ekan.", "To‘g‘ri aytasiz, bir-ikkita qo‘y olib qo‘yish kerak."],
    ["Kechasi tog‘ tomonda bo‘ri uvilladi, eshitdingizmi?", "Eshitdim! Molxonani mahkam yopdim.", "Itingizni bo‘shatib qo‘ying.", "Shunday qilaman, rahmat."],
    ["Kechqurun choyxonaga chiqasizmi?", "Chiqaman, rais ham kelarmish.", "Unda hashar haqida gaplashamiz.", "Kelishdik, ko‘rishguncha."],
    ["Bolalar qalay, o‘qishga borishyaptimi?", "Borishyapti, kichigi alifboni tugatdi.", "Barakalla, ko‘z tegmasin.", "Sizniki ham katta bo‘lib qoldi-ku."],
  ];
  if (news.holiday) topics.push([`${news.holiday}ga tayyormisiz?`, "Ayollar sumalak kavlayapti, men o‘tin olib boraman.", "Men qozon-tovoq opkelaman.", "Bayramingiz muborak bo‘lsin!"]);
  const t = news.thief;
  if (t) topics.unshift([`Eshitdingizmi, bozorda ${t.name} ${t.what.toLowerCase()} o‘g‘irlabdi!`, t.caught ? "Eshitdim, posbon ushlabdi." : "Voy, hali ushlanmadimi?", t.caught ? "Yaxshi bo‘pti, boshqalarga saboq." : "Ko‘rsak darrov posbonga aytamiz.", "Ha, narsaga qarab yurmasak bo‘lmaydi."]);
  if (news.shot) topics.unshift(["Eshitdingizmi, o‘sha yigit o‘q uzibdi!", "Voy, bolalar ko‘chada edi-ku!", "Posbonga aytish kerak.", "Aytdim, u allaqachon qidiryapti."], ["O‘q ovozidan mol qo‘rqib ketdi.", "Ha, tovuqlarim tom ustiga chiqib ketibdi.", "Bunaqasi ketmaydi, raisga aytamiz.", "To‘g‘ri, majlisda gapiramiz."]);
  const lines = (news.shot || news.thief) && rnd() < 0.8 ? topics[0] : pick(topics);
  return lines.map((text, i) => ({ who: i % 2 ? b : a, text }));
}
