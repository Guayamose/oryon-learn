/*
  Simulación de «La fuga de la selección» (m11-l23).
  Modelo explícito: n ejemplos con etiqueta equilibrada y p variables independientes N(0, 1). Sin señal, ninguna variable
  depende de la etiqueta. Con señal moderada, las q = 10 primeras variables tienen medias ±δ/2 según la clase (δ = 1 desviación
  típica) y las otras p − q son ruido. Selector: las k variables con mayor |t| de Welch. Clasificador: LDA diagonal (cada
  variable pesa la diferencia de medias entre su varianza agrupada, umbral en el punto medio de las medias de clase).
  En cada repetición se calculan tres números con los mismos datos:
    · «fuera»: CV de 5 pliegues con las k variables elegidas con TODAS las filas antes de partir (el error);
    · «dentro»: CV de 5 pliegues con la elección repetida con las filas de entrenamiento de cada pliegue (el pipeline);
    · «real»: exactitud, en 1000 ejemplos nuevos del mismo modelo, del procedimiento entrenado con las n filas
      (selección y clasificador). Solo se generan las k columnas elegidas, porque las variables son independientes.
*/
import { makeRng, type Rng } from './lib';

export const Q_INFO = 10;
export const DELTA = 1.0;
export const N_TEST = 1000;
const FOLDS = 5;

export interface SimCfg {
  n: number;
  p: number;
  signal: boolean;
  reps: number;
  seed: number;
  kGrid: number[];
}

export interface SimOut {
  kGrid: number[];
  outside: number[][]; // [índice de k][repetición]
  inside: number[][];
  truth: number[][];
  bestT: number[]; // mayor |t| entre las p variables, por repetición
}

export const kGridFor = (p: number) => [1, 2, 3, 5, 8, 12, 20, 30, 50, 100, 200].filter((k) => k <= Math.min(p, 200));

interface Fit {
  order: Int32Array; // las kmax variables con mayor |t|, de mayor a menor
  top: number; // el mayor |t|
}

/** Estadísticos por clase de la columna j en las filas `rows`. */
function colStats(X: Float64Array, n: number, j: number, rows: Int32Array, y: Int8Array) {
  let n0 = 0;
  let n1 = 0;
  let s0 = 0;
  let s1 = 0;
  let q0 = 0;
  let q1 = 0;
  const off = j * n;
  for (let r = 0; r < rows.length; r++) {
    const i = rows[r];
    const v = X[off + i];
    if (y[i]) {
      n1++;
      s1 += v;
      q1 += v * v;
    } else {
      n0++;
      s0 += v;
      q0 += v * v;
    }
  }
  const m0 = s0 / n0;
  const m1 = s1 / n1;
  const v0 = Math.max(1e-12, (q0 - n0 * m0 * m0) / (n0 - 1));
  const v1 = Math.max(1e-12, (q1 - n1 * m1 * m1) / (n1 - 1));
  return { n0, n1, m0, m1, v0, v1 };
}

function selectTop(X: Float64Array, n: number, p: number, rows: Int32Array, y: Int8Array, kmax: number): Fit {
  const best = new Float64Array(kmax).fill(-1);
  const idx = new Int32Array(kmax).fill(-1);
  for (let j = 0; j < p; j++) {
    const st = colStats(X, n, j, rows, y);
    const t = Math.abs(st.m1 - st.m0) / Math.sqrt(st.v0 / st.n0 + st.v1 / st.n1);
    if (t > best[kmax - 1]) {
      let q = kmax - 1;
      while (q > 0 && best[q - 1] < t) {
        best[q] = best[q - 1];
        idx[q] = idx[q - 1];
        q--;
      }
      best[q] = t;
      idx[q] = j;
    }
  }
  return { order: idx, top: best[0] };
}

/** Ajusta la LDA diagonal con las filas de entrenamiento y devuelve, por k de la rejilla, los aciertos en las filas de evaluación. */
function evalPrefixes(X: Float64Array, n: number, order: Int32Array, train: Int32Array, y: Int8Array, evalRows: Int32Array, kGrid: number[], correct: Float64Array) {
  const score = new Float64Array(evalRows.length);
  let g = 0;
  for (let r = 0; r < order.length; r++) {
    const j = order[r];
    const st = colStats(X, n, j, train, y);
    const pooled = ((st.n0 - 1) * st.v0 + (st.n1 - 1) * st.v1) / (st.n0 + st.n1 - 2);
    const w = (st.m1 - st.m0) / pooled;
    const c = (st.m0 + st.m1) / 2;
    const off = j * n;
    for (let e = 0; e < evalRows.length; e++) score[e] += w * (X[off + evalRows[e]] - c);
    if (r + 1 === kGrid[g]) {
      let ok = 0;
      for (let e = 0; e < evalRows.length; e++) if (score[e] > 0 === (y[evalRows[e]] === 1)) ok++;
      correct[g] += ok;
      g++;
    }
  }
}

