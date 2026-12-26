import { useEffect, useMemo, useRef, useState } from "react";
import run from "../../data/motionproof-run.json";

/*
 * One real MotionProof experiment: 1,000 virtual copies of a 33:1 planetary joint, each reversed once in MuJoCo.
 * Stored as [backlash in 0.01 mrad, direction error in µm], in the order they were simulated.
 */
const points = (run as [number, number][]).map(([b, e]) => ({ x: b / 100, y: e / 1000 }));
const sorted = points.map((p) => p.y).sort((a, b) => a - b);
const X: [number, number] = [4, 8.5];
const Y: [number, number] = [0, 3];
const PAD = { l: 44, r: 12, t: 14, b: 40 };

const passing = (limit: number) => {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (sorted[m] <= limit) lo = m + 1;
    else hi = m;
  }
  return lo;
};
/** 95% Wilson score interval, the one MotionProof reports */
const wilson = (k: number, n: number) => {
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h) * 100, Math.min(1, c + h) * 100];
};

export default function Limit() {
  const [limit, setLimit] = useState(2);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const limitRef = useRef(limit);
  const shown = useRef(0);
  const draw = useRef<() => void>(() => {});
  const [focus, setFocus] = useState(false);

  const n = points.length;
  const pass = useMemo(() => passing(limit), [limit]);
  const [lo, hi] = wilson(pass, n);

  useEffect(() => {
    limitRef.current = limit;
    draw.current();
  }, [limit]);

  useEffect(() => {
    const c = canvas.current!;
    const g = c.getContext("2d")!;
    let w = 0;
    let h = 0;
    let raf = 0;
    const px = (x: number) => PAD.l + ((x - X[0]) / (X[1] - X[0])) * (w - PAD.l - PAD.r);
    const py = (y: number) => h - PAD.b - ((y - Y[0]) / (Y[1] - Y[0])) * (h - PAD.t - PAD.b);
    draw.current = () => {
      if (!w) return;
      g.clearRect(0, 0, w, h);
      g.font = '700 14px Archivo, sans-serif';
      g.fillStyle = "#a3a29e";
      g.strokeStyle = "rgba(255,255,255,.1)";
      g.lineWidth = 1;
      g.textAlign = "right";
      g.textBaseline = "middle";
      for (const y of [0, 1, 2, 3]) {
        g.beginPath();
        g.moveTo(PAD.l, Math.round(py(y)) + 0.5);
        g.lineTo(w - PAD.r, Math.round(py(y)) + 0.5);
        g.stroke();
        g.fillText(y === 3 ? "3 mm" : String(y), PAD.l - 10, py(y));
      }
      g.textAlign = "center";
      g.textBaseline = "top";
      for (const x of [5, 6, 7, 8]) g.fillText(x === 8 ? "8 mrad" : String(x), px(x), h - PAD.b + 12);
      const L = limitRef.current;
      for (let i = 0; i < shown.current; i++) {
        const p = points[i];
        const bad = p.y > L;
        g.fillStyle = bad ? "#ff7a2f" : "rgba(222,221,216,.6)";
        g.beginPath();
        g.arc(px(p.x), py(p.y), bad ? 3 : 2.4, 0, Math.PI * 2);
        g.fill();
      }
      const y = py(L);
      g.strokeStyle = "#ffffff";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(PAD.l, y);
      g.lineTo(w - PAD.r, y);
      g.stroke();
    };
    const size = () => {
      const d = Math.min(2, window.devicePixelRatio || 1);
      w = c.offsetWidth;
      h = c.offsetHeight;
      c.width = Math.round(w * d);
      c.height = Math.round(h * d);
      g.setTransform(d, 0, 0, d, 0, 0);
      draw.current();
    };
    const ro = new ResizeObserver(size);
    ro.observe(c);
    document.fonts?.ready.then(() => draw.current());
    // the copies arrive in the order they were simulated, once, when the chart is first seen
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        if (still) {
          shown.current = n;
          draw.current();
          return;
        }
        const t0 = performance.now();
        const tick = (t: number) => {
          const k = Math.min(1, (t - t0) / 1500);
          shown.current = Math.round(n * k * k);
          draw.current();
          if (k < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.3 }
    );
    io.observe(c);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [n]);

  const grab = (e: React.PointerEvent) => {
    if (e.type === "pointermove" && !(e.buttons & 1)) return;
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    const r = box.current!.getBoundingClientRect();
    const v = ((r.bottom - PAD.b - e.clientY) / (r.height - PAD.t - PAD.b)) * (Y[1] - Y[0]) + Y[0];
    setLimit(Math.round(Math.max(0.1, Math.min(2.9, v)) * 100) / 100);
  };

  return (
    <>
      <div ref={box} className="bench__canvas limit" onPointerDown={grab} onPointerMove={grab}>
        <canvas ref={canvas} aria-hidden />
        <span className="limit__handle" data-focus={focus || undefined} style={{ bottom: `calc(${PAD.b}px + (100% - ${PAD.t + PAD.b}px) * ${(limit - Y[0]) / (Y[1] - Y[0])})` }} aria-hidden>
          Drag me
        </span>
        <input
          type="range"
          min={0.1}
          max={2.9}
          step={0.05}
          value={limit}
          aria-label="Largest direction error allowed, in millimetres"
          onChange={(e) => setLimit(+e.target.value)}
          onFocus={(e) => setFocus(e.target.matches(":focus-visible"))}
          onBlur={() => setFocus(false)}
        />
      </div>
      <p className="bench__read">
        <span aria-live="polite">
          {pass} of {n} pass at {limit.toFixed(2)} mm
        </span>
        <span className="limit__ci">
          True rate likely {lo.toFixed(0)}–{hi.toFixed(0)}%
        </span>
      </p>
    </>
  );
}
