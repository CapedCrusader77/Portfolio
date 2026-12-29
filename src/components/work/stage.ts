import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { studioEnvironment } from "../car/studio";
import { models, type Model, type Tag } from "./models";
import { parts } from "./parts";

type V3 = [number, number, number];
type Set = {
  make: (g: THREE.Group) => Model;
  /** camera position and the point it looks at */
  eye: V3;
  aim: V3;
  fov: number;
  /** how wide the subject is, in its own units, so it fits whatever room the words leave */
  wide: number;
  /** how tall it is, for a phone, where it has to fit the top half; most are about 5.6 */
  tall?: number;
  /** camera swing and distance over the length of the scroll */
  swing: [number, number];
  near: [number, number];
  key: V3;
  light: number;
};
const SETS: Record<string, Set> = {
  motionproof: { make: models.motionproof, eye: [2.2, 4.2, 14.5], aim: [0, 3.0, 0], fov: 34, wide: 11.4, swing: [0.1, -0.5], near: [1, 0.86], key: [-5, 9, 6], light: 2.2 },
  offscript: { make: models.offscript, eye: [-7.4, 3.3, 10.4], aim: [-0.2, 1.6, 0], fov: 34, wide: 9.4, swing: [-0.25, 0.32], near: [1.06, 0.92], key: [-5, 9, 6], light: 2 },
  turncoat: { make: models.turncoat, eye: [-1.4, 3.6, 13], aim: [0, 2.25, 0.6], fov: 34, wide: 8.4, swing: [-0.35, 0.22], near: [1.08, 0.94], key: [-5, 9, 6], light: 2.4 },
  bastion: { make: models.bastion, eye: [-3.4, 2.4, 11], aim: [4.0, 2.4, -0.4], fov: 34, wide: 10.4, swing: [0.3, -0.35], near: [1, 0.92], key: [2, 6, 8], light: 1.8 },
  trustgraph: { make: models.trustgraph, eye: [7.6, 4.6, 12], aim: [0.2, 2.95, 0.3], fov: 34, wide: 8.8, swing: [-0.25, 0.4], near: [0.96, 1.12], key: [-5, 9, 6], light: 2.2 },
  chip: { make: parts.chip, eye: [-3.4, 4.6, 7.4], aim: [0, 0.3, 1.2], fov: 32, wide: 7, swing: [-0.55, 0.35], near: [1.3, 0.86], key: [-5, 9, 6], light: 2 },
  padlock: { make: parts.padlock, eye: [-3.2, 2.6, 11], aim: [0, 2.0, 0], fov: 32, wide: 4.9, swing: [-0.7, 0.3], near: [1.25, 0.9], key: [-5, 9, 6], light: 2 },
  forearm: { make: parts.forearm, eye: [-3.0, 2.1, 5.6], aim: [0, 2.05, 0], fov: 30, wide: 2.2, tall: 3.5, swing: [-0.9, 0.5], near: [1.1, 0.8], key: [-5, 9, 6], light: 2.2 },
  keyboard: { make: parts.keyboard, eye: [-3.5, 6.4, 9.5], aim: [1.6, 0.9, 0], fov: 32, wide: 13, swing: [0.35, -0.25], near: [1.15, 0.95], key: [-5, 9, 6], light: 2 },
};

