import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/* Utilidades compartidas por los interactivos de m02-l20 (Kronecker y descomposiciones tensoriales). */

export type Mat = number[][];
export type Cx = [number, number];

/** true tras el primer render en el cliente (los widgets que miden su ancho no se pintan en el servidor). */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Ancho del elemento en píxeles, actualizado con ResizeObserver. */
export function useElementWidth<T extends HTMLElement>(initial = 600) {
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

/** Redondeo a centésimas para coordenadas SVG (evita diferencias de hidratación). */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** Número con signo menos tipográfico; quita ceros finales si trim. */
export function nf(x: number, d = 2, trim = false): string {
  if (!Number.isFinite(x)) return '∞';
  let s = x.toFixed(d);
  if (trim && s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
  return s.replace('-', '−');
}

/** Número en notación científica compacta si es muy grande o muy pequeño. */
export function nsci(x: number, d = 3): string {
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e4) return nf(x, d);
  const e = Math.floor(Math.log10(a));
  return `${nf(x / 10 ** e, 2)}·10${superscript(e)}`;
}
function superscript(n: number) {
  const m: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  return String(n)
    .split('')
    .map((c) => m[c] ?? c)
    .join('');
}

/** Relleno divergente (azul negativo, rojo positivo) mezclando tokens del tema. */
export function divFill(v: number, vmax: number) {
  const t = Math.max(-1, Math.min(1, vmax > 0 ? v / vmax : 0));
  const p = Math.round(Math.abs(t) * 100);
  return `color-mix(in oklab, ${t >= 0 ? 'var(--div-pos)' : 'var(--div-neg)'} ${p}%, var(--div-mid))`;
}

/** Color de texto legible sobre divFill. */
export function divInk(v: number, vmax: number) {
  return Math.abs(v) / (vmax || 1) > 0.62 ? 'white' : 'var(--ink)';
}

/* ------------------------------------------------------------------ */
/* Álgebra pequeña                                                     */
/* ------------------------------------------------------------------ */

export const zeros = (m: number, n: number): Mat => Array.from({ length: m }, () => new Array(n).fill(0));

export function matMul(A: Mat, B: Mat): Mat {
  const m = A.length, k = B.length, n = B[0].length;
  const C = zeros(m, n);
  for (let i = 0; i < m; i++) for (let p = 0; p < k; p++) {
    const a = A[i][p];
    if (a === 0) continue;
    for (let j = 0; j < n; j++) C[i][j] += a * B[p][j];
  }
  return C;
}

export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));

/** Producto de Kronecker A ⊗ B. */
export function kron(A: Mat, B: Mat): Mat {
  const m = A.length, n = A[0].length, p = B.length, q = B[0].length;
  const K = zeros(m * p, n * q);
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) for (let k = 0; k < p; k++) for (let l = 0; l < q; l++) K[i * p + k][j * q + l] = A[i][j] * B[k][l];
  return K;
}

export const trace = (A: Mat) => A.reduce((s, r, i) => s + r[i], 0);

/** Determinante por eliminación con pivoteo parcial. */
export function det(A0: Mat): number {
  const A = A0.map((r) => r.slice());
  const n = A.length;
  let d = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (A[p][c] === 0) return 0;
    if (p !== c) {
      [A[p], A[c]] = [A[c], A[p]];
      d = -d;
    }
    d *= A[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
    }
  }
  return d;
}

/** Rango numérico por eliminación con pivoteo completo. */
export function rank(A0: Mat, tol = 1e-9): number {
  const A = A0.map((r) => r.slice());
  const m = A.length, n = A[0].length;
  const scale = Math.max(1e-300, ...A.flat().map(Math.abs));
  let rk = 0;
  const usedCol = new Array(n).fill(false);
  const usedRow = new Array(m).fill(false);
  for (let step = 0; step < Math.min(m, n); step++) {
    let best = 0, bi = -1, bj = -1;
    for (let i = 0; i < m; i++) if (!usedRow[i]) for (let j = 0; j < n; j++) if (!usedCol[j] && Math.abs(A[i][j]) > best) {
      best = Math.abs(A[i][j]);
      bi = i;
      bj = j;
    }
    if (bi < 0 || best <= tol * scale) break;
    usedRow[bi] = true;
    usedCol[bj] = true;
    rk++;
    for (let i = 0; i < m; i++) if (!usedRow[i]) {
      const f = A[i][bj] / A[bi][bj];
      for (let j = 0; j < n; j++) A[i][j] -= f * A[bi][j];
    }
  }
  return rk;
}

/** Resuelve X M = B para M simétrica R×R (B de forma m×R), con una regularización mínima si M es singular. */
export function solveRight(B: Mat, M: Mat): Mat {
  const R = M.length;
  const tr = Math.max(1e-300, trace(M));
  const A = M.map((r, i) => r.map((x, j) => x + (i === j ? 1e-12 * tr : 0)));
  // X M = B  <=>  M X^T = B^T (M simétrica)
  const Bt = transpose(B);
  const aug = A.map((r, i) => [...r, ...Bt[i]]);
  const w = aug[0].length;
  for (let c = 0; c < R; c++) {
    let p = c;
    for (let r = c + 1; r < R; r++) if (Math.abs(aug[r][c]) > Math.abs(aug[p][c])) p = r;
    [aug[p], aug[c]] = [aug[c], aug[p]];
    const piv = aug[c][c] || 1e-300;
    for (let k = c; k < w; k++) aug[c][k] /= piv;
    for (let r = 0; r < R; r++) if (r !== c) {
      const f = aug[r][c];
      if (f === 0) continue;
      for (let k = c; k < w; k++) aug[r][k] -= f * aug[c][k];
    }
  }
  const Xt = aug.map((r) => r.slice(R));
  return transpose(Xt);
}

