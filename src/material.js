// Haqiqiy (PBR) materiallar.
//
// Blender GLB ichiga har bir materialning tekstura to'plami va rangini yozadi (models/src/materials.py).
// O'yinda barcha teksturalar uchta massiv-teksturada turadi, har bir uchburchak o'z qatlamini va
// rangini vertex atributida olib yuradi. Shuning uchun model bitta mesh, bitta material bo'lib chiziladi:
// materiallar ko'paygani bilan chizish soni ko'paymaydi.
import * as THREE from "three";
import { retry } from "./yuklash.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** To'plam nomi: necha metrda takrorlanadi. Tartib = massivdagi qatlam raqami. */
const TILE = {
  suvoq: 2.2, loy: 1.8, gisht: 1.6, yogoch: 1, taxta: 1.6, cherepitsa: 1.6, shifer: 1.8, tunuka: 1.4, temir: 0.8,
  tosh: 1.4, somon: 1, postloq: 0.7, mato: 0.5, gilam: 0.45, tuproq: 1.8, maysa: 2.4, yol: 3,
};
const SETS = Object.keys(TILE);
const PLAIN = SETS.length; // oxirgi qatlam: tekis rang (oq, silliq)
const METAL = 0.35; // sahnada aks muhiti yo'q: to'liq metall qorayib ko'rinadi

const phone = matchMedia("(pointer: coarse)").matches;
const shared = { uAlb: { value: null }, uNrm: { value: null }, uOrm: { value: null } };
/** Daraxt tanasi haqiqiy po'stloq teksturasini shu yerdan o'qiydi. */
export const bark = { uAlb: shared.uAlb, layer: SETS.indexOf("postloq") };

const empty = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat);
empty.needsUpdate = true;
/** Fasl va ob-havo: barcha materiallar shu qiymatlarni o'qiydi (obhavo.js yangilaydi). */
export const weather = {
  uTime: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uRain: { value: 0 }, uWind: { value: 0.15 },
  uGreen: { value: 1 }, uTall: { value: 1 }, uLeaf: { value: 1 }, uYellow: { value: 0 }, uBlossom: { value: 0 },
  uCropH: { value: 1 }, uCropTint: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color(0xa9c8ea) }, uIce: { value: 0 }, uCloud: { value: 0 }, uDark: { value: 0 },
  // tom niqobi: r*32 = shu nuqtadagi shift balandligi; undan pastga yomg'ir va qor tegmaydi
  uShelter: { value: empty }, uShelterRect: { value: new THREE.Vector3(0, 0, 0) },
};

export const WEATHER_GLSL = `
  uniform float uTime, uWet, uSnow, uRain;
  uniform vec3 uSky, uShelterRect;
  uniform sampler2D uShelter;
  varying vec3 vWx;
  varying float vOpen;
  float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }`;

const WEATHER_VERTEX = `#include <project_vertex>
  vec4 wx = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  wx = instanceMatrix * wx;
  #endif
  vWx = (modelMatrix * wx).xyz;
  #ifdef USE_SKINNING
  vOpen = 0.0;
  #else
  vOpen = 1.0;
  #endif`;

