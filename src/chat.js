// Suhbat oynasi: odamga yozasiz, u javob beradi (va ovoz chiqarib aytadi).
import { labelOf } from "./social.js";
import * as talk from "./talk.js";
import { TOUCH } from "./touch.js";

const $ = (id) => document.getElementById(id);

export class Chat {
  /** hooks: opened(odam) */
  constructor(social, hooks) {
    Object.assign(this, { social, hooks, who: null, waiting: false });
    social.onLine = (c, text) => { if (c === this.who) this.add(c.name, text); };
    $("chat-close").addEventListener("click", () => this.close());
    $("chat-friend").addEventListener("click", () => { this.social.befriend(this.who); this.head(); });
    $("chat-follow").addEventListener("click", () => { if (this.social.company(this.who)) this.close(); else this.head(); });
    $("chat-form").addEventListener("submit", (e) => {
      e.preventDefault();
      this.send();
    });
  }

  get open() { return this.who !== null; }

  add(name, text, mine = false) {
    const line = document.createElement("p");
    line.className = mine ? "mine" : "";
    const who = document.createElement("strong");
    who.textContent = name;
    line.append(who, ` ${text}`);
    $("chat-log").append(line);
    $("chat-log").scrollTop = $("chat-log").scrollHeight;
    return line;
  }

  note(text) {
    $("chat-note").textContent = text;
    $("chat-note").hidden = !text;
  }

  head() {
    if (!this.who) return;
    const rel = this.social.relation(this.who);
    const job = this.social.work.label(this.who);
    const text = `${labelOf(rel)} · do‘stlik ${Math.round(rel.f)}${job ? ` · ish: ${job}` : ""}`;
    if ($("chat-mood").textContent !== text) $("chat-mood").textContent = text;
    const c = this.who, plain = !c.puppet && !c.officer && !c.thief && c.person?.kind !== "vendor";
    $("chat-acts").hidden = !plain;
    $("chat-friend").hidden = rel.f >= 50;
    const follow = this.social.following(c) ? "Bo‘ldi, qayting" : "Men bilan yur";
    if ($("chat-follow").textContent !== follow) $("chat-follow").textContent = follow;
  }

  show(c) {
    this.who = this.social.partner = c;
    this.hooks.opened(c);
    $("chat-name").textContent = c.name;
    $("chat-log").replaceChildren();
    const rel = this.social.relation(c);
    for (const m of rel.log.filter((m) => !m.content.startsWith("[Voqea")).slice(-8))
      this.add(m.role === "user" ? "Siz:" : `${c.name}:`, m.content, m.role === "user");
    this.head();
    $("chat").hidden = false;
    $("chat-input").value = "";
    if (!TOUCH) $("chat-input").focus(); // telefonda klaviatura o'zi chiqib ekranni yopmasin
    this.note("");
    talk.refresh().then(({ ai, ovoz }) => {
      if (c.command) return this.note("Buyruq bering (yozing yoki ovoz bilan): “novvoydan non o‘g‘irla”, “uni urib pulini ol”, “raisni bog‘la”, “uyga kirib o‘g‘irla”, “poyla”.");
      if (!ai) this.note("AI ulanmagan: odamlar faqat oddiy javob beradi. Menyu → “AI kalitlari”ga o‘z kalitingizni kiriting.");
      else if (!ovoz && !talk.freeVoice()) this.note("Ovoz ulanmagan: Menyu → “AI kalitlari”ga OpenAI, Gemini yoki ElevenLabs kalitini kiriting.");
    });
  }

  close() {
    if (!this.who) return;
    this.who = this.social.partner = null;
    $("chat").hidden = true;
    $("chat-input").blur();
  }

  async send() {
    const input = $("chat-input"), text = input.value.trim(), c = this.who;
    if (!text || !c || this.waiting) return;
    input.value = "";
    this.waiting = true;
    this.add("Siz:", text, true);
    this.hooks.sent?.(); // javob kelmasa ham gapirgan hisoblanadi
    const pending = this.add(`${c.name}:`, "…");
    this.note("");
    try {
      const answer = await this.social.message(c, text);
      pending.lastChild.textContent = ` ${answer.text}`;
      $("chat-log").scrollTop = $("chat-log").scrollHeight; // uzun javob ham to'liq ko'rinsin
      // yo'lga chiqadigan buyruqdan keyin oyna yopiladi: ortidan yura olasiz
      if (answer.walk) setTimeout(() => { if (this.who === c && !this.waiting && !input.value) this.close(); }, 1800);
    } catch (error) {
      pending.remove();
      this.note(error.message);
      if (this.who === c && !input.value) input.value = text; // yozganingiz yo'qolmaydi
    } finally {
      this.waiting = false;
      this.head();
    }
  }

  /** Uzoqlashsangiz suhbat tugaydi. */
  update(player) {
    if (!this.who) return;
    const p = this.who.body.root.position;
    const far = this.who.mode === "ish" ? 10 : 5.5; // ishga ketayotganda javobi o'qib bo'linsin
    if (Math.hypot(p.x - player.x, p.z - player.z) > far) this.close();
    else this.head();
  }
}
