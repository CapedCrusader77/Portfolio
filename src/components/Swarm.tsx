import { useEffect, useRef, useState } from "react";
import type { Swarm as Engine } from "./swarm/swarm";
import { Flex, clamp } from "./ui";

const SAY: [string, string][] = [
  ["AI", "Agents that work in the open: every step planned, sourced and scored."],
  ["Security", "Break it on purpose, in a sandbox, before somebody else does."],
  ["Robotics", "Simulated a thousand times before a single part gets made."],
];
/** where along the scroll each shape is whole: floor, network, lock, head, floor */
const KEYS = [0, 0.2, 0.31, 0.47, 0.58, 0.76, 0.88, 1];
const AT = [0, 1, 1, 2, 2, 3, 3, 3.75];

export default function Swarm() {
  const [live] = useState(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    try {
      return !!document.createElement("canvas").getContext("webgl2");
    } catch {
      return false;
    }
  });
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!live) return;
    const el = root.current!;
    const cv = canvas.current!;
    const lines = [...el.querySelectorAll<HTMLElement>(".swarm__say")];
    let eng: Engine | null = null;
    let dead = false;
    let on = false;
    let raf = 0;
    let last = 0;
    let p = -1;
    const frame = (ms: number) => {
      raf = 0;
      if (!on) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (ms - last) / 1000 || 0.016);
      last = ms;
      const b = el.getBoundingClientRect();
      const goal = clamp(-b.top / (b.height - cv.clientHeight));
      p = p < 0 ? goal : p + (goal - p) * (1 - Math.exp(-dt * 8));
      let i = 0;
      while (i < KEYS.length - 2 && p > KEYS[i + 1]) i++;
      const at = AT[i] + (AT[i + 1] - AT[i]) * clamp((p - KEYS[i]) / (KEYS[i + 1] - KEYS[i]));
      lines.forEach((l, k) => {
        const o = clamp(1.9 - Math.abs(at - (k + 1)) * 3.4);
        l.style.opacity = String(o);
        l.style.transform = `translateY(${(at - (k + 1)) * -90}px)`;
        l.style.visibility = o ? "visible" : "hidden";
      });
      eng?.draw(at, ms / 1000, dt);
    };
    const load = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        load.disconnect();
        import("./swarm/swarm")
          .then((m) => m.createSwarm(cv, window.innerWidth < 900))
          .then((x) => (dead ? x.dispose() : ((eng = x), (cv.style.opacity = "1"))))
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
    let held = false;
    let lx = 0;
    let far = 0;
    const xy = (e: PointerEvent) => {
      const b = cv.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top] as const;
    };
    const move = (e: PointerEvent) => {
      eng?.point(...xy(e), true);
      if (held) {
        far += Math.abs(e.clientX - lx);
        eng?.spin((e.clientX - lx) * 0.05);
        lx = e.clientX;
      }
    };
    const down = (e: PointerEvent) => {
      held = true;
      far = 0;
      lx = e.clientX;
      eng?.point(...xy(e), true);
    };
    const up = (e: PointerEvent) => {
      if (held && far < 7 && e.type === "pointerup") eng?.tap(...xy(e));
      held = false;
      if (e.pointerType !== "mouse") eng?.point(...xy(e), false);
    };
    const out = (e: PointerEvent) => eng?.point(...xy(e), false);
    const size = () => eng?.resize();
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    cv.addEventListener("pointerleave", out);
    window.addEventListener("resize", size);
    return () => {
      dead = true;
      on = false;
      cancelAnimationFrame(raf);
      load.disconnect();
      show.disconnect();
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      cv.removeEventListener("pointerleave", out);
      window.removeEventListener("resize", size);
      eng?.dispose();
    };
  }, [live]);

  return (
    <section ref={root} className="swarm" data-live={live || undefined} aria-label="What I work on">
      <div className="swarm__pin">
        {live && <canvas ref={canvas} className="swarm__canvas" data-cursor="Push" aria-hidden />}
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
