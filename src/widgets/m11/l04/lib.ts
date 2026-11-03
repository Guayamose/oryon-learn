// Utilidades numéricas de m11-l04 (ridge): estandarización, SVD de Jacobi unilateral, ridge por SVD, LOOCV y GCV cerradas.
import DATA from './data.json';

export interface Dataset {
  /** nombres de las columnas */
  names: string[];
  /** matriz de diseño estandarizada y centrada (n × p), sin columna de unos */
  Z: number[][];
  /** respuesta centrada */
  yc: number[];
  ybar: number;
  mu: number[];
  s: number[];
}

/** Estandariza por columnas con media y desviación típica poblacional (ddof = 0, como StandardScaler). */
export function standardize(X: number[][], y: number[], names: string[]): Dataset {
  const n = X.length;
  const p = X[0].length;
  const mu = Array.from({ length: p }, (_, j) => X.reduce((a, r) => a + r[j], 0) / n);
  const s = Array.from({ length: p }, (_, j) => {
    const v = X.reduce((a, r) => a + (r[j] - mu[j]) ** 2, 0) / n;
    return v > 0 ? Math.sqrt(v) : 1;
  });
  const Z = X.map((r) => r.map((v, j) => (v - mu[j]) / s[j]));
  const ybar = y.reduce((a, b) => a + b, 0) / n;
  return { names, Z, yc: y.map((v) => v - ybar), ybar, mu, s };
}

/** Fila de monomios x, x², ..., x^deg (sin el 1: el término independiente va aparte). */
export const monoRow = (x: number, deg: number) => Array.from({ length: deg }, (_, k) => x ** (k + 1));

/** Datos de diabetes (sklearn, scaled=False): todos o los m primeros pacientes. */
export function diabetes(m?: number): Dataset {
  const D = DATA.diabetes;
  const X = m ? D.X.slice(0, m) : D.X;
  const y = m ? D.y.slice(0, m) : D.y;
  return standardize(X, y, D.names);
}

/** Polinomio de grado 15 sobre los 15 puntos de la lección: x equiespaciado, y = sin(2πx) + 0.3 ε (semilla 0 de NumPy). */
export const POLY = DATA.poly as { x: number[]; y: number[]; sigma: number; degree: number; seed: number };
export function polyData(): Dataset {
  const X = POLY.x.map((x) => monoRow(x, POLY.degree));
  return standardize(X, POLY.y, Array.from({ length: POLY.degree }, (_, k) => `x^${k + 1}`));
}

export interface SVD {
  /** columnas de U (cada una de longitud n) */
  U: number[][];
  /** valores singulares, de mayor a menor */
  d: number[];
  /** columnas de V (cada una de longitud p) */
  V: number[][];
}

/**
 * SVD reducida por Jacobi unilateral (Hestenes) sobre las columnas de A (n × p, con n ≥ p).
 * Tiene precisión relativa alta también en los valores singulares diminutos, que es lo que necesita el polinomio de grado 15.
 */
export function svdJacobi(A: number[][]): SVD {
  const n = A.length;
  const p = A[0].length;
  const W: number[][] = Array.from({ length: p }, (_, j) => A.map((r) => r[j]));
  const V: number[][] = Array.from({ length: p }, (_, j) => Array.from({ length: p }, (_, i) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 80; sweep++) {
    let rotated = false;
    for (let i = 0; i < p - 1; i++) {
      for (let j = i + 1; j < p; j++) {
        const wi = W[i];
        const wj = W[j];
        let a = 0;
        let b = 0;
        let g = 0;
        for (let k = 0; k < n; k++) {
          a += wi[k] * wi[k];
          b += wj[k] * wj[k];
          g += wi[k] * wj[k];
        }
        if (a === 0 || b === 0 || Math.abs(g) <= 1e-15 * Math.sqrt(a * b)) continue;
        rotated = true;
        const zeta = (b - a) / (2 * g);
        const t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let k = 0; k < n; k++) {
          const x = wi[k];
          const y = wj[k];
          wi[k] = c * x - s * y;
          wj[k] = s * x + c * y;
        }
        const vi = V[i];
        const vj = V[j];
        for (let k = 0; k < p; k++) {
          const x = vi[k];
          const y = vj[k];
          vi[k] = c * x - s * y;
          vj[k] = s * x + c * y;
        }
      }
    }
    if (!rotated) break;
  }
  const d = W.map((w) => Math.sqrt(w.reduce((acc, v) => acc + v * v, 0)));
  const order = d.map((_, j) => j).sort((a, b) => d[b] - d[a]);
  const dmax = d[order[0]] || 1;
  return {
    d: order.map((j) => d[j]),
    U: order.map((j) => (d[j] > 1e-300 && d[j] > 1e-14 * dmax ? W[j].map((v) => v / d[j]) : W[j].map(() => 0))),
    V: order.map((j) => V[j]),
  };
}

