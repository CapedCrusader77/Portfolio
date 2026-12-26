import * as THREE from "three";
import { Asm, block, collar, gear, rng, rod, type P3 } from "../src/components/mech/kit";
import { attach, robotParts, segPose, type Pose } from "../src/components/mech/robot";
import { CENTRE, FRONT, REAR, buildCar, buildWheel, type CarMats } from "../src/components/car/car";
import { BOTTLE, INK, MARIGOLD, MINT, PINK, NOIR, TOMATO, WHITE, plastic, type Shot } from "./render";

const PI = Math.PI;
type Mat = THREE.Material;
const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: Mat, p: P3 = [0, 0, 0], r: P3 = [0, 0, 0], s: number | P3 = 1) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p);
  o.rotation.set(...r);
  if (typeof s === "number") o.scale.setScalar(s);
  else o.scale.set(...s);
  g.add(o);
  return o;
};
const group = (g: THREE.Object3D, p: P3 = [0, 0, 0], r: P3 = [0, 0, 0], s = 1) => {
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

/* ---------------- 1. MotionProof: the 33:1 joint, pulled apart along its axis ---------------- */
const gearbox = (root: THREE.Group) => {
  const g = group(group(root, [0, 3.0, 0], [0, 0.42, 0.42]), [0, 0, 0], [0, 0, -PI / 2]); // y now runs left to right
  const [w, y, k, m, p] = [WHITE, MARIGOLD, INK, MINT, PINK].map((c) => plastic(c));
  const at = (x: number) => group(g, [0, x, 0]);
  // motor
  const mo = at(-4.0);
  put(mo, block(1.9, 1.7, 1.9, 0.16), plastic(BOTTLE));
  for (let i = -3; i <= 3; i++) put(mo, block(1.98, 0.07, 1.98, 0.02), plastic(BOTTLE), [0, i * 0.19, 0]);
  put(mo, block(2.0, 0.22, 2.0, 0.06), w, [0, 0.82, 0]);
  put(mo, block(2.0, 0.22, 2.0, 0.06), w, [0, -0.82, 0]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) put(mo, rod(0.11, 0.14, 6, 0.02), y, [0.78 * a, 0.98, 0.78 * b]);
  put(mo, rod(0.46, 0.16, 40, 0.03), k, [0, 0.98, 0]);
  put(mo, rod(0.17, 1.1, 24, 0.04), w, [0, 1.35, 0]);
  const stage = (x: number, sun: number, planet: number, ro: number, cs: number, cp: Mat, cr: Mat) => {
    put(at(x), gear(sun, 14, 0.42), y);
    put(at(x), rod(sun * 0.45, 0.62, 24), k);
    const pl = at(x + 0.95);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2 + cs;
      const q: P3 = [Math.cos(a) * (sun + planet) * 0.94, 0, Math.sin(a) * (sun + planet) * 0.94];
      put(pl, gear(planet, 18, 0.36), cp, q, [0, a, 0]);
      put(pl, collar(planet * 0.55, planet * 0.3, 0.44, 32, 0.02), w, q);
      put(pl, rod(planet * 0.28, 0.62, 20, 0.02), k, q);
    }
    put(at(x + 1.95), ringGear(ro, ro * 0.83, 44, 0.56), cr);
  };
  stage(-2.1, 0.34, 0.46, 1.32, 0.4, m, w);
  // carrier between the stages
  const c = at(0.85);
  put(c, rod(1.02, 0.2, 60, 0.05), p);
  put(c, rod(0.42, 0.34, 40, 0.04), w, [0, 0.1, 0]);
  for (let i = 0; i < 6; i++) put(c, rod(0.09, 0.3, 6, 0.02), k, [Math.cos((i / 6) * PI * 2) * 0.74, 0.02, Math.sin((i / 6) * PI * 2) * 0.74]);
  stage(1.75, 0.38, 0.5, 1.42, 1.1, m, w);
  // output flange
  const o = at(4.75);
  put(o, rod(1.3, 0.3, 64, 0.06), y);
  put(o, collar(0.86, 0.5, 0.5, 56, 0.05), k, [0, 0.1, 0]);
  for (let i = 0; i < 8; i++) put(o, rod(0.1, 0.44, 6, 0.02), w, [Math.cos((i / 8) * PI * 2) * 1.07, 0.02, Math.sin((i / 8) * PI * 2) * 1.07]);
};

