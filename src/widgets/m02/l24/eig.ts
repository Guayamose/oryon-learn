/*
  Álgebra lineal numérica mínima y sin dependencias para los interactivos de m02-l24.
  Reducción de Householder a forma tridiagonal más QL implícito (el mismo esquema que LAPACK usa para
  matrices simétricas, en la versión clásica de EISPACK/JAMA). Sirve para n de unos pocos cientos en el
  navegador; para tamaños mayores se usa el modelo tridiagonal de Dumitriu y Edelman.
*/

/** Autovalores (y opcionalmente autovectores) de una matriz simétrica n×n en fila principal. No modifica `A`. */
export function symEig(A: Float64Array, n: number, vectors = false): { values: Float64Array; V: Float64Array | null } {
  // V[i*n + j]
  const V = Float64Array.from(A);
  const d = new Float64Array(n);
  const e = new Float64Array(n);
  const at = (i: number, j: number) => i * n + j;

  for (let j = 0; j < n; j++) d[j] = V[at(n - 1, j)];
  for (let i = n - 1; i > 0; i--) {
    let scale = 0;
    let h = 0;
    for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
    if (scale === 0) {
      e[i] = d[i - 1];
      for (let j = 0; j < i; j++) {
        d[j] = V[at(i - 1, j)];
        V[at(i, j)] = 0;
        V[at(j, i)] = 0;
      }
    } else {
      for (let k = 0; k < i; k++) {
        d[k] /= scale;
        h += d[k] * d[k];
      }
      let f = d[i - 1];
      let g = Math.sqrt(h);
      if (f > 0) g = -g;
      e[i] = scale * g;
      h -= f * g;
      d[i - 1] = f - g;
      for (let j = 0; j < i; j++) e[j] = 0;
      for (let j = 0; j < i; j++) {
        f = d[j];
        V[at(j, i)] = f;
        g = e[j] + V[at(j, j)] * f;
        for (let k = j + 1; k <= i - 1; k++) {
          g += V[at(k, j)] * d[k];
          e[k] += V[at(k, j)] * f;
        }
        e[j] = g;
      }
      f = 0;
      for (let j = 0; j < i; j++) {
        e[j] /= h;
        f += e[j] * d[j];
      }
      const hh = f / (h + h);
      for (let j = 0; j < i; j++) e[j] -= hh * d[j];
      for (let j = 0; j < i; j++) {
        f = d[j];
        g = e[j];
        for (let k = j; k <= i - 1; k++) V[at(k, j)] -= f * e[k] + g * d[k];
        d[j] = V[at(i - 1, j)];
        V[at(i, j)] = 0;
      }
    }
    d[i] = h;
  }
  if (vectors) {
    for (let i = 0; i < n - 1; i++) {
      V[at(n - 1, i)] = V[at(i, i)];
      V[at(i, i)] = 1;
      const h = d[i + 1];
      if (h !== 0) {
        for (let k = 0; k <= i; k++) d[k] = V[at(k, i + 1)] / h;
        for (let j = 0; j <= i; j++) {
          let g = 0;
          for (let k = 0; k <= i; k++) g += V[at(k, i + 1)] * V[at(k, j)];
          for (let k = 0; k <= i; k++) V[at(k, j)] -= g * d[k];
        }
      }
      for (let k = 0; k <= i; k++) V[at(k, i + 1)] = 0;
    }
    for (let j = 0; j < n; j++) {
      d[j] = V[at(n - 1, j)];
      V[at(n - 1, j)] = 0;
    }
    V[at(n - 1, n - 1)] = 1;
  } else {
    for (let j = 0; j < n; j++) d[j] = V[at(j, j)];
  }
  e[0] = 0;
  const values = tql(d, e, n, vectors ? V : null);
  return { values: values.d, V: values.V };
}

/** Autovalores de la tridiagonal simétrica con diagonal `d` y subdiagonal `off` (longitud n−1). Ordenados de menor a mayor. */
export function tridiagEig(d0: ArrayLike<number>, off: ArrayLike<number>): Float64Array {
  const n = d0.length;
  const d = Float64Array.from(d0);
  const e = new Float64Array(n);
  for (let i = 1; i < n; i++) e[i] = off[i - 1];
  return tql(d, e, n, null).d;
}

/** QL implícito. `e[i]` es la subdiagonal entre las filas i−1 e i (e[0] se ignora). Devuelve d ordenado ascendente. */
function tql(d: Float64Array, e: Float64Array, n: number, V: Float64Array | null): { d: Float64Array; V: Float64Array | null } {
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  let f = 0;
  let tst1 = 0;
  const eps = 2 ** -52;
  for (let l = 0; l < n; l++) {
    tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
    let m = l;
    while (m < n) {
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
        let h = g - d[l];
        for (let i = l + 2; i < n; i++) d[i] -= h;
        f += h;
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
          h = c * p;
          r = Math.hypot(p, e[i]);
          e[i + 1] = s * r;
          s = e[i] / r;
          c = p / r;
          p = c * d[i] - s * g;
          d[i + 1] = h + s * (c * g + s * d[i]);
          if (V) {
            for (let k = 0; k < n; k++) {
              h = V[k * n + i + 1];
              V[k * n + i + 1] = s * V[k * n + i] + c * h;
              V[k * n + i] = c * V[k * n + i] - s * h;
            }
          }
        }
        p = (-s * s2 * c3 * el1 * e[l]) / dl1;
        e[l] = s * p;
        d[l] = c * p;
      } while (Math.abs(e[l]) > eps * tst1 && iter < 60);
    }
    d[l] += f;
    e[l] = 0;
  }
  // orden ascendente (con vectores si hay)
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => d[a] - d[b]);
  const ds = new Float64Array(n);
  for (let i = 0; i < n; i++) ds[i] = d[idx[i]];
  let Vs: Float64Array | null = null;
  if (V) {
    Vs = new Float64Array(n * n);
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) Vs[k * n + j] = V[k * n + idx[j]];
  }
  return { d: ds, V: Vs };
}
