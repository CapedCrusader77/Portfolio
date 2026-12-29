export const EMAIL = "gokul.a2025a@vitstudent.ac.in";
export const GITHUB = "https://github.com/CapedCrusader77";
export const LINKEDIN = "https://www.linkedin.com/in/gokul-a-2726a4391/";

export const links: [string, string][] = [
  ["Work", "#work"],
  ["About", "#about"],
  ["Stack", "#stack"],
  ["Lab", "#lab"],
  ["Terminal", "#terminal"],
  ["Contact", "#contact"],
];

export type Project = {
  id: string;
  title: string;
  desc: string;
  points: string[];
  metrics: [string, string][];
  tags: string[];
  repo: string;
  repoLabel: string;
  image: string;
  alt: string;
  /** which way the picture leans, and where its subject sits */
  side: "left" | "right";
  focus: string;
  /** what you can do to the model */
  hint: string;
  /** the paper it was shot on, and the text colour that reads on it */
  paper: string;
  ink: string;
};

export const projects: Project[] = [
  {
    id: "motionproof",
    title: "MotionProof",
    desc: "A tolerance-aware motion simulator. It builds virtual as-manufactured copies of a CAD assembly, runs each one in MuJoCo with backlash and friction, and ranks the tolerances behind every failure.",
    points: [
      "Monte Carlo, Latin hypercube and Sobol sampling over fits, radial play, tilt and planetary backlash.",
      "Finds the cheapest parts that still meet the motion target.",
      "Pre-registered blind tests against public robot data (UR5, SO-101, Unitree G1), passes and fails on record.",
    ],
    metrics: [
      ["1,000", "virtual assemblies per run"],
      ["13 / 14", "benchmarks pass"],
      ["348", "unit and end-to-end tests"],
    ],
    tags: ["Python 3.12", "MuJoCo", "FastAPI", "React 19", "Three.js", "SciPy", "CadQuery", "Docker"],
    repo: "https://github.com/CapedCrusader77/MotionProof",
    repoLabel: "See the code",
    image: "/art/motionproof.webp",
    hint: "A small model of the idea, run in your browser. Tap a part to pull it out.",
    paper: "#161817",
    ink: "#f1f0ec",
    alt: "A two-stage planetary gearbox pulled apart along its axis: motor, brass sun gears, planets, ring gears and output flange.",
    side: "right",
    focus: "100% 50%",
  },
  {
    id: "offscript",
    title: "Offscript",
    desc: "A benchmark for AI coding agents that leak secrets. It replays a model's saved plan in a sandbox against seven defenses, and records which ones stop the leak and what they break.",
    points: [
      "In this small study, scanning only what leaves the sandbox stopped every send of a random key and blocked no legitimate work.",
      "Scanning everything also blocked the files some tasks needed. Short passphrases got past every scanner.",
      "Every saved plan is in the repo, and one command rechecks all the recorded trials.",
    ],
    metrics: [
      ["9,090", "replayed trials"],
      ["7", "defenses compared"],
      ["3", "small local models"],
    ],
    tags: ["Python 3.12", "Docker", "Pydantic", "SQLAlchemy", "FastAPI", "React 19"],
    repo: "https://github.com/CapedCrusader77/Offscript",
    repoLabel: "See the code",
    image: "/art/offscript.webp",
    hint: "Pick a defense and watch what happens to the key.",
    paper: "#dadad6",
    ink: "#111312",
    alt: "Seven steel gates in a row. A brass key has passed through most of them and stops at one that is barred and lit amber.",
    side: "left",
    focus: "0% 50%",
  },
  {
    id: "turncoat",
    title: "Turncoat",
    desc: "An early experiment that compares what an AI coding agent wrote in its log with what the machine really did. Spotting a hijacked agent is the goal. That part isn't built yet.",
    points: [
      "Records every process, file access and connection, then links each one to the action that caused it.",
      "Marks each link certain, likely or not linked, and shows the evidence.",
      "Results so far come from a scripted stand-in, not a real AI session.",
    ],
    metrics: [
      ["90.8–95.2%", "of events linked, last nine simulated tests"],
      ["0 / 104,770", "“certain” links wrong so far"],
    ],
    tags: ["Python 3.12", "strace", "Linux", "Hypothesis", "mypy"],
    repo: "https://github.com/CapedCrusader77/Turncoat",
    repoLabel: "See the code",
    image: "/art/turncoat.webp",
    hint: "Point at a cable to see what it links.",
    paper: "#161817",
    ink: "#f1f0ec",
    alt: "Two metal patch panels joined by cables. One amber cable leaves the right panel and ends loose on the floor.",
    side: "right",
    focus: "100% 50%",
  },
  {
    id: "bastion",
    title: "Bastion",
    desc: "A security reviewer for infrastructure code. It scans Terraform and Kubernetes files before they're deployed, explains each problem in plain language and writes the fix as a diff.",
    points: [
      "Reads the files without running them, so an untrusted upload never executes.",
      "Runs the Checkov scanner offline in a throwaway folder.",
      "Explains findings with Gemini, OpenAI or Anthropic, or with built-in rules and no API key.",
    ],
    metrics: [
      ["29", "checks it can fix itself"],
      ["2", "formats, Terraform and Kubernetes"],
      ["3", "report types: PDF, JSON, Markdown"],
    ],
    tags: ["Python", "FastAPI", "Checkov", "React 18", "PostgreSQL", "Docker Compose"],
    repo: "https://github.com/CapedCrusader77/Bastion",
    repoLabel: "See the code",
    image: "/art/bastion.webp",
    hint: "Tap a rack to open its report.",
    paper: "#dadad6",
    ink: "#111312",
    alt: "A row of server racks. One rack is lit amber from top to bottom.",
    side: "left",
    focus: "0% 50%",
  },
  {
    id: "trustgraph",
    title: "TrustGraph",
    desc: "A decision-intelligence platform for open source. It analyses GitHub telemetry, scores enterprise readiness, simulates supply-chain risk upstream and writes grounded adoption advice.",
    points: [
      "Click any dependency to simulate a compromise and see what it reaches.",
      "Health scoring weighs bus factor, issue velocity and security response.",
      "Compares repositories side by side and explains the winner.",
    ],
    metrics: [
      ["7", "adoption profiles"],
      ["0–100", "readiness score"],
      ["24 mo", "viability projection"],
    ],
    tags: ["React", "TypeScript", "FastAPI", "Gemini 2.5 Flash", "pandas", "SQLite", "Recharts"],
    repo: "https://github.com/CapedCrusader77/Gen-AI-Hackathon",
    repoLabel: "See the code",
    image: "/art/trustgraph.webp",
    hint: "Tap any block to pull it out.",
    paper: "#161817",
    ink: "#f1f0ec",
    alt: "A tower of machined metal blocks with one brass block being pulled out of the middle.",
    side: "right",
    focus: "100% 50%",
  },
];

