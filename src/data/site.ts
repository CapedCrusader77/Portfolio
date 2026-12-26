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
    paper: "#c93a17",
    ink: "#fff",
    alt: "A two-stage planetary gearbox pulled apart along its axis: motor, brass sun gears, planets, ring gears and output flange.",
    side: "right",
    focus: "100% 50%",
  },
  {
    id: "rootcause-iq",
    title: "RootCause IQ",
    desc: "An incident analysis prototype that passes a report through six agents. They plan the work, gather cited evidence, trace the systems affected, suggest an owner, score the risk and write the brief.",
    points: [
      "Traces how far an incident spreads across systems and departments.",
      "Suggests an owner by role and current workload, with an escalation schedule.",
      "Draws the investigation as an interactive React Flow graph.",
    ],
    metrics: [
      ["6", "specialist agents"],
      ["5 × 5", "impact and likelihood grid"],
      ["1–100", "risk score"],
    ],
    tags: ["React 19", "TypeScript", "TanStack Start", "React Flow", "Recharts", "FastAPI", "SQLite"],
    repo: "https://github.com/CapedCrusader77/rootcause-iq",
    repoLabel: "See the code",
    image: "/art/rootcause.webp",
    paper: "#0c4b3c",
    ink: "#fff",
    alt: "Six processors on one circuit board. One of them glows amber.",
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
    paper: "#e6b3a1",
    ink: "#1c0d08",
    alt: "A tower of machined metal blocks with one red block being pulled out of the middle.",
    side: "right",
    focus: "100% 50%",
  },
  {
    id: "siege",
    title: "SIEGE",
    desc: "A real-time cyber range for security training: live threat streams, firewall and IDS rules you can switch mid-attack, session analytics and Dockerized sandboxing.",
    points: [
      "Streams every attack step live to the dashboard over FastAPI WebSockets.",
      "Switch the firewall or IDS on mid-attack and watch the outcome change.",
      "Port scan, brute force, SQL injection, DDoS, zero-day and a chained attack, all simulated.",
    ],
    metrics: [
      ["6", "attack scenarios"],
      ["2", "live defences"],
      ["PDF", "session report"],
    ],
    tags: ["React 19", "FastAPI", "WebSockets", "Docker Compose", "D3", "SQLite"],
    repo: "https://github.com/CapedCrusader77/SEIGE",
    repoLabel: "See the code",
    image: "/art/siege.webp",
    paper: "#4a0f1e",
    ink: "#fff",
    alt: "A row of server racks on a dark floor. One rack is lit amber from top to bottom.",
    side: "left",
    focus: "0% 50%",
  },
  {
    id: "slam-navigator",
    title: "SLAM Navigator",
    desc: "An autonomous mobile robot architecture with 2D and 3D LiDAR SLAM, camera fusion, adaptive A* global planning and Dynamic Window obstacle avoidance in ROS2 Humble.",
    points: [
      "Custom C++20 ROS2 node pipeline that minimizes CPU load on Jetson and Raspberry Pi boards.",
      "Extended Kalman Filter fusing LiDAR, IMU and wheel odometry.",
      "Doorway and narrow-corridor recovery so the robot doesn't freeze.",
    ],
    metrics: [
      ["< 1.2 cm/m", "localization drift"],
      ["50 Hz", "costmap loop"],
      ["< 12 ms", "planning latency"],
    ],
    tags: ["ROS2 Humble", "C++20", "Python", "OpenCV", "Nav2", "Gazebo Sim"],
    repo: GITHUB,
    repoLabel: "GitHub profile",
    image: "/art/slam.webp",
    paper: "#b9c4b1",
    ink: "#0f150c",
    alt: "A small red rover inside a model building, its laser beams stopping at every wall.",
    side: "right",
    focus: "100% 50%",
  },
];

