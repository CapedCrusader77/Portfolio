import * as THREE from "three";
import { block, rng, rod } from "../mech/kit";
import { robotParts } from "../mech/robot";
import { BOTTLE, INK, MARIGOLD, MINT, NOIR, WHITE, lamp, plastic } from "./finish";
import { ease, fuse, group, put, type Model } from "./models";

/* The four things in the stack section. Each builds itself as the page scrolls, then acts out whichever tool is open. */
const PI = Math.PI;
/** how much of the scroll the building takes; the rest belongs to the tools */
const BUILT = 0.4;
/** one weight per tool: the open one eases up to 1, the others down to 0 */
const chooser = (n: number) => {
  const on = Array.from({ length: n }, (_, i) => (i ? 0 : 1));
  let now = 0;
  let since = 0;
  return {
    on,
    pick: (k: number) => ((now = k), (since = 0)),
    /** also counts the seconds since the last change */
    step(dt: number) {
      since += dt;
      for (let i = 0; i < n; i++) on[i] += ((i === now ? 1 : 0) - on[i]) * (1 - Math.exp(-dt * 5));
      return since;
    },
    get now() {
      return now;
    },
  };
};
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** light, not a thing: no shadow, and a pointer goes straight through */
const ghost = <T extends THREE.Object3D>(o: T) => {
  o.userData.light = true;
  o.raycast = () => {};
  return o;
};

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
  // tools: six agents working in turn; one model answering; a distribution standing up out of the die
  const tool = chooser(3);
  const glows = parts.map((p) => {
    const m = new THREE.MeshBasicMaterial({ color: 0x000000, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    ghost(put(p.face, new THREE.PlaneGeometry(1.52, 1.52).rotateX(-PI / 2), m, [0, 0.232, 0]));
    return m;
  });
  const SIDE = 13;
  const bars = ghost(new THREE.InstancedMesh(block(0.092, 1, 0.092, 0.01), lamp(1, 1, 1), SIDE * SIDE));
  parts[4].g.add(bars);
  const M = new THREE.Matrix4();
  const C = new THREE.Color();
  return {
    act: (_name, k) => tool.pick(k),
    set(q0, t, dt) {
      const q = Math.min(1, q0 / BUILT);
      tool.step(dt);
      const [agents, one, sums] = tool.on;
      flash *= Math.exp(-dt * 2.5);
      parts.forEach((p, i) => {
        const k = ease(q, 0.02 + i * 0.045, 0.24 + i * 0.045);
        p.g.position.y = 0.16 + (1 - k) * (1 - k) * 7;
        p.g.rotation.y = (1 - k) * 0.9;
        p.face.position.y = (1 - ease(q, 0.2 + i * 0.045, 0.42 + i * 0.045)) * 1.6;
      });
      const on = ease(q, 0.46, 0.72) * (0.9 + 0.1 * Math.sin(t * 3)) + flash;
      // the turn passes round the six: plan, evidence, ownership, dependencies, risk, brief
      const ORDER = [0, 1, 2, 5, 4, 3];
      const at = (t * 1.5) % 6;
      glows.forEach((m, i) => {
        const d = Math.abs(((at - ORDER.indexOf(i) + 9) % 6) - 3);
        const k = on * agents * (0.12 + 1.1 * Math.exp(-d * d * 1.6));
        m.color.setRGB(0.95 * k, 0.4 * k, 0.03 * k);
      });
      hots.forEach(({ c, m }, i) => m.color.setRGB(c[0], c[1], c[2]).multiplyScalar(0.06 + on * (0.12 * agents + one + 0.35 * sums) * (0.8 + 0.3 * Math.sin(t * 2.2 + i * 1.9))));
      bars.visible = sums * on > 0.01;
      if (bars.visible)
        for (let i = 0; i < SIDE * SIDE; i++) {
          const [x, z] = [(i % SIDE) - (SIDE - 1) / 2, Math.floor(i / SIDE) - (SIDE - 1) / 2];
          // a bell curve whose spread keeps being re-estimated
          const v = 7 + 3.4 * Math.sin(t * 0.8);
          const h = (0.03 + 1.25 * Math.exp(-(x * x + z * z) / v) * (0.86 + 0.14 * Math.sin(i * 7.3 + t * 2))) * sums * on;
          bars.setMatrixAt(i, M.makeScale(1, h, 1).setPosition(x * 0.112, 0.235 + h / 2, z * 0.112));
          bars.setColorAt(i, C.setRGB(0.55 + 1.3 * h, 0.17 + 0.72 * h, 0.01 + 0.2 * h * h));
        }
      bars.instanceMatrix.needsUpdate = true;
      if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
      sparks.forEach((s) => {
        const u = (s.at + t * s.v) % 1;
        s.o.position.set(s.x - 0.25 + u * 0.5, 0.176, s.z);
        s.o.visible = q > 0.5 && u < Math.min(1, (q - 0.5) * 6) && sums < 0.6;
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
  // tools: a sandbox round it; a check read down it; layers kept apart; attacks bouncing off; one clean turn of the key
  const tool = chooser(5);
  const box = group(root, [0, 1.95, 0]);
  const wire = lamp(1.5, 0.66, 0.06);
  const [bx, by, bz] = [1.95, 1.95, 1.15];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    put(box, new THREE.BoxGeometry(bx * 2, 0.022, 0.022), wire, [0, by * a, bz * b]);
    put(box, new THREE.BoxGeometry(0.022, by * 2, 0.022), wire, [bx * a, 0, bz * b]);
    put(box, new THREE.BoxGeometry(0.022, 0.022, bz * 2), wire, [bx * a, by * b, 0]);
  }
  box.traverse(ghost);
  const beam = ghost(put(root, new THREE.BoxGeometry(3.4, 0.025, 0.025), lamp(2.6, 2.4, 2.1), [0, 1, 0.75]));
  const wash = new THREE.PointLight(0xffe2b8, 0, 4, 1.5);
  root.add(wash);
  const DARTS = 26;
  const darts = ghost(new THREE.InstancedMesh(rod(0.036, 0.44, 10, 0.01), lamp(2.2, 0.9, 0.08), DARTS));
  root.add(darts);
  const dice = rng(41);
  const shots = Array.from({ length: DARTS }, () => ({ x: (dice() - 0.5) * 2.3, y: 0.45 + dice() * 1.9, a: (dice() - 0.5) * 2.2, b: (dice() - 0.4) * 1.4, at: dice(), v: 0.55 + dice() * 0.35 }));
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const from = new THREE.Vector3();
  const go = new THREE.Vector3();
  const size = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  return {
    act: (_name, k) => tool.pick(k),
    set(q0, t, dt) {
      const q = Math.min(1, q0 / BUILT);
      const since = tool.step(dt);
      const done = ease(q, 0.9, 1);
      const [safe, read, layers, attack, commit] = tool.on.map((x) => x * done);
      box.visible = safe > 0.01;
      box.scale.setScalar(0.001 + safe * (1 + 0.012 * Math.sin(t * 2)));
      const sweep = (t * 0.42) % 1;
      beam.visible = read > 0.02;
      beam.position.y = 2.75 - sweep * 2.6;
      beam.scale.x = Math.max(0.001, read * Math.min(1, Math.sin(sweep * PI) * 4));
      wash.position.set(0, beam.position.y, 1.7);
      wash.intensity = 9 * read * Math.sin(sweep * PI);
      darts.visible = attack > 0.02;
      if (darts.visible) {
        shots.forEach((s, i) => {
          const u = (s.at + t * s.v) % 1;
          // in fast and straight, off the face, away and gone
          const hit = 0.5;
          if (u < hit) {
            const k = 1 - u / hit;
            from.set(s.x + s.a * k * 2.2, s.y + s.b * k * 1.6, 0.72 + k * 5);
            go.set(-s.a * 2.2, -s.b * 1.6, -5);
          } else {
            const k = (u - hit) / (1 - hit);
            from.set(s.x - s.a * k * 1.3, s.y - s.b * k + k * 0.9 - k * k * 2.4, 0.72 + k * 2.4);
            go.set(-s.a * 1.3, -s.b + 0.9 - k * 4.8, 2.4);
          }
          const big = attack * (u < hit ? 1 : 1 - (u - hit) / (1 - hit));
          if (u >= hit && u - s.v * dt < hit) rattle = Math.min(0.9, rattle + 0.22 * attack);
          darts.setMatrixAt(i, M.compose(from, Q.setFromUnitVectors(UP, go.normalize()), size.setScalar(Math.max(0.001, big))));
        });
        darts.instanceMatrix.needsUpdate = true;
      }
      rattle *= Math.exp(-dt * 3);
      plates.forEach((p, i) => (p.o.position.y = p.y + (1 - ease(q, 0.02 + i * 0.028, 0.2 + i * 0.028)) * (1.2 + i * 0.5) + layers * (i - 4) * (0.075 + 0.02 * Math.sin(t * 1.6 + i * 0.5))));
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
      // committing: unlocked, lifted, dropped, locked
      const c = commit * (tool.now === 4 ? 1 : 0) * clamp01(1 - Math.abs(((since * 0.36) % 1) * 2 - 1) * 1.6);
      hoop.position.y += c * 0.3;
      plug.rotation.z = -(PI / 2) * (1 - ease(q, 0.76, 0.88)) - (PI / 2) * Math.min(1, c * 2);
      g.rotation.z = Math.sin(t * 19) * 0.03 * rattle;
    },
    tap: () => void (rattle = 1.6),
  };
};

/* ---------------- robotics: the machine's own forearm and hand ---------------- */
const forearm = (root: THREE.Group): Model => {
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.75 });
  const glow = lamp(1, 0.94, 0.84);
  const steel = plastic(MINT);
  const dark = plastic(BOTTLE);
  const trim = plastic(INK);
  const bot = robotParts({
    armour: plastic(NOIR), trim, frame: plastic(BOTTLE), steel, dark, rubber,
    black: new THREE.MeshStandardMaterial({ color: 0x070707, roughness: 0.7 }), glow, eye: glow, core: glow,
  });
  const hand = bot.hand(1, true).group;
  const fore = bot.forearm(1).group;
  root.add(hand, fore);
  // fingers on real joints: each link hangs from the one before it
  const finger = (base: [number, number, number], lens: number[], w: number, twist = 0) => {
    let on: THREE.Object3D = group(hand, base, [0, twist, 0]);
    return lens.map((l, i) => {
      const j = group(on, [0, i ? -lens[i - 1] : 0, 0]);
      const k = 1 - i * 0.1;
      const link = group(j);
      put(link, rod(w * 0.56, w * 1.08, 14, 0.008), steel, [0, 0, 0], [PI / 2, 0, 0]);
      put(link, block(w * 1.02 * k, l * 0.82, w * 0.92 * k, 0.014), dark, [0, -l / 2, 0]);
      put(link, block(w * 0.36, l * 0.66, w * 0.96 * k, 0.012), i ? steel : trim, [w * 0.48 * k, -l / 2, 0]);
      fuse(link);
      on = j;
      return j;
    });
  };
  const digits = [...[-0.155, -0.052, 0.052, 0.155].map((z, i) => finger([0.03, -0.43, z], [0.17 + (i === 1 || i === 2 ? 0.02 : 0), 0.13, 0.11], 0.088)), finger([-0.05, -0.16, 0.2], [0.15, 0.13], 0.092, -0.95)];
  const curl = digits.map(() => 0.4);
  // tools: pointing the way; a scan running up and down it; one random grasp after another
  const tool = chooser(3);
  const dice = rng(19);
  let tries = digits.map(() => 0.4);
  let wait = 0;
  const halo = ghost(put(root, new THREE.TorusGeometry(0.62, 0.008, 8, 120).rotateX(PI / 2), lamp(2.4, 1.0, 0.1), [0, 2, 0]));
  const scan = new THREE.PointLight(0xffb050, 0, 2.6, 1.6);
  root.add(scan);
  // take the forearm apart into its pieces, each with somewhere to come from
  const bits = fore.children.map((o, i) => ({ o, at: o.position.clone(), out: new THREE.Vector3(Math.cos(i * 2.4), 0.25 * Math.sin(i * 1.7), Math.sin(i * 2.4)).multiplyScalar(1.6 + (i % 3) * 0.7) }));
  let kick = 0;
  let turn = 0;
  return {
    act: (_name, k) => tool.pick(k),
    set(q0, t, dt) {
      const q = Math.min(1, q0 / BUILT);
      tool.step(dt);
      const [point, sense, sim] = tool.on;
      kick *= Math.exp(-dt * 1.6);
      turn += dt * kick;
      const k = ease(q, 0.04, 0.6);
      bits.forEach((b, i) => {
        const e = 1 - ease(k, (i / bits.length) * 0.5, (i / bits.length) * 0.5 + 0.5);
        b.o.position.copy(b.at).addScaledVector(b.out, e);
      });
      wait -= dt;
      if (wait < 0) {
        wait = 0.55;
        tries = tries.map(() => dice());
      }
      const steer = Math.sin(t * 0.9) * 0.5 + Math.sin(t * 0.37) * 0.35;
      digits.forEach((d, i) => {
        const flow = 0.16 + 0.12 * Math.sin(t * 1.5 - i * 0.6);
        // how closed each finger is, 0 open to 1 shut
        const want = point * (i === 3 ? 0.02 : i === 4 ? 0.75 : 0.95) + sense * flow + sim * tries[i];
        curl[i] += (want - curl[i]) * (1 - Math.exp(-dt * 7));
        const c = curl[i];
        const bend = i === 4 ? [0.2 + 0.6 * c, 0.15 + 0.8 * c] : [0.05 + 1.25 * c, 0.1 + 1.45 * c, 0.06 + 0.95 * c];
        d.forEach((j, n) => (j.rotation.z = -bend[n]));
      });
      const high = 0.5 - 0.5 * Math.cos(t * 1.1);
      halo.visible = sense * k > 0.02;
      halo.position.y = 1.05 + high * 1.9;
      halo.scale.setScalar(Math.max(0.001, sense * k));
      scan.position.set(0.5, halo.position.y, 0.5);
      scan.intensity = 5 * sense * k;
      fore.position.set(0, 3, 0);
      hand.position.set(0, 2 - (1 - ease(q, 0.5, 0.85)) * 1.5, 0);
      hand.rotation.y = (1 - ease(q, 0.5, 0.9)) * 3.6 + Math.sin(t * 0.8) * 0.12 * (1 - point) + steer * point + turn;
      hand.rotation.x = Math.sin(t * 0.6) * 0.06 + point * 0.16 * Math.sin(t * 0.7);
      hand.rotation.z = -0.1 * point;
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
  // tools: it types the name of whichever one is open, over and over
  const WORDS = ["REACT", "RECHARTS", "WEBGL"];
  const caps = keys.map((k) => k.g.children[0] as THREE.Mesh);
  let word = 0;
  let clock = 0;
  return {
    act: (_name, k) => ((word = k), (clock = -0.3)),
    set(q0, t, dt) {
      const q = Math.min(1, q0 / BUILT);
      clock += dt;
      const beat = clock / 0.19;
      const letter = WORDS[word][Math.floor(beat)];
      if (beat > WORDS[word].length + 7) clock = 0;
      const press = q > 0.95 && beat >= 0 && letter && beat % 1 < 0.62 ? `Key${letter}` : "";
      keys.forEach((k, i) => (caps[i].material = k.code === "Enter" || k.y > 0.3 ? hot : cap));
      for (const k of keys) {
        // they rain in from the left, then a slow wave keeps passing under them
        const d = (k.x + 8) / 16;
        const into = ease(q, 0.02 + d * 0.34, 0.2 + d * 0.34);
        k.y += (Math.max(k.to, k.code === press ? 1 : 0) - k.y) * (1 - Math.exp(-dt * 26));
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
