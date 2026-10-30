/*
  Utilidades compartidas por los interactivos de m07-l02 (divergencia de Kullback-Leibler).
  Todo en bits (logaritmo en base 2). Convenciones de la lección: 0 log(0/q) = 0 y p log(p/0) = +∞ si p > 0.
*/
import { r2 } from '@/widgets/kit';

export const px = r2;

/** Número con signo menos tipográfico, sin "−0" y con ∞ para los infinitos. */
export function num(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'n/d';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Con signo explícito (+0.21, −0.13). */
export function signed(x: number, digits = 2): string {
  const s = num(x, digits);
  return Number.isFinite(x) && Number(x.toFixed(digits)) > 0 ? '+' + s : s;
}

export const log2 = (x: number) => Math.log(x) / Math.LN2;

/** Contribución p log2(p/q) con las convenciones de soporte. */
export function contrib(p: number, q: number): number {
  if (p <= 0) return 0;
  if (q <= 0) return Infinity;
  return p * log2(p / q);
}

/** D(p‖q) en bits; Infinity si p no es absolutamente continua respecto a q. */
export function klBits(p: number[], q: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const c = contrib(p[i], q[i]);
    if (c === Infinity) return Infinity;
    s += c;
  }
  return Math.max(0, s);
}

export function entBits(p: number[]): number {
  let s = 0;
  for (const x of p) if (x > 0) s -= x * log2(x);
  return s;
}

/** Entropía cruzada H(p, q) = −Σ p log2 q. */
export function crossBits(p: number[], q: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] > 0) {
      if (q[i] <= 0) return Infinity;
      s -= p[i] * log2(q[i]);
    }
  }
  return s;
}

/**
 * Fija p[i] = v y reparte el resto (1 − v) entre las demás categorías en proporción a su peso actual.
 * Si todas las demás son 0, las reparte a partes iguales.
 */
export function setMass(p: number[], i: number, v: number): number[] {
  const n = p.length;
  const x = Math.min(1, Math.max(0, v < 0.004 ? 0 : v));
  const restOld = p.reduce((s, a, j) => (j === i ? s : s + a), 0);
  return p.map((a, j) => {
    if (j === i) return x;
    if (restOld > 1e-12) return (a / restOld) * (1 - x);
    return (1 - x) / (n - 1);
  });
}

/** Normaliza a suma 1 (si la suma es 0, uniforme). */
export function normalize(w: number[]): number[] {
  const s = w.reduce((a, b) => a + b, 0);
  return s > 0 ? w.map((x) => x / s) : w.map(() => 1 / w.length);
}

/** Barícentricas de un punto (x, y) en el triángulo equilátero de vértices (0,0), (1,0), (1/2, √3/2). */
export const H3 = Math.sqrt(3) / 2;
export function bary(x: number, y: number): [number, number, number] {
  const c = y / H3;
  const b = x - c / 2;
  return [1 - b - c, b, c];
}
export function fromBary(p: number[]): [number, number] {
  return [p[1] + p[2] / 2, p[2] * H3];
}
/** Recorta a la parte no negativa y renormaliza (proyección tosca al símplex: solo para dibujar fuera del triángulo). */
export function clampSimplex(b: number[]): number[] {
  const c = b.map((x) => Math.max(0, x));
  const s = c.reduce((a, x) => a + x, 0);
  return s > 0 ? c.map((x) => x / s) : [1 / 3, 1 / 3, 1 / 3];
}
