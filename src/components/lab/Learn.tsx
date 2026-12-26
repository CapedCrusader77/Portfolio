import { useRef, useState } from "react";
import { BRASS, C, STEEL, disc, useCanvas } from "./useCanvas";

/*
 * A small neural network (2 inputs, two hidden layers of 10, 1 output) trained in the browser with Adam.
 * The background is what it currently believes; the discs are the examples it has been shown.
 */
const SIZES = [2, 10, 10, 1];
type Point = { x: number; y: number; c: 0 | 1 };

class Net {
  w: Float64Array[] = [];
  m: Float64Array[] = [];
  v: Float64Array[] = [];
  g: Float64Array[] = [];
  a: Float64Array[] = SIZES.map((n) => new Float64Array(n));
  d: Float64Array[] = SIZES.map((n) => new Float64Array(n));
  t = 0;
  constructor() {
    for (let l = 1; l < SIZES.length; l++) {
      const n = SIZES[l] * (SIZES[l - 1] + 1);
      const k = Math.sqrt(3 / SIZES[l - 1]);
      this.w.push(Float64Array.from({ length: n }, () => (Math.random() * 2 - 1) * k));
      this.m.push(new Float64Array(n));
      this.v.push(new Float64Array(n));
      this.g.push(new Float64Array(n));
    }
  }
  run(x: number, y: number) {
    const { a, w } = this;
    a[0][0] = x;
    a[0][1] = y;
    for (let l = 1; l < SIZES.length; l++) {
      const n = SIZES[l - 1];
      for (let j = 0; j < SIZES[l]; j++) {
        const o = j * (n + 1);
        let s = w[l - 1][o + n];
        for (let i = 0; i < n; i++) s += w[l - 1][o + i] * a[l - 1][i];
        a[l][j] = l === SIZES.length - 1 ? 1 / (1 + Math.exp(-s)) : Math.tanh(s);
      }
    }
    return a[SIZES.length - 1][0];
  }
  /** one pass over every example; returns the mean cross-entropy */
  learn(points: Point[]) {
    const { a, d, w, g, m, v } = this;
    const L = SIZES.length - 1;
    let loss = 0;
    g.forEach((x) => x.fill(0));
    for (const p of points) {
      const y = this.run(p.x, p.y);
      loss -= Math.log(Math.max(1e-7, p.c ? y : 1 - y));
      d[L][0] = y - p.c;
      for (let l = L; l > 0; l--) {
        const n = SIZES[l - 1];
        d[l - 1].fill(0);
        for (let j = 0; j < SIZES[l]; j++) {
          const o = j * (n + 1);
          const e = d[l][j];
          for (let i = 0; i < n; i++) {
            g[l - 1][o + i] += e * a[l - 1][i];
            d[l - 1][i] += e * w[l - 1][o + i];
          }
          g[l - 1][o + n] += e;
        }
        if (l > 1) for (let i = 0; i < n; i++) d[l - 1][i] *= 1 - a[l - 1][i] ** 2;
      }
    }
    this.t++;
    const lr = 0.02 * Math.sqrt(1 - 0.999 ** this.t) / (1 - 0.9 ** this.t);
    for (let l = 0; l < L; l++)
      for (let i = 0; i < w[l].length; i++) {
        const q = g[l][i] / points.length + 0.0004 * w[l][i];
        m[l][i] = 0.9 * m[l][i] + 0.1 * q;
        v[l][i] = 0.999 * v[l][i] + 0.001 * q * q;
        w[l][i] -= (lr * m[l][i]) / (Math.sqrt(v[l][i]) + 1e-8);
      }
    return loss / points.length;
  }
}

/** two interleaved arms, a shape no straight line can split */
const start = (): Point[] =>
  Array.from({ length: 44 }, (_, i) => {
    const c = (i % 2) as 0 | 1;
    const k = Math.floor(i / 2) / 21;
    const a = k * 3.9 + c * Math.PI + 0.5;
    const r = 0.16 + k * 0.66;
    return { x: Math.cos(a) * r * 1.25, y: Math.sin(a) * r * 0.95, c };
  });

const G = 64;
export default function Learn() {
  const [side, setSide] = useState<0 | 1>(1);
  const s = useRef<{ net: Net; pts: Point[]; field: HTMLCanvasElement | null; done: number }>(null!);
  if (!s.current) s.current = { net: new Net(), pts: start(), field: null, done: 0 };
  const out = useRef<HTMLSpanElement>(null);
  const ref = useCanvas(
    ({ g, w, h }) => {
      const q = s.current;
      const k = Math.min(w, h * 1.3) / 2.3;
      let loss = 0;
      for (let i = 0; i < 5; i++) loss = q.net.learn(q.pts);
      const f = (q.field ??= Object.assign(document.createElement("canvas"), { width: G, height: G }));
      const fg = f.getContext("2d")!;
      const img = fg.createImageData(G, G);
      for (let j = 0; j < G; j++)
        for (let i = 0; i < G; i++) {
          const v = q.net.run((((i + 0.5) / G - 0.5) * w) / k, (((j + 0.5) / G - 0.5) * h) / k);
          const o = (j * G + i) * 4;
          const edge = Math.exp(-(((v - 0.5) / 0.09) ** 2)); // the boundary itself, drawn as a lit seam
          img.data[o] = 16 + 172 * v ** 1.4 + 70 * edge;
          img.data[o + 1] = 44 + 58 * v ** 1.4 + 90 * edge;
          img.data[o + 2] = 42 - 34 * v + 80 * edge;
          img.data[o + 3] = 255;
        }
      fg.putImageData(img, 0, 0);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(f, 0, 0, w, h);
      let right = 0;
      for (const p of q.pts) {
        const ok = q.net.run(p.x, p.y) > 0.5 === !!p.c;
        if (ok) right++;
        disc(g, w / 2 + p.x * k, h / 2 + p.y * k, 7.5, p.c ? BRASS : STEEL);
        if (!ok) {
          g.strokeStyle = C.light;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(w / 2 + p.x * k, h / 2 + p.y * k, 12, 0, Math.PI * 2);
          g.stroke();
        }
      }
      if (out.current) out.current.textContent = `${right} of ${q.pts.length} right, loss ${loss.toFixed(3)}, step ${q.net.t.toLocaleString("en")}`;
    },
    (p, w, h) => {
      const q = s.current;
      const k = Math.min(w, h * 1.3) / 2.3;
      q.pts.push({ x: (p.x - w / 2) / k, y: (p.y - h / 2) / k, c: side });
      if (q.pts.length > 110) q.pts.shift();
    }
  );
  return (
    <>
      <canvas ref={ref} className="bench__canvas" role="img" aria-label="A small neural network learning to separate steel and brass discs. Tap to add another example." style={{ cursor: "crosshair" }} />
      <p className="bench__read">
        <span ref={out}>Starting</span>
        <span className="bench__set">
          <button type="button" onClick={() => setSide(side ? 0 : 1)}>
            Adding {side ? "brass" : "steel"}
          </button>
          <button type="button" onClick={() => (s.current.net = new Net())}>
            Forget everything
          </button>
        </span>
      </p>
    </>
  );
}
