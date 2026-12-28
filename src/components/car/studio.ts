import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

/* ================================================================== *
 *  The set: a dark photo studio with a damp concrete floor
 * ================================================================== */

/**
 * What the paint sees. Car bodies are photographed under a few large, soft-edged light sources with
 * darkness in between; the dark is what gives the highlights their shape.
 */
export function studioEnvironment(renderer: THREE.WebGLRenderer, backdrop?: THREE.Color) {
  const room = new THREE.Scene();
  const soft = (stops: [number, number][], vertical: boolean) => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const l = vertical ? g.createLinearGradient(0, 0, 0, 128) : g.createLinearGradient(0, 0, 128, 0);
    stops.forEach(([t, v]) => l.addColorStop(t, `rgb(${v * 255},${v * 255},${v * 255})`));
    g.fillStyle = l;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  };
  const light = (v: number, r = 1, g = 1, b = 1, map: THREE.Texture | null = null) => new THREE.MeshBasicMaterial({ color: new THREE.Color(v * r, v * g, v * b), side: THREE.DoubleSide, map });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(...p);
    o.rotation.set(...r);
    room.add(o);
  };
  // on a coloured backdrop the metal picks that colour up
  const b = backdrop;
  add(new THREE.SphereGeometry(30, 24, 12), b ? light(0.3, b.r, b.g, b.b) : light(0.02, 1, 0.95, 0.9), [0, 0, 0]);
  // overhead light. Over the car it's three separate strips with darkness between them: black paint has no colour of
  // its own to show, so it needs edges to reflect. Pictures on a backdrop keep one broad softbox
  add(new THREE.PlaneGeometry(5, 13), light(2.6, 1, 0.97, 0.93, soft(backdrop ? [[0, 0], [0.22, 0.75], [0.5, 1], [0.78, 0.75], [1, 0]] : [[0, 0], [0.16, 0.5], [0.24, 0.5], [0.3, 0.02], [0.42, 0.02], [0.47, 1], [0.53, 1], [0.58, 0.02], [0.7, 0.02], [0.76, 0.5], [0.84, 0.5], [1, 0]], false)), [0, 9, 0], [Math.PI / 2, 0, 0]);
  // two long tubes running nose to tail: these draw the thin lines that trace the shoulders
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.3, 0.12, 17), light(26, 1, 0.98, 0.95), [4.4 * s, 5.4, 0]);
  // a low tube down each side: the bright line that picks out the shoulder crease and the scallop in the door
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.1, 0.16, 15), light(15, 1, 0.98, 0.95), [8.2 * s, 2.05, 0]);
  // side walls: light above, dark below, so the flanks get a horizon
  const wall = soft([[0, 0], [0.12, 0.9], [0.45, 1], [0.72, 0.28], [0.86, 0.02], [1, 0]], true);
  for (const s of [-1, 1]) add(new THREE.PlaneGeometry(20, 6), light(1.0, 1, 0.96, 0.92, wall), [12 * s, 3.1, 0], [0, (-Math.PI / 2) * s, 0]);
  add(new THREE.PlaneGeometry(9, 1.2), light(4.2, 1, 0.97, 0.92, soft([[0, 0], [0.3, 1], [0.7, 1], [1, 0]], true)), [0, 2.4, 13], [0, Math.PI, 0]);
  // the lit wall behind, for the edge of the tail and the robot's back
  add(new THREE.PlaneGeometry(15, 1.5), light(3.4, 1, 0.98, 0.95), [0, 3.4, -13]);
  add(new THREE.PlaneGeometry(60, 60), b ? light(0.3, b.r, b.g, b.b) : light(0.014, 1, 0.95, 0.9), [0, -0.4, 0], [-Math.PI / 2, 0, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(room, 0.012, 0.1, 100, { size: 512 });
  room.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (m.material as THREE.MeshBasicMaterial).map?.dispose();
    (m.material as THREE.Material).dispose();
  });
  pmrem.dispose();
  return rt;
}

