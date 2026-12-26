/**
 * Factory colours. `paint` is the pigment under the lacquer, `wall` the colour the LED wall lights up in behind
 * it, `ink` the lettering on that wall, and `chip` what the swatch shows.
 */
export const jobs = [
  { name: "Racing green", paint: "#0c5a38", wall: "#f0a01a", ink: "#120c04", chip: "radial-gradient(circle at 32% 26%, #7dbd9c, #0f5a38 42%, #03190e)" },
  { name: "Silver", paint: "#b4b5b4", wall: "#cf3a14", ink: "#ffffff", chip: "radial-gradient(circle at 32% 26%, #ffffff, #a9aaa9 42%, #4d4e4e)" },
  { name: "Red", paint: "#d4120c", wall: "#e9b7a5", ink: "#2a0808", chip: "radial-gradient(circle at 32% 26%, #ff8d7c, #d4120c 38%, #5c0402)" },
  { name: "Orange", paint: "#ff6b00", wall: "#0d5a50", ink: "#ffffff", chip: "radial-gradient(circle at 32% 26%, #ffc48a, #ff6b00 40%, #7a2d00)" },
  { name: "Black", paint: "#151515", wall: "#b9c4b1", ink: "#0d120b", chip: "radial-gradient(circle at 32% 26%, #a5a5a3, #1b1b1b 40%, #000)" },
] as const;

let at = 0;
export const current = () => jobs[at];

/** repaint the car; the scene listens for the event */
export function spray(i: number) {
  at = ((i % jobs.length) + jobs.length) % jobs.length;
  window.dispatchEvent(new CustomEvent("paint", { detail: at }));
  return jobs[at];
}
export const next = () => spray(at + 1);
