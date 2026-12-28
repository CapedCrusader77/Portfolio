import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* ================================================================== *
 *  Hard-surface kit for the robot
 *
 *  Every shape here is machined: flat faces, crisp chamfers, no soft
 *  toy-like rounding. Each vertex carries `wear` (1 on a chamfer or rim,
 *  where paint chips first) and, once baked, `occ` (how deep in a crevice
 *  it sits, where grime collects and light doesn't reach).
 * ================================================================== */

export type P2 = [number, number];
export type P3 = [number, number, number];
export type Axis = 0 | 1 | 2;

const PI = Math.PI;

/** small deterministic random generator, so the machine is built identically every time */
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* ---------------- shape helpers ---------------- */

const area = (r: P2[]) => {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [x0, z0] = r[i];
    const [x1, z1] = r[(i + 1) % r.length];
    a += x0 * z1 - x1 * z0;
  }
  return a / 2;
};

/** moves every edge of a counter-clockwise polygon inward by d (mitred) */
function inset(r: P2[], d: number): P2[] {
  const n = r.length;
  return r.map((p, i) => {
    const a = r[(i + n - 1) % n];
    const b = r[(i + 1) % n];
    const l0 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1;
    const l1 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
    const n0: P2 = [-(p[1] - a[1]) / l0, (p[0] - a[0]) / l0];
    const n1: P2 = [-(b[1] - p[1]) / l1, (b[0] - p[0]) / l1];
    const k = Math.max(0.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [p[0] + ((n0[0] + n1[0]) / k) * d, p[1] + ((n0[1] + n1[1]) / k) * d];
  });
}

/** rectangle with cut corners, in plan (x, z) */
export const oct = (w: number, d: number, c: number, cx = 0, cz = 0): P2[] => {
  const x = w / 2;
  const z = d / 2;
  return (
    [
      [-x + c, -z],
      [x - c, -z],
      [x, -z + c],
      [x, z - c],
      [x - c, z],
      [-x + c, z],
      [-x, z - c],
      [-x, -z + c],
    ] as P2[]
  ).map(([a, b]) => [a + cx, b + cz]);
};

/** an armour plate wrapped around a limb: the outer line given, the inner one offset toward the limb by t */
export const wrap = (outer: P2[], t: number): P2[] => {
  const cx = outer.reduce((s, p) => s + p[0], 0) / outer.length;
  const cz = outer.reduce((s, p) => s + p[1], 0) / outer.length;
  const n = outer.length;
  // which side of the line faces the limb: away from the middle of the bulge
  const mid = outer[Math.floor(n / 2)];
  const chord: P2 = [(outer[0][0] + outer[n - 1][0]) / 2, (outer[0][1] + outer[n - 1][1]) / 2];
  const inward: P2 = [chord[0] - mid[0] + (cx - mid[0]) * 0.01, chord[1] - mid[1] + (cz - mid[1]) * 0.01];
  const inner = outer.map((p, i): P2 => {
    const a = outer[Math.max(0, i - 1)];
    const b = outer[Math.min(n - 1, i + 1)];
    const seg = (q: P2, r: P2): P2 => {
      const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
      return [-(r[1] - q[1]) / l, (r[0] - q[0]) / l];
    };
    const n0 = i === 0 ? seg(p, b) : seg(a, p);
    const n1 = i === n - 1 ? seg(a, p) : seg(p, b);
    const k = Math.max(0.5, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [((n0[0] + n1[0]) / k) * t, ((n0[1] + n1[1]) / k) * t];
  });
  const m = Math.floor(n / 2);
  const s = inner[m][0] * inward[0] + inner[m][1] * inward[1] < 0 ? -1 : 1;
  return [...outer, ...outer.map((p, i): P2 => [p[0] + inner[i][0] * s, p[1] + inner[i][1] * s]).reverse()];
};

type Tri = { p: number[]; wear: number[] };
const emit = (t: Tri, a: P3, b: P3, c: P3, w: number) => {
  t.p.push(...a, ...b, ...c);
  t.wear.push(w, w, w);
};
const finish = (t: Tri, crease: number) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(t.p, 3));
  const out = toCreasedNormals(g, crease);
  out.setAttribute("wear", new THREE.Float32BufferAttribute(t.wear, 1));
  return out;
};

export type Sec = { y: number; ring: P2[] };

