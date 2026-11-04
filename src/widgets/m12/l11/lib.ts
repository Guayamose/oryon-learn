/*
  Utilidades de los interactivos de m12-l11 (PCA en alta dimensión y PCA robusta).
  Álgebra lineal densa en Float64Array (fila mayor): autovalores y autovectores de matrices simétricas
  (tridiagonalización de Householder + QL implícito, la versión de JAMA), covarianzas, SVD fina vía la
  matriz de Gram, umbralizaciones; y piezas de presentación SVG compartidas.
*/
import { createElement as h, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

export type Rng = { uniform: () => number; normal: (mu?: number, sigma?: number) => number; int: (lo: number, hi: number) => number };

/* ------------------------------------------------------------------ */
/* Álgebra lineal                                                      */
/* ------------------------------------------------------------------ */

/**
 * Autodescomposición de una matriz simétrica n×n (fila mayor). Devuelve los autovalores en orden
 * DECRECIENTE y, si se piden, los autovectores en las columnas de `vectors` (vectors[k * n + j] es la
 * componente k del autovector j).
 */
export function symEig(A: Float64Array, n: number, wantVectors = false): { values: Float64Array; vectors: Float64Array | null } {
  const V: Float64Array[] = Array.from({ length: n }, (_, i) => A.slice(i * n, i * n + n));
  const d = new Float64Array(n);
  const e = new Float64Array(n);
  // tred2
  for (let j = 0; j < n; j++) d[j] = V[n - 1][j];
  for (let i = n - 1; i > 0; i--) {
    let scale = 0;
    let hh = 0;
    for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
    if (scale === 0) {
      e[i] = d[i - 1];
      for (let j = 0; j < i; j++) {
        d[j] = V[i - 1][j];
        V[i][j] = 0;
        V[j][i] = 0;
      }
    } else {
      for (let k = 0; k < i; k++) {
        d[k] /= scale;
        hh += d[k] * d[k];
      }
      let f = d[i - 1];
      let g = Math.sqrt(hh);
      if (f > 0) g = -g;
      e[i] = scale * g;
      hh -= f * g;
      d[i - 1] = f - g;
      for (let j = 0; j < i; j++) e[j] = 0;
      for (let j = 0; j < i; j++) {
        f = d[j];
        V[j][i] = f;
        g = e[j] + V[j][j] * f;
        for (let k = j + 1; k <= i - 1; k++) {
          g += V[k][j] * d[k];
          e[k] += V[k][j] * f;
        }
        e[j] = g;
      }
      f = 0;
      for (let j = 0; j < i; j++) {
        e[j] /= hh;
        f += e[j] * d[j];
      }
      const hh2 = f / (hh + hh);
      for (let j = 0; j < i; j++) e[j] -= hh2 * d[j];
      for (let j = 0; j < i; j++) {
        f = d[j];
        g = e[j];
        for (let k = j; k <= i - 1; k++) V[k][j] -= f * e[k] + g * d[k];
        d[j] = V[i - 1][j];
        V[i][j] = 0;
      }
    }
    d[i] = hh;
  }
  for (let i = 0; i < n - 1; i++) {
    V[n - 1][i] = V[i][i];
    V[i][i] = 1;
    const hh = d[i + 1];
    if (hh !== 0) {
      for (let k = 0; k <= i; k++) d[k] = V[k][i + 1] / hh;
      for (let j = 0; j <= i; j++) {
        let g = 0;
        for (let k = 0; k <= i; k++) g += V[k][i + 1] * V[k][j];
        for (let k = 0; k <= i; k++) V[k][j] -= g * d[k];
      }
    }
    for (let k = 0; k <= i; k++) V[k][i + 1] = 0;
  }
  for (let j = 0; j < n; j++) {
    d[j] = V[n - 1][j];
    V[n - 1][j] = 0;
  }
  V[n - 1][n - 1] = 1;
  e[0] = 0;
  // tql2
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  let f = 0;
  let tst1 = 0;
  const eps = 2 ** -52;
  for (let l = 0; l < n; l++) {
    tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
    let m = l;
    while (m < n - 1) {
      if (Math.abs(e[m]) <= eps * tst1) break;
      m++;
    }
    if (m > l) {
      let iter = 0;
      do {
        iter++;
        let g = d[l];
        let p = (d[l + 1] - g) / (2 * e[l]);
        let r = Math.hypot(p, 1);
        if (p < 0) r = -r;
        d[l] = e[l] / (p + r);
        d[l + 1] = e[l] * (p + r);
        const dl1 = d[l + 1];
        let hh = g - d[l];
        for (let i = l + 2; i < n; i++) d[i] -= hh;
        f += hh;
        p = d[m];
        let c = 1;
        let c2 = c;
        let c3 = c;
        const el1 = e[l + 1];
        let s = 0;
        let s2 = 0;
        for (let i = m - 1; i >= l; i--) {
          c3 = c2;
          c2 = c;
          s2 = s;
          g = c * e[i];
          hh = c * p;
          r = Math.hypot(p, e[i]);
          e[i + 1] = s * r;
          s = e[i] / r;
          c = p / r;
          p = c * d[i] - s * g;
          d[i + 1] = hh + s * (c * g + s * d[i]);
          if (wantVectors)
            for (let k = 0; k < n; k++) {
              hh = V[k][i + 1];
              V[k][i + 1] = s * V[k][i] + c * hh;
              V[k][i] = c * V[k][i] - s * hh;
            }
        }
        p = (-s * s2 * c3 * el1 * e[l]) / dl1;
        e[l] = s * p;
        d[l] = c * p;
      } while (Math.abs(e[l]) > eps * tst1 && iter < 60);
    }
    d[l] = d[l] + f;
    e[l] = 0;
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => d[b] - d[a]);
  const values = new Float64Array(n);
  order.forEach((o, i) => (values[i] = d[o]));
  let vectors: Float64Array | null = null;
  if (wantVectors) {
    vectors = new Float64Array(n * n);
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) vectors[k * n + j] = V[k][order[j]];
  }
  return { values, vectors };
}

