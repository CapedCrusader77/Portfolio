import { rng } from "../mech/kit";

/*
 * What a thousand lines can say. Every drawing gives each line the same number of points, so any drawing can turn into
 * the next. Units: the picture is about 2.8 wide and 2 tall, centred on 0, y down.
 */
export const N = 1000;
export const K = 40;
export type Drawing = { at: Float32Array; /** how brightly each line is drawn: 0 to 3, or 4 for one of the many that make up a ring */ lit: Uint8Array };

const PI = Math.PI;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const make = (fn: (i: number, put: (k: number, x: number, y: number) => void) => number): Drawing => {
  const at = new Float32Array(N * K * 2);
  const lit = new Uint8Array(N);
  for (let i = 0; i < N; i++) lit[i] = fn(i, (k, x, y) => ((at[(i * K + k) * 2] = x), (at[(i * K + k) * 2 + 1] = y)));
  return { at, lit };
};

/** a single thread: what the section starts from and goes back to */
export const thread = () => make((i, put) => {
  for (let k = 0; k < K; k++) put(k, -3.4 + (k / (K - 1)) * 5.4, 0.0015 * ((i % 9) - 4));
  return i % 3 ? 0 : 1;
});

/*
 * The ring every drawing settles into before the next one grows out of it. Each line is half a turn, so there are
 * always N / 2 of them side by side: which line starts where can change at rest without anything showing.
 */
export const RING = 0.66;
const arc = (put: (k: number, x: number, y: number) => void, start: number, sweep: number, r: number) => {
  for (let k = 0; k < K; k++) {
    const a = start + (sweep * k) / (K - 1);
    put(k, Math.cos(a) * r, Math.sin(a) * r);
  }
};
const lane = (f: number) => RING + (f - 0.5) * 0.05;
/** starting points spread evenly round it */
export const ring = () => make((i, put) => (arc(put, (i / N) * PI * 2, PI, lane(((i * 377) % N) / N)), 4));
/** two halves, left to right over the top and under the bottom, each line on the side it's already on */
export const halves = (d: Drawing) => {
  const mid = (i: number) => d.at[(i * K + 24) * 2 + 1];
  const rank = new Uint16Array(N);
  Array.from({ length: N }, (_, i) => i).sort((a, b) => mid(a) - mid(b)).forEach((i, n) => (rank[i] = n));
  return make((i, put) => {
    const top = rank[i] < N / 2;
    const out = (top ? N / 2 - rank[i] : rank[i] - N / 2) / (N / 2);
    arc(put, PI, top ? PI : -PI, lane(out));
    return 4;
  });
};

/* ---- AI: a question becomes steps, steps go to sources, and what holds up meets in one answer ---- */
export const QUESTION = [-1.3, 0] as const;
export const ANSWER = [1.3, 0] as const;
export const STEPS = Array.from({ length: 5 }, (_, i) => [-0.52, (i - 2) * 0.36] as const);
/** sources that didn't hold up: their lines stop there */
const DROPPED = [2, 7, 12];
export const SOURCES = Array.from({ length: 14 }, (_, i) => ({ x: 0.42, y: (i - 6.5) * 0.143, dropped: DROPPED.includes(i) }));
export const thought = () => {
  const r = rng(3);
  return make((i, put) => {
    const a = i % 5;
    // a step mostly asks the sources nearest to it
    const b = Math.round(clamp((a / 4) * 13 + (r() + r() + r() - 1.5) * 7, 0, 13));
    const [s, d] = [STEPS[a], SOURCES[b]];
    const o = (r() - 0.5) * 2;
    const stop = d.dropped;
    const from = [QUESTION, s, [d.x, d.y], ANSWER] as const;
    const end = stop ? 0.66 + r() * 0.1 : 1;
    for (let k = 0; k < K; k++) {
      const t = (k / (K - 1)) * end * 3;
      const q = Math.min(2, Math.floor(t));
      const f = t - q;
      const [p, n] = [from[q], from[q + 1]];
      // bundled at every meeting point, loose in between
      const loose = Math.sin(f * PI) * 0.07 * o;
      put(k, p[0] + (n[0] - p[0]) * f, p[1] + (n[1] - p[1]) * smooth(f) + loose + o * 0.008);
    }
    return stop ? 0 : i % 6 ? 1 : 2;
  });
};

