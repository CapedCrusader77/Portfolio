import { shots } from "./scenes";
import { shoot } from "./render";

Object.assign(window, {
  shotNames: Object.keys(shots),
  shoot: (name: string, samples?: number) => shoot({ ...shots[name](), ...(samples ? { samples } : {}) }),
});