/** Covarianza muestral d×d (dividiendo por n) de las filas de X (n×d), centrando por columnas. */
export function covariance(X: Float64Array, n: number, d: number, center = true): Float64Array {
  const mu = new Float64Array(d);
  if (center) {
    for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) mu[j] += X[i * d + j];
    for (let j = 0; j < d; j++) mu[j] /= n;
  }
  const S = new Float64Array(d * d);
  const row = new Float64Array(d);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) row[j] = X[i * d + j] - mu[j];
    for (let a = 0; a < d; a++) {
      const ra = row[a];
      if (ra === 0) continue;
      const off = a * d;
      for (let b = a; b < d; b++) S[off + b] += ra * row[b];
    }
  }
  for (let a = 0; a < d; a++)
    for (let b = a; b < d; b++) {
      const v = S[a * d + b] / n;
      S[a * d + b] = v;
      S[b * d + a] = v;
    }
  return S;
}

/** Matriz rows×cols de normales estándar. */
export function gaussMatrix(r: Rng, rows: number, cols: number): Float64Array {
  const out = new Float64Array(rows * cols);
  for (let i = 0; i < out.length; i++) out[i] = r.normal();
  return out;
}

/** k columnas ortonormales en R^d (Gram-Schmidt de gaussianas); devuelve d×k fila mayor. */
export function orthonormal(r: Rng, d: number, k: number): Float64Array {
  const U = new Float64Array(d * k);
  for (let j = 0; j < k; j++) {
    const v = new Float64Array(d);
    for (let i = 0; i < d; i++) v[i] = r.normal();
    for (let q = 0; q < j; q++) {
      let dot = 0;
      for (let i = 0; i < d; i++) dot += v[i] * U[i * k + q];
      for (let i = 0; i < d; i++) v[i] -= dot * U[i * k + q];
    }
    let nv = 0;
    for (let i = 0; i < d; i++) nv += v[i] * v[i];
    nv = Math.sqrt(nv);
    for (let i = 0; i < d; i++) U[i * k + j] = v[i] / nv;
  }
  return U;
}

/** SVD fina de M (n1×n2, n1 >= n2) a partir de la autodescomposición de M^T M. Valores en orden decreciente. */
export function thinSvd(M: Float64Array, n1: number, n2: number): { s: Float64Array; U: Float64Array; V: Float64Array } {
  const G = new Float64Array(n2 * n2);
  for (let i = 0; i < n1; i++) {
    const off = i * n2;
    for (let a = 0; a < n2; a++) {
      const ma = M[off + a];
      if (ma === 0) continue;
      for (let b = a; b < n2; b++) G[a * n2 + b] += ma * M[off + b];
    }
  }
  for (let a = 0; a < n2; a++) for (let b = 0; b < a; b++) G[a * n2 + b] = G[b * n2 + a];
  const { values, vectors } = symEig(G, n2, true);
  const V = vectors as Float64Array;
  const s = new Float64Array(n2);
  for (let j = 0; j < n2; j++) s[j] = Math.sqrt(Math.max(0, values[j]));
  const U = new Float64Array(n1 * n2);
  for (let i = 0; i < n1; i++)
    for (let j = 0; j < n2; j++) {
      if (s[j] < 1e-12) continue;
      let acc = 0;
      for (let k = 0; k < n2; k++) acc += M[i * n2 + k] * V[k * n2 + j];
      U[i * n2 + j] = acc / s[j];
    }
  return { s, U, V };
}

