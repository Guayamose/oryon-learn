/*
  Utilidades compartidas por los interactivos de m11-l13 (kernels, SVM no lineal, SVR y Nyström).
  Contiene: un resolvedor SMO genérico (el de LIBSVM con selección del par de máxima violación) para el SVM y la SVR,
  kernels, autovalores de matrices simétricas por Jacobi, k-means, la raíz pseudoinversa de Nyström, generadores de
  datos con semilla, curvas de nivel por cuadrados en marcha y mezcla de colores para los mapas en canvas.
  Todo es determinista: la aleatoriedad sale de rng(seed) del kit.
*/
import { useEffect, useState } from 'react';
import { rng as kitRng } from '@/widgets/kit';

/**
 * true tras el montaje en el cliente. Las geometrías que salen de optimizaciones iterativas (SMO, curvas de nivel)
 * pueden diferir en el último bit entre el servidor y el navegador; se dibujan solo en el cliente para que la
 * hidratación no encuentre atributos distintos.
 */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export { useNarrow, useWidth, num, pct, clamp, r2 } from '@/widgets/kit';
export type Rng = ReturnType<typeof kitRng>;
export const makeRng = kitRng;
export type P2 = [number, number];

/** Número con signo menos tipográfico. */
export const sn = (x: number, digits = 2) => {
  const s = x.toFixed(digits);
  return s.startsWith('-') && Number(s) !== 0 ? `−${s.slice(1)}` : s.replace(/^-/, '');
};

/** Número en notación compacta: 0.0123 → 1.23e−2 cuando es muy pequeño o muy grande. */
export const sci = (x: number, digits = 2) => {
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-2 && a < 1e4) return sn(x, digits);
  const e = Math.floor(Math.log10(a));
  const m = x / 10 ** e;
  return `${sn(m, digits - 1)}e${e < 0 ? '−' : ''}${Math.abs(e)}`;
};

/** Potencia de 10 en texto legible para deslizadores logarítmicos. */
export const fmtPow = (log10v: number) => {
  const v = 10 ** log10v;
  const k = Math.round(log10v);
  if (Math.abs(log10v - k) < 1e-9) return k >= 0 ? String(10 ** k) : (10 ** k).toFixed(-k);
  if (v >= 100) return String(Math.round(v));
  if (v >= 1) return v.toFixed(v < 10 ? 2 : 1);
  return v.toPrecision(2);
};

/* ------------------------------------------------------------------ */
/* Kernels                                                             */
/* ------------------------------------------------------------------ */

export const sqd = (a: P2, b: P2) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
export const rbf = (a: P2, b: P2, g: number) => Math.exp(-g * sqd(a, b));
export const poly2 = (a: P2, b: P2) => (a[0] * b[0] + a[1] * b[1] + 1) ** 2;

/** Matriz de Gram n×n (fila mayor) de una función k sobre los puntos X. */
export function gram(X: P2[], k: (a: P2, b: P2) => number): Float64Array {
  const n = X.length;
  const K = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      const v = k(X[i], X[j]);
      K[i * n + j] = v;
      K[j * n + i] = v;
    }
  return K;
}

/** Matriz de distancias al cuadrado (para reutilizarla con varios γ). */
export function sqDistMatrix(X: P2[]): Float64Array {
  return gram(X, sqd);
}

export function rbfFromD2(D2: Float64Array, g: number): Float64Array {
  const K = new Float64Array(D2.length);
  for (let i = 0; i < D2.length; i++) K[i] = Math.exp(-g * D2[i]);
  return K;
}

/* ------------------------------------------------------------------ */
/* SMO genérico (LIBSVM, selección del par de máxima violación)        */
/* ------------------------------------------------------------------ */

/**
 * Resuelve  min ½ aᵀQa + pᵀa  s.a.  0 ≤ a ≤ C,  sᵀa = 0,  con s ∈ {+1, −1}.
 * Q (N×N, fila mayor) debe ser semidefinida positiva en el subespacio de trabajo; si el término cuadrático del par
 * sale ≤ 0 (kernel no válido) se sustituye por un valor pequeño, como hace LIBSVM, y el resultado ya no es un óptimo.
 * Devuelve a, el término independiente b (decisión Σ s_i a_i k(x_i, x) + b) y las iteraciones.
 */
