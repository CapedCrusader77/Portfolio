import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { block, collar, gear, rng, rod, type P3 } from "../mech/kit";
import { BOTTLE, INK, MARIGOLD, MINT, PINK, WHITE, lamp, plastic } from "./finish";

/*
 * One working model per project. `p` is how far the page has scrolled through it (0 to 1), so every model plays
 * forwards and backwards; `t` is time in seconds for anything that runs on its own.
 */
export type Model = {
  set: (p: number, t: number, dt: number) => void;
  /** a click or tap, with the part that was hit */
  tap: (hit: THREE.Object3D | null) => void;
};

const PI = Math.PI;
type Mat = THREE.Material;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (p: number, a: number, b: number) => {
  const x = clamp((p - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: Mat, p: P3 = [0, 0, 0], r: P3 = [0, 0, 0], s: number | P3 = 1) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p);
  o.rotation.set(...r);
  if (typeof s === "number") o.scale.setScalar(s);
  else o.scale.set(...s);
  g.add(o);
  return o;
};
export const group = (g: THREE.Object3D, p: P3 = [0, 0, 0], r: P3 = [0, 0, 0], s = 1) => {
  const o = new THREE.Group();
  o.position.set(...p);
  o.rotation.set(...r);
  o.scale.setScalar(s);
  g.add(o);
  return o;
};
/** ring gear with teeth on the inside, axis along y */
const ringGear = (ro: number, ri: number, teeth: number, h: number) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, ro, 0, PI * 2, false);
  const hole = new THREE.Path();
  for (let i = 0; i <= teeth; i++)
    for (const [k, q] of [
      [0, ri],
      [0.24, ri * 0.9],
      [0.5, ri * 0.9],
      [0.74, ri],
    ]) {
      if (i === teeth && k) break;
      const a = -((i + k) / teeth) * PI * 2;
      const [x, y] = [Math.cos(a) * q, Math.sin(a) * q];
      i || k ? hole.lineTo(x, y) : hole.moveTo(x, y);
    }
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 0.06, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 72 });
  g.translate(0, 0, -(h - 0.06) / 2);
  g.rotateX(PI / 2);
  return g;
};

/** fuses everything under `g` that never moves on its own into one mesh per material */
const fuse = (g: THREE.Object3D) => {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  const by = new Map<Mat, THREE.BufferGeometry[]>();
  const old: THREE.Mesh[] = [];
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const n = src.attributes.position.count;
    if (!src.attributes.wear) src.setAttribute("wear", new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    for (const k of Object.keys(src.attributes)) if (!["position", "normal", "wear"].includes(k)) src.deleteAttribute(k);
    src.applyMatrix4(inv.clone().multiply(m.matrixWorld));
    const list = by.get(m.material as Mat) ?? [];
    list.push(src);
    by.set(m.material as Mat, list);
    old.push(m);
  });
  old.forEach((m) => m.removeFromParent());
  by.forEach((list, m) => g.add(new THREE.Mesh(mergeGeometries(list), m)));
};

/** a value that a tap can replay: runs 0 to 1 on its own, then hands back to the scroll */
const replay = (seconds: number) => {
  let k = -1;
  return {
    go: () => (k = 0),
    at: (p: number, dt: number) => {
      if (k < 0) return p;
      k += dt / seconds;
      if (k >= 1 + 0.6 / seconds) k = -1;
      return k < 0 ? p : clamp(k);
    },
  };
};

