import * as THREE from "three";
import { block, rng, rod } from "../mech/kit";
import { robotParts } from "../mech/robot";
import { BOTTLE, INK, MARIGOLD, MINT, NOIR, WHITE, lamp, plastic } from "./finish";
import { ease, fuse, group, put, type Model } from "./models";

/* The four things in the stack section. Each builds itself as the page scrolls. */
const PI = Math.PI;

/* ---------------- AI: six processors land on a board and one lights up ---------------- */
const chip = (root: THREE.Group): Model => {
  const r = rng(11);
  const pcb = new THREE.MeshPhysicalMaterial({ color: 0x0b0d0c, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const gold = plastic(MARIGOLD, undefined, 0.15);
  const steel = plastic(MINT, undefined, 0.15);
  const dark = plastic(BOTTLE, undefined, 0.2);
  const ceramic = new THREE.MeshStandardMaterial({ color: 0x8a7a63, roughness: 0.6 });
  const black = new THREE.MeshPhysicalMaterial({ color: 0x0a0a0a, roughness: 0.5 });
  const still = group(root);
  put(still, block(15, 0.16, 11, 0.02), pcb, [0, 0.08, 0]);
  const hots = [[1.1, 0.42, 0.03], [0.5, 0.15, 0.01], [1.9, 0.95, 0.14], [0.8, 0.26, 0.02]].map((c) => ({ c, m: lamp(0, 0, 0) }));
  const part = (x: number, z: number, hot: boolean) => {
    const g = group(root, [x, 0.16, z]);
    const face = group(g);
    put(g, block(2.5, 0.12, 2.5, 0.02), dark, [0, 0.06, 0]);
    // a polished frame round the die
    for (const [a, b, w, d] of [[0, 1.12, 2.4, 0.16], [0, -1.12, 2.4, 0.16], [1.12, 0, 0.16, 2.08], [-1.12, 0, 0.16, 2.08]]) put(g, block(w, 0.16, d, 0.03), steel, [a, 0.18, b]);
    put(g, block(1.62, 0.1, 1.62, 0.01), black, [0, 0.15, 0]);
    // the die itself: a floorplan of small mirrored blocks
    const tones = hot
      ? hots.map((h) => h.m)
      : [0x3b3d3c, 0x57564f, 0x2a2b2c, 0x6d655a].map((c) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.16 }));
    const cut = (x0: number, z0: number, w: number, d: number, n: number) => {
      if (n === 0 || (n < 3 && r() < 0.2)) {
        put(face, block(w - 0.012, 0.03, d - 0.012, 0.003), tones[Math.floor(r() * tones.length)], [x0 + w / 2, 0.212, z0 + d / 2]);
        return;
      }
      const f = 0.32 + r() * 0.36;
      if (w > d) (cut(x0, z0, w * f, d, n - 1), cut(x0 + w * f, z0, w * (1 - f), d, n - 1));
      else (cut(x0, z0, w, d * f, n - 1), cut(x0, z0 + d * f, w, d * (1 - f), n - 1));
    };
    cut(-0.76, -0.76, 1.52, 1.52, 6);
    fuse(face);
    // gold contacts and rows of capacitors
    const rest = group(g);
    for (let i = 0; i < 26; i++) for (const q of [-1, 1]) put(g, block(0.05, 0.02, 0.14, 0.004), gold, [-1.15 + i * 0.092, 0.01, 1.36 * q]);
    for (let i = 0; i < 11; i++) {
      if (r() < 0.2) continue;
      for (const q of [-1, 1]) {
        const c = group(rest, [1.52 * q, 0.05, -1.05 + i * 0.21]);
        put(c, block(0.11, 0.09, 0.1, 0.01), ceramic);
        for (const e of [-1, 1]) put(c, block(0.035, 0.094, 0.104, 0.008), steel, [0.066 * e, 0, 0]);
      }
    }
    // the package and its frame are one piece; the die drops in after it
    const shell = group(g);
    [...g.children].forEach((c) => c !== face && c !== rest && c !== shell && shell.add(c));
    fuse(shell);
    fuse(rest);
    return { g, face };
  };
  const parts: { g: THREE.Group; face: THREE.Group }[] = [];
  for (let i = 0; i < 6; i++) parts.push(part(-3.5 + (i % 3) * 3.5, i < 3 ? -1.75 : 1.75, i === 4));
  // traces between them, bending at 45 degrees the way a router lays them
  for (const z of [-1.75, 1.75])
    for (const x of [-1.75, 1.75]) for (let k = -8; k <= 8; k++) put(still, block(0.46, 0.012, 0.022, 0.002), gold, [x, 0.166, z + k * 0.058]);
  for (const x of [-3.5, 0, 3.5]) for (let k = -12; k <= 12; k++) put(still, block(0.022, 0.012, 0.62, 0.002), gold, [x + k * 0.058, 0.166, 0]);
  // voltage regulators and coils along the edges
  for (let i = 0; i < 15; i++)
    for (const z of [-3.9, 3.9]) {
      put(still, block(0.6, 0.42, 0.6, 0.05), i % 2 ? dark : black, [-6.2 + i * 0.88, 0.37, z]);
      put(still, rod(0.11, 0.3, 24, 0.02), steel, [-6.2 + i * 0.88 + 0.42, 0.3, z + 0.62 * Math.sign(z)]);
    }
  for (const x of [-6.7, 6.7]) for (const z of [-3, 0, 3]) (put(still, rod(0.28, 0.12, 40, 0.03), steel, [x, 0.22, z]), put(still, rod(0.15, 0.14, 6, 0.02), black, [x, 0.24, z]));
  fuse(still);
  // current running along the traces
  const spark = lamp(3, 1.3, 0.15);
  const sparks = Array.from({ length: 34 }, (_, i) => {
    const o = put(root, block(0.09, 0.016, 0.03, 0.003), spark);
    const wire = Math.floor(r() * 17) - 8;
    return { o, x: [-1.75, 1.75][i % 2], z: [-1.75, 1.75][i % 4 > 1 ? 1 : 0] + wire * 0.058, at: r(), v: 0.5 + r() };
  });
  let flash = 0;
  return {
    set(q, t, dt) {
      flash *= Math.exp(-dt * 2.5);
      parts.forEach((p, i) => {
        const k = ease(q, 0.02 + i * 0.045, 0.24 + i * 0.045);
        p.g.position.y = 0.16 + (1 - k) * (1 - k) * 7;
        p.g.rotation.y = (1 - k) * 0.9;
        p.face.position.y = (1 - ease(q, 0.2 + i * 0.045, 0.42 + i * 0.045)) * 1.6;
      });
      const on = ease(q, 0.46, 0.72) * (0.9 + 0.1 * Math.sin(t * 3)) + flash;
      hots.forEach(({ c, m }, i) => m.color.setRGB(c[0], c[1], c[2]).multiplyScalar(0.06 + on * (0.8 + 0.3 * Math.sin(t * 2.2 + i * 1.9))));
      sparks.forEach((s) => {
        const u = (s.at + t * s.v) % 1;
        s.o.position.set(s.x - 0.25 + u * 0.5, 0.176, s.z);
        s.o.visible = q > 0.5 && u < Math.min(1, (q - 0.5) * 6);
      });
    },
    tap: () => void (flash = 2.2),
  };
};

