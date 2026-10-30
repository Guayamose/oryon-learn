// Utilidades de m06-l27: álgebra lineal densa pequeña (matrices como arrays de filas), descomposición espectral
// simétrica de Jacobi, modelos de coste de los optimizadores y ganchos para cálculos solo en el cliente.
import { useEffect, useState } from 'react';
import { rng } from '@/widgets/kit';

export type Mat = number[][];

export const zeros = (m: number, n: number): Mat => Array.from({ length: m }, () => new Array(n).fill(0));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const T = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));
export function mul(A: Mat, B: Mat): Mat {
  const m = A.length;
  const k = B.length;
  const n = B[0].length;
  const C = zeros(m, n);
  for (let i = 0; i < m; i++)
    for (let p = 0; p < k; p++) {
      const a = A[i][p];
      if (a === 0) continue;
      const Bp = B[p];
      const Ci = C[i];
      for (let j = 0; j < n; j++) Ci[j] += a * Bp[j];
    }
  return C;
}
export const add = (A: Mat, B: Mat, s = 1): Mat => A.map((r, i) => r.map((v, j) => v + s * B[i][j]));
export const scale = (A: Mat, s: number): Mat => A.map((r) => r.map((v) => v * s));
export const frob = (A: Mat) => Math.sqrt(A.reduce((s, r) => s + r.reduce((t, v) => t + v * v, 0), 0));
export const dotM = (A: Mat, B: Mat) => A.reduce((s, r, i) => s + r.reduce((t, v, j) => t + v * B[i][j], 0), 0);
export const outer = (u: number[], v: number[]): Mat => u.map((a) => v.map((b) => a * b));
/** Producto de Kronecker A ⊗ B. */
export function kron(A: Mat, B: Mat): Mat {
  const p = B.length;
  const q = B[0].length;
  const C = zeros(A.length * p, A[0].length * q);
  for (let i = 0; i < A.length; i++)
    for (let j = 0; j < A[0].length; j++)
      for (let k = 0; k < p; k++) for (let l = 0; l < q; l++) C[i * p + k][j * q + l] = A[i][j] * B[k][l];
  return C;
}

/** Descomposición espectral de una matriz simétrica por el método de Jacobi cíclico: A = V diag(w) Vᵀ. */
export function eigSym(A0: Mat): { w: number[]; V: Mat } {
  const n = A0.length;
  const A = A0.map((r) => r.slice());
  const V = eye(n);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    let diag = 0;
    for (let i = 0; i < n; i++) {
      diag += A[i][i] * A[i][i];
      for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    }
    if (off <= 1e-26 * (diag + 1e-300)) break;
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        const apq = A[p][q];
        if (Math.abs(apq) < 1e-300) continue;
        const theta = (A[q][q] - A[p][p]) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p];
          const vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
  }
  return { w: A.map((r, i) => r[i]), V };
}

/** Potencia matricial S^p de una simétrica semidefinida, con amortiguamiento relativo: autovalores w + rel·máx(w). */
export function symPow(S: Mat, p: number, rel = 1e-4): Mat {
  const { w, V } = eigSym(S);
  const wmax = Math.max(...w.map((x) => Math.max(x, 0)), 1e-300);
  const f = w.map((x) => Math.pow(Math.max(x, 0) + rel * wmax + 1e-300, p));
  return V.map((r) => r.map((_, j) => r.reduce((s, vik, k) => s + vik * f[k] * V[j][k], 0)));
}

/** Autovalores generalizados de (F, K) con K definida positiva: los de K^{-1/2} F K^{-1/2}. */
export function genEig(F: Mat, K: Mat): number[] {
  const Kih = symPow(K, -0.5, 0);
  return eigSym(mul(mul(Kih, F), Kih)).w.sort((a, b) => a - b);
}

/** Matriz ortogonal aleatoria (Gram-Schmidt de una gaussiana), reproducible. */
export function randOrth(n: number, seed: number): Mat {
  const r = rng(seed);
  const cols: number[][] = [];
  for (let j = 0; j < n; j++) {
    let v = Array.from({ length: n }, () => r.normal());
    for (const c of cols) {
      const d = v.reduce((s, x, i) => s + x * c[i], 0);
      v = v.map((x, i) => x - d * c[i]);
    }
    const nv = Math.hypot(...v);
    cols.push(v.map((x) => x / nv));
  }
  return T(cols);
}

