/*
  Utilidades numéricas de m12-l13 (ICA): momentos, contraste log cosh, blanqueado, FastICA simétrica e índice de Amari.
  Todo es determinista: los datos de los interactivos salen de modelos explícitos con rng(semilla) del kit.
*/
import type { CSSProperties } from 'react';

export type Mat = number[][];
export type Vec = number[];

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

/** E[log cosh(ν)] con ν ~ N(0, 1), calculado por cuadratura (celda de la lección). */
export const E_LOGCOSH_GAUSS = 0.3745672075;

/** log cosh(u) estable para |u| grande. */
export const logcosh = (u: number) => {
  const a = Math.abs(u);
  return a + Math.log1p(Math.exp(-2 * a)) - Math.LN2;
};

/** Media, desviación típica, asimetría y curtosis en exceso (momentos muestrales con divisor n). */
export function moments(y: ArrayLike<number>) {
  const n = y.length;
  let m = 0;
  for (let i = 0; i < n; i++) m += y[i];
  m /= n;
  let m2 = 0;
  let m3 = 0;
  let m4 = 0;
  for (let i = 0; i < n; i++) {
    const d = y[i] - m;
    const d2 = d * d;
    m2 += d2;
    m3 += d2 * d;
    m4 += d2 * d2;
  }
  m2 /= n;
  m3 /= n;
  m4 /= n;
  const sd = Math.sqrt(m2);
  return { mean: m, sd, skew: m3 / (sd * sd * sd), kurt: m4 / (m2 * m2) - 3 };
}

/** Aproximación de negentropía de Hyvärinen sin la constante: (E[G(y)] − E[G(ν)])² con G = log cosh, sobre y estandarizada. */
export function negentropyLogcosh(y: ArrayLike<number>) {
  const { mean, sd } = moments(y);
  let s = 0;
  for (let i = 0; i < y.length; i++) s += logcosh((y[i] - mean) / sd);
  const d = s / y.length - E_LOGCOSH_GAUSS;
  return d * d;
}

export const matMul = (A: Mat, B: Mat): Mat => A.map((r) => B[0].map((_, j) => r.reduce((s, a, k) => s + a * B[k][j], 0)));
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

export function det(A: Mat): number {
  const n = A.length;
  const M = A.map((r) => r.slice());
  let d = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) return 0;
    if (p !== c) {
      [M[p], M[c]] = [M[c], M[p]];
      d = -d;
    }
    d *= M[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k < n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return d;
}

/** Autodescomposición de una matriz simétrica por Jacobi: S = E diag(lam) Eᵀ (columnas de E = autovectores). */
export function symEig(S: Mat): { lam: Vec; E: Mat } {
  const n = S.length;
  const A = S.map((r) => r.slice());
  const E = eye(n);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] * A[p][q];
    if (off < 1e-24) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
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
          const ekp = E[k][p];
          const ekq = E[k][q];
          E[k][p] = c * ekp - s * ekq;
          E[k][q] = s * ekp + c * ekq;
        }
      }
  }
  return { lam: A.map((r, i) => r[i]), E };
}

/** Potencia simétrica S^a de una matriz simétrica definida positiva. */
export function symPow(S: Mat, a: number): Mat {
  const { lam, E } = symEig(S);
  const n = S.length;
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => lam.reduce((s, l, k) => s + E[i][k] * Math.pow(Math.max(l, 1e-300), a) * E[j][k], 0)));
}

/**
 * Centrado y blanqueado ZCA de unos datos dados por filas (cols[i] es la variable i, de longitud n).
 * Devuelve la media, la matriz V = C^{-1/2} y los datos blanqueados por variable.
 */
export function whiten(cols: Float64Array[], nUse?: number) {
  const d = cols.length;
  const n = nUse ?? cols[0].length;
  const mean = cols.map((c) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += c[i];
    return s / n;
  });
  const C: Mat = Array.from({ length: d }, () => new Array(d).fill(0));
  for (let a = 0; a < d; a++)
    for (let b = a; b < d; b++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += (cols[a][i] - mean[a]) * (cols[b][i] - mean[b]);
      C[a][b] = C[b][a] = s / n;
    }
  const V = symPow(C, -0.5);
  return { mean, V, C };
}

/** Aplica y = M (x − m) a datos por variable (todas las muestras). */
export function applyAffine(M: Mat, cols: Float64Array[], m?: Vec): Float64Array[] {
  const d = M.length;
  const n = cols[0].length;
  const out = Array.from({ length: d }, () => new Float64Array(n));
  for (let i = 0; i < n; i++)
    for (let a = 0; a < d; a++) {
      let s = 0;
      for (let b = 0; b < cols.length; b++) s += M[a][b] * (cols[b][i] - (m ? m[b] : 0));
      out[a][i] = s;
    }
  return out;
}

/** Ortogonalización simétrica W ← (W Wᵀ)^{-1/2} W. */
export const symOrth = (W: Mat): Mat => matMul(symPow(matMul(W, transpose(W)), -0.5), W);

/**
 * FastICA simétrica con G = log cosh sobre datos blanqueados Z (por variable, usa las nUse primeras muestras).
 * Devuelve la matriz ortogonal W (filas = direcciones) y las iteraciones.
 */
