import * as THREE from "three";
import type { Pose } from "./robot";

/*
 * The robot's skeleton as it goes from lying folded inside the car to kneeling on its own feet. The joints are worked
 * out first and the limbs are hung between them, so nothing can come apart: the hull is what moves around the bones.
 */
type Side = 1 | -1;
export type LegsAndArms = Record<"thigh" | "shin" | "foot" | "upper" | "fore" | "hand", Pose>;
/** where a bone is, how it's turned, and how far it has filled out (thickness, length) */
export type Bone = { p: THREE.Vector3; q: THREE.Quaternion; w: number; l: number };
export type BoneName = "torso" | "pelvis" | `${"thigh" | "shin" | "foot" | "upper" | "fore" | "hand"}${Side}`;

const E = (p: number, a: number, b: number) => {
  const x = Math.max(0, Math.min(1, (p - a) / (b - a)));
  return x * x * x * (x * (x * 6 - 15) + 10);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const X = new THREE.Vector3(1, 0, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** a limb from joint a to joint b; its front turns with it, so it's as well defined lying down as standing */
const between = (a: THREE.Vector3, b: THREE.Vector3, twist: number) => {
  const y = a.clone().sub(b).normalize();
  const z = V(Math.sin(twist), 0, Math.cos(twist)).applyAxisAngle(X, Math.atan2(y.z, y.y));
  z.addScaledVector(y, -z.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z));
};

export function makeRig(pose: Record<number, LegsAndArms>) {
  const bones = {} as Record<BoneName, Bone>;
  const set = (n: BoneName, p: THREE.Vector3, q: THREE.Quaternion, w = 1, l = 1) => {
    const b = (bones[n] ??= { p: V(), q: new THREE.Quaternion(), w: 1, l: 1 });
    b.p.copy(p);
    b.q.copy(q);
    b.w = w;
    b.l = l;
  };
  const flat = new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2);

  const update = (p: number) => {
    const settle = E(p, 0.58, 0.72); // the last few centimetres, onto the exact standing pose
    const fill = E(p, 0.13, 0.42);
    const lie = (Math.PI / 2) * (1 - E(p, 0.26, 0.62));
    const hipsLie = (Math.PI / 2) * (1 - E(p, 0.22, 0.54));
    const qT = new THREE.Quaternion().setFromAxisAngle(X, lie);
    const qP = new THREE.Quaternion().setFromAxisAngle(X, hipsLie);
    const pelvis = V(0, mix(0.44, 2.95, E(p, 0.22, 0.62)), mix(0.22, 0, E(p, 0.3, 0.62)));
    const torso = pelvis.clone().add(V(0, mix(1.18, 1.6, E(p, 0.2, 0.5)), mix(0, -0.02, settle)).applyQuaternion(qT));
    set("pelvis", pelvis, qP, mix(0.3, 1, fill), mix(0.7, 1, fill));
    set("torso", torso, qT, mix(0.3, 1, fill), mix(0.6, 1, fill));

    for (const s of [1, -1] as Side[]) {
      const f = pose[s];
      const [knee1, ankle1, elbow1, wrist1] = [f.shin.p, f.foot.p, f.fore.p, f.hand.p];

      // legs: the feet walk in under the hips one after the other, and the knees follow from that
      const hip = pelvis.clone().add(V(mix(0.3, 0.5, fill) * s, -0.2, 0).applyQuaternion(qP));
      const [t0, t1] = s > 0 ? [0.27, 0.52] : [0.4, 0.66];
      const step = E(p, t0, t1);
      const ankle = V(mix(0.44 * s, ankle1.x, step), mix(0.36, ankle1.y, step) + Math.sin(step * Math.PI) * 0.34, mix(-1.98, ankle1.z, step));
      const [L1, L2] = [f.thigh.p.distanceTo(knee1), knee1.distanceTo(ankle1)];
      const reach = hip.distanceTo(ankle);
      // the legs run out on slides when they're asked for more than their length
      const stretch = Math.max(mix(0.93, 1, fill), (reach * 1.004) / (L1 + L2));
      const [a, b] = [L1 * stretch, L2 * stretch];
      const dir = ankle.clone().sub(hip).normalize();
      const along = (a * a - b * b + reach * reach) / (2 * reach);
      const pole = V(0.12 * s, 0.35, 1);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const knee = hip.clone().addScaledVector(dir, along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
      knee.lerp(knee1, settle);
      const w = mix(0.24, 1, fill);
      set(`thigh${s}`, hip, between(hip, knee, 0.1 * s).slerp(f.thigh.q, settle), w, hip.distanceTo(knee) / L1);
      set(`shin${s}`, knee, between(knee, ankle, 0.16 * s).slerp(f.shin.q, settle), w, knee.distanceTo(ankle) / L2);
      const heel = new THREE.Quaternion().copy(flat).slerp(f.foot.q, E(p, t0 + 0.04, t1));
      set(`foot${s}`, ankle, heel, mix(0.26, 1, fill), mix(0.26, 1, fill));

      // arms: along the doors to begin with; they swing wide as the chest comes up, then drop to the sides
      const shoulder = torso.clone().add(V(mix(0.56, 1.6, E(p, 0.17, 0.46)) * s, mix(0.3, 0.43, fill), -0.01).applyQuaternion(qT));
      const wide = Math.sin(E(p, 0.2, 0.7) * Math.PI);
      const down = E(p, 0.44, 0.7);
      const limb = (from: THREE.Vector3, to: THREE.Vector3, out: number, fwd: number) =>
        V(0, -1, 0).lerp(to.clone().sub(from).normalize(), down).add(V(out * wide * s, 0, fwd * wide)).normalize();
      const [A1, A2] = [f.upper.p.distanceTo(elbow1), elbow1.distanceTo(wrist1)];
      const k = mix(0.86, 1, fill);
      const elbow = shoulder.clone().addScaledVector(limb(f.upper.p, elbow1, 0.75, 0.1).applyQuaternion(qT), A1 * k);
      const wrist = elbow.clone().addScaledVector(limb(elbow1, wrist1, 0.25, 0.75).applyQuaternion(qT), A2 * k);
      set(`upper${s}`, shoulder, between(shoulder, elbow, 0.12 * s).slerp(f.upper.q, settle), w, k);
      set(`fore${s}`, elbow, between(elbow, wrist, -0.12 * s).slerp(f.fore.q, settle), w, k);
      const grip = V(0, -1, 0).applyQuaternion(bones[`fore${s}`].q).add(wrist);
      set(`hand${s}`, wrist, between(wrist, grip, -0.25 * s).slerp(f.hand.q, settle), mix(0.26, 1, fill), mix(0.26, 1, fill));
    }
  };
  update(0);
  return { bones, update };
}

/* ------------------------------------------------------------------ *
 *  things carried by a bone
 * ------------------------------------------------------------------ */
export type Stop = { t: number; p: THREE.Vector3; q: THREE.Quaternion; s: number; bulge?: THREE.Vector3; back?: boolean };

/** turns a place in the car, or on the finished robot, into a place on the bone that will carry it */
export const onto = (b: Bone, p: THREE.Vector3, q: THREE.Quaternion) => {
  const inv = b.q.clone().invert();
  return { p: p.clone().sub(b.p).applyQuaternion(inv), q: inv.multiply(q) };
};

const tmp = new THREE.Vector3();
export function ride(o: THREE.Object3D, b: Bone, stops: Stop[], p: number) {
  let i = 0;
  while (i < stops.length - 2 && p > stops[i + 1].t) i++;
  const [m, n] = [stops[i], stops[Math.min(i + 1, stops.length - 1)]];
  let k = m === n ? 1 : E(p, m.t, n.t);
  // the last stretch goes home with a snap
  if (n.back) k = k < 0.86 ? k * 0.98 : 0.8428 + (1 - 0.8428) * Math.pow((k - 0.86) / 0.14, 0.6);
  tmp.lerpVectors(m.p, n.p, k);
  if (n.bulge) tmp.addScaledVector(n.bulge, Math.sin(k * Math.PI));
  o.position.copy(tmp.applyQuaternion(b.q).add(b.p));
  o.quaternion.slerpQuaternions(m.q, n.q, k).premultiply(b.q);
  o.scale.setScalar(mix(m.s, n.s, k));
}

/** a piston between a bone and the panel it carries: a ball joint, a sleeve and a polished rod */
export function piston(sleeve: THREE.Material, rod: THREE.Material, r = 0.06) {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(geo, m);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  const outer = add(new THREE.CylinderGeometry(r, r * 1.08, 1, 16).translate(0, 0.5, 0), sleeve);
  const collar = add(new THREE.CylinderGeometry(r * 1.35, r * 1.35, 0.07, 16), rod);
  const inner = add(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 1, 12).translate(0, 0.5, 0), rod);
  const ball = add(new THREE.SphereGeometry(r * 1.3, 16, 12), sleeve);
  const d = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  /** `size` 0 to 1: how far it has come out of the hull */
  return {
    g,
    set(a: THREE.Vector3, b: THREE.Vector3, size: number) {
      g.visible = size > 0.02;
      if (!g.visible) return;
      const L = d.subVectors(b, a).length();
      g.position.copy(a);
      g.quaternion.setFromUnitVectors(up, d.divideScalar(L || 1));
      const sl = Math.min(L * 0.62, 0.9);
      outer.scale.set(size, sl, size);
      collar.position.y = sl;
      collar.scale.set(size, 1, size);
      inner.scale.set(size, L, size);
      ball.scale.setScalar(size);
    },
  };
}
