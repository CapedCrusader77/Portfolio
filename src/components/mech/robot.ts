import * as THREE from "three";
import { Asm, block, collar, gear, hose, loft, oct, plate, profile, rng, rod, turned, wrap, type P2, type P3 } from "./kit";
import { PUPIL } from "./optic";

/* ================================================================== *
 *  The robot, limb by limb. An original design.
 *
 *  Each limb hangs from its upper joint at the origin and runs down -y;
 *  +z is the front, +x the outer side. Built inside-out like the real
 *  thing: structural core, then joints and rams, then armour in layers.
 * ================================================================== */

export type MechMats = {
  /** body-colour armour */
  armour: THREE.Material;
  /** graphite secondary armour */
  trim: THREE.Material;
  /** structural castings */
  frame: THREE.Material;
  /** machined bright metal: rods, rings, fasteners */
  steel: THREE.Material;
  /** oily dark metal: sleeves, drums */
  dark: THREE.Material;
  rubber: THREE.Material;
  black: THREE.Material;
  glow: THREE.Material;
  eye: THREE.Material;
  core: THREE.Material;
};

const PI = Math.PI;
const FACE_Z: P3 = [PI / 2, 0, 0];
const AXIS_X: P3 = [0, 0, PI / 2];

/** V-keeled armour line, symmetrical about the limb's centre */
const keel = (w: number, zf: number, zb: number): P2[] => [
  [-w, zb],
  [-w * 0.88, zb + (zf - zb) * 0.55],
  [-w * 0.38, zf * 0.94],
  [0, zf],
  [w * 0.38, zf * 0.94],
  [w * 0.88, zb + (zf - zb) * 0.55],
  [w, zb],
];

/** pushes a plate's points around after modelling (raked edges, tapers), keeping faces crisp */
const warp = (g: THREE.BufferGeometry, fn: (v: THREE.Vector3) => void) => {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    fn(v.fromBufferAttribute(pos, i));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  // flat-shade per face, then keep it: these are all faceted plates
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const nor = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1).sub(a);
    c.fromBufferAttribute(pos, i + 2).sub(a);
    b.cross(c).normalize();
    for (let k = 0; k < 3; k++) nor.setXYZ(i + k, b.x, b.y, b.z);
  }
  return g;
};