/** solid lofted through plan-view rings stacked along y, with chamfered top and bottom edges */
export function loft(input: Sec[], bevel = 0.016, crease = 0.5) {
  const secs = input
    .slice()
    .sort((a, b) => a.y - b.y)
    .map((s) => ({ y: s.y, ring: s.ring.map((p) => [p[0], p[1]] as P2) }));
  if (area(secs[0].ring) < 0) secs.forEach((s) => s.ring.reverse());
  const n = secs[0].ring.length;
  const last = secs.length - 1;
  const rows: Sec[] = [
    { y: secs[0].y, ring: inset(secs[0].ring, bevel) },
    { y: secs[0].y + bevel, ring: secs[0].ring },
    ...secs.slice(1, last),
    { y: secs[last].y - bevel, ring: secs[last].ring },
    { y: secs[last].y, ring: inset(secs[last].ring, bevel) },
  ];
  const t: Tri = { p: [], wear: [] };
  const at = (i: number, j: number): P3 => {
    const q = rows[i].ring[j % n];
    return [q[0], rows[i].y, q[1]];
  };
  for (let i = 0; i < rows.length - 1; i++) {
    const rim = i === 0 || i === rows.length - 2;
    for (let j = 0; j < n; j++) {
      const a = at(i, j);
      const b = at(i, j + 1);
      const narrow = Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.062;
      const w = rim ? 1 : narrow ? 0.8 : 0;
      emit(t, a, at(i + 1, j), b, w);
      emit(t, b, at(i + 1, j), at(i + 1, j + 1), w);
    }
  }
  for (const [i, up] of [
    [0, false],
    [rows.length - 1, true],
  ] as [number, boolean][]) {
    const faces = THREE.ShapeUtils.triangulateShape(
      rows[i].ring.map((p) => new THREE.Vector2(p[0], p[1])),
      []
    );
    for (const [a, b, c] of faces) up ? emit(t, at(i, a), at(i, c), at(i, b), 0) : emit(t, at(i, a), at(i, b), at(i, c), 0);
  }
  return finish(t, crease);
}

/** flat plate from an outline in (x, y), centred in z, with chamfered faces */
export function plate(pts: P2[], depth: number, bevel = 0.014) {
  const b = Math.min(bevel, depth * 0.45);
  // loft works along y; stand the outline up so the plate faces +z
  const g = loft(
    [
      { y: -depth / 2, ring: pts.map(([x, y]) => [x, -y] as P2) },
      { y: depth / 2, ring: pts.map(([x, y]) => [x, -y] as P2) },
    ],
    b
  );
  g.rotateX(PI / 2);
  return g;
}

/** a profile in (z, y) given real width along x: feet, crests, blades */
export function profile(pts: P2[], width: number, bevel = 0.014) {
  const g = plate(
    pts.map(([z, y]) => [-z, y] as P2),
    width,
    bevel
  );
  g.rotateY(PI / 2);
  return g;
}

/** box with all twelve edges chamfered */
export const block = (w: number, h: number, d: number, c = 0.016) => {
  const k = Math.min(c, w * 0.3, h * 0.3, d * 0.3);
  return loft(
    [
      { y: -h / 2, ring: oct(w, d, k) },
      { y: h / 2, ring: oct(w, d, k) },
    ],
    k
  );
};

/** turned part: profile given as [radius, y] from bottom to top */
export function turned(prof: P2[], seg = 24, crease = 0.55) {
  const t: Tri = { p: [], wear: [] };
  const at = (i: number, j: number): P3 => {
    const a = (j / seg) * PI * 2;
    return [prof[i][0] * Math.cos(a), prof[i][1], prof[i][0] * Math.sin(a)];
  };
  for (let i = 0; i < prof.length - 1; i++) {
    const [r0, y0] = prof[i];
    const [r1, y1] = prof[i + 1];
    const w = Math.abs(r1 - r0) > 0.002 && Math.abs(y1 - y0) > 0.002 && Math.hypot(r1 - r0, y1 - y0) < 0.04 ? 1 : 0;
    for (let j = 0; j < seg; j++) {
      if (r0 > 1e-5) emit(t, at(i, j), at(i + 1, j), at(i, j + 1), w);
      if (r1 > 1e-5) emit(t, at(i, j + 1), at(i + 1, j), at(i + 1, j + 1), w);
    }
  }
  return finish(t, crease);
}

/** chamfered cylinder along y */
export const rod = (r: number, h: number, seg = 18, c = 0.01, r2 = r) => {
  const k = Math.min(c, r * 0.3, h * 0.3);
  return turned(
    [
      [0, -h / 2],
      [r - k, -h / 2],
      [r, -h / 2 + k],
      [r2, h / 2 - k],
      [r2 - k, h / 2],
      [0, h / 2],
    ],
    seg
  );
};

/** flat ring along y */
export const collar = (ro: number, ri: number, h: number, seg = 28, c = 0.01) =>
  turned(
    [
      [ri, -h / 2],
      [ro - c, -h / 2],
      [ro, -h / 2 + c],
      [ro, h / 2 - c],
      [ro - c, h / 2],
      [ri, h / 2],
      [ri, -h / 2],
    ],
    seg
  );

