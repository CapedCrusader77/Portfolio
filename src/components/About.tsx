import { useEffect, useRef, useState, type CSSProperties } from "react";
import { more, projects, stack } from "../data/site";
import type { Pane, Stage } from "./work/stage";
import { dots, step } from "./ink";
import { Flex, canPlay, clamp, smooth, useHand, usePlayhead } from "./ui";

const NUMS: [number, string][] = [
  [2, "degrees at the same time"],
  [5, "projects below"],
  [9090, "AI agent trials replayed"],
  [1000, "virtual assemblies per run"],
];
const STUDY: [string, string, string, string][] = [
  ["2025 to 2029", "B.Tech in Artificial Intelligence and Robotics", "VIT Chennai", "Autonomous mobile robots, micro-ROS, forward and inverse kinematics, computer vision, real-time control loops and sensor fusion."],
  ["2025 to now", "BS in Data Science and Applications", "IIT Madras", "Computational statistics, linear algebra, deep learning architectures, high-dimensional probability and decision sciences."],
  ["Always", "Side projects, open source and hackathons", "Chennai, India", "Reading other people's codebases, prototyping, and turning research into code that runs reliably."],
];
const SAY = "I build AI that explains itself, defences you can test by attacking them, and robots that cope with real sensors and noisy data.";

