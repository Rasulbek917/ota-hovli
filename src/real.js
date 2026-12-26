// Tasvirni haqiqiyga yaqinlashtiruvchi arzon usullar: osmondan tushadigan yorug'lik va aks,
// kino rang ishlovi, oyoq ostidagi soya. Qo'shimcha render o'tishi (post-processing) yo'q.
import * as THREE from "three";

/** Ranglarni kino kabi tuzatadi. Birinchi material kompilyatsiyasidan oldin chaqirilishi shart. */
export function grade(renderer) {
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    "vec3 CustomToneMapping( vec3 color ) { return color; }",
    `vec3 CustomToneMapping( vec3 color ) {
      vec3 c = pow( NeutralToneMapping( color ), vec3( 1.0 / 2.2 ) );
      // yumshoq S egri chizig'i: soyalar chuqurroq, yorug' joylar kuymaydi
      c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.2 );
      float grey = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
      c = mix( vec3( grey ), c, 1.05 );
      // soyaga ozgina sovuq, yorug'ga iliq tus
      c *= mix( vec3( 0.995, 0.995, 1.012 ), vec3( 1.045, 1.01, 0.945 ), smoothstep( 0.12, 0.75, grey ) );
      return pow( clamp( c, 0.0, 1.0 ), vec3( 2.2 ) );
    }`,
  );
  // osmon aksi faqat silliq yuzalarda (oyna, metall, ho'l joy) hisoblanadi: g'adir-budurida ko'rinmaydi, qimmat
  THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(
    "vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );",
    "vec3 iblRadiance = vec3( 0.0 );\n\t\tif ( material.roughness < 0.6 ) iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );",
  );
  // yorug'i yetmaydigan chiroq (uzoq yoki o'chiq) piksel uchun hisoblanmaydi: ko'rinish o'sha, ish kamroq
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
    /(getPointLightInfo\( pointLight[\s\S]*?)(RE_Direct\( directLight[^;]*;)/,
    "$1if ( directLight.visible ) { $2 }",
  );
  // havo qatlami: uzoqdagi narsalar osmon rangiga singib, ko'kimtir tortadi (chuqurlik seziladi)
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace(
    "gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );",
    `float haze = ( 1.0 - exp( - max( vFogDepth - 60.0, 0.0 ) / 1000.0 ) ) * 0.85;
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * vec3( 0.88, 0.97, 1.12 ), haze );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );`,
  );
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = 1.14;
}

const SOIL = new THREE.Color(0xb8945f), WARM = new THREE.Color(0xd8cfc0);

