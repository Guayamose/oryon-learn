/*
  Utilidades numéricas de los interactivos de m09-l06 (autovalores y SVD en el ordenador).
  Todo en float64 de JavaScript, sin dependencias: los interactivos calculan de verdad lo que dibujan.
  - Álgebra real pequeña: productos, solve con pivoteo parcial, QR de Householder, reducción de Hessenberg.
  - Paso QR con desplazamiento sobre una simétrica tridiagonal (Givens) y desplazamiento de Wilkinson.
  - Autovalores de matrices complejas pequeñas: Hessenberg + QR con desplazamiento de Wilkinson y deflación.
  - Valor singular mínimo de una triangular compleja (iteración inversa sobre M*M).
  - SVD por Jacobi de una cara y autovalores simétricos por Jacobi cíclico.
  Sin importaciones para poder probarlo con node directamente.
*/

export type Mat = number[][];

export const zeros = (m: number, n: number): Mat => Array.from({ length: m }, () => new Array(n).fill(0));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const copy = (A: Mat): Mat => A.map((r) => r.slice());
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));

export function matmul(A: Mat, B: Mat): Mat {
  const m = A.length;
  const k = B.length;
  const n = B[0].length;
  const C = zeros(m, n);
  for (let i = 0; i < m; i++)
    for (let p = 0; p < k; p++) {
      const a = A[i][p];
      if (a === 0) continue;
      for (let j = 0; j < n; j++) C[i][j] += a * B[p][j];
    }
  return C;
}

export const matvec = (A: Mat, x: number[]): number[] => A.map((r) => r.reduce((s, a, j) => s + a * x[j], 0));
export const dot = (x: number[], y: number[]) => x.reduce((s, a, i) => s + a * y[i], 0);
export const norm = (x: number[]) => Math.hypot(...x);
export const scale = (x: number[], s: number) => x.map((a) => a * s);

/** Resuelve A x = b por eliminación con pivoteo parcial. Devuelve null si algún pivote es exactamente 0. */
export function solve(A: Mat, b: number[]): number[] | null {
  const n = A.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    if (M[p][k] === 0) return null;
    [M[k], M[p]] = [M[p], M[k]];
    for (let i = k + 1; i < n; i++) {
      const f = M[i][k] / M[k][k];
      for (let j = k; j <= n; j++) M[i][j] -= f * M[k][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}

/** Matriz ortogonal aleatoria reproducible (QR de Householder de una gaussiana con semilla). */
export function randomOrthogonal(n: number, normal: () => number): Mat {
  const G = Array.from({ length: n }, () => Array.from({ length: n }, () => normal()));
  return householderQR(G).Q;
}

/** QR de Householder de una matriz cuadrada real: A = Q R. */
export function householderQR(A0: Mat): { Q: Mat; R: Mat } {
  const n = A0.length;
  const R = copy(A0);
  const Q = eye(n);
  for (let k = 0; k < n - 1; k++) {
    const x = R.slice(k).map((r) => r[k]);
    const nx = norm(x);
    if (nx === 0) continue;
    const v = x.slice();
    v[0] += (x[0] >= 0 ? 1 : -1) * nx;
    const nv = norm(v);
    for (let i = 0; i < v.length; i++) v[i] /= nv;
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let i = k; i < n; i++) s += v[i - k] * R[i][j];
      for (let i = k; i < n; i++) R[i][j] -= 2 * v[i - k] * s;
    }
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = k; j < n; j++) s += Q[i][j] * v[j - k];
      for (let j = k; j < n; j++) Q[i][j] -= 2 * s * v[j - k];
    }
  }
  return { Q, R };
}

