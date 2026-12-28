import { useEffect, useRef, useState } from "react";
import { EMAIL, GITHUB, LINKEDIN, links } from "../data/site";
import { Flex, canPlay, clamp, smooth, useIstTime, usePlayhead } from "./ui";

const FRAMES = 72;
const src = (i: number) => `/seq/${String(i).padStart(2, "0")}.webp`;

export default function Contact() {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const { label } = useIstTime();
  const [live] = useState(canPlay);
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reel = useRef<HTMLImageElement[]>([]);
  const shown = useRef("");

  // coarse frames first, so there's always something close to show, then the ones between
  useEffect(() => {
    if (!live) return;
    let dead = false;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const order = [8, 4, 2, 1].flatMap((n) => Array.from({ length: FRAMES }, (_, i) => i).filter((i) => i % n === 0 && (n === 8 || i % (n * 2) !== 0)));
        order.unshift(FRAMES - 1);
        const next = () => {
          const i = order.shift();
          if (i === undefined || dead) return;
          if (reel.current[i]) return next();
          const im = new Image();
          im.src = src(i);
          im.decode().then(() => (reel.current[i] = im), () => {}).finally(next);
        };
        for (let k = 0; k < 6; k++) next();
      },
      { rootMargin: "300% 0px" }
    );
    io.observe(root.current!);
    return () => {
      dead = true;
      io.disconnect();
    };
  }, [live]);

  usePlayhead(root, live, (s) => {
    const c = canvas.current!;
    const p = clamp((s + 0.45) / 2.35);
    const want = Math.round(p * (FRAMES - 1));
    let f: HTMLImageElement | undefined;
    let near = 0;
    for (let d = 0; d < FRAMES && !f; d++) for (const i of [want - d, want + d]) if (!f && reel.current[i]) (f = reel.current[i]), (near = i);
    const [w, h] = [c.clientWidth, c.clientHeight];
    const id = `${near} ${w} ${h}`;
    if (f && id !== shown.current) {
      shown.current = id;
      const r = Math.min(window.devicePixelRatio || 1, 1.5);
      if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) (c.width = Math.round(w * r)), (c.height = Math.round(h * r));
      const k = Math.max(c.width / f.width, c.height / f.height);
      const g = c.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      // the robot stands right of centre; keep it in view when the screen is narrow
      const x = clamp(f.width * 0.7 - c.width / k / 2, 0, f.width - c.width / k);
      g.drawImage(f, x, f.height - c.height / k, c.width / k, c.height / k, 0, 0, c.width, c.height);
      root.current!.dataset.ready = "";
    }
    const say = smooth(s, 0.95, 1.55);
    root.current!.style.setProperty("--say", String(say));
    root.current!.querySelector<HTMLElement>(".contact__text")!.inert = say < 0.5;
  });
  const copy = async () => {
    let ok = true;
    try {
      await navigator.clipboard.writeText(EMAIL);
    } catch {
      ok = false;
    }
    setCopied(ok ? "yes" : "no");
    window.setTimeout(() => setCopied(""), 1800);
  };
  return (
    <footer id="contact" className="contact" ref={root} data-live={live || undefined}>
      <div className="contact__pin">
      {live && <canvas ref={canvas} className="contact__seq" aria-hidden />}
      <img className="contact__pic" src="/art/robot.webp" alt="The robot, standing on wet concrete with one hand raised." loading="lazy" decoding="async" />
      <div className="contact__text">
        <Flex>Got something worth building?</Flex>
        <a className="contact__mail" href={`mailto:${EMAIL}`}>
          {EMAIL}
        </a>
        <div className="contact__row">
          <a className="btn" href={`mailto:${EMAIL}`}>
            Write to me
          </a>
          <button type="button" className="btn btn--line" onClick={copy} aria-live="polite">
            {copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy" : "Copy the address"}
          </button>
          <a className="btn btn--line" href={GITHUB} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a className="btn btn--line" href={LINKEDIN} target="_blank" rel="noreferrer">
            LinkedIn
          </a>
        </div>
      </div>
      <div className="contact__foot">
        <p>Chennai, {label} IST</p>
        <nav aria-label="Page index">
          {links.slice(0, -1).map(([t, h]) => (
            <a key={h} href={h}>
              {t}
            </a>
          ))}
          <a href="#top">Back to the car</a>
        </nav>
      </div>
      </div>
    </footer>
  );
}