/** Valores singulares que cuentan como no nulos (rango numérico). */
export const isNonzero = (d: number, d1: number) => d > 1e-13 * d1;

export interface RidgeFit {
  lam: number;
  /** factores de encogimiento f_j = d_j² / (d_j² + λ) */
  f: number[];
  df: number;
  coef: number[];
  fitted: number[];
  /** diagonal de la matriz sombrero con el término independiente: h_ii = 1/n + Σ_j f_j u_ij² */
  h: number[];
  /** residuos dejando uno fuera, por la fórmula e_i / (1 − h_ii) */
  loo: number[];
  cv: number;
  /** error típico de la media de los e_(−i)²: desviación típica muestral / √n */
  se: number;
  gcv: number;
  norm: number;
}

/** Proyecciones u_jᵀ y_c. */
export const projections = (svd: SVD, yc: number[]) => svd.U.map((u) => u.reduce((a, v, i) => a + v * yc[i], 0));

/** Ridge con término independiente sin penalizar, a partir de una sola SVD de la matriz centrada. */
export function ridgeFit(svd: SVD, yc: number[], uy: number[], lam: number): RidgeFit {
  const n = yc.length;
  const p = svd.V[0].length;
  const d1 = svd.d[0];
  const f = svd.d.map((d) => (isNonzero(d, d1) ? (d * d) / (d * d + lam) : 0));
  const coef = new Array(p).fill(0);
  const fitted = new Array(n).fill(0);
  const h = new Array(n).fill(1 / n);
  svd.d.forEach((d, j) => {
    if (f[j] === 0) return;
    const c = (f[j] / d) * uy[j];
    const v = svd.V[j];
    for (let k = 0; k < p; k++) coef[k] += c * v[k];
    const u = svd.U[j];
    const g = f[j] * uy[j];
    for (let i = 0; i < n; i++) {
      fitted[i] += g * u[i];
      h[i] += f[j] * u[i] * u[i];
    }
  });
  const loo = yc.map((y, i) => (y - fitted[i]) / (1 - h[i]));
  const sq = loo.map((e) => e * e);
  const cv = sq.reduce((a, b) => a + b, 0) / n;
  const varSq = sq.reduce((a, b) => a + (b - cv) ** 2, 0) / (n - 1);
  const df = f.reduce((a, b) => a + b, 0);
  const rss = yc.reduce((a, y, i) => a + (y - fitted[i]) ** 2, 0);
  const gcv = rss / n / (1 - (df + 1) / n) ** 2;
  return { lam, f, df, coef, fitted, h, loo, cv, se: Math.sqrt(varSq / n), gcv, norm: Math.hypot(...coef) };
}

export const logspace = (a: number, b: number, m: number) => Array.from({ length: m }, (_, i) => 10 ** (a + ((b - a) * i) / (m - 1)));

/** Formato de λ en notación científica corta: 3.2e−4, 0.018, 280. */
export function fmtLam(l: number): string {
  if (l === 0) return '0';
  const e = Math.floor(Math.log10(l));
  if (e >= -2 && e <= 3) return String(Number(l.toPrecision(2)));
  const m = l / 10 ** e;
  return `${Number(m.toFixed(1))}e${e < 0 ? '−' : ''}${Math.abs(e)}`;
}

/** Superíndice para etiquetas de eje 10^k. */
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const pow10 = (k: number) => `10${String(k).split('').map((c) => SUP[c] ?? c).join('')}`;

/** Resuelve el sistema simétrico definido positivo M x = b por Cholesky (M pequeña). */
export function cholSolve(M: number[][], b: number[]): number[] {
  const p = b.length;
  const L: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
  for (let i = 0; i < p; i++) {
    for (let j = 0; j <= i; j++) {
      let s = M[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) L[i][i] = Math.sqrt(Math.max(s, 1e-300));
      else L[i][j] = s / L[j][j];
    }
  }
  const z = new Array(p).fill(0);
  for (let i = 0; i < p; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i][k] * z[k];
    z[i] = s / L[i][i];
  }
  const x = new Array(p).fill(0);
  for (let i = p - 1; i >= 0; i--) {
    let s = z[i];
    for (let k = i + 1; k < p; k++) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
}