/** Reducción a Hessenberg superior con reflexiones de Householder: H = Qᵀ A Q (tridiagonal si A es simétrica). */
export function hessenberg(A0: Mat): Mat {
  const n = A0.length;
  const H = copy(A0);
  for (let k = 0; k < n - 2; k++) {
    const x = H.slice(k + 1).map((r) => r[k]);
    const nx = norm(x);
    if (nx === 0) continue;
    const v = x.slice();
    v[0] += (x[0] >= 0 ? 1 : -1) * nx;
    const nv = norm(v);
    for (let i = 0; i < v.length; i++) v[i] /= nv;
    // H <- P H (filas k+1..n-1)
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let i = k + 1; i < n; i++) s += v[i - k - 1] * H[i][j];
      for (let i = k + 1; i < n; i++) H[i][j] -= 2 * v[i - k - 1] * s;
    }
    // H <- H P (columnas k+1..n-1)
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = k + 1; j < n; j++) s += H[i][j] * v[j - k - 1];
      for (let j = k + 1; j < n; j++) H[i][j] -= 2 * s * v[j - k - 1];
    }
    for (let i = k + 2; i < n; i++) H[i][k] = 0;
  }
  return H;
}

/** Desplazamiento de Wilkinson: autovalor de [[a, b], [b, c]] más cercano a c. */
export function wilkinsonShift(a: number, b: number, c: number): number {
  const d = (a - c) / 2;
  if (b === 0) return c;
  const s = d >= 0 ? 1 : -1;
  return c - (s * b * b) / (Math.abs(d) + Math.hypot(d, b));
}

/**
 * Un paso QR con desplazamiento mu sobre el bloque [lo, hi] (inclusive) de una matriz simétrica tridiagonal T:
 * T_bloque - mu I = Q R,  T_bloque <- R Q + mu I. Se hace con rotaciones de Givens y se simetriza el resultado.
 */
export function qrStepTridiag(T: Mat, lo: number, hi: number, mu: number): void {
  const m = hi - lo + 1;
  const B = zeros(m, m);
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) B[i][j] = T[lo + i][lo + j] - (i === j ? mu : 0);
  const cs: [number, number][] = [];
  for (let k = 0; k < m - 1; k++) {
    const a = B[k][k];
    const b = B[k + 1][k];
    const r = Math.hypot(a, b);
    const c = r === 0 ? 1 : a / r;
    const s = r === 0 ? 0 : b / r;
    cs.push([c, s]);
    for (let j = 0; j < m; j++) {
      const x = B[k][j];
      const y = B[k + 1][j];
      B[k][j] = c * x + s * y;
      B[k + 1][j] = -s * x + c * y;
    }
  }
  for (let k = 0; k < m - 1; k++) {
    const [c, s] = cs[k];
    for (let i = 0; i < m; i++) {
      const x = B[i][k];
      const y = B[i][k + 1];
      B[i][k] = c * x + s * y;
      B[i][k + 1] = -s * x + c * y;
    }
  }
  for (let i = 0; i < m; i++)
    for (let j = 0; j < m; j++) {
      // RQ es tridiagonal simétrica en aritmética exacta: se fuerza la estructura
      const v = Math.abs(i - j) > 1 ? 0 : i === j ? B[i][j] + mu : (B[i][j] + B[j][i]) / 2;
      T[lo + i][lo + j] = v;
    }
}

/* ------------------------------------------------------------------ */
/* Complejos                                                           */
/* ------------------------------------------------------------------ */

export type C = [number, number];
export const cadd = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
export const csub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
export const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cconj = (a: C): C => [a[0], -a[1]];
export const cabs = (a: C) => Math.hypot(a[0], a[1]);
export function cdiv(a: C, b: C): C {
  // división de Smith, sin desbordamientos innecesarios
  if (Math.abs(b[0]) >= Math.abs(b[1])) {
    if (b[0] === 0 && b[1] === 0) return [Infinity, Infinity];
    const r = b[1] / b[0];
    const d = b[0] + b[1] * r;
    return [(a[0] + a[1] * r) / d, (a[1] - a[0] * r) / d];
  }
  const r = b[0] / b[1];
  const d = b[0] * r + b[1];
  return [(a[0] * r + a[1]) / d, (a[1] * r - a[0]) / d];
}
export function csqrt(a: C): C {
  const r = cabs(a);
  if (r === 0) return [0, 0];
  const re = Math.sqrt((r + Math.abs(a[0])) / 2);
  if (a[0] >= 0) return [re, a[1] / (2 * re)];
  return [Math.abs(a[1]) / (2 * re), a[1] >= 0 ? re : -re];
}

