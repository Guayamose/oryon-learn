/*
  Motor del simulador de fugas (m11-l08). Datos de ruido puro: X (n × p) normal estándar, y equilibrada e independiente
  de X, y una variable categórica de L niveles también independiente de y. Clasificador: LDA diagonal (cada variable
  pesa (media1 − media0) / varianza común, estimadas en entrenamiento). CV estratificada de k = 5 pliegues.
  Se comprobó contra una versión en NumPy del mismo algoritmo (otro generador aleatorio, mismas medias).
*/
import { makeRng, permutation } from './lib';

export type TeMode = 'none' | 'global' | 'nocf' | 'cf';
export interface LeakConfig {
  selGlobal: boolean;
  scaleGlobal: boolean;
  te: TeMode;
}
export interface LeakParams {
  n: number;
  p: number;
  m: number;
  L: number;
  a: number; // suavizado del target encoding (m-estimate)
  reps: number;
  seed: number;
}
export interface LeakResult {
  cv: number[];
  train: number[];
}

const K = 5;

function stratFolds(y: Uint8Array, g: ReturnType<typeof makeRng>): Int32Array {
  const n = y.length;
  const fold = new Int32Array(n);
  const order: number[] = [];
  for (const c of [0, 1]) {
    const idx: number[] = [];
    for (let i = 0; i < n; i++) if (y[i] === c) idx.push(i);
    for (const j of permutation(g, idx.length)) order.push(idx[j]);
  }
  order.forEach((i, j) => (fold[i] = j % K));
  return fold;
}

/** m-estimate: (suma de y en el nivel + a·media) / (cuenta + a), ajustado con las filas `fit`. */
function encode(cat: Int32Array, y: Uint8Array, fit: number[], apply: number[], L: number, a: number, out: Float64Array) {
  const s = new Float64Array(L);
  const c = new Float64Array(L);
  let gsum = 0;
  for (const i of fit) {
    s[cat[i]] += y[i];
    c[cat[i]] += 1;
    gsum += y[i];
  }
  const gm = fit.length ? gsum / fit.length : 0.5;
  for (const i of apply) out[i] = (s[cat[i]] + a * gm) / (c[cat[i]] + a);
}

/** Índices de las m columnas de mayor |media1 − media0| / desviación típica (equivale a ordenar por |correlación|). */
function topM(score: Float64Array, m: number): number[] {
  if (m <= 0) return [];
  const idx = Array.from({ length: score.length }, (_, j) => j);
  idx.sort((u, v) => score[v] - score[u]);
  return idx.slice(0, m);
}