/* ---------------- MotionProof: a two-stage joint that puts itself together and runs ---------------- */
const motionproof = (root: THREE.Group): Model => {
  const g = group(group(root, [0, 3.0, 0], [0, -0.5, 0.36]), [0, 0, 0], [0, 0, -PI / 2]); // y now runs left to right
  const [w, y, k, m, p, b] = [WHITE, MARIGOLD, INK, MINT, PINK, BOTTLE].map((c) => plastic(c));
  // [part, where it floats, where it seats]
  const seats: [THREE.Group, number, number][] = [];
  const at = (x: number, home: number) => {
    const o = group(g, [0, x, 0]);
    seats.push([o, x, home]);
    return o;
  };
  const mo = at(-4.0, -1.55);
  put(mo, block(1.9, 1.7, 1.9, 0.16), b);
  for (let i = -3; i <= 3; i++) put(mo, block(1.98, 0.07, 1.98, 0.02), b, [0, i * 0.19, 0]);
  for (const s of [-1, 1]) put(mo, block(2.0, 0.22, 2.0, 0.06), w, [0, 0.82 * s, 0]);
  for (const a of [-1, 1]) for (const c of [-1, 1]) put(mo, rod(0.11, 0.14, 6, 0.02), y, [0.78 * a, 0.98, 0.78 * c]);
  put(mo, rod(0.46, 0.16, 40, 0.03), k, [0, 0.98, 0]);
  put(mo, rod(0.17, 1.1, 24, 0.04), w, [0, 1.35, 0]);
  fuse(mo);
  const stage = (x: number, home: number, sun: number, planet: number, ro: number, cs: number) => {
    const s = at(x, home);
    put(s, gear(sun, 14, 0.42), y);
    put(s, rod(sun * 0.45, 0.62, 24), k);
    fuse(s);
    const arm = at(x + 0.95, home);
    const planets = [0, 1, 2].map((i) => {
      const a = (i / 3) * PI * 2 + cs;
      const o = group(arm, [Math.cos(a) * (sun + planet) * 0.94, 0, Math.sin(a) * (sun + planet) * 0.94], [0, a, 0]);
      put(o, gear(planet, 18, 0.36), m);
      put(o, collar(planet * 0.55, planet * 0.3, 0.44, 32, 0.02), w);
      put(o, rod(planet * 0.28, 0.62, 20, 0.02), k);
      fuse(o);
      return { o, a };
    });
    put(at(x + 1.95, home), ringGear(ro, ro * 0.83, 44, 0.56), w);
    return { s, arm, planets };
  };
  const one = stage(-2.1, -0.28, 0.34, 0.46, 1.32, 0.4);
  const c = at(0.85, 0.12);
  put(c, rod(1.02, 0.2, 60, 0.05), p);
  put(c, rod(0.42, 0.34, 40, 0.04), w, [0, 0.1, 0]);
  for (let i = 0; i < 6; i++) put(c, rod(0.09, 0.3, 6, 0.02), k, [Math.cos((i / 6) * PI * 2) * 0.74, 0.02, Math.sin((i / 6) * PI * 2) * 0.74]);
  fuse(c);
  const two = stage(1.75, 0.55, 0.38, 0.5, 1.42, 1.1);
  const o = at(4.75, 1.02);
  put(o, rod(1.3, 0.3, 64, 0.06), y);
  put(o, collar(0.86, 0.5, 0.5, 56, 0.05), k, [0, 0.1, 0]);
  for (let i = 0; i < 8; i++) put(o, rod(0.1, 0.44, 6, 0.02), w, [Math.cos((i / 8) * PI * 2) * 1.07, 0.02, Math.sin((i / 8) * PI * 2) * 1.07]);
  fuse(o);
  const RATIO = 14 / (14 + 44); // carrier turns per sun turn, with the ring held still
  let a = 0;
  let kick = 0;
  return {
    set(q, _t, dt) {
      seats.forEach(([part, x, home], i) => {
        // seated from the motor outwards, each one a beat after the last
        const n = i / (seats.length - 1);
        part.position.y = mix(x, home, ease(q, 0.12 + n * 0.22, 0.42 + n * 0.22));
      });
      kick *= Math.exp(-dt * 0.9);
      a += dt * (0.8 + 5 * ease(q, 0.62, 0.8) + kick);
      const turn = (st: typeof one, sun: number) => {
        st.s.rotation.y = sun;
        st.arm.rotation.y = sun * RATIO;
        st.planets.forEach((f) => (f.o.rotation.y = f.a - (sun * (1 - RATIO) * 14) / 18));
        return sun * RATIO;
      };
      const mid = turn(one, a);
      c.rotation.y = mid;
      o.rotation.y = turn(two, mid);
    },
    tap: () => (kick = Math.min(40, kick + 22)),
  };
};