/* ---------------- the robot's finishes ---------------- */
const skin = (body: number, second = WHITE): Parameters<typeof robotParts>[0] => ({
  armour: plastic(body),
  trim: plastic(second),
  frame: plastic(BOTTLE),
  steel: plastic(MINT),
  dark: plastic(BOTTLE),
  rubber: new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.75 }),
  black: new THREE.MeshStandardMaterial({ color: 0x070707, roughness: 0.7 }),
  glow: new THREE.MeshBasicMaterial({ color: 0xfff1dc }),
  eye: new THREE.MeshBasicMaterial(),
  core: new THREE.MeshBasicMaterial({ color: 0xfff1dc }),
});
/** light you can see */
const lamp = (r: number, g: number, b: number) => {
  const m = new THREE.MeshBasicMaterial();
  m.color.setRGB(r, g, b);
  return m;
};

/* ---------------- 2. RootCause IQ: six processors on one board, one of them has found it ---------------- */
const board = (root: THREE.Group) => {
  const r = rng(11);
  const pcb = new THREE.MeshPhysicalMaterial({ color: 0x0b0d0c, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const gold = plastic(MARIGOLD, undefined, 0.15);
  const steel = plastic(MINT, undefined, 0.15);
  const dark = plastic(BOTTLE, undefined, 0.2);
  const ceramic = new THREE.MeshStandardMaterial({ color: 0x8a7a63, roughness: 0.6 });
  const black = new THREE.MeshPhysicalMaterial({ color: 0x0a0a0a, roughness: 0.5 });
  put(root, block(15, 0.16, 11, 0.02), pcb, [0, 0.08, 0]);
  const part = (x: number, z: number, hot: boolean) => {
    const g = group(root, [x, 0.16, z]);
    put(g, block(2.5, 0.12, 2.5, 0.02), dark, [0, 0.06, 0]);
    // a polished frame round the die
    for (const [a, b, w, d] of [[0, 1.12, 2.4, 0.16], [0, -1.12, 2.4, 0.16], [1.12, 0, 0.16, 2.08], [-1.12, 0, 0.16, 2.08]]) put(g, block(w, 0.16, d, 0.03), steel, [a, 0.18, b]);
    put(g, block(1.62, 0.1, 1.62, 0.01), black, [0, 0.15, 0]);
    // the die itself: a floorplan of small mirrored blocks
    const tones = hot
      ? [lamp(1.1, 0.42, 0.03), lamp(0.5, 0.15, 0.01), plastic(MARIGOLD, undefined, 0.1), lamp(1.9, 0.95, 0.14), lamp(0.8, 0.26, 0.02)]
      : [0x3b3d3c, 0x57564f, 0x2a2b2c, 0x6d655a].map((c) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.16 }));
    const cut = (x0: number, z0: number, w: number, d: number, n: number) => {
      if (n === 0 || (n < 3 && r() < 0.2)) {
        put(g, block(w - 0.012, 0.03, d - 0.012, 0.003), tones[Math.floor(r() * tones.length)], [x0 + w / 2, 0.212, z0 + d / 2]);
        return;
      }
      const f = 0.32 + r() * 0.36;
      if (w > d) (cut(x0, z0, w * f, d, n - 1), cut(x0 + w * f, z0, w * (1 - f), d, n - 1));
      else (cut(x0, z0, w, d * f, n - 1), cut(x0, z0 + d * f, w, d * (1 - f), n - 1));
    };
    cut(-0.76, -0.76, 1.52, 1.52, 6);
    // gold contacts and rows of capacitors
    for (let i = 0; i < 26; i++) for (const q of [-1, 1]) put(g, block(0.05, 0.02, 0.14, 0.004), gold, [-1.15 + i * 0.092, 0.01, 1.36 * q]);
    for (let i = 0; i < 11; i++) {
      if (r() < 0.2) continue;
      for (const q of [-1, 1]) {
        const c = group(g, [1.52 * q, 0.05, -1.05 + i * 0.21]);
        put(c, block(0.11, 0.09, 0.1, 0.01), ceramic);
        for (const e of [-1, 1]) put(c, block(0.035, 0.094, 0.104, 0.008), steel, [0.066 * e, 0, 0]);
      }
    }
  };
  for (let i = 0; i < 6; i++) part(-3.5 + (i % 3) * 3.5, i < 3 ? -1.75 : 1.75, i === 4);
  // traces between them, bending at 45 degrees the way a router lays them
  for (const z of [-1.75, 1.75])
    for (const x of [-1.75, 1.75]) for (let k = -8; k <= 8; k++) put(root, block(0.46, 0.012, 0.022, 0.002), gold, [x, 0.166, z + k * 0.058]);
  for (const x of [-3.5, 0, 3.5]) for (let k = -12; k <= 12; k++) put(root, block(0.022, 0.012, 0.62, 0.002), gold, [x + k * 0.058, 0.166, 0]);
  // voltage regulators and coils along the edges
  for (let i = 0; i < 15; i++)
    for (const z of [-3.9, 3.9]) {
      put(root, block(0.6, 0.42, 0.6, 0.05), i % 2 ? dark : black, [-6.2 + i * 0.88, 0.37, z]);
      put(root, rod(0.11, 0.3, 24, 0.02), steel, [-6.2 + i * 0.88 + 0.42, 0.3, z + 0.62 * Math.sign(z)]);
    }
  for (const x of [-6.7, 6.7]) for (const z of [-3, 0, 3]) (put(root, rod(0.28, 0.12, 40, 0.03), steel, [x, 0.22, z]), put(root, rod(0.15, 0.14, 6, 0.02), black, [x, 0.24, z]));
};

