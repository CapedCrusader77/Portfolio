import * as THREE from "three";
import { weather, weatherMap } from "../mech/kit";

const wx = weatherMap();

// finishes, by the name the scenes use
export const INK = 0x101010; // black anodised
export const TOMATO = 0xc6140d; // red lacquer
export const MARIGOLD = 0xb58a45; // brass
export const PINK = 0x8a827a; // titanium
export const MINT = 0xa3a4a3; // machined steel
export const BOTTLE = 0x2f2f30; // gunmetal
export const WHITE = 0xc6c5c2; // blasted aluminium
export const NOIR = 0x141516; // black lacquer, the car's own

/** metalness, roughness, clearcoat, chipped edges, grime, engraved lines */
const FINISH: Record<number, [number, number, number, number, number, number]> = {
  [INK]: [0.6, 0.44, 0, 0.5, 0.35, 0.5],
  [TOMATO]: [0.6, 0.36, 0.9, 0.42, 0.5, 0.85],
  [NOIR]: [0.6, 0.3, 1, 0.3, 0.3, 0.85],
  [MARIGOLD]: [1, 0.24, 0, 0.1, 0.5, 0],
  [PINK]: [1, 0.34, 0, 0.2, 0.5, 0],
  [MINT]: [1, 0.22, 0, 0.1, 0.55, 0],
  [BOTTLE]: [0.9, 0.38, 0.25, 0.55, 0.5, 0.8],
  [WHITE]: [0.95, 0.36, 0, 0.2, 0.5, 0.35],
};
/** the material for a finish; an unknown colour is painted metal. `dirt` scales the wear and grime. */
export const plastic = (color: number, rough?: number, dirt = 1) => {
  const [metalness, roughness, clearcoat, wear, grime, lines] = FINISH[color] ?? [0.3, rough ?? 0.45, 0.2, 0.2, 0.4, 0];
  return weather(new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat, clearcoatRoughness: 0.05 }), wx, { wear, grime, lines, amount: { value: dirt }, candy: color === TOMATO || color === NOIR });
};

/** light you can see */
export const lamp = (r: number, g: number, b: number) => {
  const m = new THREE.MeshBasicMaterial();
  m.color.setRGB(r, g, b);
  return m;
};
