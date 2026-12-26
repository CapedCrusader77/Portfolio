import * as THREE from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { studioEnvironment } from "../car/studio";
import { robotParts } from "../mech/robot";

/*
 * Thousands of steel ball bearings that roll together into one shape after another. All of the motion is in the
 * vertex shader: every ball knows its place in each shape, and shies away from the pointer.
 */
type Spots = Float32Array; // x, y, z, and a finish: 1 brass, 0 steel, -1 black

const rnd = (() => {
  let s = 9;
  return () => ((s = (s * 16807) % 2147483647), s / 2147483647);
})();

/** lying about on the floor */
const floor = (n: number): Spots => {
  const a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt(rnd()) * 11;
    const t = rnd() * Math.PI * 2;
    a.set([Math.cos(t) * r, -2.55, Math.sin(t) * r * 0.8, rnd() < 0.05 ? 1 : 0], i * 4);
  }
  return a;
};

/** a small neural network: four layers of nodes, strung together */
const network = (n: number): Spots => {
  const a = new Float32Array(n * 4);
  const layers = [4, 6, 6, 3].map((c, l) => Array.from({ length: c }, (_, i) => new THREE.Vector3(-2.75 + l * 1.83, (i - (c - 1) / 2) * (c > 4 ? 0.88 : 1.12), Math.sin(i * 2.1 + l) * 0.55)));
  const nodes = layers.flat();
  const wires: [THREE.Vector3, THREE.Vector3, boolean][] = [];
  layers.slice(0, -1).forEach((from, l) => from.forEach((p, i) => layers[l + 1].forEach((q, j) => wires.push([p, q, (i * 3 + j * 5 + l) % 7 === 0]))));
  const inNodes = Math.floor(n * 0.46);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if (i < inNodes) {
      const k = i % nodes.length;
      const y = 1 - 2 * ((Math.floor(i / nodes.length) + 0.5) / (inNodes / nodes.length));
      const t = Math.floor(i / nodes.length) * 2.39996;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      v.set(Math.cos(t) * r, y, Math.sin(t) * r).multiplyScalar(0.31).add(nodes[k]);
      a.set([v.x, v.y, v.z, k === 7 || k === 12 || k === 17 ? 1 : 0], i * 4);
    } else {
      const m = i - inNodes;
      const [p, q, hot] = wires[m % wires.length];
      const per = Math.ceil((n - inNodes) / wires.length);
      v.copy(p).lerp(q, 0.12 + (0.76 * (Math.floor(m / wires.length) + 0.5)) / per);
      a.set([v.x, v.y, v.z, hot ? 1 : 0], i * 4);
    }
  }
  return a;
};

const sampled = (n: number, parts: [THREE.BufferGeometry, number][]): Spots => {
  const a = new Float32Array(n * 4);
  const p = new THREE.Vector3();
  let at = 0;
  const area = parts.map(([g]) => {
    const q = g.attributes.position;
    const [x, y, z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let s = 0;
    for (let i = 0; i < q.count; i += 3) s += y.fromBufferAttribute(q, i + 1).sub(x.fromBufferAttribute(q, i)).cross(z.fromBufferAttribute(q, i + 2).sub(x)).length() / 2;
    return s;
  });
  const all = area.reduce((s, v) => s + v, 0);
  parts.forEach(([g, brass], k) => {
    const s = new MeshSurfaceSampler(new THREE.Mesh(g)).build();
    const end = k === parts.length - 1 ? n : Math.min(n, at + Math.round((area[k] / all) * n));
    for (; at < end; at++) {
      s.sample(p);
      a.set([p.x, p.y, p.z, brass], at * 4);
    }
  });
  return a;
};
const flat = (g: THREE.BufferGeometry) => {
  const o = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(o.attributes)) if (k !== "position") o.deleteAttribute(k);
  return o;
};

const padlock = (n: number): Spots => {
  const body = new THREE.BoxGeometry(3.5, 2.8, 1.3, 1, 1, 1).translate(0, -1.0, 0);
  const hoop = new THREE.TorusGeometry(1.1, 0.27, 20, 60, Math.PI).translate(0, 1.25, 0);
  const leg = (x: number) => new THREE.CylinderGeometry(0.27, 0.27, 0.95, 24, 1, true).translate(x, 0.82, 0);
  const steel = mergeGeometries([body, hoop, leg(-1.1), leg(1.1)].map(flat));
  const key = mergeGeometries([new THREE.CylinderGeometry(0.36, 0.36, 0.2, 32).rotateX(Math.PI / 2).translate(0, -0.75, 0.72), new THREE.BoxGeometry(0.26, 0.95, 0.2).translate(0, -1.35, 0.72)].map(flat));
  return sampled(n, [[steel, -0.55], [flat(new THREE.BoxGeometry(3.56, 0.24, 1.36).translate(0, 0.28, 0)), 0], [flat(new THREE.BoxGeometry(3.56, 0.24, 1.36).translate(0, -2.28, 0)), 0], [key, 1]]);
};

