import { useRef, useState, type CSSProperties } from "react";
import { stack } from "../data/site";
import { Read, clamp, useScrollFrame } from "./ui";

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
          ["5", "projects on this page"],
          ["6", "attack scenarios simulated"],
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
        <h2>What I build with</h2>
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
