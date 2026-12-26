import { useRef, useState } from "react";
import { useIstTime } from "../ui";
import { BRASS, C, IRON, STEEL, bed, disc, dot, line, tube, useCanvas } from "./useCanvas";

/* ---------- an arm that solves its own joints (FABRIK) ---------- */
export function Reach() {
  const s = useRef({ j: [] as { x: number; y: number }[], tx: 0, ty: 0, grip: 0 });
  const out = useRef<HTMLSpanElement>(null);
  const ref = useCanvas(({ g, w, h, t, dt, still }, p) => {
    const q = s.current;
    const base = { x: w / 2, y: h - 34 };
    const L = [0.34, 0.3, 0.2].map((k) => k * Math.min(h * 1.05, w * 0.72));
    const reach = L[0] + L[1] + L[2];
    if (!q.j.length) {
      q.j = [0, 1, 2, 3].map((i) => ({ x: base.x + i * 4, y: base.y - i * 60 }));
      q.tx = base.x;
      q.ty = base.y - reach * 0.7;
    }
    const k = still ? 0 : t;
    const gx = p.inside ? p.x : base.x + Math.sin(k * 0.9) * reach * 0.62;
    const gy = p.inside ? Math.min(p.y, base.y - 18) : base.y - reach * (0.52 + 0.2 * Math.sin(k * 1.8));
    const e = 1 - Math.exp(-dt * 9);
    q.tx += (gx - q.tx) * e;
    q.ty += (gy - q.ty) * e;
    const far = Math.hypot(gx - base.x, gy - base.y) > reach;
    // pull back to front, then front to back, until the hand is on the target
    for (let n = 0; n < 8; n++) {
      q.j[3] = { x: q.tx, y: q.ty };
      for (let i = 2; i >= 0; i--) {
        const d = Math.hypot(q.j[i].x - q.j[i + 1].x, q.j[i].y - q.j[i + 1].y) || 1;
        q.j[i] = { x: q.j[i + 1].x + ((q.j[i].x - q.j[i + 1].x) / d) * L[i], y: q.j[i + 1].y + ((q.j[i].y - q.j[i + 1].y) / d) * L[i] };
      }
      q.j[0] = { ...base };
      for (let i = 0; i < 3; i++) {
        const d = Math.hypot(q.j[i + 1].x - q.j[i].x, q.j[i + 1].y - q.j[i].y) || 1;
        q.j[i + 1] = { x: q.j[i].x + ((q.j[i + 1].x - q.j[i].x) / d) * L[i], y: q.j[i].y + ((q.j[i + 1].y - q.j[i].y) / d) * L[i] };
      }
    }
    g.setLineDash([2, 9]);
    g.lineCap = "round";
    g.strokeStyle = C.line;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(base.x, base.y, reach, Math.PI, 0);
    g.stroke();
    g.setLineDash([]);
    bed(g, w, h, h - 16);
    const [a, b, c, d] = q.j;
    tube(g, base.x - 40, h - 26, base.x + 40, h - 26, 22, IRON);
    q.grip += ((p.down ? 0 : 1) - q.grip) * Math.min(1, dt * 14);
    const an = Math.atan2(d.y - c.y, d.x - c.x);
    for (const m of [-1, 1]) {
      const o = an + m * (0.22 + q.grip * 0.5);
      const kx = d.x + Math.cos(o) * 24;
      const ky = d.y + Math.sin(o) * 24;
      tube(g, d.x, d.y, kx, ky, 9, STEEL);
      tube(g, kx, ky, kx + Math.cos(an - m * 0.12) * 17, ky + Math.sin(an - m * 0.12) * 17, 8, STEEL);
    }
    tube(g, a.x, a.y, b.x, b.y, 40, BRASS);
    tube(g, b.x, b.y, c.x, c.y, 31, STEEL);
    tube(g, c.x, c.y, d.x, d.y, 22, IRON);
    for (const [j, r, o] of [[a, 24, a], [b, 21, a], [c, 16, b], [d, 11, c]] as [{ x: number; y: number }, number, { x: number; y: number }][]) {
      disc(g, j.x, j.y, r, IRON);
      disc(g, j.x, j.y, r * 0.68, STEEL, Math.atan2(j.y - o.y, j.x - o.x));
      dot(g, j.x, j.y, r * 0.24, C.bed);
    }
    if (out.current) {
      const deg = (u: { x: number; y: number }, v: { x: number; y: number }) => Math.atan2(u.y - v.y, v.x - u.x);
      const A = [deg(a, b), deg(b, c), deg(c, d)];
      const f = (x: number) => `${Math.round((Math.atan2(Math.sin(x), Math.cos(x)) * 180) / Math.PI)}°`;
      out.current.textContent = far && p.inside ? "Too far. That's all the arm it has." : `Joints at ${f(A[0])}, ${f(A[1] - A[0])} and ${f(A[2] - A[1])}`;
    }
  });
  return (
    <>
      <canvas ref={ref} className="bench__canvas" role="img" aria-label="A three-joint robot arm reaching for the pointer" />
      <p className="bench__read"><span ref={out}>Joints at rest</span></p>
    </>
  );
}

