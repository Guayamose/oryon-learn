/*
  Utilidades numéricas de los interactivos de m12-l14 (NMF, codificación dispersa y diccionarios).
  Todo es determinista: lo aleatorio sale de rng(seed) del kit. Las matrices son Float64Array por filas.
  Las funciones replican las de las celdas de la lección (NNDSVDa, actualizaciones multiplicativas, NNLS, FISTA,
  actualización por bloques del diccionario), de modo que lo que muestra cada figura se puede reproducir en Python.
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
export const fx = (v: number, d = 2) => v.toFixed(d).replace(/^-/, '−');

/** Matriz densa por filas. */
export interface M {
  r: number;
  c: number;
  a: Float64Array;
}
export const mat = (r: number, c: number, fill = 0): M => ({ r, c, a: new Float64Array(r * c).fill(fill) });
export const fromRows = (rows: number[][]): M => {
  const m = mat(rows.length, rows[0].length);
  rows.forEach((row, i) => row.forEach((v, j) => (m.a[i * m.c + j] = v)));
  return m;
};
export const row = (m: M, i: number) => Array.from(m.a.subarray(i * m.c, (i + 1) * m.c));

/** C = A B */
export function mul(A: M, B: M): M {
  const C = mat(A.r, B.c);
  for (let i = 0; i < A.r; i++)
    for (let k = 0; k < A.c; k++) {
      const v = A.a[i * A.c + k];
      if (v === 0) continue;
      const bo = k * B.c;
      const co = i * C.c;
      for (let j = 0; j < B.c; j++) C.a[co + j] += v * B.a[bo + j];
    }
  return C;
}
/** C = Aᵀ B */
export function mulTA(A: M, B: M): M {
  const C = mat(A.c, B.c);
  for (let k = 0; k < A.r; k++)
    for (let i = 0; i < A.c; i++) {
      const v = A.a[k * A.c + i];
      if (v === 0) continue;
      const bo = k * B.c;
      const co = i * C.c;
      for (let j = 0; j < B.c; j++) C.a[co + j] += v * B.a[bo + j];
    }
  return C;
}
/** C = A Bᵀ */
export function mulBT(A: M, B: M): M {
  const C = mat(A.r, B.r);
  for (let i = 0; i < A.r; i++)
    for (let j = 0; j < B.r; j++) {
      let s = 0;
      const ao = i * A.c;
      const bo = j * B.c;
      for (let k = 0; k < A.c; k++) s += A.a[ao + k] * B.a[bo + k];
      C.a[i * C.c + j] = s;
    }
  return C;
}

/** Autovalores (decrecientes) y autovectores (filas) de una simétrica, por Jacobi cíclico. */
export function eigSym(S: number[][]): { values: number[]; vectors: number[][] } {
  const n = S.length;
  const a = S.map((r) => r.slice());
  const V: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 80; sweep++) {
    let off = 0;
    let diag = 0;
    for (let i = 0; i < n; i++) {
      diag += a[i][i] * a[i][i];
      for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
    }
    if (off <= 1e-28 * Math.max(1, diag)) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p];
          const vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j][j] - a[i][i]);
  return {
    values: order.map((i) => a[i][i]),
    vectors: order.map((i) => {
      const v = V.map((r) => r[i]);
      let big = 0;
      for (let k = 1; k < n; k++) if (Math.abs(v[k]) > Math.abs(v[big])) big = k;
      return v[big] < 0 ? v.map((x) => -x) : v;
    }),
  };
}

/** Gram XᵀX como array de filas. */
function gram(X: M): number[][] {
  const G = mulTA(X, X);
  return Array.from({ length: G.r }, (_, i) => row(G, i));
}

/**
 * NNDSVDa (Boutsidis y Gallopoulos, 2008, con el relleno de sklearn): a partir de los k primeros
 * pares singulares, se queda con la parte positiva o negativa de mayor peso y rellena los ceros con la media de X.
 */
