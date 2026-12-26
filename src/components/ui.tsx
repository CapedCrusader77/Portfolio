import { useEffect, useRef, useState, type RefObject } from "react";

/** calls back with the element's box on every scrolled or resized frame while it's near the screen */
export function useScrollFrame<T extends HTMLElement>(ref: RefObject<T | null>, fn: (box: DOMRect, vh: number, el: T) => void) {
  const live = useRef(fn);
  live.current = fn;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const run = () => {
      raf = 0;
      const b = el.getBoundingClientRect();
      const vh = window.innerHeight;
      if (b.bottom > -vh && b.top < vh * 2) live.current(b, vh, el);
    };
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    run();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
    };
  }, [ref]);
}

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** a paragraph that comes up word by word as it's scrolled through */
export function Read({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const words = text.split(" ");
  useScrollFrame(ref, (b, vh, el) => {
    const p = clamp((vh * 0.86 - b.top) / (b.height + vh * 0.3));
    const n = p * (words.length + 3);
    for (let i = 0; i < el.children.length; i++) (el.children[i] as HTMLElement).style.opacity = String(0.14 + 0.86 * clamp((n - i) / 3));
  });
  return (
    <p ref={ref} className={className}>
      {words.map((w, i) => (
        <span key={i}>{w} </span>
      ))}
    </p>
  );
}

export function useIstTime() {
  const [t, setT] = useState({ h: 0, m: 0, s: 0, label: "--:--" });
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    const tick = () => {
      const parts = fmt.formatToParts(new Date());
      const get = (k: string) => Number(parts.find((p) => p.type === k)?.value ?? 0);
      const h = get("hour") % 24;
      const m = get("minute");
      const s = get("second");
      setT({ h, m, s, label: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}` });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return t;
}
