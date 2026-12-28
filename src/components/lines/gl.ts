import { K, N } from "./shapes";

/*
 * The lines themselves, on the graphics card: every segment is a thin quad with soft edges. Positions arrive once a
 * frame; colour and brightness arrive once per line and are blended between one drawing and the next.
 */
const VERT = `#version 300 es
layout(location = 0) in vec2 a;
layout(location = 1) in vec2 b;
layout(location = 2) in vec4 how; // which drawing, how far to the next, brightness, how red
uniform vec2 size, mid; uniform float unit, thick; uniform vec3 ink[30];
out vec3 col; out float side; out float half_;
vec3 at(int q, float t){ return t < 0.5 ? mix(ink[q * 3], ink[q * 3 + 1], t * 2.0) : mix(ink[q * 3 + 1], ink[q * 3 + 2], t * 2.0 - 1.0); }
void main(){
  int v = gl_VertexID;
  vec2 d = b - a; float l = length(d); d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
  half_ = thick * (0.5 + 0.22 * how.w);
  side = (v & 1) == 0 ? -1.0 : 1.0;
  vec2 p = (v < 2 ? a : b) + vec2(-d.y, d.x) * side * (half_ + 0.6);
  side *= half_ + 0.6;
  // the last point of one line doesn't join the first of the next
  if (gl_InstanceID % ${K} == ${K - 1}) p = vec2(-9.0);
  vec2 g = (p - mid) / unit;
  float t = clamp(0.5 + (g.x * 1.25 + g.y * 0.55) / 3.73, 0.0, 1.0);
  int q = int(how.x);
  // a new colour sweeps across, so it never has to pass through grey everywhere at once
  float turn = smoothstep(0.0, 1.0, how.y * 2.2 - t * 1.2);
  col = mix(mix(at(q, t), at(min(q + 1, 9), t), turn), vec3(1.0, 0.35, 0.3), how.w) * how.z;
  gl_Position = vec4(p.x / size.x * 2.0 - 1.0, 1.0 - p.y / size.y * 2.0, 0.0, 1.0);
}`;
const FRAG = `#version 300 es
precision highp float; in vec3 col; in float side; in float half_; out vec4 o;
void main(){ o = vec4(col * clamp(half_ + 0.5 - abs(side), 0.0, 1.0), 1.0); }`;
const BACK_V = `#version 300 es
void main(){ gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
const BACK_F = `#version 300 es
precision highp float; uniform vec2 size, mid; uniform vec3 glow, paper; out vec4 o;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  float d = length(p - mid) / (max(size.x, size.y) * 0.62);
  o = vec4(mix(glow, paper, smoothstep(0.0, 1.0, d)) + (h(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
}`;

export const rgb = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);

export function createGL(canvas: HTMLCanvasElement, inks: string[][], paper: string) {
  const g = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!g) return null;
  const program = (v: string, f: string) => {
    const p = g.createProgram()!;
    for (const [type, src] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]] as const) {
      const s = g.createShader(type)!;
      g.shaderSource(s, src);
      g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader");
      g.attachShader(p, s);
    }
    g.linkProgram(p);
    return p;
  };
  const line = program(VERT, FRAG);
  const back = program(BACK_V, BACK_F);
  const u = (p: WebGLProgram, n: string) => g.getUniformLocation(p, n);
  const L = { size: u(line, "size"), mid: u(line, "mid"), unit: u(line, "unit"), thick: u(line, "thick") };
  const B = { size: u(back, "size"), mid: u(back, "mid"), glow: u(back, "glow") };
  g.useProgram(line);
  g.uniform3fv(u(line, "ink"), inks.flat().flatMap(rgb));
  g.useProgram(back);
  g.uniform3fv(u(back, "paper"), rgb(paper));

  const empty = g.createVertexArray();
  const vao = g.createVertexArray();
  g.bindVertexArray(vao);
  const points = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, points);
  g.bufferData(g.ARRAY_BUFFER, N * K * 8 + 8, g.DYNAMIC_DRAW);
  for (const [at, off] of [[0, 0], [1, 8]]) {
    g.enableVertexAttribArray(at);
    g.vertexAttribPointer(at, 2, g.FLOAT, false, 8, off);
    g.vertexAttribDivisor(at, 1);
  }
  const how = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, how);
  g.bufferData(g.ARRAY_BUFFER, N * 16, g.DYNAMIC_DRAW);
  g.enableVertexAttribArray(2);
  g.vertexAttribPointer(2, 4, g.FLOAT, false, 0, 0);
  g.vertexAttribDivisor(2, K);

  return {
    /** positions in device pixels, then four numbers a line */
    draw(px: Float32Array, lines: Float32Array, mid: [number, number], unit: number, thick: number, glow: number[]) {
      const [w, h] = [canvas.width, canvas.height];
      g.viewport(0, 0, w, h);
      g.disable(g.BLEND);
      g.useProgram(back);
      g.bindVertexArray(empty);
      g.uniform2f(B.size, w, h);
      g.uniform2f(B.mid, ...mid);
      g.uniform3fv(B.glow, glow);
      g.drawArrays(g.TRIANGLES, 0, 3);
      // light on light, easing off before it burns out
      g.enable(g.BLEND);
      g.blendFunc(g.ONE, g.ONE_MINUS_SRC_COLOR);
      g.useProgram(line);
      g.bindVertexArray(vao);
      g.uniform2f(L.size, w, h);
      g.uniform2f(L.mid, ...mid);
      g.uniform1f(L.unit, unit);
      g.uniform1f(L.thick, thick);
      g.bindBuffer(g.ARRAY_BUFFER, points);
      g.bufferSubData(g.ARRAY_BUFFER, 0, px);
      g.bindBuffer(g.ARRAY_BUFFER, how);
      g.bufferSubData(g.ARRAY_BUFFER, 0, lines);
      g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, N * K);
    },
    dispose() {
      g.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