/** Hozirgi osmondan muhit xaritasi: materiallar osmon va yer rangini aks ettiradi. */
export class Ambience {
  constructor(renderer, scene) {
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.uniforms = {
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uGlow: { value: new THREE.Color() },
    };
    this.dome = new THREE.Scene();
    this.dome.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: this.uniforms,
      vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform vec3 uZenith, uHorizon, uGround, uSun, uGlow; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = mix(uHorizon, uZenith, smoothstep(0.0, 0.6, d.y));
          c = mix(c, uGround, smoothstep(0.02, -0.2, d.y));
          float s = max(dot(d, uSun), 0.0);
          c += uGlow * (pow(s, 6.0) * 0.35 + pow(s, 80.0) * 1.6);
          gl_FragColor = vec4(c, 1.0);
        }`,
    })));
    this.key = "";
    this.next = 0;
    this.target = null;
  }

  off() {
    this.scene.environment = null;
    this.key = "";
    this.next = 0;
  }

  /** sky - osmon rangi, sun - quyosh chirog'i, dir - quyosh yo'nalishi, indoor 0..1. */
  update(sky, sun, dir, day, indoor = 0) {
    this.scene.environmentIntensity = 0.55 * (1 - 0.65 * indoor) * (0.45 + 0.55 * day);
    const now = performance.now();
    if (now < this.next) return;
    const key = [sky.r, sky.g, sky.b, dir.x, dir.y, sun.intensity / 4].map((v) => Math.round(v * 16)).join();
    if (key === this.key) return;
    this.key = key;
    this.next = now + 4000; // qayta hisoblash qimmat: kamdan-kam
    const u = this.uniforms;
    // ufq changli-iliq, tepa moviy: toza ko'k osmon yorug'i yuzlarni sovuq qilib qo'yadi
    u.uHorizon.value.copy(sky).lerp(WARM, 0.45 * day);
    u.uZenith.value.copy(sky).multiply(new THREE.Color(0.78, 0.86, 1));
    u.uGround.value.copy(SOIL).multiplyScalar(0.12 + 0.88 * day).lerp(sky, 0.08);
    u.uSun.value.copy(dir);
    u.uGlow.value.copy(sun.color).multiplyScalar(Math.min(1, sun.intensity / 3.5) * day);
    const old = this.target;
    this.target = this.pmrem.fromScene(this.dome, 0, 0.1, 100, { size: 64 });
    this.scene.environment = this.target.texture;
    old?.dispose();
  }
}

/**
 * O'yin sekinlashsa ekran o'lchamini pasaytiradi, yengillashsa qaytaradi. Pasaytirish foyda bermasa
 * (protsessor band bo'lsa) rasm behuda xiralashmasin deb qaytarib qo'yadi.
 */
export class AutoScale {
  constructor(apply) {
    Object.assign(this, { apply, scale: 1, sum: 0, frames: 0, hold: 0, before: 0, skip: 3 });
  }

  /** ms - ikki kadr orasidagi haqiqiy vaqt. */
  tick(ms) {
    if (ms > 500) return; // oyna yashirilgan yoki yuklanish: hisobga olinmaydi
    this.sum += ms;
    this.frames++;
    if (this.sum < 2000) return;
    const average = this.sum / this.frames;
    this.sum = this.frames = 0;
    if (this.skip > 0) return void this.skip--; // boshida shaderlar tayyorlanadi: o'lchov noto'g'ri
    if (this.hold > 0) this.hold--;
    if (this.before) {
      const useless = average > this.before * 0.92;
      this.before = 0;
      if (useless) {
        this.hold = 45; // taxminan bir yarim daqiqa qayta urinmaydi
        return this.set(this.scale + 0.15);
      }
    }
    if (average > 38 && !this.hold && this.scale > 0.7) { // ~26 kadr/s dan past
      this.before = average;
      this.set(this.scale - 0.15);
    } else if (average < 22 && !this.hold) this.set(this.scale + 0.15);
  }

  set(scale) {
    const next = Math.round(Math.min(1, Math.max(0.7, scale)) * 100) / 100;
    if (next === this.scale) return;
    this.scale = next;
    this.apply();
  }
}

/** Odam va hayvonlar oyog'i ostidagi yumshoq soya: ular yerga "tegib" turadi. */
export class Contacts {
  constructor(scene, max = 96) {
    const n = 64, data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const d = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
        const a = Math.max(0, 1 - d) ** 1.6 * 255;
        data.set([a, a, a, 255], (y * n + x) * 4);
      }
    const alpha = new THREE.DataTexture(data, n, n);
    alpha.magFilter = alpha.minFilter = THREE.LinearFilter;
    alpha.needsUpdate = true;
    this.material = new THREE.MeshBasicMaterial({
      color: 0x000000, alphaMap: alpha, transparent: true, opacity: 0.55, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.material, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.mesh.count = 0;
    this.max = max;
    this.matrix = new THREE.Matrix4();
    scene.add(this.mesh);
  }

  begin(day) {
    this.mesh.count = 0;
    this.material.opacity = 0.3 + 0.28 * day;
  }

  add(x, y, z, radius) {
    const i = this.mesh.count;
    if (i >= this.max) return;
    this.matrix.makeScale(radius * 2, 1, radius * 2).setPosition(x, y + 0.035, z);
    this.mesh.setMatrixAt(i, this.matrix);
    this.mesh.count = i + 1;
  }

  end() { this.mesh.instanceMatrix.needsUpdate = true; }
}