/** Umbralización de valores singulares: devuelve D_t(M) y el rango resultante. */
export function svt(M: Float64Array, n1: number, n2: number, t: number): { L: Float64Array; rank: number } {
  const { s, U, V } = thinSvd(M, n1, n2);
  const L = new Float64Array(n1 * n2);
  let rank = 0;
  for (let j = 0; j < n2; j++) {
    const sj = s[j] - t;
    if (sj <= 0) continue;
    rank++;
    for (let i = 0; i < n1; i++) {
      const ui = U[i * n2 + j] * sj;
      if (ui === 0) continue;
      for (let k = 0; k < n2; k++) L[i * n2 + k] += ui * V[k * n2 + j];
    }
  }
  return { L, rank };
}

/** Umbral suave elemento a elemento. */
export const soft = (x: number, t: number) => (x > t ? x - t : x < -t ? x + t : 0);

/** Bordes de Marchenko-Pastur con gamma = d/n y varianza s2. */
export const mpEdges = (g: number, s2 = 1): [number, number] => [s2 * (1 - Math.sqrt(g)) ** 2, s2 * (1 + Math.sqrt(g)) ** 2];

/** Límite BBP del mayor autovalor para una espiga beta (modelo I + beta u u^T); null si no supera sqrt(gamma). */
export const bbpLimit = (beta: number, g: number) => (beta > Math.sqrt(g) ? (1 + beta) * (1 + g / beta) : null);

/** Solapamiento al cuadrado límite <v1, u>^2 en la transición BBP. */
export const bbpOverlap = (beta: number, g: number) => (beta > Math.sqrt(g) ? (1 - g / (beta * beta)) / (1 + g / beta) : 0);

/** Coeficiente de Gavish-Donoho lambda*(beta) para matrices m×n con beta = m/n <= 1 y sigma conocida. */
export const gdCoef = (b: number) => Math.sqrt(2 * (b + 1) + (8 * b) / (b + 1 + Math.sqrt(b * b + 14 * b + 1)));

/* ------------------------------------------------------------------ */
/* Presentación                                                        */
/* ------------------------------------------------------------------ */

const p2 = (x: number) => Math.round(x * 100) / 100;

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0 || 1)) * (p1 - p0));

export const logScaleOf = (d0: number, d1: number, p0: number, p1: number): Scale => {
  const l0 = Math.log10(d0);
  const l1 = Math.log10(d1);
  return (v) => p2(p0 + ((Math.log10(Math.max(v, d0 * 1e-3)) - l0) / (l1 - l0 || 1)) * (p1 - p0));
};

export const minus = (s: string) => (s.startsWith('-') ? `−${s.slice(1)}` : s);

export function linearTicks(lo: number, hi: number, target = 5): { v: number; label: string }[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const m = raw / pow;
  const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * pow;
  const out: { v: number; label: string }[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const vv = Number(v.toPrecision(10));
    out.push({ v: vv, label: minus(String(Math.abs(vv) < 1e-12 ? 0 : Number(vv.toPrecision(6)))) });
  }
  return out;
}

/** Marcas de una escala logarítmica: 1, 2, 3, 5 por década dentro de [lo, hi] (o solo 1 si `decades`). */
export function logTicks(lo: number, hi: number, decades = false): { v: number; label: string }[] {
  const out: { v: number; label: string }[] = [];
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++)
    for (const m of decades ? [1] : [1, 2, 3, 5]) {
      const v = m * 10 ** e;
      if (v >= lo * 0.999 && v <= hi * 1.001) out.push({ v, label: String(Number(v.toPrecision(6))) });
    }
  return out;
}

/** Texto SVG con halo del color de fondo. */
export function SvgText({
  x,
  y,
  children,
  anchor = 'start',
  color = 'var(--ink-2)',
  size = 11,
  weight = 600,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  size?: number;
  weight?: number;
}) {
  return h(
    'text',
    {
      x: p2(x),
      y: p2(y),
      textAnchor: anchor,
      style: { ...TXT, fontSize: size, fontWeight: weight, fill: color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' },
    },
    children,
  );
}
