// Tog' etagidagi qurol savdogarining gapi: o'g'rilarcha jargon (AI uchun ko'rsatma va AI'siz javoblar).
const re = (source) => new RegExp(source.replaceAll("~", "[’‘'ʻ`]?"), "i");

export const DEALER_ROLE = "tog‘ etagida yashirincha ov quroli va teri savdosi qilasan, o‘g‘rilar bilan oshnasan, ehtiyotkor va shubhakorsan";

export const DEALER_STYLE = "Nutqing o‘g‘rilar jargonida bo‘lsin, shivirlab gapirayotgandek qisqa va keskin: “birodar”, “brat”, “bazar yo‘q”, “temir” (miltiq), “don” (o‘q), “mellisa” (posbon), “ish bor”, “izingni yo‘qot”, “og‘zingga mahkam bo‘l”, “lox bo‘lma”, “dum” (kuzatuvchi). Qishloq odobi bilan emas, ko‘cha tilida gapir, lekin behayo so‘kinma. Faqat shu o‘yin ichidagi narsalar haqida gapir.";

export const DEALER_HELLO = [
  "Sss… past gapir, birodar. Kim yubordi seni?",
  "Kel, brat. Atrofga qara — dum ergashmadimi?",
  "Ha, tanish basharami? Gap bo‘lsa shivirla.",
  "Bazar yo‘q, kelaver. Faqat mellisani boshlab kelma.",
];

const ANSWERS = [
  [re("posbon|mellisa|militsiya|\\bment|rais"), -3, ["Nima, ketingdan dum boshlab keldingmi? Mellisa haqida og‘zingni ochma.", "U nomni bu yerda aytma, brat. Devorning ham qulog‘i bor."]],
  [re("miltiq|qurol|temir\\b|yarog"), 1, ["Temir bor, bazar yo‘q. Qo‘shog‘iz — to‘rt yuz ellik ming. Naqd, izsiz.", "Temirni olsang, ko‘rsatib yurma. Lox bo‘lib ushlansang, meni tanimaysan."]],
  [re("\\bo~q\\b|o~q bor|o~qlar|\\bdon\\b"), 1, ["Don beshta — o‘ttiz ming. Behuda sochma, ovozi mellisani chaqiradi."]],
  [re("o~g~ri|o~g~irl"), 0, ["O‘g‘ri dema, “ishchilar” de. Kechasi darvozangni qulfla, birodar — tog‘ etagida sanoq ko‘payib ketdi.", "Bu hafta ba’zi yigitlar qishloqqa tushadi. Men aytmadim, sen eshitmading."]],
  [re("reja|ish bor|sherik|yordam"), 2, ["Ish desang, puxta bo‘lsin: arqon, niqob, qulf. Shoshgan lox qo‘lga tushadi.", "Sherik kerakmi? Bazar yo‘q, lekin ulushni oldin kelishamiz, brat."]],
  [re("teri|go~sht|sot"), 1, ["Mol ko‘rsat. Teri, o‘lja — olaman, savol bermayman. Sen ham berma."]],
  [re("qimmat|arzon|chegirma|narx|qancha"), 0, ["Savdolashma, bu bozordagi kartoshka emas, brat.", "Narx bitta, birodar. Jim turishning haqi ham ichida."]],
  [re("salom|assalom|qalay|yaxshimi"), 3, DEALER_HELLO],
  [re("xayr|ketdim|ko~rishguncha"), 1, ["Yur endi. Ko‘rmading, eshitmading — izingni yo‘qot."]],
  [re("isming|kimsan|kimsiz"), -1, ["Sherzod de, brat. Ortiqchasini so‘rama.", "Kim ko‘p so‘rasa, kam yashaydi bu yoqda. Nima kerak, shuni ayt."]],
];

const HINT = "Aniq ayt, brat: kimni, nimani? “Novvoydan non o‘g‘irla”, “uni urib pulini ol”, “raisni bog‘la” yo “poyla” de.";
const OTHER = ["Gapni cho‘zma, brat. Nima kerak?", "Bazar yo‘q, lekin og‘zingga mahkam bo‘l.", "Aylantirma, birodar. Temirmi, donmi, yo ish bormi?", "Sekinroq gapir. Tog‘da ham quloq bor."];

/** AI'siz javob (offline suhbat). */
export function dealerAnswer(text, said = [], rnd = Math.random) {
  const found = ANSWERS.find(([test]) => test.test(text));
  // tushunilmagan gap: birinchi marta qanday buyurishni aytadi
  const pool = found ? found[2] : said.includes(HINT) ? OTHER : [HINT];
  const fresh = pool.filter((line) => !said.includes(line));
  const list = fresh.length ? fresh : pool;
  return { javob: list[Math.floor(rnd() * list.length)], kayfiyat: found?.[1] < 0 ? "jahldor" : "tinch", dostlik: found?.[1] ?? 0, rad: true };
}