const head = (n: number): Spots => {
  const mats = Object.fromEntries(["armour", "trim", "frame", "steel", "dark", "rubber", "black", "glow", "eye", "core"].map((k) => [k, new THREE.MeshBasicMaterial({ name: k })])) as unknown as Parameters<typeof robotParts>[0];
  const g = robotParts(mats).head().group;
  g.updateMatrixWorld(true);
  const kinds: THREE.BufferGeometry[][] = [[], [], []];
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) kinds[({ eye: 2, armour: 0, steel: 0 } as Record<string, number>)[(m.material as THREE.Material).name] ?? 1].push(flat(m.geometry).applyMatrix4(m.matrixWorld));
  });
  const both = mergeGeometries(kinds.flat());
  both.computeBoundingBox();
  const c = both.boundingBox!.getCenter(new THREE.Vector3());
  const k = 5.4 / both.boundingBox!.getSize(new THREE.Vector3()).y;
  const fit = (list: THREE.BufferGeometry[]) => mergeGeometries(list).translate(-c.x, -c.y, -c.z).scale(k, k, k);
  const eyes = fit(kinds[2]);
  const out = sampled(n, [[fit(kinds[0]), 0], [fit(kinds[1]), -1]]);
  // the eyes are tiny but they make the face, so they get more than their share
  const e = sampled(Math.floor(n * 0.05), [[eyes, 1]]);
  for (let i = 0; i < e.length / 4; i++) out.set([e[i * 4], e[i * 4 + 1], e[i * 4 + 2] + 0.04, 1], (n - 1 - i) * 4);
  return out;
};

