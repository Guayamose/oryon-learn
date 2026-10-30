/*
  Utilidades compartidas por los interactivos de m07-l06 (entropía cruzada).
  Las pérdidas se calculan en nats (logaritmo natural, como PyTorch); `unitFactor` convierte a bits cuando se pide.
  Convenciones: 0 log 0 = 0 y p log(p/0) = +∞ si p > 0.
*/
import { r2 } from '@/widgets/kit';

export const px = r2;
export const LN2 = Math.LN2;

export type Unit = 'bits' | 'nats';
/** Factor que convierte nats en la unidad pedida. */
export const unitFactor = (u: Unit) => (u === 'bits' ? 1 / LN2 : 1);
export const unitName = (u: Unit) => (u === 'bits' ? 'bits' : 'nats');

/** Número con signo menos tipográfico, sin "−0" y con ∞ para los infinitos. */
export function num(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'n/d';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Probabilidad legible: decimales si no es diminuta y notación científica (4.5e−5) si lo es. */
export function prob(x: number, digits = 4): string {
  if (!(x > 0) || x >= 10 ** -(digits - 1)) return num(x, digits);
  let e = Math.floor(Math.log10(x));
  let mant = x / 10 ** e;
  if (mant >= 9.95) {
    mant /= 10;
    e += 1;
  }
  // notación «e» de las calculadoras: las cifras en superíndice no existen en todas las fuentes monoespaciadas
  return `${mant.toFixed(1)}e${String(e).replace('-', '−')}`;
}

/** Con signo explícito (+0.21, −0.13). */
export function signed(x: number, digits = 2): string {
  const s = num(x, digits);
  return Number.isFinite(x) && Number(x.toFixed(digits)) > 0 ? '+' + s : s;
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** log(Σ exp(z_i)) estable. */
export function logSumExp(z: number[]): number {
  const m = Math.max(...z);
  if (!Number.isFinite(m)) return m;
  let s = 0;
  for (const v of z) s += Math.exp(v - m);
  return m + Math.log(s);
}

export function softmax(z: number[]): number[] {
  const l = logSumExp(z);
  return z.map((v) => Math.exp(v - l));
}

/** Entropía de p en nats. */
export function entNats(p: number[]): number {
  let s = 0;
  for (const x of p) if (x > 0) s -= x * Math.log(x);
  return s;
}

/** Entropía cruzada H(p, q) = −Σ p log q en nats, calculada desde log q (evita log 0). */
export function crossFromLog(p: number[], logq: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) if (p[i] > 0) s -= p[i] * logq[i];
  return s;
}

/** log_softmax estable. */
export function logSoftmax(z: number[]): number[] {
  const l = logSumExp(z);
  return z.map((v) => v - l);
}

/** KL entre Bernoullis D(Bern(a) ‖ Bern(b)) en nats. */
export function klBern(a: number, b: number): number {
  const t = (x: number, y: number) => (x <= 0 ? 0 : y <= 0 ? Infinity : x * Math.log(x / y));
  return t(a, b) + t(1 - a, 1 - b);
}

/** Normaliza pesos no negativos a suma 1 (uniforme si la suma es 0). */
export function normalize(w: number[]): number[] {
  const s = w.reduce((a, b) => a + b, 0);
  return s > 0 ? w.map((x) => x / s) : w.map(() => 1 / w.length);
}

/** Mezcla (1 − e) p + e u con la uniforme (suavizado de etiquetas). */
export function smoothTarget(p: number[], e: number): number[] {
  const k = p.length;
  return p.map((x) => (1 - e) * x + e / k);
}

/** Marcas «bonitas» de eje entre lo y hi con el paso dado. */
export function ticksBetween(lo: number, hi: number, step: number): number[] {
  const t: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) t.push(Math.round(v * 1e6) / 1e6);
  return t;
}
