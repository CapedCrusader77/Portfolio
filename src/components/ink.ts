import { clamp, smooth } from "./ui";

/* Drawings in the page's own ink: plain canvas, one colour, always about the words beside them. */
export type Hand = { x: number; y: number; on: number };

/** sizes a canvas to its box and hands back a context in CSS pixels, wiped clean */
export function wipe(cv: HTMLCanvasElement) {
  const [w, h] = [cv.clientWidth, cv.clientHeight];
  const r = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) (cv.width = Math.round(w * r)), (cv.height = Math.round(h * r));
  const g = cv.getContext("2d")!;
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}
const rnd = (i: number, k = 0) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/* ---------------- one dot for every one of something ---------------- */
export type Pile = { n: number; x: number; wide: number; /** how many have landed, 0 to 1 */ in: number; /** how far they've left */ out: number };
/** every pile uses the same dot, so the piles can be compared with each other */
export function dots(cv: HTMLCanvasElement, piles: Pile[], floor: number, hand: Hand) {
  const { g, w, h } = wipe(cv);
  const most = piles.reduce((a, p) => (p.n > a.n ? p : a));
  // the biggest pile fills the space above its number
  const pitch = Math.sqrt((most.wide * (floor - 96)) / most.n);
  const size = pitch * 0.62;
  for (const p of piles) {
    if (p.in <= 0 || p.out >= 1) continue;
    // two or five of anything would be lost in black
    g.fillStyle = p.n < 10 ? "#d98a10" : "#161817";
    g.beginPath();
    // small piles get a square of their own; the big one gets its full column
    const row = Math.min(Math.floor(most.wide / pitch), Math.max(2, Math.ceil(Math.sqrt(p.n) * 1.15)));
    for (let i = 0; i < p.n; i++) {
      const l = clamp((p.in * 1.35 - (i / p.n)) / 0.35);
      if (l <= 0) break;
      const e = 1 - (1 - l) * (1 - l) * (1 - l);
      let x = p.x + (i % row) * pitch + (1 - e) * (rnd(i) - 0.5) * 140;
      let y = floor - Math.floor(i / row) * pitch - (1 - e) * (180 + rnd(i, 1) * 260);
      if (p.out > 0) y -= p.out * h * 0.6 + smooth(clamp(p.out * 1.5 - rnd(i, 2) * 0.5)) * h * 0.5;
      if (hand.on > 0.01) {
        const dx = x - hand.x;
        const dy = y - hand.y;
        const d = dx * dx + dy * dy;
        if (d < 14400) {
          const q = (hand.on * 34 * Math.exp(-d / 2600)) / (Math.sqrt(d) + 1);
          (x += dx * q), (y += dy * q);
        }
      }
      if (y > -4 && x > -4 && x < w) g.rect(x, y, size, size);
    }
    g.fill();
  }
}

/* ---------------- how the work goes: four words, four drawings ---------------- */
type Draw = (put: (x: number, y: number, first: boolean) => void, w: number, h: number, t: number, grow: number) => void;

/** the maths: a surface, plotted line by line */
const model: Draw = (put, w, h, t, grow) => {
  const rows = 46;
  for (let j = 0; j < rows * grow; j++) {
    const v = j / (rows - 1);
    const near = 0.35 + v * v * 1.1;
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120 - 0.5) * 2;
      const [x, z] = [a * 9, (v - 0.45) * 13];
      const r = Math.hypot(x, z);
      const y = (Math.sin(r * 1.5 - t * 0.9) / (r + 1.6)) * 4.4;
      put(w / 2 + a * w * 0.74 * near, h * (0.2 + 0.78 * Math.pow(v, 1.35)) - y * h * 0.075 * near, i === 0);
    }
  }
};

/** the same throw, over and over, never starting quite the same: really stepped through, bounce by bounce */
let runs: Float32Array[] | null = null;
const simulate: Draw = (put, w, h, _t, grow) => {
  runs ??= Array.from({ length: 130 }, (_, i) => {
    const out: number[] = [];
    let [x, y, vx, vy] = [0, 0.78 + (rnd(i) - 0.5) * 0.05, 0.3 + (rnd(i, 1) - 0.5) * 0.05, 0.35 + (rnd(i, 2) - 0.5) * 0.24];
    const soft = 0.8 + (rnd(i, 3) - 0.5) * 0.12;
    for (let k = 0; k < 420 && x < 1.05; k++) {
      vy -= 1.5 * 0.009;
      (x += vx * 0.009), (y += vy * 0.009);
      if (y < 0) (y = -y), (vy = Math.abs(vy) * soft);
      if (k % 2 === 0) out.push(x, y);
    }
    return Float32Array.from(out);
  });
  for (const r of runs) {
    const n = Math.floor((r.length / 2) * grow);
    for (let k = 0; k < n; k++) put(r[k * 2] * w, h * 0.93 - r[k * 2 + 1] * h * 0.9, k === 0);
  }
};