/* ---------------- Offscript: seven gates, and a key trying to get past them ---------------- */
const offscript = (root: THREE.Group): Model => {
  const steel = plastic(MINT, undefined, 0.2);
  const alu = plastic(WHITE, undefined, 0.3);
  const dark = plastic(BOTTLE, undefined, 0.3);
  const X = (i: number) => -4.5 + i * 1.5;
  const edges: THREE.MeshBasicMaterial[] = [];
  const bars = group(root, [X(5), 3.2, 0]);
  for (let i = 0; i < 7; i++) {
    const g = group(root, [X(i), 0, 0]);
    put(g, block(0.34, 0.22, 3.3, 0.04), dark, [0, 0.11, 0]);
    for (const z of [-1.3, 1.3]) put(g, block(0.24, 3.1, 0.42, 0.05), i % 2 ? alu : steel, [0, 1.75, z]);
    put(g, block(0.24, 0.42, 3.02, 0.05), i % 2 ? alu : steel, [0, 3.4, 0]);
    for (const z of [-1.3, 1.3]) for (const y of [0.5, 3.4]) put(g, rod(0.075, 0.3, 6, 0.012), dark, [0, y, z], [0, 0, PI / 2]);
    // a thin light round the opening, woken by the key going through
    const l = lamp(0.02, 0.02, 0.02);
    edges.push(l);
    for (const z of [-1.075, 1.075]) put(g, block(0.09, 2.9, 0.025, 0.004), l, [0, 1.75, z]);
    put(g, block(0.09, 0.025, 2.15, 0.004), l, [0, 3.18, 0]);
    fuse(g);
  }
  for (let k = -3; k <= 3; k++) put(bars, rod(0.055, 2.95, 24, 0.01), steel, [0, -1.475, k * 0.29]);
  fuse(bars);
  const brass = plastic(MARIGOLD, undefined, 0.35);
  const key = group(root, [0, 1.62, 0], [0.5, 0, 0], 1.05);
  put(key, new THREE.TorusGeometry(0.5, 0.13, 32, 80), brass, [-1.2, 0, 0]);
  put(key, rod(0.115, 2.5, 32, 0.03), brass, [0.55, 0, 0], [0, 0, PI / 2]);
  for (const x of [-0.6, -0.42]) put(key, rod(0.18, 0.09, 32, 0.02), brass, [x, 0, 0], [0, 0, PI / 2]);
  for (const [x, h, y] of [[1.68, 0.52, -0.32], [1.44, 0.36, -0.25], [1.2, 0.56, -0.34]]) put(key, block(0.16, h, 0.1, 0.02), brass, [x, y, 0]);
  fuse(key);
  const again = replay(2.6);
  return {
    set(q0, t, dt) {
      const q = again.at(q0, dt);
      // it runs at the gates, hits the one that shuts, and is thrown back a little
      const stop = X(5) - 1.98;
      const run = ease(q, 0.08, 0.6);
      const hit = clamp((q - 0.6) / 0.16);
      key.position.x = mix(-8.4, stop, run) - Math.sin(hit * PI) * 0.5 * (1 - hit * 0.4);
      key.position.y = 1.62 + Math.sin(t * 1.3) * 0.05;
      key.rotation.x = 0.5 + run * PI * 2;
      bars.scale.y = Math.max(0.001, ease(q, 0.44, 0.56));
      const tip = key.position.x + 1.8;
      edges.forEach((e, i) => {
        const near = i === 5 ? ease(q, 0.44, 0.56) : Math.exp(-(((tip - 1 - X(i)) / 1.3) ** 2));
        if (i === 5) e.color.setRGB(0.02 + 2.6 * near, 0.02 + 1.03 * near, 0.02 + 0.08 * near);
        else e.color.setScalar(0.02 + 2.4 * near);
      });
    },
    tap: () => again.go(),
  };
};