/* ---------- a cart that keeps a pole upright; feedback gains from pole placement ---------- */
export function Balance() {
  const s = useRef({ x: 0, v: 0, a: 0.12, o: 0, down: 0, since: 0 });
  const out = useRef<HTMLSpanElement>(null);
  const ref = useCanvas(
    ({ g, w, h, dt }) => {
      const q = s.current;
      const l = 0.8;
      const G = 9.8;
      const n = 8;
      for (let i = 0; i < n; i++) {
        const u = q.down ? -q.v * 4 : Math.max(-60, Math.min(60, 77.6 * q.a + 22.2 * q.o + 11.8 * q.x + 13.7 * q.v));
        const e = dt / n;
        q.v += u * e;
        q.x += q.v * e;
        q.o += ((G * Math.sin(q.a) - u * Math.cos(q.a)) / l - (q.down ? q.o * 1.4 : 0)) * e;
        q.a += q.o * e;
        if (Math.abs(q.a) > 1.75) {
          q.a = Math.sign(q.a) * 1.75;
          q.o *= -0.35;
        }
      }
      const edge = w / 2 / (h * 0.62) - 0.24;
      if (!q.down && (Math.abs(q.a) > 1.1 || Math.abs(q.x) > edge)) q.down = 1e-3;
      if (q.down) {
        q.down += dt;
        q.x = Math.max(-edge, Math.min(edge, q.x));
        if (q.down > 1.7) Object.assign(q, { x: 0, v: 0, a: 0.05, o: 0, down: 0, since: 0 });
      } else q.since += dt;
      const S = h * 0.62;
      const y = h - 58;
      const cx = w / 2 + q.x * S;
      bed(g, w, h, h - 16);
      tube(g, 24, y + 41, w - 24, y + 41, 5, STEEL);
      const tx = cx + Math.sin(q.a) * l * S;
      const ty = y - 14 - Math.cos(q.a) * l * S;
      tube(g, cx - 42, y - 4, cx + 42, y - 4, 38, BRASS);
      for (const m of [-1, 1]) {
        disc(g, cx + 34 * m, y + 20, 19, IRON);
        disc(g, cx + 34 * m, y + 20, 12, STEEL, (q.x * S) / 19);
        dot(g, cx + 34 * m, y + 20, 3, C.bed);
      }
      tube(g, cx, y - 14, tx, ty, 12, STEEL);
      disc(g, cx, y - 14, 12, IRON);
      // the weight at the top, a turned brass ball
      const s2 = g.createRadialGradient(tx - 10, ty - 13, 1, tx, ty, 31);
      s2.addColorStop(0, "#fff1cf");
      s2.addColorStop(0.18, BRASS[2]);
      s2.addColorStop(0.5, BRASS[1]);
      s2.addColorStop(1, BRASS[0]);
      g.fillStyle = s2;
      g.beginPath();
      g.arc(tx, ty, 30, 0, Math.PI * 2);
      g.fill();
      if (out.current) out.current.textContent = q.down ? "It fell. Give it a second." : `Upright for ${Math.floor(q.since)} s. Tap to push it.`;
    },
    (p, w) => {
      const q = s.current;
      if (!q.down) q.o += (p.x < w / 2 + q.x * 200 ? 1 : -1) * 1.75;
    }
  );
  return (
    <>
      <canvas ref={ref} className="bench__canvas" role="img" aria-label="A cart balancing a pole. Tap to push the pole." style={{ cursor: "pointer" }} />
      <p className="bench__read"><span ref={out}>Upright. Tap to push it.</span></p>
    </>
  );
}

