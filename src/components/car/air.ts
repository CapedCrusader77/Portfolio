import * as THREE from "three";

/*
 * The wind tunnel: streams of light that run over the car from nose to tail. The car is drawn once from straight
 * above, height only, and every stream reads that picture to know where the bodywork is and rides just over it.
 */
const SEG = 150;
const HALF_X = 1.6;
const HALF_Z = 4;

const FLOW = /* glsl */ `
  uniform sampler2D body; uniform float t, calm; uniform vec3 eye, ray;
  float top(vec2 p){ vec2 q = vec2(p.x / ${(HALF_X * 2).toFixed(1)}, p.y / ${(HALF_Z * 2).toFixed(1)}) + 0.5; return q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 ? 0.0 : texture2D(body, q).r; }
  /** where a stream is: x and y it came in at, z along the car */
  vec3 flow(vec2 from, float z, float seed){
    // the air feels the car coming, so it starts to lift ahead of it and settles after
    float h = top(vec2(from.x, z));
    float over = h + (0.05 + from.y * 0.22) * smoothstep(0.0, 0.25, h);
    float d = from.y - over;
    float y = 0.5 * (from.y + over + sqrt(d * d + 0.012));
    float near = exp(-z * z / 6.5);
    float x = from.x * (1.0 + 0.1 * near * smoothstep(0.7, 1.1, abs(from.x)));
    // clean over the body, loose behind the tail
    float wake = smoothstep(-1.9, -5.5, z) * calm;
    x += wake * 0.16 * sin(z * 1.5 + t * 1.8 + seed * 40.0) * (0.3 + seed);
    y += wake * 0.13 * sin(z * 1.2 + t * 1.5 + seed * 23.0) + 0.012 * sin(z * 3.0 + t * 1.4 + seed * 9.0);
    return vec3(x, max(y, 0.03), z);
  }
`;

export type Palette = [THREE.Color, THREE.Color, THREE.Color];