/**
 * Damp concrete. The reflection is real (the scene drawn again from below) but the floor treats it like a
 * floor: sharp in the puddles, smeared where it's only damp, gone where it's dry. The headlights and the
 * overhead light actually land on it.
 */
export function wetFloor(noise: THREE.Texture) {
  const floor = new Reflector(new THREE.CircleGeometry(40, 72), {
    textureWidth: 1024,
    textureHeight: 1024,
    clipBias: 0.003,
    shader: {
      name: "WetFloor",
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        noise: { value: null },
        yaw: { value: 0 },
        beam: { value: 1 },
        pool: { value: new THREE.Color(1, 0.94, 0.88) },
        back: { value: new THREE.Color(0x070707) },
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vUv;
        varying vec3 vW;
        void main() {
          vUv = textureMatrix * vec4(position, 1.0);
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D noise;
        uniform float yaw;
        uniform float beam;
        uniform vec3 pool;
        uniform vec3 back;
        varying vec4 vUv;
        varying vec3 vW;
        void main() {
          vec2 p = vW.xz;
          float r = length(p);
          vec4 n1 = texture2D(noise, p * 0.085 + 0.13);
          vec4 n2 = texture2D(noise, p * 0.31);
          vec4 n3 = texture2D(noise, p * 1.35);
          // puddles sit in the low spots
          float wet = smoothstep(0.47, 0.62, n1.g * 0.72 + n2.g * 0.28);
          vec3 eye = normalize(cameraPosition - vW);
          float fres = 0.05 + 0.95 * pow(1.0 - clamp(eye.y, 0.0, 1.0), 4.2);

          vec2 uv = vUv.xy / vUv.w;
          vec2 rough = (vec2(n3.r, n2.r) - 0.5) * mix(0.03, 0.0035, wet);
          float spread = mix(0.02, 0.0016, wet);
          vec3 refl = vec3(0.0);
          float tot = 0.0;
          // rough floors smear reflections mostly toward the viewer, hence the tall kernel
          for (int i = -3; i <= 3; i++) {
            float w = 1.0 - abs(float(i)) * 0.22;
            float o = float(i) + (n3.g - 0.5) * 0.9;
            refl += texture2D(tDiffuse, uv + rough + vec2(o * spread * 0.22, o * spread)).rgb * w;
            tot += w;
          }
          refl = min(refl / tot, vec3(1.6));

          float grain = 0.55 + n3.r * 0.55 + (n2.r - 0.5) * 0.5;
          vec3 concrete = vec3(0.030, 0.028, 0.026) * grain * mix(1.0, 0.42, wet);
          // expansion joints, cast into the slab
          vec2 j = abs(fract(p / 5.2 + vec2(0.5, 0.31)) - 0.5) * 5.2;
          float joint = smoothstep(0.012, 0.03, min(j.x, j.y));
          concrete *= mix(0.35, 1.0, joint);

          float s = sin(yaw), c = cos(yaw);
          vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
          float ahead = max(q.y - 2.1, 0.0);
          float width = 0.26 + ahead * 0.3;
          float b = exp(-pow((q.x - 0.62 - ahead * 0.05) / width, 2.0)) + exp(-pow((q.x + 0.62 + ahead * 0.05) / width, 2.0));
          b *= smoothstep(0.0, 1.1, ahead) * exp(-ahead * 0.42) * beam;
          float red = exp(-pow(q.x / 0.95, 2.0)) * smoothstep(2.0, 2.6, -q.y) * exp(-max(-q.y - 2.3, 0.0) * 1.9) * beam;

          vec3 lit = pool * (0.35 + 2.6 * exp(-r * r / 15.0)) + vec3(1.0, 0.95, 0.88) * b * 16.0 + vec3(1.0, 0.07, 0.03) * red * 3.2;
          vec3 col = concrete * lit + refl * fres * mix(0.34, 0.95, wet) * mix(0.6, 1.0, joint);
          col = mix(col, back, smoothstep(7.0, 21.0, r));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  const u = (floor.material as THREE.ShaderMaterial).uniforms;
  u.noise.value = noise;
  floor.rotation.x = -Math.PI / 2;
  return { floor, u };
}
