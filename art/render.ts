import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { studioEnvironment } from "../src/components/car/studio";
import { bakeOcclusion, weather, weatherMap } from "../src/components/mech/kit";

const wx = weatherMap();

/*
 * Offline studio photography for the project pictures. Hundreds of passes with the lights, the lens and the floor
 * moved a little each time, averaged in floating point: soft shadows, depth of field and glossy reflections
 * without a path tracer.
 */

// finishes, by the name the scenes use
export const INK = 0x101010; // black anodised
export const TOMATO = 0xc6140d; // red lacquer
export const MARIGOLD = 0xb58a45; // brass
export const PINK = 0x8a827a; // titanium
export const MINT = 0xa3a4a3; // machined steel
export const BOTTLE = 0x2f2f30; // gunmetal
export const WHITE = 0xc6c5c2; // blasted aluminium
export const NOIR = 0x141516; // black lacquer, the car's own

/** metalness, roughness, clearcoat, chipped edges, grime, engraved lines */
const FINISH: Record<number, [number, number, number, number, number, number]> = {
  [INK]: [0.6, 0.44, 0, 0.5, 0.35, 0.5],
  [TOMATO]: [0.6, 0.36, 0.9, 0.42, 0.5, 0.85],
  [NOIR]: [0.6, 0.3, 1, 0.3, 0.3, 0.85],
  [MARIGOLD]: [1, 0.24, 0, 0.1, 0.5, 0],
  [PINK]: [1, 0.34, 0, 0.2, 0.5, 0],
  [MINT]: [1, 0.22, 0, 0.1, 0.55, 0],
  [BOTTLE]: [0.9, 0.38, 0.25, 0.55, 0.5, 0.8],
  [WHITE]: [0.95, 0.36, 0, 0.2, 0.5, 0.35],
};
/** the material for a finish; an unknown colour is painted metal. `dirt` scales the wear and grime. */
export const plastic = (color: number, rough?: number, dirt = 1) => {
  const [metalness, roughness, clearcoat, wear, grime, lines] = FINISH[color] ?? [0.3, rough ?? 0.45, 0.2, 0.2, 0.4, 0];
  return weather(new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat, clearcoatRoughness: 0.05 }), wx, { wear, grime, lines, amount: { value: dirt }, candy: color === TOMATO || color === NOIR });
};

export type Shot = {
  build: (g: THREE.Group) => void;
  w: number;
  h: number;
  /** camera position, target, field of view */
  cam: [number, number, number, number, number, number, number];
  key?: [number, number, number];
  samples?: number;
  /** slides the subject sideways, as a fraction of the frame, to leave room for words */
  shift?: number;
  /** strength of the key light, the room's reflections and the exposure */
  light?: number;
  env?: number;
  exposure?: number;
  /** turns the reflections round the subject */
  spin?: number;
  /** lens radius; the target point stays sharp */
  lens?: number;
  /** the seamless paper it's shot on; the picture's edges match this exactly */
  paper: number;
  /** bake crevice shading; only for things that fit the robot's own volume */
  bake?: boolean;
  /** how mirror-like the floor is */
  gloss?: number;
};

const neutral = (r: number, g: number, b: number): [number, number, number] => {
  // Khronos PBR Neutral, as used by the live scene
  const start = 0.8 - 0.04;
  const x = Math.min(r, g, b);
  const o = x < 0.08 ? x - 6.25 * x * x : 0.04;
  r -= o;
  g -= o;
  b -= o;
  const peak = Math.max(r, g, b);
  if (peak < start) return [r, g, b];
  const d = 1 - start;
  const np = 1 - (d * d) / (peak + d - start);
  const k = np / peak;
  const f = 1 - 1 / (0.15 * (peak - np) + 1);
  return [r * k * (1 - f) + np * f, g * k * (1 - f) + np * f, b * k * (1 - f) + np * f];
};
/** the light that comes out of `neutral` as this colour */
const toLight = (hex: number, e: number) => {
  const c = new THREE.Color(hex);
  const np = Math.max(c.r, c.g, c.b);
  const st = 0.76;
  let [r, g, b] = [c.r, c.g, c.b];
  if (np > st) {
    const d = 1 - st;
    const peak = (d * d) / (1 - Math.min(np, 0.985)) - d + st;
    const f = 1 - 1 / (0.15 * (peak - np) + 1);
    const k = np / peak;
    [r, g, b] = [r, g, b].map((v) => (v - np * f) / (1 - f) / k);
  }
  const y = Math.max(0, Math.min(r, g, b));
  const o = y < 0.04 ? Math.sqrt(y / 6.25) - y : 0.04;
  return new THREE.Color().setRGB((r + o) / e, (g + o) / e, (b + o) / e);
};
const enc = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.min(1, x), 1 / 2.4) - 0.055);