export type CMat = C[][];

/**
 * Autovalores de una matriz compleja pequeña (n ≤ 16): Hessenberg de Householder y QR con desplazamiento de Wilkinson
 * (autovalor de la 2×2 final más cercano a la esquina), rotaciones de Givens complejas y deflación.
 * Es un algoritmo estable hacia atrás: devuelve autovalores exactos de A + F con ‖F‖ del orden de u‖A‖.
 */
export function eigvalsComplex(A0: CMat, maxIter = 60): C[] {
  const n = A0.length;
  const H: CMat = A0.map((r) => r.map((z) => [z[0], z[1]] as C));
  // Hessenberg
  for (let k = 0; k < n - 2; k++) {
    const x = H.slice(k + 1).map((r) => r[k]);
    const nx = Math.sqrt(x.reduce((s, z) => s + z[0] * z[0] + z[1] * z[1], 0));
    if (nx === 0) continue;
    const a0 = cabs(x[0]);
    const ph: C = a0 === 0 ? [1, 0] : [x[0][0] / a0, x[0][1] / a0];
    const v = x.map((z) => [z[0], z[1]] as C);
    v[0] = cadd(v[0], [ph[0] * nx, ph[1] * nx]);
    const nv = Math.sqrt(v.reduce((s, z) => s + z[0] * z[0] + z[1] * z[1], 0));
    for (let i = 0; i < v.length; i++) v[i] = [v[i][0] / nv, v[i][1] / nv];
    for (let j = 0; j < n; j++) {
      let s: C = [0, 0];
      for (let i = k + 1; i < n; i++) s = cadd(s, cmul(cconj(v[i - k - 1]), H[i][j]));
      for (let i = k + 1; i < n; i++) H[i][j] = csub(H[i][j], cmul([2 * v[i - k - 1][0], 2 * v[i - k - 1][1]], s));
    }
    for (let i = 0; i < n; i++) {
      let s: C = [0, 0];
      for (let j = k + 1; j < n; j++) s = cadd(s, cmul(H[i][j], v[j - k - 1]));
      for (let j = k + 1; j < n; j++) H[i][j] = csub(H[i][j], cmul([2 * s[0], 2 * s[1]], cconj(v[j - k - 1])));
    }
    for (let i = k + 2; i < n; i++) H[i][k] = [0, 0];
  }
  const out: C[] = [];
  let hi = n - 1;
  let it = 0;
  const eps = 2.220446049250313e-16;
  while (hi >= 0) {
    if (hi === 0) {
      out.push(H[0][0]);
      break;
    }
    // busca el bloque activo [lo, hi]
    let lo = hi;
    while (lo > 0 && cabs(H[lo][lo - 1]) > eps * (cabs(H[lo][lo]) + cabs(H[lo - 1][lo - 1]))) lo--;
    if (lo === hi) {
      out.push(H[hi][hi]);
      if (hi > 0) H[hi][hi - 1] = [0, 0];
      hi--;
      it = 0;
      continue;
    }
    if (lo > 0) H[lo][lo - 1] = [0, 0];
    // desplazamiento de Wilkinson de la 2×2 final del bloque
    const a = H[hi - 1][hi - 1];
    const b = H[hi - 1][hi];
    const c = H[hi][hi - 1];
    const d = H[hi][hi];
    const tr = cadd(a, d);
    const det = csub(cmul(a, d), cmul(b, c));
    const half: C = [tr[0] / 2, tr[1] / 2];
    const disc = csqrt(csub(cmul(half, half), det));
    const l1 = cadd(half, disc);
    const l2 = csub(half, disc);
    let mu = cabs(csub(l1, d)) < cabs(csub(l2, d)) ? l1 : l2;
    it++;
    if (it % 11 === 0) mu = cadd(mu, [cabs(H[hi][hi - 1]) * 0.75, 0]); // desplazamiento excepcional
    if (it > maxIter) {
      // no debería pasar; se aceptan los valores diagonales del bloque
      for (let i = hi; i >= lo; i--) out.push(H[i][i]);
      hi = lo - 1;
      it = 0;
      continue;
    }
    for (let i = lo; i <= hi; i++) H[i][i] = csub(H[i][i], mu);
    const rots: [C, C][] = [];
    for (let k = lo; k < hi; k++) {
      const x = H[k][k];
      const y = H[k + 1][k];
      const r = Math.hypot(cabs(x), cabs(y));
      const cc: C = r === 0 ? [1, 0] : [x[0] / r, x[1] / r];
      const ss: C = r === 0 ? [0, 0] : [y[0] / r, y[1] / r];
      rots.push([cc, ss]);
      // G = [[conj(c), conj(s)], [-s, c]]
      for (let j = k; j <= hi; j++) {
        const p = H[k][j];
        const q = H[k + 1][j];
        H[k][j] = cadd(cmul(cconj(cc), p), cmul(cconj(ss), q));
        H[k + 1][j] = csub(cmul(cc, q), cmul(ss, p));
      }
    }
    for (let t = 0; t < rots.length; t++) {
      const k = lo + t;
      const [cc, ss] = rots[t];
      // H <- H Gᴴ, Gᴴ = [[c, -conj(s)], [s, conj(c)]]
      for (let i = lo; i <= Math.min(hi, k + 2); i++) {
        const p = H[i][k];
        const q = H[i][k + 1];
        H[i][k] = cadd(cmul(p, cc), cmul(q, ss));
        H[i][k + 1] = csub(cmul(q, cconj(cc)), cmul(p, cconj(ss)));
      }
    }
    for (let i = lo; i <= hi; i++) H[i][i] = cadd(H[i][i], mu);
  }
  return out;
}

