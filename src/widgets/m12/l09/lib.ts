/*
  Modelos explícitos de los interactivos de m12-l09 (el algoritmo EM en general).
  Todo es determinista: los datos son cuantiles exactos de normales (sin muestreo) o salen de rng(seed) del kit.

  1. Mezcla de un parámetro (EmBoundClimb): p(x | θ) = ½ N(x; 0, 1) + ½ N(x; θ, 1), solo θ desconocido.
     Datos: tres grupos de cuantiles de N(−s, 0.6²) (10 puntos), N(0, 0.6²) (14) y N(s, 0.6²) (12).
  2. Efectos aleatorios (FreeEnergyAscent): z_i ~ N(θ, 1), x_i | z_i ~ N(z_i, σ²). F(t, θ) es una cuadrática.
  3. Peso de una mezcla (EmConvergenceRate): p(x | π) = π N(x; −Δ/2, 1) + (1 − π) N(x; Δ/2, 1).
  4. Normal bivariante con x₂ incompleta (MissingDataEM).
*/
import type { CSSProperties } from 'react';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

/** Signo menos tipográfico en lecturas. */
export const minus = (s: string) => s.replace(/^-/, '−');
export const fx = (v: number, d = 3) => minus(v.toFixed(d));

/* ---------------- normal: densidad y cuantil ---------------- */

const LOG_SQRT_2PI = 0.5 * Math.log(2 * Math.PI);
export const logPhi = (z: number) => -LOG_SQRT_2PI - 0.5 * z * z;
export const phi = (z: number) => Math.exp(logPhi(z));

/** Cuantil de la normal estándar (algoritmo de Acklam, error relativo < 1.2e-9 tras un paso de Newton). */
export function normInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let x: number;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - pl) {
    const q = p - 0.5;
    const r = q * q;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  // un paso de Newton sobre Φ(x) = p con erfc
  const e = 0.5 * erfc(-x / Math.SQRT2) - p;
  const u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2);
  return x - u / (1 + (x * u) / 2);
}

function erfc(x: number): number {
  // Numerical Recipes (erfcc), error relativo < 1.2e-7
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}

/** m cuantiles equiespaciados de N(c, s²): c + s Φ⁻¹((j + ½)/m). */
export function quantGroup(c: number, s: number, m: number): number[] {
  return Array.from({ length: m }, (_, j) => c + s * normInv((j + 0.5) / m));
}

const logAddExp = (a: number, b: number) => (a > b ? a + Math.log1p(Math.exp(b - a)) : b + Math.log1p(Math.exp(a - b)));

/* ---------------- 1. mezcla de un parámetro ---------------- */

export function mixData(s: number): number[] {
  return [...quantGroup(-s, 0.6, 10), ...quantGroup(0, 0.6, 14), ...quantGroup(s, 0.6, 12)];
}

/** log p(x | θ) para ½ N(0, 1) + ½ N(θ, 1). */
export function mixLL(x: number[], th: number): number {
  let s = 0;
  for (const xi of x) s += Math.log(0.5) + logAddExp(logPhi(xi), logPhi(xi - th));
  return s;
}

/** Responsabilidades de la componente móvil: r_i(t) = σ(x_i t − t²/2). */
export function mixResp(x: number[], t: number): number[] {
  return x.map((xi) => 1 / (1 + Math.exp(-(xi * t - (t * t) / 2))));
}

/** Cota L(q_t, θ) = ℓ(t) − ½ Σ r_i(t) [(x_i − θ)² − (x_i − t)²]: una parábola en θ que toca ℓ en θ = t. */
export function mixBound(x: number[], r: number[], t: number, llT: number, th: number): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += r[i] * ((x[i] - th) ** 2 - (x[i] - t) ** 2);
  return llT - 0.5 * s;
}

/** Paso M: media ponderada por las responsabilidades. */
export function mixM(x: number[], r: number[]): number {
  let a = 0;
  let b = 0;
  for (let i = 0; i < x.length; i++) {
    a += r[i] * x[i];
    b += r[i];
  }
  return a / b;
}