/** spur gear lying in the xz plane */
export const gear = (r: number, teeth: number, h: number) => {
  const ring: P2[] = [];
  for (let i = 0; i < teeth; i++) {
    for (const [k, q] of [
      [0, r * 0.88],
      [0.22, r],
      [0.5, r],
      [0.72, r * 0.88],
    ]) {
      const a = ((i + k) / teeth) * PI * 2;
      ring.push([Math.cos(a) * q, Math.sin(a) * q]);
    }
  }
  return loft(
    [
      { y: -h / 2, ring },
      { y: h / 2, ring },
    ],
    0.004
  );
};

/** hose along a spline; ribbed hoses get a corrugated outer skin */
export function hose(pts: P3[], r: number, ribbed = false) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const len = curve.getLength();
  const segs = ribbed ? Math.max(12, Math.round(len / (r * 0.55))) : Math.max(10, Math.round(len / 0.05));
  const g = new THREE.TubeGeometry(curve, segs, r, 7, false);
  if (ribbed) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const c = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      curve.getPointAt(i / segs, c);
      for (let j = 0; j <= 7; j++) {
        const k = i * 8 + j;
        v.fromBufferAttribute(pos, k)
          .sub(c)
          .multiplyScalar(i % 2 ? 1.12 : 0.82)
          .add(c);
        pos.setXYZ(k, v.x, v.y, v.z);
      }
    }
    g.computeVertexNormals();
  }
  const out = g.toNonIndexed();
  out.setAttribute("wear", new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count), 1));
  return out;
}

/* ---------------- assembly ---------------- */

export type Flap = { o: THREE.Object3D; slide: boolean; axis: Axis; amt: number; base: number; a0: number; a1: number; c0: number; c1: number };

const Y_UP = new THREE.Vector3(0, 1, 0);

/**
 * Collects parts for one rigid limb and fuses them into a single mesh per material, so a limb can carry
 * hundreds of parts for a handful of draw calls. Limbs are modelled once, for the robot's left side
 * (outer side = +x); `mirror` flips the finished geometry for the other side.
 */
export class Asm {
  readonly group = new THREE.Group();
  readonly flaps: Flap[] = [];
  readonly meshes: THREE.Mesh[] = [];
  private bins = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private subs: Asm[] = [];
  private readonly mirror: boolean;
  private readonly origin: P3;
  constructor(mirror = false, origin: P3 = [0, 0, 0]) {
    this.mirror = mirror;
    this.origin = origin;
  }

  add(geo: THREE.BufferGeometry, mat: THREE.Material, p: P3 = [0, 0, 0], r: P3 | THREE.Quaternion = [0, 0, 0], s = 1) {
    const q = r instanceof THREE.Quaternion ? r : new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(p[0] - this.origin[0], p[1] - this.origin[1], p[2] - this.origin[2]), q, new THREE.Vector3(s, s, s));
    const g = geo.clone().applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "wear") g.deleteAttribute(k);
    const list = this.bins.get(mat);
    if (list) list.push(g);
    else this.bins.set(mat, [g]);
    return this;
  }

  /** the same part on both sides of the centre line */
  pair(geo: THREE.BufferGeometry, mat: THREE.Material, p: P3, r: P3 = [0, 0, 0], s = 1) {
    this.add(geo, mat, p, r, s);
    const g = flipX(geo.clone());
    this.add(g, mat, [-p[0], p[1], p[2]], [r[0], -r[1], -r[2]], s);
    return this;
  }

  /** a part modelled along y, stretched between two points */
  between(geo: (len: number) => THREE.BufferGeometry, mat: THREE.Material, a: P3, b: P3) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const d = vb.clone().sub(va);
    const len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(Y_UP, d.normalize());
    const c = va.add(vb).multiplyScalar(0.5);
    return this.add(geo(len), mat, [c.x, c.y, c.z], q);
  }

  /** armour that hinges open about `pivot` while the limb travels; parts go on in the limb's own coordinates */
  flap(pivot: P3, axis: Axis, ang: number, delay = 0) {
    const s = new Asm(this.mirror, pivot);
    this.subs.push(s);
    this.flaps.push({ o: s.group, slide: false, axis, amt: this.mirror && axis !== 0 ? -ang : ang, base: 0, a0: 0, a1: 0, c0: delay, c1: delay });
    return s;
  }

  /** a sub-assembly that rides out along y while the limb travels */
  slide(dist: number, delay = 0) {
    const s = new Asm(this.mirror);
    this.subs.push(s);
    this.flaps.push({ o: s.group, slide: true, axis: 1, amt: dist, base: 0, a0: 0, a1: 0, c0: delay, c1: delay });
    return s;
  }

  build() {
    for (const [mat, list] of this.bins) {
      let g = mergeGeometries(list, false)!;
      list.forEach((x) => x.dispose());
      g = tessellate(g, 0.2);
      if (this.mirror) flipX(g);
      g.setAttribute("occ", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1));
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      this.meshes.push(m);
    }
    this.bins.clear();
    for (const s of this.subs) {
      s.build();
      s.group.position.set(s.origin[0] * (this.mirror ? -1 : 1), s.origin[1], s.origin[2]);
      this.group.add(s.group);
      this.meshes.push(...s.meshes);
      this.flaps.push(...s.flaps);
    }
    return this;
  }
}