/** Autovalores de una matriz simétrica pequeña (Jacobi cíclico), de mayor a menor. */
export function symEigvals(S0: Mat): number[] {
  const S = S0.map((r) => r.slice());
  const n = S.length;
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += S[i][j] ** 2;
    if (off < 1e-24) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(S[p][q]) < 1e-300) continue;
      const th = (S[q][q] - S[p][p]) / (2 * S[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) {
        const a = S[k][p], b = S[k][q];
        S[k][p] = c * a - s * b;
        S[k][q] = s * a + c * b;
      }
      for (let k = 0; k < n; k++) {
        const a = S[p][k], b = S[q][k];
        S[p][k] = c * a - s * b;
        S[q][k] = s * a + c * b;
      }
    }
  }
  return S.map((r, i) => r[i]).sort((a, b) => b - a);
}

/** Valores singulares de una matriz pequeña (raíces de los autovalores de A Aᵀ o AᵀA). */
export function singularValues(A: Mat): number[] {
  const G = A.length <= A[0].length ? matMul(A, transpose(A)) : matMul(transpose(A), A);
  return symEigvals(G).map((x) => Math.sqrt(Math.max(0, x)));
}

/* ------------------------------------------------------------------ */
/* Autovalores de matrices generales pequeñas                          */
/* ------------------------------------------------------------------ */

export const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdiv = (a: Cx, b: Cx): Cx => {
  const d = b[0] * b[0] + b[1] * b[1] || 1e-300;
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const csub = (a: Cx, b: Cx): Cx => [a[0] - b[0], a[1] - b[1]];
export const cabs = (a: Cx) => Math.hypot(a[0], a[1]);

/** Coeficientes [1, c1, ..., cn] de det(λI − A) por Faddeev-LeVerrier. */
export function charPoly(A: Mat): number[] {
  const n = A.length;
  const c = [1];
  let M = zeros(n, n);
  for (let k = 1; k <= n; k++) {
    // M_k = A M_{k-1} + c_{k-1} I
    const AM = matMul(A, M);
    M = AM.map((r, i) => r.map((x, j) => x + (i === j ? c[k - 1] : 0)));
    const AMk = matMul(A, M);
    c.push(-trace(AMk) / k);
  }
  return c;
}

/** Raíces de un polinomio mónico (coeficientes de mayor a menor grado) por Durand-Kerner. */
export function polyRoots(coef: number[]): Cx[] {
  const n = coef.length - 1;
  if (n === 0) return [];
  const bound = 1 + Math.max(...coef.slice(1).map(Math.abs));
  let z: Cx[] = Array.from({ length: n }, (_, k) => {
    const a = (2 * Math.PI * k) / n + 0.4;
    return [0.5 * bound * Math.cos(a), 0.5 * bound * Math.sin(a)] as Cx;
  });
  const p = (x: Cx): Cx => coef.reduce<Cx>((acc, c) => [acc[0] * x[0] - acc[1] * x[1] + c, acc[0] * x[1] + acc[1] * x[0]], [0, 0]);
  for (let it = 0; it < 800; it++) {
    let move = 0;
    z = z.map((zi, i) => {
      let den: Cx = [1, 0];
      z.forEach((zj, j) => {
        if (j !== i) den = cmul(den, csub(zi, zj));
      });
      const step = cdiv(p(zi), den);
      move = Math.max(move, cabs(step));
      return csub(zi, step);
    });
    if (move < 1e-14 * bound) break;
  }
  return z.map(([re, im]) => [re, Math.abs(im) < 1e-7 * bound ? 0 : im] as Cx);
}

/** Autovalores (complejos) de una matriz cuadrada pequeña. */
export function eigvals(A: Mat): Cx[] {
  if (A.length === 1) return [[A[0][0], 0]];
  if (A.length === 2) {
    const tr = A[0][0] + A[1][1];
    const d = A[0][0] * A[1][1] - A[0][1] * A[1][0];
    const disc = tr * tr / 4 - d;
    if (disc >= 0) {
      const s = Math.sqrt(disc);
      return [
        [tr / 2 + s, 0],
        [tr / 2 - s, 0],
      ];
    }
    const s = Math.sqrt(-disc);
    return [
      [tr / 2, s],
      [tr / 2, -s],
    ];
  }
  return polyRoots(charPoly(A));
}

export function fmtCx(z: Cx, d = 2): string {
  const [re, im] = z;
  if (Math.abs(im) < 5 * 10 ** -(d + 1)) return nf(re, d, true);
  const sgn = im < 0 ? '−' : '+';
  return `${nf(re, d, true)} ${sgn} ${nf(Math.abs(im), d, true)}i`;
}
