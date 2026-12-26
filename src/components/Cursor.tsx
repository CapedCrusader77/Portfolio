import { useEffect, useRef } from "react";

/** a label that trails the pointer, says what a thing does, and pulls buttons toward it */
export default function Cursor() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    const text = el.firstElementChild as HTMLElement;
    let [x, y, tx, ty] = [0, 0, 0, 0];
    let raf = 0;
    let last = 0;
    let pulled: HTMLElement | null = null;
    const run = (t: number) => {
      const e = 1 - Math.exp(-Math.min(0.05, (t - last) / 1000) * 16);
      last = t;
      x += (tx - x) * e;
      y += (ty - y) * e;
      el.style.transform = `translate(${x}px, ${y}px)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.1 ? requestAnimationFrame(run) : 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      [tx, ty] = [e.clientX, e.clientY];
      if (!raf) {
        if (!el.dataset.on) [x, y] = [tx, ty];
        last = performance.now();
        raf = requestAnimationFrame(run);
      }
      const at = e.target as HTMLElement;
      const link = at.closest?.<HTMLElement>("a, button, input, label");
      const say = link ? "" : (at.closest?.<HTMLElement>("[data-cursor]")?.dataset.cursor ?? "");
      el.dataset.on = say ? "say" : "idle";
      if (say) text.textContent = say;
      const btn = at.closest?.<HTMLElement>(".btn") ?? null;
      if (pulled && pulled !== btn) pulled.style.translate = "";
      pulled = btn;
      if (btn) {
        const b = btn.getBoundingClientRect();
        btn.style.translate = `${(e.clientX - b.left - b.width / 2) * 0.16}px ${(e.clientY - b.top - b.height / 2) * 0.28}px`;
      }
    };
    const out = () => (el.dataset.on = "");
    const down = () => (el.dataset.down = "");
    const up = () => delete el.dataset.down;
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("scroll", out, { passive: true });
    document.documentElement.addEventListener("pointerleave", out);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("scroll", out);
      document.documentElement.removeEventListener("pointerleave", out);
    };
  }, []);
  return (
    <div ref={ref} className="cursor" aria-hidden>
      <span />
    </div>
  );
}