/** Simétrica definida positiva Q diag(1 … 1/κ) Qᵀ con espectro geométrico. */
export function spd(n: number, kappa: number, Q: Mat): Mat {
  const lam = Array.from({ length: n }, (_, i) => Math.pow(kappa, -i / (n - 1)));
  return Q.map((r) => r.map((_, j) => r.reduce((s, qik, k) => s + qik * lam[k] * Q[j][k], 0)));
}

/** Gancho: true solo tras montar en el navegador. Los cálculos con aleatoriedad o muy largos se hacen después. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Valor calculado en el cliente con un pequeño retardo (los deslizadores no bloquean la página mientras se mueven). */
export function useDeferred<T>(compute: () => T, deps: unknown[], delay = 60): T | null {
  const [v, setV] = useState<T | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setV(compute()), delay);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return v;
}

/** Color divergente de un valor en [−1, 1] con los tokens --div-*. */
export function divColor(v: number): string {
  const a = Math.min(1, Math.abs(v));
  const p = Math.round(Math.pow(a, 0.75) * 100);
  return `color-mix(in srgb, ${v >= 0 ? 'var(--div-pos)' : 'var(--div-neg)'} ${p}%, var(--div-mid))`;
}

/** Número compacto: 3 cifras significativas, notación científica legible fuera de [1e−3, 1e5). */
export function sci(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return '∞';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e5) return (Math.round(v * 10 ** digits) / 10 ** digits).toString().replace('-', '−');
  const e = Math.floor(Math.log10(a));
  const m = v / Math.pow(10, e);
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const exp = String(Math.abs(e)).split('').map((ch) => SUP[Number(ch)]).join('');
  return `${m.toFixed(1).replace('-', '−')}·10${e < 0 ? '⁻' : ''}${exp}`;
}

/** Igual que sci pero en LaTeX. */
export function texSci(v: number, digits = 1): string {
  if (!Number.isFinite(v)) return '\\infty';
  const a = Math.abs(v);
  if (a >= 1e-2 && a < 1e4) return (Math.round(v * 10 ** digits) / 10 ** digits).toString();
  const e = Math.floor(Math.log10(a));
  return `${(v / Math.pow(10, e)).toFixed(digits)}\\cdot 10^{${e}}`;
}

/* ------------------------------------------------------------------ */
/* Modelo de coste por paso (FLOPs de una capa d × d con B tokens)     */
/* ------------------------------------------------------------------ */

export type ZooId = 'sgd' | 'adam' | 'shampoo' | 'soap' | 'muon';

/**
 * FLOPs del optimizador por paso para una capa d × d, contando solo productos matriciales (lo elemento a elemento es
 * despreciable en FLOPs). Constantes aproximadas:
 *  - Shampoo: estadísticas L += GGᵀ y R += GᵀG (4d³), aplicar L^{-1/4} G R^{-1/4} (4d³) y, cada k pasos, dos
 *    descomposiciones espectrales simétricas (≈ 10d³ cada una).
 *  - SOAP: estadísticas (4d³), girar gradiente y momento a la base propia y deshacer el giro (12d³) y, cada k pasos,
 *    una iteración de potencia con QR por lado (≈ 3.3d³ cada una).
 *  - Muon: 5 iteraciones de Newton-Schulz de 3 productos d × d (30d³).
 */
export function optFlops(id: ZooId, d: number, k: number): number {
  const d3 = d * d * d;
  switch (id) {
    case 'sgd':
    case 'adam':
      return 0;
    case 'shampoo':
      return 8 * d3 + (20 * d3) / k;
    case 'soap':
      return 16 * d3 + (6.7 * d3) / k;
    case 'muon':
      return 30 * d3;
  }
}
/** Coste relativo de un paso frente a uno de AdamW: 1 + FLOPs del optimizador / FLOPs de avance y retroceso (6 d² B). */
export const stepCost = (id: ZooId, d: number, B: number, k: number) => 1 + optFlops(id, d, k) / (6 * d * d * B);