export type Tool = { name: string; items: string; text: string; used: string };
export const stack: { title: string; image: string; paper: string; ink: string; alt: string; tools: Tool[] }[] = [
  {
    title: "AI and decisions",
    image: "/art/chip.webp",
    paper: "#0a3a3c",
    ink: "#fff",
    alt: "A processor in close-up, its die lit amber.",
    tools: [
      { name: "Multi-agent systems", items: "Six agents, one orchestrator, cited evidence", text: "Six agents run in sequence behind one orchestrator: plan, evidence, ownership, dependencies, risk and the final brief.", used: "RootCause IQ" },
      { name: "Gemini, FastAPI", items: "Gemini 2.5 Flash, FastAPI, Python", text: "FastAPI serves the backend of four projects. Gemini writes TrustGraph's adoption advice.", used: "MotionProof, RootCause IQ, TrustGraph, SIEGE" },
      { name: "NumPy, SciPy, pandas", items: "NumPy, SciPy, pandas", text: "Pass rates, confidence intervals and sensitivity for simulated assemblies, and scoring for open-source repositories.", used: "MotionProof, TrustGraph" },
    ],
  },
  {
    title: "Systems and security",
    image: "/art/padlock.webp",
    paper: "#c93a17",
    ink: "#fff",
    alt: "A heavy steel padlock closing a chain.",
    tools: [
      { name: "Docker, Linux", items: "Docker Compose, Alpine Linux, POSIX", text: "A self-contained SIEGE range that starts with Docker Compose, and a one-command published image for MotionProof.", used: "SIEGE, MotionProof" },
      { name: "Attack simulation", items: "Port scan, brute force, SQL injection, DDoS", text: "Six scripted attacks against a simulated network, with a firewall and IDS that change the outcome.", used: "SIEGE" },
      { name: "Git, CI/CD", items: "Git, CI/CD, cyber ranges", text: "Version control and automated pipelines behind the projects on this page.", used: "All five projects" },
    ],
  },
  {
    title: "Autonomous robotics",
    image: "/art/hand.webp",
    paper: "#efa31a",
    ink: "#1a1004",
    alt: "A robot's hand and forearm in close-up.",
    tools: [
      { name: "ROS2, Nav2, C++20", items: "ROS2 Humble, Nav2, micro-ROS, SLAM, C++20, OpenCV", text: "A lean C++20 node pipeline for LiDAR SLAM on Jetson and Raspberry Pi boards, with A* planning and Dynamic Window obstacle avoidance.", used: "SLAM Navigator" },
      { name: "Sensor fusion", items: "LiDAR, camera, IMU, kinematics", text: "An Extended Kalman Filter fusing LiDAR, IMU and wheel odometry, with drift under 1.2 cm per metre.", used: "SLAM Navigator" },
      { name: "MuJoCo, Gazebo, Monte Carlo", items: "MuJoCo, Gazebo Sim, Monte Carlo, Sobol, CadQuery", text: "Simulate before touching hardware: 1,000 as-manufactured copies of a gearbox in MuJoCo, and navigation tested in Gazebo first.", used: "MotionProof, SLAM Navigator" },
    ],
  },
  {
    title: "Interfaces and web",
    image: "/art/keyboard.webp",
    paper: "#b9c4b1",
    ink: "#0f150c",
    alt: "A black keyboard with one red key.",
    tools: [
      { name: "React 19, TypeScript", items: "React 19, TypeScript, Next.js, Tailwind", text: "Typed, component-driven front ends for telemetry-heavy products, this portfolio included.", used: "MotionProof, RootCause IQ, TrustGraph, SIEGE" },
      { name: "React Flow, Recharts", items: "React Flow, Recharts, Framer Motion, GSAP", text: "An interactive investigation graph, and comparison charts that read at a glance.", used: "RootCause IQ, TrustGraph" },
      { name: "WebSockets, Canvas, WebGL", items: "WebSockets, Canvas 2D, Three.js, Node.js, PostgreSQL", text: "Attack events stream live over a WebSocket, so the dashboard reacts to every step as it happens.", used: "SIEGE" },
    ],
  },
];
