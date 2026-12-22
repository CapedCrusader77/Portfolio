import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { block, collar, hose, loft, oct, plate, profile, rod, turned, type P3 } from "../mech/kit";
import {
  CANOPY,
  CANOPY_U,
  FRONT,
  RAIL_U,
  REAR,
  archLip,
  archOutline,
  bodySkin,
  canopyAt,
  canopyHalf,
  canopySkin,
  cut,
  endZ,
  keep,
  offset,

  shrink,
  sideX,
  sink,
  skin,
  sleeve,
  soften,
  topY,
  type P2,
  type Tri,
  type Vert,
  type View,
} from "./surface";

export { FRONT, REAR };

export type CarMats = Record<
  | "paint"
  | "carbon"
  | "satin"
  | "gloss"
  | "black"
  | "lens"
  | "lensRed"
  | "glass"
  | "drl"
  | "lightRed"
  | "chrome"
  | "titanium"
  | "mesh"
  | "wall"
  | "leather"
  | "alcantara"
  | "screen"
  | "stitch"
  | "rubber"
  | "rim"
  | "rimFace"
  | "barrel"
  | "disc"
  | "caliper",
  THREE.Material
>;

const PI = Math.PI;
const GAP = 0.0028; // half a shut line

/* ---------------- one body panel ---------------- */

/** Skins and solid parts for one side of one panel, fused per material when built. */
class Panel {
  private skins = new Map<THREE.Material, Tri[][]>();
  private solids = new Map<THREE.Material, THREE.BufferGeometry[]>();
  skin(m: THREE.Material, ...t: Tri[][]) {
    const l = this.skins.get(m);
    if (l) l.push(...t);
    else this.skins.set(m, t);
    return this;
  }
  add(g: THREE.BufferGeometry, m: THREE.Material, p: P3 = [0, 0, 0], r: P3 | THREE.Quaternion = [0, 0, 0]) {
    const q = r instanceof THREE.Quaternion ? r : new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));
    const h = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), q, new THREE.Vector3(1, 1, 1)));
    const l = this.solids.get(m);
    if (l) l.push(h);
    else this.solids.set(m, [h]);
    return this;
  }
  /** `c` is the panel's own centre on the side being built */
  build(c: THREE.Vector3, side: 1 | -1, into = new THREE.Group()) {
    into.userData.c = c;
    const mats = new Set([...this.skins.keys(), ...this.solids.keys()]);
    for (const mat of mats) {
      const pos: number[] = [];
      const nor: number[] = [];
      const put = (v: ArrayLike<number>) => {
        pos.push(v[0] * side - c.x, v[1] - c.y, v[2] - c.z);
        nor.push(v[3] * side, v[4], v[5]);
      };
      for (const s of this.skins.get(mat) ?? []) for (const t of s) (side > 0 ? t : [t[0], t[2], t[1]]).forEach(put);
      for (const g of this.solids.get(mat) ?? []) {
        const P = g.attributes.position.array;
        const N = g.attributes.normal.array;
        for (let i = 0; i < P.length / 3; i += 3)
          for (const k of side > 0 ? [0, 1, 2] : [0, 2, 1]) {
            const o = (i + k) * 3;
            put([P[o], P[o + 1], P[o + 2], N[o], N[o + 1], N[o + 2]]);
          }
      }
      if (!pos.length) continue;
      // flat projection along whichever way the face looks: enough for mesh and weave
      const uv: number[] = [];
      for (let i = 0; i < pos.length; i += 9) {
        const n = [Math.abs(nor[i]), Math.abs(nor[i + 1]), Math.abs(nor[i + 2])];
        const ax = n[0] > n[1] && n[0] > n[2] ? [2, 1] : n[1] > n[2] ? [0, 2] : [0, 1];
        for (let k = 0; k < 9; k += 3) uv.push(pos[i + k + ax[0]], pos[i + k + ax[1]]);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = !mat.transparent;
      mesh.receiveShadow = !mat.transparent;
      into.add(mesh);
    }
    return into;
  }
}

const split = (t: Tri[], f: (v: Vert) => number) => [keep(t, f), keep(t, (v) => -f(v))] as const;

/* ---------------- shut lines between the panels that come apart ---------------- */

const bow = (z0: number, k: number) => (x: number) => z0 - k * (x / 0.9) ** 2;
const NOSE_LINE = bow(1.8, 0.17);
const COWL_LINE = bow(1.0, 0.13);
const TAIL_LINE = -0.9;

export const CENTRE = {
  nose: (s: number) => new THREE.Vector3(0.45 * s, 0.45, 2.0),
  hood: (s: number) => new THREE.Vector3(0.5 * s, 0.6, 1.33),
  rear: (s: number) => new THREE.Vector3(0.5 * s, 0.55, -1.56),
  door: (s: number) => new THREE.Vector3(0.9 * s, 0.53, 0.06),
  cabin: new THREE.Vector3(0, 0.6, 0),
};