/* ---------------- security: a lock that assembles and closes on its chain ---------------- */
const padlock = (root: THREE.Group): Model => {
  const steel = plastic(MINT, undefined, 0.45);
  const body = plastic(WHITE, undefined, 0.7);
  const brass = plastic(MARIGOLD, undefined, 0.4);
  const iron = plastic(BOTTLE, undefined, 0.8);
  const black = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.8 });
  const g = group(root, [0, 1.34, 0]);
  // laminated body: plates that come down one on another
  const plates = Array.from({ length: 9 }, (_, i) => ({ o: put(g, block(2.7 - (i === 0 || i === 8 ? 0.1 : 0), 0.239, 1.15, 0.022), body), y: -1.0 + i * 0.235 }));
  const pins = group(g);
  for (const x of [-1.12, 1.12]) for (const z of [-0.36, 0.36]) put(pins, rod(0.09, 2.2, 24, 0.03), steel, [x, -0.05, z]);
  fuse(pins);
  const cylinder = group(g, [0, -0.1, 0]);
  put(cylinder, rod(0.46, 0.1, 64, 0.03), brass, [0, 0, 0.58], [PI / 2, 0, 0]);
  const plug = group(cylinder);
  put(plug, rod(0.33, 0.12, 48, 0.02), steel, [0, 0, 0.6], [PI / 2, 0, 0]);
  put(plug, block(0.07, 0.36, 0.06, 0.01), black, [0, 0, 0.645]);
  put(plug, rod(0.07, 0.06, 24, 0.01), black, [0, 0.1, 0.645], [PI / 2, 0, 0]);
  const hoop = group(g, [-0.86, 0, 0]);
  put(hoop, new THREE.TorusGeometry(0.86, 0.205, 40, 96, PI), steel, [0.86, 1.55, 0]);
  for (const x of [0, 1.72]) put(hoop, new THREE.CylinderGeometry(0.205, 0.205, 0.75, 48), steel, [x, 1.2, 0]);
  fuse(hoop);
  // the chain it closes
  const links = Array.from({ length: 11 }, (_, k) => {
    const i = k - 5;
    const L = group(root, [i * 0.92, 3.42 - Math.cos(i * 0.32) * 0.12 + Math.abs(i) * 0.05, 0], [i % 2 ? PI / 2 : 0, 0, 0]);
    put(L, new THREE.TorusGeometry(0.42, 0.135, 28, 64), iron, [0, 0, 0], [0, 0, 0], [1.55, 1, 1]);
    return { L, i, x: L.position.x, y: L.position.y };
  });
  let rattle = 0;
  return {
    set(q, t, dt) {
      rattle *= Math.exp(-dt * 3);
      plates.forEach((p, i) => (p.o.position.y = p.y + (1 - ease(q, 0.02 + i * 0.028, 0.2 + i * 0.028)) * (1.2 + i * 0.5)));
      const pin = ease(q, 0.3, 0.44);
      pins.position.y = (1 - pin) * 5;
      pins.visible = pin > 0;
      cylinder.position.z = (1 - ease(q, 0.36, 0.5)) * 4;
      // the chain is drawn through, then the shackle swings over it and drops
      links.forEach(({ L, i, x, y }) => {
        const k = ease(q, 0.4, 0.62);
        L.position.set(x + (1 - k) * (i < 0 || i === 0 ? -9 : 9), y + Math.sin(t * 22 + i) * 0.05 * rattle, 0);
      });
      const shut = ease(q, 0.66, 0.78);
      hoop.position.y = 0.62 * (1 - shut) + Math.sin(t * 30) * 0.03 * rattle;
      hoop.rotation.y = -1.25 * (1 - ease(q, 0.56, 0.7));
      plug.rotation.z = -(PI / 2) * (1 - ease(q, 0.76, 0.88));
      g.rotation.z = Math.sin(t * 19) * 0.03 * rattle;
    },
    tap: () => void (rattle = 1.6),
  };
};

