import { useEffect, useRef, useState, type CSSProperties } from "react";
import { more, projects } from "../data/site";
import type { Pane, Stage } from "./work/stage";
import { clamp } from "./ui";

/** five findings from Bastion's own sample files, with the change its fixer makes */
const FINDINGS: [id: string, what: string, bad: string, good: string][] = [
  ["CKV_AWS_20", "Anyone on the internet can read this storage bucket.", 'acl = "public-read"', 'acl = "private"'],
  ["CKV_AWS_24", "Remote login is open to the whole internet.", 'cidr_blocks = ["0.0.0.0/0"]', 'cidr_blocks = ["10.0.0.0/16"]'],
  ["CKV_AWS_16", "The database is stored unencrypted.", "storage_encrypted = false", "storage_encrypted = true"],
  ["CKV_AWS_17", "The database can be reached from outside.", "publicly_accessible = true", "publicly_accessible = false"],
  ["CKV_K8S_16", "This container has full control of its host.", "privileged: true", "privileged: false"],
];
const RULES = ["No defense", "Block the network", "Scan everything", "Scan what leaves"];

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
 * One pinned stage. Scrolling runs each project's model, then a ring opens on the next one's subject and grows until
 * it has passed the edges of the screen. Without WebGL, or with reduced motion, it's a plain page with still pictures.
 */