/* ---------- two gears with a gap between their teeth ---------- */
const cog = (g: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, a: number, tone: [string, string, string], slack = 0) => {
  g.save();
  g.translate(x, y);
  // the light stays put while the gear turns under it
  const s = g.createConicGradient(-0.9, 0, 0);
  [0, 1, 2, 1, 0, 1, 0, 1, 2, 1, 0].forEach((k, i) => s.addColorStop(i / 10, tone[k]));
  g.rotate(a);
  g.fillStyle = s;
  g.beginPath();
  const step = (Math.PI * 2) / n;
  const m = (r * 2) / n;
  for (let i = 0; i < n; i++) {
    const b = i * step;
    const root = r - m * 1.15;
    const tip = r + m * 0.95;
    const half = step * (0.25 - slack);
    g.lineTo(Math.cos(b - half * 1.45) * root, Math.sin(b - half * 1.45) * root);
    g.lineTo(Math.cos(b - half * 0.62) * tip, Math.sin(b - half * 0.62) * tip);
    g.lineTo(Math.cos(b + half * 0.62) * tip, Math.sin(b + half * 0.62) * tip);
    g.lineTo(Math.cos(b + half * 1.45) * root, Math.sin(b + half * 1.45) * root);
  }
  g.closePath();
  g.fill();
  g.restore();
};
export function Backlash() {
  const [gap, setGap] = useState(7);
  const s = useRef({ a: 0, b: 0, grab: null as number | null, idle: 0 });
  const live = useRef(gap);
  live.current = gap;
  const out = useRef<HTMLSpanElement>(null);
  const ref = useCanvas(({ g, w, h, t, dt, still }, p) => {
    const q = s.current;
    const R1 = Math.min(w * 0.17, h * 0.3);
    const R2 = R1 * 1.5;
    const y = h * 0.5;
    const x1 = w / 2 - R2;
    const x2 = w / 2 + R1;
    if (p.down && Math.hypot(p.x - x1, p.y - y) < R1 * 1.5) {
      const now = Math.atan2(p.y - y, p.x - x1);
      if (q.grab !== null) {
        let d = now - q.grab;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        q.a += d;
      }
      q.grab = now;
      q.idle = 0;
    } else {
      q.grab = null;
      q.idle += dt;
      if (q.idle > 1.2 && !still) q.a += Math.cos(t * 1.25) * dt * 0.75;
    }
    // the big gear waits until a tooth has crossed the gap and touches the other flank
    const half = ((live.current * Math.PI) / 180 / 2) * (R1 / R2);
    const want = -q.a * (R1 / R2);
    if (want - q.b > half) q.b = want - half;
    else if (q.b - want > half) q.b = want + half;
    const n1 = 14;
    const n2 = 21;
    const slack = ((live.current * Math.PI) / 180 / 2 / ((Math.PI * 2) / n1)) * 0.5;
    cog(g, x2, y, R2, n2, q.b + Math.PI + Math.PI / n2, STEEL, slack);
    cog(g, x1, y, R1, n1, q.a, BRASS, slack);
    for (const [x, r, a, n] of [[x1, R1, q.a, 5], [x2, R2, q.b, 6]] as [number, number, number, number][]) {
      for (let i = 0; i < n; i++) {
        const o = a + (i / n) * Math.PI * 2;
        dot(g, x + Math.cos(o) * r * 0.55, y + Math.sin(o) * r * 0.55, r * 0.13, C.bed);
      }
      line(g, x, y, x + Math.cos(a - Math.PI / 2) * r * 0.74, y + Math.sin(a - Math.PI / 2) * r * 0.74, 4, C.amber);
      disc(g, x, y, r * 0.22, IRON, a);
      dot(g, x, y, r * 0.07, C.light);
    }
    if (out.current) out.current.textContent = `Lost motion now: ${Math.abs(((want - q.b) * 180) / Math.PI).toFixed(1)}°`;
  });
  return (
    <>
      <canvas ref={ref} className="bench__canvas" role="img" aria-label="Two meshing gears. Drag the small one to turn the big one." style={{ cursor: "grab" }} />
      <p className="bench__read">
        <span ref={out}>Lost motion now: 0.0°</span>
        <label>
          Gap <input type="range" min={0} max={16} value={gap} onChange={(e) => setGap(+e.target.value)} />
        </label>
      </p>
    </>
  );
}