export function fasticaSym(Z: Float64Array[], W0: Mat, nUse?: number, maxIter = 200, tol = 1e-8) {
  const d = Z.length;
  const n = nUse ?? Z[0].length;
  let W = symOrth(W0);
  let it = 0;
  for (; it < maxIter; it++) {
    const Wn: Mat = Array.from({ length: d }, () => new Array(d).fill(0));
    for (let p = 0; p < d; p++) {
      let gp = 0;
      const acc = new Array(d).fill(0);
      for (let i = 0; i < n; i++) {
        let y = 0;
        for (let b = 0; b < d; b++) y += W[p][b] * Z[b][i];
        const t = Math.tanh(y);
        gp += 1 - t * t;
        for (let b = 0; b < d; b++) acc[b] += Z[b][i] * t;
      }
      for (let b = 0; b < d; b++) Wn[p][b] = acc[b] / n - (gp / n) * W[p][b];
    }
    const Wo = symOrth(Wn);
    let conv = 0;
    for (let p = 0; p < d; p++) {
      const c = Math.abs(Wo[p].reduce((s, v, b) => s + v * W[p][b], 0));
      conv = Math.max(conv, Math.abs(1 - c));
    }
    W = Wo;
    if (conv < tol) {
      it++;
      break;
    }
  }
  return { W, iters: it };
}

/** Índice de Amari normalizado en [0, 1] de la matriz global P = W A: 0 si y solo si P es permutación por diagonal. */
export function amariIndex(P: Mat): number {
  const d = P.length;
  const Q = P.map((r) => r.map(Math.abs));
  let s = 0;
  for (let i = 0; i < d; i++) {
    const mx = Math.max(...Q[i]);
    s += Q[i].reduce((a, v) => a + v / mx, 0) - 1;
  }
  for (let j = 0; j < d; j++) {
    const col = Q.map((r) => r[j]);
    const mx = Math.max(...col);
    s += col.reduce((a, v) => a + v / mx, 0) - 1;
  }
  return s / (2 * d * (d - 1));
}

/** Correlación de Pearson entre dos señales (primeras n muestras). */
export function corr(a: ArrayLike<number>, b: ArrayLike<number>, n = a.length) {
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    sab += x * y;
    saa += x * x;
    sbb += y * y;
  }
  return sab / Math.sqrt(saa * sbb);
}

/* ---------- Una unidad en 2D: punto fijo de FastICA frente a ascenso por gradiente ---------- */

export type Contrast = 'logcosh' | 'kurt';
const gFun = (c: Contrast, u: number) => (c === 'kurt' ? u * u * u : Math.tanh(u));
const gDer = (c: Contrast, u: number) => {
  if (c === 'kurt') return 3 * u * u;
  const t = Math.tanh(u);
  return 1 - t * t;
};
const GFun = (c: Contrast, u: number) => (c === 'kurt' ? (u * u * u * u) / 4 : logcosh(u));
/** E[G(ν)] con ν ~ N(0, 1): 3/4 para G = u⁴/4 y 0.37457 para log cosh. */
export const EG_GAUSS: Record<Contrast, number> = { kurt: 0.75, logcosh: E_LOGCOSH_GAUSS };

/** Estadísticos de y = wᵀz para w = (cos a, sen a): E[G(y)], E[z g(y)] y E[g'(y)]. */
export function unitStats(Z: Float64Array[], w: [number, number], c: Contrast) {
  const n = Z[0].length;
  let eG = 0;
  let eg1 = 0;
  let eg2 = 0;
  let egp = 0;
  for (let i = 0; i < n; i++) {
    const y = w[0] * Z[0][i] + w[1] * Z[1][i];
    const gy = gFun(c, y);
    eG += GFun(c, y);
    eg1 += Z[0][i] * gy;
    eg2 += Z[1][i] * gy;
    egp += gDer(c, y);
  }
  return { eG: eG / n, ezg: [eg1 / n, eg2 / n] as [number, number], egp: egp / n };
}

const unit = (v: [number, number]): [number, number] => {
  const r = Math.hypot(v[0], v[1]);
  return [v[0] / r, v[1] / r];
};

/** Iteración de punto fijo: w ← E[z g(wᵀz)] − E[g'(wᵀz)] w, normalizada. */
export function fixedPointStep(Z: Float64Array[], w: [number, number], c: Contrast): [number, number] {
  const st = unitStats(Z, w, c);
  return unit([st.ezg[0] - st.egp * w[0], st.ezg[1] - st.egp * w[1]]);
}

/** Ascenso por gradiente proyectado con paso fijo sobre γ E[G(wᵀz)], γ = signo(E[G(y)] − E[G(ν)]). */
export function gradientStep(Z: Float64Array[], w: [number, number], c: Contrast, eta: number): [number, number] {
  const st = unitStats(Z, w, c);
  const gam = Math.sign(st.eG - EG_GAUSS[c]) || 1;
  return unit([w[0] + eta * gam * st.ezg[0], w[1] + eta * gam * st.ezg[1]]);
}

/** Ángulo (grados) entre las rectas generadas por u y v (ignora el signo). */
export const lineAngle = (u: [number, number], v: [number, number]) => {
  const c = Math.min(1, Math.abs(u[0] * v[0] + u[1] * v[1]));
  const s = Math.abs(u[0] * v[1] - u[1] * v[0]);
  return (Math.atan2(s, c) * 180) / Math.PI;
};

/** Densidad N(0, 1). */
export const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