/**
 * σ_min(z I − A) para A triangular superior real: iteración inversa sobre Mᴴ M con dos sustituciones triangulares.
 * Devuelve una aproximación por arriba muy ajustada (cociente de Rayleigh de la inversa).
 */
export function sigminTriangular(A: Mat, z: C, iters = 10): number {
  const n = A.length;
  // M = z I − A: la parte fuera de la diagonal es real (−a_ij); la diagonal, compleja (z − a_ii)
  const dr = new Float64Array(n);
  const di = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    dr[i] = z[0] - A[i][i];
    di[i] = z[1];
    if (dr[i] === 0 && di[i] === 0) return 0;
  }
  let xr = new Float64Array(n);
  let xi = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    xr[i] = 1 / Math.sqrt(n);
    xi[i] = (i % 2 ? 0.3 : -0.2) / Math.sqrt(n);
  }
  const wr = new Float64Array(n);
  const wi = new Float64Array(n);
  const yr = new Float64Array(n);
  const yi = new Float64Array(n);
  let est = Infinity;
  for (let t = 0; t < iters; t++) {
    // Mᴴ w = x: Mᴴ es triangular inferior, con (Mᴴ)_ij = conj(M_ji) = −a_ji fuera de la diagonal
    for (let i = 0; i < n; i++) {
      let sr = xr[i];
      let si = xi[i];
      for (let j = 0; j < i; j++) {
        const m = -A[j][i];
        sr -= m * wr[j];
        si -= m * wi[j];
      }
      // dividir por conj(d) = (dr − i di)
      const d2 = dr[i] * dr[i] + di[i] * di[i];
      wr[i] = (sr * dr[i] - si * di[i]) / d2;
      wi[i] = (si * dr[i] + sr * di[i]) / d2;
    }
    // M y = w
    for (let i = n - 1; i >= 0; i--) {
      let sr = wr[i];
      let si = wi[i];
      for (let j = i + 1; j < n; j++) {
        const m = -A[i][j];
        sr -= m * yr[j];
        si -= m * yi[j];
      }
      const d2 = dr[i] * dr[i] + di[i] * di[i];
      yr[i] = (sr * dr[i] + si * di[i]) / d2;
      yi[i] = (si * dr[i] - sr * di[i]) / d2;
    }
    let ny = 0;
    for (let i = 0; i < n; i++) ny += yr[i] * yr[i] + yi[i] * yi[i];
    ny = Math.sqrt(ny);
    if (!Number.isFinite(ny) || ny === 0) return 0;
    // ‖(MᴴM)⁻¹ x‖ con ‖x‖ = 1 tiende a 1/σ_min²
    est = 1 / Math.sqrt(ny);
    const nx = new Float64Array(n);
    const ni = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      nx[i] = yr[i] / ny;
      ni[i] = yi[i] / ny;
    }
    xr = nx;
    xi = ni;
  }
  return est;
}

