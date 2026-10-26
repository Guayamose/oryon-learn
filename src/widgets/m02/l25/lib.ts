/*
  Utilidades compartidas por los interactivos de m02-l25 (bajo rango y ortogonalización en el deep learning).
  Formato numérico con signo menos tipográfico, ganchos de tamaño, álgebra densa mínima (QR, Jacobi simétrico,
  potencia) y las simulaciones que alimentan las figuras: buscador de rango aleatorizado, red lineal profunda y
  polinomios de Newton-Schulz.
*/
import { createElement, Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y sin "−0". */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Número para LaTeX (con "-" normal, que KaTeX convierte en menos). */
export function tn(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  return (Object.is(r, -0) ? 0 : r).toFixed(digits);
}

/** Notación científica compacta y legible: 3.2·10⁻⁴. Para |x| en [0.01, 1000) usa decimales. */
export function sci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 0.01 && a < 1000) return num(x, a >= 100 ? 0 : a >= 10 ? 1 : digits);
  const e = Math.floor(Math.log10(a));
  const m = x / 10 ** e;
  const sup: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  const es = String(e).split('').map((c) => sup[c] ?? c).join('');
  return `${num(m, 1)}·10${es}`;
}

/** Redondea una coordenada de píxel a centésimas (evita discrepancias de hidratación entre Node y el navegador). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Ganchos                                                             */
/* ------------------------------------------------------------------ */

export function useNarrow(query = '(max-width: 560px)'): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, [query]);
  return narrow;
}

/** Ancho real del elemento (para paneles SVG propios que deben encoger en móvil). */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 600) {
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

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Renderiza sus hijos solo en el cliente (para contenido calculado que no debe hidratarse desde el HTML del servidor). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Estilo de las etiquetas pequeñas de los paneles SVG propios. */
export const svgText = {
  fontFamily: 'var(--font-sans)',
  fontSize: 11.5,
  fill: 'var(--ink-2)',
  fontVariantNumeric: 'tabular-nums',
} as const;

/* ------------------------------------------------------------------ */
/* Álgebra densa mínima (vectores como Float64Array)                   */
/* ------------------------------------------------------------------ */

export type Vec = Float64Array;

export const dot = (a: Vec, b: Vec) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/**
 * Base ortonormal del espacio generado por las columnas (Gram-Schmidt modificado con reortogonalización, que en
 * doble precisión da columnas ortogonales hasta el redondeo). Las columnas numéricamente dependientes se descartan.
 */
export function orth(cols: Vec[]): Vec[] {
  const Q: Vec[] = [];
  for (const c of cols) {
    const v = Float64Array.from(c);
    const n0 = Math.sqrt(dot(v, v));
    for (let pass = 0; pass < 2; pass++)
      for (const q of Q) {
        const r = dot(q, v);
        for (let i = 0; i < v.length; i++) v[i] -= r * q[i];
      }
    const n = Math.sqrt(dot(v, v));
    if (n > 1e-12 * Math.max(n0, 1e-300)) {
      for (let i = 0; i < v.length; i++) v[i] /= n;
      Q.push(v);
    }
  }
  return Q;
}

/**
 * Autovalores y autovectores de una matriz simétrica pequeña por el método de Jacobi cíclico.
 * Devuelve los autovalores en orden decreciente y los autovectores en las columnas de V (V[i][j], vector j).
 */
export function jacobiEig(S: number[][]): { w: number[]; V: number[][] } {
  const n = S.length;
  const A = S.map((r) => r.slice());
  const V: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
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
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => A[b][b] - A[a][a]);
  return { w: idx.map((i) => A[i][i]), V: V.map((row) => idx.map((i) => row[i])) };
}

