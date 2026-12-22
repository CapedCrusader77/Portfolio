import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { CENTRE, FRONT, REAR, buildCar, buildWheel, type CarMats } from "./car/car";
import { studioEnvironment, wetFloor } from "./car/studio";
import { bakeOcclusion, capGlints, weather, weatherMap, weave, type Asm, type Flap } from "./mech/kit";
import { attach, robotParts, segPose, type Pose } from "./mech/robot";
import { readCssColor } from "./ui";

/* ================================================================== *
 *  math helpers
 * ================================================================== */
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
const stage = (p: number, a: number, b: number) => smooth((p - a) / (b - a));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** slight overshoot — a mechanical part snapping into its lock */
const backOut = (x: number) => {
  const c1 = 1.05;
  const c3 = c1 + 1;
  const y = clamp(x) - 1;
  return 1 + c3 * y * y * y + c1 * y * y;
};
const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);

/* ================================================================== *
 *  keyframed rigid poses
 * ================================================================== */
type V3 = [number, number, number];
type KeyDef = { t: number; p: V3 | THREE.Vector3; e?: V3 | THREE.Quaternion; s?: number; back?: boolean };
type Key = { t: number; p: THREE.Vector3; q: THREE.Quaternion; s: number; back?: boolean };
/** which rigid group a part rides with while the robot kneels: upper body, thigh, shin, or a planted foot */
type Tag = "U" | "T" | "S" | "F";
type Part = { o: THREE.Object3D; keys: Key[]; tag?: Tag; w0: number; w1: number };

const mk = (k: KeyDef): Key => ({
  t: k.t,
  p: k.p instanceof THREE.Vector3 ? k.p.clone() : new THREE.Vector3(...k.p),
  q: k.e instanceof THREE.Quaternion ? k.e.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(k.e ?? [0, 0, 0]))),
  s: k.s ?? 1,
  back: k.back,
});

function evalPart(part: Part, prog: number) {
  const ks = part.keys;
  let a = ks[0];
  let b = ks[0];
  if (prog >= ks[ks.length - 1].t) {
    a = b = ks[ks.length - 1];
  } else if (prog > ks[0].t) {
    for (let i = 0; i < ks.length - 1; i++) {
      if (prog >= ks[i].t && prog <= ks[i + 1].t) {
        a = ks[i];
        b = ks[i + 1];
        break;
      }
    }
  }
  const raw = a === b ? 0 : clamp((prog - a.t) / (b.t - a.t));
  const u = a === b ? 0 : b.back ? backOut(raw) : smooth(raw);
  part.o.position.lerpVectors(a.p, b.p, u);
  part.o.quaternion.slerpQuaternions(a.q, b.q, u);
  part.o.scale.setScalar(mix(a.s, b.s, u));
}

const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const PI = Math.PI;

/* moments where a joint seats: sparks + steam + a small camera kick (machine-local coords) */
type Lock = { p: number; x: number; y: number; z: number; mirror: boolean; kick: number; power?: boolean; tag?: Tag };
const LOCKS: Lock[] = [
  { p: 0.11, x: 1.05, y: 0.85, z: 0.35, mirror: true, kick: 0.25 }, // doors swing up
  { p: 0.28, x: 1.3, y: 0.6, z: 1.35, mirror: true, kick: 0.3 }, // front wheels release
  { p: 0.3, x: 1.3, y: 0.6, z: -1.35, mirror: true, kick: 0.3 }, // rear wheels release
  { p: 0.48, x: 0, y: 3.0, z: 0.4, mirror: false, kick: 0.45, tag: "U" }, // chassis splits
  { p: 0.62, x: 0.6, y: 4.9, z: 0.8, mirror: true, kick: 0.5, tag: "U" }, // chest halves seat
  { p: 0.66, x: 1.6, y: 5.1, z: 0.1, mirror: true, kick: 0.4, tag: "U" }, // shoulders
  { p: 0.7, x: 0.66, y: 1.6, z: 0.3, mirror: true, kick: 0.4, tag: "S" }, // knees
  { p: 0.76, x: 0.8, y: 0.15, z: 0.5, mirror: true, kick: 0.5, tag: "F" }, // feet plant, toes slam down
  { p: 0.92, x: 0.66, y: 1.6, z: 0.35, mirror: true, kick: 0.55, tag: "S" }, // knees straighten and lock
  { p: 0.92, x: 0.8, y: 0.08, z: 0.4, mirror: true, kick: 0, tag: "F" }, // weight comes onto the feet
  { p: 0.94, x: 0, y: 5.7, z: 0.1, mirror: false, kick: 0.6, power: true, tag: "U" }, // head online
  { p: 0.985, x: 0, y: 6.0, z: 0.45, mirror: false, kick: 0.15, tag: "U" }, // battle mask seals
];

/* camera stations: azimuth, radius, height, look-at height — Catmull-Rom between them */
type Cam = { p: number; a: number; r: number; h: number; ly: number };
const CAMS: Cam[] = [
  { p: 0, a: 0.74, r: 7.5, h: 0.98, ly: 0.56 },
  { p: 0.12, a: 1.4, r: 8.4, h: 1.6, ly: 0.75 },
  { p: 0.3, a: 0.35, r: 10.4, h: 2.1, ly: 1.9 },
  { p: 0.5, a: -0.6, r: 12.4, h: 3.2, ly: 3.0 },
  { p: 0.72, a: -0.2, r: 12.6, h: 3.6, ly: 3.0 },
  { p: 0.84, a: 0.34, r: 12.6, h: 2.5, ly: 2.9 },
  { p: 0.93, a: 0.1, r: 13.4, h: 1.6, ly: 3.2 },
  { p: 1, a: 0.16, r: 14.6, h: 1.05, ly: 3.5 },
];
function camAt(p: number) {
  let i = 0;
  while (i < CAMS.length - 2 && p > CAMS[i + 1].p) i++;
  const c1 = CAMS[i];
  const c2 = CAMS[i + 1];
  const c0 = CAMS[Math.max(0, i - 1)];
  const c3 = CAMS[Math.min(CAMS.length - 1, i + 2)];
  const u = clamp((p - c1.p) / (c2.p - c1.p));
  const f = (k: "a" | "r" | "h" | "ly") => cr(c0[k], c1[k], c2[k], c3[k], u);
  return { a: f("a"), r: Math.max(6, f("r")), h: f("h"), ly: f("ly") };
}

const STEPS = ["CAR", "DOORS OPEN", "WHEELS OUT", "CHASSIS SPLITS", "LIMBS LOCK", "STANDS UP", "HEAD RISES", "MASK CLOSES"];
const STEP_AT = [0, 0.06, 0.2, 0.42, 0.6, 0.8, 0.9, 0.97];

/* ================================================================== *
 *  small hud row
 * ================================================================== */
function HudRow({ k, vRef, initial }: { k: string; vRef?: React.RefObject<HTMLSpanElement | null>; initial: string }) {
  return (
    <div className="flex justify-between gap-8 border-t border-white/15 py-1.5 first:border-t-0">
      <dt className="text-white/45">{k}</dt>
      <dd ref={vRef} className="font-bold tabular-nums text-acc">
        {initial}
      </dd>
    </div>
  );
}