/* ------------------------------------------------------------------ */
/* Jacobi                                                              */
/* ------------------------------------------------------------------ */

/** Valores singulares por Jacobi de una cara (Hestenes), en orden decreciente. */
export function svdJacobi(A0: Mat, sweeps = 30): number[] {
  const m = A0.length;
  const n = A0[0].length;
  const U = copy(A0);
  for (let sw = 0; sw < sweeps; sw++) {
    let off = 0;
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        let a = 0;
        let b = 0;
        let g = 0;
        for (let i = 0; i < m; i++) {
          a += U[i][p] * U[i][p];
          b += U[i][q] * U[i][q];
          g += U[i][p] * U[i][q];
        }
        if (g === 0 || Math.abs(g) <= 1e-17 * Math.sqrt(a * b)) continue;
        off = Math.max(off, Math.abs(g) / Math.sqrt(a * b));
        const zeta = (b - a) / (2 * g);
        const t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let i = 0; i < m; i++) {
          const x = U[i][p];
          const y = U[i][q];
          U[i][p] = c * x - s * y;
          U[i][q] = s * x + c * y;
        }
      }
    if (off < 1e-16) break;
  }
  const s = Array.from({ length: n }, (_, j) => Math.sqrt(U.reduce((acc, r) => acc + r[j] * r[j], 0)));
  return s.sort((x, y) => y - x);
}

/** Autovalores de una simétrica por Jacobi cíclico (muy preciso para la matriz que recibe), en orden decreciente. */
export function eigSymJacobi(S0: Mat, sweeps = 40): number[] {
  const n = S0.length;
  const S = copy(S0);
  for (let sw = 0; sw < sweeps; sw++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += S[p][q] * S[p][q];
    if (off === 0) break;
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        if (S[p][q] === 0) continue;
        const theta = (S[q][q] - S[p][p]) / (2 * S[p][q]);
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(1 + theta * theta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const x = S[k][p];
          const y = S[k][q];
          S[k][p] = c * x - s * y;
          S[k][q] = s * x + c * y;
        }
        for (let k = 0; k < n; k++) {
          const x = S[p][k];
          const y = S[q][k];
          S[p][k] = c * x - s * y;
          S[q][k] = s * x + c * y;
        }
      }
  }
  return S.map((r, i) => r[i]).sort((x, y) => y - x);
}

/** Número de cifras decimales correctas a partir de un error relativo (entre 0 y 16). */
export const digits = (relErr: number) => (relErr <= 0 ? 16 : Math.max(0, Math.min(16, -Math.log10(relErr))));