/* ---------------- Turncoat: what it said on one side, what happened on the other ---------------- */
const turncoat = (root: THREE.Group): Model => {
  const r = rng(31);
  const alu = plastic(WHITE, undefined, 0.35);
  const dark = plastic(BOTTLE, undefined, 0.4);
  const steel = plastic(MINT, undefined, 0.2);
  const gold = plastic(MARIGOLD, undefined, 0.2);
  const hole = new THREE.MeshStandardMaterial({ color: 0x020202, roughness: 0.9 });
  const jacket = new THREE.MeshPhysicalMaterial({ color: 0xd2d1cc, roughness: 0.42, clearcoat: 0.3 });
  const jacket2 = new THREE.MeshPhysicalMaterial({ color: 0x3a3b3b, roughness: 0.4, clearcoat: 0.4 });
  const N = 9;
  const panel = (x: number, turn: number) => {
    const g = group(root, [x, 0, 0], [0, turn, 0]);
    const lights: THREE.MeshBasicMaterial[] = [];
    put(g, block(1.5, 0.28, 1.5, 0.05), dark, [0, 0.14, 0]);
    put(g, block(1.25, 4.7, 0.5, 0.06), dark, [0, 2.6, 0]);
    put(g, block(1.12, 4.5, 0.08, 0.03), alu, [0, 2.6, 0.27]);
    for (let i = 0; i < N; i++) {
      const y = 0.72 + i * 0.47;
      put(g, rod(0.15, 0.1, 40, 0.02), steel, [0.14, y, 0.32], [PI / 2, 0, 0]);
      put(g, rod(0.1, 0.12, 32, 0.01), hole, [0.14, y, 0.33], [PI / 2, 0, 0]);
      lights.push(lamp(0.05, 0.05, 0.05));
      put(g, block(0.07, 0.07, 0.03, 0.01), lights[i], [-0.3, y, 0.32]);
    }
    for (const q of [-0.46, 0.46]) for (const y of [0.45, 4.75]) put(g, rod(0.06, 0.06, 6, 0.01), steel, [q, y, 0.32], [PI / 2, 0, 0]);
    g.updateMatrixWorld(true);
    const out = (i: number, d: number) => root.worldToLocal(g.localToWorld(new THREE.Vector3(0.14, 0.72 + i * 0.47, 0.34 + d)));
    fuse(g);
    return { out, lights };
  };
  const A = panel(-2.9, 0.55);
  const B = panel(2.9, -0.55);
  const SEG = 150;
  const UP = new THREE.Vector3(0, 1, 0);
  const cable = (pts: THREE.Vector3[], m: Mat, metal: Mat, thick: number) => {
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    const tube = put(root, new THREE.TubeGeometry(curve, SEG, thick, 12), m);
    const plugs = [0, 1].map(() => put(root, rod(0.085, 0.44, 28, 0.03), metal));
    const L = curve.getLength();
    const v = new THREE.Vector3();
    return (k: number) => {
      const n = Math.round(k * SEG);
      tube.visible = plugs[0].visible = plugs[1].visible = k > 0.002;
      tube.geometry.setDrawRange(0, n * 12 * 6);
      // one plug stays in its socket, the other leads the cable across
      for (const [i, u] of [[0, 0.2 / L], [1, Math.max(0.2 / L, k - 0.2 / L)]]) {
        curve.getPointAt(clamp(u), plugs[i].position);
        plugs[i].quaternion.setFromUnitVectors(UP, curve.getTangentAt(clamp(u), v));
      }
    };
  };
  const order = [1, 0, 3, 2, 4, 6, 8, 7];
  const links = order.map((to, i) => {
    const [a, a1, b1, b] = [A.out(i, 0), A.out(i, 0.7), B.out(to, 0.7), B.out(to, 0)];
    const mid = a1.clone().lerp(b1, 0.5);
    mid.y -= 0.35 + r() * 0.7;
    mid.z += 0.5 + r() * 0.5;
    return { to, i, grow: cable([a, a1, mid, b1, b], i % 3 === 1 ? jacket2 : jacket, steel, 0.052) };
  });
  // one thing the machine did that nobody logged: a cable that leads nowhere
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const loose = cable([B.out(5, 0), B.out(5, 0.8), V(1.5, 1.1, 2.3), V(1.25, 0.12, 2.7), V(0.5, 0.12, 2.6)], new THREE.MeshPhysicalMaterial({ color: 0xe08a12, roughness: 0.4, clearcoat: 0.4 }), gold, 0.056);
  const again = replay(4.2);
  return {
    set(q0, t, dt) {
      const q = again.at(q0, dt);
      links.forEach(({ to, i, grow }) => {
        const k = ease(q, 0.06 + i * 0.055, 0.24 + i * 0.055);
        grow(k);
        A.lights[i].color.setScalar(0.05 + 2 * clamp(k * 8));
        B.lights[to].color.setScalar(0.05 + 2 * clamp((k - 0.92) * 14));
      });
      loose(ease(q, 0.66, 0.86));
      const amber = ease(q, 0.62, 0.68) * (t ? 0.62 + 0.38 * Math.sin(t * 5) : 1);
      B.lights[5].color.setRGB(0.05 + 2.6 * amber, 0.05 + 1.02 * amber, 0.05 + 0.08 * amber);
    },
    tap: () => again.go(),
  };
};