/* ------------------------------------------------------------------ */
/* Buscador de rango aleatorizado sobre A = Σ (diagonal)               */
/* ------------------------------------------------------------------ */
/*
  Por la invariancia rotacional de la gaussiana, con A = UΣVᵀ el sketch VᵀΩ vuelve a ser gaussiano y el error
  ‖A − QQᵀA‖ tiene la misma distribución que con A = Σ. Por eso basta simular la matriz diagonal: la figura
  trabaja directamente en la base de los vectores singulares, donde se ve qué direcciones captura cada etapa.
*/

export type SpectrumKey = 'fast' | 'slow' | 'noise';
export const N_SPEC = 120;

export function spectrum(kind: SpectrumKey, N = N_SPEC): number[] {
  return Array.from({ length: N }, (_, i) => {
    const j = i + 1;
    if (kind === 'fast') return Math.exp(-(j - 1) / 5);
    if (kind === 'slow') return 1 / Math.sqrt(j);
    return j <= 10 ? 0.9 ** (j - 1) : 0.08; // rango bajo más ruido: diez modos y un suelo plano
  });
}

export interface RFStage {
  /** nombre de la etapa */
  label: string;
  /** columnas que se ven en esta etapa (Ω, AΩ, (AAᵀ)AΩ...), en la base singular */
  cols: Vec[];
  /** base ortonormal del espacio que generan */
  Q: Vec[];
}

/** λ_max de la matriz simétrica semidefinida Σ(I − QQᵀ)Σ por iteración de la potencia (Rayleigh). */
function residualNorm(sig: number[], Q: Vec[]): number {
  const N = sig.length;
  // y = Σ(I − QQᵀ)Σ x sin formar la matriz
  const apply = (x: Vec): Vec => {
    const z = new Float64Array(N);
    for (let i = 0; i < N; i++) z[i] = sig[i] * x[i];
    for (const q of Q) {
      const r = dot(q, z);
      for (let i = 0; i < N; i++) z[i] -= r * q[i];
    }
    for (let i = 0; i < N; i++) z[i] *= sig[i];
    return z;
  };
  let x = new Float64Array(N);
  const g = rng(7);
  for (let i = 0; i < N; i++) x[i] = g.normal();
  let lam = 0;
  for (let it = 0; it < 500; it++) {
    const y = apply(x);
    const ny = Math.sqrt(dot(y, y));
    if (ny < 1e-300) return 0;
    const newLam = dot(x, y) / dot(x, x);
    for (let i = 0; i < N; i++) x[i] = y[i] / ny;
    if (it > 20 && Math.abs(newLam - lam) <= 1e-12 * newLam) {
      lam = newLam;
      break;
    }
    lam = newLam;
  }
  return Math.sqrt(Math.max(lam, 0));
}

export interface RFResult {
  stages: RFStage[];
  /** σ̃ aproximados (los k mayores de la SVD pequeña de B = QᵀA) */
  approx: number[];
  /** ‖A − QQᵀA‖₂ con Q de k + p columnas */
  errRange: number;
  /** ‖A − Ã_k‖₂ con la SVD aleatorizada truncada a rango k */
  errK: number;
  /** ‖A − Ã_k‖_F */
  errKF: number;
  /** fracción capturada ‖Qᵀe_j‖² de cada dirección singular, por etapa */
  captured: number[][];
}

