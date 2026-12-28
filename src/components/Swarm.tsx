import { useEffect, useRef, useState } from "react";
import type { Lines } from "./lines/lines";
import { Flex, canPlay, clamp } from "./ui";

const SAY: [string, string][] = [
  ["AI", "Agents that work in the open: every step planned, sourced and scored."],
  ["Security", "Break it on purpose, in a sandbox, before somebody else does."],
  ["Robotics", "Simulated a thousand times before a single part gets made."],
];

export default function Swarm() {
  const [live] = useState(canPlay);
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const under = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!live) return;
    const el = root.current!;
    const cv = canvas.current!;
    let eng: Lines | null = null;
    let dead = false;
    let on = false;
    let raf = 0;
    let last = 0;
    let p = -1;
    let q = 0;
    const frame = (ms: number) => {
      raf = 0;
      if (!on) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (ms - last) / 1000 || 0.016);
      last = ms;
      const b = el.getBoundingClientRect();
      const goal = clamp(-b.top / (b.height - cv.clientHeight));
      // eased twice, so a flick of the wheel starts and stops gently
      if (p < 0) p = q = goal;
      const e = 1 - Math.exp(-dt * 7);
      q += (goal - q) * e;
      p += (q - p) * e;
      eng?.draw(p, ms / 1000, dt);
    };
    const load = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        load.disconnect();
        import("./lines/lines")
          .then((m) => {
            if (dead) return;
            eng = m.createLines(cv, under.current!, [...el.querySelectorAll<HTMLElement>(".swarm__say")]);
            cv.style.opacity = under.current!.style.opacity = "1";
          })
          .catch(() => {});
      },
      { rootMargin: "200% 0px" }
    );
    load.observe(el);
    const show = new IntersectionObserver(([e]) => {
      on = e.isIntersecting;
      last = performance.now();
      if (on && !raf) raf = requestAnimationFrame(frame);
    });
    show.observe(el);
    const xy = (e: PointerEvent) => {
      const b = cv.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top] as const;
    };
    const move = (e: PointerEvent) => eng?.point(...xy(e), true);
    const out = (e: PointerEvent) => eng?.point(...xy(e), false);
    const up = (e: PointerEvent) => e.pointerType !== "mouse" && out(e);
    const tap = (e: MouseEvent) => {
      const b = cv.getBoundingClientRect();
      eng?.tap(e.clientX - b.left, e.clientY - b.top);
    };
    const size = () => eng?.resize();
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerdown", move);
    cv.addEventListener("click", tap);
    cv.addEventListener("pointerleave", out);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("resize", size);
    return () => {
      dead = true;
      on = false;
      cancelAnimationFrame(raf);
      load.disconnect();
      show.disconnect();
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerdown", move);
      cv.removeEventListener("click", tap);
      cv.removeEventListener("pointerleave", out);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("resize", size);
      eng?.dispose();
    };
  }, [live]);

  return (
    <section ref={root} className="swarm" data-live={live || undefined} aria-label="What I work on">
      <div className="swarm__pin">
        {live && <canvas ref={under} className="swarm__canvas" aria-hidden />}
        {live && <canvas ref={canvas} className="swarm__canvas" aria-hidden />}
        {SAY.map(([t, d]) => (
          <div key={t} className="swarm__say">
            <Flex>{t}</Flex>
            <p>{d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