function folds(y: Int8Array, g: Rng): Int32Array[] {
  const n = y.length;
  const byClass: number[][] = [[], []];
  for (let i = 0; i < n; i++) byClass[y[i]].push(i);
  const out: number[][] = Array.from({ length: FOLDS }, () => []);
  let t = 0;
  for (const arr of byClass) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(g.uniform() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    for (const i of arr) out[t++ % FOLDS].push(i);
  }
  return out.map((a) => Int32Array.from(a));
}

export function simulate(cfg: SimCfg): SimOut {
  const { n, p, signal, reps, kGrid } = cfg;
  const kmax = kGrid[kGrid.length - 1];
  const g = makeRng(cfg.seed * 7919 + n * 31 + p);
  const outside = kGrid.map(() => [] as number[]);
  const inside = kGrid.map(() => [] as number[]);
  const truth = kGrid.map(() => [] as number[]);
  const bestT: number[] = [];
  const allRows = Int32Array.from({ length: n }, (_, i) => i);
  const X = new Float64Array(n * p);
  const y = new Int8Array(n);
  const yt = new Int8Array(N_TEST);
  for (let rep = 0; rep < reps; rep++) {
    for (let i = 0; i < n; i++) y[i] = i < n / 2 ? 0 : 1;
    for (let j = 0; j < p; j++) {
      const off = j * n;
      const shift = signal && j < Q_INFO ? DELTA / 2 : 0;
      for (let i = 0; i < n; i++) X[off + i] = g.normal() + (y[i] ? shift : -shift);
    }
    const fl = folds(y, g);
    const trains = fl.map((_, f) => Int32Array.from(fl.flatMap((a, q) => (q === f ? [] : Array.from(a)))));
    // fuera: selección con todas las filas
    const top = selectTop(X, n, p, allRows, y, kmax);
    const cOut = new Float64Array(kGrid.length);
    const cIn = new Float64Array(kGrid.length);
    for (let f = 0; f < FOLDS; f++) {
      evalPrefixes(X, n, top.order, trains[f], y, fl[f], kGrid, cOut);
      const own = selectTop(X, n, p, trains[f], y, kmax);
      evalPrefixes(X, n, own.order, trains[f], y, fl[f], kGrid, cIn);
    }
    // real: procedimiento con todas las filas, evaluado en datos nuevos solo en las columnas elegidas
    for (let i = 0; i < N_TEST; i++) yt[i] = i < N_TEST / 2 ? 0 : 1;
    // Las columnas de prueba se indexan por posición en el orden (r), no por variable: se reordena X para reutilizar evalPrefixes.
    const Xs = new Float64Array(N_TEST * kmax);
    for (let r = 0; r < kmax; r++) {
      const j = top.order[r];
      const shift = signal && j < Q_INFO ? DELTA / 2 : 0;
      for (let i = 0; i < N_TEST; i++) Xs[r * N_TEST + i] = g.normal() + (yt[i] ? shift : -shift);
    }
    const cTr = new Float64Array(kGrid.length);
    const trainCols = new Float64Array(n * kmax);
    for (let r = 0; r < kmax; r++) trainCols.set(X.subarray(top.order[r] * n, top.order[r] * n + n), r * n);
    const seq = Int32Array.from({ length: kmax }, (_, i) => i);
    const testRows = Int32Array.from({ length: N_TEST }, (_, i) => i);
    evalTest(trainCols, n, Xs, N_TEST, seq, allRows, y, yt, testRows, kGrid, cTr);
    bestT.push(top.top);
    kGrid.forEach((_, a) => {
      outside[a].push(cOut[a] / n);
      inside[a].push(cIn[a] / n);
      truth[a].push(cTr[a] / N_TEST);
    });
  }
  return { kGrid, outside, inside, truth, bestT };
}

function evalTest(trainCols: Float64Array, n: number, testCols: Float64Array, nt: number, order: Int32Array, train: Int32Array, y: Int8Array, yt: Int8Array, testRows: Int32Array, kGrid: number[], correct: Float64Array) {
  const score = new Float64Array(nt);
  let g = 0;
  for (let r = 0; r < order.length; r++) {
    const st = colStats(trainCols, n, r, train, y);
    const pooled = ((st.n0 - 1) * st.v0 + (st.n1 - 1) * st.v1) / (st.n0 + st.n1 - 2);
    const w = (st.m1 - st.m0) / pooled;
    const c = (st.m0 + st.m1) / 2;
    for (let e = 0; e < nt; e++) score[e] += w * (testCols[r * nt + testRows[e]] - c);
    if (r + 1 === kGrid[g]) {
      let ok = 0;
      for (let e = 0; e < nt; e++) if (score[e] > 0 === (yt[testRows[e]] === 1)) ok++;
      correct[g] += ok;
      g++;
    }
  }
}