/* ---------------- 4. SIEGE: a row of servers, one of them taken ---------------- */
const racks = (root: THREE.Group) => {
  const r = rng(23);
  const shell = new THREE.MeshPhysicalMaterial({ color: 0x0d0d0d, metalness: 0.5, roughness: 0.42 });
  const face = plastic(BOTTLE, undefined, 0.35);
  const face2 = plastic(INK, undefined, 0.35);
  const steel = plastic(MINT, undefined, 0.3);
  const hole = new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 0.9 });
  const on = lamp(2.6, 2.5, 2.3);
  const off = lamp(0.05, 0.05, 0.05);
  const red = lamp(4, 1.7, 0.2);
  const glow = lamp(2.2, 0.8, 0.06);
  const bay = block(0.36, 0.17, 0.06, 0.012);
  const slot = block(0.3, 0.022, 0.03, 0.004);
  const led = block(0.03, 0.03, 0.03, 0.004);
  for (let k = 0; k < 5; k++) {
    const hot = k === 2;
    const g = group(root, [k * 2.02, 0, 0]);
    put(g, block(1.96, 5.1, 2.3, 0.03), shell, [0, 2.55, -1.2]);
    for (const x of [-0.92, 0.92]) put(g, block(0.09, 4.9, 0.12, 0.015), steel, [x, 2.55, 0]);
    for (let u = 0; u < 19; u++) {
      const y = 0.32 + u * 0.247;
      const m = r();
      put(g, block(1.7, 0.225, 0.1, 0.014), u % 5 === 4 ? face2 : face, [0, y, -0.02]);
      if (m < 0.62) {
        // drive bays
        for (let i = 0; i < 4; i++) {
          const x = -0.6 + i * 0.385;
          put(g, bay, face2, [x, y, 0.035]);
          for (const q of [-0.04, 0, 0.04]) put(g, slot, hole, [x - 0.015, y + q, 0.056]);
          put(g, led, hot ? red : r() < 0.72 ? on : off, [x + 0.155, y - 0.05, 0.06], [0, 0, 0], 0.8);
        }
      } else {
        // a switch: ports along the front, link lights above them
        for (let i = 0; i < 14; i++) {
          put(g, block(0.075, 0.075, 0.04, 0.006), hole, [-0.76 + i * 0.105, y - 0.03, 0.035]);
          put(g, led, hot ? red : r() < 0.6 ? on : off, [-0.76 + i * 0.105, y + 0.06, 0.035], [0, 0, 0], 0.55);
        }
      }
      for (const x of [-0.8, 0.8]) put(g, rod(0.022, 0.03, 12, 0.004), steel, [x, y, 0.045], [PI / 2, 0, 0]);
    }
    if (hot) for (const x of [-0.855, 0.855]) put(g, block(0.02, 4.85, 0.05, 0.004), glow, [x, 2.55, 0.05]);
  }
};

