import * as THREE from "three";

/*
 * The robot's eyes. Each is a slit of dark glass with a camera iris behind it: a dashed outer ring that turns, fins
 * closing round a black pupil, and a bright lip. It's drawn in the head's own coordinates, so it stays crisp all the
 * way in, and there's nothing in the pupil but the way through.
 */
/** the middle of the iris on the right-hand eye, and the way it faces */
export const PUPIL = new THREE.Vector3(0.1195, 0.0555, 0.2995);
export const FACING = new THREE.Vector3(Math.sin(0.42), 0, Math.cos(0.42));

export function optic() {
  const u = { power: { value: 0 }, time: { value: 0 } };
  const m = new THREE.MeshPhysicalMaterial({ color: 0x050403, metalness: 0, roughness: 0.3, specularIntensity: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.05, envMapIntensity: 0.6 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { oPower: u.power, oTime: u.time });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vEye;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvEye = position;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vEye;
        uniform float oPower, oTime;
        float oBand(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `{
          float side = sign(vEye.x);
          // across the slit in its own plane, in millimetres
          vec2 e = vec2((abs(vEye.x) - ${PUPIL.x.toFixed(4)}) / 0.913, vEye.y - ${PUPIL.y.toFixed(4)}) * 1000.0;
          float r = length(e);
          float w = max(fwidth(r), 0.02);
          float a = atan(e.y, e.x * side);
          float fins = 0.5 + 0.5 * sin((a + r * 0.055) * 30.0);
          fins = mix(fins, 0.5, smoothstep(0.25, 0.9, fwidth(a) * 30.0 / 3.14));
          float dash = step(0.22, fract(a * 9.0 / 6.2832 + oTime * 0.05));
          float sweep = pow(0.5 + 0.5 * cos(a - oTime * 1.4), 12.0);
          vec3 amber = vec3(1.0, 0.46, 0.07);
          vec3 glow = vec3(0.0);
          glow += amber * oBand(r, 23.4, 25.2, w) * dash * 2.3;
          glow += amber * oBand(r, 10.5, 22.0, w) * (0.10 + 0.75 * fins * smoothstep(23.0, 9.0, r) + 0.8 * sweep * fins);
          glow += vec3(1.0, 0.78, 0.45) * oBand(r, 9.2, 10.3, w) * 2.6;
          // fine rules running out along the slit either side of the iris
          float rule = oBand(abs(e.y), -1.0, 0.55, max(fwidth(e.y), 0.05)) * step(28.0, r) * step(0.35, fract(e.x * 0.16));
          glow += amber * rule * 0.8;
          // from across the room the rings are finer than a pixel, so the eye is drawn as the slit of light they add up to
          float away = smoothstep(2.5, 11.0, w);
          glow = mix(glow, amber * (1.1 + 2.2 * smoothstep(30.0, 6.0, r)) * (1.0 - smoothstep(9.0, 26.0, abs(e.y))), away);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.035, 0.02), oBand(r, 10.5, 25.2, w));
          totalEmissiveRadiance += glow * oPower;
          // the pupil reflects nothing at all
          if (r < 9.2 && away < 0.5) { diffuseColor.rgb = vec3(0.0); }
        }`
      )
      .replace(
        "#include <opaque_fragment>",
        `{
          float r = length(vec2((abs(vEye.x) - ${PUPIL.x.toFixed(4)}) / 0.913, vEye.y - ${PUPIL.y.toFixed(4)})) * 1000.0;
          float shut = smoothstep(8.6, 9.3, r) * 0.985 + 0.015;
          outgoingLight *= mix(shut, 1.0, smoothstep(2.5, 11.0, fwidth(r)));
        }
        #include <opaque_fragment>`
      );
  };
  m.customProgramCacheKey = () => "optic2";
  return Object.assign(m, { u });
}