/** mirrors a non-indexed geometry through x = 0, keeping its faces outward */
function flipX(g: THREE.BufferGeometry) {
  for (const k of ["position", "normal"]) {
    const a = g.attributes[k].array as Float32Array;
    for (let i = 0; i < a.length; i += 9) {
      a[i] = -a[i];
      a[i + 3] = -a[i + 3];
      a[i + 6] = -a[i + 6];
      for (let j = 0; j < 3; j++) {
        const t = a[i + 3 + j];
        a[i + 3 + j] = a[i + 6 + j];
        a[i + 6 + j] = t;
      }
    }
  }
  const w = g.attributes.wear?.array as Float32Array | undefined;
  if (w)
    for (let i = 0; i < w.length; i += 3) {
      const t = w[i + 1];
      w[i + 1] = w[i + 2];
      w[i + 2] = t;
    }
  return g;
}

/** splits long triangles so baked shadowing has vertices to live on */
function tessellate(g: THREE.BufferGeometry, max: number) {
  const P = g.attributes.position.array;
  const N = g.attributes.normal.array;
  const W = g.attributes.wear.array;
  const p: number[] = [];
  const n: number[] = [];
  const w: number[] = [];
  type V = [number, number, number, number, number, number, number];
  const mid = (a: V, b: V) => a.map((x, i) => (x + b[i]) / 2) as V;
  const d2 = (a: V, b: V) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const m2 = max * max;
  const put = (a: V, b: V, c: V, depth: number) => {
    const ab = d2(a, b);
    const bc = d2(b, c);
    const ca = d2(c, a);
    const L = Math.max(ab, bc, ca);
    if (L <= m2 || depth > 7) {
      for (const v of [a, b, c]) {
        p.push(v[0], v[1], v[2]);
        n.push(v[3], v[4], v[5]);
        w.push(v[6]);
      }
      return;
    }
    if (L === ab) {
      const q = mid(a, b);
      put(a, q, c, depth + 1);
      put(q, b, c, depth + 1);
    } else if (L === bc) {
      const q = mid(b, c);
      put(a, b, q, depth + 1);
      put(a, q, c, depth + 1);
    } else {
      const q = mid(c, a);
      put(a, b, q, depth + 1);
      put(q, b, c, depth + 1);
    }
  };
  const get = (i: number): V => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], W[i]];
  for (let i = 0; i < W.length; i += 3) {
    const a = get(i);
    const b = get(i + 1);
    const c = get(i + 2);
    // slivers on a chamfer don't need it
    put(a, b, c, a[6] > 0 ? 5 : 0);
  }
  g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
  out.setAttribute("wear", new THREE.Float32BufferAttribute(w, 1));
  return out;
}

/* ---------------- baked contact shadowing ---------------- */

/**
 * Voxel ambient occlusion for the assembled robot. Everything is dropped into a coarse grid in its final
 * pose, then each vertex looks outward and records how much of its view is blocked. Costs nothing per
 * frame and is what makes stacked plates read as separate pieces of metal.
 *
 * Returned as a list of short jobs, so the caller can run them in idle time instead of freezing the page.
 */