/* ---------------- Offscript: seven gates, and a key trying to get past them ---------------- */
const gates = (root: THREE.Group) => {
  const steel = plastic(MINT, undefined, 0.2);
  const alu = plastic(WHITE, undefined, 0.3);
  const dark = plastic(BOTTLE, undefined, 0.3);
  const amber = lamp(2.6, 1.05, 0.1);
  for (let i = 0; i < 7; i++) {
    const g = group(root, [-4.5 + i * 1.5, 0, 0]);
    const shut = i === 5;
    put(g, block(0.34, 0.22, 3.3, 0.04), dark, [0, 0.11, 0]);
    for (const z of [-1.3, 1.3]) put(g, block(0.24, 3.1, 0.42, 0.05), i % 2 ? alu : steel, [0, 1.75, z]);
    put(g, block(0.24, 0.42, 3.02, 0.05), i % 2 ? alu : steel, [0, 3.4, 0]);
    for (const z of [-1.3, 1.3]) for (const y of [0.5, 3.4]) put(g, rod(0.075, 0.3, 6, 0.012), dark, [0, y, z], [0, 0, PI / 2]);
    // a thin light round the opening; the gate that closed is the one that's lit
    for (const z of [-1.075, 1.075]) put(g, block(0.09, 2.9, 0.025, 0.004), shut ? amber : dark, [0, 1.75, z]);
    put(g, block(0.09, 0.025, 2.15, 0.004), shut ? amber : dark, [0, 3.18, 0]);
    if (shut) for (let k = -3; k <= 3; k++) put(g, rod(0.055, 2.95, 24, 0.01), steel, [0, 1.72, k * 0.29]);
  }
  // the key: turned bow, shank, cut bit
  const brass = plastic(MARIGOLD, undefined, 0.35);
  const key = group(root, [0.35, 1.62, 0], [0.5, 0, 0], 1.05);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.13, 32, 80), brass);
  bow.position.x = -1.2;
  key.add(bow);
  put(key, rod(0.115, 2.5, 32, 0.03), brass, [0.55, 0, 0], [0, 0, PI / 2]);
  for (const x of [-0.6, -0.42]) put(key, rod(0.18, 0.09, 32, 0.02), brass, [x, 0, 0], [0, 0, PI / 2]);
  put(key, block(0.16, 0.52, 0.1, 0.02), brass, [1.68, -0.32, 0]);
  put(key, block(0.16, 0.36, 0.1, 0.02), brass, [1.44, -0.25, 0]);
  put(key, block(0.16, 0.56, 0.1, 0.02), brass, [1.2, -0.34, 0]);
};

