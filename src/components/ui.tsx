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

/** a heading in variable type: letters near the pointer lose weight, then settle back */
export function Flex({ children, className }: { children: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const L = [...el.querySelectorAll<HTMLElement>("i")].map((o) => ({ o, w: 850, x: 0, y: 0 }));
    let raf = 0;
    let mx = -1e4;
    let my = -1e4;
    let big = 1;
    // every letter keeps the width of its heaviest form, so lines never reflow
    const measure = () => {
      L.forEach((l) => ((l.o.style.width = ""), (l.o.style.fontWeight = "850")));
      const ws = L.map((l) => l.o.getBoundingClientRect().width);
      L.forEach((l, i) => (l.o.style.width = `${ws[i]}px`));
      big = parseFloat(getComputedStyle(el).fontSize);
    };
    const run = () => {
      raf = 0;
      const b = el.getBoundingClientRect();
      let busy = false;
      for (const l of L) {
        const d = Math.hypot(b.left + l.o.offsetLeft + l.o.offsetWidth / 2 - mx, b.top + l.o.offsetTop + l.o.offsetHeight / 2 - my) / big;
        const goal = 850 - 700 * Math.exp(-d * d * 0.75);
        l.w += (goal - l.w) * 0.16;
        if (Math.abs(goal - l.w) > 2) busy = true;
        l.o.style.fontWeight = String(Math.round(Math.max(150, l.w)));
      }
      if (busy) raf = requestAnimationFrame(run);
    };
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      const near = e.clientY > b.top - big * 2 && e.clientY < b.bottom + big * 2;
      if (!near && mx < 0) return;
      mx = near ? e.clientX : -1e4;
      my = near ? e.clientY : -1e4;
      if (!raf) raf = requestAnimationFrame(run);
    };
    document.fonts.ready.then(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("pointermove", move);
    };
  }, [children]);
  return (
    <h2 ref={ref} className={`flex ${className ?? ""}`}>
      <span className="sr">{children}</span>
      <span aria-hidden>
        {children.split(" ").map((w, k) => (
          <span key={k}>
            {k ? " " : ""}
            <span className="flex__w">{[...w].map((c, i) => <i key={i}>{c}</i>)}</span>
          </span>
        ))}
      </span>
    </h2>
  );
}

/** whether the pinned, moving version of a section should run at all */
export const canPlay = (() => {
  let v: boolean | null = null;
  return () => {
    if (v !== null) return v;
    try {
      v = !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !!document.createElement("canvas").getContext("webgl2");
    } catch {
      v = false;
    }
    return v;
  };
})();

/**
 * A playhead for a pinned section: calls back every frame it's on screen with how many screens have been scrolled
 * through it, eased so the picture has a little weight behind the wheel.
 */
export function usePlayhead<T extends HTMLElement>(ref: RefObject<T | null>, on: boolean, fn: (s: number, t: number, dt: number, vh: number) => void) {
  const live = useRef(fn);
  live.current = fn;
  useEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    let raf = 0;
    let seen = false;
    let last = 0;
    let s = -1;
    const frame = (ms: number) => {
      raf = 0;
      if (!seen) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (ms - last) / 1000 || 0.016);
      last = ms;
      const vh = window.innerHeight;
      const goal = clamp(-el.getBoundingClientRect().top / vh, -1, el.offsetHeight / vh - 1);
      s = s === -1 || Math.abs(goal - s) > 3 ? goal : s + (goal - s) * (1 - Math.exp(-dt * 9));
      live.current(s, ms / 1000, dt, vh);
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      last = performance.now();
      if (seen && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(el);
    return () => {
      seen = false;
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [ref, on]);
}
/** the pointer over an element, in its own pixels; `on` eases in and out. Fingers don't hover, so they don't count */
export function useHand<T extends HTMLElement>(ref: RefObject<T | null>) {
  const hand = useRef({ x: 0, y: 0, on: 0, want: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const b = el.getBoundingClientRect();
      Object.assign(hand.current, { x: e.clientX - b.left, y: e.clientY - b.top, want: 1 });
    };
    const out = () => (hand.current.want = 0);
    el.addEventListener("pointermove", move, { passive: true });
    el.addEventListener("pointerleave", out);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", out);
    };
  }, [ref]);
  return hand.current;
}
export const smooth = (v: number, a = 0, b = 1) => {
  const x = clamp((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
