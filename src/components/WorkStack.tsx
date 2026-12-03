import { useRef } from "react";
import type { ReactNode } from "react";
import { motion, useScroll, useSpring, useTransform } from "framer-motion";
import type { MotionValue } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { cn } from "../utils/cn";
import { Roll, ease } from "./ui";

/* ---------- generative artwork (all code, no photos) ---------- */
function NetworkArt() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden>
      {[60, 100, 140, 180].map((r, i) => (
        <circle key={r} cx="200" cy="200" r={r} fill="none" stroke="currentColor" strokeOpacity={0.5 - i * 0.09} strokeWidth="1.5" strokeDasharray={i % 2 ? "3 9" : undefined} />
      ))}
      <g>
        <animateTransform attributeName="transform" type="rotate" from="0 200 200" to="360 200 200" dur="14s" repeatCount="indefinite" />
        <circle cx="200" cy="60" r="14" fill="var(--art)" />
        <path d="M200 60 L340 200" stroke="currentColor" strokeOpacity="0.35" />
      </g>
      <g>
        <animateTransform attributeName="transform" type="rotate" from="360 200 200" to="0 200 200" dur="22s" repeatCount="indefinite" />
        <circle cx="340" cy="200" r="9" fill="currentColor" />
        <rect x="190" y="290" width="20" height="20" fill="var(--art)" transform="rotate(45 200 300)" />
        <path d="M340 200 L200 300" stroke="currentColor" strokeOpacity="0.35" />
      </g>
      <circle cx="200" cy="200" r="42" fill="currentColor" />
      <circle cx="214" cy="190" r="34" fill="var(--art)" className="drift" />
    </svg>
  );
}

function SortArt() {
  return (
    <div className="flex h-full w-full items-end gap-[3%] p-[6%]">
      {Array.from({ length: 12 }).map((_, i) => (
        <div
          key={i}
          className="bar flex-1 rounded-t-md"
          style={{
            animationDelay: `-${i * 0.15}s`,
            animationDuration: `${1.2 + (i % 4) * 0.25}s`,
            background: i % 4 === 0 ? "var(--art)" : "currentColor",
            height: `${30 + ((i * 37) % 60)}%`,
          }}
        />
      ))}
    </div>
  );
}

function PixelArt() {
  const n = 6;
  return (
    <div className="grid h-full w-full grid-cols-6 content-center gap-[3%] p-[4%]">
      {Array.from({ length: n * n }).map((_, i) => {
        const r = Math.floor(i / n);
        const c = i % n;
        const shape = (r + c) % 3;
        return (
          <div
            key={i}
            className="blk aspect-square"
            style={{
              animationDelay: `-${(r + c) * 0.14}s`,
              borderRadius: shape === 0 ? "50%" : shape === 1 ? "0" : "50% 0 50% 0",
              background: shape === 2 ? "var(--art)" : "currentColor",
            }}
          />
        );
      })}
    </div>
  );
}

/* LiDAR sweep: a rotating beam lights up a ring of scan returns */
const SWEEP = 5;
const returns = Array.from({ length: 48 }, (_, i) => {
  const deg = i * 7.5;
  const rad = Math.max(62, Math.min(184, 118 + 58 * Math.sin(i * 0.9) + 24 * Math.cos(i * 2.3)));
  const a = (deg * Math.PI) / 180;
  return { x: 200 + rad * Math.sin(a), y: 200 - rad * Math.cos(a), t: (deg / 360) * SWEEP };
});

function RadarArt() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden>
      {[50, 100, 150, 190].map((r, i) => (
        <circle key={r} cx="200" cy="200" r={r} fill="none" stroke="currentColor" strokeOpacity={0.32 - i * 0.05} strokeDasharray={i % 2 ? "3 8" : undefined} />
      ))}
      <path d="M200 8 V392 M8 200 H392" stroke="currentColor" strokeOpacity="0.2" />
      {returns.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="3.2" fill="var(--art)" opacity="0.15">
          <animate attributeName="opacity" values="1;0.15;0.15" keyTimes="0;0.55;1" dur={`${SWEEP}s`} begin={`${(p.t - SWEEP).toFixed(2)}s`} repeatCount="indefinite" />
        </circle>
      ))}
      <g>
        <animateTransform attributeName="transform" type="rotate" from="0 200 200" to="360 200 200" dur={`${SWEEP}s`} repeatCount="indefinite" />
        <path d="M200 200 L200 10 A190 190 0 0 0 91 44.4 Z" fill="var(--art)" opacity="0.28" />
        <path d="M200 200 L200 10" stroke="var(--art)" strokeWidth="2" />
      </g>
      <circle cx="200" cy="200" r="9" fill="currentColor" />
      <circle cx="200" cy="200" r="17" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/* MotionProof: virtual assemblies land on a backlash vs direction-error plot; the ones past
   the 2 mm limit light up, while a planetary gearbox turns in the empty corner. */