/** Namlik, ko'lmak va qor: yuqoriga qaragan ochiq yuzalarda. */
const WEATHER_FRAGMENT = `
  if (vOpen < 0.5) {
    float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    float above = clamp(dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) * 0.5 + 0.7, 0.0, 1.0);
    totalEmissiveRadiance += (diffuseColor.rgb * 0.9 + 0.012) * uSky * edge * edge * edge * above * 1.4;
  }
  if (vOpen > 0.5 && uWet + uSnow > 0.002) {
    float roof = texture2D(uShelter, (vWx.xz - uShelterRect.xy) * uShelterRect.z).r * 32.0;
    if (vWx.y > roof - 0.25) {
      float upness = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      diffuseColor.rgb *= 1.0 - 0.34 * uWet;
      roughnessFactor *= 1.0 - 0.45 * uWet * smoothstep(0.1, 0.9, upness);
      if (uWet > 0.42 && upness > 0.985 && vWx.y < 1.5) {
        float pool = smoothstep(0.66, 0.76, wNoise(vWx.xz * 0.42) * 0.72 + wNoise(vWx.xz * 1.6) * 0.28) * smoothstep(0.42, 0.85, uWet);
        if (pool > 0.0) {
          float graze = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          diffuseColor.rgb *= 1.0 - 0.62 * pool;
          roughnessFactor = mix(roughnessFactor, 0.05, pool);
          totalEmissiveRadiance += uSky * pool * (0.006 + 0.16 * graze);
          if (uRain > 0.05) {
            vec2 cell = floor(vWx.xz * 3.0);
            float d = length(fract(vWx.xz * 3.0) - 0.2 - 0.6 * vec2(wHash(cell), wHash(cell + 7.1)));
            float phase = fract(uTime * 1.5 + wHash(cell + 3.3));
            totalEmissiveRadiance += uSky * smoothstep(0.05, 0.0, abs(d - phase * 0.45)) * (1.0 - phase) * uRain * pool;
          }
        }
      }
      if (uSnow > 0.002) {
        float grain = wNoise(vWx.xz * 0.9) * 0.6 + wNoise(vWx.xz * 3.7) * 0.4;
        float white = smoothstep(0.3, 0.72, upness) * smoothstep(1.02 - uSnow * 1.25, 1.2 - uSnow * 1.25, grain);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.83, 0.88) + (grain - 0.5) * 0.07, white);
        roughnessFactor = mix(roughnessFactor, 0.72, white);
      }
    }
  }`;

/** Tik yuzalar: yerga yaqin joyi qorayadi (burchakdagi soya, loy sachragani) va sirt dog'-dog' bo'ladi. */
const GROUNDING = `
  {
    float side = 1.0 - abs(dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
    diffuseColor.rgb *= 1.0 - 0.36 * side * (1.0 - smoothstep(0.02, 0.8, vWx.y)) * step(-0.6, vWx.y);
    if (vOpen > 0.5) diffuseColor.rgb *= 1.0 - 0.16 * side * wNoise(vec2(vWx.x + vWx.z, vWx.y * 1.7) * 0.85) * wNoise(vec2(vWx.x - vWx.z, vWx.y) * 3.1);
  }`;

/** Shader'ga namlik va qorni qo'shadi (normal hisoblangandan keyin). */
function weathered(shader) {
  Object.assign(shader.uniforms, weather);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vWx;\nvarying float vOpen;")
    .replace("#include <project_vertex>", WEATHER_VERTEX);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>${WEATHER_GLSL}`)
    .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>${WEATHER_FRAGMENT}${GROUNDING}`);
}

/** Barcha teksturalarni o'qiydi. Telefonda kichikroq o'lchamda (xotira uchun). */
export async function loadSurfaces(onStep = () => {}) {
  const size = phone ? 256 : 512, bytes = size * size * 4;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  const loader = new THREE.ImageLoader();
  const kinds = [
    ["color", "uAlb", [255, 255, 255], THREE.SRGBColorSpace],
    ["normal", "uNrm", [128, 128, 255], THREE.NoColorSpace],
    ["arm", "uOrm", [255, 255, 255], THREE.NoColorSpace], // R soya, G gadir-budurlik, B metall
  ];
  await Promise.all(kinds.map(async ([kind, key, plain, space]) => {
    const images = await Promise.all(SETS.map(async (set) => {
      const image = await retry(() => loader.loadAsync(`models/textures/${set}_${kind}.jpg`));
      onStep();
      return image;
    }));
    const data = new Uint8Array(bytes * (PLAIN + 1));
    images.forEach((image, i) => {
      g.drawImage(image, 0, 0, size, size);
      data.set(g.getImageData(0, 0, size, size).data, bytes * i);
    });
    for (let k = bytes * PLAIN; k < data.length; k += 4) data.set([...plain, 255], k);
    const texture = new THREE.DataArrayTexture(data, size, size, PLAIN + 1);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = phone ? 2 : 6;
    texture.colorSpace = space;
    texture.needsUpdate = true;
    shared[key].value = texture;
  }));
}

