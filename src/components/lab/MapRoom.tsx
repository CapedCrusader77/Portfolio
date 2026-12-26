import { useEffect, useRef } from "react";

/*
 * A robot mapping a floor it has never seen. Left alone it does frontier exploration: search the cells known to be
 * free for the nearest one that borders the unknown, drive there, scan, repeat. A pointer overrides the goal.
 */
type Seg = [number, number, number, number];
const W = 16;
const H = 9;
const C = 0.1; // cell size
const RANGE = 3.6;
const BEAMS = 180;
const BODY = 0.17;

const PLAN: Seg[] = [
  // outside
  [0.3, 0.3, 15.7, 0.3], [15.7, 0.3, 15.7, 8.7], [15.7, 8.7, 0.3, 8.7], [0.3, 8.7, 0.3, 0.3],
  // rooms along the top
  [4.2, 0.3, 4.2, 2.1], [4.2, 3.0, 4.2, 3.6], [0.3, 3.6, 2.4, 3.6], [3.3, 3.6, 6.6, 3.6], [7.5, 3.6, 8.6, 3.6], [8.6, 3.6, 8.6, 0.3],
  [11.9, 0.3, 11.9, 2.6], [8.6, 3.6, 9.4, 3.6], [10.3, 3.6, 13.6, 3.6], [14.5, 3.6, 15.7, 3.6], [11.9, 3.5, 11.9, 3.6],
  // rooms along the bottom
  [0.3, 5.4, 1.6, 5.4], [2.5, 5.4, 5.4, 5.4], [5.4, 5.4, 5.4, 6.7], [5.4, 7.6, 5.4, 8.7], [10.6, 8.7, 10.6, 6.4], [10.6, 5.5, 10.6, 5.4], [10.6, 5.4, 13.2, 5.4], [14.1, 5.4, 15.7, 5.4],
  // furniture
  [1.2, 1.2, 2.6, 1.2], [2.6, 1.2, 2.6, 2.0], [2.6, 2.0, 1.2, 2.0], [1.2, 2.0, 1.2, 1.2],
  [5.6, 1.4, 7.2, 1.4], [7.2, 1.4, 7.2, 2.2], [7.2, 2.2, 5.6, 2.2], [5.6, 2.2, 5.6, 1.4],
  [7.3, 6.3, 8.7, 6.3], [8.7, 6.3, 8.7, 7.5], [8.7, 7.5, 7.3, 7.5], [7.3, 7.5, 7.3, 6.3],
  [12.3, 6.9, 14.3, 6.9], [14.3, 6.9, 14.3, 7.5], [14.3, 7.5, 12.3, 7.5], [12.3, 7.5, 12.3, 6.9],
  [1.7, 6.9, 2.7, 6.4], [2.7, 6.4, 3.2, 7.4], [3.2, 7.4, 2.2, 7.9], [2.2, 7.9, 1.7, 6.9],
  [13.4, 1.3, 14.4, 1.3], [14.4, 1.3, 14.4, 2.3], [14.4, 2.3, 13.4, 2.3], [13.4, 2.3, 13.4, 1.3],
];

