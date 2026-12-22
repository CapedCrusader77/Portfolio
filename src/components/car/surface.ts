/* ================================================================== *
 *  Bodywork as a single surface
 *
 *  The car is drawn the way a studio draws one: a handful of character
 *  lines run nose to tail (sill, rocker, scallop, shoulder, fender crown,
 *  hood valley, spine) and the skin is stretched between them. Doors,
 *  lamps, intakes and wheel arches are then cut out of that one skin, so
 *  every shut line fits and every opening has real depth.
 *
 *  Only the left half (x >= 0) is built; the other side is its mirror.
 *  z runs rear to nose, y up, metres.
 * ================================================================== */

export type P2 = [number, number];
/** x, y, z, nx, ny, nz */
export type Vert = [number, number, number, number, number, number];
export type Tri = [Vert, Vert, Vert];

export const FRONT = { z: 1.35, r: 0.345, arch: 0.388 };
export const REAR = { z: -1.35, r: 0.362, arch: 0.402 };
const NOSE_Z = 2.32;
const TAIL_Z = -2.22;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};

/** natural cubic spline: curvature-continuous, so highlights flow along the body without kinks */
function spline(xs: number[], ys: number[]) {
  const n = xs.length;
  const m = new Array<number>(n).fill(0);
  const u = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const s = (xs[i] - xs[i - 1]) / (xs[i + 1] - xs[i - 1]);
    const p = s * m[i - 1] + 2;
    m[i] = (s - 1) / p;
    const d = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) - (ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1]);
    u[i] = ((6 * d) / (xs[i + 1] - xs[i - 1]) - s * u[i - 1]) / p;
  }
  for (let i = n - 2; i >= 0; i--) m[i] = m[i] * m[i + 1] + u[i];
  return (x: number) => {
    let lo = 0;
    let hi = n - 1;
    const q = clamp(x, xs[0], xs[n - 1]);
    while (hi - lo > 1) {
      const k = (hi + lo) >> 1;
      if (xs[k] > q) hi = k;
      else lo = k;
    }
    const h = xs[hi] - xs[lo];
    const a = (xs[hi] - q) / h;
    const b = (q - xs[lo]) / h;
    return a * ys[lo] + b * ys[hi] + (((a * a * a - a) * m[lo] + (b * b * b - b) * m[hi]) * h * h) / 6;
  };
}

/* ---------------- character lines ---------------- */

const Z = [-2.22, -2.0, -1.7, -1.35, -1.0, -0.7, -0.35, 0.1, 0.55, 1.0, 1.35, 1.7, 2.0, 2.32];
// each line: half-widths and heights at the stations above; `k` = how soft the line is (small = a crisp crease)
const LINES: { x: number[] | number; y: number[]; k: number }[] = [
  // floor edge
  { x: [0.7, 0.74, 0.78, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.78], y: [0.2, 0.17, 0.14, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.13], k: 0.25 },
  // sill
  { x: [0.9, 0.93, 0.97, 0.99, 0.965, 0.935, 0.91, 0.9, 0.9, 0.925, 0.945, 0.925, 0.905, 0.9], y: [0.25, 0.22, 0.18, 0.155, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.155], k: 0.25 },
  // rocker crease
  { x: [0.935, 0.965, 1.0, 1.02, 0.995, 0.965, 0.945, 0.935, 0.935, 0.955, 0.985, 0.965, 0.94, 0.93], y: [0.37, 0.35, 0.32, 0.3, 0.28, 0.262, 0.245, 0.235, 0.235, 0.245, 0.255, 0.25, 0.24, 0.23], k: 0.16 },
  // scallop: draws the door in and feeds the side intake
  { x: [0.93, 0.96, 1.005, 1.03, 0.985, 0.895, 0.845, 0.855, 0.885, 0.94, 0.99, 0.96, 0.93, 0.91], y: [0.58, 0.58, 0.57, 0.555, 0.52, 0.47, 0.44, 0.43, 0.435, 0.47, 0.5, 0.44, 0.385, 0.33], k: 0.5 },
  // shoulder: the sharpest line on the car
  { x: [0.93, 0.955, 0.995, 1.02, 0.99, 0.945, 0.915, 0.91, 0.92, 0.955, 0.985, 0.955, 0.93, 0.9], y: [0.775, 0.785, 0.79, 0.785, 0.765, 0.74, 0.715, 0.7, 0.695, 0.705, 0.71, 0.635, 0.535, 0.425], k: 0.11 },
  // fender crown
  { x: [0.77, 0.79, 0.82, 0.835, 0.82, 0.8, 0.79, 0.79, 0.8, 0.82, 0.83, 0.8, 0.755, 0.68], y: [0.9, 0.915, 0.93, 0.93, 0.9, 0.855, 0.82, 0.8, 0.792, 0.812, 0.828, 0.752, 0.6, 0.458], k: 0.3 },
  // valley beside the spine
  { x: [0.46, 0.46, 0.46, 0.48, 0.5, 0.54, 0.56, 0.56, 0.56, 0.52, 0.49, 0.46, 0.42, 0.36], y: [0.915, 0.9, 0.88, 0.868, 0.86, 0.842, 0.825, 0.812, 0.8, 0.768, 0.702, 0.63, 0.54, 0.443], k: 0.42 },
  // spine edge
  { x: 0.13, y: [0.925, 0.908, 0.885, 0.87, 0.86, 0.845, 0.83, 0.82, 0.812, 0.782, 0.72, 0.655, 0.565, 0.458], k: 0.14 },
];
const LX = LINES.map((l) => (typeof l.x === "number" ? () => l.x as number : spline(Z, l.x)));
const LY = LINES.map((l) => spline(Z, l.y));
const N_ARC = 7; // samples round each line
const SHOULDER_J = 1 + 4 * N_ARC; // first sample of the shoulder's arc
export const U_COUNT = LINES.length * N_ARC + 2;