const LIMIT = 0.62;
const assemblies = Array.from({ length: 64 }, (_, i) => {
  const r1 = (Math.sin(i * 12.9898) * 43758.5453) % 1;
  const r2 = (Math.sin(i * 78.233 + 1.7) * 12543.853) % 1;
  const x = Math.abs(r1);
  const noise = (Math.abs(r2) - 0.5) * 0.3;
  const y = Math.max(0.04, Math.min(0.96, 0.12 + 0.72 * Math.pow(x, 1.5) + noise));
  return { cx: 56 + x * 316, cy: 352 - y * 300, fail: y > LIMIT, at: 0.04 + (i / 64) * 0.62 };
});
const FILL = 9;

function ToleranceArt() {
  const limitY = 352 - LIMIT * 300;
  const gear = (cx: number, cy: number, r: number, teeth: number, dur: number, rev = false, accent = false) => (
    <g>
      <animateTransform attributeName="transform" type="rotate" from={`${rev ? 360 : 0} ${cx} ${cy}`} to={`${rev ? 0 : 360} ${cx} ${cy}`} dur={`${dur}s`} repeatCount="indefinite" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={accent ? "var(--art)" : "currentColor"} strokeWidth="5" strokeDasharray={`${((2 * Math.PI * r) / teeth / 2).toFixed(2)}`} />
      <circle cx={cx} cy={cy} r={r - 4} fill="none" stroke="currentColor" strokeOpacity="0.5" />
      <path d={`M${cx - r + 6} ${cy} H${cx + r - 6}`} stroke="currentColor" strokeOpacity="0.4" />
    </g>
  );
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden>
      {/* fail zone above the limit */}
      <rect x="56" y="52" width="316" height={limitY - 52} fill="var(--art)" opacity="0.07" />
      {[0.25, 0.5, 0.75].map((t) => (
        <path key={t} d={`M${56 + t * 316} 52 V352 M56 ${352 - t * 300} H372`} stroke="currentColor" strokeOpacity="0.08" />
      ))}
      <path d="M56 40 V352 H384" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.5" />
      <path d={`M56 ${limitY} H372`} stroke="var(--art)" strokeWidth="1.5" strokeDasharray="6 5" />
      <text x="372" y={limitY - 8} textAnchor="end" fill="var(--art)" fontSize="10" fontWeight="700" letterSpacing="1.5" style={{ fontFamily: '"Space Mono", monospace' }}>
        2 MM LIMIT
      </text>
      <text x="372" y="374" textAnchor="end" fill="currentColor" fillOpacity="0.55" fontSize="9" letterSpacing="1.5" style={{ fontFamily: '"Space Mono", monospace' }}>
        BACKLASH →
      </text>
      <text x="44" y="352" transform="rotate(-90 44 352)" fill="currentColor" fillOpacity="0.55" fontSize="9" letterSpacing="1.5" style={{ fontFamily: '"Space Mono", monospace' }}>
        DIRECTION ERROR →
      </text>

      {/* planetary gearbox in the low-backlash, high-error corner nobody lands in */}
      <g>
        <circle cx="122" cy="112" r="50" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
        {gear(122, 112, 15, 10, 4, false, true)}
        {[0, 120, 240].map((a) => {
          const rad = (a * Math.PI) / 180;
          return <g key={a}>{gear(122 + 31 * Math.cos(rad), 112 + 31 * Math.sin(rad), 13, 9, 5, true)}</g>;
        })}
      </g>

      {/* virtual assemblies landing one by one */}
      {assemblies.map((p, i) => (
        <circle key={i} cx={p.cx} cy={p.cy} r={p.fail ? 5 : 3.6} fill={p.fail ? "var(--art)" : "currentColor"} opacity="0">
          <animate
            attributeName="opacity"
            values={`0;0;${p.fail ? 1 : 0.7};${p.fail ? 1 : 0.7};0`}
            keyTimes={`0;${p.at.toFixed(3)};${(p.at + 0.02).toFixed(3)};0.92;1`}
            dur={`${FILL}s`}
            repeatCount="indefinite"
          />
          {p.fail && (
            <animate attributeName="r" values="5;5;11;5;5" keyTimes={`0;${p.at.toFixed(3)};${(p.at + 0.03).toFixed(3)};${(p.at + 0.07).toFixed(3)};1`} dur={`${FILL}s`} repeatCount="indefinite" />
          )}
        </circle>
      ))}
    </svg>
  );
}

