// Sherzodga aytilgan gapdan buyruqni ajratish (AI'siz ishlaydi, DOM va three kerak emas).

/** Kichik harf, tutuq belgilarisiz: "O‘g‘irla" -> "ogirla". */
export const norm = (text) => String(text ?? "").toLowerCase().replace(/[’‘'ʻ`´]/g, "").replace(/\s+/g, " ").trim();

const VENDORS = [
  [/\bnovvoy/, "novvoy"], [/\bqassob/, "qassob"], [/\bsutchi/, "sutchi"], [/\bmevachi/, "mevachi"], [/\battor/, "attor"],
  [/\bkokatchi/, "kokatchi"], [/\bsabzavotchi/, "sabzavotchi"], [/\bchorvador/, "chorvador"], [/\bparrandachi/, "parrandachi"],
  [/\bkiyim (sotuvchi|dokon|rasta)/, "kiyim"], [/\burug (sotuvchi|dokon)/, "urug sotuvchi"], [/\bolib sotar/, "olib sotar"],
  [/\btemirchi/, "temirchi"], [/\botchi/, "otchi"],
];

// tartib muhim: "o'q" va "un" butun so'z bo'lishi kerak
const ITEMS = [
  [/\b(miltiq|qurol|temir)(ni|im|ini)?\b/, "miltiq"], [/\b(oq|oqlar|patron|oqdori)(ni|idan)?\b/, "oq"], [/\barqon/, "arqon"], [/\bniqob/, "niqob"], [/\bqulf/, "qulf"],
  [/\bnon(ni|idan)?\b/, "non"], [/\bun(ni)?\b/, "un"], [/\bgosht/, "gosht"], [/\bqovun/, "qovun"], [/\basal/, "asal"], [/\bsut(ni)?\b/, "sut"], [/\btuxum/, "tuxum"],
  [/\bpomidor/, "pomidor"], [/\bsabzi/, "sabzi"], [/\bpiyoz/, "piyoz"], [/\bkaram/, "karam"], [/\btelpak/, "telpak"], [/\bsalla/, "salla"], [/\bchopon(ni)?\b/, "chopon"],
  [/\b(sigir|buzoq)|\bmol(ni|ini)?\b/, "sigir"], [/\bqoy(ni|lar\w*)\b|\bqoy\b(?= (ogirla|olib|haydab))/, "qoy"], [/\bechki/, "echki"], [/\btovuq/, "tovuq"],
];

const BEAT = /\b(ur|urgin|uring|urib|urvor\w*|doppos\w*|kaltak\w*|yiqit\w*|mushtla\w*|tepkila\w*|tepib|tep|oldir\w*|soyib|hujum\w*|jazola\w*|adabini)\b/;
const TIE = /\b(bogla\w*|qulfla\w*|bogab\w*|boyla\w*|qama\w*|yertola\w*|asir\w*|tutib kel\w*|olib qoch\w*)/;
const TAKE = /\b(ol|olib|olgin|oling|olvol\w*|ogirla\w*|tortib|omar\w*|shil\w*|yulib)\b/;
const STEAL = /\b(ogirla\w*|omar\w*|shilib\w*|tunab\w*|talab|tala|talang)\b|\bogri\w* (kel|ber)/;
const BRING = /\b(olib kel\w*|opkel\w*|op kel\w*|opchiq\w*|topib kel\w*|keltir\w*|sotib ol\w*|olib ber\w*|haydab kel\w*|yetaklab kel\w*)\b/;

/** Gapda kim nazarda tutilgan. */
function who(t) {
  if (/\brais/.test(t)) return "rais";
  if (/\b(posbon|mellisa|militsiya|ment)/.test(t)) return "posbon";
  const vendor = VENDORS.find(([re]) => re.test(t));
  if (vendor) return `vendor:${vendor[1]}`;
  if (/\b(dokon|rasta|peshtaxta|bozorchi|sotuvchi|bozordan)/.test(t)) return "vendor";
  if (/\b(uni|unga|uning|shuni|shunga|anavi\w*|mana bu\w*|bu odam\w*|shu odam\w*|osha odam\w*|oshani|buni)\b/.test(t)) return "near";
  return null;
}

/** Buyruq: {kind, who, item, money, house, kill, now} yoki null (oddiy gap). */
export function parseOrder(text) {
  const t = norm(text);
  if (!t) return null;
  const item = ITEMS.find(([re]) => re.test(t))?.[1] ?? null;
  const order = (kind, extra = {}) => ({
    kind, who: who(t), item,
    money: /\b(pul\w*|hamyon\w*|choyak\w*)\b|\b(tala|talab|talang|tunab)\b/.test(t),
    house: /\buy(i|idan|iga|idagi|dan|ga kirib|ingdan)\b|\bhovli|\bsandiq/.test(t),
    kill: /\b(oldir\w*|soyib)\b/.test(t),
    now: /\b(hozir|darrov|tez|hammaning oldida)\b/.test(t),
    ...extra,
  });
  if (/\b(urma\w*|tegma\w*|bekor)\b|kerak ?emas/.test(t)) return order("stop");
  // do'stlik: tekinga, qarzga, qarzni qaytarish
  if (/\bqaytaraman\b|\bqarz\w* (qaytar|uz|tola|ol\b)/.test(t)) return order("repay");
  if (/\bberib tur|\bqarzga\b|\bqarz ber|\bqarzingga/.test(t)) {
    const n = t.match(/(\d[\d ]*)\s*(ming|mln|million)?/);
    const value = n ? Number(n[1].replace(/ /g, "")) : 0;
    return order("lend", { sum: value * (n?.[2] === "ming" ? 1000 : n?.[2] ? 1e6 : value < 1000 ? 1000 : 1) });
  }
  if (/\b(tekin|sovga)/.test(t)) return order("gift");
  // narx va sabab so'rash buyruq emas
  if (/\b(qayerdan|qancha|necha|nega|nimaga|qanday)\b/.test(t) && !/qanday qilib bolsa/.test(t)) return null;
  if (/\b(qoyib yubor\w*|yechib yubor\w*|boshat\w*)/.test(t)) return order("release");
  if (/\biz\w* (yoqot|yashir)|qidiruv\w* (toxtat|yoqot)|\bqutqar/.test(t)) return order("tracks");
  if (/\bot(im|ni|imni|ingni)?\b.*\b(olib kel\w*|chaqir\w*|keltir\w*|ogirla\w*)/.test(t)) return order("horse");
  if (TIE.test(t)) return order("tie");
  if (/\b(chalgit\w*|aldab|gapga sol\w*)/.test(t)) return order("distract");
  if (BEAT.test(t)) return order("beat");
  const money = /\b(pul\w*|hamyon\w*|choyak\w*)\b/.test(t);
  if ((money && TAKE.test(t)) || (/\b(tala|talab|talang|tunab)\b/.test(t) && !item)) return order("money");
  if (STEAL.test(t)) return order("steal");
  if (BRING.test(t) && (item || who(t))) return order(item ? "bring" : "steal");
  if (item && /\b(ber|bering|bergin|kerak)\b/.test(t)) return order("bring");
  if (/\b(poyla\w*|qorovul\w*|kuzat\w*|qarab tur\w*|sergak)/.test(t)) return order("watch");
  if (/\b(shu yerda|osha yerda|joyingda)\b|\bkutib tur|\bkutgin|\bkut\b|\bqimirlama|\btoxta\b|\bqoling\b/.test(t)) return order("wait");
  if (/\buy(ing|ingga|ga|ingizga)? ?(bor|ket|qayt)\w*|\bketaver|\bket\b/.test(t)) return order("home");
  if (/\b(bas|boldi|yetar|toxtat\w*)\b/.test(t)) return order("stop");
  if (/ortim|orqam|izim|men bilan|birga yur|ergash|yonimda yur|\bketdik\b|\byur\b|\byuring\b|yonimga|oldimga|bu yoqqa|\bkel\b|qaytib kel/.test(t)) return order("follow");
  return null;
}