/* ---------------- robotics: the machine's own forearm and hand ---------------- */
const forearm = (root: THREE.Group): Model => {
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.75 });
  const glow = lamp(1, 0.94, 0.84);
  const bot = robotParts({
    armour: plastic(NOIR), trim: plastic(INK), frame: plastic(BOTTLE), steel: plastic(MINT), dark: plastic(BOTTLE), rubber,
    black: new THREE.MeshStandardMaterial({ color: 0x070707, roughness: 0.7 }), glow, eye: glow, core: glow,
  });
  const hand = bot.hand(1).group;
  const fore = bot.forearm(1).group;
  root.add(hand, fore);
  // take the forearm apart into its pieces, each with somewhere to come from
  const bits = fore.children.map((o, i) => ({ o, at: o.position.clone(), out: new THREE.Vector3(Math.cos(i * 2.4), 0.25 * Math.sin(i * 1.7), Math.sin(i * 2.4)).multiplyScalar(1.6 + (i % 3) * 0.7) }));
  let kick = 0;
  let turn = 0;
  return {
    set(q, t, dt) {
      kick *= Math.exp(-dt * 1.6);
      turn += dt * kick;
      const k = ease(q, 0.04, 0.5);
      bits.forEach((b, i) => {
        const e = 1 - ease(k, (i / bits.length) * 0.5, (i / bits.length) * 0.5 + 0.5);
        b.o.position.copy(b.at).addScaledVector(b.out, e);
      });
      fore.position.set(0, 3, 0);
      hand.position.set(0, 2 - (1 - ease(q, 0.4, 0.68)) * 1.5, 0);
      hand.rotation.y = (1 - ease(q, 0.4, 0.72)) * 3.6 + Math.sin(t * 0.8) * 0.12 + turn;
      hand.rotation.x = Math.sin(t * 0.6) * 0.06;
    },
    tap: () => void (kick = 9),
  };
};