export function smoSolve(Q: Float64Array, N: number, p: Float64Array, s: Float64Array, C: number, tol = 1e-3, maxIter = 40000) {
  const a = new Float64Array(N);
  const G = Float64Array.from(p);
  let it = 0;
  let converged = false;
  const isUp = (t: number) => (s[t] > 0 ? a[t] < C : a[t] > 0);
  const isLow = (t: number) => (s[t] > 0 ? a[t] > 0 : a[t] < C);
  while (it < maxIter) {
    let i = -1;
    let j = -1;
    let gmax = -Infinity;
    let gmin = Infinity;
    for (let t = 0; t < N; t++) {
      const m = -s[t] * G[t];
      if (isUp(t) && m > gmax) {
        gmax = m;
        i = t;
      }
      if (isLow(t) && m < gmin) {
        gmin = m;
        j = t;
      }
    }
    if (i < 0 || j < 0 || gmax - gmin < tol) {
      converged = true;
      break;
    }
    let quad = Q[i * N + i] + Q[j * N + j] - 2 * s[i] * s[j] * Q[i * N + j];
    if (quad <= 1e-12) quad = 1e-12;
    let t = (gmax - gmin) / quad;
    const ti = s[i] > 0 ? C - a[i] : a[i];
    const tj = s[j] > 0 ? a[j] : C - a[j];
    t = Math.min(t, ti, tj);
    const di = s[i] * t;
    const dj = -s[j] * t;
    a[i] += di;
    a[j] += dj;
    // recorte numérico a la caja
    if (a[i] < 1e-14) a[i] = 0;
    if (a[j] < 1e-14) a[j] = 0;
    if (a[i] > C - 1e-14) a[i] = C;
    if (a[j] > C - 1e-14) a[j] = C;
    const ri = i * N;
    const rj = j * N;
    for (let k = 0; k < N; k++) G[k] += Q[ri + k] * di + Q[rj + k] * dj;
    it++;
  }
  // término independiente: media de −s_i G_i sobre las variables libres
  let sum = 0;
  let cnt = 0;
  let ub = -Infinity;
  let lb = Infinity;
  for (let t = 0; t < N; t++) {
    const m = -s[t] * G[t];
    if (a[t] > 1e-12 && a[t] < C - 1e-12) {
      sum += m;
      cnt++;
    }
    if (isUp(t)) ub = Math.max(ub, m);
    if (isLow(t)) lb = Math.min(lb, m);
  }
  const b = cnt > 0 ? sum / cnt : Number.isFinite(ub) && Number.isFinite(lb) ? (ub + lb) / 2 : Number.isFinite(ub) ? ub : Number.isFinite(lb) ? lb : 0;
  return { a, b, iters: it, converged };
}

export interface SvcModel {
  /** coeficientes α_i y_i */
  coef: Float64Array;
  alpha: Float64Array;
  b: number;
  nSV: number;
  nBound: number;
  iters: number;
  converged: boolean;
}

/** SVM de margen blando sobre una matriz de Gram K (n×n) con etiquetas ±1. */
export function fitSVC(K: Float64Array, y: number[], C: number, tol = 1e-3): SvcModel {
  const n = y.length;
  const Q = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) Q[i * n + j] = y[i] * y[j] * K[i * n + j];
  const p = new Float64Array(n).fill(-1);
  const s = Float64Array.from(y);
  const r = smoSolve(Q, n, p, s, C, tol);
  const coef = new Float64Array(n);
  let nSV = 0;
  let nBound = 0;
  for (let i = 0; i < n; i++) {
    coef[i] = r.a[i] * y[i];
    if (r.a[i] > 1e-9) nSV++;
    if (r.a[i] >= C - 1e-9) nBound++;
  }
  return { coef, alpha: r.a, b: r.b, nSV, nBound, iters: r.iters, converged: r.converged };
}

export interface SvrModel {
  /** coeficientes β_i = α_i − α*_i */
  beta: Float64Array;
  b: number;
  iters: number;
}

/** SVR ε-insensible sobre K (n×n): 2n variables (α, α*), como en LIBSVM. */
export function fitSVR(K: Float64Array, y: number[], C: number, eps: number, tol = 1e-3): SvrModel {
  const n = y.length;
  const N = 2 * n;
  const Q = new Float64Array(N * N);
  const s = new Float64Array(N);
  const p = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    s[i] = i < n ? 1 : -1;
    p[i] = i < n ? eps - y[i] : eps + y[i - n];
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) Q[i * N + j] = s[i] * s[j] * K[(i % n) * n + (j % n)];
  const r = smoSolve(Q, N, p, s, C, tol, 60000);
  const beta = new Float64Array(n);
  for (let i = 0; i < n; i++) beta[i] = r.a[i] - r.a[i + n];
  return { beta, b: r.b, iters: r.iters };
}

