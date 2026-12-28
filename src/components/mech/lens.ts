import * as THREE from "three";

/*
 * What's behind the robot's eye: a lens barrel, dark metal and polished rings, an iris that opens as you come up to
 * it, and daylight at the far end. It sits well under the floor and is only shown once the camera has gone in.
 */
const LONG = 15;
const R = 1.7;
export function lens(light: string) {
  const g = new THREE.Group();
  g.position.y = -60;
  g.visible = false;
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9b7b2, metalness: 1, roughness: 0.22, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x29292a, metalness: 1, roughness: 0.34, side: THREE.DoubleSide });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb5823c, metalness: 1, roughness: 0.28, side: THREE.DoubleSide });
  const sun = new THREE.MeshBasicMaterial({ color: new THREE.Color(light).multiplyScalar(1.1) });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, z: number, into: THREE.Object3D = g) => {
    const o = new THREE.Mesh(geo, m);
    o.position.z = z;
    into.add(o);
    return o;
  };
  add(new THREE.CylinderGeometry(R + 0.25, R + 0.25, LONG + 6, 72, 1, true).rotateX(Math.PI / 2), dark, -LONG / 2);
  // each ring is a stepped, bevelled collar with teeth cut in some of them; neighbours turn against each other
  const rings: { o: THREE.Group; v: number }[] = [];
  for (let i = 0; i < 13; i++) {
    const o = new THREE.Group();
    o.position.z = -0.9 - i * 1.02;
    const inner = R - 0.16 - (i % 3) * 0.13;
    const profile = [[inner, -0.14], [inner, 0.1], [inner + 0.05, 0.15], [R + 0.2, 0.15], [R + 0.2, -0.2], [inner + 0.05, -0.2], [inner, -0.14]].map(([x, y]) => new THREE.Vector2(x, y));
    add(new THREE.LatheGeometry(profile, 96).rotateX(Math.PI / 2), i % 4 === 1 ? brass : i % 2 ? dark : steel, 0, o);
    const n = i % 4 === 1 ? 6 : 18;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const b = add(i % 2 ? new THREE.BoxGeometry(0.16, 0.07, 0.24) : new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6).rotateX(Math.PI / 2), i % 2 ? steel : dark, 0.16, o);
      b.position.x = Math.cos(a) * (inner + 0.11);
      b.position.y = Math.sin(a) * (inner + 0.11);
      b.rotation.z = a;
    }
    g.add(o);
    rings.push({ o, v: (i % 2 ? -1 : 1) * (0.5 + (i % 3) * 0.3) });
  }
  // the iris: nine curved blades on pivots round the rim
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.12);
  shape.quadraticCurveTo(-1.1, 0.35, -2.15, -0.5);
  shape.quadraticCurveTo(-1.5, -1.25, -0.5, -1.05);
  shape.quadraticCurveTo(-0.05, -0.7, 0, 0.12);
  const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 1 });
  const blades = Array.from({ length: 9 }, (_, i) => {
    const pivot = new THREE.Group();
    const a = (i / 9) * Math.PI * 2;
    pivot.position.set(Math.cos(a) * (R + 0.02), Math.sin(a) * (R + 0.02), -8.4);
    // each blade leans a little, so every one can lie over the next all the way round
    add(blade, dark, 0, pivot).rotation.y = 0.05;
    g.add(pivot);
    return { pivot, a };
  });
  add(new THREE.CircleGeometry(R + 0.3, 64), sun, -LONG);
  const lamp = new THREE.PointLight(0xfff6ea, 0, 14, 1.4);
  lamp.position.z = -LONG + 1.2;
  const near = new THREE.PointLight(0xffe2bd, 0, 7, 1.6);
  g.add(lamp, near);
  return {
    g,
    /** k: 0 just inside the eye, 1 out through the light */
    set(k: number, t: number, cam: THREE.PerspectiveCamera) {
      const z = 0.6 - k * k * (1.6 - 0.6 * k) * (LONG + 0.45);
      cam.position.set(Math.sin(k * 5) * 0.12 * (1 - k), -60 + Math.cos(k * 4) * 0.08 * (1 - k), z);
      cam.up.set(Math.sin(k * 0.9), Math.cos(k * 0.9), 0);
      cam.lookAt(0, -60, z - 4);
      cam.up.set(0, 1, 0);
      rings.forEach((r) => (r.o.rotation.z = t * r.v * 0.35 + k * r.v * 2.4));
      const open = Math.max(0, Math.min(1, (k - 0.12) / 0.5));
      const e = open * open * (3 - 2 * open);
      blades.forEach((b) => (b.pivot.rotation.z = b.a + 0.015 - e * 1.24));
      lamp.intensity = 5 + 16 * e;
      near.position.z = z - 1.6;
      near.intensity = 2.2 * (1 - e * 0.5);
    },
    dark() {
      lamp.intensity = near.intensity = 0;
    },
    dispose() {
      [steel, dark, brass, sun].forEach((m) => m.dispose());
    },
  };
}
