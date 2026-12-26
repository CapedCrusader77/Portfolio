import { useRef, useState } from "react";
import { C, IRON, STEEL, dot, line, tube, useCanvas } from "./useCanvas";

/*
 * A desk-sized version of SIEGE. Ordinary requests and three kinds of attack travel the same wires.
 * The firewall closes ports, so it stops scans and floods; it can't read a request, so injections pass.
 * The IDS reads what gets through and drops what it recognises, usually.
 */
type Kind = "ok" | "scan" | "flood" | "inject";
type Packet = { kind: Kind; hop: number; k: number; v: number; lane: number; dead: number };
const HOPS = [0.07, 0.34, 0.63, 0.91];

export default function Breach() {
  const [wall, setWall] = useState(true);
  const [ids, setIds] = useState(false);
  const live = useRef({ wall, ids });
  live.current = { wall, ids };
  const s = useRef({ p: [] as Packet[], next: 0, stopped: 0, through: 0, served: 0, hurt: 0 });
  const out = useRef<HTMLSpanElement>(null);
  const ref = useCanvas(({ g, w, h, t, dt }) => {
    const q = s.current;
    const y = h * 0.5;
    const X = HOPS.map((k) => k * w);
    q.next -= dt;
    if (q.next < 0) {
      q.next = 0.07 + Math.random() * 0.16;
      const r = Math.random();
      q.p.push({ kind: r < 0.55 ? "ok" : r < 0.7 ? "scan" : r < 0.86 ? "flood" : "inject", hop: 0, k: 0, v: 0.55 + Math.random() * 0.35, lane: Math.floor(Math.random() * 7) - 3, dead: 0 });
    }
    // wires
    for (let i = 0; i < 3; i++)
      for (let l = -3; l <= 3; l++) line(g, X[i], y + l * 13, X[i + 1], y + l * 13, 1.5, "#33332f");
    for (const p of q.p) {
      if (p.dead) {
        p.dead += dt;
        continue;
      }
      p.k += p.v * dt * 1.25;
      if (p.k < 1) continue;
      p.k = 0;
      p.hop++;
      const bad = p.kind !== "ok";
      if (p.hop === 1 && bad && live.current.wall && p.kind !== "inject") p.dead = 0.001;
      if (p.hop === 2 && bad && live.current.ids && Math.random() < 0.85) p.dead = 0.001;
      if (p.dead) q.stopped++;
      else if (p.hop === 3) {
        if (bad) {
          q.through++;
          q.hurt = Math.min(1, q.hurt + 0.3);
        } else q.served++;
        p.dead = 9;
      }
    }
    q.p = q.p.filter((p) => p.dead < 0.4);
    q.hurt = Math.max(0, q.hurt - dt * 0.22);
    for (const p of q.p) {
      const x = X[p.hop] + (p.hop < 3 ? (X[p.hop + 1] - X[p.hop]) * p.k : 0);
      const py = y + p.lane * 13;
      const bad = p.kind !== "ok";
      if (p.dead) {
        g.globalAlpha = 1 - p.dead / 0.4;
        g.strokeStyle = C.amber;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x - 12, py, 4 + p.dead * 50, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
        continue;
      }
      line(g, x - (p.kind === "flood" ? 7 : 16), py, x, py, bad ? 4 : 2.5, bad ? C.amber : "#8f8e8a");
      dot(g, x, py, bad ? 3.6 : 2.6, bad ? "#ffd27a" : C.light);
    }
    // the machines
    const box = (x: number, bw: number, bh: number, lit: boolean, hurt = 0) => {
      const s2 = g.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0);
      s2.addColorStop(0, "#4b4b49");
      s2.addColorStop(0.08, "#1b1b1a");
      s2.addColorStop(0.92, "#101010");
      s2.addColorStop(1, "#3a3a38");
      g.fillStyle = s2;
      g.beginPath();
      g.roundRect(x - bw / 2, y - bh / 2, bw, bh, 4);
      g.fill();
      const n = Math.floor((bh - 16) / 13);
      for (let i = 0; i < n; i++) {
        const ly = y - bh / 2 + 14 + i * 13;
        g.fillStyle = "#2a2a28";
        g.fillRect(x - bw / 2 + 7, ly - 4, bw - 14, 9);
        const blink = Math.sin(t * (3 + (i % 5)) + i * 2.1 + x) > -0.2;
        dot(g, x + bw / 2 - 14, ly + 0.5, 2, i / n < hurt ? "#efa31a" : lit && blink ? C.light : "#4a4a48");
      }
    };
    const guard = (x: number, on: boolean) => {
      tube(g, x, y - 74, x, y + 74, 17, on ? STEEL : IRON);
      line(g, x, y - 62, x, y + 62, 3, on ? C.amber : "#1a1a19");
    };
    box(X[0], Math.min(70, w * 0.13), 128, true);
    guard(X[1], live.current.wall);
    guard(X[2], live.current.ids);
    box(X[3], Math.min(78, w * 0.14), 172, true, q.hurt);
    g.fillStyle = "#a3a29e";
    g.font = "600 14px Archivo, sans-serif";
    g.textAlign = "center";
    ["Outside", "Firewall", "IDS", "Database"].forEach((n, i) => g.fillText(n, X[i] + (i === 0 ? 6 : i === 3 ? -6 : 0), y + 120));
    if (out.current) out.current.textContent = `${q.stopped} attacks stopped, ${q.through} got in`;
  });
  return (
    <>
      <canvas ref={ref} className="bench__canvas" role="img" aria-label="Traffic flowing from outside through a firewall and an intrusion detection system to a database. Amber packets are attacks." />
      <p className="bench__read">
        <span ref={out}>0 attacks stopped, 0 got in</span>
        <span className="bench__set">
          <button type="button" aria-pressed={wall} onClick={() => setWall(!wall)}>
            Firewall {wall ? "on" : "off"}
          </button>
          <button type="button" aria-pressed={ids} onClick={() => setIds(!ids)}>
            IDS {ids ? "on" : "off"}
          </button>
        </span>
      </p>
    </>
  );
}