export function buildCar(M: CarMats) {
  const nose = new Panel();
  const hood = new Panel();
  const rear = new Panel();
  const door = new Panel();
  const cabin = new Panel();
  const inside = new Panel(); // cockpit parts that aren't mirrored

  let body = bodySkin();
  const by: Record<string, Tri[]> = {};
  /** hands a skin to whichever panel it belongs to, leaving a shut line between them */
  const deal = (mat: THREE.Material, t: Tri[]) => {
    const n = keep(t, (v) => v[2] - NOSE_LINE(v[0]) - GAP);
    let r = keep(t, (v) => NOSE_LINE(v[0]) - v[2] - GAP);
    const h = keep(r, (v) => v[2] - COWL_LINE(v[0]) - GAP);
    r = keep(r, (v) => COWL_LINE(v[0]) - v[2] - GAP);
    const c = keep(r, (v) => v[2] - TAIL_LINE - GAP);
    const b = keep(r, (v) => TAIL_LINE - v[2] - GAP);
    nose.skin(mat, n);
    hood.skin(mat, h);
    cabin.skin(mat, c);
    rear.skin(mat, b);
    return { n, h, c, b };
  };
  /** an opening with depth: hole, walls, and something at the back of it */
  const opening = (to: Panel, view: View, outline: P2[], o: { depth: number; taper?: number; wall: THREE.Material; back?: THREE.Material; mesh?: number; guard?: (v: Vert) => boolean }) => {
    const c = cut(body, view, outline, o.guard);
    body = c.outside;
    to.skin(o.wall, sleeve(view, outline, o.depth, o.taper ?? 0));
    if (o.back) to.skin(o.back, sink(c.inside, view, o.depth - 0.004));
    if (o.mesh !== undefined) to.skin(M.mesh, sink(c.inside, view, o.mesh));
    return c.inside;
  };

  /* ===== cut the skin ===== */
  // cockpit
  body = keep(body, (v) => (v[1] < 0.6 ? 1 : v[0] - (canopyHalf(v[2]) - 0.012)));
  // wheel openings: only through the flanks. The bonnet dips lower than the arch top, so upward-facing skin is spared
  for (const w of [FRONT, REAR]) body = cut(body, "side", archOutline(w), (v) => v[0] > 0.5 && (v[4] < 0.45 || v[0] > 0.7)).outside;

  // --- nose ---
  const ahead = (v: Vert) => v[2] > 1.5;
  const LAMP: P2[] = soften([[0.4, 0.468], [0.885, 0.553], [0.915, 0.628], [0.8, 0.612], [0.42, 0.502]], 0.012);
  nose.skin(M.lens, opening(nose, "front", LAMP, { depth: 0.085, taper: 0.006, wall: M.black, back: M.black, guard: ahead }));
  // a single light blade along the top edge that turns down the outer corner
  const at = (x: number, y: number, back: number): P3 => [x, y, endZ(x, y, true) - back];
  nose.add(hose([at(0.445, 0.496, 0.022), at(0.56, 0.524, 0.022), at(0.72, 0.565, 0.022), at(0.83, 0.59, 0.022), at(0.882, 0.592, 0.022), at(0.876, 0.566, 0.022)], 0.0062), M.drl);
  // three projectors: bezel, chrome bowl, glass eye
  for (const [x, y] of [
    [0.55, 0.503],
    [0.66, 0.525],
    [0.77, 0.549],
  ]) {
    const [px, py, pz] = at(x, y, 0.052);
    const face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.25, 0.06, 1).normalize());
    nose.add(collar(0.021, 0.0155, 0.026, 26, 0.003), M.chrome, [px, py, pz], face);
    nose.add(new THREE.SphereGeometry(0.0155, 18, 10, 0, PI * 2, 0, PI / 2), M.lens, [px, py, pz], face);
    nose.add(rod(0.0135, 0.008, 18, 0.002), M.chrome, [px, py, pz], face);
  }
  // intakes: a wide centre mouth and a deep air curtain at each corner
  const MOUTH: P2[] = soften([[-0.05, 0.158], [0.5, 0.162], [0.488, 0.23], [0.36, 0.362], [-0.05, 0.378]], 0.014);
  const mouth = MOUTH.map(([x, y]) => [Math.max(0, x), y] as P2);
  opening(nose, "front", mouth, { depth: 0.2, taper: 0.012, wall: M.black, back: M.black, mesh: 0.05, guard: ahead });
  const CURTAIN: P2[] = soften([[0.562, 0.16], [0.775, 0.17], [0.845, 0.4], [0.8, 0.478], [0.585, 0.36]], 0.014);
  opening(nose, "front", CURTAIN, { depth: 0.17, taper: 0.02, wall: M.gloss, back: M.black, mesh: 0.11, guard: ahead });
  // aero blades standing in the openings
  nose.add(profile([[0.03, 0.007], [-0.09, 0.014], [-0.1, 0.002], [0.03, -0.004]], 0.39, 0.003), M.carbon, [0.205, 0.262, endZ(0.2, 0.262, true) - 0.035]);
  nose.add(plate([[0.02, 0.125], [0.034, 0.13], [-0.012, -0.12], [-0.03, -0.12]], 0.12, 0.003), M.carbon, [0.69, 0.29, endZ(0.69, 0.28, true) - 0.08], [0, 0.35, -0.12]);
  // splitter following the plan of the nose
  const lip: P2[] = [];
  for (let i = 0; i <= 26; i++) {
    const x = 0.9 * Math.sin((i / 26) * (PI / 2));
    lip.push([x + 0.03 * (x / 0.9), endZ(Math.min(x, 0.885), 0.2, true) + 0.03 * (1 - (x / 0.93) ** 6)]);
  }
  nose.add(loft([{ y: 0.09, ring: [...lip, [0.86, 1.76], [0, 1.76]] }, { y: 0.102, ring: [...lip, [0.86, 1.76], [0, 1.76]] }], 0.003), M.satin);
  nose.add(profile([[1.78, 0.115], [1.98, 0.118], [1.92, 0.185], [1.8, 0.21]], 0.012, 0.003), M.carbon, [0.912, 0, 0]);

  // --- bonnet: twin heat extractors and slots over the wheels ---
  const DUCT: P2[] = soften([[0.13, 1.24], [0.38, 1.2], [0.42, 1.44], [0.16, 1.58]], 0.03);
  opening(hood, "top", DUCT, { depth: 0.075, taper: 0.014, wall: M.gloss, back: M.black, guard: (v) => v[1] > 0.5 });
  for (let i = 0; i < 3; i++) {
    const z = 1.29 + i * 0.075;
    hood.add(profile([[0.035, -0.052], [0.02, -0.05], [-0.03, -0.006], [-0.018, -0.004]], 0.225, 0.002), M.carbon, [0.272, topY(0.27, z), z], [0.05, 0, 0.05]);
  }
  for (let i = 0; i < 4; i++) {
    const z = 1.2 + i * 0.075;
    opening(hood, "top", soften([[0.665, z], [0.82, z - 0.012], [0.82, z + 0.02], [0.665, z + 0.032]], 0.008, 3), { depth: 0.04, wall: M.black, back: M.black, guard: (v) => v[1] > 0.6 && v[0] > 0.55 });
  }

  // --- flanks ---
  const flank = (v: Vert) => v[0] > 0.6 && v[1] < 0.95;
  const INTAKE: P2[] = soften([[-0.585, 0.345], [-0.625, 0.655], [-0.79, 0.735], [-0.865, 0.665], [-0.855, 0.4], [-0.76, 0.32]], 0.04);
  opening(cabin, "side", INTAKE, { depth: 0.17, taper: 0.03, wall: M.gloss, back: M.black, mesh: 0.09, guard: flank });
  for (const y of [0.45, 0.56]) cabin.add(block(0.09, 0.012, 0.25, 0.003), M.carbon, [sideX(y, -0.72) - 0.055, y, -0.725], [0, 0.28, 0.06]);
  const DOOR: P2[] = soften([[0.63, 0.262], [0.76, 0.52], [0.7, 0.9], [-0.44, 0.9], [-0.53, 0.66], [-0.5, 0.262]], 0.05);
  const d = cut(body, "side", DOOR, (v) => v[0] > 0.6 && v[1] < 0.89);
  body = d.outside;
  let leaf = cut(d.inside, "side", shrink(DOOR, GAP * 2)).inside;
  // flush handle
  const PULL: P2[] = soften([[-0.36, 0.633], [-0.18, 0.63], [-0.18, 0.655], [-0.36, 0.66]], 0.011, 4);
  const pull = cut(leaf, "side", PULL);
  leaf = pull.outside;
  door.skin(M.black, sleeve("side", PULL, 0.02), sink(pull.inside, "side", 0.016));
  door.skin(M.paint, sink(cut(pull.inside, "side", shrink(PULL, 0.004)).inside, "side", 0.003));

  // --- tail ---
  const behind = (v: Vert) => v[2] < -1.5;
  const BAR: P2[] = soften([[-0.05, 0.668], [0.79, 0.668], [0.9, 0.712], [0.885, 0.768], [-0.05, 0.768]], 0.018).map(([x, y]) => [Math.max(0, x), y] as P2);
  rear.skin(M.lensRed, opening(rear, "rear", BAR, { depth: 0.06, taper: 0.006, wall: M.gloss, back: M.gloss, guard: behind }));
  const rz = (x: number, y: number, back: number): P3 => [x, y, endZ(x, y, false) + back];
  rear.add(hose([rz(0, 0.722, 0.02), rz(0.3, 0.722, 0.02), rz(0.6, 0.722, 0.02), rz(0.79, 0.726, 0.02), rz(0.865, 0.742, 0.02)], 0.0075), M.lightRed);
  for (let i = 0; i < 7; i++) {
    const x = 0.42 + i * 0.05;
    rear.add(block(0.006, 0.05, 0.02, 0.001), M.lightRed, rz(x, 0.7, 0.036));
  }
  const GRILLE: P2[] = soften([[-0.05, 0.4], [0.64, 0.4], [0.8, 0.47], [0.785, 0.622], [-0.05, 0.63]], 0.03).map(([x, y]) => [Math.max(0, x), y] as P2);
  opening(rear, "rear", GRILLE, { depth: 0.2, taper: 0.01, wall: M.black, back: M.black, mesh: 0.045, guard: behind });
  // high centre exhausts
  const tail = endZ(0.13, 0.52, false);
  rear.add(turned([[0.056, -0.2], [0.066, -0.19], [0.07, 0.0], [0.066, 0.012], [0.058, 0.004], [0.052, -0.18]], 40), M.titanium, [0.118, 0.522, tail - 0.012], [-PI / 2, 0, 0]);
  rear.add(turned([[0, -0.12], [0.056, -0.12]], 30), M.black, [0.118, 0.522, tail - 0.012], [-PI / 2, 0, 0]);
  rear.add(block(0.1, 0.02, 0.05, 0.005), M.gloss, [0.05, 0.41, tail + 0.02]);

  /* ===== lower body goes carbon below the rocker line ===== */
  const low = (z: number) => (z > 1.72 ? 0.162 : z < -1.72 ? 0.372 : z > 0 ? 0.24 + Math.max(0, z - 0.6) * 0.012 : 0.24 + Math.min(1, -z / 1.6) * 0.075);
  const [skirt, upper] = split(body, (v) => low(v[2]) - v[1]);
  const painted = deal(M.paint, upper);
  const dark = deal(M.carbon, skirt);
  by.n = [...painted.n, ...dark.n];
  by.h = [...painted.h, ...dark.h];
  by.c = [...painted.c, ...dark.c];
  by.b = [...painted.b, ...dark.b];
  door.skin(M.paint, leaf);
  // panel thickness: the inside of every skin, seen when the car comes apart and through its shut lines
  for (const [p, k] of [
    [nose, "n"],
    [hood, "h"],
    [cabin, "c"],
    [rear, "b"],
  ] as [Panel, string][])
    p.skin(M.black, offset(by[k].filter((t) => t[0][2] < 2.16 && t[0][2] > -2.1), -0.018, true));
  door.skin(M.black, offset(leaf, -0.02, true), sleeve("side", shrink(DOOR, GAP * 2).filter(([, y]) => y < 0.8), 0.02));

  /* ===== arches ===== */
  for (const [w, to] of [
    [FRONT, hood],
    [REAR, rear],
  ] as const) {
    const l = archLip(w);
    if (to === hood) {
      nose.skin(M.paint, keep(l, (v) => v[2] - NOSE_LINE(v[0]) - GAP));
      hood.skin(M.paint, keep(l, (v) => NOSE_LINE(v[0]) - v[2] - GAP));
    } else rear.skin(M.paint, l);
    // wheel-house: tucks under the bonnet, so its inner edge follows whatever height is available
    const R = w.arch + 0.004;
    const n = 56;
    const ang = (i: number) => -0.28 + (i / n) * (PI + 0.56);
    const inner = Array.from({ length: n + 1 }, (_, i) => {
      const y = w.r + Math.sin(ang(i)) * R;
      const z = w.z + Math.cos(ang(i)) * R;
      let x = 0.5;
      while (x < 0.88 && topY(x, z) - 0.045 < y) x += 0.002;
      return x;
    });
    const rim = (i: number, x: number): P3 => [x, w.r + Math.sin(ang(i)) * R, w.z + Math.cos(ang(i)) * R];
    to.skin(
      M.black,
      skin(n + 1, 3, (i, j) => {
        const [, y, z] = rim(i, 0);
        return rim(i, inner[i] + (j / 2) * Math.max(0, sideX(Math.max(y, 0.2), z) - 0.03 - inner[i]));
      }),
      skin(n + 1, 2, (i, j) => (j ? rim(i, inner[i]) : [0.5, w.r - 0.1, w.z]))
    );
  }

  /* ===== closing walls where panels part ===== */
  const under = (x: number, z: number) => {
    for (const w of [FRONT, REAR]) if (x > 0.5 && Math.abs(z - w.z) < w.arch) return w.r + Math.sqrt(w.arch ** 2 - (z - w.z) ** 2) + 0.004;
    return 0.13;
  };
  const wall = (pts: P2[], sag = 0) =>
    skin(pts.length, 2, (i, j) => {
      const [x, z] = pts[i];
      const top = topY(x, z) - 0.02 - sag;
      return [x, j ? top : Math.min(under(x, z), top - 0.01), z];
    });
  const along = (n: number, f: (t: number) => P2) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const reach = 0.93;
  nose.skin(M.wall, wall(along(24, (t) => [t * reach, NOSE_LINE(t * reach) + 0.012])), wall(along(12, (t) => [0.004, 1.81 + t * 0.34])));
  hood.skin(M.wall, wall(along(24, (t) => [t * reach, NOSE_LINE(t * reach) - 0.012])), wall(along(24, (t) => [t * 0.9, COWL_LINE(t * 0.9) + 0.012]), 0.01), wall(along(12, (t) => [0.004, 1.02 + t * 0.76]), 0.01));
  rear.skin(M.wall, wall(along(20, (t) => [t * 0.95, TAIL_LINE - 0.012]), 0.05), wall(along(12, (t) => [0.004, -2.14 + t * 1.22]), 0.06));

  /* ===== canopy: one dark visor, carbon roof, body-colour buttresses ===== */
  const sideC = canopySkin(CANOPY.z0, CANOPY.z1, 0, RAIL_U, 90);
  const topC = canopySkin(CANOPY.z0, CANOPY.z1, RAIL_U, CANOPY_U - 1, 90);
  const HEADER = 0.25;
  const pillar = (y: number) => HEADER + 1.75 * Math.max(0, 1.055 - y);
  {
    const [screen, r1] = split(topC, (v) => v[2] - HEADER - 0.02);
    const [header, r2] = split(r1, (v) => v[2] - HEADER + 0.03);
    const [roof, engine] = split(r2, (v) => v[2] + 0.6);
    const [front, s1] = split(sideC, (v) => v[2] - pillar(v[1]) - 0.022);
    const [post, s2] = split(s1, (v) => v[2] - pillar(v[1]) + 0.03);
    const base = (v: Vert) => topY(canopyHalf(v[2]), v[2]);
    const tip = (v: Vert) => v[2] - (-0.6 + 0.9 * (v[1] - 0.82));
    const [ahead2, butt] = split(s2, (v) => v[2] + 0.66 - 0.9 * (v[1] - 0.82));
    const [win0, f0] = split(ahead2, (v) => tip(v) - 0.02);
    const [win1, f1] = split(win0, (v) => v[1] - base(v) - 0.022);
    const [win, f2] = split(win1, (v) => 1.075 - 0.13 * (v[2] - 0) ** 2 * 1.0 - v[1]);
    cabin.skin(M.glass, screen, front, win);
    cabin.skin(M.gloss, header, post, f0, f1, f2);
    cabin.skin(M.carbon, roof);
    cabin.skin(M.black, offset([...header, ...post, ...f0, ...f1, ...f2, ...roof], -0.02, true));
    const [bc, bb] = split(butt, (v) => v[2] - TAIL_LINE - GAP);
    cabin.skin(M.paint, bc);
    rear.skin(M.paint, bb);
    cabin.skin(M.black, offset(bc, -0.018, true));
    rear.skin(M.black, offset(bb, -0.018, true));
    // engine bay seen between the louvres
    const [ec, eb] = split(engine, (v) => v[2] - TAIL_LINE - GAP);
    cabin.skin(M.black, offset(ec, -0.05));
    rear.skin(M.black, offset(eb, -0.05));
  }
  // louvres stepping down the back, each tucked under the one ahead
  for (let i = 0; i < 8; i++) {
    const z0 = -0.6 - i * 0.152;
    const len = 0.136;
    const rib = (s: number, b: number, drop: number): P3 => {
      const [x, y] = canopyAt(z0 - s * len, (RAIL_U + 0.6 + (b / 13) * (CANOPY_U - 1.6 - RAIL_U)) / (CANOPY_U - 1));
      return [x, y + 0.026 * s - drop - 0.004, z0 - s * len];
    };
    const at = z0 - len / 2 > TAIL_LINE ? cabin : rear;
    at.skin(M.satin, skin(4, 14, (a, b) => rib(1 - a / 3, b, 0)));
    at.skin(M.black, skin(2, 14, (a, b) => rib(1, b, a ? 0 : 0.026)));
  }
  // roof scoop feeding the engine
  cabin.add(
    loft(
      [
        { y: -0.05, ring: oct(0.24, 0.62, 0.07) },
        { y: 0.012, ring: oct(0.22, 0.6, 0.07) },
        { y: 0.03, ring: oct(0.17, 0.5, 0.05, 0, -0.03) },
      ],
      0.006
    ),
    M.gloss,
    [0, 1.12, -0.34],
    [-0.1, 0, 0]
  );
  cabin.add(block(0.15, 0.03, 0.02, 0.005), M.black, [0, 1.122, -0.045]);

  /* ===== mirrors: slim, on a blade stalk ===== */
  const mirror = new Panel();
  mirror.add(plate([[-0.02, -0.03], [0.03, -0.012], [0.2, 0.034], [0.2, 0.05], [0.02, 0.012], [-0.02, 0.0]], 0.05, 0.004), M.carbon, [0.86, 0.826, 0.475]);
  mirror.add(
    loft(
      [
        { y: -0.036, ring: oct(0.15, 0.06, 0.02) },
        { y: 0.0, ring: oct(0.17, 0.1, 0.03, 0, 0.012) },
        { y: 0.036, ring: oct(0.13, 0.05, 0.018, 0, -0.004) },
      ],
      0.006
    ),
    M.paint,
    [1.06, 0.872, 0.465],
    [0, -0.22, 0.05]
  );
  mirror.add(block(0.13, 0.052, 0.006, 0.002), M.chrome, [1.052, 0.872, 0.425], [0, -0.22, 0.05]);

  /* ===== tail aero ===== */
  const lipAt = (t: number, back: number, up: number): P3 => {
    const x = t * 0.86;
    const z = endZ(x, 0.84, false);
    return [x, topY(x, z + 0.16) + up, z + back];
  };
  const LIP: [number, number][] = [[0.15, 0.002], [0.08, 0.014], [0.0, 0.04], [-0.035, 0.056]];
  const fade = (t: number) => 1 - Math.pow(t, 6);
  rear.skin(M.satin, skin(4, 26, (a, b) => { const t = 1 - b / 25; const [z, y] = LIP[3 - a]; return lipAt(t, z, y * fade(t)); }));
  rear.skin(M.satin, skin(2, 26, (a, b) => { const t = b / 25; return a ? lipAt(t, -0.035, 0.056 * fade(t)) : lipAt(t, -0.026, 0.046 * fade(t)); }));
  rear.skin(M.black, skin(2, 26, (a, b) => { const t = b / 25; return a ? lipAt(t, -0.026, 0.046 * fade(t)) : lipAt(t, 0.02, -0.004); }));
  for (const x of [0.13, 0.33, 0.53, 0.71]) rear.add(profile([[-1.7, 0.13], [-2.02, 0.09], [-2.2, 0.12], [-2.2 + (0.71 - x) * -0.03, 0.34], [-1.98, 0.36]], 0.012, 0.003), M.carbon, [x, 0, 0]);
  for (let i = 0; i < 3; i++) rear.add(block(0.045, 0.018, 0.012, 0.002), M.lightRed, [0.0, 0.3 - i * 0.026, endZ(0.02, 0.3, false) - 0.004]);

  /* ===== cockpit ===== */
  cabin.add(block(1.5, 0.02, 1.7, 0.004), M.alcantara, [0, 0.15, -0.05]);
  cabin.add(block(0.05, 0.42, 1.1, 0.02), M.alcantara, [0.775, 0.48, 0.1]);
  cabin.add(block(0.008, 0.006, 0.5, 0.002), M.stitch, [0.748, 0.56, 0.12]);
  cabin.add(block(1.3, 0.85, 0.03, 0.006), M.black, [0, 0.58, -0.6]);
  const X = 0.36;
  const lean = -0.36;
  cabin.add(loft([{ y: -0.06, ring: oct(0.4, 0.5, 0.06) }, { y: 0.05, ring: oct(0.46, 0.54, 0.08) }], 0.02), M.leather, [X, 0.27, -0.1], [-0.12, 0, 0]);
  cabin.add(loft([{ y: -0.3, ring: oct(0.44, 0.1, 0.03) }, { y: 0.1, ring: oct(0.5, 0.12, 0.04) }, { y: 0.27, ring: oct(0.36, 0.1, 0.03) }], 0.02), M.leather, [X, 0.55, -0.42], [lean, 0, 0]);
  cabin.add(loft([{ y: -0.08, ring: oct(0.22, 0.08, 0.03) }, { y: 0.08, ring: oct(0.18, 0.07, 0.03) }], 0.015), M.leather, [X, 0.86, -0.53], [lean, 0, 0]);
  for (const s of [-1, 1]) {
    cabin.add(block(0.07, 0.46, 0.15, 0.025), M.leather, [X + 0.225 * s, 0.54, -0.37], [lean, 0, 0.09 * s]);
    cabin.add(block(0.07, 0.1, 0.44, 0.025), M.leather, [X + 0.215 * s, 0.32, -0.08], [-0.1, 0, 0]);
  }
  cabin.add(block(0.007, 0.42, 0.006, 0.002), M.stitch, [X, 0.56, -0.355], [lean, 0, 0]);
  cabin.add(loft([{ y: -0.1, ring: oct(0.2, 1.1, 0.03) }, { y: 0.09, ring: oct(0.13, 1.0, 0.03) }], 0.02), M.carbon, [0, 0.3, 0.02], [-0.1, 0, 0]);
  cabin.add(loft([{ y: -0.09, ring: oct(1.36, 0.3, 0.05) }, { y: 0.05, ring: oct(1.3, 0.36, 0.08) }], 0.03), M.alcantara, [0, 0.665, 0.62], [0.1, 0, 0]);
  inside.add(block(0.26, 0.085, 0.012, 0.004), M.screen, [X, 0.735, 0.445], [-0.35, 0, 0]);
  inside.add(block(0.15, 0.24, 0.012, 0.004), M.screen, [0, 0.55, 0.4], [-0.75, 0, 0]);
  inside.add(new THREE.TorusGeometry(0.155, 0.016, 10, 40), M.alcantara, [X, 0.66, 0.3], [-0.42, 0, 0]);
  inside.add(block(0.3, 0.035, 0.02, 0.006), M.carbon, [X, 0.66, 0.3], [-0.42, 0, 0]);
  inside.add(block(0.045, 0.15, 0.02, 0.006), M.carbon, [X, 0.6, 0.273], [-0.42, 0, 0]);

  /* ===== hand the panels over ===== */
  const both = (p: Panel, c: THREE.Vector3) => {
    const g = p.build(c, 1);
    p.build(c, -1, g);
    return g;
  };
  const cab = both(cabin, CENTRE.cabin);
  inside.build(CENTRE.cabin, 1, cab);
  return {
    nose: (s: 1 | -1) => nose.build(CENTRE.nose(s), s),
    hood: (s: 1 | -1) => hood.build(CENTRE.hood(s), s),
    rear: (s: 1 | -1) => rear.build(CENTRE.rear(s), s),
    door: (s: 1 | -1) => door.build(CENTRE.door(s), s),
    mirror: (s: 1 | -1) => mirror.build(CENTRE.door(s), s),
    cabin: fuse(cab),
    /** two carbon blades per side under the sill */
    sill: (rearOne: boolean) => {
      const p = new Panel();
      p.add(
        rearOne
          ? profile([[0.45, -0.012], [-0.3, -0.014], [-0.46, 0.05], [-0.44, 0.075], [-0.28, 0.012], [0.45, 0.008]], 0.075, 0.004)
          : profile([[0.47, -0.012], [-0.46, -0.012], [-0.46, 0.008], [0.4, 0.008], [0.47, 0.03]], 0.075, 0.004),
        M.carbon
      );
      return p.build(new THREE.Vector3(), 1);
    },
  };
}

