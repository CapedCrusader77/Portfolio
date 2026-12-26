import * as THREE from "three";
import { Asm, block, rng, rod, type P3 } from "../src/components/mech/kit";
import { attach, robotParts, segPose, type Pose } from "../src/components/mech/robot";
import { CENTRE, FRONT, REAR, buildCar, buildWheel, type CarMats } from "../src/components/car/car";
import { BOTTLE, INK, MARIGOLD, MINT, NOIR, TOMATO, WHITE, lamp, plastic } from "../src/components/work/finish";
import { group, models, put, type Model } from "../src/components/work/models";
import type { Shot } from "./render";

const PI = Math.PI;
/** a live model, stopped at the moment the still is taken */
const still = (make: (g: THREE.Group) => Model, p: number) => (g: THREE.Group) => make(g).set(p, 0, 0);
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
  motionproof: () => ({ paper: 0x161817, build: still(models.motionproof, 0), w: 2000, h: 1250, shift: 0.205, cam: [2.2, 4.2, 14.5, 0.0, 2.45, 0, 43], light: 1.6, env: 1.1, lens: 0.05, gloss: 0.7 }),
  bastion: () => ({ paper: 0xdadad6, build: still(models.bastion, 0.36), w: 2000, h: 1250, shift: -0.27, cam: [-3.2, 1.9, 7.4, 3.1, 2.35, 0, 39], light: 1.1, env: 0.8, lens: 0.06, gloss: 0.9, key: [2, 6, 8] }),
  chip: () => ({ paper: 0xdadad6, build: board, w: 1600, h: 1400, cam: [-1.9, 2.5, 4.9, 0, 0.3, 1.75, 30], light: 1.5, env: 1.25, lens: 0.09, gloss: 0.4, spin: 0.6 }),
  keyboard: () => ({ paper: 0xdadad6, build: keyboard, w: 1600, h: 1400, cam: [2.2, 4.4, 7.6, 5.6, 1.0, 0.1, 30], light: 1.7, env: 0.9, lens: 0.16 }),
  padlock: () => ({ paper: 0xdadad6, build: padlock, w: 1600, h: 1400, cam: [-2.6, 1.9, 9.4, 0, 1.95, 0, 27], light: 1.7, env: 1.15, lens: 0.05, gloss: 0.8 }),
  offscript: () => ({ paper: 0xdadad6, build: still(models.offscript, 0.62), w: 2000, h: 1250, shift: -0.235, cam: [-7.4, 3.3, 10.4, -0.1, 1.6, 0, 37], light: 1.5, env: 1.1, lens: 0.05, gloss: 0.6 }),
  turncoat: () => ({ paper: 0x161817, build: still(models.turncoat, 0.95), w: 2000, h: 1250, shift: 0.215, cam: [-1.4, 3.6, 13, 0, 2.3, 0.6, 36], light: 1.6, env: 1.15, lens: 0.05, gloss: 0.7 }),
  trustgraph: () => ({ paper: 0x161817, build: still(models.trustgraph, 0.3), w: 2000, h: 1250, shift: 0.2, cam: [7.6, 4.6, 12, 0, 2.6, 0.3, 37], light: 1.5, env: 1.1, lens: 0.05, gloss: 0.7, spin: 0.9 }),
  hand: () => ({ paper: 0xdadad6, build: hand, w: 1600, h: 1200, cam: [-2.4, 0.9, 5.4, 0.02, 1.95, 0, 17], bake: true, light: 1.5, env: 1.1, lens: 0.05, gloss: 0.6 }),
  robot: () => ({ paper: 0xdadad6, build: robot, w: 1500, h: 1700, cam: [-2.2, 2.2, 17, -0.15, 3.72, 0, 27], bake: true, light: 1.7, env: 1.1, gloss: 0.7 }),
};