/** what's on screen this frame: a project, how far through it, and the window it shows through (0 to 1, from the top left) */
export type Pane = { i: number; p: number; x0: number; y0: number; x1: number; y1: number; /** seen through a round opening instead: centre and radius in pixels */ iris?: { x: number; y: number; r: number } };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export async function createStage(canvas: HTMLCanvasElement, list: { id: string; paper: string; side: "left" | "right"; /** the picture fades out toward the words */ fade?: boolean }[]) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setScissorTest(true);
  const envs = new Map<string, THREE.WebGLRenderTarget>();
  const trash: { dispose: () => void }[] = [];

  const rooms = list.map(({ id, paper, side, fade }) => {
    const s = SETS[id];
    const scene = new THREE.Scene();
    const color = new THREE.Color(paper);
    const dark = color.r < 0.2;
    if (!envs.has(paper)) envs.set(paper, studioEnvironment(renderer, color));
    scene.background = color;
    scene.environment = envs.get(paper)!.texture;
    scene.environmentIntensity = dark ? 1.15 : 1;
    const body = new THREE.Group();
    scene.add(body);
    const model = s.make(body);
    body.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !m.userData.light) m.castShadow = m.receiveShadow = true;
    });
    const key = new THREE.DirectionalLight(0xffffff, s.light);
    key.position.set(...s.key).multiplyScalar(1.6).add(new THREE.Vector3(...s.aim));
    key.target.position.set(...s.aim);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -8.5, right: 8.5, top: 8.5, bottom: -8.5, near: 0.5, far: 40 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.04;
    key.shadow.radius = 9;
    const rim = new THREE.DirectionalLight(0xffffff, 1.6);
    rim.position.set(6, 5, -8);
    // a lamp in the visitor's hand: it follows the pointer and rakes across the metal
    const hand = new THREE.PointLight(0xfff4e6, dark ? 70 : 34, 16, 1.7);
    scene.add(key, key.target, rim, hand);

    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: { paper: { value: color }, thin: { value: 0 } },
        vertexShader: "varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: "uniform vec3 paper; uniform float thin; varying vec2 q; void main(){ gl_FragColor = vec4(paper, mix(smoothstep(0.45, 0.6, q.x), smoothstep(0.6, 0.49, q.y), thin));\n#include <colorspace_fragment>\n}",
      })
    );
    veil.frustumCulled = false;
    veil.renderOrder = 50;
    if (fade) scene.add(veil);
    trash.push(veil.geometry, veil.material);

    // the floor is the same paper as the wall: only the shadow and a soft reflection tell them apart
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: dark ? 0.62 : 0.3 }));
    shade.rotation.x = -Math.PI / 2;
    shade.receiveShadow = true;
    const mirror = new Reflector(new THREE.PlaneGeometry(60, 60), {
      textureWidth: 1024,
      textureHeight: 640,
      clipBias: 0.002,
      multisample: 0,
      shader: {
        name: "Gloss",
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, k: { value: dark ? 0.62 : 0.4 } },
        vertexShader: "uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `uniform sampler2D tDiffuse; uniform float k; varying vec4 vUv; varying vec3 vW;
          void main(){
            vec2 uv = vUv.xy / vUv.w;
            vec4 q = vec4(0.0); float n = 0.0;
            for (int i = -3; i <= 3; i++) for (int j = -1; j <= 1; j++) {
              float w = 1.0 - abs(float(i)) * 0.2;
              q += texture2D(tDiffuse, uv + vec2(float(j) * 0.0022, float(i) * 0.0045)) * w; n += w;
            }
            q /= n;
            vec3 e = normalize(cameraPosition - vW);
            float f = 0.14 + 0.86 * pow(1.0 - max(e.y, 0.0), 3.0);
            gl_FragColor = vec4(min(q.rgb / max(q.a, 0.001), vec3(4.0)), q.a * f * k * (1.0 - smoothstep(5.0, 13.0, length(vW.xz))));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      },
    });
    (mirror.material as THREE.ShaderMaterial).transparent = true;
    (mirror.material as THREE.ShaderMaterial).depthWrite = false;
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.y = -0.004;
    // the reflection holds only the subject, on nothing
    const draw = mirror.onBeforeRender;
    mirror.onBeforeRender = function (this: THREE.Object3D, ...a: Parameters<typeof draw>) {
      const r = a[0] as THREE.WebGLRenderer;
      const alpha = r.getClearAlpha();
      shade.visible = veil.visible = false;
      scene.background = null;
      r.setClearAlpha(0);
      r.setScissorTest(false);
      draw.apply(this, a);
      r.setScissorTest(true);
      r.setClearAlpha(alpha);
      scene.background = color;
      shade.visible = veil.visible = true;
    };
    scene.add(mirror, shade);
    trash.push(mirror, shade.material);
    return { s, scene, body, model, side, hand, key, veil, cam: new THREE.PerspectiveCamera(s.fov, 1, 0.2, 90), yaw: 0, vel: 0 };
  });

  // a project seen through a round opening is drawn first, kept as a picture, and laid over the one before it
  let kept = new THREE.FramebufferTexture(1, 1);
  const hole = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { pic: { value: kept }, size: { value: new THREE.Vector2() }, at: { value: new THREE.Vector2() }, r: { value: 0 }, one: { value: 1 }, ring: { value: 1 } },
    vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `uniform sampler2D pic; uniform vec2 size, at; uniform float r, one, ring;
      void main(){
        vec2 p = gl_FragCoord.xy - at; float d = length(p);
        // it comes toward you a little as it opens
        vec3 c = texture2D(pic, (at + p * (1.0 - 0.14 * ring)) / size).rgb;
        float line = (1.0 - smoothstep(1.0 * one, 2.2 * one, abs(d - r))) * ring;
        c = mix(c, vec3(0.94, 0.64, 0.1), line);
        gl_FragColor = vec4(c, 1.0 - smoothstep(r + 1.2 * one, r + 2.4 * one, d));
      }`,
  });
  const lid = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), hole);
  lid.frustumCulled = false;
  const over = new THREE.Scene().add(lid);
  const eyeless = new THREE.Camera();
  trash.push(hole, lid.geometry);

  let w = 1;
  let h = 1;
  const resize = () => {
    w = canvas.clientWidth || 1;
    h = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 900 ? 1.75 : 1.5));
    renderer.setSize(w, h, false);
    kept.dispose();
    kept = new THREE.FramebufferTexture(canvas.width, canvas.height);
    hole.uniforms.pic.value = kept;
    hole.uniforms.size.value.set(canvas.width, canvas.height);
  };
  resize();

  const aim = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const across = new THREE.Vector3();
  const up = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  const place = (r: (typeof rooms)[number], p: number, px: number, py: number) => {
    const { s, cam } = r;
    const narrow = w < 900;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    aim.set(...s.aim);
    eye.set(...s.eye).sub(aim);
    const half = Math.tan((s.fov * Math.PI) / 360);
    // room for the subject: the half of the screen the words don't use, or the top half of a phone
    const fit = Math.max(eye.length(), s.wide / ((narrow ? 0.98 : 0.56) * 2 * half * cam.aspect), narrow ? (s.tall ?? 5.6) / (0.44 * 2 * half) : 0);
    const e = p * p * (3 - 2 * p);
    const d = fit * (s.near[0] + (s.near[1] - s.near[0]) * e);
    const yaw = s.swing[0] + (s.swing[1] - s.swing[0]) * e + r.yaw + px * 0.1;
    eye.setLength(d).applyAxisAngle(Y, -yaw);
    eye.y = Math.max(0.6, eye.y + py * -0.7);
    cam.position.copy(aim).add(eye);
    cam.lookAt(aim);
    cam.updateMatrixWorld();
    // then slide the whole camera, so the subject sits beside the words
    across.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(narrow ? 0 : 2 * half * d * cam.aspect * (r.side === "left" ? 0.215 : -0.215));
    up.setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(narrow ? -2 * half * d * 0.215 : 0);
    cam.position.add(across).add(up);
    cam.position.y = Math.max(0.35, cam.position.y);
    cam.updateMatrixWorld();
  };

  // build every shader off the main thread, one project at a time, before anything is shown
  for (const r of rooms) {
    place(r, 0, 0, 0);
    r.model.set(0.3, 0, 0);
    await renderer.compileAsync(r.scene, r.cam);
  }

  const ray = new THREE.Raycaster();
  const at = new THREE.Vector2();
  const point = (i: number, x: number, y: number) => {
    at.set((x / w) * 2 - 1, 1 - (y / h) * 2);
    ray.setFromCamera(at, rooms[i].cam);
    return ray.intersectObject(rooms[i].body, true).find((h) => h.object.visible)?.object ?? null;
  };
  const pointer = { x: 0, y: 0 };
  const soft = { x: 0, y: 0 };
  const nameOf = (i: number, o: THREE.Object3D | null): Tag | null => {
    for (let q = o; q; q = q.parent) if (q.userData.tag) return q.userData.tag as Tag;
    return (o && rooms[i].model.tag?.(o)) ?? null;
  };
  return {
    resize,
    pointer,
    spin(i: number, v: number) {
      rooms[i].yaw = clamp(rooms[i].yaw + v, -1.5, 1.5);
      rooms[i].vel = v;
    },
    /** whether there's a part under the pointer, and what it's called */
    over(i: number, x: number, y: number) {
      const o = point(i, x, y);
      return { part: !!o, tag: nameOf(i, o) };
    },
    key: (i: number, code: string, down: boolean) => rooms[i].model.key?.(code, down),
    act: (i: number, name: string, v: number) => rooms[i].model.act?.(name, v),
    read: (i: number) => rooms[i].model.read?.() ?? "",
    tap: (i: number, x: number, y: number) => rooms[i].model.tap(point(i, x, y)),
    draw(panes: Pane[], t: number, dt: number, held: boolean) {
      const e = 1 - Math.exp(-dt * 7);
      soft.x += (pointer.x - soft.x) * e;
      soft.y += (pointer.y - soft.y) * e;
      const one = canvas.width / w;
      // the round ones go first, because each has to be copied off the canvas before the rest is drawn
      for (const v of [...panes].sort((a, b) => +!!b.iris - +!!a.iris)) {
        const r = rooms[v.i];
        if (!held) {
          r.yaw = clamp(r.yaw + r.vel, -1.5, 1.5);
          r.vel *= Math.exp(-dt * 4);
          r.yaw *= Math.exp(-dt * 0.35);
        }
        r.model.set(v.p, t, dt);
        r.veil.material.uniforms.thin.value = w < 900 ? 1 : 0;
        place(r, v.p, soft.x, soft.y);
        // out along the pointer's line of sight, a little in front of the subject
        up.set(soft.x, -soft.y, 0.5).unproject(r.cam).sub(r.cam.position).normalize();
        r.hand.position.copy(r.cam.position).addScaledVector(up, r.cam.position.distanceTo(r.key.target.position) * 0.72);
        renderer.setScissor(v.x0 * w, (1 - v.y1) * h, (v.x1 - v.x0) * w, (v.y1 - v.y0) * h);
        renderer.render(r.scene, r.cam);
        if (v.iris) renderer.copyFramebufferToTexture(kept);
      }
      const round = panes.find((v) => v.iris)?.iris;
      if (round) {
        hole.uniforms.at.value.set(round.x * one, (h - round.y) * one);
        hole.uniforms.r.value = round.r * one;
        hole.uniforms.one.value = one;
        hole.uniforms.ring.value = clamp(1.25 - round.r / Math.hypot(w, h) / 0.72, 0, 1);
        renderer.setScissor(0, 0, w, h);
        renderer.autoClear = false;
        renderer.render(over, eyeless);
        renderer.autoClear = true;
      }
    },
    dispose() {
      trash.forEach((d) => d.dispose());
      kept.dispose();
      rooms.forEach((r) =>
        r.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
        })
      );
      envs.forEach((e) => e.dispose());
      renderer.dispose();
    },
  };
}
export type Stage = Awaited<ReturnType<typeof createStage>>;