/** merges meshes that share a material inside one group */
function fuse(g: THREE.Group) {
  const by = new Map<THREE.Material, THREE.Mesh[]>();
  for (const o of g.children as THREE.Mesh[]) by.set(o.material as THREE.Material, [...(by.get(o.material as THREE.Material) ?? []), o]);
  for (const [mat, list] of by) {
    if (list.length < 2) continue;
    const m = new THREE.Mesh(mergeGeometries(list.map((x) => x.geometry))!, mat);
    m.castShadow = list[0].castShadow;
    m.receiveShadow = list[0].receiveShadow;
    list.forEach((x) => {
      x.geometry.dispose();
      g.remove(x);
    });
    g.add(m);
  }
  return g;
}

/* ---------------- wheel ---------------- */

/** forged wheel on a low-profile tyre; the outer face looks along +x */
export function buildWheel(M: CarMats, R: number, width: number, rimR: number) {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  g.add(spin);
  const hw = width / 2;
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const toX = new THREE.Matrix4().makeRotationZ(-PI / 2);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const h = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(h.attributes)) if (k !== "position" && k !== "normal") h.deleteAttribute(k);
    parts.set(m, [...(parts.get(m) ?? []), h]);
  };
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, to: THREE.Group) => {
    const x = new THREE.Mesh(geo, m);
    x.castShadow = true;
    x.receiveShadow = true;
    to.add(x);
    return x;
  };
  // tyre: square shoulders, a bulging sidewall and a bead that tucks behind the rim
  const tyre = new THREE.LatheGeometry(
    [
      [rimR - 0.006, -hw * 0.86],
      [rimR + 0.018, -hw * 0.97],
      [R - 0.03, -hw],
      [R - 0.006, -hw * 0.9],
      [R, 0],
      [R - 0.006, hw * 0.9],
      [R - 0.03, hw],
      [rimR + 0.018, hw * 0.97],
      [rimR - 0.006, hw * 0.86],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    72
  );
  mesh(tyre.applyMatrix4(toX), M.rubber, spin);
  // barrel and stepped lip
  add(turned([[rimR - 0.012, -hw * 0.9], [rimR - 0.03, -hw * 0.7], [rimR - 0.034, hw * 0.5], [rimR - 0.012, hw * 0.78]], 64).applyMatrix4(toX), M.barrel);
  add(turned([[rimR - 0.03, hw * 0.62], [rimR - 0.012, hw * 0.8], [rimR + 0.004, hw * 0.88], [rimR + 0.004, hw * 0.93], [rimR - 0.004, hw * 0.94], [rimR - 0.02, hw * 0.84]], 72).applyMatrix4(toX), M.rimFace);
  // five pairs of blades, dished toward the hub and splitting as they reach the rim
  const face = hw * 0.8;
  const dish = Math.min(0.075, hw * 0.55);

  for (let i = 0; i < 5; i++) {
    for (const s of [-1, 1]) {
      const r0 = 0.036;
      const a = (i / 5) * PI * 2;
      const a0 = a + s * 0.3;
      const a1 = a + s * 0.215;
      const p0 = new THREE.Vector2(Math.cos(a0) * r0, Math.sin(a0) * r0);
      const p1 = new THREE.Vector2(Math.cos(a1) * (rimR - 0.018), Math.sin(a1) * (rimR - 0.018));
      const dir = p1.clone().sub(p0);
      const L = dir.length();
      const curve = (t: number) => -dish * Math.pow(1 - t, 1.7);
      const secs = [0, 0.3, 0.6, 0.85, 1].map((t) => ({ y: t * L, ring: oct(0.036 - 0.014 * t, 0.05 - 0.016 * t, 0.007, 0, curve(t) - (0.05 - 0.016 * t) / 2) }));
      const place = (geo: THREE.BufferGeometry) =>
        geo
          // blade runs along y with its face on +z: stand it in the wheel's plane, then turn the plane to face +x
          .applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.atan2(dir.y, dir.x) - PI / 2))
          .translate(p0.x, p0.y, 0)
          .applyMatrix4(new THREE.Matrix4().makeRotationY(PI / 2))
          .translate(face, 0, 0);
      add(place(loft(secs, 0.004)), M.rim);
      // machined face
      add(
        place(
          loft(
            [0.06, 0.35, 0.65, 0.88, 0.99].map((t) => ({ y: t * L, ring: oct(0.021 - 0.009 * t, 0.003, 0.0008, 0, curve(t) + 0.0012) })),
            0.0008
          )
        ),
        M.rimFace
      );
    }
  }

  add(turned([[0, -0.05], [0.062, -0.05], [0.066, -dish + 0.004], [0.05, -dish + 0.014], [0, -dish + 0.014]], 40).applyMatrix4(toX).translate(face, 0, 0), M.rim);
  // centre-lock nut
  add(turned([[0, 0], [0.034, 0], [0.034, 0.018], [0.027, 0.026], [0.012, 0.026], [0.01, 0.02], [0, 0.02]], 6).applyMatrix4(toX).translate(face - dish + 0.012, 0, 0), M.rimFace);
  for (const [m, l] of parts) mesh(mergeGeometries(l)!, m, spin);
  // carbon-ceramic disc and its bell
  const disc = mesh(new THREE.CylinderGeometry(rimR - 0.055, rimR - 0.055, 0.03, 64), M.disc, spin);
  disc.rotation.z = PI / 2;
  disc.position.x = hw * 0.02;
  const bell = mesh(new THREE.CylinderGeometry(0.088, 0.1, 0.05, 32), M.barrel, spin);
  bell.rotation.z = -PI / 2;
  bell.position.x = hw * 0.06;
  // six-piston caliper hugging the disc
  const cal: THREE.BufferGeometry[] = [];
  const cr = rimR - 0.085;
  cal.push(
    loft(
      [
        { y: -0.05, ring: oct(0.27, 0.085, 0.025) },
        { y: 0.034, ring: oct(0.23, 0.085, 0.025) },
      ],
      0.008
    )
      .applyMatrix4(new THREE.Matrix4().makeRotationY(PI / 2))
      .translate(hw * 0.02 + 0.012, cr, 0)
      .applyMatrix4(new THREE.Matrix4().makeRotationX(-1.15))
  );
  for (const c of cal) {
    c.deleteAttribute("wear");
    mesh(c, M.caliper, g);
  }
  return { group: g, spin };
}