export default function MapRoom() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const out = useRef<HTMLSpanElement>(null);
  const restart = useRef<() => void>(() => {});

  useEffect(() => {
    const cv = canvas.current!;
    const g = cv.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let tall = false;
    let segs: Seg[] = [];
    let nx = 0;
    let ny = 0;
    let known = new Uint8Array(0);
    let clear = new Uint8Array(0); // room for the robot's body here
    let target = new Uint8Array(0); // everywhere it could drive to, given the whole plan
    let total = 1;
    let seen = 0;
    let scale = 1;
    let ox = 0;
    let oy = 0;
    let dpr = 1;
    let vw = 0;
    let vh = 0;
    const walls = document.createElement("canvas"); // everything the beams have hit so far
    const wg = walls.getContext("2d")!;
    const free = document.createElement("canvas");
    const fg = free.getContext("2d")!;
    let img: ImageData;
    const me = { x: 0, y: 0, a: 0 };
    let path: number[] = [];
    let goal: { x: number; y: number } | null = null;
    let planAt = 0;
    let doneAt = 0;
    let phase = 0;

    const at = (x: number, y: number) => Math.floor(x / C) + nx * Math.floor(y / C);
    const gap = (x: number, y: number) => {
      let d = 9;
      for (const [a, b, c, e] of segs) {
        const vx = c - a;
        const vy = e - b;
        const t = Math.max(0, Math.min(1, ((x - a) * vx + (y - b) * vy) / (vx * vx + vy * vy)));
        d = Math.min(d, Math.hypot(x - a - vx * t, y - b - vy * t));
      }
      return d;
    };

    const open = (x: number, y: number) => {
      const n = Math.ceil(Math.hypot(x - me.x, y - me.y) / (C * 0.5));
      for (let i = 1; i <= n; i++) if (!clear[at(me.x + ((x - me.x) * i) / n, me.y + ((y - me.y) * i) / n)]) return false;
      return true;
    };

    const reset = () => {
      known = new Uint8Array(nx * ny);
      seen = 0;
      doneAt = 0;
      path = [];
      const s: [number, number] = tall ? [4.5, 6.9] : [6.9, 4.5];
      me.x = s[0];
      me.y = s[1];
      wg.clearRect(0, 0, walls.width, walls.height);
      img = fg.createImageData(nx, ny);
    };
    const build = () => {
      segs = tall ? PLAN.map(([a, b, c, d]) => [b, a, d, c]) : PLAN;
      nx = Math.round((tall ? H : W) / C);
      ny = Math.round((tall ? W : H) / C);
      free.width = nx;
      free.height = ny;
      clear = new Uint8Array(nx * ny);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const d = gap((i + 0.5) * C, (j + 0.5) * C);
          clear[i + nx * j] = d > BODY + 0.04 ? 1 : 0;
        }
      // the job is done when it has seen every place it could stand: flood out from its start
      target = new Uint8Array(nx * ny);
      const q = [at(tall ? 4.5 : 6.9, tall ? 6.9 : 4.5)];
      target[q[0]] = 1;
      total = 0;
      for (let k = 0; k < q.length; k++) {
        const c = q[k];
        total++;
        for (const d of [1, -1, nx, -nx])
          if (clear[c + d] && !target[c + d]) {
            target[c + d] = 1;
            q.push(c + d);
          }
      }
      reset();
    };
    const size = () => {
      if (!cv.offsetWidth) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      vw = cv.offsetWidth;
      vh = cv.offsetHeight;
      cv.width = Math.round(vw * dpr);
      cv.height = Math.round(vh * dpr);
      walls.width = cv.width;
      walls.height = cv.height;
      const t = vh > vw * 1.05;
      const [pw, ph] = t ? [H, W] : [W, H];
      scale = Math.min(vw / pw, vh / ph);
      ox = (vw - pw * scale) / 2;
      oy = (vh - ph * scale) / 2;
      wg.setTransform(dpr, 0, 0, dpr, 0, 0);
      tall = t;
      build();
    };

    /** breadth-first over cells known to be free: to a goal cell, or to the nearest edge of the unknown */
    const plan = (to: number | null) => {
      const s = at(me.x, me.y);
      const from = new Int32Array(nx * ny).fill(-1);
      from[s] = s;
      const q = [s];
      let end = -1;
      let near = 1e9;
      for (let k = 0; k < q.length; k++) {
        const c = q[k];
        if (to === null) {
          if (k > 0 && [1, -1, nx, -nx].some((d) => !known[c + d] && target[c + d])) {
            end = c;
            break;
          }
        } else {
          const d = Math.hypot((c % nx) - (to % nx), Math.floor(c / nx) - Math.floor(to / nx));
          if (d < near) {
            near = d;
            end = c;
          }
          if (c === to) break;
        }
        for (const d of [1, -1, nx, -nx])
          if (from[c + d] < 0 && clear[c + d] && known[c + d]) {
            from[c + d] = c;
            q.push(c + d);
          }
      }
      if (end < 0) return [];
      const p = [end];
      while (p[p.length - 1] !== s) p.push(from[p[p.length - 1]]);
      return p.reverse();
    };

    const scan = (every: number) => {
      const hits: number[] = [];
      for (let b = phase % every; b < BEAMS; b += every) {
        const a = (b / BEAMS) * Math.PI * 2;
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        let best = RANGE;
        let hit = false;
        for (const [x1, y1, x2, y2] of segs) {
          const sx = x2 - x1;
          const sy = y2 - y1;
          const den = dx * sy - dy * sx;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((x1 - me.x) * sy - (y1 - me.y) * sx) / den;
          const u = ((x1 - me.x) * dy - (y1 - me.y) * dx) / den;
          if (t > 0 && u >= 0 && u <= 1 && t < best) {
            best = t;
            hit = true;
          }
        }
        for (let t = 0; t < best - 0.02; t += C * 0.8) {
          const c = at(me.x + dx * t, me.y + dy * t);
          if (!known[c]) {
            known[c] = 1;
            img.data[c * 4] = 40;
            img.data[c * 4 + 1] = 40;
            img.data[c * 4 + 2] = 39;
            img.data[c * 4 + 3] = 255;
            if (target[c]) seen++;
          }
        }
        // a real sensor is a little wrong every time, which is why the walls come out slightly furry
        const r = best + (Math.random() + Math.random() - 1) * 0.045;
        const hx = ox + (me.x + dx * r) * scale;
        const hy = oy + (me.y + dy * r) * scale;
        hits.push(hx, hy, hit ? 1 : 0);
        if (hit) wg.fillRect(hx - 1.2, hy - 1.2, 2.4, 2.4);
      }
      phase++;
      return hits;
    };

    let raf = 0;
    let last = 0;
    let on = false;
    const frame = (t: number) => {
      raf = 0;
      if (!on) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
      last = t;
      wg.fillStyle = "rgba(238,237,233,.85)";
      const hits = scan(2);
      const share = Math.min(1, seen / total);

      if (t > planAt) {
        planAt = t + (goal ? 90 : 260);
        path = plan(goal ? Math.max(0, Math.min(nx * ny - 1, at(goal.x, goal.y))) : null);
        if (!goal && !path.length && !doneAt && share > 0.9) doneAt = t;
        if (doneAt && !goal && t - doneAt > 7000) reset();
      }
      // aim a little way down the path, so corners come out round
      if (path.length > 1) {
        while (path.length > 2 && Math.hypot(((path[0] % nx) + 0.5) * C - me.x, (Math.floor(path[0] / nx) + 0.5) * C - me.y) < C * 1.5) path.shift();
        // the furthest point ahead it can drive straight at without clipping a corner
        let c = path[0];
        for (const k of [9, 6, 4, 2, 1]) {
          const q = path[Math.min(path.length - 1, k)];
          if (open(((q % nx) + 0.5) * C, (Math.floor(q / nx) + 0.5) * C)) {
            c = q;
            break;
          }
        }
        const gx = ((c % nx) + 0.5) * C - me.x;
        const gy = (Math.floor(c / nx) + 0.5) * C - me.y;
        const d = Math.hypot(gx, gy);
        if (d > 0.03) {
          const v = Math.min(d, 2.6 * dt);
          const x = me.x + (gx / d) * v;
          const y = me.y + (gy / d) * v;
          if (gap(x, y) > BODY) {
            me.x = x;
            me.y = y;
          }
          let da = Math.atan2(gy, gx) - me.a;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          me.a += da * Math.min(1, dt * 9);
        }
        planAt = Math.min(planAt, t + 90);
      }

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, vw, vh);
      fg.putImageData(img, 0, 0);
      g.imageSmoothingEnabled = true;
      g.drawImage(free, ox, oy, nx * C * scale, ny * C * scale);
      g.drawImage(walls, 0, 0, vw, vh);
      const mx = ox + me.x * scale;
      const my = oy + me.y * scale;
      g.strokeStyle = "rgba(255,122,47,.3)";
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < hits.length; i += 3) {
        g.moveTo(mx, my);
        g.lineTo(hits[i], hits[i + 1]);
      }
      g.stroke();
      g.fillStyle = "#ffb37d";
      for (let i = 0; i < hits.length; i += 3) if (hits[i + 2]) g.fillRect(hits[i] - 2, hits[i + 1] - 2, 4, 4);
      const R = BODY * scale;
      g.fillStyle = "#eeede9";
      g.beginPath();
      g.arc(mx, my, R * 1.12, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ff7a2f";
      g.beginPath();
      g.arc(mx, my, R * 0.78, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#ffffff";
      g.lineWidth = Math.max(1.5, R * 0.26);
      g.beginPath();
      g.moveTo(mx + Math.cos(me.a) * R * 0.2, my + Math.sin(me.a) * R * 0.2);
      g.lineTo(mx + Math.cos(me.a) * R * 0.95, my + Math.sin(me.a) * R * 0.95);
      g.stroke();
      if (out.current) out.current.textContent = `${Math.round(share * 100)}% mapped`;
      if (still && share > 0.995) on = false;
    };

    const ro = new ResizeObserver(size);
    ro.observe(cv);
    const io = new IntersectionObserver(([e]) => {
      on = e.isIntersecting;
      if (on && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(cv);
    restart.current = reset;

    const point = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      goal = { x: Math.max(0.35, Math.min(nx * C - 0.35, ((e.clientX - r.left) * (vw / r.width) - ox) / scale)), y: Math.max(0.35, Math.min(ny * C - 0.35, ((e.clientY - r.top) * (vh / r.height) - oy) / scale)) };
    };
    const leave = () => {
      goal = null;
    };
    cv.addEventListener("pointermove", point);
    cv.addEventListener("pointerdown", point);
    cv.addEventListener("pointerleave", leave);
    cv.addEventListener("pointercancel", leave);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      cv.removeEventListener("pointermove", point);
      cv.removeEventListener("pointerdown", point);
      cv.removeEventListener("pointerleave", leave);
      cv.removeEventListener("pointercancel", leave);
    };
  }, []);

  return (
    <>
      <canvas ref={canvas} className="bench__canvas" role="img" aria-label="Top view of a small robot exploring rooms. Walls appear where its laser beams hit them." />
      <p className="bench__read">
        <span ref={out}>0% mapped</span>
        <button type="button" onClick={() => restart.current()}>Wipe the map</button>
      </p>
    </>
  );
}