/* ---------------- Turncoat: what it said on one side, what happened on the other ---------------- */
const patch = (root: THREE.Group) => {
  const r = rng(31);
  const alu = plastic(WHITE, undefined, 0.35);
  const dark = plastic(BOTTLE, undefined, 0.4);
  const steel = plastic(MINT, undefined, 0.2);
  const hole = new THREE.MeshStandardMaterial({ color: 0x020202, roughness: 0.9 });
  const jacket = new THREE.MeshPhysicalMaterial({ color: 0xd2d1cc, roughness: 0.42, clearcoat: 0.3 });
  const jacket2 = new THREE.MeshPhysicalMaterial({ color: 0x2a2b2b, roughness: 0.4, clearcoat: 0.4 });
  const amber = lamp(2.4, 0.95, 0.09);
  const white = lamp(2.2, 2.1, 1.95);
  const N = 9;
  const panel = (x: number, turn: number) => {
    const g = group(root, [x, 0, 0], [0, turn, 0]);
    put(g, block(1.5, 0.28, 1.5, 0.05), dark, [0, 0.14, 0]);
    put(g, block(1.25, 4.7, 0.5, 0.06), dark, [0, 2.6, 0]);
    put(g, block(1.12, 4.5, 0.08, 0.03), alu, [0, 2.6, 0.27]);
    for (let i = 0; i < N; i++) {
      const y = 0.72 + i * 0.47;
      put(g, rod(0.15, 0.1, 40, 0.02), steel, [0.14, y, 0.32], [PI / 2, 0, 0]);
      put(g, rod(0.1, 0.12, 32, 0.01), hole, [0.14, y, 0.33], [PI / 2, 0, 0]);
      put(g, block(0.07, 0.07, 0.03, 0.01), i === 5 && x > 0 ? amber : white, [-0.3, y, 0.32]);
    }
    for (const q of [-0.46, 0.46]) for (const y of [0.45, 4.75]) put(g, rod(0.06, 0.06, 6, 0.01), steel, [q, y, 0.32], [PI / 2, 0, 0]);
    g.updateMatrixWorld(true);
    return (i: number, out: number) => g.localToWorld(new THREE.Vector3(0.14, 0.72 + i * 0.47, 0.34 + out));
  };
  const A = panel(-2.9, 0.55);
  const B = panel(2.9, -0.55);
  const cable = (a: THREE.Vector3, a1: THREE.Vector3, b1: THREE.Vector3, b: THREE.Vector3, m: Mat, sag: number) => {
    const mid = a1.clone().lerp(b1, 0.5);
    mid.y -= sag;
    mid.z += 0.5 + r() * 0.5;
    const c = new THREE.CatmullRomCurve3([a, a1, mid, b1, b], false, "centripetal");
    put(root, new THREE.TubeGeometry(c, 160, 0.052, 16), m);
  };
  const plug = (at: THREE.Vector3, to: THREE.Vector3, m: Mat) => {
    const o = put(root, rod(0.085, 0.44, 28, 0.03), m, [0, 0, 0]);
    o.position.copy(at).lerp(to, 0.3);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(at).normalize());
  };
  const order = [1, 0, 3, 2, 4, 6, 8, 7];
  order.forEach((to, i) => {
    const m = i % 3 === 1 ? jacket2 : jacket;
    cable(A(i, 0), A(i, 0.7), B(to, 0.7), B(to, 0), m, 0.35 + r() * 0.7);
    plug(A(i, 0), A(i, 0.7), steel);
    plug(B(to, 0), B(to, 0.7), steel);
  });
  // one thing the machine did that nobody logged: a cable that leads nowhere
  const end = new THREE.Vector3(0.7, 0.12, 2.6);
  const c = new THREE.CatmullRomCurve3([B(5, 0), B(5, 0.8), new THREE.Vector3(1.5, 1.1, 2.3), new THREE.Vector3(1.25, 0.12, 2.7), end], false, "centripetal");
  put(root, new THREE.TubeGeometry(c, 160, 0.056, 16), new THREE.MeshPhysicalMaterial({ color: 0xe08a12, roughness: 0.4, clearcoat: 0.4 }));
  plug(B(5, 0), B(5, 0.7), plastic(MARIGOLD, undefined, 0.2));
  const tip = put(root, rod(0.085, 0.42, 28, 0.03), plastic(MARIGOLD, undefined, 0.2));
  tip.position.set(0.5, 0.12, 2.57);
  tip.rotation.set(0, 0.2, PI / 2);
};