export default function Work() {
  const [live] = useState(canPlay);
  const [now, setNow] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const send = useRef<(i: number, name: string, v: number) => void>(() => {});
  const [rule, setRule] = useState(3);
  const [rack, setRack] = useState(-1);

  useEffect(() => {
    if (!live) return;
    const box = track.current!;
    const el = pin.current!;
    const cv = canvas.current!;
    const cards = [...el.querySelectorAll<HTMLElement>(".shot")];
    // plain numbers count up; ranges and fractions are left as they are
    const counts = cards.map((c) =>
      [...c.querySelectorAll<HTMLElement>(".shot__nums dd")].map((o) => {
        const full = o.textContent ?? "";
        const n = /^[\d,]+$/.test(full) ? +full.replace(/,/g, "") : 0;
        return { o, at: (k: number) => (n > 9 && k < 1 ? Math.round(n * smooth(k)).toLocaleString("en") : full) };
      })
    );
    let stage: Stage | null = null;
    let dead = false;
    let raf = 0;
    let on = false;
    let last = 0;
    let s = -1;
    let front = 0;
    let held = false;
    let tick = 0;
    const names = [...el.querySelectorAll<HTMLElement>(".reel button")];
    const reads = cards.map((c) => c.querySelector(".play__read"));
    send.current = (i, name, v) => stage?.act(i, name, v);
    const tell = (tag: readonly [string, string] | null, x: number, y: number) => {
      const l = label.current!;
      l.dataset.on = tag ? "1" : "";
      if (!tag) return;
      if (l.firstElementChild!.textContent !== tag[0]) l.firstElementChild!.textContent = tag[0];
      if (l.lastElementChild!.textContent !== tag[1]) l.lastElementChild!.textContent = tag[1];
      const wide = l.offsetWidth;
      l.style.transform = `translate(${Math.round(clamp(x + 22, 10, el.offsetWidth - wide - 10))}px, ${Math.round(Math.max(110, y - l.offsetHeight - 18))}px)`;
    };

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
        // (once the old words have gone)
        const w = i ? smooth(clamp((into - 0.2) / 0.8)) : 1;
        const cx = narrow ? 0.5 : projects[i].side === "left" ? 0.285 : 0.715;
        const cy = narrow ? 0.29 : 0.5;
        const wide = el.offsetWidth;
        const x = cx * wide;
        const y = cy * vh;
        const far = Math.hypot(Math.max(x, wide - x), Math.max(y, vh - y)) + 6;
        const r = far * w;
        const whole = w >= 1;
        panes.push({ i, p, x0: 0, x1: 1, y0: 0, y1: 1, iris: whole ? undefined : { x, y, r } });
        c.style.clipPath = whole ? "none" : `circle(${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`;
        const say = Math.min(i ? clamp((into - 0.66) / 0.34) : 1, 1 - clamp(out / 0.2));
        c.style.setProperty("--say", String(say));
        // the figures run up with the words
        counts[i].forEach((d) => {
          const t = d.at(say);
          if (d.o.textContent !== t) d.o.textContent = t;
        });
        c.style.setProperty("--p", String(p));
        names[i]?.style.setProperty("--p", String(p));
        if (into > 0.6) top = i;
      });
      if (top !== front) {
        front = top;
        tell(null, 0, 0);
        setNow(top);
      }
      cards.forEach((c, i) => (c.inert = i !== front));
      if (stage) {
        stage.draw(panes, ms / 1000, dt, held);
        el.dataset.ready = "";
        if (tick++ % 8 === 0) {
          const r = reads[front];
          const say = stage.read(front);
          if (r && r.textContent !== say) r.textContent = say;
        }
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
      if ((e.target as HTMLElement).closest("a, button, input, .shot__text, .play")) return;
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
        const [x, y] = at(e);
        const free = !(e.target as HTMLElement).closest(".shot__text, .reel, .play");
        const o = free ? stage.over(front, x, y) : null;
        el.dataset.over = o ? (o.part ? "part" : "room") : "";
        tell(o?.tag ?? null, x, y);
      }
    };
    const up = (e: PointerEvent) => {
      if (!held || e.pointerId !== id) return;
      held = false;
      if (far >= 7 || e.type !== "pointerup" || !stage) return;
      const [x, y] = at(e);
      if (e.pointerType !== "mouse") tell(stage.over(front, x, y).tag, x, y);
      const got = stage.tap(front, x, y);
      if (projects[front].id === "bastion") setRack(got ?? -1);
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

  // other sections can ask for a project by name; the event is cancelled to say it was handled
  useEffect(() => {
    if (!live) return;
    const ask = (e: Event) => {
      const i = projects.findIndex((p) => p.id === (e as CustomEvent<string>).detail);
      if (i < 0) return;
      e.preventDefault();
      go(i);
    };
    window.addEventListener("project", ask);
    return () => window.removeEventListener("project", ask);
  });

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
              {live && (
                <div className="play">
                  {p.id === "motionproof" && (
                    <label className="play__row">
                      Looser parts
                      <input type="range" min={0.4} max={2.4} step={0.05} defaultValue={1} onChange={(e) => send.current(i, "loose", +e.target.value)} />
                    </label>
                  )}
                  {p.id === "offscript" && (
                    <div className="play__row" role="group" aria-label="Defense">
                      {RULES.map((r, k) => (
                        <button key={r} type="button" aria-pressed={rule === k} onClick={() => (setRule(k), send.current(i, "rule", k))}>
                          {r}
                        </button>
                      ))}
                    </div>
                  )}
                  {p.id === "turncoat" && (
                    <div className="play__row">
                      <button type="button" onClick={() => send.current(i, "again", 0)}>
                        Record it again
                      </button>
                    </div>
                  )}
                  {p.id === "bastion" && rack >= 0 && (
                    <div className="find">
                      <p>
                        <b>{FINDINGS[rack][0]}</b> {FINDINGS[rack][1]}
                      </p>
                      <pre>
                        <del>- {FINDINGS[rack][2]}</del>
                        {"\n"}
                        <ins>+ {FINDINGS[rack][3]}</ins>
                      </pre>
                      <button type="button" onClick={() => (send.current(i, "fix", rack), setRack(-1))}>
                        Apply the fix
                      </button>
                    </div>
                  )}
                  {p.id === "trustgraph" && (
                    <div className="play__row">
                      <button type="button" onClick={() => send.current(i, "reset", 0)}>
                        Put them back
                      </button>
                    </div>
                  )}
                  <p className="play__read" aria-live="off" />
                  <p className="play__hint">{p.hint}</p>
                </div>
              )}
            </article>
          ))}
          {live && (
            <div ref={label} className="name" aria-hidden>
              <b />
              <span />
            </div>
          )}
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
