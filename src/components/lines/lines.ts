import { createTimeline, stagger } from "animejs";
import { createGL, rgb } from "./gl";
import { ANSWER, GAP, K, N, QUESTION, RING, SOURCES, STEPS, TARGET, attack, halves, reach, ring, thought, thread, tries, wall } from "./shapes";

/** the colours each topic runs through, left to right */
const AI = ["#ffb04a", "#ff4d4d", "#ff6fa3"];
const SECURITY = ["#c8f45c", "#1fcf9f", "#1fb6d6"];
const ROBOTICS = ["#ffdc55", "#ff8a1f", "#ff4a55"];
const PAPER = "#161817";
/** what's behind them: one per topic, then the plain page */
const GLOW = ["#2a1a1e", "#10292a", "#2b1d12", PAPER].map(rgb);
const LIT = [0.14, 0.25, 0.46, 0.95, 0.036];
/** the two moments at rest, when the ring changes colour and the lines swap places unseen */
const REST = [2, 6];
/** the whole section on anime's clock; the scroll moves the hand */
export const LENGTH = 16000;

export function createLines(canvas: HTMLCanvasElement, under: HTMLCanvasElement, says: HTMLElement[]) {
  const c = canvas.getContext("2d")!;
  const plan = thought();
  const draw = [thread(), plan, halves(plan), ring(), attack(false), attack(true), ring(), ring(), tries(), ring()];
  const gl = createGL(under, [AI, AI, AI, SECURITY, SECURITY, SECURITY, SECURITY, ROBOTICS, ROBOTICS, ROBOTICS], PAPER);
  // one value per change, 0 to 1; a line's place in the story is their sum
  const lines = Array.from({ length: N }, () => ({ s1: 0, s2: 0, s3: 0, s4: 0, s5: 0, s6: 0, s7: 0, s8: 0, s9: 0 }));
  const dots = [QUESTION, ...STEPS, ...SOURCES.map((s) => [s.x, s.y] as const), ANSWER].map(() => ({ r: 0 }));
  const v = { think: 0, box: 0, gap: 0, patch: 0, core: 0, arm: 0, runs: 0, blocked: 0, g1: 0, g2: 0, g3: 0, last: 1 };

  const tl = createTimeline({ autoplay: false, defaults: { ease: "inOutQuad" } });
  const from = { from: "center" as const };
  const flow = "inOutSine";
  // the thread opens into a plan
  tl.add(lines, { s1: 1, duration: 2000, ease: flow, delay: stagger(0.5) }, 100)
    .add(dots, { r: 1, duration: 700, ease: "outBack(1.6)", delay: stagger(45) }, 1400)
    .add(v, { think: 1, duration: 800 }, 2400)
    // the plan closes up into a ring, and the ring changes colour
    .add(v, { think: 0, duration: 500 }, 3700)
    .add(dots, { r: 0, duration: 600, ease: "inOutQuad", delay: stagger(14, from) }, 3800)
    .add(lines, { s2: 1, duration: 1500, ease: flow, delay: stagger(0.15, from) }, 4000)
    .add(lines, { s3: 1, duration: 800, ease: flow }, 5500)
    .add(v, { g1: 1, duration: 1400, ease: flow }, 5200)
    // attacks grow out of it, and it squares up into a sandbox
    .add(lines, { s4: 1, duration: 1700, ease: flow, delay: stagger(0.2) }, 6200)
    .add(v, { box: 1, duration: 1300, ease: "inOutQuad" }, 6700)
    .add(v, { core: 1, duration: 800, ease: "outBack(1.4)" }, 7300)
    .add(v, { gap: 1, duration: 500 }, 7500)
    .add(v, { blocked: 1, duration: 900, ease: "outQuad" }, 7500)
    // found, fixed, tried again
    .add(lines, { s5: 1, duration: 1100, ease: flow, delay: stagger(0.2) }, 8700)
    .add(v, { patch: 1, duration: 700, ease: "inOutQuad" }, 9200)
    // back to the ring
    .add(v, { core: 0, box: 0, gap: 0, duration: 800, ease: "inOutQuad" }, 10200)
    .add(lines, { s6: 1, duration: 1400, ease: flow, delay: stagger(0.15) }, 10200)
    .add(lines, { s7: 1, duration: 700, ease: flow }, 11600)
    .add(v, { g2: 1, duration: 1300, ease: flow }, 11300)
    // which unfolds into every way of making one reach
    .add(lines, { s8: 1, duration: 1700, ease: flow, delay: stagger(0.3) }, 12250)
    .add(v, { runs: 1, duration: 1300, ease: "outQuad" }, 12900)
    .add(v, { arm: 1, duration: 800, ease: "inOutQuad" }, 13700)
    .add(v, { arm: 0, duration: 500 }, 14900)
    .add(lines, { s9: 1, duration: 900, ease: flow, delay: stagger(0.1) }, 14900)
    .add(v, { g3: 1, duration: 1000, ease: flow }, 14950)
    .add(v, { last: 0, duration: 500, ease: "inQuad" }, 15450);
  says.forEach((el, i) => {
    const [a, b] = [[900, 3500], [6400, 9700], [12400, 14600]][i];
    const kids = [...el.children];
    el.style.visibility = "visible";
    tl.set(kids, { opacity: 0, translateY: 150 }, 0)
      .add(kids, { opacity: 1, translateY: 0, duration: 1100, ease: "outQuad", delay: stagger(160) }, a)
      .add(kids, { opacity: 0, translateY: -150, duration: 900, ease: "inQuad", delay: stagger(80) }, b);
  });

  let w = 1;
  let h = 1;
  let cx = 0;
  let cy = 0;
  let u = 1;
  let narrow = false;
  let d = 1;
  let ink: Record<"ai" | "security" | "robotics", CanvasGradient>;
  const across = (l: string[]) => {
    const g = c.createLinearGradient(cx - u * 1.25, cy - u * 0.55, cx + u * 1.25, cy + u * 0.55);
    l.forEach((x, i) => g.addColorStop(i / (l.length - 1), x));
    return g;
  };
  const resize = () => {
    w = canvas.clientWidth || 1;
    h = canvas.clientHeight || 1;
    d = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = under.width = Math.round(w * d);
    canvas.height = under.height = Math.round(h * d);
    c.setTransform(d, 0, 0, d, 0, 0);
    narrow = w < 900;
    u = narrow ? Math.min(w * 0.345, h * 0.25) : Math.min(w * 0.215, h * 0.44);
    cx = narrow ? w * 0.5 : w * 0.675;
    cy = h * (narrow ? 0.36 : 0.5);
    ink = { ai: across(AI), security: across(SECURITY), robotics: across(ROBOTICS) };
  };
  resize();

  const to = { x: 0, y: 0, on: 0 };
  const hand = { x: 0, y: 0, on: 0 };
  const tip = { x: TARGET[0], y: TARGET[1] };
  let hit = 9;
  const hitAt = { x: 0, y: 0 };
  const px = new Float32Array(N * K * 2);
  const how = new Float32Array(N * 4);
  const X = (x: number) => cx + x * u;
  const Y = (y: number) => cy + y * u;
  const disc = (x: number, y: number, r: number) => (c.beginPath(), c.arc(X(x), Y(y), Math.max(0, r), 0, 7));
  const label = (text: string, x: number, y: number, a: number, align: CanvasTextAlign = "center", strong = false) => {
    if (a <= 0.01) return;
    c.globalAlpha = a;
    c.fillStyle = "#f1f0ec";
    c.textAlign = align;
    c.font = `${strong ? 700 : 500} ${strong ? Math.max(15, u * 0.066) : Math.max(12, u * 0.046)}px Archivo, Arial, sans-serif`;
    c.fillText(text, X(x), Y(y));
    c.globalAlpha = 1;
  };
  const box = (a0: number, a1: number, grow = 0) => {
    c.beginPath();
    for (let i = 0; i <= 160; i++) {
      const a = a0 + ((a1 - a0) * i) / 160;
      // it starts as the ring and squares up
      const r = RING + (wall(a) - RING) * v.box + grow;
      c.lineTo(X(Math.cos(a) * r), Y(Math.sin(a) * r));
    }
  };

  return {
    resize,
    point(x: number, y: number, on: boolean) {
      to.x = (x - cx) / u;
      to.y = (y - cy) / u;
      to.on = on ? 1 : 0;
    },
    tap(x: number, y: number) {
      hitAt.x = (x - cx) / u;
      hitAt.y = (y - cy) / u;
      hit = 0;
    },
    draw(p: number, t: number, dt: number) {
      tl.seek(p * LENGTH);
      hit += dt;
      const e = 1 - Math.exp(-dt * 9);
      hand.x += (to.x - hand.x) * e;
      hand.y += (to.y - hand.y) * e;
      hand.on += (to.on - hand.on) * (1 - Math.exp(-dt * 5));

      c.globalAlpha = 1;
      c.clearRect(0, 0, w, h);
      c.lineJoin = c.lineCap = "round";
      const at = v.g1 + v.g2 + v.g3;
      const g = Math.min(2, Math.floor(at));
      const glow = GLOW[g].map((x, i) => x + (GLOW[g + 1][i] - x) * (at - g));

      // where every point is now: between two drawings, breathing a little, shying from the pointer
      const push = hand.on * (1 - v.arm);
      const ring = hit * 2.6;
      const wave = Math.exp(-hit * 2) * 0.16;
      const dim = (narrow ? 0.6 : 1) * v.last * (1 - v.arm * 0.4);
      // at the very end the ring draws in to a point
      const close = u * d * (0.25 + 0.75 * v.last);
      const [mx, my] = [cx * d, cy * d];
      for (let i = 0; i < N; i++) {
        const l = lines[i];
        const s = l.s1 + l.s2 + l.s3 + l.s4 + l.s5 + l.s6 + l.s7 + l.s8 + l.s9;
        const q = Math.min(8, Math.floor(s));
        const f = s - q;
        const m = REST.includes(q) ? (f < 0.5 ? 0 : 1) : f;
        const A = draw[q].at;
        const B = draw[q + 1].at;
        for (let k = 0; k < K; k++) {
          const o = (i * K + k) * 2;
          let x = A[o] + (B[o] - A[o]) * m;
          let y = A[o + 1] + (B[o + 1] - A[o + 1]) * m;
          if (push > 0.01) {
            const dx = x - hand.x;
            const dy = y - hand.y;
            const d = dx * dx + dy * dy;
            if (d < 0.16) {
              const z = (push * 0.12 * Math.exp(-d * 22)) / (Math.sqrt(d) + 0.02);
              (x += dx * z), (y += dy * z);
            }
          }
          if (wave > 0.004) {
            const dx = x - hitAt.x;
            const dy = y - hitAt.y;
            const d = Math.sqrt(dx * dx + dy * dy) + 1e-3;
            const z = (wave * Math.exp(-((d - ring) * (d - ring)) * 40)) / d;
            (x += dx * z), (y += dy * z);
          }
          px[o] = mx + x * close;
          px[o + 1] = my + y * close;
        }
        const la = draw[q].lit[i];
        const lb = draw[q + 1].lit[i];
        how[i * 4] = q;
        how[i * 4 + 1] = f;
        how[i * 4 + 2] = (LIT[la] + (LIT[lb] - LIT[la]) * f) * dim;
        how[i * 4 + 3] = (la === 3 ? 1 - f : 0) + (lb === 3 ? f : 0);
      }
      gl?.draw(px, how, [mx, my], u * d, Math.max(1, d * (narrow ? 0.75 : 1)), glow);

      // work travelling along the lines
      const l0 = lines[N >> 1];
      const run = Math.max(v.think, v.box, l0.s2 * (1 - l0.s4), l0.s6 * (1 - l0.s8));
      if (run > 0.02) {
        c.fillStyle = "#fff";
        for (let j = 0; j < 70; j++) {
          const i = (j * 137 + 11) % N;
          const at = ((t * (0.16 + (j % 7) * 0.02) + j * 0.618) % 1) * (K - 1);
          const k = Math.floor(at);
          const o = (i * K + k) * 2;
          const f = at - k;
          c.globalAlpha = run * 0.9 * Math.sin((at / (K - 1)) * Math.PI);
          c.beginPath();
          c.arc((px[o] + (px[o + 2] - px[o]) * f) / d || 0, (px[o + 1] + (px[o + 3] - px[o + 1]) * f) / d || 0, narrow ? 1.1 : 1.7, 0, 7);
          c.fill();
        }
      }
      c.globalAlpha = 1;

      /* ---- AI ---- */
      if (dots[0].r > 0.01) {
        const spots: [number, number, number, boolean][] = [[...QUESTION, 0.075, false], ...STEPS.map(([x, y]) => [x, y, 0.042, false] as [number, number, number, boolean]), ...SOURCES.map((s) => [s.x, s.y, 0.024, s.dropped] as [number, number, number, boolean]), [...ANSWER, 0.1, false]];
        spots.forEach(([x, y, r, off], i) => {
          const R = r * u * dots[i].r;
          disc(x, y, R);
          c.fillStyle = off ? PAPER : i === 0 || i === spots.length - 1 ? "#f1f0ec" : ink.ai;
          c.fill();
          c.lineWidth = off ? 1.5 : Math.max(2, u * 0.012);
          c.strokeStyle = off ? "#7d7a76" : PAPER;
          c.stroke();
        });
        // a tick in the answer
        const R = 0.1 * u * dots[dots.length - 1].r;
        c.strokeStyle = "#161817";
        c.lineWidth = Math.max(1.5, R * 0.2);
        c.beginPath();
        c.moveTo(X(ANSWER[0]) - R * 0.42, Y(0) + R * 0.02);
        c.lineTo(X(ANSWER[0]) - R * 0.1, Y(0) + R * 0.34);
        c.lineTo(X(ANSWER[0]) + R * 0.45, Y(0) - R * 0.34);
        c.stroke();
        label("Question", QUESTION[0], narrow ? 0.5 : 0.2, v.think, narrow ? "left" : "center");
        label("5 steps", STEPS[0][0], -0.86, v.think);
        label("14 sources, 3 dropped", SOURCES[0].x, -1.04, v.think);
        label("Answer", ANSWER[0], narrow ? 0.5 : 0.22, v.think, narrow ? "right" : "center", true);
      }

      /* ---- security ---- */
      if (v.box > 0.01) {
        const open = 0.085 * v.gap * (1 - v.patch);
        const a0 = GAP + open;
        c.globalAlpha = v.box;
        box(a0, a0 + Math.PI * 2 - open * 2);
        c.strokeStyle = ink.security;
        c.lineWidth = Math.max(3, u * 0.026);
        c.stroke();
        if (v.patch > 0.01) {
          box(GAP - 0.13 * v.patch, GAP + 0.13 * v.patch, 0.0);
          c.strokeStyle = "#f1f0ec";
          c.lineWidth = Math.max(4, u * 0.05);
          c.stroke();
          c.globalAlpha = 1;
        }
        // what's being kept safe
        const R = 0.13 * u * v.core;
        const hurt = v.gap * (1 - v.patch);
        c.save();
        c.translate(X(0), Y(-0.12));
        c.strokeStyle = c.fillStyle = hurt > 0.5 ? "#ff5a4d" : "#f1f0ec";
        c.lineWidth = R * 0.24;
        c.beginPath();
        c.arc(0, -R * 0.35, R * 0.56, Math.PI, 0);
        c.lineTo(R * 0.56, 0);
        c.moveTo(-R * 0.56, -R * 0.35);
        c.lineTo(-R * 0.56, 0);
        c.stroke();
        c.beginPath();
        c.roundRect(-R * 0.85, -R * 0.1, R * 1.7, R * 1.25, R * 0.2);
        c.fill();
        c.restore();
        const got = Math.round(63 * (1 - v.patch));
        label(`${(Math.round((N - got) * v.blocked)).toLocaleString("en-US")} blocked`, 0, 0.31, v.blocked * v.box, "center", true);
        label(v.patch > 0.5 ? "Gap patched" : `${got} got in`, 0, 0.43, v.blocked * v.box);
      }

      /* ---- robotics ---- */
      if (v.runs > 0.01) label(`${Math.round(N * v.runs).toLocaleString("en-US")} simulated tries`, -0.55, narrow ? 1.2 : 1.13, Math.min(1, v.runs * 3) * (1 - v.g3), "center", true);
      if (v.arm > 0.01) {
        // the real one: goes for the pointer, or keeps practising the reach
        const on = hand.on;
        const ix = TARGET[0] + Math.sin(t * 0.7) * 0.16;
        const iy = TARGET[1] + Math.sin(t * 1.1) * 0.14;
        const m = 1 - Math.exp(-dt * 6);
        tip.x += (ix + (Math.max(-1.6, Math.min(1.3, to.x)) - ix) * on - tip.x) * m;
        tip.y += (iy + (Math.max(-0.9, Math.min(0.7, to.y)) - iy) * on - tip.y) * m;
        const j = reach(tip.x, tip.y, 0.5 + (tip.x < -0.55 ? 2 : 0));
        const P = j.map(([x, y]) => [X(x), Y(y)]);
        c.globalAlpha = v.arm;
        const wide = [0.16, 0.13, 0.09].map((k) => k * u);
        for (let i = 0; i < 3; i++) {
          const [a, b] = [P[i], P[i + 1]];
          const l = [a[0] + (b[0] - a[0]) * v.arm, a[1] + (b[1] - a[1]) * v.arm];
          for (const [width, paint] of [[wide[i], ink.robotics], [wide[i] * 0.72, PAPER], [wide[i] * 0.1, ink.robotics]] as [number, string | CanvasGradient][]) {
            c.beginPath();
            c.moveTo(a[0], a[1]);
            c.lineTo(l[0], l[1]);
            c.lineWidth = width;
            c.strokeStyle = paint;
            c.stroke();
          }
        }
        P.slice(0, 3).forEach(([x, y], i) => {
          for (const [r, paint] of [[0.66, "#f1f0ec"], [0.4, PAPER], [0.16, "#f1f0ec"]] as [number, string][]) {
            c.beginPath();
            c.arc(x, y, wide[i] * r, 0, 7);
            c.fillStyle = paint;
            c.fill();
          }
        });
        // fingers
        const a = Math.atan2(P[3][1] - P[2][1], P[3][0] - P[2][0]);
        c.save();
        c.translate(P[3][0], P[3][1]);
        c.rotate(a);
        c.strokeStyle = "#f1f0ec";
        c.lineWidth = u * 0.026;
        const o = u * (0.055 + 0.018 * Math.sin(t * 2));
        for (const s of [-1, 1]) (c.beginPath(), c.moveTo(0, 0), c.lineTo(u * 0.02, o * s), c.lineTo(u * 0.12, o * 0.8 * s), c.stroke());
        c.restore();
        // the plinth it's bolted to
        c.fillStyle = "#f1f0ec";
        c.beginPath();
        c.roundRect(X(-0.55) - u * 0.17, Y(0.92) + u * 0.075, u * 0.34, u * 0.035, 3);
        c.fill();
        c.globalAlpha = 1;
      }
    },
    dispose() {
      tl.revert();
      gl?.dispose();
    },
  };
}
export type Lines = ReturnType<typeof createLines>;