export const SURFACE_STEPS = SETS.length * 3;

// normal xaritasi qiya (tbn) hisoblanishi uchun three ga bitta "bo'sh" rasm kerak
const flatNormal = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
flatNormal.needsUpdate = true;

const DECLARE = `
  uniform highp sampler2DArray uAlb;
  uniform highp sampler2DArray uNrm;
  uniform highp sampler2DArray uOrm;`;

/**
 * Teksturali material. Modeldan kelgan geometriyada o'z rangi va teksturasi bor;
 * boshqa geometriyada oddiy `color` ishlatiladi.
 * cloth - kiyim rangi (odamlar bir xil bo'lmasin), bright - ho'l tuproq kabi qoraytirish.
 */
export class Surface extends THREE.MeshStandardMaterial {
  constructor({ cloth = null, bright = 1, crop = false, ...params } = {}) {
    super(params);
    this.crop = crop; // qo'shni dalalar ekini: faslga qarab bo'yi va rangi o'zgaradi
    this.own = { uCloth: { value: new THREE.Vector4(0, 0, 0, 0) }, uBright: { value: new THREE.Color(bright, bright, bright) } }; // w = 0: kiyim almashtirilmaydi
    if (cloth !== null) {
      const c = new THREE.Color(cloth);
      this.own.uCloth.value.set(c.r, c.g, c.b, 1);
    }
    this.normalMap = flatNormal;
  }

  copy(source) {
    super.copy(source);
    this.own.uCloth.value.copy(source.own.uCloth.value);
    this.own.uBright.value.copy(source.own.uBright.value);
    this.crop = source.crop;
    return this;
  }

  /** Butun yuzaga rang berish (masalan, ot tusi). */
  tint(r, g, b) { this.own.uBright.value.setRGB(r, g, b); }

  customProgramCacheKey() { return this.crop ? "surface-crop" : "surface"; }