/** three beats on one screen: the sentence lights up, the numbers run up, the studies slide over them */
export function About() {
  const [live] = useState(canPlay);
  const ref = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const clean = useRef(true);
  const hand = useHand(pin);
  usePlayhead(ref, live, (at, _t, dt) => {
    const el = ref.current!;
    // it takes over from the opening scene the moment it's pinned, in the same colour, so there's no seam
    const here = el.getBoundingClientRect().top <= 0.5;
    if (here !== ("in" in el.dataset)) here ? (el.dataset.in = "") : delete el.dataset.in;
    const come = smooth(at, -0.06, 0.55);
    const s = at - 0.5;
    const say = el.querySelector<HTMLElement>(".about__say")!;
    const n = (s + 0.55) / 1.55;
    const w = say.children;
    for (let i = 0; i < w.length; i++) (w[i] as HTMLElement).style.opacity = String(0.13 + 0.87 * clamp((n * (w.length + 4) - i) / 4));
    const gone = smooth(s, 1.15, 1.75);
    say.style.transform = `translateY(${-gone * 46}vh) scale(${(0.35 + 0.65 * come) * (1 - gone * 0.12)})`;
    say.style.opacity = String((1 - gone) * clamp(come * 1.8));
    const nums = el.querySelectorAll<HTMLElement>(".about__nums > div");
    nums.forEach((d, i) => {
      const k = smooth(s, 1.35 + i * 0.13, 1.95 + i * 0.13);
      const off = smooth(s, 2.5 + i * 0.05, 3.0 + i * 0.05);
      d.style.transform = `translateY(${(1 - k) * 60 - off * 60}vh)`;
      d.style.opacity = String(k * (1 - off));
      const v = Math.round(NUMS[i][0] * smooth(s, 1.5 + i * 0.13, 2.3 + i * 0.13)).toLocaleString("en");
      const dd = d.firstElementChild!;
      if (dd.textContent !== v) dd.textContent = v;
    });
    // one dot for every one of them, over each number. A phone has no room for ten thousand
    const cv = canvas.current!;
    const busy = s > 1.3 && s < 3.15 && window.innerWidth > 900;
    if (busy || !clean.current) {
      clean.current = !busy;
      hand.on += (hand.want - hand.on) * (1 - Math.exp(-dt * 6));
      const box = nums[0].parentElement!;
      dots(
        cv,
        NUMS.map(([n], i) => ({ n: busy ? n : 0, x: box.offsetLeft + nums[i].offsetLeft + 4, wide: nums[i].offsetWidth * 0.96, in: smooth(s, 1.5 + i * 0.13, 2.3 + i * 0.13), out: smooth(s, 2.5 + i * 0.05, 3.0 + i * 0.05) })),
        box.offsetTop - cv.clientHeight * 0.035,
        hand
      );
    }
    el.querySelectorAll<HTMLElement>(".study article").forEach((a, i) => {
      const k = smooth(s, 3.02 + i * 0.22, 3.7 + i * 0.22);
      a.style.transform = `translate(${(1 - k) * 70}vw, 0) skewX(${(1 - k) * -9}deg)`;
      a.style.opacity = String(clamp(k * 1.6));
    });
  });
  return (
    <section id="about" className="about" ref={ref} data-live={live || undefined}>
      <div className="about__pin" ref={pin}>
        {live && <canvas ref={canvas} className="about__dots" aria-hidden />}
        <p className="about__say">
          {SAY.split(" ").map((w, i) => (
            <span key={i}>{w} </span>
          ))}
        </p>
        <dl className="about__nums">
          {NUMS.map(([n, l]) => (
            <div key={l}>
              <dd>{n.toLocaleString("en")}</dd>
              <dt>{l}</dt>
            </div>
          ))}
        </dl>
        <div className="study">
          {STUDY.map(([when, what, where, text]) => (
            <article key={what}>
              <p>{when}</p>
              <h3>{what}</h3>
              <p>{where}</p>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/** the name of a project, linked to wherever it can be seen */
function Where({ name }: { name: string }) {
  const here = projects.find((p) => p.title === name);
  const there = more.find((m) => m[0] === name);
  if (here)
    return (
      <a href={`#${here.id}`} onClick={(e) => !window.dispatchEvent(new CustomEvent("project", { detail: here.id, cancelable: true })) && e.preventDefault()}>
        {name}
      </a>
    );
  if (there)
    return (
      <a href={there[2]} target="_blank" rel="noreferrer">
        {name}
      </a>
    );
  return <>{name}</>;
}

/** screens each group of tools gets */
const SPAN = 1.7;
export function Stack() {
  const [live] = useState(canPlay);
  const [at, setAt] = useState<[number, number]>([0, 0]);
  const pic = at[0];
  const ref = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const box = useRef({ held: false, id: -1, x: 0, far: 0, auto: "", told: "" });
  const chosen = useRef(at);
  chosen.current = at;

  useEffect(() => {
    if (!live) return;
    const el = ref.current!;
    const cv = canvas.current!;
    let dead = false;
    const load = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        load.disconnect();
        import("./work/stage")
          .then((m) => m.createStage(cv, stack.map((g) => ({ id: g.id, paper: g.paper, side: "left" as const, fade: true }))))
          .then((x) => (dead ? x.dispose() : (stage.current = x)))
          .catch(() => {});
      },
      { rootMargin: "200% 0px" }
    );
    load.observe(el);
    const now = () => clamp(Math.floor(-el.getBoundingClientRect().top / window.innerHeight / SPAN + 0.12), 0, stack.length - 1);
    const xy = (e: PointerEvent) => {
      const b = cv.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top] as const;
    };
    const b = box.current;
    const down = (e: PointerEvent) => Object.assign(b, { held: true, id: e.pointerId, x: e.clientX, far: 0 });
    const move = (e: PointerEvent) => {
      const s = stage.current;
      if (!s) return;
      if (e.pointerType === "mouse") Object.assign(s.pointer, { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 });
      if (!b.held || e.pointerId !== b.id) return;
      b.far += Math.abs(e.clientX - b.x);
      s.spin(now(), (e.clientX - b.x) * 0.006);
      b.x = e.clientX;
    };
    const up = (e: PointerEvent) => {
      if (b.held && b.far < 7 && e.type === "pointerup") stage.current?.tap(now(), ...xy(e));
      b.held = false;
    };
    const key = (e: KeyboardEvent) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) stage.current?.key(stack.length - 1, e.code, e.type === "keydown");
    };
    const size = () => stage.current?.resize();
    cv.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("resize", size);
    return () => {
      dead = true;
      load.disconnect();
      cv.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("resize", size);
      stage.current?.dispose();
      stage.current = null;
    };
  }, [live]);

  usePlayhead(ref, live, (s, t, dt) => {
    const el = ref.current!;
    const last = stack.length - 1;
    const panes: Pane[] = [];
    const [w, h] = [window.innerWidth, el.firstElementChild!.clientHeight];
    const [x, y] = w < 900 ? [w * 0.5, h * 0.29] : [w * 0.285, h * 0.5];
    const far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 6;
    let top = 0;
    el.querySelectorAll<HTMLElement>(".stack__group").forEach((g, i) => {
      const from = i ? smooth(s, i * SPAN - 0.5, i * SPAN) : 1;
      const to = i < last ? smooth(s, (i + 1) * SPAN - 0.5, (i + 1) * SPAN) : 0;
      // a ring opens on the next model and grows past the screen; its words come in once it has reached them
      if (from > 0 && to < 1) panes.push({ i, p: clamp((s - i * SPAN + 0.32) / (SPAN - 0.3)), x0: 0, x1: 1, y0: 0, y1: 1, iris: from < 1 ? { x, y, r: far * from } : undefined });
      if (from > 0.62) top = i;
      const o = clamp(from * 2.6 - 1.6) * (1 - clamp(to * 3.4));
      g.style.setProperty("--say", String(o));
      g.style.transform = `translateY(${-to * 22}vh)`;
      g.style.visibility = o > 0.01 ? "visible" : "hidden";
    });
    const i = clamp(Math.floor((s + 0.2) / SPAN), 0, last);
    const n = stack[i].tools.length;
    const k = clamp(Math.floor((((s - i * SPAN + 0.1) / (SPAN - 0.45)) * n)), 0, n - 1);
    // the tools open one after another, until someone picks one by hand
    const id = `${i}-${k}`;
    if (id !== box.current.auto) {
      box.current.auto = id;
      setAt([i, k]);
    }
    if (el.style.getPropertyValue("--ink") !== stack[top].ink) {
      el.style.setProperty("--paper", stack[top].paper);
      el.style.setProperty("--ink", stack[top].ink);
      window.dispatchEvent(new Event("ink"));
    }
    if (stage.current) {
      // the model acts out whichever tool is open
      const tell = chosen.current.join();
      if (tell !== box.current.told) {
        box.current.told = tell;
        stage.current.act(chosen.current[0], "tool", chosen.current[1]);
      }
      stage.current.draw(panes, t, dt, box.current.held);
      el.dataset.ready = "";
    }
  });

  return (
    <section id="stack" className="stack" ref={ref} data-live={live || undefined} style={(live ? { height: `${(stack.length * SPAN - 0.3 + 1) * 100}svh` } : { "--paper": stack[pic].paper, "--ink": stack[pic].ink }) as CSSProperties}>
      <div className="stack__pin">
        <div className="stack__pics">
          {stack.map((g, i) => (
            <img key={g.image} src={g.image} alt={i === pic ? g.alt : ""} data-on={i === pic || undefined} loading="lazy" decoding="async" />
          ))}
        </div>
        {live && <canvas ref={canvas} className="stack__canvas" data-cursor="Drag" aria-hidden />}
        <div className="stack__list">
          <Flex>What I build with</Flex>
          <div className="stack__groups">
            {stack.map((g, i) => (
              <div key={g.title} className="stack__group" style={live ? ({ "--ink": g.ink } as CSSProperties) : undefined} data-on={i === pic || undefined} inert={live && i !== pic}>
                <h3>{g.title}</h3>
                {g.tools.map((t, k) => {
                  const on = at[0] === i && at[1] === k;
                  return (
                    <div key={t.name} className="tool" data-on={on || undefined}>
                      <button type="button" aria-expanded={on} aria-controls={`tool-${i}-${k}`} onClick={() => setAt([i, k])}>
                        {t.name}
                      </button>
                      <div id={`tool-${i}-${k}`} className="tool__more" inert={!on}>
                        <div>
                          <p>{t.text}</p>
                          <p>
                            <b>With</b> {t.items}
                          </p>
                          <p>
                            <b>Used in</b>{" "}
                            {t.used.split(", ").map((u, n) => (
                              <span key={u}>
                                {n > 0 && ", "}
                                <Where name={u} />
                              </span>
                            ))}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {live && i === stack.length - 1 && <p className="stack__try">Type something. It's listening to your keyboard.</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** each word, a line about it, and the straight-sided letter the camera flies through */
const STEPS: [string, string, number][] = [
  ["Model", "The maths, on paper first.", 4],
  ["Simulate", "Robots in Gazebo, attacks in a sandbox.", 4],
  ["Integrate", "Real data, real noise.", 0],
  ["Deploy", "Measure, then go round again.", 3],
];
const STEP = 1.15;
const TONE = ["#dadad6", "#161817"];
/** four words on one screen; the camera flies through a letter of each, and its ink becomes the next background */
export function Process() {
  const [live] = useState(canPlay);
  const ref = useRef<HTMLElement>(null);
  const stems = useRef<[number, number][]>([]);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hand = useHand(box);
  useEffect(() => {
    if (!live) return;
    const el = ref.current!;
    const measure = () =>
      (stems.current = [...el.querySelectorAll<HTMLElement>("h2")].map((h) => {
        const l = h.querySelector<HTMLElement>("[data-stem]")!;
        return [l.offsetLeft + l.offsetWidth * 0.5, l.offsetTop + l.offsetHeight * 0.5];
      }));
    document.fonts.ready.then(measure);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [live]);
  usePlayhead(ref, live, (s, t, dt) => {
    const el = ref.current!;
    const pin = el.firstElementChild as HTMLElement;
    const [w, h] = [pin.clientWidth, pin.clientHeight];
    const now = clamp(Math.floor(s / STEP), 0, STEPS.length - 1);
    pin.style.background = TONE[now % 2];
    hand.on += (hand.want - hand.on) * (1 - Math.exp(-dt * 6));
    const part = s / STEP - now;
    step(canvas.current!, now, TONE[(now + 1) % 2], t, now ? smooth(part, 0, 0.42) : smooth(s, -0.7, 0.2), smooth(part, 0.52, 0.8), hand);
    el.querySelectorAll<HTMLElement>("li").forEach((li, i) => {
      li.style.visibility = i === now ? "visible" : "hidden";
      if (i !== now || !stems.current[i]) return;
      const q = s / STEP - i;
      const into = i ? smooth(q, 0, 0.2) : 1;
      const z = clamp((q - 0.46) / 0.54);
      const head = li.firstElementChild as HTMLElement;
      const [x, y] = stems.current[i];
      const scale = (0.72 + 0.28 * into) * Math.pow(150, z * z * z);
      // the letter drifts to the middle of the screen as it grows
      const m = smooth(z, 0, 0.75);
      const dx = (w / 2 - (head.offsetLeft + x)) * m;
      const dy = (h / 2 - (head.offsetTop + y)) * m;
      head.style.transformOrigin = `${x}px ${y}px`;
      head.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
      head.style.opacity = String(into);
      const p = li.lastElementChild as HTMLElement;
      p.style.opacity = String(into * (1 - clamp(z * 5)));
      p.style.transform = `translateY(${(1 - into) * 40}px)`;
    });
  });
  return (
    <section ref={ref} className="process" aria-label="How I work" data-live={live || undefined} style={live ? { height: `${(STEPS.length * STEP + 1) * 100}svh` } : undefined}>
      <div className="process__pin" ref={box}>
      {live && <canvas ref={canvas} className="process__ink" aria-hidden />}
      <ol>
        {STEPS.map(([t, d, stem], i) => (
          <li key={t} style={{ color: TONE[(i + 1) % 2] }}>
            <h2 aria-label={t}>
              {[...t].map((c, k) => (
                <span key={k} aria-hidden data-stem={k === stem ? "" : undefined}>
                  {c}
                </span>
              ))}
            </h2>
            <p>{d}</p>
          </li>
        ))}
      </ol>
      </div>
    </section>
  );
}

const WORDS = "Agents, Sandboxes, MuJoCo, Terraform, LiDAR, FastAPI, Kubernetes, Three.js, ROS2, strace, Gemini, Docker".split(", ");
/** a line of tools that runs with the scroll: faster, and leaning, the harder you scroll; drag it to throw it */
export function Strip() {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const r = row.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let x = 0;
    let v = 0;
    let lean = 0;
    let y = window.scrollY;
    let raf = 0;
    let on = false;
    let last = 0;
    let held = false;
    let px = 0;
    const frame = (t: number) => {
      raf = 0;
      if (!on) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const dy = window.scrollY - y;
      y = window.scrollY;
      v += dy * 5;
      v *= Math.exp(-dt * 3.2);
      if (!held) x -= (70 + v) * dt;
      const w = r.scrollWidth / 2;
      x = ((x % w) - w) % w;
      lean += (clamp(v / 90, -16, 16) - lean) * (1 - Math.exp(-dt * 8));
      r.style.transform = `translate3d(${x}px,0,0) skewX(${-lean}deg)`;
    };
    const io = new IntersectionObserver(([e]) => {
      on = e.isIntersecting;
      last = performance.now();
      y = window.scrollY;
      if (on && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(r.parentElement!);
    const down = (e: PointerEvent) => ((held = true), (px = e.clientX), (v = 0));
    const move = (e: PointerEvent) => {
      if (!held) return;
      x += e.clientX - px;
      v = -(e.clientX - px) * 40;
      px = e.clientX;
    };
    const up = () => (held = false);
    r.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      r.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);
  return (
    <section className="strip" aria-label="Tools" data-cursor="Drag">
      <div ref={row} className="strip__row">
        {[0, 1].map((k) => (
          <ul key={k} aria-hidden={k === 1}>
            {WORDS.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}