/** what the sensors say: the same signal, each reading it with its own noise */
const truth = (a: number, t: number) => Math.sin(a * 7 + t * 0.7) * 0.5 + Math.sin(a * 15 - t * 0.5) * 0.2;
const reading = (j: number, i: number, t: number) => {
  const s = t * 5 + j * 13;
  const f = Math.floor(s);
  const u = s - f;
  return (rnd(i + j * 211, f % 97) * (1 - u) + rnd(i + j * 211, (f + 1) % 97) * u - 0.5) * 1.15;
};
const SENSORS = 9;
const integrate: Draw = (put, w, h, t, grow) => {
  for (let j = 0; j < SENSORS; j++) for (let i = 0; i <= 150 * grow; i++) put((i / 150) * w, h * 0.5 - (truth(i / 150, t) + reading(j, i, t)) * h * 0.34, i === 0);
};
/** and what they agree on, worked out from those same readings */
const fused = (w: number, h: number, t: number, grow: number, put: (x: number, y: number, first: boolean) => void) => {
  let est = 0;
  for (let i = 0; i <= 150 * grow; i++) {
    let m = 0;
    for (let j = 0; j < SENSORS; j++) m += reading(j, i, t) / SENSORS;
    est += (m - est) * 0.35;
    put((i / 150) * w, h * 0.5 - (truth(i / 150, t) + est) * h * 0.34, i === 0);
  }
};

/** out, measured, and round again: every lap a little tighter than the last */
const lap = (a: number, w: number, h: number, t: number) => {
  const n = a / (Math.PI * 2);
  const r = 1 - n * 0.031;
  const lean = Math.sin(t * 0.25) * 0.05 + n * 0.012;
  return [w / 2 + Math.cos(a + lean) * w * 0.47 * r, h / 2 + Math.sin(a - lean) * h * 0.45 * r] as const;
};
const LAPS = 15;
const deploy: Draw = (put, w, h, t, grow) => {
  const n = LAPS * 130;
  for (let i = 0; i <= n * grow; i++) put(...lap((i / n) * LAPS * Math.PI * 2, w, h, t), i === 0);
};
const DRAW = [model, simulate, integrate, deploy];

/** `grow` draws it in; `gone` 0 to 1 takes it away as the camera goes through the word */
export function step(cv: HTMLCanvasElement, i: number, ink: string, t: number, grow: number, gone: number, hand: Hand) {
  const { g, w, h } = wipe(cv);
  const a = 1 - gone;
  if (a <= 0.01) return;
  const zoom = 1 + gone * gone * 1.6;
  const put = (x: number, y: number, first: boolean) => {
    if (hand.on > 0.01) {
      const dx = x - hand.x;
      const dy = y - hand.y;
      const d = dx * dx + dy * dy;
      if (d < 40000) {
        const q = (hand.on * 46 * Math.exp(-d / 7000)) / (Math.sqrt(d) + 4);
        (x += dx * q), (y += dy * q);
      }
    }
    x = w / 2 + (x - w / 2) * zoom;
    y = h / 2 + (y - h / 2) * zoom;
    if (first) g.moveTo(x, y);
    else g.lineTo(x, y);
  };
  g.lineJoin = "round";
  g.strokeStyle = ink;
  g.lineWidth = 1;
  // fainter on a phone, where the same lines sit much closer together
  g.globalAlpha = a * [0.42, 0.24, 0.3, 0.42][i] * (w < 900 ? 0.55 : 1);
  g.beginPath();
  DRAW[i](put, w, h, t, grow);
  g.stroke();
  if (i === 2) {
    g.globalAlpha = a;
    g.strokeStyle = "#efa31a";
    g.lineWidth = 3;
    g.beginPath();
    fused(w, h, t, grow, put);
    g.stroke();
  }
  if (i === 3) {
    g.globalAlpha = a * grow;
    g.fillStyle = "#efa31a";
    for (let k = 0; k < 9; k++) {
      const [x, y] = lap(((t * 0.022 + k / 9) % 1) * LAPS * Math.PI * 2, w, h, t);
      g.beginPath();
      g.arc(w / 2 + (x - w / 2) * zoom, h / 2 + (y - h / 2) * zoom, 5, 0, 7);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}
