// Hayvonlarning oyoqlari: model fayllari o'zgarmaydi, qadam tashlash chizish paytida (shaderda) hosil qilinadi.
import * as THREE from "three";

// hip: son bo'g'imi balandligi, legs: oldingi va orqa oyoqlar o'qi (x), stride: bir qadam aylanasida bosiladigan yo'l
const QUAD = { wide: 0.16, swing: 0.5, stride: 0.75, hip: 0.46, legs: [0.25, -0.25] };
const BIRD = { wide: 0.1, swing: 0.75, stride: 0.22, hip: 0.17, legs: [0.03, 0.03] };
const SPEC = {
  sigir: { wide: 0.21, swing: 0.45, stride: 1.25, hip: 0.66, legs: [0.55, -0.6] },
  eshak: { wide: 0.17, swing: 0.45, stride: 1.05, hip: 0.66, legs: [0.4, -0.45] },
  qoy: QUAD, echki: QUAD, tovuq: BIRD, xoroz: BIRD,
  it: { wide: 0.15, swing: 0.55, stride: 0.85, hip: 0.4, legs: [0.25, -0.25] },
  bori: { wide: 0.15, swing: 0.55, stride: 1.05, hip: 0.45, legs: [0.31, -0.31] },
  tulki: { wide: 0.1, swing: 0.6, stride: 0.65, hip: 0.23, legs: [0.19, -0.19] },
  ayiq: { wide: 0.24, swing: 0.4, stride: 1.4, hip: 0.5, legs: [0.46, -0.45] },
  jayron: { wide: 0.12, swing: 0.6, stride: 1.1, hip: 0.5, legs: [0.24, -0.26] },
  quyon: { wide: 0.07, swing: 0.7, stride: 0.45, hip: 0.13, legs: [0.1, -0.09] },
};

const rigs = [];
const num = (v) => v.toFixed(3);

function walking(material, spec, uniforms, kind) {
  const [front, back] = spec.legs, offset = front === back ? "side * 0.5" : "fore * 0.25 + side * 0.5";
  const textured = material.onBeforeCompile; // teksturali material o'z o'zgarishlarini saqlaydi
  material.onBeforeCompile = function (shader, renderer) {
    textured.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = "uniform float uPhase;\nuniform float uAmp;\n" + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      if (position.y < ${num(spec.hip)}) {
        float fore = abs(position.x - (${num(front)})) < ${num(spec.wide)} ? 1.0 : 0.0;
        float hind = abs(position.x - (${num(back)})) < ${num(spec.wide)} ? 1.0 : 0.0;
        if (fore + hind > 0.0) {
          float pivot = fore > 0.5 ? ${num(front)} : ${num(back)};
          float side = position.z > 0.0 ? 1.0 : 0.0;
          float turn = uPhase + (${offset}) * 6.2832;
          float w = 1.0 - smoothstep(${num(spec.hip * 0.7)}, ${num(spec.hip)}, position.y);
          float a = sin(turn) * ${num(spec.swing)} * uAmp * w;
          vec2 d = vec2(position.x - pivot, position.y - ${num(spec.hip)});
          transformed.x = pivot + d.x * cos(a) - d.y * sin(a);
          transformed.y = ${num(spec.hip)} + d.x * sin(a) + d.y * cos(a) + max(0.0, cos(turn)) * ${num(spec.hip * 0.14)} * uAmp * w;
        }
      }`);
  };
  material.customProgramCacheKey = () => `legs-${kind}`;
  return material;
}

/** Hayvon modeliga qadam tashlashni qo'shadi. */
export function rig(root, kind) {
  const spec = SPEC[kind];
  if (!spec) return;
  let body = null;
  root.traverse((n) => { if (n.isMesh && (!body || n.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = n; });
  if (!body) return;
  const uniforms = { uPhase: { value: Math.random() * 6.28 }, uAmp: { value: 0 } };
  body.material = walking(body.material.clone(), spec, uniforms, kind);
  // soyada ham oyoqlar qimirlaydi
  body.customDepthMaterial = walking(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), spec, uniforms, kind);
  rigs.push({ root, spec, uniforms, x: root.position.x, z: root.position.z });
}

/** Har kadrda: hayvon qancha yurgan bo'lsa, oyog'i shuncha qadam tashlaydi. */
export function stepLegs(dt) {
  if (dt <= 0) return;
  for (let i = rigs.length - 1; i >= 0; i--) {
    const r = rigs[i], p = r.root.position;
    if (!r.root.parent) { rigs.splice(i, 1); continue; } // sahnadan olib tashlangan
    let d = Math.hypot(p.x - r.x, p.z - r.z);
    r.x = p.x;
    r.z = p.z;
    if (d > 1.5) d = 0; // ko'chirib qo'yilgan
    const { uAmp, uPhase } = r.uniforms, goal = d / dt > 0.04 ? 1 : 0;
    uAmp.value += (goal - uAmp.value) * Math.min(1, dt * 7);
    uPhase.value = (uPhase.value + (d / r.spec.stride) * Math.PI * 2) % (Math.PI * 2000);
  }
}
