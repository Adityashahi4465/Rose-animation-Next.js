import * as THREE from 'three';

export type V3 = readonly [number, number, number];
export interface AnatomyTarget {
  position: Float32Array; normal: Float32Array; color: Float32Array;
  /** material kind, side, local x, local y */
  detail: Float32Array;
}
export function createTarget(count: number): AnatomyTarget {
  return { position: new Float32Array(count * 3), normal: new Float32Array(count * 3),
    color: new Float32Array(count * 3), detail: new Float32Array(count * 4) };
}
export function randomSource(seed: number) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const palette = new Map<string, THREE.Color>();
export function put(target: AnatomyTarget, i: number, p: V3, n: V3, hex: string,
  kind = 0, side = 0, u = 0, v = 0, shade = 1) {
  let c = palette.get(hex);
  if (!c) { c = new THREE.Color(hex); palette.set(hex, c); }
  const j = i * 3;
  target.position.set(p, j); target.normal.set(n, j);
  target.color[j] = c.r * shade; target.color[j + 1] = c.g * shade;
  target.color[j + 2] = c.b * shade;
  target.detail.set([kind, side, u, v], i * 4);
}
/** Central differences of the actual displaced parametric surface. */
export function normalAt(fn: (u: number, v: number) => V3, u: number, v: number): V3 {
  const e = 0.0005;
  const a = fn(u + e, v), b = fn(u - e, v), c = fn(u, v + e), d = fn(u, v - e);
  const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2];
  const vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2];
  let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  if (z < 0) { x = -x; y = -y; z = -z; }
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}
export const gauss = (x: number, s: number) => Math.exp(-x * x / s);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