let renderer: THREE.WebGLRenderer;
const setup = () => {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
};

const halton = (i: number, b: number) => {
  let f = 1;
  let r = 0;
  for (; i > 0; i = Math.floor(i / b)) {
    f /= b;
    r += f * (i % b);
  }
  return r;
};

export async function shoot(s: Shot): Promise<string> {
  setup();
  const N = s.samples ?? 96;
  const e = s.exposure ?? 0.95;
  const paper = toLight(s.paper, e);
  const envRT = studioEnvironment(renderer, paper);
  const scene = new THREE.Scene();
  scene.background = paper;
  scene.environment = envRT.texture;
  scene.environmentIntensity = s.env ?? 1;
  scene.environmentRotation.y = s.spin ?? 0;
  const toy = new THREE.Group();
  s.build(toy);
  scene.add(toy);
  toy.updateMatrixWorld(true);
  toy.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = !m.userData.ghost;
      m.receiveShadow = !m.userData.ghost;
    }
  });
  if (s.bake) bakeOcclusion([{ o: toy, m: new THREE.Matrix4() }]).forEach((f) => f());
  const box = new THREE.Box3().setFromObject(toy);
  const mid = box.getCenter(new THREE.Vector3());
  const rad = box.getSize(new THREE.Vector3()).length() / 2;
  const eye = new THREE.Vector3(s.cam[0], s.cam[1], s.cam[2]);
  const aim = new THREE.Vector3(s.cam[3], s.cam[4], s.cam[5]);
  const cam = new THREE.PerspectiveCamera(s.cam[6], s.w / s.h, 0.1, 200);
  cam.position.copy(eye);
  cam.lookAt(aim);
  cam.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);

  // the floor is the same paper: only shadows and a soft sheen tell it from the wall
  const fade = `float fall = 1.0 - smoothstep(${(rad * 1.1).toFixed(2)}, ${(rad * 2.6).toFixed(2)}, length(vW.xz));`;
  const full = { value: 1 };
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  slab.material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { wn: { value: wx.noise }, full, paper: { value: paper } });
    sh.vertexShader = sh.vertexShader.replace("void main() {", "varying vec3 vW;\nvoid main() {\n vW = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("void main() {", "varying vec3 vW;\nuniform sampler2D wn;\nuniform float full;\nuniform vec3 paper;\nvoid main() {")
      .replace("#include <opaque_fragment>", `${fade}\n float k = min(reflectedLight.directDiffuse.g / full, 1.0); k = mix(1.0, 0.12 + 0.88 * k, fall); k *= 1.0 + (texture2D(wn, vW.xz * 0.5).r - 0.5) * 0.05 * fall; outgoingLight = paper * k;\n#include <opaque_fragment>`);
  };
  slab.rotation.x = -Math.PI / 2;
  slab.receiveShadow = true;
  scene.add(slab);
  const mirror = new Reflector(new THREE.PlaneGeometry(200, 200), {
    textureWidth: s.w,
    textureHeight: s.h,
    clipBias: 0.002,
    multisample: 4,
    shader: {
      name: "Gloss",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, gloss: { value: s.gloss ?? 0.5 }, wn: { value: wx.noise }, paper: { value: paper } },
      vertexShader: "uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D wn; uniform float gloss; varying vec4 vUv; varying vec3 vW; void main(){ ${fade} vec3 e = normalize(cameraPosition - vW); float f = 0.12 + 0.88 * pow(1.0 - max(e.y, 0.0), 3.0); vec2 uv = vUv.xy / vUv.w; vec4 q = texture2D(tDiffuse, uv) * step(0.0, uv.x) * step(uv.x, 1.0); vec3 c = min(q.rgb / max(q.a, 0.001), vec3(4.0)); float wet = smoothstep(0.38, 0.62, texture2D(wn, vW.xz * 0.16).g * 0.7 + texture2D(wn, vW.xz * 0.6).g * 0.3); gl_FragColor = vec4(c, min(1.0, f * gloss * (0.6 + 0.4 * wet)) * fall * q.a); }`,
    },
  });
  const mm = mirror.material as THREE.ShaderMaterial;
  mm.transparent = true;
  mm.depthWrite = false;
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = 0.002;
  scene.add(mirror);
  // the paper itself must not show up in its own reflection
  const draw = mirror.onBeforeRender;
  mirror.onBeforeRender = function (this: THREE.Object3D, ...q: Parameters<typeof draw>) {
    slab.visible = false;
    scene.background = null;
    draw.apply(this, q);
    slab.visible = true;
    scene.background = paper;
  };

  const light = () => {
    const l = new THREE.DirectionalLight(0xffffff, 1);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    const r = rad * 1.25;
    Object.assign(l.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: rad * 6 });
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = 0.012 * rad;
    l.target.position.copy(mid);
    scene.add(l, l.target);
    return l;
  };
  const key = light();
  const sky = light();
  const rim = new THREE.DirectionalLight(0xffffff, 1.6);
  rim.position.set(6, 5, -8);
  scene.add(rim);

  const opt = { type: THREE.FloatType, format: THREE.RGBAFormat };
  const pass = new THREE.WebGLRenderTarget(s.w, s.h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples: 4 });
  const sum = new THREE.WebGLRenderTarget(s.w, s.h, opt);
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { t: { value: pass.texture }, k: { value: 1 / N } },
      vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: "uniform sampler2D t; uniform float k; varying vec2 v; void main(){ gl_FragColor = vec4(min(texture2D(t, v).rgb, vec3(9.0)), 1.0) * k; }",
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    })
  );
  const qs = new THREE.Scene();
  qs.add(quad);
  const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  renderer.setRenderTarget(sum);
  renderer.setClearColor(0, 0);
  renderer.clear();

  const K = new THREE.Vector3(...(s.key ?? [-5, 9, 6])).normalize();
  const d = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const h = [2, 3, 5, 7, 11, 13].map((b) => halton(i + 1, b));
    d.copy(K).add(new THREE.Vector3(h[0] - 0.5, h[1] - 0.5, h[2] - 0.5).multiplyScalar(0.3)).normalize();
    key.position.copy(mid).addScaledVector(d, rad * 3);
    key.intensity = s.light ?? 2.4;
    const a = h[5] * Math.PI * 2;
    const q = Math.sqrt(1 - h[3] * h[3]);
    d.set(Math.cos(a) * q, Math.max(0.03, h[3]), Math.sin(a) * q);
    sky.position.copy(mid).addScaledVector(d, rad * 3);
    sky.intensity = 1;
    full.value = (key.intensity * ((key.position.y - mid.y) / (rad * 3)) + sky.intensity * d.y + rim.intensity * (5 / Math.hypot(6, 5, 8))) / Math.PI;
    const lr = Math.sqrt(h[2]) * (s.lens ?? 0);
    cam.position.copy(eye).addScaledVector(right, Math.cos(h[4] * 6.2832) * lr).addScaledVector(up, Math.sin(h[4] * 6.2832) * lr);
    cam.lookAt(aim);
    cam.setViewOffset(s.w, s.h, h[0] - 0.5 - s.w * (s.shift ?? 0), h[1] - 0.5, s.w, s.h);
    mirror.rotation.set(-Math.PI / 2 + (h[3] - 0.5) * 0.035, (h[4] - 0.5) * 0.02, 0);
    renderer.autoClear = true;
    renderer.setRenderTarget(pass);
    renderer.render(scene, cam);
    renderer.setRenderTarget(sum);
    renderer.autoClear = false;
    renderer.render(qs, qc);
    renderer.autoClear = true;
    if (i % 12 === 11) await new Promise((r) => setTimeout(r));
  }
  const A = new Float32Array(s.w * s.h * 4);
  renderer.readRenderTargetPixels(sum, 0, 0, s.w, s.h, A);
  const cv = document.createElement("canvas");
  cv.width = s.w;
  cv.height = s.h;
  const g = cv.getContext("2d")!;
  const img = g.createImageData(s.w, s.h);
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      const i = ((s.h - 1 - y) * s.w + x) * 4;
      const o = (y * s.w + x) * 4;
      const c = neutral(A[i] * e, A[i + 1] * e, A[i + 2] * e);
      // a grain of noise stops the dark gradients banding
      const n = (Math.random() - 0.5) * 1.2;
      for (let k = 0; k < 3; k++) img.data[o + k] = 255 * enc(Math.max(0, c[k])) + n;
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  pass.dispose();
  sum.dispose();
  mirror.dispose();
  envRT.dispose();
  renderer.setRenderTarget(null);
  return cv.toDataURL("image/png");
}