export function nndsvda(X: M, k: number, fillZeros = true): { W: M; H: M } {
  const { values, vectors } = eigSym(gram(X));
  const W = mat(X.r, k);
  const H = mat(k, X.c);
  for (let j = 0; j < k; j++) {
    const s = Math.sqrt(Math.max(values[j], 0));
    const v = vectors[j];
    const u = new Array(X.r).fill(0);
    for (let i = 0; i < X.r; i++) {
      let acc = 0;
      for (let p = 0; p < X.c; p++) acc += X.a[i * X.c + p] * v[p];
      u[i] = s > 0 ? acc / s : 0;
    }
    let uu: number[];
    let vv: number[];
    let m: number;
    if (j === 0) {
      uu = u.map(Math.abs);
      vv = v.map(Math.abs);
      m = 1;
    } else {
      const up = u.map((x) => Math.max(x, 0));
      const un = u.map((x) => Math.max(-x, 0));
      const vp = v.map((x) => Math.max(x, 0));
      const vn = v.map((x) => Math.max(-x, 0));
      const nrm = (w: number[]) => Math.sqrt(w.reduce((t, x) => t + x * x, 0));
      const mp = nrm(up) * nrm(vp);
      const mn = nrm(un) * nrm(vn);
      const [a, b] = mp >= mn ? [up, vp] : [un, vn];
      const na = nrm(a) || 1;
      const nb = nrm(b) || 1;
      uu = a.map((x) => x / na);
      vv = b.map((x) => x / nb);
      m = Math.max(mp, mn);
    }
    const sc = Math.sqrt(s * m);
    for (let i = 0; i < X.r; i++) W.a[i * k + j] = sc * uu[i];
    for (let p = 0; p < X.c; p++) H.a[j * X.c + p] = sc * vv[p];
  }
  if (fillZeros) {
    let mean = 0;
    for (const v of X.a) mean += v;
    mean /= X.a.length;
    for (let i = 0; i < W.a.length; i++) if (W.a[i] === 0) W.a[i] = mean;
    for (let i = 0; i < H.a.length; i++) if (H.a[i] === 0) H.a[i] = mean;
  }
  return { W, H };
}

const EPS = 1e-10;

/** Una iteración de las actualizaciones multiplicativas de Lee y Seung (primero H, después W). */
export function muStep(X: M, W: M, H: M, loss: 'fro' | 'kl') {
  if (loss === 'fro') {
    const num1 = mulTA(W, X);
    const den1 = mul(mulTA(W, W), H);
    for (let i = 0; i < H.a.length; i++) H.a[i] *= num1.a[i] / (den1.a[i] + EPS);
    const num2 = mulBT(X, H);
    const den2 = mul(W, mulBT(H, H));
    for (let i = 0; i < W.a.length; i++) W.a[i] *= num2.a[i] / (den2.a[i] + EPS);
  } else {
    const ratio = (WH: M) => {
      const R = mat(X.r, X.c);
      for (let i = 0; i < R.a.length; i++) R.a[i] = X.a[i] / (WH.a[i] + EPS);
      return R;
    };
    const k = W.c;
    const colW = new Float64Array(k);
    for (let i = 0; i < W.r; i++) for (let j = 0; j < k; j++) colW[j] += W.a[i * k + j];
    const num1 = mulTA(W, ratio(mul(W, H)));
    for (let j = 0; j < k; j++) for (let p = 0; p < H.c; p++) H.a[j * H.c + p] *= num1.a[j * H.c + p] / (colW[j] + EPS);
    const rowH = new Float64Array(k);
    for (let j = 0; j < k; j++) for (let p = 0; p < H.c; p++) rowH[j] += H.a[j * H.c + p];
    const num2 = mulBT(ratio(mul(W, H)), H);
    for (let i = 0; i < W.r; i++) for (let j = 0; j < k; j++) W.a[i * k + j] *= num2.a[i * k + j] / (rowH[j] + EPS);
  }
}

/** ½‖X − WH‖² o la KL generalizada D(X‖WH). */
export function nmfLoss(X: M, W: M, H: M, loss: 'fro' | 'kl'): number {
  const Y = mul(W, H);
  let s = 0;
  for (let i = 0; i < X.a.length; i++) {
    const x = X.a[i];
    const y = Y.a[i];
    if (loss === 'fro') s += 0.5 * (x - y) * (x - y);
    else s += (x > 0 ? x * Math.log(x / y) : 0) - x + y;
  }
  return s;
}

/** Resuelve A x = b (n pequeño) por eliminación con pivoteo parcial. */
export function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const m = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(m[i][c]) > Math.abs(m[p][c])) p = i;
    [m[c], m[p]] = [m[p], m[c]];
    const d = m[c][c] || 1e-300;
    for (let i = c + 1; i < n; i++) {
      const f = m[i][c] / d;
      for (let j = c; j <= n; j++) m[i][j] -= f * m[c][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = m[i][n];
    for (let j = i + 1; j < n; j++) s -= m[i][j] * x[j];
    x[i] = s / (m[i][i] || 1e-300);
  }
  return x;
}

/**
 * Mínimos cuadrados no negativos min ‖Σ_j w_j a_j − x‖, w ≥ 0, con los átomos a_j como filas de A
 * (algoritmo de conjunto activo de Lawson y Hanson, el mismo que scipy.optimize.nnls).
 */
