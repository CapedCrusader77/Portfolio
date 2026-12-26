import { useEffect, useRef } from "react";

export type Pen = { g: CanvasRenderingContext2D; w: number; h: number; t: number; dt: number; still: boolean };
export type Pointer = { x: number; y: number; down: boolean; inside: boolean };

/** a crisp canvas that redraws only while it's on screen, with its pointer tracked in its own pixels */
export function useCanvas(draw: (pen: Pen, pointer: Pointer) => void, onPress?: (p: Pointer, w: number, h: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ draw, onPress });
  live.current = { draw, onPress };
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const p: Pointer = { x: 0, y: 0, down: false, inside: false };
    let w = 0;
    let h = 0;
    let raf = 0;
    let on = false;
    let last = 0;
    const size = () => {
      const r = c.getBoundingClientRect();
      const d = Math.min(2, window.devicePixelRatio || 1);
      // measured from layout, so a scaled or sliding parent doesn't change it
      w = c.offsetWidth;
      h = c.offsetHeight;
      if (!r.width) return;
      c.width = Math.round(w * d);
      c.height = Math.round(h * d);
      g.setTransform(d, 0, 0, d, 0, 0);
    };
    const frame = (t: number) => {
      raf = 0;
      if (!on) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.04, (t - last) / 1000 || 0.016);
      last = t;
      if (!w) return;
      g.clearRect(0, 0, w, h);
      live.current.draw({ g, w, h, t: t / 1000, dt, still }, p);
    };
    const at = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      p.x = ((e.clientX - r.left) / r.width) * w;
      p.y = ((e.clientY - r.top) / r.height) * h;
    };
    const move = (e: PointerEvent) => {
      at(e);
      p.inside = true;
    };
    const down = (e: PointerEvent) => {
      at(e);
      p.down = p.inside = true;
      live.current.onPress?.(p, w, h);
    };
    const up = () => (p.down = false);
    const out = () => (p.inside = p.down = false);
    const ro = new ResizeObserver(size);
    ro.observe(c);
    const io = new IntersectionObserver(([e]) => {
      on = e.isIntersecting;
      if (on && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(c);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    c.addEventListener("pointerleave", out);
    c.addEventListener("pointercancel", out);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      c.removeEventListener("pointerleave", out);
      c.removeEventListener("pointercancel", out);
    };
  }, []);
  return ref;
}

/** bench colours: black metal, bare steel, brass, and the red of the car */
export const C = { bed: "#0c0c0c", line: "#363634", light: "#eeede9", red: "#ff7a2f" };
type Tone = [dark: string, mid: string, light: string];
export const STEEL: Tone = ["#262626", "#8f8e8b", "#f4f3f0"];
export const IRON: Tone = ["#080808", "#2c2c2b", "#7d7c79"];
export const BRASS: Tone = ["#33210c", "#a87c3a", "#ffe3a6"];
export const RED: Tone = ["#2e0302", "#c4140c", "#ff9384"];

export const dot = (g: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) => {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};
export const line = (g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, w: number, stroke: string | CanvasGradient) => {
  g.strokeStyle = stroke;
  g.lineWidth = w;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
};
/** a turned bar: shaded across its width like a cylinder under a strip light */
export const tube = (g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, w: number, [a, b, c]: Tone) => {
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  let nx = -(y2 - y1) / L;
  let ny = (x2 - x1) / L;
  if (ny > 0 || (ny === 0 && nx > 0)) [nx, ny] = [-nx, -ny]; // light from above
  const s = g.createLinearGradient(x1 + (nx * w) / 2, y1 + (ny * w) / 2, x1 - (nx * w) / 2, y1 - (ny * w) / 2);
  s.addColorStop(0, a);
  s.addColorStop(0.16, b);
  s.addColorStop(0.27, c);
  s.addColorStop(0.36, b);
  s.addColorStop(0.72, a);
  s.addColorStop(0.92, a);
  s.addColorStop(1, b);
  line(g, x1, y1, x2, y2, w, s);
};
/** a turned face: the light sweeps round it as on a lathe-cut disc */
export const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number, [a, b, c]: Tone, turn = 0) => {
  const s = g.createConicGradient(turn - 0.9, x, y);
  [a, b, c, b, a, b, a, b, c, b, a].forEach((k, i) => s.addColorStop(i / 10, k));
  g.fillStyle = s;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(0,0,0,.55)";
  g.lineWidth = 1;
  g.stroke();
};
/** the bench it stands on */
export const bed = (g: CanvasRenderingContext2D, w: number, h: number, y: number) => {
  const s = g.createLinearGradient(0, y, 0, h);
  s.addColorStop(0, "#4a4a48");
  s.addColorStop(0.06, "#1d1d1c");
  s.addColorStop(1, "#0c0c0c");
  g.fillStyle = s;
  g.fillRect(0, y, w, h - y);
};