/* ---------------- interfaces: a keyboard that also answers to yours ---------------- */
const keyboard = (root: THREE.Group): Model => {
  const cap = new THREE.MeshPhysicalMaterial({ color: 0x141414, roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.5 });
  const hot = new THREE.MeshPhysicalMaterial({ color: 0xd98a10, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  put(root, block(16.6, 0.8, 6.1, 0.16), plastic(WHITE, undefined, 0.2), [0, 0.4, 0]);
  put(root, block(15.9, 0.1, 5.4, 0.02), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9 }), [0, 0.8, 0]);
  const D = [..."1234567890"].map((d) => `Digit${d}`);
  const K = (s: string) => [...s].map((c) => `Key${c}`);
  const rows: [number[], string[]][] = [
    [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2], ["Backquote", ...D, "Minus", "Equal", "Backspace"]],
    [[1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5], ["Tab", ...K("QWERTYUIOP"), "BracketLeft", "BracketRight", "Backslash"]],
    [[1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25], ["CapsLock", ...K("ASDFGHJKL"), "Semicolon", "Quote", "Enter"]],
    [[2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75], ["ShiftLeft", ...K("ZXCVBNM"), "Comma", "Period", "Slash", "ShiftRight"]],
    [[1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25], ["ControlLeft", "MetaLeft", "AltLeft", "Space", "AltRight", "Fn", "ContextMenu", "ControlRight"]],
  ];
  const U = 1.04;
  const keys: { g: THREE.Group; code: string; x: number; z: number; to: number; y: number }[] = [];
  rows.forEach(([row, codes], j) => {
    let x = -7.5;
    row.forEach((w, i) => {
      const g = group(root, [(x + w / 2) * U, 1.12, (j - 2) * U], [0.05 * (2 - j), 0, 0]);
      const m = codes[i] === "Enter" ? hot : cap;
      // a skirt, and a smaller, softer top
      put(g, block(w * U - 0.1, 0.3, U - 0.1, 0.06), m, [0, -0.1, 0]);
      put(g, block(w * U - 0.26, 0.42, U - 0.28, 0.1), m, [0, 0.06, -0.03]);
      fuse(g);
      g.userData.key = keys.length;
      keys.push({ g, code: codes[i], x: g.position.x, z: g.position.z, to: 0, y: 0 });
      x += w;
    });
  });
  return {
    set(q, t, dt) {
      for (const k of keys) {
        // they rain in from the left, then a slow wave keeps passing under them
        const d = (k.x + 8) / 16;
        const into = ease(q, 0.02 + d * 0.34, 0.2 + d * 0.34);
        k.y += (k.to - k.y) * (1 - Math.exp(-dt * 26));
        const wave = Math.max(0, Math.sin(k.x * 0.55 + k.z * 0.4 - t * 2.4) - 0.82) * 0.9 * into;
        k.g.position.y = 1.12 + (1 - into) * (5 + d * 3) - k.y * 0.24 - wave;
        k.g.rotation.z = (1 - into) * 1.1;
      }
    },
    key(code, down) {
      for (const k of keys) if (k.code === code) k.to = down ? 1 : 0;
    },
    tap(hit) {
      let o = hit;
      while (o && o.userData.key === undefined) o = o.parent;
      const k = o && keys[o.userData.key as number];
      if (!k) return;
      k.to = 1;
      window.setTimeout(() => (k.to = 0), 130);
    },
  };
};

export const parts = { chip, padlock, forearm, keyboard };