export function rangeFinder(sig: number[], k: number, p: number, q: number, seed: number): RFResult {
  const N = sig.length;
  const l = Math.min(N, k + p);
  const g = rng(seed);
  const omega: Vec[] = Array.from({ length: l }, () => {
    const v = new Float64Array(N);
    for (let i = 0; i < N; i++) v[i] = g.normal();
    return v;
  });
  const mulSig = (v: Vec, power = 1) => {
    const z = new Float64Array(N);
    for (let i = 0; i < N; i++) z[i] = v[i] * sig[i] ** power;
    return z;
  };
  const stages: RFStage[] = [{ label: 'Ω gaussiana', cols: omega, Q: orth(omega) }];
  let Y = omega.map((c) => mulSig(c));
  let Q = orth(Y);
  stages.push({ label: 'Y = AΩ', cols: Y, Q });
  for (let i = 1; i <= q; i++) {
    // subespacio: Q ← orth(A orth(Aᵀ Q)); con A = Σ diagonal es Σ² Q tras reortogonalizar
    const Z = orth(Q.map((c) => mulSig(c)));
    Y = Z.map((c) => mulSig(c));
    Q = orth(Y);
    stages.push({ label: i === 1 ? '(AAᵀ)AΩ' : `(AAᵀ)${superscript(i)}AΩ`, cols: Y, Q });
  }
  // SVD pequeña: B = QᵀΣ (l × N); BBᵀ = Σ_j σ_j² q_c[j] q_d[j]
  const m = Q.length;
  const BBt = Array.from({ length: m }, (_, a) =>
    Array.from({ length: m }, (_, b) => {
      let s = 0;
      for (let j = 0; j < N; j++) s += sig[j] * sig[j] * Q[a][j] * Q[b][j];
      return s;
    }),
  );
  const { w, V } = jacobiEig(BBt);
  const approx = w.slice(0, k).map((x) => Math.sqrt(Math.max(x, 0)));
  // Ũ_k = Q W_k: base de rango k de la aproximación truncada
  const Qk: Vec[] = [];
  for (let i = 0; i < Math.min(k, m); i++) {
    const v = new Float64Array(N);
    for (let c = 0; c < m; c++) {
      const coef = V[c][i];
      for (let j = 0; j < N; j++) v[j] += coef * Q[c][j];
    }
    Qk.push(v);
  }
  const fro2 = sig.reduce((s, x) => s + x * x, 0);
  let capturedK = 0;
  for (const qv of Qk) for (let j = 0; j < N; j++) capturedK += (qv[j] * sig[j]) ** 2;
  stages.push({ label: 'SVD pequeña (rango k)', cols: Qk, Q: Qk });
  const captured = stages.map((st) => {
    const c = new Array(N).fill(0);
    for (const qv of st.Q) for (let j = 0; j < N; j++) c[j] += qv[j] * qv[j];
    return c;
  });
  return {
    stages,
    approx,
    errRange: residualNorm(sig, Q),
    errK: residualNorm(sig, Qk),
    errKF: Math.sqrt(Math.max(fro2 - capturedK, 0)),
    captured,
  };
}

function superscript(i: number) {
  const sup = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
  return String(i)
    .split('')
    .map((c) => sup[Number(c)])
    .join('');
}

/* ------------------------------------------------------------------ */
/* Red lineal profunda: descenso por gradiente sobre ½‖S − W_L···W_1‖² */
/* ------------------------------------------------------------------ */

export type Mat = number[][];

export const matmul = (A: Mat, B: Mat): Mat => {
  const n = A.length;
  const m = B[0].length;
  const kk = B.length;
  const C: Mat = Array.from({ length: n }, () => new Array(m).fill(0));
  for (let i = 0; i < n; i++)
    for (let t = 0; t < kk; t++) {
      const a = A[i][t];
      if (a === 0) continue;
      const Bt = B[t];
      const Ci = C[i];
      for (let j = 0; j < m; j++) Ci[j] += a * Bt[j];
    }
  return C;
};
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

export const DLN_S = [4, 3, 2, 1];
export const DLN_D = 8;

export interface DLNTrace {
  /** instantes muestreados */
  t: number[];
  /** fuerza de cada modo u_α(t) = (W_L···W_1)_{αα} */
  modes: number[][];
  /** pérdida ½‖S − P‖²_F */
  loss: number[];
  /** producto P(t) en cada instante muestreado (8 × 8) */
  P: Mat[];
  /** horizonte simulado */
  T: number;
}

