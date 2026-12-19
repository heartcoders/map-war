import { rng } from '../util.ts';

export const NP = new Float32Array(4096);
{
  const r = rng(20261219);
  for (let i = 0; i < 4096; i++) NP[i] = r();
}
export const nh = (x: number, y: number) => NP[((x * 73856093) ^ (y * 19349663)) & 4095]!;
export function vno(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf),
    a = nh(xi, yi), b = nh(xi + 1, yi), c = nh(xi, yi + 1), d = nh(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fb(x: number, y: number, o: number) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < o; i++) {
    s += a * vno(x * f, y * f);
    a *= 0.5;
    f *= 2;
  }
  return s;
}
export const sst = (a: number, b: number, v: number) => {
  v = (v - a) / (b - a);
  v = v < 0 ? 0 : v > 1 ? 1 : v;
  return v * v * (3 - 2 * v);
};
/** 3D-Rauschen für Würfeltexturen */
export function n3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi,
    u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf),
    h = (a: number, b: number, c: number) => NP[((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & 4095]!,
    a = h(xi, yi, zi), b = h(xi + 1, yi, zi), c = h(xi, yi + 1, zi), d = h(xi + 1, yi + 1, zi),
    e = h(xi, yi, zi + 1), f = h(xi + 1, yi, zi + 1), g = h(xi, yi + 1, zi + 1), k = h(xi + 1, yi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * (1 - w) + (e + (f - e) * u + (g - e) * v + (e - f - g + k) * u * v) * w;
}