/* ------------------------------------------------------------------ */
/* Álgebra lineal pequeña                                              */
/* ------------------------------------------------------------------ */

/**
 * Autovalores (ascendentes) y autovectores (columnas de V, fila mayor) de una simétrica n×n por Jacobi cíclico.
 * Adecuado para n ≲ 80.
 */
export function eigSym(A0: Float64Array, n: number, wantVectors = true): { w: Float64Array; V: Float64Array } {
  const A = Float64Array.from(A0);
  const V = new Float64Array(wantVectors ? n * n : 0);
  if (wantVectors) for (let i = 0; i < n; i++) V[i * n + i] = 1;
  let scale = 0;
  for (let i = 0; i < n * n; i++) scale = Math.max(scale, Math.abs(A[i]));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p * n + q] ** 2;
    if (off <= (1e-15 * (scale || 1)) ** 2) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        const apq = A[p * n + q];
        if (Math.abs(apq) < 1e-300) continue;
        const app = A[p * n + p];
        const aqq = A[q * n + q];
        const theta = (aqq - app) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const sv = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k * n + p];
          const akq = A[k * n + q];
          A[k * n + p] = c * akp - sv * akq;
          A[k * n + q] = sv * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p * n + k];
          const aqk = A[q * n + k];
          A[p * n + k] = c * apk - sv * aqk;
          A[q * n + k] = sv * apk + c * aqk;
        }
        if (wantVectors)
          for (let k = 0; k < n; k++) {
            const vkp = V[k * n + p];
            const vkq = V[k * n + q];
            V[k * n + p] = c * vkp - sv * vkq;
            V[k * n + q] = sv * vkp + c * vkq;
          }
      }
  }
  const idx = Array.from({ length: n }, (_, i) => i).sort((i, j) => A[i * n + i] - A[j * n + j]);
  const w = Float64Array.from(idx.map((i) => A[i * n + i]));
  if (!wantVectors) return { w, V };
  const Vs = new Float64Array(n * n);
  idx.forEach((src, dst) => {
    for (let k = 0; k < n; k++) Vs[k * n + dst] = V[k * n + src];
  });
  return { w, V: Vs };
}

/**
 * Raíz pseudoinversa de K_mm para Nyström: T = U Λ^{−1/2} con los autovalores mayores que rtol·λ_max,
 * de modo que las features son F = K_nm T y F Fᵀ = K_nm K_mm⁺ K_mn. Devuelve T (m×r, fila mayor) y r.
 */
export function nystromMap(Kmm: Float64Array, m: number, rtol = 1e-10): { T: Float64Array; r: number } {
  const { w, V } = eigSym(Kmm, m, true);
  const wmax = w[m - 1];
  const keep: number[] = [];
  for (let i = 0; i < m; i++) if (w[i] > rtol * wmax) keep.push(i);
  const r = keep.length;
  const T = new Float64Array(m * r);
  keep.forEach((col, c) => {
    const s = 1 / Math.sqrt(w[col]);
    for (let k = 0; k < m; k++) T[k * r + c] = V[k * m + col] * s;
  });
  return { T, r };
}

/** k-means de Lloyd con inicialización k-means++ (semilla fija). */
export function kmeans(X: P2[], m: number, g: Rng, iters = 25): P2[] {
  const n = X.length;
  const C: P2[] = [X[Math.floor(g.uniform() * n)]];
  const d = X.map((x) => sqd(x, C[0]));
  while (C.length < m) {
    const tot = d.reduce((u, v) => u + v, 0);
    let r = g.uniform() * tot;
    let pick = n - 1;
    for (let i = 0; i < n; i++) {
      r -= d[i];
      if (r <= 0) {
        pick = i;
        break;
      }
    }
    C.push(X[pick]);
    for (let i = 0; i < n; i++) d[i] = Math.min(d[i], sqd(X[i], X[pick]));
  }
  const cen: P2[] = C.map((c) => [c[0], c[1]]);
  const lab = new Int32Array(n);
  for (let t = 0; t < iters; t++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bd = Infinity;
      for (let k = 0; k < m; k++) {
        const v = sqd(X[i], cen[k]);
        if (v < bd) {
          bd = v;
          best = k;
        }
      }
      if (lab[i] !== best || t === 0) {
        if (lab[i] !== best) changed = true;
        lab[i] = best;
      }
    }
    const sx = new Float64Array(m);
    const sy = new Float64Array(m);
    const cnt = new Float64Array(m);
    for (let i = 0; i < n; i++) {
      sx[lab[i]] += X[i][0];
      sy[lab[i]] += X[i][1];
      cnt[lab[i]]++;
    }
    for (let k = 0; k < m; k++) if (cnt[k] > 0) cen[k] = [sx[k] / cnt[k], sy[k] / cnt[k]];
    if (!changed && t > 0) break;
  }
  return cen;
}

