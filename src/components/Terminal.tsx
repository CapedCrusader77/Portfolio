import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Flex, canPlay, smooth, usePlayhead } from "./ui";
import { EMAIL, GITHUB, LINKEDIN } from "../data/site";

type Line = { id: number; input?: string; out?: ReactNode };

const skillGroups: [string, string][] = [
  ["robotics", "ROS2 Humble · SLAM · Sensor Fusion (LiDAR + Camera + IMU) · Embedded C++20 · OpenCV · Nav2 · Kinematics · Gazebo Sim · micro-ROS"],
  ["ai", "Python · PyTorch · LangGraph · Multi-Agent RAG · FastAPI · Scikit-Learn · Gemini 2.5 Flash · ChromaDB · Statistical ML · GNNs"],
  ["web", "React 19 · TypeScript · Next.js · WebSockets · Three.js · Canvas 2D · GSAP / Framer Motion · Tailwind · Node.js · PostgreSQL"],
  ["systems", "Linux POSIX · Docker · Scapy · Network Telemetry · Git / CI/CD · Cyber Ranges · Raw Sockets · Alpine Linux"],
];

const projectList: [string, string][] = [
  ["motionproof", "2026 · tolerance-aware motion simulation on MuJoCo  [new]"],
  ["offscript", "2026 · which defenses stop an AI agent leaking a key  [new]"],
  ["turncoat", "2026 · what an AI agent logged vs what it did, early experiment  [new]"],
  ["bastion", "2026 · security reviews for Terraform and Kubernetes  [new]"],
  ["trustgraph", "2026 · open-source health scoring & supply-chain risk simulation"],
  ["rootcause-iq", "2026 · multi-agent incident analysis"],
  ["siege", "2026 · live cyber range for security drills"],
];

const suggestions = ["help", "about", "education", "skills", "projects", "neofetch", "contact", "sudo hire me", "clear"];

const helpRows: [string, string][] = [
  ["help", "list every command"],
  ["about", "who is gokul?"],
  ["education", "the dual-degree path"],
  ["skills", "toolkit by domain"],
  ["projects", "project list"],
  ["neofetch", "system info"],
  ["contact", "get in touch"],
  ["cd <page>", "jump to work | about | stack | lab | contact"],
  ["sudo hire me", "open contact email"],
  ["clear", "wipe the screen"],
];

function Pre({ children }: { children: ReactNode }) {
  return <pre className="term__pre">{children}</pre>;
}