export default function Reach() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const panelsRef = useRef<HTMLSpanElement>(null);
  const introRef = useRef<HTMLParagraphElement>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* ---------------- renderer / scene ---------------- */
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Khronos PBR Neutral: keeps the paint its true colour instead of ACES's yellow shift, like a product render
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.85;
    renderer.shadowMap.enabled = true;
    // (PCFSoft no longer exists: three swaps it for this one on the first frame, which discards every compiled shader)
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0908);
    scene.fog = new THREE.Fog(0x0a0908, 16, 46);

    const envRT = studioEnvironment(renderer);
    scene.environment = envRT.texture;

    // a soft pool of light on the back wall, so the robot's dark metal has something to stand out against
    const backdropTex = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const g = c.getContext("2d")!;
      const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      grd.addColorStop(0, "rgba(104,94,86,0.6)");
      grd.addColorStop(0.35, "rgba(72,64,58,0.34)");
      grd.addColorStop(0.7, "rgba(34,30,27,0.11)");
      grd.addColorStop(1, "rgba(20,15,12,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, 256, 256);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const backdropMat = new THREE.MeshBasicMaterial({ map: backdropTex, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), backdropMat);
    backdrop.renderOrder = -1;
    scene.add(backdrop);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
    const lookAt = new THREE.Vector3();

    // post: a restrained bloom. The composer works in linear HDR, so the threshold sits above anything the
    // paint or clearcoat reflects, and the input is clamped so a pin-point specular glint can't flare into a halo.
    // Only the lamps, eyes, the core and sparks are bright enough to glow.
    // (the composer's own buffer has to be multisampled: the canvas antialias flag doesn't reach it)
    const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.3, 2.4);
    (bloom.highPassUniforms as Record<string, THREE.IUniform>).smoothWidth.value = 1.2;
    bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace(
      "vec4 texel = texture2D( tDiffuse, vUv );",
      "vec4 texel = texture2D( tDiffuse, vUv ); texel.rgb = min( texel.rgb, vec3( 4.0 ) );",
    ).replace(
      // brightest channel rather than luminance, so red tail lamps and the orange core can glow too
      "float v = luminance( texel.xyz );",
      "float v = max( texel.r, max( texel.g, texel.b ) );",
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    const key = new THREE.DirectionalLight(0xffe6d0, 2.6);
    key.position.set(7, 11, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 10;
    key.shadow.camera.bottom = -4;
    key.shadow.camera.far = 40;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    scene.add(key);
    const rimLight = new THREE.PointLight(0xff6b00, 30, 26, 2);
    rimLight.position.set(-6, 3.5, -5);
    scene.add(rimLight);
    const fill = new THREE.DirectionalLight(0xfff1e2, 0);
    fill.position.set(-5, 4.5, 10);
    const edgeL = new THREE.DirectionalLight(0xffe9d2, 0);
    edgeL.position.set(-7, 7, -7);
    const edgeR = new THREE.DirectionalLight(0xffffff, 0);
    edgeR.position.set(8, 5, -6);
    scene.add(fill, edgeL, edgeR);
    const kicker = new THREE.PointLight(0xffd9a0, 8, 20, 2);
    kicker.position.set(6, 1.8, 4);
    scene.add(kicker);

    /* ---------------- materials ---------------- */
    // candy paint: flake in a tinted lacquer. The base is far darker than the interface accent; the depth
    // comes from the lacquer thickening at grazing angles and the shine from the clearcoat on top
    const PAINT_DEPTH = 0.62;
    const paint = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xff6b00).multiplyScalar(PAINT_DEPTH),
      metalness: 0.72,
      roughness: 0.36,
      clearcoat: 1,
      clearcoatRoughness: 0.018,
      side: THREE.DoubleSide,
    });
    const carbon = weave(new THREE.MeshPhysicalMaterial({ color: 0x17161a, metalness: 0.35, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }));
    // satin carbon for the working aero: splitter, louvres, tail lip
    const satin = weave(new THREE.MeshPhysicalMaterial({ color: 0x0b0b0c, metalness: 0.1, roughness: 0.62, clearcoat: 0.2, clearcoatRoughness: 0.45, side: THREE.DoubleSide }));
    const gloss = new THREE.MeshPhysicalMaterial({ color: 0x040404, metalness: 0.2, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.02, side: THREE.DoubleSide });
    const matteBlack = new THREE.MeshStandardMaterial({ color: 0x060606, metalness: 0.1, roughness: 0.82, side: THREE.DoubleSide });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd9d5ce, metalness: 1, roughness: 0.08 });
    const titanium = new THREE.MeshStandardMaterial({ color: 0x8b7f78, metalness: 1, roughness: 0.24, side: THREE.DoubleSide });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x141414, metalness: 0, roughness: 0.88 });
    // laminated, tinted glass: mostly reflection, with a dim cockpit behind it
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x050607, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.8, envMapIntensity: 1.5, depthWrite: false });
    // lit LED signatures: the running lights up front and the tail bar are the only things on the car that glow
    const drl = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3e2, emissiveIntensity: 4.6, roughness: 0.3 });
    const lightRed = new THREE.MeshStandardMaterial({ color: 0x3c0a07, emissive: 0xff1a10, emissiveIntensity: 2.1, roughness: 0.4 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff9450, emissiveIntensity: 5, roughness: 0.3 });
    const caliper = new THREE.MeshPhysicalMaterial({ color: 0xd8a21c, metalness: 0.3, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.1 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x232224, metalness: 1, roughness: 0.34 });
    const rimFace = new THREE.MeshStandardMaterial({ color: 0xb9b5af, metalness: 1, roughness: 0.2, side: THREE.DoubleSide });
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x1c1b1a, metalness: 0.9, roughness: 0.4, side: THREE.DoubleSide });

    // robot: the same metals after a hard life. Chipped edges, grime in the crevices, relief on the castings
    const wx = weatherMap();
    const carWear = { value: 0 }; // the car is showroom clean; its panels pick up wear as they become armour
    weather(paint, wx, { wear: 0.4, grime: 0.5, lines: 0.85, candy: true, amount: carWear });
    const accentGlow = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffa333, emissiveIntensity: 0.4, roughness: 0.35 });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff8a3c, emissiveIntensity: 0.2, roughness: 0.3 });
    const armour = weather(
      new THREE.MeshPhysicalMaterial({ color: paint.color, metalness: 0.5, roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.1, envMapIntensity: 0.95 }),
      wx,
      { wear: 0.7, grime: 0.7, lines: 0.9 }
    );
    const wallMat = weather(new THREE.MeshStandardMaterial({ color: 0x3a3733, metalness: 0.9, roughness: 0.5, side: THREE.DoubleSide }), wx, { wear: 0.3, grime: 0.8, panel: 1 });
    capGlints(glass, gloss, chrome, titanium, rimMat, rimFace, barrelMat, caliper);
    const mech = {
      armour,
      trim: weather(new THREE.MeshStandardMaterial({ color: 0x2b2826, metalness: 0.72, roughness: 0.42 }), wx, { wear: 0.72, grime: 0.6, lines: 0.7 }),
      frame: weather(new THREE.MeshStandardMaterial({ color: 0x4a4641, metalness: 0.92, roughness: 0.48 }), wx, { wear: 0.35, grime: 0.9, panel: 1 }),
      steel: weather(new THREE.MeshStandardMaterial({ color: 0xb8b1a6, metalness: 1, roughness: 0.27 }), wx, { wear: 0.1, grime: 0.85 }),
      dark: weather(new THREE.MeshStandardMaterial({ color: 0x4b4743, metalness: 0.96, roughness: 0.36 }), wx, { wear: 0.4, grime: 0.8 }),
      rubber: weather(new THREE.MeshStandardMaterial({ color: 0x141312, metalness: 0.05, roughness: 0.7 }), wx, { wear: 0, grime: 0.35 }),
      black: matteBlack,
      glow: accentGlow,
      eye: eyeMat,
      core: coreMat,
    };

    // interior
    const leather = new THREE.MeshStandardMaterial({ color: 0x1a130f, metalness: 0, roughness: 0.52 });
    const alcantara = new THREE.MeshStandardMaterial({ color: 0x0b0a09, metalness: 0, roughness: 0.94 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xffd9b0, emissiveIntensity: 0.28, roughness: 0.3 });
    const stitch = new THREE.MeshStandardMaterial({ color: 0xff6b00, roughness: 0.6 });

    // clear polycarbonate over the lamps, and the smoked red panel across the tail
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.1, envMapIntensity: 0.35, depthWrite: false });
    const lensRed = new THREE.MeshPhysicalMaterial({ color: 0x24040a, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.55, envMapIntensity: 1.4, depthWrite: false });
    capGlints(lensMat, lensRed);

    // drilled, vented brake disc: a circular texture drawn onto the cylinder cap
    const discTex = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const g = c.getContext("2d")!;
      g.fillStyle = "#57534e";
      g.fillRect(0, 0, 256, 256);
      g.beginPath();
      g.arc(128, 128, 122, 0, Math.PI * 2);
      g.arc(128, 128, 62, 0, Math.PI * 2, true);
      g.fillStyle = "#8c8780";
      g.fill();
      g.fillStyle = "#0a0a0a";
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * Math.PI * 2;
        for (const r of [92, 108]) {
          g.beginPath();
          g.arc(128 + Math.cos(a + (r > 100 ? 0.1 : 0)) * r, 128 + Math.sin(a + (r > 100 ? 0.1 : 0)) * r, 4.2, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.beginPath();
      g.arc(128, 128, 46, 0, Math.PI * 2);
      g.fillStyle = "#1c1b1a";
      g.fill();
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    })();
    const discMat = new THREE.MeshStandardMaterial({ map: discTex, metalness: 0.95, roughness: 0.38 });

    // tyre tread + sidewall relief, used as a bump map (u runs around the tyre, v across it)
    const tireBump = (() => {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 256;
      const g = c.getContext("2d")!;
      g.fillStyle = "#808080";
      g.fillRect(0, 0, 128, 256);
      g.fillStyle = "#151515";
      for (const y of [92, 128, 164]) g.fillRect(0, y - 4, 128, 8);
      g.strokeStyle = "#1a1a1a";
      g.lineWidth = 5;
      for (let i = -2; i < 6; i++) {
        g.beginPath();
        g.moveTo(i * 32, 70);
        g.lineTo(i * 32 + 26, 100);
        g.moveTo(i * 32, 186);
        g.lineTo(i * 32 + 26, 156);
        g.stroke();
      }
      g.fillStyle = "#e8e8e8";
      g.fillRect(0, 26, 128, 3);
      g.fillRect(0, 227, 128, 3);
      for (let i = 0; i < 6; i++) g.fillRect(6 + i * 20, 10, 11, 9);
      for (let i = 0; i < 5; i++) g.fillRect(14 + i * 22, 236, 13, 9);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(30, 1);
      return tex;
    })();
    rubber.bumpMap = tireBump;
    rubber.bumpScale = 2.2;

    // expanded-metal mesh for the intakes: really see-through, with darkness behind it
    const meshTex = (() => {
      const S = 128;
      const c = document.createElement("canvas");
      c.width = c.height = S;
      const g = c.getContext("2d")!;
      g.fillStyle = "#000";
      g.fillRect(0, 0, S, S);
      g.strokeStyle = "#fff";
      g.lineWidth = 9;
      // four diamonds to a tile
      for (let i = -2; i <= 4; i++) {
        g.beginPath();
        g.moveTo((i * S) / 2, 0);
        g.lineTo((i * S) / 2 + S, S);
        g.moveTo((i * S) / 2, S);
        g.lineTo((i * S) / 2 + S, 0);
        g.stroke();
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(22, 34);
      t.anisotropy = 8;
      return t;
    })();
    const meshMat = new THREE.MeshStandardMaterial({ color: 0x3b3a3a, metalness: 0.9, roughness: 0.38, alphaMap: meshTex, alphaTest: 0.35, side: THREE.DoubleSide });
    const carMats: CarMats = {
      paint, carbon, satin, gloss, black: matteBlack, lens: lensMat, lensRed, glass, drl, lightRed, chrome, titanium, mesh: meshMat, wall: wallMat,
      leather, alcantara, screen: screenMat, stitch, rubber, rim: rimMat, rimFace, barrel: barrelMat, disc: discMat, caliper,
    };

    /* ---------------- machine + rigid parts ---------------- */
    const machine = new THREE.Group();
    scene.add(machine);
    const parts: Part[] = [];
    // w0..w1: the stretch of the timeline over which a part blends into the kneeling pose (default: its final move)
    const reg = (o: THREE.Object3D, keys: KeyDef[], tag?: Tag, w0?: number) => {
      machine.add(o);
      const part: Part = { o, keys: keys.map(mk), tag, w0: w0 ?? keys[Math.max(0, keys.length - 2)].t, w1: keys[keys.length - 1].t };
      parts.push(part);
      evalPart(part, 0);
      return part;
    };

    /* ----- where everything ends up: the robot's joints in its standing pose ----- */
    const CALF = 0.66; // the rear quarters are drawn in a little as they fold around the lower legs
    const poseFor = (sx: 1 | -1) => {
      const J = {
        hip: [0.5 * sx, 2.75, 0] as V3,
        // weight on one leg, the other a short step forward
        knee: [0.68 * sx, 1.6, sx > 0 ? 0.04 : 0.17] as V3,
        ankle: [0.82 * sx, 0.5, sx > 0 ? -0.14 : 0.1] as V3,
        shoulder: [1.6 * sx, 4.98, -0.03] as V3,
        elbow: [1.98 * sx, 3.96, -0.16] as V3,
        wrist: (sx > 0 ? [2.02, 2.93, 0.3] : [-1.9, 3.08, 0.56]) as V3,
      };
      const foot: Pose = { p: new THREE.Vector3(...J.ankle), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.2 * sx, 0)) };
      return {
        thigh: segPose(J.hip, J.knee, 0.1 * sx),
        shin: segPose(J.knee, J.ankle, 0.16 * sx),
        foot,
        upper: segPose(J.shoulder, J.elbow, 0.12 * sx),
        fore: segPose(J.elbow, J.wrist, -0.12 * sx),
        hand: segPose(J.wrist, add3(J.wrist, [-0.12 * sx, -1, 0.22]), -0.25 * sx),
      };
    };
    const POSE = { [1]: poseFor(1), [-1]: poseFor(-1) } as Record<number, ReturnType<typeof poseFor>>;
    /** turn about x first, then y, then z, all in the machine's own axes */
    const turn = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "ZYX"));
    /** where half a panel sits while the whole panel is still being lifted as one piece, plus a sideways gap */
    const carried = (c: THREE.Vector3, whole: V3, p: V3, e: V3, gap: number) =>
      c.clone().sub(new THREE.Vector3(...whole)).applyEuler(new THREE.Euler(...e)).add(new THREE.Vector3(...p)).add(new THREE.Vector3(gap, 0, 0));

    /* ===== the car: panels cut from one continuous skin (built in ./car) ===== */
    const car = buildCar(carMats);
    const spinners: THREE.Group[] = [];
    const mirrors: THREE.Object3D[] = []; // retract as the doors open

    reg(car.cabin, [
      { t: 0, p: CENTRE.cabin },
      { t: 0.2, p: [0, 1.3, -0.33], e: [0.15, 0, 0] },
      { t: 0.66, p: [0, 4.62, -1.02], e: [-PI / 2, 0, 0], s: 0.86, back: true },
    ], "U");
    for (const sx of [-1, 1] as const) {
      const P = POSE[sx];
      // each front corner, headlight and all, becomes a shoulder
      const cn = CENTRE.nose(sx);
      reg(car.nose(sx), [
        { t: 0, p: cn },
        { t: 0.24, p: carried(cn, [0, 0.6, 2.0], [0, 1.4, 2.6], [-0.25, 0, 0], 0.12 * sx), e: [-0.25, 0, 0] },
        { t: 0.6, p: [1.84 * sx, 5.44, 0.04], e: turn(0.14, 0.16 * sx, -0.4 * sx), back: true },
      ], "U");
      // bonnet halves open like a book and close again as a V-shaped chest
      const ch = CENTRE.hood(sx);
      reg(car.hood(sx), [
        { t: 0, p: ch },
        { t: 0.22, p: carried(ch, [0, 0.6, 1.33], [0, 1.5, 1.75], [-0.3, 0, 0], 0.08 * sx), e: [-0.3, 0, 0] },
        { t: 0.62, p: [0.6 * sx, 4.98, 0.5], e: turn(PI / 2 - 0.3, 0.27 * sx, 0), s: 0.94, back: true },
      ], "U");
      // each rear quarter wraps a calf, wheel still in its arch
      const cr = CENTRE.rear(sx);
      const calf = attach(P.shin, [0.15 * sx, -0.56, -0.38], [-PI / 2, 0, 0]);
      reg(car.rear(sx), [
        { t: 0, p: cr },
        { t: 0.28, p: carried(cr, [0, 0.6, -1.56], [0, 1.5, -2.3], [0.25, 0, 0], 0.35 * sx), e: [0.25, 0, 0] },
        { t: 0.68, p: calf.p, e: calf.q, s: CALF, back: true },
      ], "S");
      // scissor doors become forearm shields
      const cd = CENTRE.door(sx);
      const leaf = car.door(sx);
      const mirror = car.mirror(sx);
      leaf.add(mirror);
      mirrors.push(mirror);
      const shield = attach(P.fore, [0.5 * sx, -0.44, -0.02], [PI / 2, 0, 0]);
      reg(leaf, [
        { t: 0, p: cd },
        { t: 0.1, p: cd.clone().add(new THREE.Vector3(0.18 * sx, 0.49, 0.22)), e: [0.85, 0, 0] },
        { t: 0.3, p: cd.clone().add(new THREE.Vector3(0.18 * sx, 0.49, 0.22)), e: [0.85, 0, 0] },
        { t: 0.67, p: shield.p, e: shield.q, s: 0.9, back: true },
      ], "U");
      // sill blades: one rises behind the shoulder, the other edges the forearm
      [0.48, -0.47].forEach((z, i) => {
        const at: V3 = [0.93 * sx, 0.142, z];
        const blade = attach(P.fore, [0.12 * sx, -0.5, -0.43], [PI / 2, 0, 0]);
        reg(car.sill(i === 1), [
          { t: 0, p: at },
          { t: 0.14, p: add3(at, [0.22 * sx, 0.1, 0]) },
          i === 0 ? { t: 0.7, p: [0.78 * sx, 5.62, -1.12], e: turn(PI / 2 + 0.3, 0, -0.26 * sx), back: true } : { t: 0.68, p: blade.p, e: blade.q, back: true },
        ], "U");
      });
      // wheels: front pair to the flanks of the back pack, rear pair stay in their arches on the calves
      const out: V3 = [0, sx < 0 ? PI : 0, 0];
      const f = buildWheel(carMats, FRONT.r, 0.255, 0.262);
      spinners.push(f.spin);
      reg(f.group, [
        { t: 0, p: [0.845 * sx, FRONT.r, FRONT.z], e: out },
        { t: 0.16, p: [1.3 * sx, 0.6, FRONT.z], e: out },
        { t: 0.68, p: [1.14 * sx, 4.62, -0.98], e: out, s: 0.98, back: true },
      ], "U");
      const r = buildWheel(carMats, REAR.r, 0.325, 0.275);
      spinners.push(r.spin);
      const wx0 = 0.845;
      const arch = attach(P.shin, [(0.15 + (wx0 - 0.5) * CALF) * sx, -0.56 + (REAR.z - cr.z) * CALF, -0.38 - (REAR.r - cr.y) * CALF]);
      reg(r.group, [
        { t: 0, p: [wx0 * sx, REAR.r, REAR.z], e: out },
        { t: 0.16, p: [1.3 * sx, 0.6, REAR.z], e: out },
        { t: 0.68, p: arch.p, e: arch.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...out))), s: CALF, back: true },
      ], "S");
    }

    /* ===== the robot: armoured limbs that unfold out of the hull (built in ./mech) ===== */
    const extraDispose: { dispose: () => void }[] = [wx, meshTex, ...Object.values(mech), ...Object.values(carMats)];
    const flaps: Flap[] = [];
    const bot = robotParts(mech);

    // each limb starts tiny inside the hull, lying flat, then swings out to the side on a tumbling arc,
    // hovers just off its socket and slams home. Its armour stands open on the way and shuts in a stagger.
    const limb = (a: Asm, car: V3, carE: V3, end: Pose, mt: number, tag: Tag, t0 = 0.3) => {
      const m: V3 = [end.p.x, end.p.y, end.p.z];
      const sgn = Math.sign(m[0]);
      const k = 0.55;
      const mid: V3 = [mix(car[0], m[0], k) + sgn * 1.15, mix(car[1], m[1], k) + 0.5, mix(car[2], m[2], k) + 0.85];
      const midE: V3 = sgn ? [carE[0] * 0.4 + 0.35, sgn * 1.9, -sgn * 0.5] : [0.3, 1.6, 0];
      const pre = add3(m, sgn ? [sgn * 0.32, 0.22, 0.34] : [0, 0.3, 0.38]);
      const part = reg(
        a.group,
        [
          { t: 0, p: car, e: carE, s: 0.24 },
          { t: t0, p: car, e: carE, s: 0.24 },
          { t: mix(t0, mt, 0.5), p: mid, e: midE, s: 0.78 },
          { t: mt - 0.035, p: pre, e: end.q, s: 1 },
          { t: mt, p: m, e: end.q, s: 1, back: true },
        ],
        tag,
        t0
      );
      for (const f of a.flaps) flaps.push({ ...f, a0: t0, a1: t0 + 0.05, c0: mt - 0.06 + f.c0, c1: mt + 0.012 + f.c1 });
      return part;
    };
    const FLAT: V3 = [PI / 2, 0, 0];
    const NONE: V3 = [0, 0, 0];
    const still = (x: number, y: number, z: number): Pose => ({ p: new THREE.Vector3(x, y, z), q: new THREE.Quaternion() });
    limb(bot.torso(), [0, 0.42, -1.3], NONE, still(0, 4.55, -0.02), 0.58, "U");
    limb(bot.pelvis(), [0, 0.42, -1.85], NONE, still(0, 2.95, 0), 0.58, "U");
    for (const sx of [-1, 1]) {
      const P = POSE[sx];
      limb(bot.thigh(sx), [0.42 * sx, 0.42, -1.45], FLAT, P.thigh, 0.62, "T");
      limb(bot.shin(sx), [0.42 * sx, 0.42, -1.85], FLAT, P.shin, 0.66, "S");
      limb(bot.foot(sx), [0.3 * sx, 0.36, 1.75], NONE, P.foot, 0.7, "F");
      limb(bot.upperArm(sx), [0.3 * sx, 0.42, 1.5], FLAT, P.upper, 0.62, "U");
      limb(bot.forearm(sx), [0.3 * sx, 0.42, 1.25], FLAT, P.fore, 0.66, "U");
      limb(bot.hand(sx), [0.3 * sx, 0.38, 1.9], NONE, P.hand, 0.7, "U");
    }

    /* ===== head — nested in the body, rises last ===== */
    const headAsm = bot.head();
    const head = headAsm.group;
    for (const f of headAsm.flaps) flaps.push({ ...f, a0: -1, a1: -0.99, c0: 0.952, c1: 0.985 });
    const eyeLight = new THREE.PointLight(0xffd27a, 0, 7, 2);
    eyeLight.position.set(0, 0.05, 0.9);
    head.add(eyeLight);
    const headPart = reg(head, [
      { t: 0, p: [0, 0.5, -1.3], s: 0.01 },
      { t: 0.58, p: [0, 4.6, -0.1], s: 0.01 },
      // folded away inside the rib cage until the shoulders are on, then up through the collar
      { t: 0.74, p: [0, 4.7, -0.1], s: 0.3 },
      { t: 0.84, p: [0, 5.5, -0.04], s: 0.86 },
      { t: 0.94, p: [0, 6.17, 0.03], s: 1, back: true },
    ], "U");

    // contact shadows, worked out once for the finished robot and stored in the metal. The robot stays folded
    // in the car until you scroll, so this runs in idle slices and never holds the page up.
    let bakeTimer = 0;
    {
      const last = parts.map((part) => {
        const k = part.keys[part.keys.length - 1];
        return { o: part.o, m: new THREE.Matrix4().compose(k.p, k.q, new THREE.Vector3(k.s, k.s, k.s)) };
      });
      const jobs = bakeOcclusion(last);
      const work = () => {
        const until = performance.now() + 8;
        while (jobs.length && performance.now() < until) jobs.shift()!();
        if (jobs.length) bakeTimer = window.setTimeout(work, 16);
      };
      bakeTimer = window.setTimeout(work, 200);
    }

    /* ---------------- floor ---------------- */
    const { floor: reflector, u: floorU } = wetFloor(wx.noise);
    reflector.position.y = -0.008;
    scene.add(reflector);

    // the shadow the car throws onto that floor
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), new THREE.ShadowMaterial({ opacity: 0.55 }));
    shadowPlane.rotation.x = -PI / 2;
    shadowPlane.position.y = 0.001;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    // anything sitting on the floor must not appear inside the reflection, or it would dim it twice
    const floorOverlays: THREE.Object3D[] = [shadowPlane];
    const reflectorBefore = reflector.onBeforeRender;
    reflector.onBeforeRender = function (this: THREE.Object3D, ...a: Parameters<typeof reflectorBefore>) {
      const was = floorOverlays.map((o) => o.visible);
      floorOverlays.forEach((o) => {
        o.visible = false;
      });
      reflectorBefore.apply(this, a);
      floorOverlays.forEach((o, i) => {
        o.visible = was[i];
      });
    };

    // soft contact shadow — grounds the car far better than shadow maps alone
    const shadowTex = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d")!;
      const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      grd.addColorStop(0, "rgba(0,0,0,0.92)");
      grd.addColorStop(0.55, "rgba(0,0,0,0.55)");
      grd.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();
    const contactMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.8), contactMat);
    contact.rotation.x = -PI / 2;
    contact.position.y = 0.008;
    machine.add(contact);
    floorOverlays.push(contact);

    /* ---------------- sparks + dust ---------------- */
    // burst sparks: additive blending + a colour attribute that fades to black = free per-particle fade
    const MAXS = 720;
    const sPos = new Float32Array(MAXS * 3);
    const sVel = new Float32Array(MAXS * 3);
    const sCol = new Float32Array(MAXS * 3);
    const sLife = new Float32Array(MAXS);
    const sMax = new Float32Array(MAXS);
    let sHead = 0;
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
    sparkGeo.setAttribute("color", new THREE.BufferAttribute(sCol, 3));
    const sparkMat = new THREE.PointsMaterial({ size: 0.075, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.frustumCulled = false;
    scene.add(sparkPoints);
    const emitSparks = (x: number, y: number, z: number, n: number, speed: number) => {
      for (let k = 0; k < n; k++) {
        const i = sHead;
        sHead = (sHead + 1) % MAXS;
        const a = Math.random() * PI * 2;
        const up = 0.25 + Math.random() * 0.9;
        const sp = speed * (0.35 + Math.random() * 0.85);
        sPos[i * 3] = x;
        sPos[i * 3 + 1] = y;
        sPos[i * 3 + 2] = z;
        sVel[i * 3] = Math.cos(a) * sp;
        sVel[i * 3 + 1] = up * sp;
        sVel[i * 3 + 2] = Math.sin(a) * sp;
        sMax[i] = 0.55 + Math.random() * 0.9;
        sLife[i] = sMax[i];
      }
    };

    // steam: a pool of soft sprites that drift up and swell
    const puffTex = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d")!;
      // many small overlapping wisps thinning toward the edge, so it never reads as a disc
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * PI * 2;
        const d = Math.pow(Math.random(), 0.7) * 40;
        const r = 8 + Math.random() * 16 * (1 - d / 60);
        const x = 64 + Math.cos(a) * d;
        const y = 64 + Math.sin(a) * d;
        const grd = g.createRadialGradient(x, y, 0, x, y, r);
        const o = 0.16 * (1 - d / 48);
        grd.addColorStop(0, `rgba(255,255,255,${o})`);
        grd.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grd;
        g.fillRect(0, 0, 128, 128);
      }
      return new THREE.CanvasTexture(c);
    })();
    const puffs = Array.from({ length: 36 }, () => {
      const m = new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0, color: 0xd9d3c8 });
      const s = new THREE.Sprite(m);
      s.visible = false;
      scene.add(s);
      m.rotation = Math.random() * PI * 2;
      return { s, m, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1, a: 1 };
    });
    let puffHead = 0;
    const emitPuffs = (x: number, y: number, z: number, n: number, alpha = 1) => {
      for (let k = 0; k < n; k++) {
        const p = puffs[puffHead];
        puffHead = (puffHead + 1) % puffs.length;
        p.s.position.set(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3);
        p.vx = (Math.random() - 0.5) * 0.7;
        p.vy = 0.5 + Math.random() * 0.9;
        p.vz = (Math.random() - 0.5) * 0.7;
        p.max = 1.0 + Math.random() * 0.8;
        p.life = p.max;
        p.size = 0.5 + Math.random() * 0.5;
        p.a = alpha;
        p.s.visible = true;
      }
    };

    const chestLight = new THREE.PointLight(0xff8a3c, 0, 9, 2);
    chestLight.position.set(0, 4.8, 1.5);
    machine.add(chestLight);
    if (panelsRef.current) panelsRef.current.textContent = String(parts.length);

    /* ---------------- kneel → rise ----------------
     * The robot assembles in a crouch and stands up at the end. Feet stay planted; shins pivot on the
     * ankles, thighs on the knees, and the upper body leans forward over the hips. Each part is
     * carried by its group's rigid transform (all rotations about x, through pivots on the centre line).
     */
    const ANKLE = new THREE.Vector3(0, 0.55, 0.05);
    const KNEE = new THREE.Vector3(0, 1.59, 0.02);
    const HIP = new THREE.Vector3(0, 2.75, 0);
    const AXIS_X = new THREE.Vector3(1, 0, 0);
    const kneeNow = new THREE.Vector3();
    const hipNow = new THREE.Vector3();
    const qShin = new THREE.Quaternion();
    const qThigh = new THREE.Quaternion();
    const qUpper = new THREE.Quaternion();
    const poseP = new THREE.Vector3();
    const poseQ = new THREE.Quaternion();
    let crouchNow = -1;
    const setCrouch = (c: number) => {
      if (c === crouchNow) return;
      crouchNow = c;
      qShin.setFromAxisAngle(AXIS_X, 0.72 * c);
      qThigh.setFromAxisAngle(AXIS_X, -0.95 * c);
      qUpper.setFromAxisAngle(AXIS_X, 0.4 * c);
      kneeNow.copy(KNEE).sub(ANKLE).applyQuaternion(qShin).add(ANKLE);
      hipNow.copy(HIP).sub(KNEE).applyQuaternion(qThigh).add(kneeNow);
    };
    const applyPose = (pos: THREE.Vector3, quat: THREE.Quaternion | null, tag: Tag | undefined, w: number) => {
      if (!tag || tag === "F" || w <= 0 || crouchNow <= 0) return;
      const [from, to, q] = tag === "S" ? [ANKLE, ANKLE, qShin] : tag === "T" ? [KNEE, kneeNow, qThigh] : [HIP, hipNow, qUpper];
      poseP.copy(pos).sub(from).applyQuaternion(q).add(to);
      pos.lerp(poseP, w);
      if (quat) {
        poseQ.copy(q).multiply(quat);
        quat.slerp(poseQ, w);
      }
    };

    /* ---------------- loop ---------------- */
    let w = 0;
    let h = 0;
    let progress = 0;
    let targetProgress = 0;
    let raf = 0;
    let visible = false;
    let yaw = 0;
    let userYaw = 0; // extra rotation added by dragging
    let userVel = 0; // spin inertia after release
    let userPitch = 0; // camera height offset from vertical drag
    let dragging = false;
    let lastDX = 0;
    let lastDY = 0;
    let shake = 0;
    let powerFlash = 0;
    let steamT = 0;
    let lastStep = -1;
    const tmpV = new THREE.Vector3();
    const qTmp = new THREE.Quaternion();
    const eTmp = new THREE.Euler();
    const pointer = { x: 0, y: 0 };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      const pr = Math.min(window.devicePixelRatio, 1.5);
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const onScroll = () => {
      const r = section.getBoundingClientRect();
      targetProgress = clamp(-r.top / Math.max(1, r.height - window.innerHeight));
    };
    const onPointer = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      if (dragging) {
        const dx = e.clientX - lastDX;
        const dy = e.clientY - lastDY;
        lastDX = e.clientX;
        lastDY = e.clientY;
        userYaw += dx * 0.0075;
        userVel = dx * 0.0032;
        userPitch = clamp(userPitch + dy * 0.006, -1.2, 1.6);
      }
    };
    const onDown = (e: PointerEvent) => {
      // grab starts on the canvas; touch keeps vertical page scroll via pan-y
      dragging = true;
      lastDX = e.clientX;
      lastDY = e.clientY;
      userVel = 0;
      canvas.setPointerCapture(e.pointerId);
    };
    const onUp = (e: PointerEvent) => {
      dragging = false;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    };

    const clock = new THREE.Clock();
    let accent = "#ff6b00";
    let frame = 0;
    const tmpCam = new THREE.Vector3();
    const tmpLook = new THREE.Vector3();

    const render = () => {
      raf = requestAnimationFrame(render);
      if (!visible || !ready) return;
      frame++;
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      const pPrev = progress;
      progress += (targetProgress - progress) * (reduce ? 1 : 0.07);

      if (frame % 20 === 0) {
        const next = readCssColor("--acc", "#ff6b00");
        if (next !== accent) {
          accent = next;
          paint.color.set(accent).multiplyScalar(PAINT_DEPTH);
          armour.color.copy(paint.color);
          rimLight.color.set(accent);
          coreMat.emissive.set(accent);
          accentGlow.emissive.set(readCssColor("--acc2", "#ffa333"));
        }
      }

      for (const part of parts) evalPart(part, progress);
      const asRobot = stage(progress, 0.25, 0.7);
      carWear.value = 0.85 * asRobot;
      const tucked = 1 - stage(progress, 0.03, 0.12);
      mirrors.forEach((m) => {
        m.visible = tucked > 0.01;
        m.scale.setScalar(Math.max(0.01, tucked));
      });
      // the car is lit like a product shot; the robot gets a film set-up: soft fill in front, hard edges behind
      fill.intensity = 0.7 * asRobot;
      edgeL.intensity = 3.4 * asRobot;
      edgeR.intensity = 2.4 * asRobot;
      scene.environmentIntensity = 1.25;
      key.intensity = 1.8 + 0.3 * asRobot;
      backdropMat.opacity = 0.5 + 0.5 * asRobot;
      floorU.yaw.value = machine.rotation.y;
      floorU.beam.value = 1 - stage(progress, 0.04, 0.24);

      // kneeling until the limbs are all seated, then it rises
      setCrouch(1 - stage(progress, 0.8, 0.92));
      if (crouchNow > 0) for (const part of parts) applyPose(part.o.position, part.o.quaternion, part.tag, stage(progress, part.w0, part.w1));

      // armour flaps and pistons: out while travelling, slammed shut (with a little overshoot) on lock
      for (const f of flaps) {
        const v = f.amt * stage(progress, f.a0, f.a1) * (1 - backOut((progress - f.c0) / (f.c1 - f.c0)));
        if (f.slide) f.o.position.y = f.base + v;
        else f.o.rotation.set(f.axis === 0 ? v : 0, f.axis === 1 ? v : 0, f.axis === 2 ? v : 0);
      }

      // lock events — each time a joint seats: sparks, steam, a small camera kick
      if (!reduce) {
        for (const L of LOCKS) {
          const crossed = (pPrev < L.p && progress >= L.p) || (pPrev >= L.p && progress < L.p);
          if (!crossed) continue;
          const forward = progress >= pPrev;
          for (const sgn of L.mirror ? [-1, 1] : [1]) {
            tmpV.set(L.x * sgn, L.y, L.z);
            applyPose(tmpV, null, L.tag, 1);
            machine.localToWorld(tmpV);
            emitSparks(tmpV.x, tmpV.y, tmpV.z, forward ? 30 : 16, 5.5);
            emitPuffs(tmpV.x, tmpV.y, tmpV.z, forward ? 3 : 2);
          }
          shake = Math.min(1, shake + L.kick);
          if (L.power && forward) {
            powerFlash = 1;
          }
        }
      }

      // once it is a robot it comes alive: head tracks the pointer, chest breathes
      const mechAmt = stage(progress, 0.93, 1);
      if (mechAmt > 0.001 && !reduce) {
        eTmp.set(pointer.y * 0.22 * mechAmt, (pointer.x * 0.42 + Math.sin(t * 0.7) * 0.08) * mechAmt, 0);
        headPart.o.quaternion.multiply(qTmp.setFromEuler(eTmp));
      }

      // idle: steam bleeds off behind both shoulders once the robot is standing
      if (mechAmt > 0.5 && !reduce) {
        steamT -= dt;
        if (steamT <= 0) {
          steamT = 0.45 + Math.random() * 0.4;
          for (const sgn of [-1, 1]) {
            tmpV.set(0.8 * sgn, 5.7, -1.1);
            machine.localToWorld(tmpV);
            emitPuffs(tmpV.x, tmpV.y, tmpV.z, 1, 0.45);
          }
        }
      }

      // wheels roll in car mode, then wind down as they become joints
      const roll = 7 * (1 - stage(progress, 0.03, 0.2)) * dt;
      spinners.forEach((s) => {
        s.rotation.x -= roll;
      });

      // turntable: the car swings around to face the camera as it stands up
      // slow showroom turntable sway while it is still a car
      const idle = 1 - stage(progress, 0.01, 0.1);
      // free-spin inertia after a drag, and a slow return of the camera-height offset
      if (!dragging) {
        userYaw += userVel;
        userVel *= Math.exp(-dt * 2.2);
        userPitch *= Math.exp(-dt * 0.25);
      }
      const yawTarget = pointer.x * 0.1 * (dragging ? 0 : 1) + Math.sin(t * 0.22) * 0.32 * idle * (dragging ? 0 : 1);
      contactMat.opacity = 1 - stage(progress, 0.04, 0.4) * 0.55;
      yaw += (yawTarget - yaw) * 0.06;
      machine.rotation.y = yaw + userYaw;
      machine.position.y = Math.sin(stage(progress, 0.2, 0.66) * PI) * 0.12 + Math.sin(t * 1.3) * 0.02 * mechAmt;

      // camera: low three-quarter car shot → full-height heroic portrait
      // camera orbits the machine through seven stations, then settles into a low heroic angle
      const cam = camAt(progress);
      const fit = Math.max(1, 1.45 / camera.aspect);
      tmpLook.set(0, cam.ly, 0);
      tmpCam.set(Math.sin(cam.a) * cam.r, cam.h, Math.cos(cam.a) * cam.r);
      tmpCam.sub(tmpLook).multiplyScalar(fit).add(tmpLook);
      camera.position.copy(tmpCam);
      camera.position.x += pointer.x * 0.45 * (dragging ? 0 : 1);
      camera.position.y -= pointer.y * 0.2 * (dragging ? 0 : 1);
      // vertical drag raises or lowers the viewpoint, then eases back over time
      camera.position.y = Math.max(0.35, camera.position.y + userPitch);
      shake *= Math.exp(-dt * 6);
      if (shake > 0.002) {
        camera.position.x += (Math.random() - 0.5) * shake * 0.22;
        camera.position.y += (Math.random() - 0.5) * shake * 0.22;
        camera.position.z += (Math.random() - 0.5) * shake * 0.12;
      }
      lookAt.copy(tmpLook);
      backdrop.position.set(-camera.position.x * 0.8, 4.4, -camera.position.z * 0.8);
      backdrop.lookAt(camera.position.x, 4.4, camera.position.z);
      camera.lookAt(lookAt);
      // frame the car a little right of centre and lower, clear of the text; the robot stands dead centre
      const aside = 1 - stage(progress, 0.02, 0.28);
      camera.setViewOffset(w, h, -w * (w >= 768 ? 0.075 : 0) * aside, -h * 0.055 * aside, w, h);

      // sparks at the joints while the mechanism is moving
      const active = Math.sin(clamp((progress - 0.1) / 0.72) * PI);

      // while the mechanism is moving fast, loose sparks shake off random joints
      const speed = Math.abs(progress - pPrev) / Math.max(dt, 0.001);
      if (!reduce && speed > 0.02 && progress > 0.12 && progress < 0.92 && frame % 2 === 0) {
        tmpV.set((Math.random() - 0.5) * 3.2, 0.6 + Math.random() * 5, (Math.random() - 0.5) * 2);
        machine.localToWorld(tmpV);
        emitSparks(tmpV.x, tmpV.y, tmpV.z, 3, 3.5);
      }

      // spark physics: gravity, floor bounce, colour cools from white-gold to red as it fades
      for (let i = 0; i < MAXS; i++) {
        if (sLife[i] <= 0) {
          sCol[i * 3] = 0;
          sCol[i * 3 + 1] = 0;
          sCol[i * 3 + 2] = 0;
          continue;
        }
        sLife[i] -= dt;
        sVel[i * 3 + 1] -= 9 * dt;
        sPos[i * 3] += sVel[i * 3] * dt;
        sPos[i * 3 + 1] += sVel[i * 3 + 1] * dt;
        sPos[i * 3 + 2] += sVel[i * 3 + 2] * dt;
        if (sPos[i * 3 + 1] < 0.02) {
          sPos[i * 3 + 1] = 0.02;
          sVel[i * 3 + 1] *= -0.3;
          sVel[i * 3] *= 0.6;
          sVel[i * 3 + 2] *= 0.6;
        }
        const f = clamp(sLife[i] / sMax[i]);
        sCol[i * 3] = f;
        sCol[i * 3 + 1] = 0.62 * f * f;
        sCol[i * 3 + 2] = 0.2 * f * f * f;
      }
      (sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (sparkGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

      // steam puffs drift up, swell and fade
      for (const p of puffs) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.s.visible = false;
          p.m.opacity = 0;
          continue;
        }
        const k = 1 - p.life / p.max;
        p.s.position.x += p.vx * dt;
        p.s.position.y += p.vy * dt;
        p.s.position.z += p.vz * dt;
        p.vx *= 0.985;
        p.vz *= 0.985;
        p.s.scale.setScalar(p.size * (0.6 + k * 2.2));
        p.m.opacity = 0.4 * p.a * (1 - k) * Math.min(1, k * 12);
      }

      powerFlash *= Math.exp(-dt * 3.2);

      // lamps: headlights always on, eyes ignite when the head is up
      drl.emissiveIntensity = 2.9;
      // tail lamps only flare when the camera is actually behind the car — from the front they'd show through the cabin glass
      const facing = Math.cos(cam.a - machine.rotation.y);
      lightRed.emissiveIntensity = 1.4 + 1.8 * clamp(0.2 - facing * 2);
      const eyeOn = stage(progress, 0.86, 0.98);
      eyeMat.emissiveIntensity = 4.4 * eyeOn + 0.2 + powerFlash * 6 - (eyeOn > 0.9 && Math.sin(t * 41) > 0.985 ? 2.5 : 0);
      eyeLight.intensity = 0.5 * stage(progress, 0.88, 1) + powerFlash * 10;
      coreMat.emissiveIntensity = (0.2 + 4 * stage(progress, 0.84, 0.98)) * (0.86 + 0.14 * Math.sin(t * 4)) + powerFlash * 6;
      chestLight.intensity = 1.6 * stage(progress, 0.88, 1) + powerFlash * 24;
      accentGlow.emissiveIntensity = 0.4 + 2.2 * stage(progress, 0.6, 0.95);
      kicker.intensity = 8 + active * 12;

      // on narrow screens the intro text sits over the robot, so it steps aside as the robot stands
      if (introRef.current) introRef.current.style.opacity = w < 768 ? String(1 - stage(progress, 0.35, 0.55)) : "";
      if (progressRef.current) progressRef.current.textContent = `${String(Math.round(progress * 100)).padStart(3, "0")} %`;
      let step = 0;
      for (let i = 0; i < STEP_AT.length; i++) if (progress >= STEP_AT[i]) step = i;
      if (step !== lastStep) {
        lastStep = step;
        stepRefs.current.forEach((li, i) => {
          if (li) li.className = i === step ? "flex gap-3 text-acc" : i < step ? "flex gap-3 text-white/75" : "flex gap-3 text-white/30";
        });
      }

      composer.render();
    };

    resize();
    onScroll();
    progress = targetProgress;
    // Compile every shader off the main thread before the first frame. The composer's buffer is bound first
    // because the programs differ for a linear HDR target.
    let ready = false;
    renderer.setRenderTarget(composer.renderTarget1);
    renderer.compileAsync(scene, camera).then(() => {
      ready = true;
    });
    renderer.setRenderTarget(null);
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
      },
      { threshold: 0 }
    );
    io.observe(section);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(bakeTimer);
      io.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      puffs.forEach((p) => p.m.dispose());
      [contactMat, sparkMat, backdropMat, shadowPlane.material as THREE.Material].forEach((m) => m.dispose());
      [puffTex, shadowTex, discTex, tireBump, backdropTex].forEach((t) => t.dispose());
      reflector.dispose();
      bloom.dispose();
      composer.dispose();
      extraDispose.forEach((d) => d.dispose());
      envRT.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <section ref={sectionRef} id="reach" data-section="TRANSFORM" className="relative h-[440svh] bg-[#0a0908] text-[#f3efe6]">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <canvas
          ref={canvasRef}
          data-cursor="DRAG"
          className="absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
          aria-label="Original supercar transforming into a robot as the page scrolls. Drag to spin it and view other angles."
        />

        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(75%_75%_at_50%_50%,transparent_40%,rgba(10,9,8,.7)_100%)]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-[#0a0908] to-transparent" />

        <div className="pointer-events-none absolute left-5 top-24 z-10 max-w-md md:left-10 md:top-28">
          <p className="mb-4 font-mono text-[11px] font-bold tracking-[.22em] text-acc">(03) VEHICLE / MECH</p>
          <h2 className="font-hero text-[14vw] font-extrabold uppercase leading-[.82] tracking-[-.035em] md:text-[6vw]">
            MACHINE /
            <br />
            <span className="text-acc">FORM</span>
          </h2>
          <p ref={introRef} className="mt-4 max-w-xs text-sm leading-relaxed text-white/65 md:text-[15px]">
            An original supercar, modelled entirely in code. Scroll to take it apart: the bonnet becomes the chest, the headlights the shoulders, the doors the shields, and the rear wheels stay in the calves.
          </p>
        </div>

        <div className="pointer-events-none absolute right-5 top-24 z-10 hidden w-56 font-mono text-[10px] tracking-[.14em] md:right-10 md:top-28 md:block">
        <dl>
          <HudRow k="PROGRESS" vRef={progressRef} initial="000 %" />
          <HudRow k="PARTS" vRef={panelsRef} initial="—" />
        </dl>
        <ol className="mt-4 space-y-1 border-t border-white/15 pt-3 text-[9px] tracking-[.16em]">
          {STEPS.map((s, i) => (
            <li
              key={s}
              ref={(el) => {
                stepRefs.current[i] = el;
              }}
              className={i === 0 ? "flex gap-3 text-acc" : "flex gap-3 text-white/30"}
            >
              <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              {s}
            </li>
          ))}
        </ol>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
          <div className="mx-5 mb-8 h-px overflow-hidden bg-white/15 md:mx-10">
            <div className="transform-scan h-full bg-acc" />
          </div>
          <div className="flex h-8 items-center justify-between border-t border-white/10 bg-[#0a0908]/80 px-5 font-mono text-[9px] font-bold tracking-[.2em] text-white/55 backdrop-blur md:px-10">
            <span>SCROLL TO TRANSFORM · DRAG TO SPIN &amp; VIEW ANY ANGLE</span>
            <span className="hidden sm:inline">ORIGINAL PROCEDURAL MODEL · WEBGL</span>
          </div>
        </div>
      </div>
    </section>
  );
}