/** Información observada −ℓ''(θ) e información completa Σ r_i(θ) en θ. */
export function mixInfo(x: number[], th: number): { obs: number; comp: number } {
  const r = mixResp(x, th);
  let obs = 0;
  let comp = 0;
  for (let i = 0; i < x.length; i++) {
    comp += r[i];
    obs += r[i] - r[i] * (1 - r[i]) * (x[i] - th) ** 2;
  }
  return { obs, comp };
}

/* ---------------- 2. efectos aleatorios: F(t, θ) cuadrática ---------------- */

/*
  z_i ~ N(θ, 1), x_i | z_i ~ N(z_i, σ²). Con q_t = p(z | x, t), por punto y salvo una constante:
  F(t, θ)/n = −½ (θ − c t − (1 − c) x̄)² − c² (x̄ − t)² / (2σ²),  c = σ²/(1 + σ²).
  Paso E: t ← θ. Paso M: θ ← c t + (1 − c) x̄. EM converge con tasa exacta c.
*/
export const XBAR = 2;
export const cOf = (s2: number) => s2 / (1 + s2);
export function reF(s2: number, t: number, th: number): number {
  const c = cOf(s2);
  return -0.5 * (th - c * t - (1 - c) * XBAR) ** 2 - (c * c * (XBAR - t) ** 2) / (2 * s2);
}
export function reGrad(s2: number, t: number, th: number): { dt: number; dth: number } {
  const c = cOf(s2);
  const u = th - c * t - (1 - c) * XBAR;
  return { dth: -u, dt: c * u + (c * c * (XBAR - t)) / s2 };
}
export const reM = (s2: number, t: number) => cOf(s2) * t + (1 - cOf(s2)) * XBAR;

/* ---------------- 3. peso de una mezcla ---------------- */

