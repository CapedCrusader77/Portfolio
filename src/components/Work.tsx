import { useEffect, useRef, useState, type CSSProperties } from "react";
import { more, projects } from "../data/site";
import type { Pane, Stage } from "./work/stage";
import { clamp } from "./ui";

/** screens of scrolling each project gets, and how much of that is spent opening into the next one */
const LONG = 2.3;
const WIPE = 0.8;
const N = projects.length;
const smooth = (v: number) => v * v * (3 - 2 * v);

const canPlay = () => {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
};

/**
 * One pinned stage. Scrolling runs each project's model, then a window opens from the middle of the next one's
 * subject until it fills the screen. Without WebGL, or with reduced motion, it's a plain page with still pictures.
 */
export default function Work() {
  const [live] = useState(canPlay);
  const [now, setNow] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!live) return;
    const box = track.current!;
    const el = pin.current!;
    const cv = canvas.current!;
    const cards = [...el.querySelectorAll<HTMLElement>(".shot")];
    let stage: Stage | null = null;
    let dead = false;
    let raf = 0;
    let on = false;
    let last = 0;
    let s = -1;
    let front = 0;
    let held = false;

    const frame = (ms: number) => {
      raf = 0;
      if (!on) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (ms - last) / 1000 || 0.016);
      last = ms;
      const vh = el.offsetHeight;
      const goal = clamp(-box.getBoundingClientRect().top / vh, 0, (N - 1) * LONG + LONG - WIPE);
      // a little weight behind the scroll; far jumps don't drag the page through everything in between
      s = s < 0 || Math.abs(goal - s) > 3 ? goal : s + (goal - s) * (1 - Math.exp(-dt * 9));
      const narrow = window.innerWidth < 900;
      const panes: Pane[] = [];
      let top = 0;
      cards.forEach((c, i) => {
        const into = i ? clamp((s - (i * LONG - WIPE)) / WIPE) : 1;
        const out = i < N - 1 ? clamp((s - ((i + 1) * LONG - WIPE)) / WIPE) : 0;
        const seen = (i === 0 || into > 0.2) && out < 1;
        c.style.visibility = seen ? "visible" : "hidden";
        if (!seen) return;
        const p = clamp((s - i * LONG + WIPE * 0.35) / (LONG - WIPE * 0.75));
        // the window: it starts as a slit on the subject and opens to the edges
        // (once the old words have gone)
        const w = i ? smooth(clamp((into - 0.2) / 0.8)) : 1;
        const cx = narrow ? 0.5 : projects[i].side === "left" ? 0.285 : 0.715;
        const cy = narrow ? 0.29 : 0.5;
        const tall = Math.min(1, w * 1.7);
        const pane = { i, p, x0: cx * (1 - w), x1: cx + (1 - cx) * w, y0: cy * (1 - tall), y1: cy + (1 - cy) * tall };
        panes.push(pane);
        c.style.clipPath = `inset(${pane.y0 * 100}% ${(1 - pane.x1) * 100}% ${(1 - pane.y1) * 100}% ${pane.x0 * 100}%)`;
        c.style.setProperty("--say", String(Math.min(i ? clamp((into - 0.72) / 0.28) : 1, 1 - clamp(out / 0.2))));
        c.style.setProperty("--p", String(p));
        if (into > 0.5) top = i;
      });
      if (top !== front) {
        front = top;
        setNow(top);
      }
      cards.forEach((c, i) => (c.inert = i !== front));
      if (stage) {
        stage.draw(panes, ms / 1000, dt, held);
        el.dataset.ready = "";
      }
    };

    const load = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        load.disconnect();
        import("./work/stage")
          .then((m) => m.createStage(cv, projects))
          .then((x) => (dead ? x.dispose() : (stage = x)))
          .catch(() => {}); // the still pictures are already there
      },
      { rootMargin: "250% 0px" }
    );
    load.observe(box);
    const show = new IntersectionObserver(([e]) => {
      on = e.isIntersecting;
      last = performance.now();
      if (on && !raf) raf = requestAnimationFrame(frame);
    });
    show.observe(box);

    const at = (e: PointerEvent) => {
      const b = cv.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top] as const;
    };
    let id = -1;
    let x0 = 0;
    let y0 = 0;
    let lx = 0;
    let far = 0;
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("a, button, .shot__text")) return;
      id = e.pointerId;
      [x0, y0] = [e.clientX, e.clientY];
      lx = x0;
      far = 0;
      held = true;
    };
    const move = (e: PointerEvent) => {
      if (!stage) return;
      if (e.pointerType === "mouse") {
        stage.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
        stage.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      }
      if (held && e.pointerId === id) {
        far = Math.max(far, Math.hypot(e.clientX - x0, e.clientY - y0));
        stage.spin(front, (e.clientX - lx) * 0.006);
        lx = e.clientX;
      } else if (e.pointerType === "mouse" && el.contains(e.target as Node)) {
        el.dataset.over = (e.target as HTMLElement).closest(".shot__text, .reel") ? "" : stage.over(front, ...at(e)) ? "part" : "room";
      }
    };
    const up = (e: PointerEvent) => {
      if (!held || e.pointerId !== id) return;
      held = false;
      if (far < 7 && e.type === "pointerup") stage?.tap(front, ...at(e));
    };
    const size = () => stage?.resize();
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("resize", size);
    return () => {
      dead = true;
      on = false;
      cancelAnimationFrame(raf);
      load.disconnect();
      show.disconnect();
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("resize", size);
      stage?.dispose();
    };
  }, [live]);

  // on a phone the row of names is wider than the screen, so keep the current one in view
  useEffect(() => {
    const b = pin.current?.querySelector<HTMLElement>(".reel [aria-current]");
    b?.parentElement?.scrollTo({ left: b.offsetLeft - 60, behavior: "smooth" });
  }, [now]);

  const go = (i: number) => {
    const b = track.current!;
    window.scrollTo({ top: window.scrollY + b.getBoundingClientRect().top + (i * LONG + 0.02) * pin.current!.offsetHeight, behavior: "instant" });
  };

  return (
    <section id="work" className="work" aria-label="Projects" data-live={live || undefined}>
      <div ref={track} className="work__track" style={live ? { height: `${((N - 1) * LONG + LONG - WIPE + 1) * 100}svh` } : undefined}>
        <div ref={pin} className="work__pin">
          {live && <canvas ref={canvas} className="work__canvas" aria-hidden />}
          {projects.map((p, i) => (
            <article key={p.id} id={p.id} className="shot" data-side={p.side} style={{ "--paper": p.paper, "--ink": p.ink } as CSSProperties}>
              <div className="shot__pic">
                <img src={p.image} alt={p.alt} style={{ objectPosition: p.focus }} loading={i ? "lazy" : "eager"} decoding="async" draggable={false} />
              </div>
              <div className="shot__text">
                <h2>{p.title}</h2>
                <p className="shot__lead">{p.desc}</p>
                <ul className="shot__points">
                  {p.points.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <dl className="shot__nums">
                  {p.metrics.map(([n, l]) => (
                    <div key={l}>
                      <dd>{n}</dd>
                      <dt>{l}</dt>
                    </div>
                  ))}
                </dl>
                <div className="shot__foot">
                  <a className="btn" href={p.repo} target="_blank" rel="noreferrer">
                    {p.repoLabel}
                    <span className="sr"> for {p.title}</span>
                  </a>
                  <p>{p.tags.join(", ")}</p>
                </div>
              </div>
              {live && <p className="shot__hint">{p.hint}</p>}
            </article>
          ))}
          {live && (
            <nav className="reel" aria-label="Projects">
              {projects.map((p, i) => (
                <button key={p.id} type="button" aria-current={i === now || undefined} onClick={() => go(i)}>
                  {p.title}
                </button>
              ))}
            </nav>
          )}
        </div>
      </div>
      <ul className="more" aria-label="More work">
        {more.map(([t, d, h]) => (
          <li key={t}>
            <a href={h} target="_blank" rel="noreferrer">
              <b>{t}</b>
              <span>{d}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