export function simulate(par: LeakParams, configs: LeakConfig[]): LeakResult[] {
  const { n, p, m, L, a, reps, seed } = par;
  const res: LeakResult[] = configs.map(() => ({ cv: [], train: [] }));
  for (let r = 0; r < reps; r++) {
    const g = makeRng(7919 * seed + 104729 * r + 1);
    // datos: columna j en X[j*n .. j*n + n)
    const X = new Float64Array(n * p);
    for (let q = 0; q < n * p; q++) X[q] = g.normal();
    const y = new Uint8Array(n);
    permutation(g, n).forEach((i, j) => (y[i] = j < n / 2 ? 1 : 0));
    const cat = new Int32Array(n);
    for (let i = 0; i < n; i++) cat[i] = Math.floor(g.uniform() * L);
    const fold = stratFolds(y, g);
    const innerSeed = g.uniform();

    // estadísticos por columna, pliegue y clase: sumas por clase y suma de cuadrados
    const S = new Float64Array(p * K * 2);
    const Q = new Float64Array(p * K);
    for (let j = 0; j < p; j++) {
      const base = j * n;
      for (let i = 0; i < n; i++) {
        const v = X[base + i];
        S[(j * K + fold[i]) * 2 + y[i]] += v;
        Q[j * K + fold[i]] += v * v;
      }
    }
    const cnt = new Float64Array(K * 2);
    for (let i = 0; i < n; i++) cnt[fold[i] * 2 + y[i]] += 1;
    const tot1 = cnt.filter((_, q) => q % 2 === 1).reduce((s, v) => s + v, 0);
    const tot0 = n - tot1;
    /** puntuación de cada columna usando todas las filas salvo el pliegue `excl` (−1: todas) */
    const scores = (excl: number) => {
      const out = new Float64Array(p);
      const n1 = tot1 - (excl >= 0 ? cnt[excl * 2 + 1] : 0);
      const n0 = tot0 - (excl >= 0 ? cnt[excl * 2] : 0);
      for (let j = 0; j < p; j++) {
        let s1 = 0;
        let s0 = 0;
        let qq = 0;
        for (let f = 0; f < K; f++) {
          if (f === excl) continue;
          s1 += S[(j * K + f) * 2 + 1];
          s0 += S[(j * K + f) * 2];
          qq += Q[j * K + f];
        }
        const nn = n1 + n0;
        const mu = (s1 + s0) / nn;
        const v = Math.max(qq / nn - mu * mu, 1e-12);
        out[j] = Math.abs(s1 / n1 - s0 / n0) / Math.sqrt(v);
      }
      return out;
    };
    const selAll = topM(scores(-1), m);
    const selFold = Array.from({ length: K }, (_, f) => topM(scores(f), m));

    // target encoding global (con todas las filas, incluidas las de validación)
    const all = Array.from({ length: n }, (_, i) => i);
    const encGlobal = new Float64Array(n);
    encode(cat, y, all, all, L, a, encGlobal);

    configs.forEach((cfg, ci) => {
      let correct = 0;
      let trainAcc = 0;
      for (let f = 0; f < K; f++) {
        const tr: number[] = [];
        const va: number[] = [];
        for (let i = 0; i < n; i++) (fold[i] === f ? va : tr).push(i);
        const sel = cfg.selGlobal ? selAll : selFold[f];
        const cols: Float64Array[] = sel.map((j) => X.subarray(j * n, j * n + n));
        if (cfg.te !== 'none') {
          const e = new Float64Array(n);
          if (cfg.te === 'global') e.set(encGlobal);
          else {
            encode(cat, y, tr, all, L, a, e);
            if (cfg.te === 'cf') {
              // cross-fitting: cada fila de entrenamiento se codifica con las demás filas de entrenamiento
              const gi = makeRng(Math.floor(innerSeed * 1e9) + 31 * f);
              const perm = permutation(gi, tr.length);
              for (let h = 0; h < K; h++) {
                const part = perm.filter((_, q) => q % K === h).map((q) => tr[q]);
                const inPart = new Set(part);
                encode(cat, y, tr.filter((i) => !inPart.has(i)), part, L, a, e);
              }
            }
          }
          cols.push(e);
        }
        const d = cols.length;
        // escalado: con las filas de entrenamiento o con todas (no cambia la LDA diagonal, que es invariante a la escala)
        const Z = cols.map((c) => {
          const rows = cfg.scaleGlobal ? all : tr;
          let s = 0;
          let s2 = 0;
          for (const i of rows) {
            s += c[i];
            s2 += c[i] * c[i];
          }
          const mu = s / rows.length;
          const sdv = Math.sqrt(Math.max(s2 / rows.length - mu * mu, 1e-12));
          const z = new Float64Array(n);
          for (let i = 0; i < n; i++) z[i] = (c[i] - mu) / sdv;
          return z;
        });
        // LDA diagonal con las filas de entrenamiento
        const w = new Float64Array(d);
        let b = 0;
        for (let q = 0; q < d; q++) {
          let s1 = 0;
          let s0 = 0;
          let c1 = 0;
          let c0 = 0;
          for (const i of tr) {
            if (y[i]) {
              s1 += Z[q][i];
              c1++;
            } else {
              s0 += Z[q][i];
              c0++;
            }
          }
          const m1 = s1 / c1;
          const m0 = s0 / c0;
          let ss = 0;
          for (const i of tr) ss += (Z[q][i] - (y[i] ? m1 : m0)) ** 2;
          const v = ss / (tr.length - 2) + 1e-9;
          w[q] = (m1 - m0) / v;
          b -= (w[q] * (m1 + m0)) / 2;
        }
        const pred = (i: number) => {
          let s = b;
          for (let q = 0; q < d; q++) s += w[q] * Z[q][i];
          return s > 0 ? 1 : 0;
        };
        for (const i of va) if (pred(i) === y[i]) correct++;
        let tc = 0;
        for (const i of tr) if (pred(i) === y[i]) tc++;
        trainAcc += tc / tr.length;
      }
      res[ci].cv.push(correct / n);
      res[ci].train.push(trainAcc / K);
    });
  }
  return res;
}