export function bakeOcclusion(solids: { o: THREE.Object3D; m: THREE.Matrix4 }[]): (() => void)[] {
  const S = 0.05;
  const x0 = -3;
  const y0 = -0.1;
  const z0 = -2.2;
  const nx = 120;
  const ny = 150;
  const nz = 88;
  const grid = new Uint8Array(nx * ny * nz);
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const mark = (x: number, y: number, z: number) => {
    const i = Math.floor((x - x0) / S);
    const j = Math.floor((y - y0) / S);
    const k = Math.floor((z - z0) / S);
    if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) grid[i + nx * (j + ny * k)] = 1;
  };
  const each = (list: { o: THREE.Object3D; m: THREE.Matrix4 }[], fn: (m: THREE.Mesh, w: THREE.Matrix4) => void) => {
    for (const { o, m } of list) {
      const walk = (n: THREE.Object3D, parent: THREE.Matrix4) => {
        for (const c of n.children) {
          const w = parent.clone().multiply(new THREE.Matrix4().compose(c.position, c.quaternion, c.scale));
          const mesh = c as THREE.Mesh;
          if (mesh.isMesh && !(mesh.material as THREE.Material).transparent) fn(mesh, w);
          walk(c, w);
        }
      };
      walk(o, m);
    }
  };
  const jobs: (() => void)[] = [];
  for (const solid of solids) jobs.push(() => each([solid], (mesh, w) => {
    const pos = mesh.geometry.attributes.position;
    const idx = mesh.geometry.index;
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(w);
      const L = Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0]));
      const n = Math.min(40, Math.max(1, Math.ceil(L / (S * 0.8))));
      for (let a = 0; a <= n; a++)
        for (let b = 0; b <= n - a; b++) {
          const s = a / n;
          const t = b / n;
          const u = 1 - s - t;
          mark(v[0].x * u + v[1].x * s + v[2].x * t, v[0].y * u + v[1].y * s + v[2].y * t, v[0].z * u + v[1].z * s + v[2].z * t);
        }
    }
  }));
  // directions spread evenly over the sphere (golden spiral)
  const dirs: P3[] = [];
  for (let i = 0; i < 22; i++) {
    const y = 1 - ((i + 0.5) / 22) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  const steps: P2[] = [
    [0.1, 1],
    [0.18, 0.85],
    [0.3, 0.6],
    [0.46, 0.35],
  ];
  const nm = new THREE.Matrix3();
  for (const solid of solids) jobs.push(() => each([solid], (mesh, w) => {
    const occ = mesh.geometry.attributes.occ as THREE.BufferAttribute | undefined;
    if (!occ) return;
    const pos = mesh.geometry.attributes.position;
    const nor = mesh.geometry.attributes.normal;
    nm.getNormalMatrix(w);
    for (let i = 0; i < pos.count; i++) {
      const p = v[0].fromBufferAttribute(pos, i).applyMatrix4(w);
      const n = v[1].fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      let sum = 0;
      let tot = 0;
      for (const d of dirs) {
        const c = d[0] * n.x + d[1] * n.y + d[2] * n.z;
        if (c < 0.12) continue;
        tot += c;
        for (const [dist, wt] of steps) {
          const a = Math.floor((p.x + n.x * 0.05 + d[0] * dist - x0) / S);
          const b = Math.floor((p.y + n.y * 0.05 + d[1] * dist - y0) / S);
          const e = Math.floor((p.z + n.z * 0.05 + d[2] * dist - z0) / S);
          if (a >= 0 && b >= 0 && e >= 0 && a < nx && b < ny && e < nz && grid[a + nx * (b + ny * e)]) {
            sum += c * wt;
            break;
          }
        }
      }
      occ.setX(i, tot ? sum / tot : 0);
    }
    occ.needsUpdate = true;
  }));
  return jobs;
}

/* ---------------- weathering ---------------- */

// Bare metal and clearcoat throw pin-point glints far brighter than any lamp. Holding them just under the
// glow threshold (hue kept) means only things that are actually lit can bloom.
const CAP = `outgoingLight *= min(1.0, 1.9 / max(1e-4, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))));
#include <opaque_fragment>`;
export function capGlints(...mats: THREE.Material[]) {
  for (const m of mats) {
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", CAP);
    };
    m.customProgramCacheKey = () => "cap1";
  }
}

export type WeatherMaps = { noise: THREE.DataTexture; relief: THREE.DataTexture; dispose: () => void };

/**
 * Two tileable maps drive every surface.
 *   noise   R = fine break-up (chips, scratches)   G = broad blotches (grime)
 *   relief  R = castings: raised panels, seams, fasteners   G = engraved lines on armour   BA = slope of R
 */
