/*
  Utilidades de m00-l24 (JAX).
  Threefry-2x32 exactamente como lo usa JAX 0.12 con jax_threefry_partitionable=True (el valor por defecto):
  - key(s) = [0, s]
  - split(k, n)[i] = threefry2x32(k, [0, i])
  - fold_in(k, d) = threefry2x32(k, [0, d])
  - bits(k, n)[i] = a ^ b con (a, b) = threefry2x32(k, [0, i])
  - uniform(k, n)[i] = bitcast_f32((bits >>> 9) | 0x3F800000) − 1
  Comprobado contra jax.random (split, fold_in, bits, uniform y bernoulli) con varias claves: coincide bit a bit.
*/

export type Key = readonly [number, number];

const add = (a: number, b: number) => (a + b) >>> 0;
const rotl = (x: number, r: number) => ((x << r) | (x >>> (32 - r))) >>> 0;
const R0 = [13, 15, 26, 6];
const R1 = [17, 29, 16, 24];

/** Threefry-2x32 con 20 rondas: cifra el contador (x0, x1) con la clave k */
export function threefry2x32(k: Key, x0: number, x1: number): [number, number] {
  const ks = [k[0] >>> 0, k[1] >>> 0, (k[0] ^ k[1] ^ 0x1bd11bda) >>> 0];
  let a = add(x0, ks[0]);
  let b = add(x1, ks[1]);
  for (let i = 0; i < 5; i++) {
    for (const r of i % 2 === 0 ? R0 : R1) {
      a = add(a, b);
      b = rotl(b, r);
      b = (a ^ b) >>> 0;
    }
    a = add(a, ks[(i + 1) % 3]);
    b = add(add(b, ks[(i + 2) % 3]), i + 1);
  }
  return [a, b];
}

export const makeKey = (seed: number): Key => [0, seed >>> 0];
export const split = (k: Key, n = 2): Key[] => Array.from({ length: n }, (_, i) => threefry2x32(k, 0, i) as Key);
export const foldIn = (k: Key, d: number): Key => threefry2x32(k, 0, d >>> 0) as Key;
export function bits(k: Key, n: number): number[] {
  return Array.from({ length: n }, (_, i) => {
    const [a, b] = threefry2x32(k, 0, i);
    return (a ^ b) >>> 0;
  });
}
const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
export function uniform(k: Key, n: number): number[] {
  return bits(k, n).map((v) => {
    u32[0] = ((v >>> 9) | 0x3f800000) >>> 0;
    return f32[0] - 1;
  });
}
export const keyHex = (k: Key) => k.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join(' ');
export const sameKey = (a: Key, b: Key) => a[0] === b[0] && a[1] === b[1];

/** formas: un número por letra; B, C y D son los tamaños de los vmap de dentro afuera, d la dimensión de w */
export const DIM_LETTER: Record<number, string> = { 3: 'd', 4: 'B', 2: 'C', 5: 'D' };
export const shapeTex = (s: number[]) => `[${s.map((v) => DIM_LETTER[v] ?? String(v)).join(', ')}]`;