/* ---------------- for the stack: a key, a lock ---------------- */
const keyboard = (root: THREE.Group) => {
  const cap = new THREE.MeshPhysicalMaterial({ color: 0x141414, roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.5 });
  const red = new THREE.MeshPhysicalMaterial({ color: 0xd98a10, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  put(root, block(16.6, 0.8, 6.1, 0.16), plastic(WHITE, undefined, 0.2), [0, 0.4, 0]);
  put(root, block(15.9, 0.1, 5.4, 0.02), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9 }), [0, 0.8, 0]);
  const rows: number[][] = [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
    [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
    [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
    [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75],
    [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25],
  ];
  const U = 1.04;
  rows.forEach((row, j) => {
    let x = -7.5;
    row.forEach((w, i) => {
      const g = group(root, [(x + w / 2) * U, 1.12, (j - 2) * U], [0.05 * (2 - j), 0, 0]);
      const m = j === 2 && i === row.length - 1 ? red : cap;
      // a skirt, and a smaller, softer top
      put(g, block(w * U - 0.1, 0.3, U - 0.1, 0.06), m, [0, -0.1, 0]);
      put(g, block(w * U - 0.26, 0.42, U - 0.28, 0.1), m, [0, 0.06, -0.03]);
      x += w;
    });
  });
};
const padlock = (root: THREE.Group) => {
  const steel = plastic(MINT, undefined, 0.45);
  const body = plastic(WHITE, undefined, 0.7);
  const brass = plastic(MARIGOLD, undefined, 0.4);
  const black = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.8 });
  const g = group(root, [0, 1.34, 0], [0, 0, 0]);
  // laminated body: plates riveted together
  for (let i = 0; i < 9; i++) put(g, block(2.7 - (i === 0 || i === 8 ? 0.1 : 0), 0.239, 1.15, 0.022), body, [0, -1.0 + i * 0.235, 0]);
  for (const x of [-1.12, 1.12]) for (const z of [-0.36, 0.36]) put(g, rod(0.09, 2.2, 24, 0.03), steel, [x, -0.05, z]);
  put(g, rod(0.46, 0.1, 64, 0.03), brass, [0, -0.1, 0.58], [PI / 2, 0, 0]);
  put(g, rod(0.33, 0.12, 48, 0.02), steel, [0, -0.1, 0.6], [PI / 2, 0, 0]);
  put(g, block(0.07, 0.36, 0.06, 0.01), black, [0, -0.1, 0.645]);
  put(g, rod(0.07, 0.06, 24, 0.01), black, [0, 0.0, 0.645], [PI / 2, 0, 0]);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.205, 40, 96, PI), steel);
  hoop.position.set(0, 1.55, 0);
  g.add(hoop);
  for (const x of [-0.86, 0.86]) put(g, new THREE.CylinderGeometry(0.205, 0.205, 0.75, 48), steel, [x, 1.2, 0]);
  // the chain it closes
  for (let i = -5; i <= 5; i++) {
    const L = group(root, [i * 0.92, 3.42 - Math.cos(i * 0.32) * 0.12 + Math.abs(i) * 0.05, 0], [i % 2 ? PI / 2 : 0, 0, 0]);
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.135, 28, 64), plastic(BOTTLE, undefined, 0.8));
    link.scale.set(1.55, 1, 1);
    L.add(link);
  }
};

/* ---------------- 3. TrustGraph: which block holds everything up? ---------------- */
const tower = (root: THREE.Group) => {
  const r = rng(5);
  const mats = [WHITE, WHITE, MINT, WHITE, PINK, BOTTLE].map((c) => plastic(c, undefined, 0.22));
  const red = plastic(MARIGOLD, undefined, 0.22);
  const geo = block(0.98, 0.5, 3.0, 0.05);
  let y = 0;
  for (let l = 0; l < 11; l++) {
    const lay = group(root, [0, y + 0.255, 0], [0, (l % 2) * (PI / 2) + (r() - 0.5) * 0.05, 0]);
    for (let i = -1; i <= 1; i++) {
      if ((l === 3 && i === 0) || (l === 6 && i === 1) || (l === 8 && i === -1)) continue;
      const pull = l === 5 && i === 0;
      put(lay, geo, pull ? red : mats[Math.floor(r() * mats.length)], [i * 1.0 + (r() - 0.5) * 0.03, 0, pull ? 1.35 : (r() - 0.5) * 0.12], [0, (r() - 0.5) * 0.03, 0]);
    }
    y += 0.505;
  }
  put(root, geo, mats[5], [2.55, 0.25, 1.7], [0, 0.75, 0]);
  put(root, geo, mats[2], [2.75, 0.745, 1.55], [0, -0.35, 0]);
  put(root, geo, mats[0], [-2.5, 0.5, 1.35], [0, 0.5, PI / 2]);
};