export function weatherMap(): WeatherMaps {
  const N = 512;
  const rand = rng(77);
  const noise = (periods: number[]) => {
    const f = new Float32Array(N * N);
    let amp = 1;
    let sum = 0;
    for (const P of periods) {
      const lat = new Float32Array(P * P);
      for (let i = 0; i < lat.length; i++) lat[i] = rand();
      const cell = N / P;
      const xi = new Int32Array(N);
      const xf = new Float32Array(N);
      for (let x = 0; x < N; x++) {
        const q = x / cell;
        xi[x] = Math.floor(q);
        const t = q - xi[x];
        xf[x] = t * t * (3 - 2 * t);
      }
      for (let y = 0; y < N; y++) {
        const r0 = xi[y] * P;
        const r1 = ((xi[y] + 1) % P) * P;
        const ty = xf[y];
        for (let x = 0; x < N; x++) {
          const a = xi[x];
          const b = (a + 1) % P;
          const t = xf[x];
          const u = lat[r0 + a] + (lat[r0 + b] - lat[r0 + a]) * t;
          const w = lat[r1 + a] + (lat[r1 + b] - lat[r1 + a]) * t;
          f[y * N + x] += (u + (w - u) * ty) * amp;
        }
      }
      sum += amp;
      amp *= 0.6;
    }
    for (let i = 0; i < f.length; i++) f[i] /= sum;
    return f;
  };
  const fine = noise([8, 19, 43, 97]);
  const broad = noise([3, 7, 15, 34]);

  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#969696";
  g.fillRect(0, 0, N, N);
  // draw everything at all wrapped offsets so the tile has no seams
  const wrapDraw = (fn: () => void) => {
    for (const ox of [-N, 0, N])
      for (const oy of [-N, 0, N]) {
        g.save();
        g.translate(ox, oy);
        fn();
        g.restore();
      }
  };
  for (let i = 0; i < 34; i++) {
    const x = Math.floor(rand() * 16) * 32;
    const y = Math.floor(rand() * 16) * 32;
    const w = (1 + Math.floor(rand() * 4)) * 32;
    const h = (1 + Math.floor(rand() * 4)) * 32;
    const v = 118 + Math.floor(rand() * 90);
    const kind = rand();
    const cut = 8 + rand() * 12;
    wrapDraw(() => {
      g.beginPath();
      g.moveTo(x + cut, y + 3);
      g.lineTo(x + w - 3, y + 3);
      g.lineTo(x + w - 3, y + h - cut);
      g.lineTo(x + w - cut, y + h - 3);
      g.lineTo(x + 3, y + h - 3);
      g.lineTo(x + 3, y + cut);
      g.closePath();
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fill();
      g.lineWidth = 3.5;
      g.strokeStyle = "#262626";
      g.stroke();
      if (kind < 0.16) {
        g.fillStyle = "#303030";
        for (let k = 12; k < h - 16; k += 17) g.fillRect(x + 14, y + k, w - 28, 7);
      } else if (kind < 0.78) {
        for (const [bx, by] of [
          [x + 14, y + 14],
          [x + w - 14, y + 14],
          [x + 14, y + h - 14],
          [x + w - 14, y + h - 14],
        ]) {
          g.beginPath();
          g.arc(bx, by, 4, 0, PI * 2);
          g.fillStyle = "#e8e8e8";
          g.fill();
          g.lineWidth = 1.5;
          g.stroke();
        }
      }
    });
  }
  const panel = g.getImageData(0, 0, N, N).data;

  // engraved armour lines: long seams that jog at 45 degrees, a few hatches, rows of flush fasteners
  g.fillStyle = "#fff";
  g.fillRect(0, 0, N, N);
  g.strokeStyle = "#000";
  g.fillStyle = "#000";
  g.lineJoin = "miter";
  const path = (pts: P2[], w: number, close = false) =>
    wrapDraw(() => {
      g.lineWidth = w;
      g.beginPath();
      pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (close) g.closePath();
      g.stroke();
    });
  // seams run edge to edge and come back to where they started, so they meet across the tile
  for (const [base, jog, at, across] of [
    [90, 46, 150, true],
    [330, -38, 340, true],
    [70, 34, 260, false],
    [300, -52, 120, false],
  ] as [number, number, number, boolean][]) {
    const k = Math.abs(jog);
    const pts: P2[] = [
      [0, base],
      [at, base],
      [at + k, base + jog],
      [at + k + 80, base + jog],
      [at + 2 * k + 80, base],
      [N, base],
    ];
    path(across ? pts : pts.map(([x, y]) => [y, x] as P2), 3.6);
  }
  for (const [x, y, w, h, c0] of [
    [120, 190, 96, 62, 16],
    [380, 30, 70, 110, 14],
    [400, 410, 84, 54, 12],
    [180, 400, 60, 74, 14],
  ]) {
    path([[x + c0, y], [x + w, y], [x + w, y + h - c0], [x + w - c0, y + h], [x, y + h], [x, y + c0]], 3, true);
    wrapDraw(() => {
      for (const [bx, by] of [[x + c0 + 4, y + 11], [x + w - 11, y + 11], [x + 11, y + h - 11], [x + w - c0 - 4, y + h - 11]]) {
        g.beginPath();
        g.arc(bx, by, 3.2, 0, PI * 2);
        g.fill();
      }
    });
  }
  for (const [x, y, n, dx, dy] of [
    [30, 112, 6, 15, 0],
    [250, 300, 5, 0, 15],
    [350, 214, 7, 14, 0],
  ])
    wrapDraw(() => {
      for (let k = 0; k < n; k++) {
        g.beginPath();
        g.arc(x + dx * k, y + dy * k, 2.6, 0, PI * 2);
        g.fill();
      }
    });
  const lines = g.getImageData(0, 0, N, N).data;

  const byte = (v: number) => Math.max(0, Math.min(255, v));
  const a = new Uint8Array(N * N * 4);
  const b = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      a[i * 4] = byte((fine[i] - 0.5) * 440 + 128);
      a[i * 4 + 1] = byte((broad[i] - 0.5) * 420 + 128);
      a[i * 4 + 3] = 255;
      const px = (dx: number, dy: number) => panel[(((y + dy + N) % N) * N + ((x + dx + N) % N)) * 4];
      b[i * 4] = panel[i * 4];
      b[i * 4 + 1] = lines[i * 4];
      b[i * 4 + 2] = byte(128 + (px(1, 0) - px(-1, 0)) * 0.6);
      b[i * 4 + 3] = byte(128 + (px(0, 1) - px(0, -1)) * 0.6);
    }
  const make = (d: Uint8Array<ArrayBuffer>) => {
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  const maps = { noise: make(a), relief: make(b) };
  return {
    ...maps,
    dispose: () => {
      maps.noise.dispose();
      maps.relief.dispose();
    },
  };
}