export function weightData(delta: number, w: number, n = 400): { x: number[]; f1: number[]; f2: number[] } {
  const n1 = Math.round(n * w);
  const x = [...quantGroup(-delta / 2, 1, n1), ...quantGroup(delta / 2, 1, n - n1)];
  return { x, f1: x.map((v) => phi(v + delta / 2)), f2: x.map((v) => phi(v - delta / 2)) };
}
export function weightEM(f1: number[], f2: number[], p: number): number {
  let s = 0;
  for (let i = 0; i < f1.length; i++) s += (p * f1[i]) / (p * f1[i] + (1 - p) * f2[i]);
  return s / f1.length;
}
export function weightLL(f1: number[], f2: number[], p: number): number {
  let s = 0;
  for (let i = 0; i < f1.length; i++) s += Math.log(p * f1[i] + (1 - p) * f2[i]);
  return s;
}
/** EMV de π por bisección sobre ℓ'(π), que es decreciente (ℓ es cóncava en π). */
export function weightMLE(f1: number[], f2: number[]): number {
  const d = (p: number) => {
    let s = 0;
    for (let i = 0; i < f1.length; i++) s += (f1[i] - f2[i]) / (p * f1[i] + (1 - p) * f2[i]);
    return s;
  };
  let lo = 1e-9;
  let hi = 1 - 1e-9;
  if (d(lo) <= 0) return lo;
  if (d(hi) >= 0) return hi;
  for (let k = 0; k < 80; k++) {
    const m = (lo + hi) / 2;
    if (d(m) > 0) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
/** Fracción de información faltante 1 − I_obs/I_c en π*: es la tasa lineal de EM. */
export function weightRate(f1: number[], f2: number[], p: number): number {
  let obs = 0;
  for (let i = 0; i < f1.length; i++) obs += ((f1[i] - f2[i]) / (p * f1[i] + (1 - p) * f2[i])) ** 2;
  const comp = f1.length / (p * (1 - p));
  return 1 - obs / comp;
}

/* ---------------- 4. normal bivariante con x₂ incompleta ---------------- */

export interface Gauss2 {
  m1: number;
  m2: number;
  s11: number;
  s12: number;
  s22: number;
}
export const rhoOf = (g: Gauss2) => g.s12 / Math.sqrt(g.s11 * g.s22);

export function momentsOf(x1: number[], x2: number[]): Gauss2 {
  const n = x1.length;
  let a = 0;
  let b = 0;
  for (let i = 0; i < n; i++) {
    a += x1[i];
    b += x2[i];
  }
  const m1 = a / n;
  const m2 = b / n;
  let s11 = 0;
  let s12 = 0;
  let s22 = 0;
  for (let i = 0; i < n; i++) {
    s11 += (x1[i] - m1) ** 2;
    s12 += (x1[i] - m1) * (x2[i] - m2);
    s22 += (x2[i] - m2) ** 2;
  }
  return { m1, m2, s11: s11 / n, s12: s12 / n, s22: s22 / n };
}

/** EM para (μ, Σ) cuando x₂ falta en las filas con miss[i]; devuelve el estimador, las iteraciones y los valores imputados del último paso E. */
export function emMissing(x1: number[], x2: number[], miss: boolean[], maxIt = 2000, tol = 1e-10): { g: Gauss2; it: number; imp: number[] } {
  const n = x1.length;
  const obs1 = x1;
  const cc: number[] = [];
  for (let i = 0; i < n; i++) if (!miss[i]) cc.push(i);
  // arranque: medias y varianzas de los casos completos con correlación 0
  const c = momentsOf(cc.map((i) => x1[i]), cc.map((i) => x2[i]));
  let g: Gauss2 = { ...momentsOf(obs1, obs1), m2: c.m2, s22: c.s22, s12: 0 };
  let imp = x2.slice();
  let it = 0;
  for (; it < maxIt; it++) {
    const beta = g.s12 / g.s11;
    const v = g.s22 - (g.s12 * g.s12) / g.s11;
    let S1 = 0;
    let S2 = 0;
    let S11 = 0;
    let S12 = 0;
    let S22 = 0;
    imp = x2.slice();
    for (let i = 0; i < n; i++) {
      const a = x1[i];
      let b = x2[i];
      let extra = 0;
      if (miss[i]) {
        b = g.m2 + beta * (a - g.m1);
        extra = v;
        imp[i] = b;
      }
      S1 += a;
      S2 += b;
      S11 += a * a;
      S12 += a * b;
      S22 += b * b + extra;
    }
    const m1 = S1 / n;
    const m2 = S2 / n;
    const ng: Gauss2 = { m1, m2, s11: S11 / n - m1 * m1, s12: S12 / n - m1 * m2, s22: S22 / n - m2 * m2 };
    const delta = Math.max(Math.abs(ng.m2 - g.m2), Math.abs(ng.s12 - g.s12), Math.abs(ng.s22 - g.s22));
    g = ng;
    if (delta < tol) {
      it++;
      break;
    }
  }
  return { g, it, imp };
}

/** Elipse de nivel k (k desviaciones de Mahalanobis) de una normal bivariante. */
export function ellipse(g: Gauss2, k = 2, m = 72): [number, number][] {
  const tr = g.s11 + g.s22;
  const det = g.s11 * g.s22 - g.s12 * g.s12;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + disc;
  const l2 = Math.max(1e-12, tr / 2 - disc);
  const ang = Math.abs(g.s12) < 1e-12 ? (g.s11 >= g.s22 ? 0 : Math.PI / 2) : Math.atan2(l1 - g.s11, g.s12);
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  return Array.from({ length: m + 1 }, (_, j) => {
    const u = (2 * Math.PI * j) / m;
    const a = k * Math.sqrt(l1) * Math.cos(u);
    const b = k * Math.sqrt(l2) * Math.sin(u);
    return [g.m1 + a * ca - b * sa, g.m2 + a * sa + b * ca] as [number, number];
  });
}