/** plan view: the nose bows forward, the tail is squarer */
const plan = (z: number) => {
  if (z > 1.7) return Math.pow(Math.max(0, 1 - Math.pow((z - 1.7) / (NOSE_Z - 1.7), 2.15)), 1 / 1.75);
  if (z < -1.75) return Math.pow(Math.max(0, 1 - Math.pow((-1.75 - z) / (-1.75 - TAIL_Z), 4.6)), 1 / 2.6);
  return 1;
};
/** side view of the two ends: the chin and the tail tuck under */
const rake = (y: number, z: number) => {
  if (z > 1.6) return -smooth((z - 1.6) / 0.7) * (y < 0.36 ? 2.3 * (0.36 - y) ** 2 : 1.4 * (y - 0.36) ** 2);
  if (z < -1.6) return smooth((-1.6 - z) / 0.6) * (y < 0.62 ? 0.95 * (0.62 - y) ** 2 : -0.35 * (y - 0.62) ** 2);
  return 0;
};

/** half cross-section, bottom centre to top centre, before the ends are raked */
function section(z: number): P2[] {
  const p = plan(z);
  const pts: P2[] = LINES.map((_, i) => [LX[i](z) * p, LY[i](z)]);
  const all: P2[] = [[0, pts[0][1]], ...pts, [0, pts[pts.length - 1][1] + 0.008]];
  const out: P2[] = [all[0]];
  for (let i = 1; i < all.length - 1; i++) {
    const k = LINES[i - 1].k;
    const a: P2 = [mix(all[i][0], all[i - 1][0], k), mix(all[i][1], all[i - 1][1], k)];
    const b: P2 = [mix(all[i][0], all[i + 1][0], k), mix(all[i][1], all[i + 1][1], k)];
    for (let s = 0; s < N_ARC; s++) {
      const t = s / (N_ARC - 1);
      const u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * all[i][0] + t * t * b[0], u * u * a[1] + 2 * u * t * all[i][1] + t * t * b[1]]);
    }
  }
  out.push(all[all.length - 1]);
  return out;
}