/* ---------------- the machine itself ---------------- */
const carMats = (body: THREE.MeshPhysicalMaterial): CarMats => {
  const k = plastic(INK, 0.5);
  return {
    paint: body, carbon: plastic(WHITE), satin: k, gloss: k, black: plastic(0x120f0d, 0.6), lens: plastic(WHITE), lensRed: plastic(TOMATO), glass: plastic(0x1f1a17, 0.12),
    drl: new THREE.MeshBasicMaterial({ color: 0xfff6dc }), lightRed: plastic(TOMATO), chrome: plastic(WHITE), titanium: plastic(WHITE), mesh: k, wall: plastic(0x3a3531), leather: k, alcantara: k, screen: k, stitch: k,
    rubber: new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.86 }), rim: plastic(WHITE), rimFace: plastic(WHITE), barrel: k, disc: plastic(0xb9b4aa), caliper: plastic(MARIGOLD),
  };
};
const robot = (root: THREE.Group) => {
  const body = plastic(NOIR);
  const M = skin(NOIR, BOTTLE);
  const bot = robotParts({ ...M, armour: body });
  const cm = carMats(body);
  (Object.values(cm) as THREE.MeshPhysicalMaterial[]).concat(Object.values(M) as THREE.MeshPhysicalMaterial[]).forEach((m) => (m.side = THREE.DoubleSide));
  const car = buildCar(cm);
  const turn = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "ZYX"));
  const seat = (o: THREE.Object3D, p: THREE.Vector3 | P3, q: THREE.Quaternion, s = 1) => {
    p instanceof THREE.Vector3 ? o.position.copy(p) : o.position.set(...p);
    o.quaternion.copy(q);
    o.scale.setScalar(s);
    root.add(o);
  };
  const I = new THREE.Quaternion();
  seat(bot.torso().group, [0, 4.55, -0.02], I);
  seat(bot.pelvis().group, [0, 2.95, 0], I);
  seat(bot.head().group, [0, 6.17, 0.03], turn(0.04, -0.22, 0.05));
  seat(car.cabin, [0, 4.62, -1.02], turn(-PI / 2, 0, 0), 0.86);
  const CALF = 0.66;
  for (const sx of [1, -1] as const) {
    const wave = sx < 0;
    const J: Record<string, P3> = {
      hip: [0.5 * sx, 2.75, 0], knee: [0.68 * sx, 1.6, sx > 0 ? 0.04 : 0.17], ankle: [0.82 * sx, 0.5, sx > 0 ? -0.14 : 0.1],
      shoulder: [1.6 * sx, 4.98, -0.03],
      elbow: wave ? [2.55 * sx, 5.02, 0.32] : [1.98, 3.96, -0.16],
      wrist: wave ? [2.72 * sx, 6.05, 0.62] : [2.02, 2.93, 0.3],
    };
    const thigh = segPose(J.hip, J.knee, 0.1 * sx);
    const shin = segPose(J.knee, J.ankle, 0.16 * sx);
    const upper = segPose(J.shoulder, J.elbow, 0.12 * sx);
    const fore = segPose(J.elbow, J.wrist, wave ? 0 : -0.12 * sx);
    const hand: Pose = wave ? segPose(J.wrist, [J.wrist[0] + 0.12, J.wrist[1] + 1, J.wrist[2] + 0.1], PI / 2) : segPose(J.wrist, [J.wrist[0] - 0.12, J.wrist[1] - 1, J.wrist[2] + 0.22], -0.25);
    const L = (a: Asm, p: Pose) => seat(a.group, p.p, p.q);
    L(bot.thigh(sx), thigh);
    L(bot.shin(sx), shin);
    seat(bot.foot(sx).group, J.ankle, turn(0, 0.2 * sx, 0));
    L(bot.upperArm(sx), upper);
    L(bot.forearm(sx), fore);
    L(bot.hand(sx), hand);
    seat(car.nose(sx), [1.84 * sx, wave ? 5.6 : 5.44, 0.04], turn(0.14, 0.16 * sx, (wave ? -0.12 : -0.4) * sx));
    seat(car.hood(sx), [0.6 * sx, 4.98, 0.5], turn(PI / 2 - 0.3, 0.27 * sx, 0), 0.94);
    const cr = CENTRE.rear(sx);
    const calf = attach(shin, [0.15 * sx, -0.56, -0.38], [-PI / 2, 0, 0]);
    seat(car.rear(sx), calf.p, calf.q, CALF);
    const shield = attach(fore, [0.5 * sx, -0.44, -0.02], [PI / 2, 0, 0]);
    seat(car.door(sx), shield.p, shield.q, 0.9);
    const out = turn(0, sx < 0 ? PI : 0, 0);
    seat(buildWheel(cm, FRONT.r, 0.255, 0.262).group, [1.14 * sx, 4.62, -0.98], out, 0.98);
    const arch = attach(shin, [(0.15 + 0.345 * CALF) * sx, -0.56 + (REAR.z - cr.z) * CALF, -0.38 - (REAR.r - cr.y) * CALF]);
    seat(buildWheel(cm, REAR.r, 0.325, 0.275).group, arch.p, arch.q.clone().multiply(out), CALF);
  }
};

