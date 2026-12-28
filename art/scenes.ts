import * as THREE from "three";
import { type Asm, type P3 } from "../src/components/mech/kit";
import { attach, robotParts, segPose, type Pose } from "../src/components/mech/robot";
import { CENTRE, FRONT, REAR, buildCar, buildWheel, type CarMats } from "../src/components/car/car";
import { BOTTLE, INK, MARIGOLD, MINT, NOIR, TOMATO, WHITE, plastic } from "../src/components/work/finish";
import { models, type Model } from "../src/components/work/models";
import { optic } from "../src/components/mech/optic";
import { parts } from "../src/components/work/parts";
import type { Shot } from "./render";

const PI = Math.PI;
/** a live model, stopped at the moment the still is taken */
const still = (make: (g: THREE.Group) => Model, p: number) => (g: THREE.Group) => make(g).set(p, 0, 0);
/** the live robot's eyes, switched on */
const lit = () => {
  const m = optic();
  m.u.power.value = 1;
  m.u.time.value = 4;
  return m;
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
  eye: lit(),
  core: new THREE.MeshBasicMaterial({ color: 0xfff1dc }),
});
/* ---------------- the machine itself ---------------- */
const carMats = (body: THREE.MeshPhysicalMaterial): CarMats => {
  const k = plastic(INK, 0.5);
  return {
    paint: body, carbon: plastic(WHITE), satin: k, gloss: k, black: plastic(0x120f0d, 0.6), lens: plastic(WHITE), lensRed: plastic(TOMATO), glass: plastic(0x1f1a17, 0.12),
    drl: new THREE.MeshBasicMaterial({ color: 0xfff6dc }), lightRed: plastic(TOMATO), chrome: plastic(WHITE), titanium: plastic(WHITE), mesh: k, wall: plastic(0x3a3531), leather: k, alcantara: k, screen: k, stitch: k,
    rubber: new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.86 }), rim: plastic(WHITE), rimFace: plastic(WHITE), barrel: k, disc: plastic(0xb9b4aa), caliper: plastic(MARIGOLD),
  };
};
/** `up` raises the right arm from hanging (0) to a wave (1); `look` turns the head */
const robot = (up = 1, look = -0.22) => (root: THREE.Group) => {
  // a limb swings: its direction and length are blended, not its end point
  const swing = (from: P3, a: P3, b: P3): P3 => {
    const o = new THREE.Vector3(...from);
    const p = new THREE.Vector3(...a).sub(o);
    const q = new THREE.Vector3(...b).sub(o);
    const L = p.length() + (q.length() - p.length()) * up;
    const d = p.normalize().lerp(q.normalize(), up);
    d.x -= Math.sin(up * PI) * 0.35;
    return d.normalize().multiplyScalar(L).add(o).toArray() as P3;
  };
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
  seat(bot.head().group, [0, 6.17, 0.03], turn(0.04, look, 0.05));
  seat(car.cabin, [0, 4.62, -1.02], turn(-PI / 2, 0, 0), 0.86);
  const CALF = 0.66;
  for (const sx of [1, -1] as const) {
    const arm = sx < 0;
    const lift = arm ? up : 0;
    const shoulder: P3 = [1.6 * sx, 4.98, -0.03];
    const elbow: P3 = arm ? swing(shoulder, [-1.98, 3.96, -0.16], [-2.55, 5.02, 0.32]) : [1.98, 3.96, -0.16];
    const wrist: P3 = arm ? swing(elbow, [elbow[0] - 0.04, elbow[1] - 1.03, elbow[2] + 0.46], [elbow[0] - 0.17, elbow[1] + 1.03, elbow[2] + 0.3]) : [2.02, 2.93, 0.3];
    const J: Record<string, P3> = {
      hip: [0.5 * sx, 2.75, 0], knee: [0.68 * sx, 1.6, sx > 0 ? 0.04 : 0.17], ankle: [0.82 * sx, 0.5, sx > 0 ? -0.14 : 0.1],
      shoulder, elbow, wrist,
    };
    const thigh = segPose(J.hip, J.knee, 0.1 * sx);
    const shin = segPose(J.knee, J.ankle, 0.16 * sx);
    const upper = segPose(J.shoulder, J.elbow, 0.12 * sx);
    const fore = segPose(J.elbow, J.wrist, -0.12 * sx * (1 - lift));
    const grip = swing(wrist, [wrist[0] + 0.12, wrist[1] - 1, wrist[2] + 0.22], [wrist[0] + 0.12, wrist[1] + 1, wrist[2] + 0.1]);
    const hand: Pose = arm ? segPose(J.wrist, grip, 0.25 + (PI / 2 - 0.25) * lift) : segPose(J.wrist, [J.wrist[0] - 0.12, J.wrist[1] - 1, J.wrist[2] + 0.22], -0.25);
    const L = (a: Asm, p: Pose) => seat(a.group, p.p, p.q);
    L(bot.thigh(sx), thigh);
    L(bot.shin(sx), shin);
    seat(bot.foot(sx).group, J.ankle, turn(0, 0.2 * sx, 0));
    L(bot.upperArm(sx), upper);
    L(bot.forearm(sx), fore);
    L(bot.hand(sx), hand);
    seat(car.nose(sx), [1.84 * sx, 5.44 + 0.16 * lift, 0.04], turn(0.14, 0.16 * sx, (-0.4 + 0.28 * lift) * sx));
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

export const shots: Record<string, () => Shot> = {
  motionproof: () => ({ paper: 0x161817, build: still(models.motionproof, 0), w: 2000, h: 1250, shift: 0.205, cam: [2.2, 4.2, 14.5, 0.0, 2.45, 0, 43], light: 1.6, env: 1.1, lens: 0.05, gloss: 0.7 }),
  bastion: () => ({ paper: 0xdadad6, build: still(models.bastion, 0.36), w: 2000, h: 1250, shift: -0.27, cam: [-3.2, 1.9, 7.4, 3.1, 2.35, 0, 39], light: 1.1, env: 0.8, lens: 0.06, gloss: 0.9, key: [2, 6, 8] }),
  chip: () => ({ paper: 0xdadad6, build: still(parts.chip, 1), w: 1600, h: 1400, cam: [-1.9, 2.5, 4.9, 0, 0.3, 1.75, 30], light: 1.5, env: 1.25, lens: 0.09, gloss: 0.4, spin: 0.6 }),
  keyboard: () => ({ paper: 0xdadad6, build: still(parts.keyboard, 1), w: 1600, h: 1400, cam: [2.2, 4.4, 7.6, 5.6, 1.0, 0.1, 30], light: 1.7, env: 0.9, lens: 0.16 }),
  padlock: () => ({ paper: 0xdadad6, build: still(parts.padlock, 1), w: 1600, h: 1400, cam: [-2.6, 1.9, 9.4, 0, 1.95, 0, 27], light: 1.7, env: 1.15, lens: 0.05, gloss: 0.8 }),
  offscript: () => ({ paper: 0xdadad6, build: still(models.offscript, 0.62), w: 2000, h: 1250, shift: -0.235, cam: [-7.4, 3.3, 10.4, -0.1, 1.6, 0, 37], light: 1.5, env: 1.1, lens: 0.05, gloss: 0.6 }),
  turncoat: () => ({ paper: 0x161817, build: still(models.turncoat, 0.95), w: 2000, h: 1250, shift: 0.215, cam: [-1.4, 3.6, 13, 0, 2.3, 0.6, 36], light: 1.6, env: 1.15, lens: 0.05, gloss: 0.7 }),
  trustgraph: () => ({ paper: 0x161817, build: still(models.trustgraph, 0.3), w: 2000, h: 1250, shift: 0.2, cam: [7.6, 4.6, 12, 0, 2.6, 0.3, 37], light: 1.5, env: 1.1, lens: 0.05, gloss: 0.7, spin: 0.9 }),
  hand: () => ({ paper: 0xdadad6, build: still(parts.forearm, 1), w: 1600, h: 1200, cam: [-2.4, 0.9, 5.4, 0.02, 1.95, 0, 17], bake: true, light: 1.5, env: 1.1, lens: 0.05, gloss: 0.6 }),
  robot: () => ({ paper: 0xdadad6, build: robot(), w: 1500, h: 1700, cam: [-2.2, 2.2, 17, -0.15, 3.72, 0, 27], bake: true, light: 1.7, env: 1.1, gloss: 0.7 }),
};

/** the closing sequence: starts on the eyes, pulls back round the robot while it raises a hand */
export const FRAMES = 72;
for (let i = 0; i < FRAMES; i++) {
  const k = i / (FRAMES - 1);
  const e = (a: number, b: number) => {
    const x = Math.max(0, Math.min(1, (k - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };
  const back = e(0, 0.82);
  const a = -0.95 + 0.82 * e(0, 0.9);
  const d = 3.6 * Math.pow(17 / 3.6, back);
  const y = 6.3 + (3.72 - 6.3) * back;
  shots[`turn-${String(i).padStart(2, "0")}`] = () => ({
    paper: 0xdadad6, build: robot(e(0.56, 0.97), -0.6 + 0.44 * e(0.1, 0.7)), w: 1600, h: 1000, shift: 0.2,
    cam: [Math.sin(a) * d, y + 0.25 - 1.7 * back, Math.cos(a) * d, -0.15 * back, y, 0, 27], bake: true, light: 1.7, env: 1.1, gloss: 0.7,
  });
}