/* ---- security: a thousand attacks on a sandbox. A few find the gap; then the gap is gone ---- */
export const HALF = 0.56;
export const GAP = -0.52;
/** distance from the middle to the wall of the sandbox, a square with soft corners */
export const wall = (a: number, half = HALF) => half / Math.pow(Math.pow(Math.abs(Math.cos(a)), 7) + Math.pow(Math.abs(Math.sin(a)), 7), 1 / 7);
export const attack = (patched: boolean) => {
  const r = rng(8);
  return make((i, put) => {
    const through = i % 16 === 0;
    const a = through ? GAP + (r() - 0.5) * 0.1 : (i / N) * PI * 2 + (r() - 0.5) * 0.05;
    const R = wall(a) + 0.012;
    const [hx, hy] = [Math.cos(a) * R, Math.sin(a) * R];
    const far = 1.25 + r() * 0.65;
    const come = a + (r() - 0.5) * (through ? 0.5 : 0.42);
    const [fx, fy] = [Math.cos(come) * far, Math.sin(come) * far];
    const e = 0.01;
    // the wall's own direction here, to bounce off
    let [tx, ty] = [Math.cos(a + e) * wall(a + e) - Math.cos(a) * wall(a), Math.sin(a + e) * wall(a + e) - Math.sin(a) * wall(a)];
    const L = Math.hypot(tx, ty);
    (tx /= L), (ty /= L);
    let [dx, dy] = [hx - fx, hy - fy];
    const D = Math.hypot(dx, dy);
    (dx /= D), (dy /= D);
    const dot = dx * tx + dy * ty;
    const [bx, by] = [2 * dot * tx - dx, 2 * dot * ty - dy];
    const back = 0.12 + r() * r() * 0.5;
    const bend = (r() - 0.5) * 0.5;
    const w = r() * 6.3;
    const deep = 0.17 + r() * 0.13;
    const hit = 25;
    for (let k = 0; k < K; k++) {
      if (k <= hit) {
        const f = 1 - Math.pow(1 - k / hit, 1.6);
        put(k, fx + (hx - fx) * f, fy + (hy - fy) * f);
      } else {
        const f = (k - hit) / (K - 1 - hit);
        if (through && !patched) {
          // inside, it makes for the middle and winds round what it finds there
          const g = smooth(Math.min(1, f * 1.7));
          const s = w + f * 5;
          put(k, hx * (1 - g) + Math.cos(s) * deep * g, hy * (1 - g) + (Math.sin(s) * deep - 0.12) * g);
        } else put(k, hx + bx * back * f + tx * bend * back * f * f, hy + by * back * f + ty * bend * back * f * f);
      }
    }
    return through ? (patched ? 1 : 3) : i % 5 ? 1 : 2;
  });
};

/* ---- robotics: a thousand tries at one reach, before the arm itself moves ---- */
export const BASE = [-0.55, 0.92] as const;
export const ARM = [0.86, 0.74, 0.3] as const;
export const TARGET = [0.62, 0.02] as const;
/** shoulder, elbow, wrist and tip for a tip at x, y, with the last link pointing along `aim` */
export const reach = (x: number, y: number, aim: number) => {
  const [a, b, c] = ARM;
  let wx = x - Math.cos(aim) * c - BASE[0];
  let wy = y - Math.sin(aim) * c - BASE[1];
  const d0 = Math.hypot(wx, wy) || 1;
  const d = clamp(d0, 0.3, a + b - 0.004);
  (wx *= d / d0), (wy *= d / d0);
  const turn = Math.atan2(wy, wx) - Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const [sx, sy] = BASE;
  const [ex, ey] = [sx + Math.cos(turn) * a, sy + Math.sin(turn) * a];
  return [[sx, sy], [ex, ey], [sx + wx, sy + wy], [sx + wx + Math.cos(aim) * c, sy + wy + Math.sin(aim) * c]] as [number, number][];
};
export const tries = () => {
  const r = rng(12);
  const g = () => (r() + r() + r() + r() - 2) * 0.9;
  return make((i, put) => {
    const near = i % 5 === 0;
    const a = -2.3 + 2.3 * (i / N) + g() * 0.08;
    const far = 1.05 + r() * 0.72;
    const x = near ? TARGET[0] + g() * 0.07 : BASE[0] + Math.cos(a) * far;
    const y = near ? TARGET[1] + g() * 0.07 : BASE[1] + Math.sin(a) * far;
    const p = reach(x, Math.min(y, 0.86), near ? 0.5 + g() * 0.25 : a + 0.5 + g() * 0.5);
    for (let k = 0; k < K; k++) {
      const t = (k / (K - 1)) * 3;
      const q = Math.min(2, Math.floor(t + 1e-6));
      const f = t - q;
      put(k, p[q][0] + (p[q + 1][0] - p[q][0]) * f, p[q][1] + (p[q + 1][1] - p[q][1]) * f);
    }
    return near ? 2 : i % 3 ? 0 : 1;
  });
};