/** Horizonte suficiente para ver aprender el modo más débil (s = 1), según la teoría de la red alineada. */
export function dlnHorizon(depth: number, g: number): number {
  if (depth === 1) return 6;
  if (depth === 2) return Math.max(5, (1.25 * Math.log(1 / (g * g))) / 2 + 2.5);
  return Math.max(8, 2.2 / g + 4);
}

/**
 * Entrena por descenso por gradiente (paso pequeño, aproximación del flujo de gradiente) una red lineal de
 * profundidad 1, 2 o 3 y anchura 8 sobre el objetivo S = diag(4, 3, 2, 1, 0, 0, 0, 0), con entradas blanqueadas.
 * Pesos iniciales gaussianos de desviación g/√fan_in. Con S diagonal, los modos singulares son los ejes.
 */
export function simulateDLN(depth: number, g: number, seed = 3, samples = 160): DLNTrace {
  const d = DLN_D;
  const S: Mat = eye(d).map((r, i) => r.map((x) => (i < DLN_S.length ? x * DLN_S[i] : 0)));
  const R = rng(seed);
  const Ws: Mat[] = Array.from({ length: depth }, () => Array.from({ length: d }, () => Array.from({ length: d }, () => R.normal(0, g / Math.sqrt(d)))));
  const T = dlnHorizon(depth, g);
  const dt = 0.01;
  const steps = Math.ceil(T / dt);
  const every = Math.max(1, Math.floor(steps / samples));
  const out: DLNTrace = { t: [], modes: DLN_S.map(() => []), loss: [], P: [], T };
  const prod = (list: Mat[]) => list.reduce((acc, W) => matmul(W, acc), eye(d));
  for (let it = 0; it <= steps; it++) {
    const P = prod(Ws);
    const E = S.map((r, i) => r.map((x, j) => x - P[i][j]));
    if (it % every === 0 || it === steps) {
      out.t.push(it * dt);
      DLN_S.forEach((_, a) => out.modes[a].push(P[a][a]));
      let L = 0;
      for (const r of E) for (const x of r) L += x * x;
      out.loss.push(L / 2);
      out.P.push(P);
    }
    if (it === steps) break;
    // ∂L/∂W_i = −(W_L···W_{i+1})ᵀ E (W_{i−1}···W_1)ᵀ
    const grads = Ws.map((_, i) => {
      const after = prod(Ws.slice(i + 1));
      const before = prod(Ws.slice(0, i));
      return matmul(matmul(transpose(after), E), transpose(before));
    });
    for (let i = 0; i < depth; i++) {
      const W = Ws[i];
      const G = grads[i];
      for (let a = 0; a < d; a++) for (let b = 0; b < d; b++) W[a][b] += dt * G[a][b];
    }
  }
  return out;
}

/**
 * Predicción analítica de Saxe et al. para una red alineada y equilibrada: cada modo evoluciona por separado como
 * u̇ = N u^{2 − 2/N} (s − u), con u(0) = u0. Se integra con RK4 en los instantes pedidos.
 */
export function saxeCurve(s: number, depth: number, u0: number, ts: number[]): number[] {
  const f = (u: number) => depth * Math.max(u, 0) ** (2 - 2 / depth) * (s - u);
  const out: number[] = [];
  let u = u0;
  let t = 0;
  for (const target of ts) {
    while (t < target - 1e-12) {
      const h = Math.min(0.005, target - t);
      const k1 = f(u);
      const k2 = f(u + (h / 2) * k1);
      const k3 = f(u + (h / 2) * k2);
      const k4 = f(u + h * k3);
      u += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
      t += h;
    }
    out.push(u);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Polinomios de Newton-Schulz                                          */
/* ------------------------------------------------------------------ */

export type Coeffs = [number, number, number];
export const CUBIC: Coeffs = [1.5, -0.5, 0];
export const MUON: Coeffs = [3.4445, -4.775, 2.0315];
export const nsPoly = (c: Coeffs, s: number) => c[0] * s + c[1] * s ** 3 + c[2] * s ** 5;
