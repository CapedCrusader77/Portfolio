import * as THREE from "three";

/*
 * The robot's eyes. Behind a curved front glass sits an iris spun from fine gold fibres, darkening to a deep ember at
 * its rim and lit from inside round the pupil. The layers sit at different depths, so they slide over each other as
 * you move, and the glass picks up the room. It's drawn in the head's own coordinates, so it stays crisp all the way
 * in, and there's nothing in the pupil but the way through.
 */
/** the middle of the iris on the right-hand eye, and the way it faces */
export const PUPIL = new THREE.Vector3(0.1195, 0.0555, 0.2995);
export const FACING = new THREE.Vector3(Math.sin(0.42), 0, Math.cos(0.42));

const SIN = Math.sin(0.42).toFixed(4);
const COS = Math.cos(0.42).toFixed(4);
const PLACE = `vec2((abs(vEye.x) - ${PUPIL.x.toFixed(4)}) / ${COS}, vEye.y - ${PUPIL.y.toFixed(4)}) * 1000.0`;

export function optic() {
  const u = { power: { value: 0 }, time: { value: 0 } };
  const m = new THREE.MeshPhysicalMaterial({ color: 0x050403, metalness: 0, roughness: 0.45, specularIntensity: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.8 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { oPower: u.power, oTime: u.time });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vEye;\nvarying vec3 vLook;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvEye = position;\nvLook = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - position;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vEye;
        varying vec3 vLook;
        uniform float oPower, oTime;
        uniform mat3 normalMatrix;
        float oHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        // noise that joins up with itself every \`n\` steps, so it can run round a circle
        float oNoise(vec2 p, float n) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float x0 = mod(i.x, n), x1 = mod(i.x + 1.0, n);
          return mix(mix(oHash(vec2(x0, i.y)), oHash(vec2(x1, i.y)), f.x), mix(oHash(vec2(x0, i.y + 1.0)), oHash(vec2(x1, i.y + 1.0)), f.x), f.y);
        }
        float oBand(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }`
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          // the front glass is a dome: it takes its reflections from a much wider sweep of the room than a flat pane
          vec2 e = ${PLACE};
          float side = sign(vEye.x);
          float dome = 1.0 - smoothstep(25.0, 27.0, length(e));
          vec2 t = e / 38.0;
          vec3 b = vec3(t.x, t.y, sqrt(max(0.05, 1.0 - dot(t, t))));
          vec3 o = vec3(side * (b.x * ${COS} + b.z * ${SIN}), b.y, -b.x * ${SIN} + b.z * ${COS});
          normal = normalize(mix(normal, normalize(normalMatrix * o), dome));
        }`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `{
          float side = sign(vEye.x);
          vec2 e0 = ${PLACE};
          float w = max(fwidth(length(e0)), 0.015);
          // where the eye is looked at from, in its own plane: deeper layers are shifted by that
          vec3 l = vec3(vLook.x * side, vLook.y, vLook.z);
          vec3 v = vec3(l.x * ${COS} - l.z * ${SIN}, l.y, l.x * ${SIN} + l.z * ${COS});
          vec2 slide = v.xy / max(v.z, abs(v.x) * 0.6 + 1e-5);
          slide *= min(1.0, 1.1 / max(length(slide), 1e-4));
          vec2 e = e0 - slide * 4.5;
          vec2 eDeep = e0 - slide * 7.0;
          float r = length(e), rp = length(eDeep), r0 = length(e0);
          float a = atan(e.y, e.x * side) / 6.2831853 + 0.5;

          // the pupil breathes a little
          float P = 8.4 + 0.35 * sin(oTime * 0.9) + 0.15 * sin(oTime * 2.3);
          float k = clamp((r - P) / (24.5 - P), 0.0, 1.0);

          // fibres: long strands that wander and fork as they run outwards, over broader, darker folds
          float bend = (oNoise(vec2(a * 9.0, r * 0.16), 9.0) - 0.5) * 0.03;
          float strand = 0.0;
          strand += pow(1.0 - abs(2.0 * oNoise(vec2((a + bend) * 120.0, r * 0.09), 120.0) - 1.0), 3.0) * 0.62;
          strand += pow(1.0 - abs(2.0 * oNoise(vec2((a - bend * 0.7) * 210.0, r * 0.14 + 7.0), 210.0) - 1.0), 4.0) * 0.5;
          float fold = oNoise(vec2((a + bend * 2.0) * 34.0, r * 0.2 + 3.0), 34.0);
          float fine = clamp(w * 1.6, 0.0, 1.0);
          strand = mix(strand, 0.34, fine);
          fold = mix(fold, 0.5, fine);
          // the wavy frill where the inner and outer fibres meet
          float frill = 0.30 + 0.05 * oNoise(vec2(a * 40.0, 1.0), 40.0) + 0.03 * sin(a * 6.2831853 * 11.0);
          float collarette = exp(-pow((k - frill) / 0.045, 2.0));

          vec3 heart = vec3(1.0, 0.80, 0.42), gold = vec3(1.0, 0.50, 0.09), ember = vec3(0.50, 0.095, 0.012);
          vec3 tone = mix(heart, gold, smoothstep(0.0, 0.34, k));
          tone = mix(tone, ember, smoothstep(0.36, 0.95, k));
          float body = (0.10 + 1.25 * strand) * mix(0.45, 1.25, fold);
          body *= smoothstep(1.0, 0.86, k) * mix(1.5, 0.75, smoothstep(0.0, 0.7, k));
          // light travelling slowly round it, the way a cut stone catches a lamp
          float arc = cos((a - oTime * 0.035) * 6.2831853);
          body *= 0.8 + 0.55 * pow(0.5 + 0.5 * arc, 3.0) + 0.3 * pow(0.5 - 0.5 * arc, 6.0);
          vec3 glow = tone * body;
          glow += heart * collarette * (0.25 + 0.7 * strand);
          // light welling up round the pupil
          glow += vec3(1.0, 0.72, 0.34) * exp(-max(r - P, 0.0) * 0.75) * 0.95;
          float pupil = smoothstep(P - 0.35 - w, P + 0.35 + w, max(rp, r - 0.4));
          glow *= pupil * (1.0 - smoothstep(24.0, 25.2, r0));

          // an engraved scale on the inside of the mount
          float deg = abs(fract(a * 72.0) - 0.5) / 72.0 * 6.2831853 * r0;
          float tick = oBand(r0, 25.1, 26.1, w) * smoothstep(0.045, 0.03, abs(deg - 0.5 / 72.0 * 6.2831853 * r0) * 0.2);
          glow += gold * tick * 0.9 * (1.0 - fine);
          glow += gold * oBand(r0, 26.3, 26.55, w * 0.7) * 1.3;

          // beyond the mount: smoked glass with a breath of the same light behind it
          glow += vec3(0.9, 0.26, 0.03) * exp(-max(r0 - 26.0, 0.0) * 0.085) * 0.14 * step(26.6, r0);

          // from across the room it's all finer than a pixel, so draw what it adds up to
          float away = smoothstep(2.5, 11.0, w);
          vec3 far = mix(gold, heart, exp(-r0 * 0.09)) * (0.9 + 2.4 * exp(-r0 * 0.075)) * (1.0 - smoothstep(9.0, 26.0, abs(e0.y)));
          glow = mix(glow, far, away);

          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0), 1.0 - smoothstep(24.0, 26.0, r0));
          totalEmissiveRadiance += glow * oPower * 1.25;
        }`
      )
      .replace(
        "#include <opaque_fragment>",
        `{
          // up close the glass itself gets out of the way, so the pupil is properly black when you go through it
          float r = length(${PLACE});
          float near = 1.0 - smoothstep(0.02, 0.11, fwidth(r));
          float hole = 1.0 - smoothstep(7.4, 8.6, r);
          outgoingLight *= 1.0 - hole * near * 0.99;
        }
        #include <opaque_fragment>`
      );
  };
  m.customProgramCacheKey = () => "optic4";
  return Object.assign(m, { u });
}
