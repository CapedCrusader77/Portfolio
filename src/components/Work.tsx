import { useRef, type CSSProperties } from "react";
import { more, projects } from "../data/site";
import { clamp, useScrollFrame } from "./ui";

/** each project is a full screen that pins, then lets the next one slide over it */
export default function Work() {
  const ref = useRef<HTMLDivElement>(null);
  useScrollFrame(ref, (b, vh, el) => {
    const step = el.children.length > 1 ? (b.height - vh) / (el.children.length - 1) : vh;
    for (let i = 0; i < el.children.length; i++) {
      const c = el.children[i] as HTMLElement;
      const t = (-b.top - step * i) / vh;
      c.style.setProperty("--in", String(clamp(1 + t)));
      c.style.setProperty("--out", String(i === el.children.length - 1 ? 0 : clamp(t - (step / vh - 1))));
    }
  });
  return (
    <section id="work" className="work" aria-label="Projects">
      <div ref={ref} className="work__stack">
        {projects.map((p, i) => (
          <article key={p.id} id={p.id} className="shot" data-side={p.side} style={{ "--paper": p.paper, "--ink": p.ink } as CSSProperties}>
            <div className="shot__pic">
              <img src={p.image} alt={p.alt} style={{ objectPosition: p.focus }} loading={i ? "lazy" : "eager"} decoding="async" />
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
          </article>
        ))}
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
