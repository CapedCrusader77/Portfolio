import * as THREE from "three";

/* ================================================================== *
 *  The LED wall behind the car: real panels, real pitch, one word at a time
 * ================================================================== */
export const WALL = "#0b0c0c";
export const WALL_INK = "#efeeea";
export const WALL_W = 30;
export const WALL_H = 26;

/** a word drawn to the edges of its own texture, so it can be placed in metres */
function wordTexture(text: string, font: (px: number) => string) {
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  g.font = font(300);
  const m = g.measureText(text);
  const up = m.actualBoundingBoxAscent;
  const wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const k = Math.min(1, 2000 / wide);
  const pad = 12;
  c.width = Math.ceil(wide * k) + pad * 2;
  c.height = Math.ceil((up + m.actualBoundingBoxDescent) * k) + pad * 2;
  g.fillStyle = "#000";
  g.fillRect(0, 0, c.width, c.height);
  g.font = font(300 * k);
  g.fillStyle = "#fff";
  g.fillText(text, pad + m.actualBoundingBoxLeft * k, pad + up * k);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  return { t, aspect: c.width / c.height };
}

export function ledWall() {
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const u = {
    a: { value: blank as THREE.Texture },
    b: { value: blank as THREE.Texture },
    // centre x, centre y, width, height in metres
    ra: { value: new THREE.Vector4(0, 3, 10, 2) },
    rb: { value: new THREE.Vector4(0, 3, 10, 2) },
    swap: { value: 0 },
    flood: { value: 0 },
    /** the colour the cabinets show, the colour of the lettering, and how high up they're lit */
    base: { value: new THREE.Color() },
    ink: { value: new THREE.Color() },
    lit: { value: 20 },
    time: { value: 0 },
    /** the colours the last word and this one run through, left to right */
    pa: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    pb: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    floodColor: { value: new THREE.Color(0xe4e3e0) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() {
        vP = position.xy + vec2(0.0, ${(WALL_H / 2).toFixed(2)});
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D a, b;
      uniform vec4 ra, rb;
      uniform float swap, flood, lit, time;
      uniform vec3 pa[3], pb[3];
      vec3 run(vec3 p[3], float k) { return k < 0.5 ? mix(p[0], p[1], k * 2.0) : mix(p[1], p[2], k * 2.0 - 1.0); }
      uniform vec3 floodColor, base, ink;
      varying vec2 vP;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float word(sampler2D t, vec4 r, vec2 p) {
        vec2 uv = (p - r.xy) / r.zw + 0.5;
        vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
        return texture2D(t, clamp(uv, 0.0, 1.0)).r * inside.x * inside.y;
      }
      void main() {
        // half-metre cabinets; each one changes picture on its own beat
        vec2 cab = floor(vP * 2.0);
        float h = hash(cab);
        float on = step(h * 0.92 + 0.04, swap);
        float w = mix(word(a, ra, vP), word(b, rb, vP), on);
        // the colour drifts along the wall, and light keeps streaming through it the way the air goes
        float k = clamp(0.5 + vP.x / 15.0 + 0.1 * sin(time * 0.35 + vP.y * 0.5), 0.0, 1.0);
        vec3 tint = mix(run(pa, k), run(pb, k), on);
        float row = floor(vP.y * 7.0);
        float rh = hash(vec2(row, 3.0));
        float a = fract(vP.x * (0.05 + 0.03 * rh) + time * (0.1 + 0.16 * rh) + rh * 9.0);
        float line = smoothstep(0.5, 0.25, abs(fract(vP.y * 7.0) - 0.5)) * step(0.45, rh);
        float stream = pow(1.0 - a, 9.0) * smoothstep(0.0, 0.015, a) * line;
        float halo = exp(-pow((vP.y - rb.y) / 3.2, 2.0)) * exp(-pow(vP.x / 9.0, 2.0));
        // the last picture is plain light, spreading from the middle
        float d = length((cab / 2.0 - vec2(0.0, 3.4)) / vec2(${(WALL_W / 2).toFixed(1)}, 9.0));
        float fl = smoothstep(0.0, 0.10, flood * (1.35 + d * 0.6) - d * 0.95 - h * 0.22);
        // brighter toward the middle, the way a big wall falls off to the camera
        float up = step(cab.y / 2.0 + h * 0.9, lit);
        vec3 dark = base * (1.0 - 0.22 * smoothstep(3.0, 14.0, length(vP - vec2(0.0, 3.0)))) + tint * (0.045 * halo + 0.5 * stream * halo);
        vec3 pic = mix(dark, mix(tint, ink, 0.05) * (0.95 + 0.6 * stream), w) * (0.985 + 0.03 * h) * up;
        pic = mix(pic, floodColor * (0.985 + 0.015 * h), fl);

        // diodes, visible only when the camera is near enough to resolve them
        vec2 px = vP * 50.0;
        float fw = max(fwidth(px.x), fwidth(px.y));
        float dotp = smoothstep(0.62, 0.28, length(fract(px) - 0.5));
        pic *= mix(mix(0.5, 1.5, dotp), 1.0, smoothstep(0.1, 0.24, fw));
        // hairline gaps between cabinets
        vec2 s = abs(fract(vP * 2.0) - 0.5) * 0.5;
        float fs = max(fwidth(vP.x), fwidth(vP.y));
        float seam = 1.0 - smoothstep(0.247 - fs * 0.7, 0.25, max(s.x, s.y));
        pic *= mix(1.0, 0.86 + 0.14 * seam, 1.0 - fl * 0.75);
        // unlit cabinets are glossy black, not nothing
        vec3 off = vec3(0.0042, 0.0041, 0.0040) * (0.75 + 0.5 * h) * (0.5 + 0.5 * seam);
        gl_FragColor = vec4(off + pic, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WALL_W, WALL_H), mat);
  const words = new Map<string, { t: THREE.CanvasTexture; aspect: number }>();
  let font = (px: number) => `900 ${px}px Arial`;
  return {
    mesh,
    u,
    setFont(f: (px: number) => string) {
      font = f;
      words.forEach((w) => w.t.dispose());
      words.clear();
    },
    word(text: string) {
      let w = words.get(text);
      if (!w) words.set(text, (w = wordTexture(text, font)));
      return w;
    },
    dispose() {
      words.forEach((w) => w.t.dispose());
      blank.dispose();
      mat.dispose();
      mesh.geometry.dispose();
    },
  };
}