  onBeforeCompile(shader) {
    Object.assign(shader.uniforms, shared, this.own);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 surf;\nattribute vec3 surf2;\nvarying vec4 vSurf;\nvarying vec3 vSurf2;\nvarying vec3 vBind;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf = surf;\nvSurf2 = surf2;\nvBind = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>${DECLARE}
        uniform vec4 uCloth;
        uniform vec3 uBright;
        varying vec4 vSurf;
        varying vec3 vSurf2;
        varying vec3 vBind;`)
      .replace("#include <map_fragment>", `
        bool painted = vSurf.w > 1.5;
        vec3 surfUv = vec3(vNormalMapUv, painted ? floor(vSurf.w - 1.5) : ${PLAIN}.0);
        vec3 surfAlbedo = texture(uAlb, surfUv).rgb;
        vec3 surfOrm = texture(uOrm, surfUv).rgb;
        if (painted) diffuseColor.rgb = (uCloth.w > 0.5 && vSurf2.z > 0.5 ? uCloth.rgb : vSurf.rgb) * surfAlbedo;
        diffuseColor.rgb *= uBright;
        // jun: yotgan tolalar va yumshoq dog'lar (mol-hol plastmassadek tekis ko'rinmasin)
        if (painted && vSurf2.z < -0.5) {
          float tuft = wNoise(vec2((vBind.x + vBind.z * 0.35) * 130.0, vBind.y * 40.0 + vBind.z * 18.0));
          float spot = wNoise(vec2(vBind.z * 7.0 + vBind.x * 5.0, vBind.y * 7.0));
          diffuseColor.rgb *= (0.76 + 0.48 * tuft) * (0.85 + 0.3 * spot);
        }
        // kiyim: tik burmalar, to'qima va ensiz yo'l-yo'l mato (tana bilan birga harakatlanadi)
        if (painted && vSurf2.z > 0.5) {
          float fold = wNoise(vec2(vBind.x * 17.0 + vBind.z * 11.0, vBind.y * 3.5));
          float weave = wNoise(vec2((vBind.x + vBind.z) * 190.0, vBind.y * 190.0));
          // naqsh koordinatasi: gavda atrofida yoki (qo'lda) yeng atrofida aylanma
          float axis = vBind.y > 1.16 ? 0.18 + (1.46 - vBind.y) * 0.37 : 0.29 + (1.16 - vBind.y) * 0.17;
          bool sleeve = vBind.y > 0.9 && abs(vBind.x) > axis - 0.07;
          float turn = (sleeve ? atan(vBind.z, abs(vBind.x) - axis) : atan(vBind.x, vBind.z)) * 0.1591549;
          float sharp = 1.0 - smoothstep(0.22, 0.6, length(fwidth(vBind)) / 0.03); // uzoqda miltillamasin
          if (vSurf2.z > 2.5) {
            // atlas: chetlari yoyilgan "alanga" naqshlari
            float column = turn * (sleeve ? 5.0 : 13.0);
            float cell = floor(column);
            float ragged = (wNoise(vec2(column * 9.0, vBind.y * 45.0)) - 0.5) * 0.32;
            float row = vBind.y / 0.15 + mod(cell, 2.0) * 0.5 + ragged;
            float spot = abs(fract(column) - 0.5 + ragged * 0.35) + abs(fract(row) - 0.5) * 0.9;
            vec3 base = diffuseColor.rgb;
            vec3 cream = vec3(0.72, 0.6, 0.42) * surfAlbedo;
            vec3 other = mix(base.gbr, base.brg, mod(floor(row), 2.0)) * 1.15;
            vec3 pattern = spot < 0.24 ? other : spot < 0.4 ? cream : spot < 0.47 ? base * 0.25 : base;
            diffuseColor.rgb = mix(mix(base, cream, 0.12), pattern, sharp);
          } else if (vSurf2.z > 1.5) {
            // beqasam: ensiz och va to'q yo'llar
            float band = fract(turn * (sleeve ? 9.0 : 26.0));
            float light = step(0.08, band) * step(band, 0.17);
            float dark = step(0.3, band) * step(band, 0.56);
            float line = step(0.42, band) * step(band, 0.45);
            vec3 cloth = diffuseColor.rgb;
            vec3 woven = cloth * (1.0 - 0.42 * dark) + vec3(0.34, 0.29, 0.18) * light + cloth * 1.3 * line;
            diffuseColor.rgb = mix(cloth * 0.94, woven, sharp);
          }
          diffuseColor.rgb *= (0.8 + 0.38 * fold) * (0.91 + 0.18 * weave);
          diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.018)); // qora mato soyada o'pirilib ko'rinmasin
        }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = painted ? clamp(vSurf2.x * surfOrm.g, 0.05, 1.0) : roughness;")
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = painted ? vSurf2.y * surfOrm.b * ${METAL} : metalness;`)
      .replace("#include <normal_fragment_maps>", `
        vec3 mapN = texture(uNrm, surfUv).xyz * 2.0 - 1.0;
        mapN.y = -mapN.y;
        normal = normalize(tbn * mapN);`)
      .replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= surfOrm.r;");
    // kiyim etagi shamolda hilpiraydi
    shader.uniforms.uWind = weather.uWind;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind, uTime;")
      .replace("#include <skinning_vertex>", `#include <skinning_vertex>
        #ifdef USE_SKINNING
        if (surf2.z > 0.5 && transformed.y < 1.0) transformed.x += sin(uTime * 7.0 + transformed.y * 9.0 + transformed.z * 6.0) * 0.035 * max(0.0, uWind - 0.25) * (1.0 - transformed.y);
        #endif`);
    if (this.crop) {
      shader.uniforms.uCropH = weather.uCropH;
      shader.uniforms.uCropTint = weather.uCropTint;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uCropH;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y *= uCropH;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uCropTint;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= uCropTint;");
    }
    weathered(shader);
  }
}

