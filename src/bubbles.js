// Odam boshi ustidagi gap pufakchalari: bozorda hamma gaplashayotgani ko'rinib turadi.
import * as THREE from "three";

const RANGE = 20;
const at = new THREE.Vector3();

export class Bubbles {
  constructor(camera, layer) {
    this.camera = camera;
    this.layer = layer;
    this.list = [];
  }

  /** body: actors.js dagi Hero. Shu odamning oldingi gapi almashtiriladi. */
  say(body, text, seconds = 3.2) {
    let b = this.list.find((e) => e.body === body);
    if (!b) {
      if (this.list.length >= 9) this.remove(this.list[0]);
      const node = document.createElement("p");
      node.className = "bubble";
      node.hidden = true;
      this.layer.append(node);
      b = { body, node };
      this.list.push(b);
    }
    b.node.textContent = text.length > 90 ? `${text.slice(0, 88)}…` : text;
    b.time = seconds;
  }

  remove(b) {
    b.node.remove();
    this.list.splice(this.list.indexOf(b), 1);
  }

  clear() {
    for (const b of [...this.list]) this.remove(b);
  }

  update(dt, focus) {
    for (const b of [...this.list]) {
      if ((b.time -= dt) <= 0) { this.remove(b); continue; }
      const root = b.body.root, p = root.position;
      const d = Math.hypot(p.x - focus.x, p.z - focus.z);
      at.set(p.x, p.y + 2.05 * root.scale.y, p.z).project(this.camera);
      const show = root.visible && d < RANGE && at.z < 1 && Math.abs(at.x) < 1.05 && Math.abs(at.y) < 1.05;
      b.node.hidden = !show;
      if (!show) continue;
      b.node.style.transform = `translate(${((at.x + 1) / 2) * innerWidth}px, ${((1 - at.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
      b.node.style.opacity = String(Math.min(1, (RANGE - d) / 6));
    }
  }
}
