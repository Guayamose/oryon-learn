import { rng } from '@/widgets/kit';

export type KernelName = 'rbf' | 'm12' | 'm32' | 'm52' | 'periodic' | 'linear';
export type Kernel = (x: number, y: number) => number;

/** Covarianzas de varianza señal a y escala l; periodo fijo 2 en el periódico. */
export function kernel(name: KernelName, l: number, a: number): Kernel {
  return (x, y) => {
    const r = Math.abs(x - y) / l;
    if (name === 'rbf') return a * Math.exp(-r * r / 2);
    if (name === 'm12') return a * Math.exp(-r);
    if (name === 'm32') { const z = Math.sqrt(3) * r; return a * (1 + z) * Math.exp(-z); }
    if (name === 'm52') { const z = Math.sqrt(5) * r; return a * (1 + z + z * z / 3) * Math.exp(-z); }
    if (name === 'periodic') return a * Math.exp(-2 * Math.sin(Math.PI * (x - y) / 2) ** 2 / (l * l));
    return a * (1 + x * y / 9);
  };
}

export const grid = (lo: number, hi: number, n: number) => Array.from({ length: n }, (_, i) => lo + (hi - lo) * i / (n - 1));
export function chol(a: number[][]): number[][] {
  const n = a.length;
  const l = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = a[i][j];
    for (let k = 0; k < j; k++) s -= l[i][k] * l[j][k];
    if (i === j && s <= 0) throw new Error('La matriz no es definida positiva: revisa kernel o jitter.');
    l[i][j] = i === j ? Math.sqrt(s) : s / l[j][j];
  }
  return l;
}
export function forward(l: number[][], b: number[]) {
  const x = Array(b.length).fill(0);
  for (let i = 0; i < b.length; i++) { let s = b[i]; for (let j = 0; j < i; j++) s -= l[i][j] * x[j]; x[i] = s / l[i][i]; }
  return x;
}
export function back(l: number[][], b: number[]) {
  const x = Array(b.length).fill(0);
  for (let i = b.length - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < b.length; j++) s -= l[j][i] * x[j]; x[i] = s / l[i][i]; }
  return x;
}
export const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

/** Posterior latente, con jitter de 1e-8 añadido a la matriz observada. */
export function posterior(xs: number[], ys: number[], test: number[], k: Kernel, noise: number) {
  const n = xs.length;
  if (!n) return { mean: test.map(() => 0), cov: test.map(x => test.map(y => k(x, y))), logEvidence: 0 };
  const l = chol(xs.map((x, i) => xs.map((y, j) => k(x, y) + (i === j ? noise + 1e-8 : 0))));
  const alpha = back(l, forward(l, ys));
  const v = test.map(x => forward(l, xs.map(y => k(x, y))));
  const mean = test.map(x => dot(xs.map(y => k(x, y)), alpha));
  const cov = test.map((x, i) => test.map((y, j) => k(x, y) - dot(v[i], v[j])));
  const logEvidence = -0.5 * dot(ys, alpha) - l.reduce((s, row, i) => s + Math.log(row[i]), 0) - n / 2 * Math.log(2 * Math.PI);
  return { mean, cov, logEvidence };
}

/** Muestras finitas conjuntas, no interpolación que garantice un proceso continuo. */
export function sample(mean: number[], cov: number[][], seed: number, count: number) {
  const n = mean.length;
  const l = chol(cov.map((row, i) => row.map((v, j) => v + (i === j ? 1e-8 : 0))));
  const random = rng(seed);
  return Array.from({ length: count }, () => {
    const z = Array.from({ length: n }, () => random.normal());
    return mean.map((m, i) => m + l[i].slice(0, i + 1).reduce((s, v, j) => s + v * z[j], 0));
  });
}