/** Muestra sin reemplazo de m índices de 0..n−1 (Fisher-Yates parcial). */
export function sampleIdx(n: number, m: number, g: Rng): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < Math.min(m, n); i++) {
    const j = i + Math.floor(g.uniform() * (n - i));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a.slice(0, Math.min(m, n));
}

/* ------------------------------------------------------------------ */
/* Datos (modelos explícitos con semilla)                              */
/* ------------------------------------------------------------------ */

export interface LPt {
  x: number;
  y: number;
  c: 1 | -1;
}

/** Dos lunas entrelazadas (como make_moons), escaladas a [−2.4, 2.4] × [−1.6, 1.6]. pow > 1 concentra los puntos en un extremo. */
export function moons(n: number, noise: number, g: Rng, pow = 1): LPt[] {
  const out: LPt[] = [];
  for (let i = 0; i < n; i++) {
    const t = Math.PI * g.uniform() ** pow;
    const c = i % 2 === 0 ? 1 : -1;
    const x = c === 1 ? Math.cos(t) : 1 - Math.cos(t);
    const y = c === 1 ? Math.sin(t) : 0.5 - Math.sin(t);
    out.push({ x: (x - 0.5 + noise * g.normal()) * 1.6, y: (y - 0.25 + noise * g.normal()) * 1.6, c });
  }
  return out;
}

/** Anillos concéntricos: clase +1 dentro (radio ≈ 1), clase −1 fuera (radio ≈ 2.1). */
export function rings(n: number, g: Rng): LPt[] {
  const out: LPt[] = [];
  for (let i = 0; i < n; i++) {
    const c = i % 2 === 0 ? 1 : -1;
    const r = (c === 1 ? 0.95 : 2.1) + 0.17 * g.normal();
    const th = 2 * Math.PI * g.uniform();
    out.push({ x: r * Math.cos(th), y: r * Math.sin(th), c });
  }
  return out;
}

/**
 * Datos separados por una cónica, con un margen de 0.35 alrededor de la frontera.
 * 'elipse': dentro de una elipse inclinada 35° y desplazada; 'xor': signo de x₁x₂ (frontera: dos rectas, cónica degenerada).
 */
