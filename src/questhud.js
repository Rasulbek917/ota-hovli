// Vazifa kartasi, manzil ko'rsatkichi va "Vazifalar" oynasi.
import * as THREE from "three";
import { QUESTS, rankOf } from "./quests.js";
import { height } from "./layout.js";
import { touchText } from "./touch.js";

const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const el = (tag, id, text) => {
  const node = document.createElement(tag);
  if (id) node.id = id;
  if (text !== undefined) node.textContent = text;
  return node;
};
const amount = (quest, n) => (quest.money ? som(n) : `${n}/${quest.need}`);

export class QuestHud {
  constructor(hud, quests, ui, camera, sounds) {
    Object.assign(this, { quests, ui, camera, sounds, at: new THREE.Vector3(), next: 0, flash: 0 });
    this.card = el("button", "quest");
    this.card.type = "button";
    this.title = el("strong");
    this.count = el("span");
    this.hint = el("small");
    this.card.append(this.title, this.count, this.hint);
    this.card.addEventListener("click", () => { this.card.blur(); this.open(); });
    this.marker = el("div", "marker");
    this.arrow = el("i");
    this.far = el("span");
    this.marker.append(this.arrow, this.far);
    this.banner = el("p", "quest-done");
    this.banner.setAttribute("role", "status");
    this.banner.hidden = true;
    this.marker.hidden = true;
    hud.append(this.marker, this.card, this.banner);
  }

  /** Vazifa bajarilganda o'rtada katta yozuv. */
  celebrate(quest) {
    this.banner.replaceChildren(el("strong", "", "Vazifa bajarildi"), el("span", "", `${quest.title}${quest.reward ? ` · +${som(quest.reward)}` : ""}`));
    this.banner.hidden = false;
    this.flash = 4;
    this.sounds.chime();
  }

  open() {
    const { quests, ui } = this;
    ui.show("Vazifalar", () => {
      const now = quests.current;
      const out = [el("p", "", `${rankOf(quests.done)} · ${quests.done}/${QUESTS.length} vazifa bajarilgan`)];
      out[0].className = "note";
      out.push(ui.row(now.title, `${now.hint}${now.reward ? ` Mukofot: ${som(now.reward)}.` : ""}`));
      const later = QUESTS.slice(quests.done + 1, quests.done + 4);
      if (later.length) out.push(el("h3", "", "Keyin"));
      for (const quest of later) out.push(ui.row(quest.title, `Mukofot: ${som(quest.reward)}`));
      if (quests.done) out.push(el("h3", "", "Bajarilgan"));
      for (const quest of QUESTS.slice(0, quests.done).reverse()) out.push(ui.row(quest.title, "Bajarildi"));
      return out;
    });
  }

  /** Har kadr: kartani yangilaydi, manzilni ekranda ko'rsatadi. */
  update(dt, ctx) {
    if (this.flash > 0 && (this.flash -= dt) <= 0) this.banner.hidden = true;
    if ((this.next -= dt) <= 0) {
      this.next = 0.25;
      this.quests.update(ctx);
      const quest = this.quests.current;
      this.write(this.title, quest.title);
      this.write(this.count, quest.at ? amount(quest, this.quests.progress(ctx, quest)) : "");
      this.write(this.hint, touchText(quest.hint));
      this.goal = quest.at;
    }
    this.point(ctx);
  }

  write(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  point(ctx) {
    const goal = this.goal;
    const far = goal ? Math.hypot(goal.x - ctx.x, goal.z - ctx.z) : 0;
    this.marker.hidden = !goal || far < 4;
    if (this.marker.hidden) return;
    const camera = this.camera;
    camera.updateMatrixWorld();
    this.at.set(goal.x, height(goal.x, goal.z) + 2.6, goal.z).applyMatrix4(camera.matrixWorldInverse);
    const behind = this.at.z > -0.1, side = this.at.x;
    this.at.applyMatrix4(camera.projectionMatrix);
    let x = (this.at.x + 1) / 2, y = (1 - this.at.y) / 2;
    // ko'rinmasa ekran chetida, tugmalarga tegmaydigan joyda turadi; yon tomonda bo'lsa o'sha tomonni ko'rsatadi
    const out = behind || x < 0.22 || x > 0.74;
    if (behind) {
      x = side < 0 ? 0.22 : 0.74;
      y = 0.45;
    }
    x = THREE.MathUtils.clamp(x, 0.22, 0.74);
    y = THREE.MathUtils.clamp(y, 0.14, 0.6);
    this.marker.style.transform = `translate(${x * innerWidth}px, ${y * innerHeight}px)`;
    this.arrow.style.rotate = out ? `${side < 0 ? 90 : -90}deg` : "0deg";
    this.write(this.far, `${Math.round(far)} m`);
  }
}