export async function createSwarm(canvas: HTMLCanvasElement, small: boolean) {
  const N = small ? 6000 : 15000;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const env = studioEnvironment(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.95;
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(-4, 7, 6);
  const hand = new THREE.PointLight(0xfff2dd, 38, 11, 1.8);
  scene.add(key, hand);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 60);

  const geo = new THREE.InstancedBufferGeometry();
  const ball = new THREE.IcosahedronGeometry(1, small ? 1 : 2);
  geo.setAttribute("position", ball.attributes.position);
  geo.setAttribute("normal", new THREE.BufferAttribute((ball.attributes.position.array as Float32Array).slice(), 3));
  geo.instanceCount = N;
  const shapes = [floor(N), network(N), padlock(N), head(N), floor(N)];
  shapes.forEach((s, i) => geo.setAttribute(`s${i}`, new THREE.InstancedBufferAttribute(s, 4)));
  const seed = new Float32Array(N * 2);
  for (let i = 0; i < seed.length; i++) seed[i] = rnd();
  geo.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 2));

  const u = {
    at: { value: 0 },
    t: { value: 0 },
    o: { value: new THREE.Vector3() },
    d: { value: new THREE.Vector3(0, 0, -1) },
    push: { value: 0 },
    hitAt: { value: new THREE.Vector3() },
    hit: { value: 9 },
    spin: { value: new THREE.Vector2() },
    size: { value: small ? 0.052 : 0.04 },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.2 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec4 s0, s1, s2, s3, s4; attribute vec2 seed;
        uniform float at, t, push, hit, size; uniform vec3 o, d, hitAt; uniform vec2 spin;
        varying float vBrass; varying float vDeep;
        vec4 spot(float k){ return k < 0.5 ? s0 : k < 1.5 ? s1 : k < 2.5 ? s2 : k < 3.5 ? s3 : s4; }
        vec3 turn(vec3 p, vec2 a){ float c = cos(a.x), s = sin(a.x); p.xz = mat2(c, s, -s, c) * p.xz; c = cos(a.y); s = sin(a.y); p.yz = mat2(c, -s, s, c) * p.yz; return p; }`
      )
      .replace(
        "#include <begin_vertex>",
        `float k = floor(at);
        // each ball leaves on its own beat
        float m = clamp((at - k) * 1.7 - seed.x * 0.7, 0.0, 1.0); m = m * m * (3.0 - 2.0 * m);
        vec4 a = spot(k), b = spot(min(k + 1.0, 4.0));
        // shapes turn; the ones on the floor stay put
        vec3 pa = k < 0.5 || k > 3.5 ? a.xyz : turn(a.xyz, spin), pb = k + 1.0 > 3.5 ? b.xyz : turn(b.xyz, spin);
        vec3 c = mix(pa, pb, m);
        float fly = sin(m * 3.14159);
        float w = seed.y * 6.283 + t * 0.6;
        c += fly * vec3(cos(w + c.y), 0.5 + 0.9 * sin(w * 1.3), sin(w + c.x)) * (0.5 + seed.x);
        c.y += 0.012 * sin(t * 1.6 + seed.y * 6.283);
        // pushed off the line between the eye and the pointer
        vec3 r = c - o; vec3 off = r - d * dot(r, d); float q = length(off);
        c += normalize(off + 1e-4) * push * 0.62 * exp(-q * q * 2.8) + d * push * 0.4 * exp(-q * q * 3.0);
        // a tap sends a wave out through them
        vec3 h = c - hitAt; float hl = length(h); float ring = exp(-pow((hl - hit * 7.0) * 1.3, 2.0)) * exp(-hit * 1.5);
        c += normalize(h + 1e-4) * ring * 1.5;
        c.y = max(c.y, -2.55);
        vBrass = mix(a.w, b.w, m);
        vDeep = -c.z - 0.25;
        vec3 transformed = position * size * (0.8 + 0.5 * seed.y) + c;`
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vBrass; varying float vDeep;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = vBrass > 0.0 ? mix(vec3(0.86, 0.86, 0.85), vec3(1.0, 0.56, 0.12), vBrass) : mix(vec3(0.86, 0.86, 0.85), vec3(0.16, 0.17, 0.17), -vBrass);\n// the far side falls into shadow, so the shape reads as solid\ndiffuseColor.rgb *= mix(1.0, 0.16, smoothstep(-0.8, 1.6, vDeep));")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vec3(1.0, 0.45, 0.05) * max(vBrass, 0.0) * 0.55;");
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  let w = 1;
  let h = 1;
  const resize = () => {
    w = canvas.clientWidth || 1;
    h = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    const narrow = w < 900;
    cam.position.set(0, 0.5, narrow ? Math.max(13, 8.4 / (2 * Math.tan(0.279) * cam.aspect)) : 12.2);
    cam.lookAt(0, 0, 0);
    // beside the words on a desk, above them on a phone
    cam.setViewOffset(w, h, narrow ? 0 : -w * 0.2, narrow ? h * 0.17 : 0, w, h);
    cam.updateMatrixWorld();
  };
  resize();
  await renderer.compileAsync(scene, cam);

  const to = { x: 0, y: 0, push: 0 };
  const p = { x: 0, y: 0 };
  let drag = 0;
  let turn = 0;
  const v = new THREE.Vector3();
  const line = (x: number, y: number) => v.set(x, y, 0.5).unproject(cam).sub(cam.position).normalize();
  return {
    resize,
    point(x: number, y: number, on: boolean) {
      to.x = (x / w) * 2 - 1;
      to.y = 1 - (y / h) * 2;
      to.push = on ? 1 : 0;
    },
    spin: (dx: number) => (drag = clamp1(drag + dx)),
    tap(x: number, y: number) {
      line((x / w) * 2 - 1, 1 - (y / h) * 2);
      u.hitAt.value.copy(cam.position).addScaledVector(v, -cam.position.z / v.z);
      u.hit.value = 0;
    },
    draw(at: number, t: number, dt: number) {
      const e = 1 - Math.exp(-dt * 9);
      p.x += (to.x - p.x) * e;
      p.y += (to.y - p.y) * e;
      u.push.value += (to.push - u.push.value) * (1 - Math.exp(-dt * 5));
      u.o.value.copy(cam.position);
      u.d.value.copy(line(p.x, p.y));
      hand.position.copy(cam.position).addScaledVector(v, 9);
      turn += dt * drag;
      drag *= Math.exp(-dt * 2);
      u.spin.value.set(Math.sin(t * 0.35) * 0.32 + turn, 0.06 + p.y * -0.08);
      u.at.value = at;
      u.t.value = t;
      u.hit.value += dt;
      renderer.render(scene, cam);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      env.dispose();
      renderer.dispose();
    },
  };
}
const clamp1 = (v: number) => Math.max(-9, Math.min(9, v));
export type Swarm = Awaited<ReturnType<typeof createSwarm>>;