/* ---------------- Bastion: a fault climbs through the racks, and is cleared the same way ---------------- */
const TOP = 5.2;
const bastion = (root: THREE.Group): Model => {
  const r = rng(23);
  const shell = new THREE.MeshPhysicalMaterial({ color: 0x0d0d0d, metalness: 0.5, roughness: 0.42 });
  const face = plastic(BOTTLE, undefined, 0.35);
  const face2 = plastic(INK, undefined, 0.35);
  const steel = plastic(MINT, undefined, 0.3);
  const hole = new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 0.9 });
  const bay = block(0.36, 0.17, 0.06, 0.012);
  const slot = block(0.3, 0.022, 0.03, 0.004);
  const led = block(0.03, 0.03, 0.03, 0.004);
  // every light in a rack is one mesh; the shader decides which are lit, and which are amber
  const lights = () =>
    new THREE.ShaderMaterial({
      uniforms: { lo: { value: 0 }, hi: { value: 0 }, t: { value: 0 } },
      vertexShader: "attribute float wear; varying float y; varying float s; varying vec3 c; void main(){ y = position.y; s = wear; c = floor(position * vec3(9.0, 16.0, 1.0)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform float lo, hi, t; varying float y; varying float s; varying vec3 c;
        void main(){
          float n = fract(sin(dot(c.xy, vec2(12.99, 78.23))) * 43758.5);
          float bad = step(lo, y) * step(y, hi);
          float ok = step(0.3, n) * (0.75 + 0.25 * step(0.0, sin(t * (2.0 + n * 6.0) + n * 40.0)));
          vec3 col = mix(vec3(ok * 0.95 + 0.04) * (1.0 - s), vec3(1.0, 0.6, 0.12), bad);
          if (s > 0.5 && bad < 0.5) discard;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
  const racks = Array.from({ length: 5 }, (_, k) => {
    const g = group(root, [k * 2.02, 0, 0]);
    const lit = lights();
    put(g, block(1.96, 5.1, 2.3, 0.03), shell, [0, 2.55, -1.2]);
    for (const x of [-0.92, 0.92]) put(g, block(0.09, 4.9, 0.12, 0.015), steel, [x, 2.55, 0]);
    for (let u = 0; u < 19; u++) {
      const y = 0.32 + u * 0.247;
      put(g, block(1.7, 0.225, 0.1, 0.014), u % 5 === 4 ? face2 : face, [0, y, -0.02]);
      if (r() < 0.62) {
        // drive bays
        for (let i = 0; i < 4; i++) {
          const x = -0.6 + i * 0.385;
          put(g, bay, face2, [x, y, 0.035]);
          for (const q of [-0.04, 0, 0.04]) put(g, slot, hole, [x - 0.015, y + q, 0.056]);
          put(g, led, lit, [x + 0.155, y - 0.05, 0.06], [0, 0, 0], 0.8);
        }
      } else {
        // a switch: ports along the front, link lights above them
        for (let i = 0; i < 14; i++) {
          put(g, block(0.075, 0.075, 0.04, 0.006), hole, [-0.76 + i * 0.105, y - 0.03, 0.035]);
          put(g, led, lit, [-0.76 + i * 0.105, y + 0.06, 0.035], [0, 0, 0], 0.55);
        }
      }
      for (const x of [-0.8, 0.8]) put(g, rod(0.022, 0.03, 12, 0.004), steel, [x, y, 0.045], [PI / 2, 0, 0]);
    }
    // warning strips up both edges; `wear` marks them as strips
    for (const x of [-0.855, 0.855]) {
      const s = new THREE.BoxGeometry(0.022, 4.85, 0.05, 1, 60, 1).toNonIndexed();
      s.setAttribute("wear", new THREE.Float32BufferAttribute(new Float32Array(s.attributes.position.count).fill(1), 1));
      put(g, s, lit, [x, 2.55, 0.05]);
    }
    fuse(g);
    g.traverse((o) => (o.userData.rack = k));
    return { u: lit.uniforms, broken: 0, fixed: 0, hand: null as boolean | null };
  });
  // the fault starts in the middle and spreads outwards
  const wait = [2, 1, 0, 1, 2];
  return {
    set(q, t, dt) {
      racks.forEach((k, i) => {
        let hi = ease(q, 0.08 + wait[i] * 0.1, 0.26 + wait[i] * 0.1);
        let lo = ease(q, 0.56 + wait[i] * 0.06, 0.74 + wait[i] * 0.06);
        if (k.hand !== null) {
          // broken or mended by hand: climbs at its own pace from here on
          if (k.hand) (k.fixed = 0), (k.broken = Math.min(1, k.broken + dt * 1.4));
          else (k.broken = 1), (k.fixed = Math.min(1, k.fixed + dt * 1.4));
          hi = k.broken;
          lo = k.fixed;
        }
        k.u.hi.value = hi * TOP;
        k.u.lo.value = lo * TOP;
        k.u.t.value = t;
      });
    },
    tap(hit) {
      const k = racks[hit?.userData.rack as number];
      if (!k) return;
      const bad = k.u.hi.value > 0.1 && k.u.lo.value < TOP - 0.1;
      k.hand = !bad;
      if (k.hand) k.broken = k.fixed = 0;
      else k.fixed = 0;
    },
  };
};

/* ---------------- TrustGraph: which block holds everything up? ---------------- */
const trustgraph = (root: THREE.Group): Model => {
  const r = rng(5);
  const mats = [WHITE, WHITE, MINT, WHITE, PINK, BOTTLE].map((c) => plastic(c, undefined, 0.22));
  const brass = plastic(MARIGOLD, undefined, 0.22);
  const geo = block(0.98, 0.5, 3.0, 0.05);
  // everything above the brass block leans once it's gone, about the edge that still holds
  const lean = group(root, [-1.35, 6 * 0.505, 0]);
  type Block = { o: THREE.Mesh; z: number; pull: number; to: number };
  const blocks: Block[] = [];
  let core: Block | null = null;
  const upper: Block[] = [];
  let y = 0;
  for (let l = 0; l < 11; l++) {
    const top = l > 5;
    const lay = group(top ? lean : root, top ? [1.35, y + 0.255 - 6 * 0.505, 0] : [0, y + 0.255, 0], [0, (l % 2) * (PI / 2) + (r() - 0.5) * 0.05, 0]);
    for (let i = -1; i <= 1; i++) {
      if ((l === 3 && i === 0) || (l === 6 && i === 1) || (l === 8 && i === -1)) continue;
      const mine = l === 5 && i === 0;
      const z = mine ? 0 : (r() - 0.5) * 0.12;
      const o = put(lay, geo, mine ? brass : mats[Math.floor(r() * mats.length)], [i * 1.0 + (r() - 0.5) * 0.03, 0, z], [0, (r() - 0.5) * 0.03, 0]);
      const b: Block = { o, z, pull: 0, to: 0 };
      o.userData.block = blocks.length;
      blocks.push(b);
      if (mine) core = b;
      if (l > 8) upper.push(b);
    }
    y += 0.505;
  }
  // where the top ones come to rest, and which way they tumble
  const rest: [number, number, number][] = [[3.6, 0.6, 0.5], [-2.9, 2.2, 0.9], [2.2, 3.5, 1.35], [4.7, -1.6, 0.2], [0.2, 4.4, -0.2], [-3.4, -1.2, 0.4]];
  root.updateMatrixWorld(true);
  const falls = upper.map((b, i) => {
    const home = { p: b.o.position.clone(), q: b.o.quaternion.clone(), parent: b.o.parent! };
    const end = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rest[i % 6][2] * 2, 0));
    return { b, home, end, at: rest[i % 6], when: 0.52 + ((i * 5) % 6) * 0.035, spin: new THREE.Vector3(1 + (i % 3), i % 2, 1.5 - (i % 4)) };
  });
  const from = new THREE.Vector3();
  const q0 = new THREE.Quaternion();
  const tumble = new THREE.Quaternion();
  const wp = new THREE.Vector3();
  const wq = new THREE.Quaternion();
  const inv = new THREE.Quaternion();
  const e = new THREE.Euler();
  return {
    set(q, _t, dt) {
      if (core) core.o.position.z = 0;
      const out = ease(q, 0.1, 0.42);
      lean.rotation.z = -0.13 * ease(q, 0.4, 0.62) - 0.02 * Math.sin(ease(q, 0.62, 0.9) * PI);
      for (const b of blocks) {
        b.pull += (b.to - b.pull) * (1 - Math.exp(-dt * 7));
        b.o.position.z = b.z + b.pull + (b === core ? out * 2.35 : 0);
      }
      root.updateMatrixWorld(true);
      for (const f of falls) {
        const k = clamp((q - f.when) / 0.26);
        f.b.o.position.copy(f.home.p);
        f.b.o.position.z += f.b.pull;
        f.b.o.quaternion.copy(f.home.q);
        if (k <= 0) continue;
        // thrown out level, dropped with gravity, flat by the time it lands
        f.home.parent.localToWorld(from.copy(f.b.o.position));
        root.worldToLocal(from);
        f.home.parent.getWorldQuaternion(q0).multiply(f.home.q);
        wp.set(mix(from.x, f.at[0], k), mix(from.y, 0.255, k * k), mix(from.z, f.at[1], k));
        tumble.setFromEuler(e.set(f.spin.x * k * (1 - k) * 4, 0, f.spin.z * k * (1 - k) * 4));
        wq.copy(q0).slerp(f.end, k).multiply(tumble);
        f.b.o.position.copy(f.home.parent.worldToLocal(root.localToWorld(wp)));
        f.b.o.quaternion.copy(f.home.parent.getWorldQuaternion(inv).invert().multiply(wq));
      }
    },
    tap(hit) {
      const b = blocks[hit?.userData.block as number];
      if (b) b.to = b.to ? 0 : 1.05;
    },
  };
};

export const models = { motionproof, offscript, turncoat, bastion, trustgraph };