const hand = (root: THREE.Group) => {
  const bot = robotParts(skin(NOIR, INK));
  const at = (a: Asm, p: P3, r: P3) => {
    a.group.position.set(...p);
    a.group.rotation.set(...r);
    root.add(a.group);
  };
  at(bot.hand(1), [0, 2, 0], [0, 0, 0]);
  at(bot.forearm(1), [0, 3, 0], [0, 0, 0]);
};

export const shots: Record<string, () => Shot> = {
  motionproof: () => ({ paper: 0x161817, build: gearbox, w: 2000, h: 1250, shift: 0.205, cam: [2.2, 4.2, 14.5, 0.0, 2.45, 0, 43], light: 1.6, env: 1.1, lens: 0.05, gloss: 0.7 }),
  bastion: () => ({ paper: 0xdadad6, build: racks, w: 2000, h: 1250, shift: -0.27, cam: [-3.2, 1.9, 7.4, 3.1, 2.35, 0, 39], light: 1.1, env: 0.8, lens: 0.06, gloss: 0.9, key: [2, 6, 8] }),
  chip: () => ({ paper: 0xdadad6, build: board, w: 1600, h: 1400, cam: [-1.9, 2.5, 4.9, 0, 0.3, 1.75, 30], light: 1.5, env: 1.25, lens: 0.09, gloss: 0.4, spin: 0.6 }),
  keyboard: () => ({ paper: 0xdadad6, build: keyboard, w: 1600, h: 1400, cam: [2.2, 4.4, 7.6, 5.6, 1.0, 0.1, 30], light: 1.7, env: 0.9, lens: 0.16 }),
  padlock: () => ({ paper: 0xdadad6, build: padlock, w: 1600, h: 1400, cam: [-2.6, 1.9, 9.4, 0, 1.95, 0, 27], light: 1.7, env: 1.15, lens: 0.05, gloss: 0.8 }),
  offscript: () => ({ paper: 0xdadad6, build: gates, w: 2000, h: 1250, shift: -0.235, cam: [-7.4, 3.3, 10.4, -0.1, 1.6, 0, 37], light: 1.5, env: 1.1, lens: 0.05, gloss: 0.6 }),
  turncoat: () => ({ paper: 0x161817, build: patch, w: 2000, h: 1250, shift: 0.215, cam: [-1.4, 3.6, 13, 0, 2.3, 0.6, 36], light: 1.6, env: 1.15, lens: 0.05, gloss: 0.7 }),
  trustgraph: () => ({ paper: 0x161817, build: tower, w: 2000, h: 1250, shift: 0.2, cam: [7.6, 4.6, 12, 0, 2.6, 0.3, 37], light: 1.5, env: 1.1, lens: 0.05, gloss: 0.7, spin: 0.9 }),
  hand: () => ({ paper: 0xdadad6, build: hand, w: 1600, h: 1200, cam: [-2.4, 0.9, 5.4, 0.02, 1.95, 0, 17], bake: true, light: 1.5, env: 1.1, lens: 0.05, gloss: 0.6 }),
  robot: () => ({ paper: 0xdadad6, build: robot, w: 1500, h: 1700, cam: [-2.2, 2.2, 17, -0.15, 3.72, 0, 27], bake: true, light: 1.7, env: 1.1, gloss: 0.7 }),
};
