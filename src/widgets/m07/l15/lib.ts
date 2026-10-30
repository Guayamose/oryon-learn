/*
  Utilidades compartidas por los interactivos de m07-l15 (la KL como regularizador).
  Todo en nats (logaritmo natural). Convención: 0 log 0 = 0.
*/
import { useEffect, useState } from 'react';
import { r2 } from '@/widgets/kit';

export const px = r2;
export const LOG_SQRT_2PI = 0.5 * Math.log(2 * Math.PI);

/** Número con signo menos tipográfico, sin «−0» y con ∞ para los infinitos. */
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

/** Probabilidad legible: decimales si no es diminuta y notación «e» si lo es. */
export function prob(x: number, digits = 3): string {
  if (!(x > 0) || x >= 10 ** -(digits - 1)) return num(x, digits);
  let e = Math.floor(Math.log10(x));
  let mant = x / 10 ** e;
  if (mant >= 9.95) {
    mant /= 10;
    e += 1;
  }
  return `${mant.toFixed(1)}e${String(e).replace('-', '−')}`;
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** log N(x; m, s²). */
export const logNormal = (x: number, m: number, s: number) => -0.5 * ((x - m) / s) ** 2 - Math.log(s) - LOG_SQRT_2PI;
export const normalPdf = (x: number, m: number, s: number) => Math.exp(logNormal(x, m, s));

/** log(e^a + e^b) estable. */
export function lse2(a: number, b: number): number {
  const m = Math.max(a, b);
  if (!Number.isFinite(m)) return m;
  return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
}

export function logSumExp(z: number[]): number {
  let m = -Infinity;
  for (const v of z) if (v > m) m = v;
  if (!Number.isFinite(m)) return m;
  let s = 0;
  for (const v of z) s += Math.exp(v - m);
  return m + Math.log(s);
}

/**
 * Nodos y pesos para E_{N(0,1)}[f(T)] por la regla del trapecio en [−6.5, 6.5]. Con un integrando gaussiano suave
 * la regla del trapecio converge exponencialmente: 66 nodos dan del orden de 10 cifras para funciones de crecimiento
 * cuadrático como log p.
 */
export const STD_NODES = (() => {
  const n = 66;
  const lo = -6.5;
  const h = 13 / (n - 1);
  const t: number[] = [];
  const w: number[] = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const ti = lo + i * h;
    const wi = Math.exp(-0.5 * ti * ti);
    t.push(ti);
    w.push(wi);
    s += wi;
  }
  return { t, w: w.map((v) => v / s) };
})();

/** E_{N(m, s²)}[f(X)] con los nodos de arriba. */
export function gaussExpect(f: (x: number) => number, m: number, s: number): number {
  const { t, w } = STD_NODES;
  let acc = 0;
  for (let i = 0; i < t.length; i++) acc += w[i] * f(m + s * t[i]);
  return acc;
}

/** Marcas «bonitas» de eje entre lo y hi con el paso dado. */
export function ticksBetween(lo: number, hi: number, step: number): number[] {
  const t: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) t.push(Math.round(v * 1e6) / 1e6);
  return t;
}

/** true tras montar en el navegador: para cálculos que solo deben hacerse en el cliente (muestreo, canvas). */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Cuantil q de un array ya ordenado (interpolación lineal). */
export function quantileSorted(a: Float64Array | number[], q: number): number {
  if (a.length === 0) return NaN;
  const pos = (a.length - 1) * q;
  const i = Math.floor(pos);
  const f = pos - i;
  return i + 1 < a.length ? a[i] * (1 - f) + a[i + 1] * f : a[i];
}

/** Estilos de texto SVG comunes. */
export const svgText = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' as const };
export const panelTitle = { fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.15rem 0 0.15rem 0.25rem' } as const;