export function robotParts(M: MechMats) {
  const boltGeo = turned(
    [
      [0, -0.014],
      [0.019, -0.014],
      [0.019, 0.006],
      [0.013, 0.013],
      [0, 0.013],
    ],
    6
  );
  const bolts = (a: Asm, pts: P3[], face: "x" | "y" | "z" = "z", s = 1) => {
    for (const p of pts) a.add(boltGeo, M.steel, p, face === "z" ? FACE_Z : face === "x" ? AXIS_X : [0, 0, 0], s);
  };

  /** pivot drum across x: dark barrel, toothed ring, machined end caps with a bolt circle */
  const drum = (a: Asm, p: P3, r: number, len: number) => {
    a.add(rod(r * 0.84, len, 26), M.dark, p, AXIS_X);
    a.add(gear(r * 0.97, 26, len * 0.14), M.steel, p, AXIS_X);
    for (const s of [-1, 1]) {
      const x = p[0] + (s * len) / 2;
      a.add(collar(r, r * 0.6, 0.075, 30, 0.014), M.steel, [x, p[1], p[2]], AXIS_X);
      a.add(collar(r * 0.62, r * 0.36, 0.05, 24), M.trim, [x + s * 0.012, p[1], p[2]], AXIS_X);
      a.add(rod(r * 0.3, 0.09, 6), M.steel, [x + s * 0.012, p[1], p[2]], AXIS_X);
      const ring: P3[] = [];
      for (let i = 0; i < 8; i++) {
        const t = (i / 8) * PI * 2;
        ring.push([x + s * 0.04, p[1] + Math.cos(t) * r * 0.8, p[2] + Math.sin(t) * r * 0.8]);
      }
      bolts(a, ring, "x", 0.8);
    }
  };

  /** hydraulic ram between two points: clevis, sleeve with bands, polished rod */
  const ram = (a: Asm, p: P3, q: P3, r = 0.05) => {
    const at = (t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    a.between((l) => rod(r, l, 16), M.dark, at(0.04), at(0.58));
    for (const t of [0.1, 0.34, 0.56]) a.between((l) => rod(r * 1.2, l, 16), M.steel, at(t - 0.018), at(t + 0.018));
    a.between((l) => rod(r * 0.54, l, 12), M.steel, at(0.5), at(0.98));
    for (const e of [p, q]) {
      a.add(rod(r * 0.95, r * 1.7, 14), M.dark, e, AXIS_X);
      a.add(rod(r * 0.42, r * 2.2, 6), M.steel, e, AXIS_X);
    }
  };

  /** fills a structural face with small believable hardware: valve blocks, conduits, unions */
  const machinery = (a: Asm, face: "z+" | "z-" | "x+" | "x-", at: number, u: P2, v: P2, n: number, seed: number) => {
    const r = rng(seed);
    const s = face[1] === "+" ? 1 : -1;
    const pos = (uu: number, vv: number, out: number): P3 => (face[0] === "z" ? [uu, vv, at + s * out] : [at + s * out, vv, uu]);
    for (let i = 0; i < n; i++) {
      const uu = u[0] + (u[1] - u[0]) * r();
      const vv = v[0] + (v[1] - v[0]) * r();
      const k = r();
      const mat = r() < 0.3 ? M.steel : r() < 0.5 ? M.trim : M.dark;
      if (k < 0.5) {
        const w = 0.05 + r() * 0.1;
        const h = 0.05 + r() * 0.13;
        const d = 0.05 + r() * 0.06;
        a.add(face[0] === "z" ? block(w, h, d, 0.012) : block(d, h, w, 0.012), mat, pos(uu, vv, d * 0.3));
        if (r() < 0.6) bolts(a, [pos(uu, vv, d * 0.8)], face[0] as "x" | "z", 0.8);
      } else if (k < 0.78) {
        a.add(rod(0.014 + r() * 0.016, 0.14 + r() * 0.26, 10), mat, pos(uu, vv, 0.03));
      } else {
        a.add(rod(0.03 + r() * 0.03, 0.07, 12), mat, pos(uu, vv, 0.02), face[0] === "z" ? FACE_Z : AXIS_X);
      }
    }
  };

  /** louvre slots cut into a front plate */
  const slots = (a: Asm, x: number, y: number, z: number, w: number, n: number, gap: number, r: P3 = [0, 0, 0]) => {
    for (let i = 0; i < n; i++) a.add(block(w, 0.02, 0.03, 0.005), M.black, [x, y - i * gap, z], r);
  };

  /* ---------------- legs ---------------- */
  const thigh = (sx: number) => {
    const a = new Asm(sx < 0);
    drum(a, [0, 0, 0], 0.22, 0.5);
    a.add(
      loft([
        { y: -1.04, ring: oct(0.32, 0.34, 0.06) },
        { y: -0.6, ring: oct(0.44, 0.46, 0.09) },
        { y: -0.14, ring: oct(0.34, 0.36, 0.07) },
      ]),
      M.frame
    );
    ram(a, [-0.12, -0.1, -0.29], [-0.12, -1.06, -0.24], 0.052);
    ram(a, [0.13, -0.1, -0.29], [0.13, -1.06, -0.24], 0.052);
    machinery(a, "z-", -0.21, [-0.05, 0.06], [-0.9, -0.25], 9, 11);
    machinery(a, "x-", -0.21, [-0.14, 0.12], [-0.92, -0.28], 14, 12);
    a.add(hose([[0.22, -0.02, -0.2], [0.36, -0.32, -0.34], [0.31, -0.78, -0.33], [0.2, -1.05, -0.2]], 0.034, true), M.rubber);
    a.add(hose([[-0.2, -0.04, -0.18], [-0.3, -0.4, -0.26], [-0.25, -0.8, -0.24], [-0.16, -1.02, -0.16]], 0.02), M.rubber);
    // lower quad plate, tucked under the upper one
    a.add(
      warp(
        loft(
          [
            { y: -0.98, ring: wrap([[-0.22, -0.02], [-0.24, 0.17], [-0.12, 0.3], [0.1, 0.32], [0.26, 0.19], [0.29, -0.12]], 0.045) },
            { y: -0.5, ring: wrap([[-0.27, -0.06], [-0.3, 0.17], [-0.16, 0.37], [0.12, 0.4], [0.34, 0.23], [0.39, -0.2]], 0.045) },
          ],
          0.014
        ),
        (v) => {
          if (v.y < -0.9) v.y += Math.abs(v.x) * 0.42;
        }
      ),
      M.trim
    );
    // upper quad plate: long and flat-fronted, with a chevron lower edge
    a.add(
      warp(
        loft(
          [
            { y: -0.74, ring: wrap([[-0.25, -0.04], [-0.27, 0.18], [-0.14, 0.38], [0.1, 0.4], [0.31, 0.23], [0.35, -0.2]], 0.05) },
            { y: -0.3, ring: wrap([[-0.29, -0.08], [-0.33, 0.2], [-0.17, 0.42], [0.12, 0.44], [0.38, 0.26], [0.43, -0.25]], 0.05) },
            { y: -0.02, ring: wrap([[-0.26, -0.06], [-0.29, 0.17], [-0.15, 0.36], [0.12, 0.39], [0.35, 0.22], [0.39, -0.22]], 0.05) },
          ],
          0.018
        ),
        (v) => {
          if (v.y < -0.68) v.y += (Math.abs(v.x) - 0.12) * 0.75;
          if (v.y > -0.08) v.y += v.x * 0.3;
        }
      ),
      M.armour
    );
    // raised centre plate
    a.add(plate([[-0.085, 0.24], [0.085, 0.24], [0.115, 0.14], [0.06, -0.3], [-0.06, -0.3], [-0.115, 0.14]], 0.05), M.trim, [-0.02, -0.36, 0.415], [0.04, 0.06, 0]);
    slots(a, -0.02, -0.26, 0.438, 0.11, 4, 0.045);
    a.add(block(0.05, 0.14, 0.03, 0.01), M.steel, [-0.02, -0.53, 0.43], [0.04, 0.06, 0]);
    bolts(a, [[-0.19, -0.16, 0.345], [0.17, -0.14, 0.37], [0.27, -0.44, 0.315]]);
    bolts(a, [[-0.2, -0.86, 0.265], [0.17, -0.9, 0.285], [0.2, -0.76, 0.33]], "z", 0.9);
    // outer armour on a rear hinge
    const f = a.flap([0.47, -0.4, -0.28], 1, 1.3, 0.012);
    f.add(profile([[-0.26, 0.2], [-0.12, 0.3], [0.14, 0.25], [0.22, 0.05], [0.14, -0.3], [-0.06, -0.4], [-0.26, -0.24]], 0.06, 0.018), M.armour, [0.49, -0.42, 0], [0, 0, 0.05]);
    for (let i = 0; i < 3; i++) f.add(profile([[-0.12, 0.018], [0.1, 0.018], [0.08, -0.018], [-0.14, -0.018]], 0.03, 0.006), M.black, [0.512, -0.36 - i * 0.075, 0], [0, 0, 0.05]);
    bolts(f, [[0.525, -0.22, -0.18], [0.515, -0.6, -0.18], [0.525, -0.24, 0.1]], "x");
    a.add(rod(0.026, 0.5, 12), M.steel, [0.45, -0.42, -0.28]);
    return a.build();
  };

  const shin = (sx: number) => {
    const a = new Asm(sx < 0);
    drum(a, [0, 0, 0], 0.2, 0.56);
    a.add(
      loft([
        { y: -1.02, ring: oct(0.24, 0.28, 0.05) },
        { y: -0.5, ring: oct(0.36, 0.36, 0.08) },
        { y: -0.12, ring: oct(0.3, 0.32, 0.06) },
      ]),
      M.frame
    );
    for (const x of [-0.1, 0.1]) ram(a, [x, -0.06, 0.19], [x, -1.0, 0.13], 0.036);
    machinery(a, "x-", -0.17, [-0.14, 0.12], [-0.9, -0.2], 12, 21);
    machinery(a, "x+", 0.17, [-0.14, 0.12], [-0.9, -0.2], 8, 22);
    // graphite under-shell, straight-sided and narrowing to the ankle
    a.add(
      warp(
        loft(
          [
            { y: -1.0, ring: wrap(keel(0.22, 0.24, -0.04), 0.04) },
            { y: -0.44, ring: wrap(keel(0.33, 0.33, -0.06), 0.04) },
            { y: -0.2, ring: wrap(keel(0.28, 0.29, -0.02), 0.04) },
          ],
          0.014
        ),
        (v) => {
          if (v.y > -0.26) v.y -= (0.3 - Math.abs(v.x)) * 0.25;
        }
      ),
      M.trim
    );
    // body-colour greave: one long blade with a sharp shin line
    a.add(
      warp(
        loft(
          [
            { y: -1.0, ring: wrap([[-0.15, 0.17], [-0.12, 0.27], [0, 0.33], [0.12, 0.27], [0.15, 0.17]], 0.045) },
            { y: -0.42, ring: wrap([[-0.27, 0.13], [-0.2, 0.32], [0, 0.43], [0.2, 0.32], [0.27, 0.13]], 0.045) },
            { y: -0.18, ring: wrap([[-0.24, 0.15], [-0.18, 0.31], [0, 0.4], [0.18, 0.31], [0.24, 0.15]], 0.045) },
          ],
          0.018
        ),
        (v) => {
          if (v.y < -0.95) v.y += Math.abs(v.x) * 0.5;
          if (v.y > -0.24) v.y += (Math.abs(v.x) - 0.16) * 0.55;
        }
      ),
      M.armour
    );
    // side vents and status lights
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) a.add(block(0.02, 0.022, 0.12, 0.005), M.black, [(0.318 - i * 0.012) * s, -0.5 - i * 0.055, 0.04], [0, 0.12 * s, 0]);
      a.add(block(0.014, 0.17, 0.02, 0.004), M.glow, [(0.262 - 0.0) * s, -0.78, 0.13], [0, 0.4 * s, -0.12 * s]);
      bolts(a, [[0.13 * s, -0.34, 0.375], [0.105 * s, -0.8, 0.325]], "z", 0.9);
    }
    // inner calf plate over the folded bodywork
    a.add(profile([[-0.12, -0.16], [-0.46, -0.2], [-0.6, -0.36], [-0.56, -0.86], [-0.3, -1.0], [-0.1, -0.86]], 0.06, 0.02), M.trim, [-0.21, 0, 0]);
    for (let i = 0; i < 5; i++) a.add(profile([[-0.22, 0.014], [-0.46, 0.014], [-0.48, -0.014], [-0.24, -0.014]], 0.03, 0.005), M.black, [-0.232, -0.44 - i * 0.07, 0]);
    bolts(a, [[-0.245, -0.28, -0.2], [-0.245, -0.32, -0.5], [-0.245, -0.84, -0.48], [-0.245, -0.88, -0.2]], "x");
    a.add(hose([[-0.1, -0.06, -0.18], [-0.27, -0.2, -0.14], [-0.27, -0.6, -0.08], [-0.16, -0.98, -0.06]], 0.026, true), M.rubber);
    // knee guard: a pointed shield standing proud of the joint, hinged at its top edge
    const k = a.flap([0, 0.2, 0.22], 0, -0.9, 0.004);
    k.add(
      warp(
        loft(
          [
            { y: -0.2, ring: wrap([[-0.13, 0.27], [-0.09, 0.36], [0, 0.42], [0.09, 0.36], [0.13, 0.27]], 0.05) },
            { y: 0.1, ring: wrap([[-0.235, 0.17], [-0.17, 0.33], [0, 0.42], [0.17, 0.33], [0.235, 0.17]], 0.05) },
            { y: 0.24, ring: wrap([[-0.17, 0.16], [-0.12, 0.27], [0, 0.34], [0.12, 0.27], [0.17, 0.16]], 0.05) },
          ],
          0.018
        ),
        (v) => {
          if (v.y > 0.18) v.y += (0.1 - Math.abs(v.x)) * 0.7;
          if (v.y < -0.14) v.y -= (0.1 - Math.abs(v.x)) * 0.6;
        }
      ),
      M.armour
    );
    k.add(block(0.045, 0.2, 0.05, 0.014), M.steel, [0, 0.03, 0.42]);
    bolts(k, [[0.13, 0.1, 0.36], [-0.13, 0.1, 0.36]]);
    for (const s of [-1, 1]) a.add(profile([[-0.12, 0.12], [0.1, 0.16], [0.2, 0.04], [0.14, -0.14], [-0.1, -0.12]], 0.05), M.trim, [0.24 * s, 0, 0.03]);
    // ankle collar
    a.add(collar(0.19, 0.1, 0.07), M.steel, [0, -1.03, 0]);
    a.add(collar(0.165, 0.1, 0.07), M.dark, [0, -1.09, 0]);
    return a.build();
  };

  const foot = (sx: number) => {
    const a = new Asm(sx < 0);
    // origin at the ankle, sole half a metre below
    drum(a, [0, 0, 0], 0.15, 0.42);
    const splay = (v: THREE.Vector3) => {
      v.x *= 1 + THREE.MathUtils.clamp(v.z, -0.6, 1) * 0.22;
    };
    a.add(warp(profile([[-0.5, -0.45], [-0.5, -0.24], [-0.2, -0.08], [0.14, -0.1], [0.52, -0.28], [0.8, -0.36], [0.8, -0.45]], 0.48, 0.02), splay), M.frame);
    for (const s of [-1, 1]) {
      a.add(profile([[-0.17, 0.1], [0.05, 0.14], [0.15, 0], [0.2, -0.26], [-0.24, -0.26]], 0.07), M.trim, [0.25 * s, 0, 0]);
      ram(a, [0.15 * s, -0.02, -0.2], [0.15 * s, -0.33, -0.56], 0.036);
      // side guards
      a.add(profile([[-0.44, -0.22], [-0.1, -0.16], [0.3, -0.24], [0.44, -0.38], [0.36, -0.46], [-0.44, -0.46]], 0.07, 0.018), s > 0 ? M.armour : M.trim, [0.32 * s, 0, 0], [0, 0.11 * s, 0]);
      bolts(a, [[0.36 * s, -0.33, -0.3], [0.375 * s, -0.33, 0.04]], "x");
      // heel spurs
      a.add(profile([[-0.42, -0.2], [-0.66, -0.26], [-0.8, -0.42], [-0.78, -0.49], [-0.42, -0.49]], 0.15, 0.02), M.steel, [0.13 * s, 0, 0]);
    }
    // instep: two overlapping plates stepping down to the toes
    a.add(warp(profile([[0.06, 0.06], [0.16, 0.05], [0.44, -0.15], [0.44, -0.24], [0.1, -0.1]], 0.4, 0.018), splay), M.armour);
    a.add(warp(profile([[0.34, -0.1], [0.42, -0.11], [0.66, -0.25], [0.66, -0.34], [0.36, -0.22]], 0.46, 0.018), splay), M.trim);
    a.add(profile([[0.14, 0.1], [0.24, 0.05], [0.48, -0.13], [0.44, -0.17], [0.16, 0.02]], 0.1), M.steel);
    // split toe cap, each half on its own hinge
    for (const [x, w, len, yaw, dl] of [
      [-0.155, 0.29, 0.9, -0.02, 0.055],
      [0.155, 0.29, 0.86, 0.08, 0.062],
    ]) {
      const t = a.flap([x, -0.24, 0.5], 0, -0.95, dl);
      t.add(warp(profile([[0.46, -0.21], [0.6, -0.225], [len - 0.06, -0.33], [len, -0.4], [len, -0.49], [0.46, -0.49]], w, 0.022), (v) => {
        v.x *= 1 - Math.max(0, v.z - 0.62) * 0.35;
      }), M.armour, [x, 0, 0], [0, yaw, 0]);
      t.add(profile([[0.52, -0.185], [0.62, -0.2], [len - 0.13, -0.29], [len - 0.15, -0.33], [0.52, -0.26]], w * 0.36), M.trim, [x, 0, 0], [0, yaw, 0]);
      bolts(t, [[x - w * 0.32, -0.222, 0.58], [x + w * 0.32, -0.222, 0.58]], "y", 0.9);
    }
    // tread
    for (let i = 0; i < 7; i++) a.add(block(0.56 + i * 0.012, 0.05, 0.12, 0.012), M.rubber, [0, -0.475, -0.42 + i * 0.17]);
    return a.build();
  };

  /* ---------------- pelvis ---------------- */
  const pelvis = () => {
    const a = new Asm();
    a.add(
      loft([
        { y: -0.34, ring: oct(0.42, 0.4, 0.1) },
        { y: -0.1, ring: oct(0.8, 0.56, 0.14) },
        { y: 0.2, ring: oct(0.86, 0.6, 0.16) },
      ]),
      M.frame
    );
    // belt
    a.add(
      loft([
        { y: 0.12, ring: oct(1.0, 0.72, 0.2) },
        { y: 0.27, ring: oct(0.92, 0.66, 0.2) },
      ]),
      M.trim
    );
    a.add(collar(0.4, 0.26, 0.09, 36, 0.016), M.steel, [0, 0.31, 0]);
    for (const s of [-1, 1]) {
      // hip housings
      a.add(collar(0.27, 0.16, 0.16, 32, 0.02), M.steel, [0.36 * s, -0.2, 0], AXIS_X);
      a.add(rod(0.2, 0.5, 24), M.dark, [0.34 * s, -0.2, 0], AXIS_X);
      ram(a, [0.2 * s, 0.12, -0.32], [0.46 * s, -0.36, -0.22], 0.04);
      a.add(hose([[0.24 * s, 0.24, 0.26], [0.42 * s, 0.1, 0.4], [0.5 * s, -0.12, 0.3]], 0.026, true), M.rubber);
    }
    machinery(a, "z-", -0.29, [-0.34, 0.34], [-0.2, 0.12], 16, 31);
    // front keel in three layers
    a.add(
      loft([
        { y: -0.46, ring: wrap(keel(0.08, 0.32, 0.2), 0.06) },
        { y: -0.16, ring: wrap(keel(0.2, 0.44, 0.24), 0.06) },
        { y: 0.2, ring: wrap(keel(0.3, 0.42, 0.24), 0.06) },
      ], 0.02),
      M.armour
    );
    a.add(plate([[-0.13, 0.15], [0.13, 0.15], [0.16, 0.05], [0.05, -0.17], [-0.05, -0.17], [-0.16, 0.05]], 0.06), M.trim, [0, 0.04, 0.445], [-0.04, 0, 0]);
    a.add(plate([[-0.06, 0.05], [0.06, 0.05], [0.08, 0], [0, -0.09], [-0.08, 0]], 0.04), M.steel, [0, 0.07, 0.48]);
    bolts(a, [[-0.11, 0.15, 0.47], [0.11, 0.15, 0.47], [0, -0.1, 0.475]]);
    for (const s of [-1, 1]) {
      // front tassets, hinged from the belt
      const t = a.flap([0.4 * s, 0.16, 0.34], 0, -0.7, 0.008);
      t.add(plate([[-0.15, 0.17], [0.17, 0.14], [0.2, -0.06], [0.08, -0.27], [-0.09, -0.24], [-0.17, -0.02]].map(([x, y]) => [x * s, y] as P2), 0.07, 0.018), M.armour, [0.42 * s, -0.02, 0.4], [-0.18, 0.34 * s, 0]);
      t.add(block(0.2, 0.022, 0.02, 0.005), M.black, [0.445 * s, -0.09, 0.425], [-0.18, 0.34 * s, 0.05 * s]);
      bolts(t, [[0.33 * s, 0.09, 0.455], [0.54 * s, 0.07, 0.385]]);
      // hip guards, flared off the side
      const h = a.flap([0.72 * s, 0.24, 0], 2, 0.9 * s, 0.01);
      h.add(profile([[-0.3, 0.12], [-0.14, 0.24], [0.16, 0.22], [0.3, 0.06], [0.2, -0.26], [-0.02, -0.38], [-0.24, -0.22]], 0.08, 0.02), M.armour, [0.82 * s, 0.02, 0], [0, 0, 0.2 * s]);
      h.add(profile([[-0.24, 0.1], [0.22, 0.12], [0.24, 0.07], [-0.26, 0.04]], 0.05, 0.012), M.trim, [0.852 * s, 0.02, 0], [0, 0, 0.2 * s]);
      bolts(h, [[0.855 * s, 0.14, -0.14], [0.86 * s, 0.13, 0.16], [0.91 * s, -0.18, -0.12]], "x");
      a.add(rod(0.03, 0.42, 12), M.steel, [0.66 * s, 0.22, 0], FACE_Z);
      // seat plates
      a.add(plate([[-0.18, 0.16], [0.2, 0.14], [0.16, -0.12], [-0.06, -0.24], [-0.18, -0.1]].map(([x, y]) => [x * s, y] as P2), 0.07), M.trim, [0.24 * s, -0.02, -0.38], [0.2, 0, 0]);
    }
    return a.build();
  };

  /* ---------------- torso ---------------- */
  const torso = () => {
    const a = new Asm();
    // exposed waist: stacked vertebrae, rams and hoses, segmented abdominal plates in front
    a.add(rod(0.19, 0.9, 20), M.dark, [0, -1.02, -0.02]);
    for (let i = 0; i < 7; i++) a.add(rod(0.27 - Math.abs(i - 3) * 0.012, 0.062, 28, 0.014), i % 2 ? M.steel : M.dark, [0, -1.3 + i * 0.094, -0.02]);
    for (const [y, w, z] of [
      [-0.78, 1.18, 0.33],
      [-0.98, 1.0, 0.3],
      [-1.16, 0.86, 0.28],
    ]) {
      a.pair(plate(([[0.014, 0.085], [0.19, 0.1], [0.235, 0.02], [0.19, -0.085], [0.03, -0.1]] as P2[]).map(([x, q]) => [x * w, q]), 0.08, 0.018), M.trim, [0, y, z], [-0.06, 0.32, 0]);
      a.pair(plate(([[0.05, 0.03], [0.15, 0.04], [0.17, 0], [0.14, -0.035], [0.06, -0.04]] as P2[]).map(([x, q]) => [x * w, q]), 0.03, 0.008), M.steel, [0, y, z + 0.045], [-0.06, 0.32, 0]);
    }
    for (const s of [-1, 1]) {
      ram(a, [0.36 * s, -1.3, 0.06], [0.52 * s, -0.55, 0.1], 0.05);
      ram(a, [0.3 * s, -1.3, -0.2], [0.5 * s, -0.55, -0.24], 0.05);
      a.add(hose([[0.22 * s, -1.3, 0.16], [0.4 * s, -1.05, 0.22], [0.42 * s, -0.8, 0.2], [0.3 * s, -0.55, 0.14]], 0.034, true), M.rubber);
      a.add(hose([[0.26 * s, -1.28, -0.12], [0.46 * s, -0.98, -0.1], [0.56 * s, -0.6, -0.08]], 0.026), M.rubber);
    }
    // rib cage casting
    a.add(
      loft(
        [
          { y: -0.68, ring: oct(0.78, 0.6, 0.16) },
          { y: -0.3, ring: oct(1.3, 0.82, 0.22) },
          { y: 0.4, ring: oct(1.74, 0.84, 0.24) },
          { y: 0.76, ring: oct(1.1, 0.62, 0.2) },
        ],
        0.03
      ),
      M.frame
    );
    machinery(a, "z-", -0.42, [-0.7, 0.7], [-0.4, 0.5], 40, 41);
    machinery(a, "z+", 0.3, [-0.42, 0.42], [-0.62, -0.3], 12, 42);
    for (const s of [-1, 1]) {
      // rib armour: overlapping slats closing toward the waist
      for (let i = 0; i < 4; i++) {
        const w = 0.66 - i * 0.115;
        a.add(
          plate([[0.05, 0.05], [w * 0.8, 0.14], [w, 0.07], [w * 0.9, -0.06], [w * 0.5, -0.1], [0.05, -0.12]].map(([x, y]) => [x * s, y] as P2), 0.085, 0.02),
          i % 2 ? M.trim : M.armour,
          [0, -0.27 - i * 0.135, 0.5 - i * 0.05],
          [0.22, 0.34 * s, 0]
        );
        bolts(a, [[w * 0.72 * s, -0.225 - i * 0.135, 0.565 - i * 0.05 - w * 0.25]], "z", 0.9);
      }
      // flank plates, stacked like fish scales
      for (let i = 0; i < 3; i++)
        a.add(profile([[-0.3, 0.1], [0.26, 0.13], [0.34, 0.02], [0.24, -0.11], [-0.28, -0.09]], 0.07, 0.016), i === 1 ? M.armour : M.trim, [(0.84 - i * 0.11) * s, 0.06 - i * 0.2, -0.02], [0, 0, (-0.12 - i * 0.12) * s]);
      // shoulder socket and drive shaft
      a.add(collar(0.36, 0.22, 0.16, 36, 0.022), M.steel, [0.98 * s, 0.43, -0.03], AXIS_X);
      a.add(rod(0.235, 0.62, 28), M.dark, [1.2 * s, 0.43, -0.03], AXIS_X);
      a.add(collar(0.28, 0.2, 0.07, 30), M.trim, [1.16 * s, 0.43, -0.03], AXIS_X);
      const ring: P3[] = [];
      for (let i = 0; i < 10; i++) ring.push([1.065 * s, 0.43 + Math.cos((i / 10) * PI * 2) * 0.3, -0.03 + Math.sin((i / 10) * PI * 2) * 0.3]);
      bolts(a, ring, "x");
      // collar armour sweeping up to the neck
      a.add(plate([[0.15, 0.1], [0.5, 0.16], [0.98, 0.02], [0.92, -0.18], [0.44, -0.24], [0.15, -0.16]].map(([x, y]) => [x * s, y] as P2), 0.09, 0.022), M.armour, [0, 0.8, 0.22], [-0.95, 0, -0.14 * s]);
      a.add(plate([[0.24, 0.05], [0.5, 0.09], [0.82, 0], [0.78, -0.1], [0.44, -0.15], [0.24, -0.1]].map(([x, y]) => [x * s, y] as P2), 0.05), M.trim, [0, 0.845, 0.25], [-0.95, 0, -0.14 * s]);
      ram(a, [0.2 * s, 1.0, -0.14], [0.82 * s, 0.62, -0.2], 0.05);
      a.add(hose([[0.14 * s, 1.02, 0.05], [0.3 * s, 0.98, 0.04], [0.42 * s, 0.8, -0.05]], 0.03, true), M.rubber);
    }
    // sternum housing between the chest halves, carrying the power core
    a.add(
      loft(
        [
          { y: -0.3, ring: wrap(keel(0.09, 0.66, 0.4), 0.07) },
          { y: 0.05, ring: wrap(keel(0.17, 0.82, 0.4), 0.07) },
          { y: 0.5, ring: wrap(keel(0.17, 0.82, 0.4), 0.07) },
          { y: 0.78, ring: wrap(keel(0.12, 0.6, 0.36), 0.07) },
        ],
        0.02
      ),
      M.trim
    );
    a.add(rod(0.19, 0.12, 6, 0.018), M.dark, [0, 0.26, 0.82], FACE_Z);
    a.add(collar(0.155, 0.105, 0.08, 32, 0.012), M.steel, [0, 0.26, 0.87], FACE_Z);
    a.add(rod(0.1, 0.04, 28), M.core, [0, 0.26, 0.868], FACE_Z);
    for (let i = 0; i < 3; i++) a.add(block(0.02, 0.21, 0.02, 0.005), M.dark, [0, 0.26, 0.9], [0, 0, (i / 3) * PI]);
    const hex: P3[] = [];
    for (let i = 0; i < 6; i++) hex.push([Math.cos((i / 6) * PI * 2) * 0.168, 0.26 + Math.sin((i / 6) * PI * 2) * 0.168, 0.885]);
    bolts(a, hex, "z", 0.8);
    a.add(plate([[-0.06, 0.12], [0.06, 0.12], [0.07, 0], [0, -0.16], [-0.07, 0]], 0.05), M.steel, [0, -0.1, 0.76], [0.35, 0, 0]);
    // neck ring
    a.add(collar(0.29, 0.17, 0.12, 32, 0.02), M.steel, [0, 0.86, 0]);
    a.add(collar(0.24, 0.15, 0.1, 32), M.dark, [0, 0.95, 0]);
    // spine
    for (let i = 0; i < 6; i++) a.add(profile([[0.1, 0.07], [-0.08, 0.05], [-0.14, -0.05], [0.1, -0.07]], 0.2 - i * 0.012), i % 2 ? M.steel : M.trim, [0, 0.66 - i * 0.18, -0.46]);
    return a.build();
  };

  /* ---------------- arms ---------------- */
  const upperArm = (sx: number) => {
    const a = new Asm(sx < 0);
    drum(a, [0, 0, 0], 0.27, 0.5);
    a.add(
      loft([
        { y: -1.0, ring: oct(0.25, 0.28, 0.05) },
        { y: -0.55, ring: oct(0.36, 0.38, 0.08) },
        { y: -0.14, ring: oct(0.32, 0.34, 0.07) },
      ]),
      M.frame
    );
    ram(a, [0.02, -0.12, -0.27], [0.02, -0.98, -0.21], 0.055);
    machinery(a, "x-", -0.17, [-0.12, 0.12], [-0.88, -0.3], 12, 51);
    a.add(hose([[-0.14, -0.1, 0.2], [-0.27, -0.42, 0.2], [-0.24, -0.78, 0.14], [-0.14, -1.0, 0.1]], 0.03, true), M.rubber);
    // deltoid shell on the outer side
    a.add(
      warp(
        loft(
          [
            { y: -0.56, ring: wrap([[-0.1, 0.28], [0.1, 0.32], [0.29, 0.19], [0.33, -0.05], [0.23, -0.27], [0.02, -0.31]], 0.05) },
            { y: -0.22, ring: wrap([[-0.14, 0.33], [0.12, 0.38], [0.36, 0.22], [0.41, -0.06], [0.28, -0.33], [0.02, -0.37]], 0.05) },
            { y: 0.1, ring: wrap([[-0.1, 0.28], [0.1, 0.32], [0.3, 0.19], [0.34, -0.05], [0.23, -0.27], [0.02, -0.31]], 0.05) },
          ],
          0.02
        ),
        (v) => {
          if (v.y < -0.5) v.y -= v.x * 0.35;
        }
      ),
      M.trim
    );
    // biceps plate
    a.add(
      warp(
        loft(
          [
            { y: -0.93, ring: wrap([[-0.19, 0.04], [-0.17, 0.2], [-0.04, 0.27], [0.11, 0.25], [0.23, 0.12], [0.25, -0.1]], 0.045) },
            { y: -0.66, ring: wrap([[-0.23, 0.04], [-0.21, 0.25], [-0.05, 0.33], [0.13, 0.31], [0.28, 0.15], [0.3, -0.12]], 0.045) },
            { y: -0.42, ring: wrap([[-0.2, 0.04], [-0.18, 0.23], [-0.04, 0.3], [0.12, 0.28], [0.25, 0.14], [0.27, -0.1]], 0.045) },
          ],
          0.016
        ),
        (v) => {
          if (v.y < -0.88) v.y += Math.abs(v.x) * 0.4;
        }
      ),
      M.armour
    );
    a.add(plate([[-0.06, 0.1], [0.06, 0.1], [0.075, 0.03], [0.04, -0.12], [-0.04, -0.12], [-0.075, 0.03]], 0.045), M.steel, [0.02, -0.66, 0.33], [0, 0.05, 0]);
    bolts(a, [[-0.13, -0.56, 0.275], [0.17, -0.56, 0.27], [0.02, -0.84, 0.29]], "z", 0.9);
    // shoulder cap under the car's front corner
    const f = a.flap([0.05, 0.26, -0.3], 0, -1.1, 0.01);
    f.add(
      loft(
        [
          { y: 0.12, ring: oct(0.74, 0.78, 0.2, 0.06) },
          { y: 0.24, ring: oct(0.66, 0.7, 0.2, 0.06) },
          { y: 0.34, ring: oct(0.42, 0.46, 0.14, 0.06) },
        ],
        0.02
      ),
      M.trim
    );
    bolts(f, [[0.44, 0.18, 0.18], [0.44, 0.18, -0.18]], "x");
    return a.build();
  };

  const forearm = (sx: number) => {
    const a = new Asm(sx < 0);
    drum(a, [0, 0, 0], 0.2, 0.52);
    a.add(
      loft([
        { y: -1.02, ring: oct(0.28, 0.32, 0.06) },
        { y: -0.4, ring: oct(0.4, 0.46, 0.09) },
        { y: -0.12, ring: oct(0.3, 0.34, 0.06) },
      ]),
      M.frame
    );
    ram(a, [-0.21, -0.16, 0.1], [-0.17, -1.02, 0.07], 0.044);
    ram(a, [-0.21, -0.16, -0.1], [-0.17, -1.02, -0.07], 0.044);
    machinery(a, "x-", -0.2, [-0.05, 0.05], [-0.9, -0.3], 9, 61);
    machinery(a, "z-", -0.22, [-0.12, 0.1], [-0.9, -0.3], 12, 62);
    a.add(hose([[-0.06, -0.06, -0.2], [-0.1, -0.35, -0.34], [-0.06, -0.8, -0.3], [-0.02, -1.04, -0.14]], 0.034, true), M.rubber);
    // graphite inner gauntlet
    a.add(
      loft(
        [
          { y: -1.0, ring: wrap([[-0.2, -0.05], [-0.21, 0.14], [-0.1, 0.24], [0.08, 0.26], [0.22, 0.15], [0.24, -0.08]], 0.04) },
          { y: -0.6, ring: wrap([[-0.27, -0.02], [-0.28, 0.19], [-0.14, 0.33], [0.1, 0.35], [0.3, 0.2], [0.33, -0.12]], 0.04) },
          { y: -0.16, ring: wrap([[-0.24, 0], [-0.25, 0.18], [-0.12, 0.3], [0.1, 0.32], [0.28, 0.18], [0.3, -0.1]], 0.04) },
        ],
        0.014
      ),
      M.trim
    );
    // heavy outer bracer
    a.add(
      warp(
        loft(
          [
            { y: -0.96, ring: wrap([[-0.06, 0.29], [0.1, 0.31], [0.26, 0.2], [0.31, 0], [0.26, -0.2], [0.1, -0.27]], 0.055) },
            { y: -0.66, ring: wrap([[-0.1, 0.38], [0.12, 0.41], [0.35, 0.26], [0.42, 0], [0.35, -0.26], [0.12, -0.36]], 0.055) },
            { y: -0.26, ring: wrap([[-0.1, 0.39], [0.12, 0.43], [0.37, 0.27], [0.44, 0], [0.37, -0.28], [0.12, -0.38]], 0.055) },
            { y: 0.1, ring: wrap([[-0.02, 0.28], [0.12, 0.3], [0.28, 0.19], [0.33, 0], [0.28, -0.2], [0.12, -0.26]], 0.055) },
          ],
          0.02
        ),
        (v) => {
          if (v.y < -0.9) v.y -= (v.x - 0.1) * 0.3;
          if (v.y > 0.05) v.y += (v.x - 0.1) * 0.35;
        }
      ),
      M.armour
    );
    // front rail with a slim status light
    a.add(plate([[-0.075, 0.3], [0.075, 0.3], [0.11, 0.2], [0.085, -0.3], [-0.085, -0.3], [-0.11, 0.2]], 0.07, 0.018), M.trim, [0.03, -0.46, 0.43], [0, 0.1, 0]);
    a.add(block(0.018, 0.26, 0.03, 0.005), M.glow, [0.035, -0.44, 0.462], [0, 0.1, 0]);
    bolts(a, [[0.03, -0.22, 0.468], [0.03, -0.7, 0.468]]);
    // struts that carry the door shield
    for (const y of [-0.24, -0.66]) {
      a.add(rod(0.075, 0.05, 6), M.steel, [0.42, y, 0], AXIS_X);
      a.add(rod(0.036, 0.2, 14), M.dark, [0.47, y, 0], AXIS_X);
    }
    // elbow spur
    a.add(profile([[-0.16, 0.12], [-0.34, 0.34], [-0.46, 0.2], [-0.4, -0.2], [-0.24, -0.32]], 0.12, 0.022), M.steel, [0.12, 0, 0]);
    // wrist
    a.add(collar(0.2, 0.11, 0.08, 30, 0.014), M.steel, [0, -1.05, 0]);
    a.add(gear(0.16, 20, 0.05), M.dark, [0, -1.11, 0]);
    return a.build();
  };

  /** relaxed, half-closed hand: four three-link fingers and an opposed thumb. Palm faces inward (-x). `bare` leaves the fingers off */
  const hand = (sx: number, bare = false) => {
    const a = new Asm(sx < 0);
    a.add(rod(0.12, 0.12, 20), M.dark, [0, 0, 0]);
    a.add(
      loft([
        { y: -0.42, ring: oct(0.17, 0.42, 0.04) },
        { y: -0.24, ring: oct(0.2, 0.42, 0.05) },
        { y: -0.06, ring: oct(0.18, 0.28, 0.05) },
      ]),
      M.frame
    );
    // back-of-hand armour and knuckle guard
    a.add(profile([[-0.13, 0.15], [0.13, 0.15], [0.2, 0.02], [0.18, -0.12], [-0.18, -0.12], [-0.2, 0.02]], 0.06, 0.016), M.armour, [0.115, -0.24, 0], [0, 0, 0.03]);
    a.add(profile([[-0.07, 0.08], [0.07, 0.08], [0.1, -0.02], [-0.1, -0.02]], 0.04), M.steel, [0.15, -0.2, 0]);
    if (bare) return a.build();
    const finger = (base: P3, lens: number[], curls: number[], w: number, twist = 0) => {
      let [x, y] = [base[0], base[1]];
      let ang = 0;
      const tw = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, twist, 0));
      const spin = (vx: number, vy: number): P3 => {
        const v = new THREE.Vector3(vx - base[0], vy - base[1], 0).applyQuaternion(tw);
        return [base[0] + v.x, base[1] + v.y, base[2] + v.z];
      };
      lens.forEach((l, i) => {
        ang += curls[i];
        const q = tw.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -ang)));
        a.add(rod(w * 0.56, w * 1.08, 14, 0.008), M.steel, spin(x, y), tw.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2, 0, 0))));
        const dx = -Math.sin(ang);
        const dy = -Math.cos(ang);
        const k = 1 - i * 0.1;
        a.add(block(w * 1.02 * k, l * 0.82, w * 0.92 * k, 0.014), M.dark, spin(x + dx * l * 0.5, y + dy * l * 0.5), q);
        // armour on the back of each link
        a.add(block(w * 0.36, l * 0.66, w * 0.96 * k, 0.012), i === 0 ? M.trim : M.steel, spin(x + dx * l * 0.5 - dy * w * 0.48 * k, y + dy * l * 0.5 + dx * w * 0.48 * k), q);
        x += dx * l;
        y += dy * l;
      });
    };
    const spread = [-0.155, -0.052, 0.052, 0.155];
    spread.forEach((z, i) => finger([0.03, -0.43, z], [0.17 + (i === 1 || i === 2 ? 0.02 : 0), 0.13, 0.11], [0.3 + (3 - i) * 0.06, 0.62, 0.5], 0.088));
    finger([-0.05, -0.16, 0.2], [0.15, 0.13], [0.55, 0.45], 0.092, -0.95);
    return a.build();
  };

  /* ---------------- head ---------------- */
  const head = () => {
    const a = new Asm();
    // neck: gimbal, four rams, hoses
    a.add(rod(0.13, 0.5, 20), M.dark, [0, -0.52, -0.05]);
    for (let i = 0; i < 4; i++) a.add(collar(0.17, 0.12, 0.045, 26), i % 2 ? M.dark : M.steel, [0, -0.66 + i * 0.085, -0.05]);
    for (const s of [-1, 1]) {
      ram(a, [0.2 * s, -0.7, 0.06], [0.15 * s, -0.27, 0.06], 0.03);
      ram(a, [0.2 * s, -0.7, -0.17], [0.16 * s, -0.24, -0.16], 0.03);
      a.add(hose([[0.1 * s, -0.24, -0.2], [0.24 * s, -0.42, -0.24], [0.22 * s, -0.7, -0.16]], 0.024, true), M.rubber);
    }
    // skull
    a.add(
      loft([
        { y: -0.26, ring: oct(0.34, 0.44, 0.1, 0, -0.04) },
        { y: -0.02, ring: oct(0.48, 0.56, 0.13, 0, -0.04) },
        { y: 0.28, ring: oct(0.44, 0.54, 0.14, 0, -0.05) },
      ]),
      M.frame
    );
    // helmet: a wrapped shell open at the face, closed by a faceted crown
    const shell = (w: number, zf: number, zb: number): P2[] => [
      [-w * 0.8, zf],
      [-w, zf - 0.14],
      [-w, -0.12],
      [-w * 0.7, zb + 0.06],
      [-w * 0.25, zb],
      [w * 0.25, zb],
      [w * 0.7, zb + 0.06],
      [w, -0.12],
      [w, zf - 0.14],
      [w * 0.8, zf],
    ];
    a.add(
      warp(
        loft(
          [
            { y: -0.2, ring: wrap(shell(0.27, 0.14, -0.34), 0.05) },
            { y: 0.02, ring: wrap(shell(0.32, 0.22, -0.42), 0.05) },
            { y: 0.26, ring: wrap(shell(0.3, 0.24, -0.4), 0.05) },
          ],
          0.018
        ),
        (v) => {
          if (v.y < -0.12) v.y -= Math.max(0, v.z) * 0.5;
        }
      ),
      M.armour
    );
    a.add(
      loft(
        [
          { y: 0.22, ring: [[-0.25, 0.27], [-0.3, 0.1], [-0.3, -0.14], [-0.2, -0.36], [0.2, -0.36], [0.3, -0.14], [0.3, 0.1], [0.25, 0.27], [0.1, 0.35], [-0.1, 0.35]] },
          { y: 0.34, ring: [[-0.21, 0.2], [-0.25, 0.06], [-0.25, -0.12], [-0.16, -0.3], [0.16, -0.3], [0.25, -0.12], [0.25, 0.06], [0.21, 0.2], [0.09, 0.27], [-0.09, 0.27]] },
          { y: 0.42, ring: [[-0.1, 0.08], [-0.13, 0], [-0.13, -0.1], [-0.08, -0.2], [0.08, -0.2], [0.13, -0.1], [0.13, 0], [0.1, 0.08], [0.05, 0.12], [-0.05, 0.12]] },
        ],
        0.016
      ),
      M.armour
    );
    // central crest and two lower ridges, swept back
    a.add(profile([[0.37, 0.2], [0.3, 0.4], [0.02, 0.53], [-0.42, 0.56], [-0.3, 0.42], [-0.02, 0.36], [0.2, 0.3]], 0.075, 0.018), M.trim);
    a.add(profile([[0.4, 0.17], [0.335, 0.37], [0.22, 0.42], [0.2, 0.34], [0.3, 0.22]], 0.04, 0.01), M.steel);
    a.pair(profile([[0.28, 0.26], [0.18, 0.4], [-0.26, 0.44], [-0.16, 0.34], [0.1, 0.3]], 0.045), M.trim, [0.15, -0.01, 0], [0, 0.08, -0.2]);
    // heavy brow, low over the eyes and dipping to the centre
    a.add(
      warp(
        loft(
          [
            { y: 0.1, ring: wrap([[-0.31, 0.14], [-0.25, 0.3], [-0.1, 0.39], [0, 0.42], [0.1, 0.39], [0.25, 0.3], [0.31, 0.14]], 0.12) },
            { y: 0.22, ring: wrap([[-0.29, 0.14], [-0.23, 0.27], [-0.1, 0.35], [0, 0.375], [0.1, 0.35], [0.23, 0.27], [0.29, 0.14]], 0.12) },
          ],
          0.016
        ),
        (v) => {
          v.y -= Math.max(0, 0.2 - Math.abs(v.x)) * 0.24;
        }
      ),
      M.armour
    );
    // eye band: dark recess, slit optics angled inward
    a.add(loft([{ y: 0.0, ring: oct(0.44, 0.2, 0.08, 0, 0.18) }, { y: 0.13, ring: oct(0.44, 0.2, 0.08, 0, 0.18) }]), M.black);
    a.pair(plate([[-0.075, 0.012], [0.07, 0.034], [0.08, 0.006], [0.03, -0.026], [-0.06, -0.022]], 0.03, 0.006), M.eye, [0.1105, 0.052, 0.2826], [0, 0.42, 0]);
    // the iris itself, on a full disc inside its mount
    a.pair(rod(0.0272, 0.004, 64, 0.0004).rotateX(Math.PI / 2).translate(0, 0, -0.002), M.eye, PUPIL.toArray(), [0, 0.42, 0]);
    // a machined lens mount round each iris: a knurled outer ring and a polished lip
    a.pair(collar(0.0335, 0.0285, 0.016, 96, 0.0022).rotateX(Math.PI / 2), M.dark, [0.1205, 0.0555, 0.3015], [0, 0.42, 0]);
    a.pair(collar(0.0292, 0.0262, 0.02, 96, 0.0014).rotateX(Math.PI / 2), M.steel, [0.1205, 0.0555, 0.3015], [0, 0.42, 0]);
    // face: brow bridge, cheek plates, chin
    a.add(
      loft(
        [
          { y: -0.33, ring: [[-0.09, 0.1], [-0.1, 0.24], [-0.04, 0.31], [0.04, 0.31], [0.1, 0.24], [0.09, 0.1]] },
          { y: -0.2, ring: [[-0.17, 0.08], [-0.17, 0.23], [-0.05, 0.33], [0.05, 0.33], [0.17, 0.23], [0.17, 0.08]] },
          { y: 0.01, ring: [[-0.2, 0.08], [-0.19, 0.22], [-0.045, 0.315], [0.045, 0.315], [0.19, 0.22], [0.2, 0.08]] },
        ],
        0.014
      ),
      M.steel
    );
    a.add(profile([[0.31, 0.08], [0.345, -0.03], [0.375, -0.12], [0.3, -0.13], [0.28, 0.04]], 0.06, 0.012), M.steel);
    slots(a, 0, -0.17, 0.325, 0.09, 3, 0.036);
    a.pair(plate([[-0.05, 0.05], [0.07, 0.08], [0.09, -0.02], [0.02, -0.14], [-0.05, -0.1]], 0.05, 0.012), M.trim, [0.16, -0.07, 0.272], [0.05, 0.6, 0]);
    // jaw guards
    a.pair(profile([[-0.12, 0.02], [0.12, 0.0], [0.27, -0.12], [0.26, -0.3], [0.12, -0.36], [-0.02, -0.26], [-0.14, -0.14]], 0.055, 0.016), M.armour, [0.245, 0, 0], [0, -0.2, 0.1]);
    a.pair(profile([[0.0, -0.06], [0.14, -0.1], [0.18, -0.2], [0.1, -0.26], [0, -0.18]], 0.03), M.trim, [0.275, 0, 0], [0, -0.2, 0.1]);
    // audio housings with swept antenna blades
    for (const s of [-1, 1]) {
      a.add(collar(0.13, 0.07, 0.09, 26, 0.016), M.trim, [0.345 * s, 0.03, -0.08], AXIS_X);
      a.add(rod(0.075, 0.12, 22, 0.012), M.steel, [0.35 * s, 0.03, -0.08], AXIS_X);
      a.add(rod(0.035, 0.15, 6), M.dark, [0.35 * s, 0.03, -0.08], AXIS_X);
    }
    a.pair(profile([[0.05, 0.02], [0.05, 0.11], [-0.2, 0.33], [-0.42, 0.42], [-0.28, 0.22], [-0.12, 0.03]], 0.045, 0.014), M.trim, [0.38, 0.02, -0.08], [0, 0, -0.06]);
    a.pair(profile([[0.0, 0.09], [-0.18, 0.26], [-0.3, 0.33], [-0.22, 0.21], [-0.08, 0.08]], 0.02, 0.006), M.steel, [0.406, 0.02, -0.08], [0, 0, -0.06]);
    // battle mask: two halves that fold out of the cheeks and meet on the centre line
    for (const s of [-1, 1]) {
      const m = a.flap([0.215 * s, -0.16, 0.24], 1, -1.5 * s);
      const ring = (w: number, z: number): P2[] =>
        ([[0.003, z], [w * 0.34, z - 0.012], [w, z - 0.12], [w + 0.01, z - 0.18], [w * 0.7, z - 0.13], [0.003, z - 0.055]] as P2[]).map(([x, q]) => [x * s, q]);
      m.add(
        loft(
          [
            { y: -0.35, ring: ring(0.12, 0.375) },
            { y: -0.22, ring: ring(0.2, 0.43) },
            { y: -0.03, ring: ring(0.21, 0.395) },
          ],
          0.012
        ),
        M.trim
      );
      for (let i = 0; i < 3; i++) m.add(block(0.1, 0.014, 0.03, 0.004), M.black, [0.115 * s, -0.12 - i * 0.045, 0.375 + i * 0.006], [0.15, 0.7 * s, -0.18 * s]);
      m.add(plate([[0.004, 0.09], [0.035, 0.07], [0.03, -0.09], [0.004, -0.11]].map(([x, y]) => [x * s, y] as P2), 0.03, 0.006), M.dark, [0, -0.2, 0.428], [0.02, 0.05 * s, 0]);
    }
    return a.build();
  };

  return { thigh, shin, foot, pelvis, torso, upperArm, forearm, hand, head };
}

/** position and orientation of a limb hanging from joint a toward joint b, its front turned by `twist` */
export function segPose(a: P3, b: P3, twist = 0) {
  const y = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize();
  const z = new THREE.Vector3(Math.sin(twist), 0, Math.cos(twist));
  z.addScaledVector(y, -z.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return { p: new THREE.Vector3(...a), q };
}
export type Pose = ReturnType<typeof segPose>;
/** something bolted to a limb, given in that limb's own coordinates */
export const attach = (l: Pose, p: P3, e: P3 = [0, 0, 0]): Pose => ({
  p: new THREE.Vector3(...p).applyQuaternion(l.q).add(l.p),
  q: l.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...e))),
});