/** turns a grid of points into triangles with smooth normals. at(i, j): i along z, j around the section */
export function skin(ni: number, nj: number, at: (i: number, j: number) => [number, number, number]): Tri[] {
  const P: [number, number, number][][] = [];
  for (let i = 0; i < ni; i++) {
    const row: [number, number, number][] = [];
    for (let j = 0; j < nj; j++) row.push(at(i, j));
    P.push(row);
  }
  const V: Vert[][] = P.map((row, i) =>
    row.map((p, j) => {
      const u0 = row[Math.max(0, j - 1)];
      const u1 = row[Math.min(nj - 1, j + 1)];
      const z0 = P[Math.max(0, i - 1)][j];
      const z1 = P[Math.min(ni - 1, i + 1)][j];
      const a = [u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]];
      const b = [z1[0] - z0[0], z1[1] - z0[1], z1[2] - z0[2]];
      let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const l = Math.hypot(n[0], n[1], n[2]);
      n = l > 1e-9 ? n.map((x) => x / l) : [0, 0, 1];
      return [p[0], p[1], p[2], n[0], n[1], n[2]] as Vert;
    })
  );
  const out: Tri[] = [];
  for (let i = 0; i < ni - 1; i++)
    for (let j = 0; j < nj - 1; j++) {
      const [a, b, c, d] = [V[i][j], V[i][j + 1], V[i + 1][j], V[i + 1][j + 1]];
      out.push([a, b, c], [b, d, c]);
    }
  return out;
}

const spread = (z0: number, z1: number, n: number, end0: boolean, end1: boolean) =>
  // bunch samples toward an end that curls round, so its plan curve stays smooth
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const e = end0 && end1 ? 0.5 - 0.5 * Math.cos(t * Math.PI) : end0 ? 1 - Math.cos((t * Math.PI) / 2) : end1 ? Math.sin((t * Math.PI) / 2) : t;
    return mix(z0, z1, e);
  });

const deform = (p: P2, z: number): [number, number, number] => [p[0], p[1], z + rake(p[1], z)];

export function bodySkin(): Tri[] {
  const zs = [...spread(TAIL_Z, -1.75, 18, true, false), ...spread(-1.75, 1.7, 84, false, false).slice(1), ...spread(1.7, NOSE_Z, 26, false, true).slice(1)];
  const secs = zs.map(section);
  return skin(zs.length, U_COUNT, (i, j) => deform(secs[i][j], zs[i]));
}

/* ---------------- looking the surface up ---------------- */

const cache = new Map<number, P2[]>();
const sec = (z: number) => {
  const k = Math.round(z * 2000);
  let s = cache.get(k);
  if (!s) cache.set(k, (s = section(k / 2000)));
  return s;
};
/** undo the rake: which undeformed station does world z belong to, at height y */
const station = (z: number, y: number) => {
  let q = z;
  for (let i = 0; i < 4; i++) q = z - rake(y, q);
  return clamp(q, TAIL_Z + 0.001, NOSE_Z - 0.001);
};
const topOf = (s: P2[], x: number) => {
  for (let j = SHOULDER_J; j < s.length - 1; j++) if (x <= s[j][0] && x >= s[j + 1][0]) return mix(s[j][1], s[j + 1][1], (s[j][0] - x) / (s[j][0] - s[j + 1][0] || 1));
  return x > s[SHOULDER_J][0] ? s[SHOULDER_J][1] : s[s.length - 1][1];
};
const sideOf = (s: P2[], y: number) => {
  let best = 0;
  for (let j = 1; j < s.length - 1; j++) {
    const a = s[j];
    const b = s[j + 1];
    if ((y - a[1]) * (y - b[1]) <= 0 && a[1] !== b[1]) best = Math.max(best, mix(a[0], b[0], (y - a[1]) / (b[1] - a[1])));
  }
  return best;
};
/** height of the upper surface at (x, z) */
export function topY(x: number, z: number) {
  let y = topOf(sec(station(z, 0.7)), Math.abs(x));
  y = topOf(sec(station(z, y)), Math.abs(x));
  return y;
}
/** half-width of the body at (y, z) */
export const sideX = (y: number, z: number) => sideOf(sec(station(z, y)), y);
/** how far forward (or back) the skin reaches at (x, y) */
export function endZ(x: number, y: number, front: boolean) {
  let a = front ? 1.2 : -1.2;
  let b = front ? NOSE_Z - 0.001 : TAIL_Z + 0.001;
  const inside = (z: number) => {
    const s = sec(z);
    return y <= topOf(s, Math.abs(x)) + 1e-6 && sideOf(s, y) >= Math.abs(x);
  };
  for (let i = 0; i < 16; i++) {
    const m = (a + b) / 2;
    if (inside(m)) a = m;
    else b = m;
  }
  return a + rake(y, a);
}