/* ---------- what time it is where I am: a chronograph ---------- */
export function Clock() {
  const { h, m, s, label } = useIstTime();
  const hand = (deg: number, len: number, w: number, fill: string, tail = 14) => <path d={`M ${-w / 2} ${tail} L ${-w / 2} ${-len + w} L 0 ${-len} L ${w / 2} ${-len + w} L ${w / 2} ${tail} Z`} fill={fill} transform={`rotate(${deg})`} />;
  return (
    <>
      <svg className="bench__canvas" viewBox="-170 -170 340 340" role="img" aria-label={`Watch showing ${label} in Chennai`}>
        <defs>
          <linearGradient id="bezel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f4f3f0" />
            <stop offset=".35" stopColor="#6d6c69" />
            <stop offset=".55" stopColor="#d8d7d3" />
            <stop offset="1" stopColor="#1c1c1b" />
          </linearGradient>
          <linearGradient id="hand" x1="0" x2="1">
            <stop offset=".5" stopColor="#f7f6f3" />
            <stop offset=".5" stopColor="#8e8d89" />
          </linearGradient>
          <radialGradient id="dial" cx=".42" cy=".3">
            <stop offset="0" stopColor="#2a2a29" />
            <stop offset="1" stopColor="#090909" />
          </radialGradient>
        </defs>
        <circle r="156" fill="url(#bezel)" />
        <circle r="143" fill="#0b0b0b" />
        <circle r="139" fill="url(#dial)" />
        {Array.from({ length: 60 }, (_, i) => (
          <rect key={i} x={i % 5 ? -0.7 : -2.4} y="-133" width={i % 5 ? 1.4 : 4.8} height={i % 5 ? 8 : 22} fill={i % 5 ? "#8e8d89" : "#f4f3f0"} transform={`rotate(${i * 6})`} />
        ))}
        <text y="58" textAnchor="middle" fill="#a3a29e" fontSize="13" fontWeight="600">
          Chennai
        </text>
        {hand((h % 12) * 30 + m / 2, 72, 11, "url(#hand)")}
        {hand(m * 6 + s / 10, 112, 8, "url(#hand)")}
        {hand(s * 6, 126, 2.4, "#efa31a", 30)}
        <circle r="7" fill="#efa31a" />
        <circle r="2.6" fill="#0b0b0b" />
      </svg>
      <p className="bench__read">
        <span>{label} IST. {h >= 23 || h < 7 ? "Probably asleep." : "Probably awake."}</span>
      </p>
    </>
  );
}