/* ---------- data ---------- */
type Project = {
  n: string;
  title: string;
  kind: string;
  year: string;
  concept: string;
  desc: string;
  points: string[];
  metrics: [string, string][];
  tags: string[];
  repo: string;
  card: string;
  art: ReactNode;
  isNew?: boolean;
};

const projects: Project[] = [
  {
    n: "01",
    title: "MOTIONPROOF",
    kind: "ROBOTICS SIMULATION · TOLERANCE ANALYSIS",
    year: "2026",
    concept: "Manufacturing tolerances, stress-tested before a part is cut.",
    desc: "Tolerance-aware motion simulator that builds virtual as-manufactured copies of a CAD assembly, runs each in MuJoCo with backlash and friction, and ranks the tolerances behind every failure.",
    points: [
      "Monte Carlo, Latin hypercube and Sobol sampling over fits, radial play, tilt and planetary backlash.",
      "Ranks the tolerances behind each failure and finds the cheapest parts that still meet the motion target.",
      "Pre-registered blind tests against public robot data (UR5, SO-101, Unitree G1), passes and fails on record.",
    ],
    metrics: [
      ["1,000", "VIRTUAL ASSEMBLIES / RUN"],
      ["13 / 14", "BENCHMARKS PASS"],
      ["348", "UNIT + E2E TESTS"],
    ],
    tags: ["Python 3.12", "MuJoCo", "FastAPI", "React 19", "Three.js", "SciPy", "CadQuery", "Docker"],
    repo: "https://github.com/CapedCrusader77/MotionProof",
    card: "bg-acc text-onacc [--art:#f3efe6] [--card-bg:var(--acc)]",
    art: <ToleranceArt />,
    isNew: true,
  },
  {
    n: "02",
    title: "ROOTCAUSE IQ",
    kind: "MULTI-AGENT AI · INCIDENT ANALYSIS",
    year: "2026",
    concept: "Autonomous blast radius mapping & deterministic runbook triage.",
    desc: "Enterprise incident analysis platform that maps blast radius across microservices, retrieves grounded runbooks using RAG, and orchestrates automated remediation via specialized reasoning agents.",
    points: [
      "Dynamic DAG computation for microservice blast radius.",
      "Multi-agent triage routing with deterministic rollback guards to prevent hallucinated actions.",
      "Real-time React Flow telemetry canvas with zero main-thread lag.",
    ],
    metrics: [
      ["98.4%", "BLAST RADIUS ACCURACY"],
      ["< 1.4s", "INCIDENT TRIAGE TIME"],
      ["64%", "MTTR REDUCTION"],
    ],
    tags: ["React 19", "TypeScript", "FastAPI", "LangGraph", "React Flow", "GNNs", "Gemini 1.5 Pro", "ChromaDB"],
    repo: "https://github.com/CapedCrusader77/rootcause-iq",
    card: "bg-card text-ink ring-1 ring-white/15 [--art:var(--acc)] [--card-bg:var(--card)]",
    art: <NetworkArt />,
  },
  {
    n: "03",
    title: "TRUSTGRAPH",
    kind: "DECISION INTELLIGENCE · RISK SIMULATION",
    year: "2026",
    concept: "Modeling open-source software health beyond GitHub stars.",
    desc: "Decision-intelligence platform that analyzes GitHub telemetry, scores enterprise readiness, simulates upstream dependency supply-chain risks, and generates grounded adoption recommendations.",
    points: [
      "Dependency tree simulation 6 layers deep to uncover hidden circular and unmaintained packages.",
      "Multi-factor health scoring weighing bus factor, issue velocity and security response.",
      "Comparative matrix that synthesizes executive adoption trade-off briefs with Gemini 1.5.",
    ],
    metrics: [
      ["500K+", "DEPENDENCIES SCANNED"],
      ["94.2%", "PREDICTION FIDELITY"],
      ["< 2.8s", "ANALYSIS LATENCY"],
    ],
    tags: ["React", "TypeScript", "FastAPI", "Gemini API", "Statistical ML", "Octokit", "Recharts"],
    repo: "https://github.com/CapedCrusader77/Gen-AI-Hackathon",
    card: "bg-[#ede7dc] text-[#141210] [--art:var(--acc)] [--card-bg:#ede7dc]",
    art: <SortArt />,
  },
  {
    n: "04",
    title: "SIEGE",
    kind: "CYBER SIMULATION · LIVE THREAT RANGE",
    year: "2026",
    concept: "A cinematic cyber range for security education & attack drills.",
    desc: "Real-time cyber range for security training and drills featuring live WebSocket threat streams, heuristic firewall & IDS rule controls, session telemetry analytics, and Dockerized sandboxing.",
    points: [
      "Sub-10ms packet broadcast engine handling 5,000 events/second via FastAPI WebSockets.",
      "Interactive canvas packet inspector with dynamic protocol decoding and heuristic flagging.",
      "Self-contained Docker Compose sandbox for zero-risk drills across 14+ simulated attack vectors.",
    ],
    metrics: [
      ["5,000+", "THREAT EVENTS / SEC"],
      ["< 8ms", "TELEMETRY LATENCY"],
      ["14+", "ATTACK VECTORS"],
    ],
    tags: ["React 19", "FastAPI", "WebSockets", "Docker Compose", "Scapy", "Raw Sockets"],
    repo: "https://github.com/CapedCrusader77/SEIGE",
    card: "bg-acc2 text-onacc [--art:#f3efe6] [--card-bg:var(--acc2)]",
    art: <PixelArt />,
  },
  {
    n: "05",
    title: "SLAM NAVIGATOR",
    kind: "AUTONOMOUS SYSTEMS · PERCEPTION & CONTROL",
    year: "2026",
    concept: "Indoor autonomous traversal with sub-centimeter localization.",
    desc: "Autonomous mobile robot architecture featuring 2D/3D LiDAR SLAM, camera sensor fusion, adaptive A* global planning, and Dynamic Window Approach local obstacle avoidance in ROS2 Humble.",
    points: [
      "Custom C++20 ROS2 node pipeline that minimizes CPU load on Jetson and Raspberry Pi boards.",
      "Extended Kalman Filter fusing LiDAR, IMU and wheel odometry.",
      "Doorway and narrow-corridor recovery behaviors to keep the robot from freezing.",
    ],
    metrics: [
      ["< 1.2cm/m", "LOCALIZATION DRIFT"],
      ["50 Hz", "COSTMAP LOOP"],
      ["< 12ms", "PLANNING LATENCY"],
    ],
    tags: ["ROS2 Humble", "C++20", "Python", "OpenCV", "Nav2", "Gazebo Sim"],
    repo: "https://github.com/CapedCrusader77",
    card: "bg-card text-ink ring-1 ring-white/15 [--art:var(--acc)] [--card-bg:var(--card)]",
    art: <RadarArt />,
  },
];

