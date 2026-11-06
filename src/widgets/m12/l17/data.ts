/*
  Conjuntos de datos de los interactivos de m12-l17. Todos son sintéticos y se generan con rng(semilla), salvo los
  dígitos (load_digits, en digits.ts). Cada generador documenta su modelo: las cifras que se leen en los interactivos
  son medidas sobre estos datos, nunca números elegidos.
*/
import { rng } from '@/widgets/kit';
import { DIGITS, DIGIT_LABELS } from './digits';

export interface Labeled {
  X: number[][];
  lab: number[];
  /** nombre de cada grupo */
  names: string[];
}

const L17 = '0123456789abcdefg';

/** 250 dígitos de 8×8 (64 dimensiones) con su clase. */
export function digitsData(): { X: number[][]; lab: number[] } {
  const X = DIGITS.map((s) => Array.from(s, (c) => L17.indexOf(c)));
  const lab = Array.from(DIGIT_LABELS, Number);
  return { X, lab };
}

/**
  Tres grupos gaussianos isótropos en el plano con tamaños y densidades distintos (para el explorador de perplejidad):
  A: 170 puntos, σ = 1.3, centro (−5, 0); B: 150 puntos, σ = 0.22, centro (2, 2.5); C: 110 puntos, σ = 0.55, centro (3.5, −2.5).
  Radios RMS y distancias entre centros son los de los datos (se miden en el interactivo).
*/
export function playground(): Labeled {
  const g = rng(11);
  const spec = [
    { n: 170, c: [-5, 0], s: 1.3 },
    { n: 150, c: [2, 2.5], s: 0.22 },
    { n: 110, c: [3.5, -2.5], s: 0.55 },
  ];
  const X: number[][] = [];
  const lab: number[] = [];
  spec.forEach((sp, k) => {
    for (let i = 0; i < sp.n; i++) {
      X.push([sp.c[0] + sp.s * g.normal(), sp.c[1] + sp.s * g.normal()]);
      lab.push(k);
    }
  });
  return { X, lab, names: ['A (difuso)', 'B (denso)', 'C (medio)'] };
}

/**
  Nube 2D para calibrar anchos de banda: un grupo denso (55 puntos, σ = 0.3, centro (−2.6, 0)), uno disperso
  (40 puntos, σ = 1.1, centro (2.6, 0.4)) y 15 puntos de fondo uniformes en [−5, 5] × [−3, 3].
*/
export function calibCloud(): number[][] {
  const g = rng(23);
  const X: number[][] = [];
  for (let i = 0; i < 55; i++) X.push([-2.6 + 0.3 * g.normal(), 0.3 * g.normal()]);
  for (let i = 0; i < 40; i++) X.push([2.6 + 1.1 * g.normal(), 0.4 + 1.1 * g.normal()]);
  for (let i = 0; i < 15; i++) X.push([-5 + 10 * g.uniform(), -3 + 6 * g.uniform()]);
  return X;
}

/**
  Ocho grupos gaussianos de σ = 1 en dimensión 10 (50 puntos por grupo). Los centros son direcciones aleatorias
  unitarias multiplicadas por 4.5, de modo que cada par de grupos está a unas 6 unidades: hay estructura de grupos, pero
  con vecindades que se tocan.
*/
export function clusters10D(): { X: number[][]; lab: number[] } {
  const g = rng(8);
  const K = 8;
  const D = 10;
  const X: number[][] = [];
  const lab: number[] = [];
  for (let k = 0; k < K; k++) {
    const c = Array.from({ length: D }, () => g.normal());
    const cn = Math.hypot(...c);
    for (let i = 0; i < 50; i++) {
      X.push(c.map((a) => (a / cn) * 4.5 + g.normal()));
      lab.push(k);
    }
  }
  return { X, lab };
}

/** Distancias entre `m` pares de puntos uniformes en la bola unidad de dimensión D (cada una dividida por el radio 1). */
export function ballPairDistances(D: number, m: number, seed: number): Float64Array {
  const g = rng(seed);
  const pt = () => {
    const v = Array.from({ length: D }, () => g.normal());
    const nrm = Math.hypot(...v) || 1;
    const u = Math.pow(g.uniform(), 1 / D);
    return v.map((a) => (a / nrm) * u);
  };
  const out = new Float64Array(m);
  for (let k = 0; k < m; k++) {
    const a = pt();
    const b = pt();
    let s = 0;
    for (let c = 0; c < D; c++) s += (a[c] - b[c]) ** 2;
    out[k] = Math.sqrt(s);
  }
  return out;
}

/* ---------------------------------------------------------------------------------------------------------------
   Casos de la galería «Antes de ver, predice». Todos en dimensión 10 o 20.
   --------------------------------------------------------------------------------------------------------------- */

/** Ruido: 200 puntos de N(0, I) en dimensión 20. No hay ninguna estructura que encontrar. */
export function noiseCase(): Labeled {
  const g = rng(31);
  return { X: Array.from({ length: 200 }, () => Array.from({ length: 20 }, () => g.normal())), lab: new Array(200).fill(0), names: ['ruido'] };
}

/** Tamaños: dos grupos de 100 puntos en dimensión 10 con σ = 1 y σ = 0.2, a distancia 10 entre centros. */
export function sizesCase(): Labeled {
  const g = rng(32);
  const X: number[][] = [];
  const lab: number[] = [];
  [
    { c: 0, s: 1 },
    { c: 10, s: 0.2 },
  ].forEach((sp, k) => {
    for (let i = 0; i < 100; i++) {
      const x = Array.from({ length: 10 }, () => sp.s * g.normal());
      x[0] += sp.c;
      X.push(x);
      lab.push(k);
    }
  });
  return { X, lab, names: ['A (σ = 1)', 'B (σ = 0.2)'] };
}

/** Distancias: tres grupos de 100 puntos con σ = 1 en dimensión 10, con centros en una recta a 0, 8 y 24. */
export function lineCase(): Labeled {
  const g = rng(33);
  const X: number[][] = [];
  const lab: number[] = [];
  [0, 8, 24].forEach((c, k) => {
    for (let i = 0; i < 100; i++) {
      const x = Array.from({ length: 10 }, () => g.normal());
      x[0] += c;
      X.push(x);
      lab.push(k);
    }
  });
  return { X, lab, names: ['A (0)', 'B (8)', 'C (24)'] };
}