export function airflow(renderer: THREE.WebGLRenderer, car: THREE.Object3D, small: boolean) {
  const N = small ? 80 : 140;
  /* ---- the car's height, seen from above ---- */
  const [W, H] = [64, 256];
  const CEIL = 1.32; // the robot folded up inside has parts parked higher than the roof; they don't count
  const shot = new THREE.WebGLRenderTarget(W, H);
  const look = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: "varying float y; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); y = w.y; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: "varying float y; void main(){ gl_FragColor = vec4(y / 1.6, 0.0, 0.0, 1.0); }",
  });
  const cam = new THREE.OrthographicCamera(-HALF_X, HALF_X, HALF_Z, -HALF_Z, 0, 3);
  cam.position.set(0, CEIL, 0);
  // z runs up the picture
  cam.up.set(0, 0, 1);
  cam.lookAt(0, 0, 0);
  // looking down with z up the picture, x comes out mirrored
  [cam.left, cam.right] = [HALF_X, -HALF_X];
  cam.updateProjectionMatrix();
  const room = new THREE.Scene();
  room.overrideMaterial = look;
  const home = car.parent;
  const colour = new THREE.Color();
  renderer.getClearColor(colour);
  const alpha = renderer.getClearAlpha();
  room.add(car);
  renderer.setRenderTarget(shot);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  renderer.render(room, cam);
  const seen = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(shot, 0, 0, W, H, seen);
  renderer.setRenderTarget(null);
  shot.dispose();
  renderer.setClearColor(colour, alpha);
  home?.add(car);
  look.dispose();
  // air doesn't follow every shut line: spread the height forward and back, then smooth it both ways
  let high = Float32Array.from({ length: W * H }, (_, i) => (seen[i * 4] / 255) * 1.6);
  const pass = (reach: number, step: number, fn: (get: (o: number) => number) => number) => {
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const line = step === 1 ? x : y;
        const end = step === 1 ? W : H;
        out[y * W + x] = fn((o) => (Math.abs(o) > reach || line + o < 0 || line + o >= end ? 0 : high[y * W + x + o * step]));
      }
    high = out;
  };
  pass(26, W, (get) => {
    let m = 0;
    for (let o = -26; o <= 26; o++) m = Math.max(m, get(o) * Math.exp((-o * o) / 420));
    return m;
  });
  const soften = (reach: number, step: number) =>
    pass(reach, step, (get) => {
      let sum = 0;
      let all = 0;
      for (let o = -reach; o <= reach; o++) {
        const w = Math.exp((-o * o * 4) / (reach * reach));
        sum += get(o) * w;
        all += w;
      }
      return sum / all;
    });
  soften(14, W);
  soften(4, 1);
  soften(10, W);
  const map = new THREE.DataTexture(Uint16Array.from(high, (v) => THREE.DataUtils.toHalfFloat(v)), W, H, THREE.RedFormat, THREE.HalfFloatType);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  /* ---- the streams ---- */
  const geo = new THREE.InstancedBufferGeometry();
  const at = new Float32Array((SEG + 1) * 2 * 3);
  const index: number[] = [];
  for (let i = 0; i <= SEG; i++) {
    at.set([i / SEG, -1, 0, i / SEG, 1, 0], i * 6);
    if (i < SEG) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  geo.setIndex(index);
  geo.setAttribute("position", new THREE.BufferAttribute(at, 3));
  const from = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const r = (k: number) => {
      const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    // most of them skim the bodywork, some pass down the sides, a few go high
    const kind = i % 10;
    const x = kind < 7 ? -0.98 + (1.96 * ((i * 0.618) % 1)) : (kind % 2 ? -1 : 1) * (1.05 + r(1) * 0.75);
    const y = kind < 6 ? 0.12 + r(2) * 0.4 : kind < 7 ? 1.0 + r(2) * 0.7 : 0.1 + r(2) * 1.0;
    from.set([x, y, r(3), r(4)], i * 4);
  }
  geo.setAttribute("from", new THREE.InstancedBufferAttribute(from, 4));
  geo.instanceCount = N;
  const u = {
    body: { value: map },
    t: { value: 0 },
    run: { value: 0 },
    calm: { value: 1 },
    eye: { value: new THREE.Vector3() },
    ray: { value: new THREE.Vector3(0, 0, -1) },
    push: { value: 0 },
    size: { value: new THREE.Vector2(1, 1) },
    amount: { value: 1 },
    wide: { value: small ? 1.5 : 1.8 },
    c0: { value: new THREE.Color() },
    c1: { value: new THREE.Color() },
    c2: { value: new THREE.Color() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      ${FLOW}
      attribute vec4 from; uniform vec2 size; uniform float wide, push;
      varying float vS; varying vec4 vF; varying float vSide; varying float vZ;
      vec4 clip(float s){
        vec3 p = flow(from.xy, mix(6.2, -8.0, s), from.z);
        vec4 w = modelMatrix * vec4(p, 1.0);
        // a hand in the wind: streams part round the pointer's line of sight
        vec3 r = w.xyz - eye; vec3 off = r - ray * dot(r, ray); float q = length(off);
        w.xyz += off / (q + 0.02) * push * 0.34 * exp(-q * q * 9.0);
        return projectionMatrix * viewMatrix * w;
      }
      void main(){
        float s = position.x;
        vec4 a = clip(s), b = clip(s + 0.004);
        vec2 d = (b.xy / b.w - a.xy / a.w) * size; d = length(d) > 1e-5 ? normalize(d) : vec2(1.0, 0.0);
        float thick = wide * (0.6 + 0.9 * from.w);
        a.xy += vec2(-d.y, d.x) / size * position.y * thick * a.w;
        gl_Position = a;
        vS = s; vF = from; vSide = position.y; vZ = mix(6.2, -8.0, s);
      }`,
    fragmentShader: /* glsl */ `
      uniform float run, amount; uniform vec3 c0, c1, c2;
      varying float vS; varying vec4 vF; varying float vSide; varying float vZ;
      void main(){
        // two pulses of light on every stream, each with a long tail
        float speed = 0.75 + vF.z * 0.5;
        float a = fract(run * speed - vS * 1.15 + vF.w * 7.0);
        float pulse = pow(1.0 - a, 7.0) * smoothstep(0.0, 0.012, a);
        float ends = smoothstep(0.0, 0.16, vS) * smoothstep(1.0, 0.62, vS);
        float k = clamp(0.5 - vZ * 0.13 + vF.x * 0.22, 0.0, 1.0);
        vec3 c = k < 0.5 ? mix(c0, c1, k * 2.0) : mix(c1, c2, k * 2.0 - 1.0);
        float edge = 1.0 - smoothstep(0.35, 1.0, abs(vSide));
        gl_FragColor = vec4(c * (0.16 + 0.1 * vF.w + pulse * 3.4) * ends * edge * amount, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return {
    mesh,
    u,
    dispose() {
      map.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}
