import { useEffect, useRef, useState, type CSSProperties } from "react";
import { stack } from "../data/site";
import { Flex, Read, clamp, useScrollFrame } from "./ui";

export function About() {
  return (
    <section id="about" className="about">
      <Read
        className="about__say"
        text="I build AI that explains itself, defences you can test by attacking them, and robots that cope with real sensors and noisy data."
      />
      <dl className="about__nums">
        {[
          ["2", "degrees at the same time"],
          ["5", "projects below"],
          ["9,090", "AI agent trials replayed"],
          ["1,000", "virtual assemblies per run"],
        ].map(([n, l]) => (
          <div key={l}>
            <dd>{n}</dd>
            <dt>{l}</dt>
          </div>
        ))}
      </dl>
      <div className="study">
        <article>
          <p>2025 to 2029</p>
          <h3>B.Tech in Artificial Intelligence and Robotics</h3>
          <p>VIT Chennai</p>
          <p>Autonomous mobile robots, micro-ROS, forward and inverse kinematics, computer vision, real-time control loops and sensor fusion.</p>
        </article>
        <article>
          <p>2025 to now</p>
          <h3>BS in Data Science and Applications</h3>
          <p>IIT Madras</p>
          <p>Computational statistics, linear algebra, deep learning architectures, high-dimensional probability and decision sciences.</p>
        </article>
        <article>
          <p>Always</p>
          <h3>Side projects, open source and hackathons</h3>
          <p>Chennai, India</p>
          <p>Reading other people's codebases, prototyping, and turning research into code that runs reliably.</p>
        </article>
      </div>
    </section>
  );
}

export function Stack() {
  const [at, setAt] = useState<[number, number]>([0, 0]);
  const [pic, setPic] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  // the picture belongs to whichever group is being read
  useScrollFrame(list, (_b, vh, el) => {
    let n = 0;
    el.querySelectorAll(".stack__group").forEach((g, i) => {
      if (g.getBoundingClientRect().top < vh * 0.55) n = i;
    });
    setPic(n);
  });
  return (
    <section id="stack" className="stack" style={{ "--paper": stack[pic].paper, "--ink": stack[pic].ink } as CSSProperties}>
      <div className="stack__pics">
        {stack.map((g, i) => (
          <img key={g.image} src={g.image} alt={i === pic ? g.alt : ""} data-on={i === pic || undefined} loading="lazy" decoding="async" />
        ))}
      </div>
      <div className="stack__list" ref={list}>
        <Flex>What I build with</Flex>
        {stack.map((g, i) => (
          <div key={g.title} className="stack__group" data-on={i === pic || undefined}>
            <h3>{g.title}</h3>
            {g.tools.map((t, k) => {
              const on = at[0] === i && at[1] === k;
              return (
                <div key={t.name} className="tool" data-on={on || undefined}>
                  <button type="button" aria-expanded={on} aria-controls={`tool-${i}-${k}`} onClick={() => (setAt([i, k]), setPic(i))}>
                    {t.name}
                  </button>
                  <div id={`tool-${i}-${k}`} className="tool__more" inert={!on}>
                    <div>
                      <p>{t.text}</p>
                      <p>
                        <b>With</b> {t.items}
                      </p>
                      <p>
                        <b>Used in</b> {t.used}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

const STEPS: [string, string][] = [
  ["Model", "The maths, on paper first."],
  ["Simulate", "Robots in Gazebo, attacks in a sandbox."],
  ["Integrate", "Real data, real noise."],
  ["Deploy", "Measure, then go round again."],
];
export function Process() {
  const ref = useRef<HTMLOListElement>(null);
  useScrollFrame(ref, (b, vh, el) => {
    const p = ((vh * 0.8 - b.top) / (b.height + vh * 0.12)) * STEPS.length;
    for (let i = 0; i < el.children.length; i++) (el.children[i] as HTMLElement).style.setProperty("--fill", `${clamp(p - i) * 100}%`);
  });
  return (
    <section className="process" aria-label="How I work">
      <ol ref={ref}>
        {STEPS.map(([t, d]) => (
          <li key={t}>
            <h2>{t}</h2>
            <p>{d}</p>
          </li>
        ))}
      </ol>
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