/* ---------- stacking card ---------- */
function Card({ p, i, n, progress }: { p: Project; i: number; n: number; progress: MotionValue<number> }) {
  const target = 1 - (n - 1 - i) * 0.05;
  const scale = useTransform(progress, [i / n, 1], [1, target]);
  const rotate = useTransform(progress, [i / n, 1], [0, i % 2 ? 1.5 : -1.5]);
  // cards further down the stack dim as the next one slides over them
  const shade = useTransform(progress, [i / n, Math.min(1, (i + 1) / n)], [0, i === n - 1 ? 0 : 0.35]);

  return (
    <div className="sticky top-0 flex h-screen items-center justify-center px-4 md:px-8">
      <motion.article
        className={cn(
          "relative flex h-[80vh] w-full max-w-[1400px] flex-col overflow-hidden rounded-[6px] border border-current/20 shadow-[0_-30px_80px_-20px_rgba(0,0,0,.55)] md:h-[80vh] md:flex-row",
          p.card
        )}
        style={{ scale, rotate, top: `calc(-4vh + ${i * 22}px)`, transformOrigin: "top center" }}
      >
        <div className="art-pane relative h-[24%] w-full shrink-0 border-b border-current/20 md:h-full md:w-[42%] md:border-b-0 md:border-r">
          <div className="absolute inset-0 p-4 md:p-10">{p.art}</div>
          <span className="absolute left-4 top-4 hidden font-mono text-[10px] font-bold tracking-[.2em] opacity-60 md:block">FIG.{p.n}</span>
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col justify-between p-4 md:p-10">
          <div className="flex items-start justify-between gap-3 font-mono text-[10px] font-bold tracking-[.18em] md:text-[11px]">
            <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              {p.n} / 0{n}
            </span>
            <span className="border border-current px-2.5 py-1 text-right">
              {p.kind} · {p.year}
            </span>
          </div>

          <div>
            <h3 className="font-display text-[9.5vw] font-extrabold leading-[.92] tracking-[-.045em] md:text-[4.4vw]">{p.title}</h3>
            <p className="mt-2 max-w-2xl text-balance font-serif text-lg italic leading-snug opacity-85 md:mt-3 md:text-2xl">{p.concept}</p>
            <p className="mt-2 line-clamp-3 max-w-xl text-[13px] font-normal leading-relaxed opacity-80 md:mt-4 md:line-clamp-none md:text-[15px]">{p.desc}</p>
            <ul className="tall-only mt-4 max-w-xl space-y-1.5 text-[13px] font-normal leading-snug opacity-80">
              {p.points.map((pt) => (
                <li key={pt} className="flex gap-2">
                  <span className="opacity-60">→</span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <dl className="grid grid-cols-3 gap-2 border-t border-current/25 pt-3 md:gap-4 md:pt-4">
              {p.metrics.map(([v, l], k) => (
                <div key={l} className={cn(k > 0 && "border-l border-current/15 pl-2 md:pl-4")}>
                  <dt className={cn("font-display text-xl font-extrabold leading-none tracking-tight tabular-nums md:text-4xl")}>{v}</dt>
                  <dd className="mt-1.5 font-mono text-[8px] font-bold leading-tight tracking-[.12em] opacity-70 md:text-[10px] md:tracking-[.14em]">{l}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 md:mt-5">
              <ul className="flex max-w-[34rem] flex-wrap gap-1.5">
                {p.tags.map((t) => (
                  <li key={t} className="border border-current/40 px-2 py-0.5 font-mono text-[9px] tracking-[.1em] transition-colors duration-300 hover:border-current hover:bg-current/10 md:px-2.5 md:py-1 md:text-[10px]">
                    {t}
                  </li>
                ))}
              </ul>
              <a
                href={p.repo}
                target="_blank"
                rel="noreferrer"
                data-cursor="REPO"
                className="repo-btn group relative flex items-center gap-2 overflow-hidden border border-current px-4 py-2.5 font-mono text-[11px] font-bold tracking-[.2em]"
              >
                <span className="relative z-10">
                  <Roll text="REPOSITORY" />
                </span>
                <ArrowUpRight size={16} className="relative z-10 transition-transform duration-500 group-hover:rotate-45" />
              </a>
            </div>
          </div>
        </div>

        <motion.div aria-hidden className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: shade }} />
      </motion.article>
    </div>
  );
}

export default function WorkStack() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const bar = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });

  const jump = (i: number) => {
    const el = ref.current;
    if (!el) return;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + i * window.innerHeight, behavior: "smooth" });
  };

  return (
    <section id="work" data-section="WORK" className="relative bg-paper text-ink">
      <div className="grid gap-10 px-5 pb-10 pt-28 md:grid-cols-12 md:items-end md:px-10 md:pt-40">
        <motion.h2
          className="font-display text-[14vw] font-extrabold leading-[.85] tracking-[-.05em] md:col-span-7 md:text-[9vw]"
          initial={{ y: 80, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true, margin: "-10%" }}
          transition={{ duration: 0.9, ease }}
        >
          SELECTED
          <br />
          <span className="text-acc">projects</span>
        </motion.h2>

        <div className="md:col-span-5">
          <div className="mb-3 flex justify-between font-mono text-[11px] font-bold tracking-[.2em]">
            <span>(02) INDEX</span>
            <span className="opacity-60">{projects.length} PROJECTS / 2026</span>
          </div>
          <ol className="border-t border-ink/20">
            {projects.map((p, i) => (
              <li key={p.n}>
                <button
                  type="button"
                  onClick={() => jump(i)}
                  data-cursor="VIEW"
                  className="index-row group flex w-full items-center gap-4 border-b border-ink/20 py-2.5 text-left"
                >
                  <span className="font-mono text-[10px] font-bold tracking-[.2em] opacity-50 transition-opacity group-hover:opacity-100">{p.n}</span>
                  <span className="font-display text-lg font-extrabold tracking-tight transition-transform duration-500 group-hover:translate-x-2 md:text-xl">{p.title}</span>
                  {p.isNew && <span className="bg-acc px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[.18em] text-onacc">NEW</span>}
                  <span className="ml-auto hidden truncate font-mono text-[9px] tracking-[.16em] opacity-50 lg:block">{p.kind.split(" · ")[0]}</span>
                  <ArrowUpRight size={14} className="shrink-0 opacity-40 transition-all duration-500 group-hover:rotate-45 group-hover:text-acc group-hover:opacity-100" />
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div ref={ref} className="relative">
        {/* stack progress */}
        <div aria-hidden className="pointer-events-none sticky top-0 z-20 h-0">
          <motion.div className="h-[3px] origin-left bg-acc" style={{ scaleX: bar }} />
        </div>
        {projects.map((p, i) => (
          <Card key={p.n} p={p} i={i} n={projects.length} progress={scrollYProgress} />
        ))}
      </div>
    </section>
  );
}