/** smaller or older work that still deserves a link */
export const more: [string, string, string][] = [
  ["RootCause IQ", "Six agents that turn an incident report into evidence, an owner and a risk score.", "https://github.com/CapedCrusader77/rootcause-iq"],
  ["SIEGE", "A cyber range with live simulated attacks and defences you can switch mid-attack.", "https://github.com/CapedCrusader77/SEIGE"],
  ["Everything else", "All public repositories.", GITHUB],
];

export type Tool = { name: string; items: string; text: string; used: string };
export const stack: { title: string; id: string; image: string; paper: string; ink: string; alt: string; tools: Tool[] }[] = [
  {
    title: "AI and decisions",
    id: "chip",
    image: "/art/chip.webp",
    paper: "#dadad6",
    ink: "#111312",
    alt: "A processor in close-up, its die lit amber.",
    tools: [
      { name: "Multi-agent systems", items: "Six agents, one orchestrator, cited evidence", text: "Six agents run in sequence behind one orchestrator: plan, evidence, ownership, dependencies, risk and the final brief.", used: "RootCause IQ" },
      { name: "Gemini, FastAPI", items: "Gemini 2.5 Flash, FastAPI, Python", text: "FastAPI serves the backend of six projects. Gemini writes TrustGraph's adoption advice.", used: "MotionProof, Offscript, Bastion, TrustGraph, RootCause IQ, SIEGE" },
      { name: "NumPy, SciPy, pandas", items: "NumPy, SciPy, pandas", text: "Pass rates, confidence intervals and sensitivity for simulated assemblies, and scoring for open-source repositories.", used: "MotionProof, TrustGraph" },
    ],
  },
  {
    title: "Systems and security",
    id: "padlock",
    image: "/art/padlock.webp",
    paper: "#161817",
    ink: "#f1f0ec",
    alt: "A heavy steel padlock closing a chain.",
    tools: [
      { name: "AI agent security", items: "Sandboxed replay, policy rules, strace, evidence reports", text: "Sealed containers with no network to replay what an agent tried, and system traces to see what it really did.", used: "Offscript, Turncoat" },
      { name: "Infrastructure security", items: "Checkov, Terraform, Kubernetes", text: "Static checks on infrastructure code before it's deployed, with the fix written as a diff.", used: "Bastion" },
      { name: "Docker, Linux", items: "Docker Compose, Alpine Linux, POSIX", text: "Isolated workers for Offscript, a self-contained SIEGE range, and a one-command published image for MotionProof.", used: "Offscript, SIEGE, MotionProof, Bastion" },
      { name: "Attack simulation", items: "Port scan, brute force, SQL injection, DDoS", text: "Six scripted attacks against a simulated network, with a firewall and IDS that change the outcome.", used: "SIEGE" },
      { name: "Git, CI/CD", items: "Git, CI/CD, cyber ranges", text: "Version control and automated pipelines behind the projects on this page.", used: "Every project here" },
    ],
  },
  {
    title: "Autonomous robotics",
    id: "forearm",
    image: "/art/hand.webp",
    paper: "#dadad6",
    ink: "#111312",
    alt: "A robot's hand and forearm in close-up.",
    tools: [
      { name: "ROS2, Nav2, C++20", items: "ROS2 Humble, Nav2, micro-ROS, SLAM, C++20, OpenCV", text: "A lean C++20 node pipeline for LiDAR SLAM on Jetson and Raspberry Pi boards, with A* planning and Dynamic Window obstacle avoidance.", used: "SLAM Navigator" },
      { name: "Sensor fusion", items: "LiDAR, camera, IMU, kinematics", text: "An Extended Kalman Filter fusing LiDAR, IMU and wheel odometry.", used: "SLAM Navigator" },
      { name: "MuJoCo, Gazebo, Monte Carlo", items: "MuJoCo, Gazebo Sim, Monte Carlo, Sobol, CadQuery", text: "Simulate before touching hardware: 1,000 as-manufactured copies of a gearbox in MuJoCo, and navigation tested in Gazebo first.", used: "MotionProof, SLAM Navigator" },
    ],
  },
  {
    title: "Interfaces and web",
    id: "keyboard",
    image: "/art/keyboard.webp",
    paper: "#161817",
    ink: "#f1f0ec",
    alt: "A black keyboard with one amber key.",
    tools: [
      { name: "React 19, TypeScript", items: "React 19, TypeScript, Next.js, Tailwind", text: "Typed, component-driven front ends for telemetry-heavy products, this portfolio included.", used: "MotionProof, Offscript, TrustGraph, RootCause IQ, SIEGE" },
      { name: "React Flow, Recharts", items: "React Flow, Recharts, Framer Motion, GSAP", text: "An interactive investigation graph, and comparison charts that read at a glance.", used: "RootCause IQ, TrustGraph" },
      { name: "WebSockets, Canvas, WebGL", items: "WebSockets, Canvas 2D, Three.js, Node.js, PostgreSQL", text: "Attack events stream live over a WebSocket, so the dashboard reacts to every step as it happens.", used: "SIEGE" },
    ],
  },
];
