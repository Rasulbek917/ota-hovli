// Kirish videosi: o'yinga kirishdan oldin qishloqning o'zida kino kadrlari (fayl yuklanmaydi, telefonda ham ishlaydi).
import * as THREE from "three";
import { height } from "./layout.js";

// [x, yerdan balandlik, z]; time - sutka ulushi (0.5 = tush)
const SHOTS = [
  { seconds: 6, time: [0.272, 0.31], from: [-170, 70, 230], to: [-60, 36, 130], look: [[10, 0, 0], [0, 0, -5]], text: "Xorazm. Tog‘ etagidagi qishloqda tong otmoqda." },
  { seconds: 5, time: [0.38, 0.4], from: [66, 9, 72], to: [46, 3.2, 60], look: [[30, 1.5, 40], [24, 1.3, 38]], text: "Bozor qaynaydi: savdo, shov-shuv, issiq non." },
  { seconds: 5, time: [0.46, 0.48], from: [130, 26, 110], to: [190, 12, 40], look: [[280, 0, -40], [280, 0, -70]], text: "Yer boqadi: bug‘doy, paxta, tomorqa." },
  { seconds: 5, time: [0.6, 0.62], from: [-215, 26, 95], to: [-285, 17, 55], look: [[-400, 18, 0], [-420, 24, -10]], text: "Tog‘ tomonda esa o‘g‘rilar izi bor…" },
  { seconds: 5, time: [0.71, 0.73], from: [13, 7.5, 20], to: [4, 3.4, 4], look: [[0, 1.5, -12], [0, 1.6, -16]], text: "Sizga otangizdan bitta hovli va qarz qoldi." },
  { seconds: 6, time: [0.735, 0.75], from: [2.4, 1.75, 0.6], to: [1.0, 1.55, -1.4], look: [[0, 1.25, -5], [0, 1.4, -5]], hero: [0, -5], text: "Endi hammasi o‘zingizga bog‘liq.", title: true },
];
export const LENGTH = SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const el = (tag, className, text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Kirish videosi. */
export function playIntro(stage, done) {
  return playFilm(stage, { shots: SHOTS, label: "Kirish videosi", title: "Ota Hovli", subtitle: stage.name ? `${stage.name}ning hikoyasi` : "Qishloqdan shahargacha" }, done);
}

/**
 * Videoni chaladi, tugagach (yoki o'tkazib yuborilganda) done() chaqiriladi.
 * stage: {camera, renderer, scene, frame(dt, look, time), hero, sounds, speak(matn)}
 * Kadrda: from/to/look - kamera; flat - balandlik yerdan emas; hero - [x, z]; act(k, p) - har kadr harakati.
 */
export function playFilm(stage, film, done) {
  const { camera, renderer, scene, hero, sounds } = stage, SHOTS = film.shots;
  const root = el("div", "kino"), shade = el("div", "kino-shade"), caption = el("p", "kino-text"), title = el("div", "kino-title"), skip = el("button", "kino-skip", "O‘tkazib yuborish ›");
  title.append(el("strong", "", film.title), el("span", "", film.subtitle));
  title.hidden = true;
  skip.type = "button";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", film.label);
  root.append(shade, caption, title, skip);
  document.body.append(root);
  document.body.classList.add("cine");

  const home = { position: hero.root.position.clone(), turn: hero.root.rotation.y, visible: hero.root.visible };
  const from = new THREE.Vector3(), to = new THREE.Vector3(), look = new THREE.Vector3(), aim = new THREE.Vector3();
  const spot = (v, [x, y, z]) => v.set(x, (SHOTS[index].flat ? 0 : height(x, z)) + y, z);
  let index = -1, t = 0, last = 0, over = false;

  function cut(i) {
    index = i;
    t = 0;
    const shot = SHOTS[i];
    caption.textContent = shot.text;
    caption.classList.remove("on");
    void caption.offsetWidth; // matn har kadrda qaytadan paydo bo'ladi
    caption.classList.add("on");
    title.hidden = !shot.title;
    hero.root.visible = !!shot.hero;
    if (shot.hero) {
      const [x, z] = shot.hero;
      hero.root.position.set(x, shot.flat ? 0 : height(x, z), z);
      hero.root.rotation.y = shot.turn ?? 0;
    }
    stage.speak(shot.text);
  }

  function finish() {
    if (over) return;
    over = true;
    renderer.setAnimationLoop(null);
    removeEventListener("keydown", key, true);
    hero.root.position.copy(home.position);
    hero.root.rotation.y = home.turn;
    hero.root.visible = home.visible;
    globalThis.speechSynthesis?.cancel();
    sounds.music(0.1, 0);
    root.remove();
    document.body.classList.remove("cine");
    done();
  }

  const key = (e) => {
    e.stopPropagation();
    if (["Escape", "Enter", "Space"].includes(e.code)) {
      e.preventDefault();
      finish();
    }
  };

  function begin() {
    sounds.start();
    camera.clearViewOffset();
    addEventListener("keydown", key, true);
    cut(0);
    last = performance.now();
    renderer.setAnimationLoop((now) => {
      const passed = Math.max(now - last, 0) / 1000, dt = Math.min(passed, 0.05);
      last = now;
      // video vaqti soat bo'yicha: sekin qurilmada kadr siyrak bo'ladi, lekin cho'zilib ketmaydi
      t += Math.min(passed, 0.5);
      const shot = SHOTS[index], p = Math.min(1, t / shot.seconds);
      const k = calm.matches ? 0.5 : p * p * (3 - 2 * p);
      camera.position.lerpVectors(spot(from, shot.from), spot(to, shot.to), k);
      look.lerpVectors(spot(aim, shot.look[0]), spot(to, shot.look[1]), k);
      camera.lookAt(look);
      hero.animate(dt, 0);
      shot.act?.(k, p, dt);
      // qorayib almashadi
      shade.style.opacity = Math.max(1 - t / 0.6, shot.title ? 0 : 1 - (shot.seconds - t) / 0.45, 0).toFixed(2);
      stage.frame(dt, look, THREE.MathUtils.lerp(shot.time[0], shot.time[1], p));
      sounds.music(dt, Math.min(1, 0.25 + index * 0.15), false);
      renderer.render(scene, camera);
      if (t < shot.seconds) return;
      if (index + 1 < SHOTS.length) cut(index + 1);
      else finish();
    });
  }

  skip.addEventListener("click", finish);
  // tovush brauzerda faqat bosishdan keyin chiqadi: sahifa yangi ochilgan bo'lsa tugma ko'rsatiladi
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) {
    const go = el("button", "kino-play", "▶  Videoni boshlash");
    go.type = "button";
    shade.style.opacity = "1";
    root.append(go);
    go.addEventListener("click", () => { go.remove(); begin(); });
    go.focus();
  } else begin();
  return finish;
}