export function conicData(kind: 'elipse' | 'xor', n: number, g: Rng): LPt[] {
  const out: LPt[] = [];
  const th = (35 * Math.PI) / 180;
  const ct = Math.cos(th);
  const st = Math.sin(th);
  while (out.length < n) {
    const x = -2.4 + 4.8 * g.uniform();
    const y = -2.4 + 4.8 * g.uniform();
    let v: number;
    if (kind === 'elipse') {
      const u = (x - 0.3) * ct + (y + 0.2) * st;
      const w = -(x - 0.3) * st + (y + 0.2) * ct;
      v = 1 - Math.sqrt((u / 1.9) ** 2 + (w / 1.0) ** 2);
    } else v = Math.sign(x * y) * Math.min(Math.abs(x), Math.abs(y));
    if (Math.abs(v) < (kind === 'elipse' ? 0.12 : 0.25)) continue;
    out.push({ x, y, c: v > 0 ? 1 : -1 });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Curvas de nivel (cuadrados en marcha)                               */
/* ------------------------------------------------------------------ */

/**
 * Segmentos de la curva de nivel `level` de una función muestreada en los vértices de una rejilla
 * (cols + 1) × (rows + 1), con F[r * (cols + 1) + c] el valor en (x0 + c·dx, y0 + r·dy).
 * Devuelve un path SVG ya en píxeles mediante las escalas sx, sy.
 */
export function contourPath(
  F: Float64Array,
  cols: number,
  rows: number,
  x0: number,
  y0: number,
  dx: number,
  dy: number,
  level: number,
  sx: (x: number) => number,
  sy: (y: number) => number,
): string {
  const P = (p: P2) => `${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`;
  return contourSegments(F, cols, rows, x0, y0, dx, dy, level)
    .map(([a, b]) => `M${P(a)}L${P(b)}`)
    .join('');
}

/** Los mismos segmentos que contourPath, en coordenadas de los datos. */
export function contourSegments(F: Float64Array, cols: number, rows: number, x0: number, y0: number, dx: number, dy: number, level: number): [P2, P2][] {
  const W = cols + 1;
  const parts: [P2, P2][] = [];
  const P = (x: number, y: number): P2 => [x, y];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const v00 = F[r * W + c] - level;
      const v10 = F[r * W + c + 1] - level;
      const v01 = F[(r + 1) * W + c] - level;
      const v11 = F[(r + 1) * W + c + 1] - level;
      const xa = x0 + c * dx;
      const ya = y0 + r * dy;
      // puntos de corte en las cuatro aristas
      const e: [number, number][] = [];
      const cut = (va: number, vb: number, ax: number, ay: number, bx: number, by: number) => {
        const t = va / (va - vb);
        e.push([ax + t * (bx - ax), ay + t * (by - ay)]);
      };
      const b00 = v00 > 0;
      const b10 = v10 > 0;
      const b01 = v01 > 0;
      const b11 = v11 > 0;
      if (b00 !== b10) cut(v00, v10, xa, ya, xa + dx, ya); // abajo
      if (b10 !== b11) cut(v10, v11, xa + dx, ya, xa + dx, ya + dy); // derecha
      if (b11 !== b01) cut(v11, v01, xa + dx, ya + dy, xa, ya + dy); // arriba
      if (b01 !== b00) cut(v01, v00, xa, ya + dy, xa, ya); // izquierda
      if (e.length === 2) parts.push([P(e[0][0], e[0][1]), P(e[1][0], e[1][1])]);
      else if (e.length === 4) {
        const center = (v00 + v10 + v01 + v11) / 4 > 0;
        // silla: une según el signo del centro
        if (center === b00) {
          parts.push([P(e[0][0], e[0][1]), P(e[1][0], e[1][1])]);
          parts.push([P(e[2][0], e[2][1]), P(e[3][0], e[3][1])]);
        } else {
          parts.push([P(e[0][0], e[0][1]), P(e[3][0], e[3][1])]);
          parts.push([P(e[1][0], e[1][1]), P(e[2][0], e[2][1])]);
        }
      }
    }
  return parts;
}

/* ------------------------------------------------------------------ */
/* Colores                                                             */
/* ------------------------------------------------------------------ */

export type RGB = [number, number, number];

/** Convierte '#rrggbb' o 'rgb(r, g, b)' en [r, g, b]. */
export function parseColor(c: string): RGB {
  const s = (c || '').trim();
  if (s.startsWith('#')) {
    const hex = s.length === 4 ? s.slice(1).split('').map((ch) => ch + ch).join('') : s.slice(1, 7);
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return [128, 128, 128];
}

/** Mezcla a sobre b con peso t ∈ [0, 1]. */
export const mix = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(b[0] + (a[0] - b[0]) * t),
  Math.round(b[1] + (a[1] - b[1]) * t),
  Math.round(b[2] + (a[2] - b[2]) * t),
];

export const rgbStr = (c: RGB) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;

/**
 * Mezcla de dos colores CSS (admite var(--...)) con color-mix: igual en el servidor y en el cliente y sigue el tema
 * sin leer los tokens en JavaScript (evita discrepancias de hidratación en SVG).
 */
export const cmix = (a: string, b: string, t: number) => `color-mix(in srgb, ${a} ${Math.round(Math.min(1, Math.max(0, t)) * 1000) / 10}%, ${b})`;

/** Rampa CSS sobre una lista de colores con u ∈ [0, 1]. */
export function cssRamp(cols: string[], u: number): string {
  const v = Math.min(1, Math.max(0, u)) * (cols.length - 1);
  const k = Math.min(cols.length - 2, Math.floor(v));
  return cmix(cols[k + 1], cols[k], v - k);
}

/** Rampa: interpola linealmente en una lista de colores con u ∈ [0, 1]. */
export function ramp(cols: RGB[], u: number): RGB {
  const v = Math.min(1, Math.max(0, u)) * (cols.length - 1);
  const k = Math.min(cols.length - 2, Math.floor(v));
  return mix(cols[k + 1], cols[k], v - k);
}

export const panelTitle = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
} as const;

export const TXT = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' } as const;

/** Colores de las clases: +1 naranja, −1 azul. */
export const CLS = { pos: 'var(--viz-2)', neg: 'var(--viz-1)' } as const;