/** 2x2 twill carbon under lacquer: each tow catches the light along its own direction */
export function weave<T extends THREE.MeshStandardMaterial>(mat: T): T {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWp;\nvarying vec3 vWn;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = position;\nvWn = normal;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform mat3 normalMatrix;\nvarying vec3 vWp;\nvarying vec3 vWn;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 wvA = abs(vWn);
        vec2 wvQ = (wvA.x > wvA.y && wvA.x > wvA.z ? vWp.zy : wvA.y > wvA.z ? vWp.xz : vWp.xy) / 0.011;
        float wvK = mod(floor(wvQ.x) + floor(wvQ.y), 4.0);
        bool wvWarp = wvK < 2.0;
        float wvNear = clamp(1.6 - length(fwidth(wvQ)) * 1.1, 0.0, 1.0);
        float wvT = (wvWarp ? fract(wvQ.x) : fract(wvQ.y)) - 0.5;
        diffuseColor.rgb *= mix(1.0, wvWarp ? 1.9 : 0.55, wvNear);
        vec3 wvD = (wvA.x > wvA.y && wvA.x > wvA.z ? (wvWarp ? vec3(0, 0, 1) : vec3(0, 1, 0)) : wvA.y > wvA.z ? (wvWarp ? vec3(1, 0, 0) : vec3(0, 0, 1)) : (wvWarp ? vec3(1, 0, 0) : vec3(0, 1, 0))) * wvT * 0.75 * wvNear;`
      )
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(normal + normalMatrix * wvD);")
      .replace("#include <opaque_fragment>", CAP);
  };
  mat.customProgramCacheKey = () => "weave1";
  return mat;
}

export type Weather = {
  /** how readily paint chips off edges, 0..1 */
  wear: number;
  /** how much dirt sits in crevices and blotches, 0..1 */
  grime: number;
  /** strength of the cast relief (structural steel only) */
  panel?: number;
  /** strength of the engraved panel lines (armour) */
  lines?: number;
  /** colour of the metal under the paint */
  bare?: number;
  /** deep lacquer over metal flake: colour thickens and darkens as the surface turns away */
  candy?: boolean;
  /** shared 0..1 dial: lets the car leave the showroom clean and the robot arrive battle-worn */
  amount?: { value: number };
};

/** adds chipped edges, grime, relief and baked occlusion to a standard or physical material */
export function weather<T extends THREE.MeshStandardMaterial>(mat: T, maps: WeatherMaps, o: Weather): T {
  const amount = o.amount ?? { value: 1 };
  mat.onBeforeCompile = (s) => {
    s.uniforms.wxMap = { value: maps.noise };
    s.uniforms.wxRel = { value: maps.relief };
    s.uniforms.wxK = { value: new THREE.Vector4(o.wear, o.grime, o.panel ?? 0, o.lines ?? 0) };
    s.uniforms.wxBare = { value: new THREE.Color(o.bare ?? 0x8f8a82) };
    s.uniforms.wxAmt = amount;
    s.uniforms.wxCandy = { value: o.candy ? 1 : 0 };
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float wear;\nattribute float occ;\nvarying vec3 vWp;\nvarying vec3 vWn;\nvarying vec2 vWx;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = position;\nvWn = normal;\nvWx = vec2(occ, wear);");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D wxMap;
        uniform sampler2D wxRel;
        uniform mat3 normalMatrix;
        uniform vec4 wxK;
        uniform vec3 wxBare;
        uniform float wxAmt;
        uniform float wxCandy;
        float wxHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        varying vec3 vWp;
        varying vec3 vWn;
        varying vec2 vWx;
        vec4 wxTri(vec3 p, vec3 w) {
          return texture2D(wxMap, p.zy) * w.x + texture2D(wxMap, p.xz) * w.y + texture2D(wxMap, p.xy) * w.z;
        }`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 wxFlake = vec3(0.0);
        if (wxCandy > 0.5) {
          float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
          vec3 base = diffuseColor.rgb;
          diffuseColor.rgb = mix(base * base * 0.42, base * 1.22, smoothstep(0.08, 0.92, ndv));
          // flake: tiny mirrors at random tilts, never drawn finer than the screen can show
          float px = length(fwidth(vWp));
          float cell = exp2(ceil(log2(max(px * 0.45, 0.0011))));
          vec3 id = floor(vWp / cell);
          wxFlake = (vec3(wxHash(id), wxHash(id + 19.7), wxHash(id + 47.3)) - 0.5) * 0.085 * clamp(1.25 - px * 130.0, 0.3, 1.0);
        }
        vec3 wxW = pow(abs(normalize(vWn)) + 1e-3, vec3(8.0));
        wxW /= wxW.x + wxW.y + wxW.z;
        vec4 wxF = wxTri(vWp * 1.7, wxW);
        // blotches stretch downward, the way oil and rain run
        vec4 wxC = wxTri(vWp * vec3(0.62, 0.3, 0.62) + 0.31, wxW);
        float wxOcc = clamp(vWx.x, 0.0, 1.0);
        float wxChip = smoothstep(0.0, 0.06, wxF.r + (wxC.g - 0.5) * 0.35 + vWx.y * 0.62 * wxK.x - mix(1.12, 0.9, wxK.x)) * wxAmt;
        float wxDirt = clamp((wxOcc * 1.05 + (wxC.g - 0.52) * 0.9 + (wxF.g - 0.5) * 0.25) * wxK.y, 0.0, 1.0) * wxAmt;
        // relief fades out before it gets finer than a pixel, so distant castings stay calm instead of sparkling
        float wxNear = clamp(1.3 - length(fwidth(vWp)) * 60.0, 0.0, 1.0);
        vec3 wxQ = vWp * 0.8 + 0.17;
        vec4 wxRx = texture2D(wxRel, wxQ.zy);
        vec4 wxRy = texture2D(wxRel, wxQ.xz);
        vec4 wxRz = texture2D(wxRel, wxQ.xy);
        vec4 wxP = wxRx * wxW.x + wxRy * wxW.y + wxRz * wxW.z;
        // slope of the relief, back in the part's own axes
        vec3 wxG = (vec3(0.0, wxRx.a, wxRx.b) * wxW.x + vec3(wxRy.b, 0.0, wxRy.a) * wxW.y + vec3(wxRz.b, wxRz.a, 0.0) * wxW.z);
        wxG -= (vec3(0.0, 0.5, 0.5) * wxW.x + vec3(0.5, 0.0, 0.5) * wxW.y + vec3(0.5, 0.5, 0.0) * wxW.z);
        wxG *= wxK.z * wxNear * wxAmt;
        diffuseColor.rgb *= mix(1.0, mix(0.95, 0.5 + wxP.r * 0.85, 0.35 + 0.65 * wxNear), step(0.001, wxK.z));
        float wxLine = (1.0 - wxP.g) * wxK.w * wxAmt;
        diffuseColor.rgb = mix(diffuseColor.rgb, wxBare, wxChip * 0.9);
        diffuseColor.rgb *= 1.0 - wxLine * 0.82;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.014, 0.011), wxDirt * 0.78);`
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp((1.0 - wxNear) * 0.1 + mix(roughnessFactor + (wxF.g - 0.5) * 0.34 * wxAmt, 0.36, wxChip) + wxDirt * 0.38, 0.08, 1.0);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.75, wxChip) * (1.0 - wxDirt * 0.55);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          vec3 g = normalMatrix * wxG;
          normal = normalize(normal + wxFlake);
          normal = normalize(normal - (g - dot(g, normal) * normal) * 1.5);
        }`
      )
      .replace(
        "#include <lights_physical_fragment>",
        `#include <lights_physical_fragment>
        // flake lies under lacquer, so it can't flare white at a glancing angle the way bare metal does; only the lacquer may
        material.specularF90 *= mix(1.0, 0.1, wxCandy);
        #ifdef USE_CLEARCOAT
          material.clearcoat *= (1.0 - wxChip) * (1.0 - wxDirt * 0.85) * (1.0 - wxLine);
          material.clearcoatRoughness = clamp(material.clearcoatRoughness + (wxF.g * 0.22 + 0.04) * wxAmt, 0.03, 1.0);
        #endif`
      )
      .replace("#include <opaque_fragment>", CAP)
      .replace(
        "#include <aomap_fragment>",
        `#include <aomap_fragment>
        {
          float ao = pow(1.0 - wxOcc * 0.92, 1.6);
          reflectedLight.indirectDiffuse *= ao;
          reflectedLight.indirectSpecular *= ao;
          reflectedLight.directDiffuse *= mix(1.0, ao, 0.45);
          reflectedLight.directSpecular *= mix(1.0, ao, 0.6);
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= ao;
            clearcoatSpecularDirect *= mix(1.0, ao, 0.6);
          #endif
        }`
      );
  };
  mat.customProgramCacheKey = () => "wx4";
  return mat;
}