/* ---------------- cockpit canopy ---------------- */

export const CANOPY = { z0: -1.92, z1: 1.05 };
const ROOF = spline([-1.92, -1.5, -1.0, -0.6, -0.2, 0.1, 0.4, 0.72, 1.05], [0.9, 0.965, 1.045, 1.105, 1.135, 1.122, 1.063, 0.945, 0.775]);
const WAIST = spline([-1.92, -1.6, -1.2, -0.8, -0.35, 0.15], [0.2, 0.36, 0.5, 0.625, 0.715, 0.735]);
/** half-width of the canopy where it meets the body */
export const canopyHalf = (z: number) => {
  if (z > 0.15) return 0.735 * Math.pow(Math.max(0, 1 - Math.pow((z - 0.15) / (CANOPY.z1 - 0.15), 2.5)), 0.5);
  return WAIST(z) * (z < -1.8 ? Math.sqrt(clamp((z - CANOPY.z0) / 0.12)) : 1);
};
export const CANOPY_U = 34;
export const RAIL_U = 15; // where the side glass turns into the roof
/** t: 0 at the body, 1 at the roof's centre line */
export function canopyAt(z: number, t: number): [number, number, number] {
  const b = canopyHalf(z);
  const y0 = topY(b, z) - 0.012;
  const y1 = Math.max(ROOF(z), topY(0, z) + 0.004);
  const h = y1 - y0;
  const c: P2[] = [
    [b, y0],
    [b * 0.965, y0 + h * 0.34],
    [b * 0.77, y0 + h * 0.86],
    [b * 0.42, y1 - h * 0.012],
    [0, y1],
  ];
  // uniform quadratic B-spline through the control line, pinned at both ends
  const s = t * 3;
  const i = Math.min(2, Math.floor(s));
  const f = s - i;
  const m = (a: P2, d: P2): P2 => [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
  const A = i === 0 ? c[0] : m(c[i], c[i + 1]);
  const B = c[i + 1];
  const C = i === 2 ? c[4] : m(c[i + 1], c[i + 2]);
  const g = 1 - f;
  return [g * g * A[0] + 2 * g * f * B[0] + f * f * C[0], g * g * A[1] + 2 * g * f * B[1] + f * f * C[1], z];
}
export function canopySkin(z0: number, z1: number, j0: number, j1: number, n: number): Tri[] {
  const zs = spread(z0, z1, n, z0 <= CANOPY.z0 + 0.01, z1 >= CANOPY.z1 - 0.01);
  return skin(zs.length, j1 - j0 + 1, (i, j) => canopyAt(zs[i], (j0 + j) / (CANOPY_U - 1)));
}
/** plan outline of the canopy, used to open the body underneath it */
export function canopyOutline(shrink = 0.012): P2[] {
  const zs = spread(CANOPY.z0 + 0.01, CANOPY.z1 - 0.01, 40, true, true);
  const out: P2[] = zs.map((z) => [Math.max(0, canopyHalf(z) - shrink), z]);
  return out;
}

/* ---------------- cutting ---------------- */

const lerpV = (a: Vert, b: Vert, t: number): Vert => {
  const v = a.map((x, i) => x + (b[i] - x) * t) as Vert;
  const l = Math.hypot(v[3], v[4], v[5]) || 1;
  v[3] /= l;
  v[4] /= l;
  v[5] /= l;
  return v;
};
function half(poly: Vert[], f: (v: Vert) => number, sign: 1 | -1) {
  const out: Vert[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = f(a) * sign;
    const db = f(b) * sign;
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) out.push(lerpV(a, b, da / (da - db)));
  }
  return out;
}
const fan = (poly: Vert[], to: Tri[]) => {
  for (let i = 1; i + 1 < poly.length; i++) to.push([poly[0], poly[i], poly[i + 1]]);
};

/** keeps the part of a skin where f > 0 */
export function keep(tris: Tri[], f: (v: Vert) => number): Tri[] {
  const out: Tri[] = [];
  for (const t of tris) {
    const a = f(t[0]);
    const b = f(t[1]);
    const c = f(t[2]);
    if (a >= 0 && b >= 0 && c >= 0) out.push(t);
    else if (a >= 0 || b >= 0 || c >= 0) fan(half(t, f, 1), out);
  }
  return out;
}

