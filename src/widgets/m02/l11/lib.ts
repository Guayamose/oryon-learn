import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { matMul2, matVec2, inv2, svd2, norm2, type Mat2, type Vec2 } from '@/widgets/kit';

/*
  Utilidades compartidas por los interactivos de m02-l11 (diagonalización y dinámica lineal).
  Todo es 2x2 y en doble precisión: cada interacción cuesta microsegundos.
*/

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

/** true tras el primer efecto: evita discrepancias de hidratación en widgets con medidas. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Ancho observado de un elemento (ResizeObserver). */
export function useElementWidth<T extends HTMLElement>(initial = 600) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => {
      const nw = Math.round(e[0].contentRect.width);
      if (nw > 0) setW(nw);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/* ------------------------------------------------------------------ */
/* Álgebra 2x2                                                         */
/* ------------------------------------------------------------------ */

export const I2: Mat2 = [
  [1, 0],
  [0, 1],
];

export const cols = (a: Vec2, b: Vec2): Mat2 => [
  [a[0], b[0]],
  [a[1], b[1]],
];

export const addM = (a: Mat2, b: Mat2): Mat2 => [
  [a[0][0] + b[0][0], a[0][1] + b[0][1]],
  [a[1][0] + b[1][0], a[1][1] + b[1][1]],
];

export const scaleM = (a: Mat2, s: number): Mat2 => [
  [a[0][0] * s, a[0][1] * s],
  [a[1][0] * s, a[1][1] * s],
];

/** A = V diag(l1, l2) V⁻¹ (V con columnas independientes). */
export function fromEigen(V: Mat2, l1: number, l2: number): Mat2 {
  const Vi = inv2(V) ?? I2;
  return matMul2(matMul2(V, [
    [l1, 0],
    [0, l2],
  ]), Vi);
}

/** A = P [[a, −b], [b, a]] P⁻¹: autovalores a ± bi, giro de ángulo arg y factor |λ| en la base P. */
export function fromComplex(P: Mat2, a: number, b: number): Mat2 {
  const Pi = inv2(P) ?? I2;
  return matMul2(matMul2(P, [
    [a, -b],
    [b, a],
  ]), Pi);
}

/** Matriz compañera de x'' = tr·x' − det·x en variables (posición, velocidad). */
export const companion = (tr: number, det: number): Mat2 => [
  [0, 1],
  [-det, tr],
];

/** Potencia A^k por cuadrados sucesivos (k entero ≥ 0). */
export function powM(A: Mat2, k: number): Mat2 {
  let R = I2;
  let B = A;
  let n = Math.max(0, Math.floor(k));
  while (n > 0) {
    if (n & 1) R = matMul2(R, B);
    B = matMul2(B, B);
    n >>= 1;
  }
  return R;
}

/** e^{tA} en forma cerrada para 2x2: e^{τt}[c(t) I + s(t) (A − τI)], con τ = tr/2 y δ = τ² − det. */
export function expm2(A: Mat2, t = 1): Mat2 {
  const tau = (A[0][0] + A[1][1]) / 2;
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const delta = tau * tau - det;
  let c: number;
  let s: number;
  if (delta > 1e-14) {
    const r = Math.sqrt(delta);
    c = Math.cosh(r * t);
    s = Math.sinh(r * t) / r;
  } else if (delta < -1e-14) {
    const r = Math.sqrt(-delta);
    c = Math.cos(r * t);
    s = Math.sin(r * t) / r;
  } else {
    c = 1;
    s = t;
  }
  const e = Math.exp(tau * t);
  const N: Mat2 = [
    [A[0][0] - tau, A[0][1]],
    [A[1][0], A[1][1] - tau],
  ];
  return scaleM(addM(scaleM(I2, c), scaleM(N, s)), e);
}

/** Norma espectral ‖A‖₂ (mayor valor singular). */
export const opNorm = (A: Mat2) => svd2(A).s[0];

/** Número de condición κ₂ de una 2x2. */
export function cond2(A: Mat2) {
  const { s } = svd2(A);
  return s[1] > 0 ? s[0] / s[1] : Infinity;
}

/** Trayectoria discreta x_{k+1} = A x_k hasta n pasos; se corta si escapa de |x| > cap. */
export function iterate(A: Mat2, x0: Vec2, n: number, cap = 60): Vec2[] {
  const out: Vec2[] = [x0];
  let x = x0;
  for (let k = 0; k < n; k++) {
    x = matVec2(A, x);
    out.push(x);
    if (norm2(x) > cap || norm2(x) < 1e-4) break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (n: number) => String(n).split('').map((ch) => SUP[ch] ?? ch).join('');

/** Número con signo menos tipográfico y notación científica compacta cuando hace falta. */
export function fmtG(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const a = Math.abs(x);
  let s: string;
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) {
    const e = Math.floor(Math.log10(a));
    const m = x / 10 ** e;
    s = `${m.toFixed(Math.max(0, digits - 2))}×10${sup(e)}`;
  } else s = Number(x.toPrecision(digits)).toString();
  return s.replace('-', '−');
}

/** Igual que fmtG pero en LaTeX. */
export function texG(x: number, digits = 3): string {
  const a = Math.abs(x);
  if (a !== 0 && Number.isFinite(x) && (a >= 1e5 || a < 1e-3)) {
    const e = Math.floor(Math.log10(a));
    const m = x / 10 ** e;
    return `${m.toFixed(Math.max(0, digits - 2))} \\times 10^{${e}}`;
  }
  return Number(x.toPrecision(digits)).toString();
}

/** Número complejo a ± bi en LaTeX con d decimales. */
export function texComplex(a: number, b: number, d = 2): string {
  const re = a.toFixed(d);
  if (Math.abs(b) < 0.5 * 10 ** -d) return re;
  return `${re} ${b < 0 ? '-' : '+'} ${Math.abs(b).toFixed(d)}i`;
}

/** Puntos de una circunferencia (para el círculo unidad y familias de órbitas). */
export function circle(r: number, c: Vec2 = [0, 0], n = 160): Vec2[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)] as Vec2;
  });
}