export default function Terminal() {
  const [lines, setLines] = useState<Line[]>([
    { id: 0, out: <Pre>{"gokul.a portfolio [v2026.1]\ntype 'help' to get started, or tap a command below"}</Pre> },
  ]);
  const [value, setValue] = useState("");
  const [hist, setHist] = useState<string[]>([]);
  const [hIdx, setHIdx] = useState(-1);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [lines]);

  const add = (input: string, out?: ReactNode) => setLines((l) => [...l, { id: nextId.current++, input, out }]);

  const run = (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    setHist((h) => [...h, cmd]);
    setHIdx(-1);
    const [name, ...args] = cmd.split(/\s+/);
    const key = name.toLowerCase();

    if (key === "clear") {
      setLines([]);
      return;
    }

    let out: ReactNode;
    switch (key) {
      case "help":
        out = (
          <div className="term__rows">
            {helpRows.map(([c, d]) => (
              <span key={c}>
                <b>{c}</b>
                <span>{d}</span>
              </span>
            ))}
          </div>
        );
        break;
      case "about":
      case "whoami":
        out = (
          <Pre>
            {"gokul a — ai & robotics engineer.\nb.tech ai & robotics @ vit chennai · bs data science @ iit madras.\nfocus: multi-agent ai, cybersecurity and autonomous systems."}
          </Pre>
        );
        break;
      case "education":
      case "edu":
        out = (
          <Pre>
            {"2025–2029   B.Tech, Artificial Intelligence & Robotics — VIT Chennai\n2025–now    BS, Data Science & Applications — IIT Madras\ncontinuous  side projects, open source, hackathons"}
          </Pre>
        );
        break;
      case "skills":
        out = (
          <div className="term__rows">
            {skillGroups.map(([k, v]) => (
              <span key={k}>
                <b>{k}/</b>
                <span>{v}</span>
              </span>
            ))}
          </div>
        );
        break;
      case "projects":
      case "ls":
        out = (
          <div className="term__rows">
            {projectList.map(([p, d]) => (
              <span key={p}>
                <b>{p}/</b>
                <span>{d}</span>
              </span>
            ))}
          </div>
        );
        break;
      case "neofetch":
        out = (
          <Pre>
            <b>{"gokul@robotics\n--------------\n"}</b>
            {"OS:       Linux (POSIX)\nHost:     Chennai, India\nDegrees:  B.Tech AI & Robotics · BS Data Science\nFocus:    AI · Cybersecurity · Robotics\nStack:    ROS2 · C++20 · Python · React 19\nCar:      black\nStatus:   building and testing"}
          </Pre>
        );
        break;
      case "contact":
        out = (
          <div className="term__pre">
            <p>
              email{"     "}
              <a href={`mailto:${EMAIL}`}>
                {EMAIL}
              </a>
            </p>
            <p>
              github{"    "}
              <a href={GITHUB} target="_blank" rel="noreferrer">
                @CapedCrusader77
              </a>
            </p>
            <p>
              linkedin{"  "}
              <a href={LINKEDIN} target="_blank" rel="noreferrer">
                gokul-a-2726a4391
              </a>
            </p>
          </div>
        );
        break;
      case "cd": {
        const target = (args[0] ?? "").replace(/\//g, "").toLowerCase();
        const map: Record<string, string> = { work: "work", projects: "work", transform: "top", car: "top", about: "about", stack: "stack", terminal: "terminal", lab: "lab", contact: "contact", home: "top", "~": "top" };
        const id = map[target];
        if (id) {
          out = <Pre>{`navigating to ${target || "~"} …`}</Pre>;
          window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 350);
        } else {
          out = <Pre>{`cd: no such page: ${args[0] ?? ""}\ntry: work | about | stack | lab | contact`}</Pre>;
        }
        break;
      }
      case "sudo":
        if (args.join(" ").toLowerCase().includes("hire")) {
          out = <Pre>{"[sudo] password for recruiter: ********\naccess granted ✓ — opening your mail client …"}</Pre>;
          window.setTimeout(() => {
            window.location.href = `mailto:${EMAIL}?subject=Project enquiry from portfolio`;
          }, 1100);
        } else {
          out = <Pre>{"nice try. this incident will be reported."}</Pre>;
        }
        break;
      case "echo":
        out = <Pre>{args.join(" ")}</Pre>;
        break;
      case "pwd":
        out = <Pre>{"/home/gokul/portfolio"}</Pre>;
        break;
      case "date":
        out = <Pre>{new Date().toString()}</Pre>;
        break;
      default:
        out = <Pre>{`command not found: ${name}\ntry 'help'`}</Pre>;
    }
    add(cmd, out);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      run(value);
      setValue("");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!hist.length) return;
      const i = hIdx === -1 ? hist.length - 1 : Math.max(0, hIdx - 1);
      setHIdx(i);
      setValue(hist[i]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (hIdx === -1) return;
      const i = hIdx + 1;
      if (i >= hist.length) {
        setHIdx(-1);
        setValue("");
      } else {
        setHIdx(i);
        setValue(hist[i]);
      }
    }
  };

  // the window swings up to meet you, then introduces itself
  const root = useRef<HTMLElement>(null);
  const [live] = useState(canPlay);
  const typed = useRef(false);
  const start = useRef(run);
  start.current = run;
  usePlayhead(root, live, (s) => {
    const k = smooth(s, -0.85, -0.12);
    const w = root.current!.querySelector<HTMLElement>(".term")!;
    w.style.transform = k < 1 ? `perspective(1400px) translateY(${(1 - k) * 90}px) rotateX(${(1 - k) * 34}deg) scale(${0.8 + 0.2 * k})` : "";
    if (k > 0.96 && !typed.current) {
      typed.current = true;
      const cmd = "about";
      let i = 0;
      const id = window.setInterval(() => {
        const box = input.current;
        if (!box || (document.activeElement === box && i === 0)) return window.clearInterval(id);
        setValue(cmd.slice(0, ++i));
        if (i < cmd.length) return;
        window.clearInterval(id);
        window.setTimeout(() => (start.current(cmd), setValue("")), 260);
      }, 95);
    }
  });

  const prompt = (
    <>
      <b>gokul@robotics</b>:~${" "}
    </>
  );
  return (
    <section id="terminal" className="terminal" ref={root}>
      <Flex>Or just ask the machine</Flex>
      <div className="term" onClick={() => input.current?.focus({ preventScroll: true })}>
        <div ref={scroller} className="term__screen">
          {lines.map((l) => (
            <div key={l.id}>
              {l.input !== undefined && (
                <p>
                  {prompt}
                  {l.input}
                </p>
              )}
              {l.out && <div className="term__out">{l.out}</div>}
            </div>
          ))}
          <label className="term__line">
            <span>{prompt}</span>
            <input ref={input} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={onKey} aria-label="Type a command" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          </label>
        </div>
      </div>
      <div className="term__keys">
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => run(s)}>
            {s}
          </button>
        ))}
      </div>
    </section>
  );
}