export type View = "front" | "rear" | "side" | "top";
const AX: Record<View, [number, number]> = { front: [0, 1], rear: [0, 1], side: [2, 1], top: [0, 2] };

const ccw = (p: P2[]) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % p.length];
    a += x0 * y1 - x1 * y0;
  }
  return a < 0 ? p.slice().reverse() : p;
};

/** cuts a convex outline, seen from one side, out of a skin. Returns the hole's contents and what's left */
export function cut(tris: Tri[], view: View, outline: P2[], guard: (v: Vert) => boolean = () => true): { inside: Tri[]; outside: Tri[] } {
  const [ia, ib] = AX[view];
  const p = ccw(outline);
  const x0 = Math.min(...p.map((q) => q[0]));
  const x1 = Math.max(...p.map((q) => q[0]));
  const y0 = Math.min(...p.map((q) => q[1]));
  const y1 = Math.max(...p.map((q) => q[1]));
  const edges = p.map((a, i) => {
    const b = p[(i + 1) % p.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    return (v: Vert) => dx * (v[ib] - a[1]) - dy * (v[ia] - a[0]);
  });
  const inside: Tri[] = [];
  const outside: Tri[] = [];
  for (const t of tris) {
    if (
      Math.max(t[0][ia], t[1][ia], t[2][ia]) <= x0 ||
      Math.min(t[0][ia], t[1][ia], t[2][ia]) >= x1 ||
      Math.max(t[0][ib], t[1][ib], t[2][ib]) <= y0 ||
      Math.min(t[0][ib], t[1][ib], t[2][ib]) >= y1 ||
      !guard(t[0])
    ) {
      outside.push(t);
      continue;
    }
    let rest: Vert[] = t;
    const chips: Vert[][] = [];
    for (const e of edges) {
      const o = half(rest, e, -1);
      if (o.length > 2) chips.push(o);
      rest = half(rest, e, 1);
      if (rest.length < 3) break;
    }
    if (rest.length < 3) outside.push(t);
    else {
      chips.forEach((c) => fan(c, outside));
      fan(rest, inside);
    }
  }
  return { inside, outside };
}

/** rounds the corners of an outline; keeps convex shapes convex */
export function soften(p: P2[], r: number, n = 5): P2[] {
  const out: P2[] = [];
  p.forEach((c, i) => {
    const a = p[(i + p.length - 1) % p.length];
    const b = p[(i + 1) % p.length];
    const la = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const lb = Math.hypot(b[0] - c[0], b[1] - c[1]);
    const ka = Math.min(r, la * 0.48) / la;
    const kb = Math.min(r, lb * 0.48) / lb;
    const s: P2 = [mix(c[0], a[0], ka), mix(c[1], a[1], ka)];
    const e: P2 = [mix(c[0], b[0], kb), mix(c[1], b[1], kb)];
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const u = 1 - t;
      out.push([u * u * s[0] + 2 * u * t * c[0] + t * t * e[0], u * u * s[1] + 2 * u * t * c[1] + t * t * e[1]]);
    }
  });
  return out;
}
/** outline pulled in (or pushed out) by d */
export function shrink(outline: P2[], d: number): P2[] {
  const p = ccw(outline);
  return p.map((c, i) => {
    const a = p[(i + p.length - 1) % p.length];
    const b = p[(i + 1) % p.length];
    const la = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    const lb = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1;
    const n0: P2 = [-(c[1] - a[1]) / la, (c[0] - a[0]) / la];
    const n1: P2 = [-(b[1] - c[1]) / lb, (b[0] - c[0]) / lb];
    const k = Math.max(0.4, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [c[0] + ((n0[0] + n1[0]) / k) * d, c[1] + ((n0[1] + n1[1]) / k) * d];
  });
}

/** where an outline drawn in one view lands on the skin */
export function onSkin(view: View, a: number, b: number): [number, number, number] {
  if (view === "side") return [sideX(b, a), b, a];
  if (view === "top") return [a, topY(a, b), b];
  return [a, b, endZ(a, b, view === "front")];
}
const INWARD: Record<View, [number, number, number]> = { front: [0, 0, -1], rear: [0, 0, 1], side: [-1, 0, 0], top: [0, -1, 0] };

/** the walls of an opening: a sleeve from the outline on the skin straight inward */
export function sleeve(view: View, outline: P2[], depth: number, taper = 0, lift = 0): Tri[] {
  const p = ccw(outline);
  const q = taper ? shrink(p, taper) : p;
  const d = INWARD[view];
  const out: Tri[] = [];
  const dense: { o: [number, number, number]; i: [number, number, number] }[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    const qa = q[i];
    const qb = q[(i + 1) % p.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.03));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const s = onSkin(view, mix(a[0], b[0], t), mix(a[1], b[1], t));
      const e = onSkin(view, mix(qa[0], qb[0], t), mix(qa[1], qb[1], t));
      dense.push({ o: [s[0] - d[0] * lift, s[1] - d[1] * lift, s[2] - d[2] * lift], i: [e[0] + d[0] * depth, e[1] + d[1] * depth, e[2] + d[2] * depth] });
    }
  });
  for (let i = 0; i < dense.length; i++) {
    const a = dense[i];
    const b = dense[(i + 1) % dense.length];
    // openings that touch the centre line carry on into the other half: no wall there
    if (view !== "side" && a.o[0] < 0.002 && b.o[0] < 0.002) continue;
    const e1 = [b.o[0] - a.o[0], b.o[1] - a.o[1], b.o[2] - a.o[2]];
    const e2 = [a.i[0] - a.o[0], a.i[1] - a.o[1], a.i[2] - a.o[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    n = n.map((x) => x / l);
    const v = (p3: [number, number, number]): Vert => [p3[0], p3[1], p3[2], n[0], n[1], n[2]];
    out.push([v(a.o), v(b.o), v(a.i)], [v(b.o), v(b.i), v(a.i)]);
  }
  return out;
}

/** slides a piece of skin along an opening's axis, e.g. to back an intake with mesh */
export const sink = (tris: Tri[], view: View, depth: number): Tri[] => {
  const d = INWARD[view];
  return tris.map((t) => t.map((v) => [v[0] + d[0] * depth, v[1] + d[1] * depth, v[2] + d[2] * depth, v[3], v[4], v[5]]) as Tri);
};
/** the skin moved along its own normals; negative goes inside. `flip` turns it to face the cabin */
export const offset = (tris: Tri[], d: number, flip = false): Tri[] =>
  tris.map((t) => {
    const m = t.map((v) => (flip ? [v[0] + v[3] * d, v[1] + v[4] * d, v[2] + v[5] * d, -v[3], -v[4], -v[5]] : [v[0] + v[3] * d, v[1] + v[4] * d, v[2] + v[5] * d, v[3], v[4], v[5]])) as Tri;
    return flip ? [m[0], m[2], m[1]] : m;
  });

/** the wheel opening as an outline in side view: a half circle, open to the ground */
export const archOutline = (w: { z: number; r: number; arch: number }): P2[] => {
  const out: P2[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI;
    out.push([w.z + Math.cos(a) * w.arch, w.r + Math.sin(a) * w.arch]);
  }
  out.push([w.z - w.arch, -0.2], [w.z + w.arch, -0.2]);
  return out;
};

/** rolled lip round a wheel opening, turning in toward the tyre */
export function archLip(w: { z: number; r: number; arch: number }): Tri[] {
  const n = 56;
  const a0 = Math.asin(clamp((0.17 - w.r) / w.arch, -1, 1));
  const rows: [number, number][] = [
    [0.03, 0.0015],
    [0.018, 0.0105],
    [0.007, 0.0125],
    [0, 0.008],
    [-0.001, -0.012],
    [0, -0.06],
  ];
  return skin(n + 1, rows.length, (i, j) => {
    const a = mix(Math.PI - a0, a0, i / n);
    const [dr, dx] = rows[j];
    const r = w.arch + dr;
    const z = w.z + Math.cos(a) * r;
    const y = w.r + Math.sin(a) * r;
    return [sideX(y, z) + dx, y, z];
  }).map(([a, b, c]) => {
    const f = (v: Vert): Vert => [v[0], v[1], v[2], -v[3], -v[4], -v[5]];
    return [f(a), f(c), f(b)];
  });
}