/** Yer: o't, tuproq (loy), tosh va qum bitta sirtda aralashadi (blend = tuproq, tosh, qum). */
export class Ground extends THREE.MeshStandardMaterial {
  constructor() {
    super({ vertexColors: true, roughness: 0.97, metalness: 0 });
    this.normalMap = flatNormal;
  }

  customProgramCacheKey() { return "ground"; }

  onBeforeCompile(shader) {
    Object.assign(shader.uniforms, shared);
    const layer = (set) => `${SETS.indexOf(set)}.0`;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 blend;\nvarying vec3 vBlend;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBlend = blend;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>${DECLARE}
        varying vec3 vBlend;`)
      .replace("#include <map_fragment>", `
        vec2 gUv = vNormalMapUv;
        // takrorlanish sezilmasin: ikkinchi namuna burilgan va yirikroq
        vec2 gUv2 = mat2(0.8, -0.6, 0.6, 0.8) * gUv * 0.41 + 0.37;
        vec3 sward = mix(texture(uAlb, vec3(gUv, ${layer("maysa")})).rgb, texture(uAlb, vec3(gUv2, ${layer("maysa")})).rgb, smoothstep(0.35, 0.65, wNoise(vWx.xz * 0.23)));
        vec3 ground = sward * vec3(1.4, 1.38, 1.12);
        // fasl: bahorda yam-yashil, kech kuz va qishda qurigan
        ground = mix(vec3(dot(ground, vec3(0.33))) * vec3(1.3, 1.08, 0.72), ground * vec3(0.95, 1.05, 0.9), uGreen);
        // o'tloq bir tekis emas: to'q beda to'plari, quruq dog'lar va yalang tuproq
        float clover = smoothstep(0.56, 0.7, wNoise(vWx.xz * 0.34 + 19.0) * 0.65 + wNoise(vWx.xz * 1.7) * 0.35);
        float straw = smoothstep(0.6, 0.76, wNoise(vWx.xz * 0.16 + 47.0) * 0.7 + wNoise(vWx.xz * 1.1 + 3.0) * 0.3);
        ground = mix(ground, ground * vec3(0.6, 0.86, 0.52), clover * uGreen);
        ground = mix(ground, vec3(dot(ground, vec3(0.33))) * vec3(1.6, 1.34, 0.8), straw * 0.65);
        float bare = smoothstep(0.66, 0.75, wNoise(vWx.xz * 0.55 + 71.0) * 0.6 + wNoise(vWx.xz * 2.3) * 0.4);
        vec3 earth = texture(uAlb, vec3(gUv * 1.3, ${layer("tuproq")})).rgb;
        ground = mix(ground, mix(earth, vec3(dot(earth, vec3(0.33))), 0.35) * vec3(1.45, 1.4, 1.24), max(vBlend.x, bare * 0.8 * (1.0 - vBlend.y)));
        float grain = dot(earth, vec3(0.33));
        ground = mix(ground, mix(vec3(0.36, 0.25, 0.13), vec3(grain) * vec3(2.3, 1.75, 1.05), 0.5), vBlend.z);
        // tosh teksturasi faqat tosh bor joyda o'qiladi
        if (vBlend.y > 0.004) {
          vec3 stone = textureGrad(uAlb, vec3(gUv * 0.35, ${layer("tosh")}), dFdx(vNormalMapUv) * 0.35, dFdy(vNormalMapUv) * 0.35).rgb * vec3(0.95, 0.74, 0.55);
          ground = mix(ground, mix(stone, vec3(0.2, 0.13, 0.08), 0.3), vBlend.y);
        }
        // takrorlanish sezilmasligi uchun yirik dog'lar
        float patches = texture(uAlb, vec3(gUv * 0.047, ${layer("tosh")})).g;
        ground *= mix(1.0, clamp(patches * 4.2, 0.6, 1.5), 0.45);
        // tog' yonbag'ri: qoya qatlamlari, jarliklar va siyrak o'simlik
        if (vWx.y > 1.5) {
          float high = smoothstep(1.5, 9.0, vWx.y);
          float gully = wNoise(vWx.xz * 0.075) * 0.62 + wNoise(vWx.xz * 0.23) * 0.38;
          float band = sin(vWx.y * 0.5 + wNoise(vWx.xz * 0.018) * 11.0);
          ground *= mix(1.0, 0.56 + 0.8 * gully + 0.12 * band * vBlend.y, high);
          float scrub = smoothstep(0.62, 0.8, wNoise(vWx.xz * 0.11 + 7.0) * 0.6 + wNoise(vWx.xz * 0.9) * 0.4) * (1.0 - smoothstep(30.0, 60.0, vWx.y));
          ground = mix(ground, ground * vec3(0.5, 0.68, 0.36), scrub * high * (1.0 - vBlend.y * 0.6));
        }
        // past-baland joylar rangda ham seziladi
        ground *= 0.86 + 0.28 * wNoise(vWx.xz * 2.6);
        diffuseColor.rgb = ground;`)
      .replace("#include <normal_fragment_maps>", `
        vec3 mapN = texture(uNrm, vec3(gUv, mix(${layer("maysa")}, ${layer("tuproq")}, step(0.5, vBlend.x)))).xyz * 2.0 - 1.0;
        mapN.y = -mapN.y;
        mapN.xy *= 1.45 - vBlend.z * 0.8;
        // mayda g'adir-budurlik: nur tushganda yer tekis ko'rinmaydi (faqat yaqinda, telefonda o'chiq)
        ${phone ? "" : `float closeBy = 1.0 - smoothstep(18.0, 45.0, length(vViewPosition));
        if (closeBy > 0.0) {
          vec2 q = vWx.xz * 2.6;
          float h = wNoise(q);
          mapN.xy += vec2(h - wNoise(q + vec2(0.4, 0.0)), h - wNoise(q + vec2(0.0, 0.4))) * 1.5 * closeBy;
        }`}
        normal = normalize(tbn * mapN);`);
    shader.uniforms.uGreen = weather.uGreen;
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uGreen;");
    weathered(shader);
  }
}

// ---------------------------------------------------------------- geometriyani bo'yash

/** UV ni metr hisobida quti usulida yoyadi (kodda yasalgan shakllar uchun). */
function boxUv(geometry, tile) {
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), -p.getY(i)] : [p.getX(i), -p.getY(i)];
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

function fill(geometry, name, values) {
  const n = geometry.attributes.position.count, size = values.length;
  const data = new Float32Array(n * size);
  for (let i = 0; i < n; i++) data.set(values, i * size);
  geometry.setAttribute(name, new THREE.BufferAttribute(data, size));
}

/** Namuna (sample() qaytargan yoki paint() yasagan) bo'yicha bo'yaydi. */
export function dress(geometry, look) {
  if (!look) return geometry;
  fill(geometry, "surf", look.surf);
  fill(geometry, "surf2", look.surf2);
  boxUv(geometry, TILE[SETS[look.surf[3] - 2]] ?? 1);
  return geometry;
}

/** set: tekstura to'plami yoki null (tekis rang); tint: rang (teksturaga ko'paytiriladi). */
export function paint(geometry, set, tint = 0xffffff, rough = 1, metal = 0) {
  const c = new THREE.Color(tint), layer = set ? SETS.indexOf(set) : PLAIN;
  return dress(geometry, { surf: [c.r, c.g, c.b, layer + 2], surf2: [rough, metal, 0] });
}

/** Modelning shartga mos yuzalarida eng ko'p uchraydigan ko'rinish. accept(normalY, balandlik ulushi). */
export function sample(model, accept = () => true) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model), height = Math.max(1e-3, box.max.y - box.min.y);
  const found = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  model.traverse((node) => {
    if (!node.isMesh || !node.geometry.attributes.surf) return;
    const { position, surf, surf2 } = node.geometry.attributes, index = node.geometry.index;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const [i0, i1, i2] = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      a.fromBufferAttribute(position, i0).applyMatrix4(node.matrixWorld);
      b.fromBufferAttribute(position, i1).applyMatrix4(node.matrixWorld);
      c.fromBufferAttribute(position, i2).applyMatrix4(node.matrixWorld);
      const y = (a.y + b.y + c.y) / 3;
      n.subVectors(c, b).cross(a.sub(b));
      const area = n.length();
      if (!area || !accept(n.y / area, (y - box.min.y) / height)) continue;
      const look = { surf: [surf.getX(i0), surf.getY(i0), surf.getZ(i0), surf.getW(i0)], surf2: [surf2.getX(i0), surf2.getY(i0), 0] };
      const key = look.surf.join();
      const entry = found.get(key) ?? found.set(key, { look, area: 0 }).get(key);
      entry.area += area;
    }
  });
  return [...found.values()].sort((x, y) => y.area - x.area)[0]?.look ?? null;
}

// ---------------------------------------------------------------- GLB dan o'qilgan model

const base = new Surface({ roughness: 0.94, side: THREE.DoubleSide });
const KEEP = ["position", "normal", "uv", "surf", "surf2", "skinIndex", "skinWeight"];

/** GLB materiallarini vertex atributlariga aylantiradi va bo'laklarni bitta meshga birlashtiradi. */
export function prepare(gltf, name) {
  const groups = new Map();
  gltf.scene.traverse((node) => {
    if (!node.isMesh) return;
    const material = node.material, info = material.userData;
    let geometry = node.geometry;
    if (geometry.attributes.surf) geometry = geometry.clone();
    const n = geometry.attributes.position.count;
    for (const name of Object.keys(geometry.attributes)) if (!KEEP.includes(name)) geometry.deleteAttribute(name);
    if (!geometry.attributes.uv) geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const tint = new THREE.Color().setRGB(...(info.tint ?? [0.8, 0.8, 0.8]), THREE.SRGBColorSpace);
    const layer = info.set ? SETS.indexOf(info.set) : PLAIN;
    fill(geometry, "surf", [tint.r, tint.g, tint.b, layer + 2]);
    // 1: mato, 2: beqasam chopon, 3: atlas ko'ylak
    fill(geometry, "surf2", [info.rough ?? 0.9, info.metal ?? 0, !info.cloth ? 0 : material.name === "kiyim_qizil" ? 3 : 2]);
    if (material.name === "kiyim_qizil") geometry.userData.female = true;
    if (/^(yung|jun)_/.test(material.name)) coat(geometry, material.name);
    if (material.name === "teri") blush(geometry, name === "odam" || name === "qishloqi");
    node.geometry = geometry;
    node.material = base;
    const link = gltf.parser.associations.get(node);
    if (link?.meshes !== undefined && gltf.parser.associations.get(node.parent)?.meshes === link.meshes)
      (groups.get(node.parent) ?? groups.set(node.parent, []).get(node.parent)).push(node);
  });
  for (const [group, meshes] of groups) join(group, meshes);
}

/** Mol-hol juni: rangi bir tekis emas; otning oyoq, tumshuq va beli to'qroq, qorni ochroq. */
function coat(geometry, kind) {
  const p = geometry.attributes.position, surf = geometry.attributes.surf, surf2 = geometry.attributes.surf2;
  const c = new THREE.Color(), dark = new THREE.Color(0x1c110b), soft = THREE.MathUtils.smoothstep;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    c.setRGB(surf.getX(i), surf.getY(i), surf.getZ(i));
    c.multiplyScalar(0.93 + 0.14 * Math.sin(x * 17 + z * 9) * Math.sin(y * 13 + z * 5));
    if (kind === "yung_ot") {
      c.multiplyScalar(1 - 0.2 * soft(y, 1.45, 1.66) + 0.2 * soft(y, 0.86, 0.96) * (1 - soft(y, 1.02, 1.14)));
      c.lerp(dark, 0.85 * (1 - soft(y, 0.48, 0.82)));
      c.lerp(dark, 0.7 * soft(z, 1.18, 1.36));
    }
    surf.setXYZ(i, c.r, c.g, c.b);
    surf2.setXYZ(i, 1.5, 0, -1); // xira (yaltiramaydi); -1: tola chizilsin
  }
}

/** Yuz: yonoq va burunga qizillik, ko'z kosasiga soya; erkakda olingan soqolning ko'kimtir izi. */
function blush(geometry, male) {
  const p = geometry.attributes.position, surf = geometry.attributes.surf;
  const spot = (dx, wx, dy, wy) => Math.exp(-((dx / wx) ** 2) - (dy / wy) ** 2);
  const soft = THREE.MathUtils.smoothstep, stubble = new THREE.Color(0x5e4a40), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)), y = p.getY(i);
    if (y < 1.575 || y > 1.74 || p.getZ(i) < 0.02) continue;
    const red = Math.min(1, spot(x - 0.046, 0.02, y - 1.668, 0.018) + 0.7 * spot(x, 0.012, y - 1.665, 0.012));
    const shade = 1 - 0.1 * spot(x - 0.031, 0.016, y - 1.701, 0.01);
    c.setRGB(surf.getX(i) * shade * (1 + 0.05 * red), surf.getY(i) * shade * (1 - 0.2 * red), surf.getZ(i) * shade * (1 - 0.18 * red));
    if (male) c.lerp(stubble, 0.3 * soft(y, 1.578, 1.6) * (1 - soft(y, 1.644, 1.664)) * (1 - soft(x, 0.045, 0.068)));
    surf.setXYZ(i, c.r, c.g, c.b);
  }
}

function join(group, meshes) {
  const first = meshes[0];
  const geometry = mergeGeometries(meshes.map((m) => m.geometry));
  if (!geometry) return; // birlashmasa bo'laklar o'z holicha qoladi
  geometry.userData.female = meshes.some((m) => m.geometry.userData.female);
  const one = first.isSkinnedMesh ? new THREE.SkinnedMesh(geometry, base) : new THREE.Mesh(geometry, base);
  one.name = group.name;
  one.userData = group.userData;
  one.position.copy(group.position);
  one.quaternion.copy(group.quaternion);
  one.scale.copy(group.scale);
  if (first.isSkinnedMesh) one.bind(first.skeleton, first.bindMatrix);
  for (const child of [...group.children]) if (!meshes.includes(child)) one.add(child);
  group.parent.add(one);
  group.removeFromParent();
}

// ---------------------------------------------------------------- kiyim ranglari
// Kod har kimga "soya" beradi; shundan haqiqiy mato rangi tanlanadi.
const MEN = [0x6b4a34, 0x4f6a3c, 0x2f4468, 0x8a7a62, 0x34323a, 0x2f6a70, 0x7a2f2c];
const WOMEN = [0xa82a3a, 0x2f7a55, 0x6a3a7c, 0xc8862a, 0x2c5a96, 0xb0486a, 0x1f8a8a];
const SPECIAL = { 0xe4e4e4: 0xf2ece4, 0x2e2e2e: 0x201e24, 0x3c3c3c: 0x2a3d2e }; // kelin, kuyov, militsiya
const ORDER = [0x808080, 0x969696, 0x6a6a6a, 0xa8a8a8, 0x585858, 0x9a9a9a, 0x5c5c5c];

/** null: modelning o'z rangi qoladi (qahramon). */
export function clothFor(shade, female) {
  if (shade === 0x5e5e5e) return null;
  if (shade in SPECIAL) return SPECIAL[shade];
  const i = ORDER.indexOf(shade), list = female ? WOMEN : MEN;
  return list[(i >= 0 ? i : (shade >> 4) & 0xff) % list.length];
}