export function nnls(A: number[][], x: number[]): number[] {
  const k = A.length;
  const G = A.map((ai) => A.map((aj) => ai.reduce((s, v, p) => s + v * aj[p], 0)));
  const c = A.map((ai) => ai.reduce((s, v, p) => s + v * x[p], 0));
  const w = new Array(k).fill(0);
  const P = new Array(k).fill(false);
  const grad = () => c.map((ci, i) => ci - G[i].reduce((s, g, j) => s + g * w[j], 0));
  for (let outer = 0; outer < 3 * k + 10; outer++) {
    const g = grad();
    let jmax = -1;
    let gmax = 1e-10;
    for (let j = 0; j < k; j++) if (!P[j] && g[j] > gmax) {
      gmax = g[j];
      jmax = j;
    }
    if (jmax < 0) break;
    P[jmax] = true;
    for (let inner = 0; inner < 3 * k + 10; inner++) {
      const idx = P.map((p, i) => (p ? i : -1)).filter((i) => i >= 0);
      const zP = solve(idx.map((i) => idx.map((j) => G[i][j])), idx.map((i) => c[i]));
      if (zP.every((v) => v > 0)) {
        w.fill(0);
        idx.forEach((i, t) => (w[i] = zP[t]));
        break;
      }
      let alpha = Infinity;
      idx.forEach((i, t) => {
        if (zP[t] <= 0) alpha = Math.min(alpha, w[i] / (w[i] - zP[t]));
      });
      idx.forEach((i, t) => {
        w[i] += alpha * (zP[t] - w[i]);
        if (Math.abs(w[i]) < 1e-12) {
          w[i] = 0;
          P[i] = false;
        }
      });
    }
  }
  return w;
}

/** Umbralización suave S_t(x) = signo(x) max(|x| − t, 0). */
export const soft = (x: number, t: number) => (x > t ? x - t : x < -t ? x + t : 0);

/**
 * Lasso pequeño min ½‖x − Dz‖² + λ‖z‖₁ por descenso por coordenadas, dados G = DᵀD y c = Dᵀx.
 * Arranque en z0 (caliente). Converge al óptimo global (problema convexo).
 */
export function lassoCD(G: number[][], c: number[], lam: number, z0?: number[], sweeps = 400): number[] {
  const K = c.length;
  const z = z0 ? z0.slice() : new Array(K).fill(0);
  for (let s = 0; s < sweeps; s++) {
    let dmax = 0;
    for (let j = 0; j < K; j++) {
      if (G[j][j] <= 1e-14) continue;
      let r = c[j];
      for (let l = 0; l < K; l++) if (l !== j) r -= G[j][l] * z[l];
      const nz = soft(r, lam) / G[j][j];
      dmax = Math.max(dmax, Math.abs(nz - z[j]));
      z[j] = nz;
    }
    if (dmax < 1e-12) break;
  }
  return z;
}

/** Dígito codificado en base 17 ('0' a 'g') → 64 niveles de gris. */
export const decodeDigit = (s: string) => Array.from(s, (ch) => parseInt(ch, 17));

/** PCA de las filas de X: media y k componentes (filas, signo con la entrada mayor positiva). */
export function pcaFit(X: M, k: number): { mean: number[]; comps: number[][]; values: number[] } {
  const mean = new Array(X.c).fill(0);
  for (let i = 0; i < X.r; i++) for (let p = 0; p < X.c; p++) mean[p] += X.a[i * X.c + p] / X.r;
  const Xc = mat(X.r, X.c);
  for (let i = 0; i < X.r; i++) for (let p = 0; p < X.c; p++) Xc.a[i * X.c + p] = X.a[i * X.c + p] - mean[p];
  const { values, vectors } = eigSym(gram(Xc));
  return { mean, comps: vectors.slice(0, k), values: values.map((v) => v / X.r) };
}

/** Palabras de un texto: minúsculas, letras del español, sin palabras vacías ni de menos de 3 letras. */
export const tokenize = (text: string, stop: Set<string>) => (text.toLowerCase().match(/[a-záéíóúüñ]+/g) ?? []).filter((w) => w.length >= 3 && !stop.has(w));

/**
 * TF-IDF como TfidfVectorizer de sklearn por defecto: recuento bruto por idf suavizado ln((1 + n)/(1 + df)) + 1,
 * filas normalizadas a norma 1, vocabulario con las palabras que aparecen en al menos minDf documentos.
 */
export function tfidf(texts: string[], stop: Set<string>, minDf = 2): { vocab: string[]; X: M } {
  const toks = texts.map((t) => tokenize(t, stop));
  const df = new Map<string, number>();
  toks.forEach((ws) => new Set(ws).forEach((w) => df.set(w, (df.get(w) ?? 0) + 1)));
  const vocab = [...df.keys()].filter((w) => (df.get(w) ?? 0) >= minDf).sort();
  const col = new Map(vocab.map((w, j) => [w, j]));
  const n = texts.length;
  const X = mat(n, vocab.length);
  toks.forEach((ws, i) => ws.forEach((w) => {
    const j = col.get(w);
    if (j !== undefined) X.a[i * X.c + j] += 1;
  }));
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < X.c; j++) {
      X.a[i * X.c + j] *= Math.log((1 + n) / (1 + (df.get(vocab[j]) ?? 0))) + 1;
      s += X.a[i * X.c + j] ** 2;
    }
    s = Math.sqrt(s) || 1;
    for (let j = 0; j < X.c; j++) X.a[i * X.c + j] /= s;
  }
  return { vocab, X };
}
