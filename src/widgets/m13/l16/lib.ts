import { rng } from '@/widgets/kit';

/*
  Utilidades numéricas de m13-l16 (double descent).
  - symEig: autovalores y autovectores de una matriz simétrica pequeña (tred2 + tql2).
  - Motor de características aleatorias: regresión con p características ReLU o de Fourier sobre n = 40 puntos
    en R^8, descompuesta por SVD una sola vez por (p, semilla); después cualquier λ o σ se evalúa en milisegundos.
  - Fórmulas de riesgo del modelo lineal isotrópico (exactas en n finito y asintóticas de Hastie et al.).
  - Integración contra la ley de Marchenko-Pastur para el riesgo de ridge.
*/

/* Autodescomposición simétrica densa: tred2 + tql2 (la misma rutina que m12-l06 y m12-l16, copiada aquí
   para que la lección no dependa de carpetas ajenas). Orden creciente. */
/** Autovalores y autovectores de una matriz simétrica n × n (fila a fila en A). Orden creciente. */
function eigSymRows(A: ArrayLike<number>, n: number): { values: Float64Array; V: Float64Array[] } {
  const V: Float64Array[] = [];
  for (let i = 0; i < n; i++) {
    const row = new Float64Array(n);
    for (let j = 0; j < n; j++) row[j] = A[i * n + j];
    V.push(row);
  }
  const d = new Float64Array(n);
  const e = new Float64Array(n);
  if (n === 1) return { values: Float64Array.from([V[0][0]]), V: [Float64Array.from([1])] };

  // tred2: reducción a forma tridiagonal por Householder, acumulando las transformaciones
  for (let j = 0; j < n; j++) d[j] = V[n - 1][j];
  for (let i = n - 1; i > 0; i--) {
    let scale = 0;
    let h = 0;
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
        e[j] /= h;
        f += e[j] * d[j];
      }
      const hh = f / (h + h);
      for (let j = 0; j < i; j++) e[j] -= hh * d[j];
      for (let j = 0; j < i; j++) {
        f = d[j];
        g = e[j];
        for (let k = j; k <= i - 1; k++) V[k][j] -= f * e[k] + g * d[k];
        d[j] = V[i - 1][j];
        V[i][j] = 0;
      }
    }
    d[i] = h;
  }
  for (let i = 0; i < n - 1; i++) {
    V[n - 1][i] = V[i][i];
    V[i][i] = 1;
    const h = d[i + 1];
    if (h !== 0) {
      for (let k = 0; k <= i; k++) d[k] = V[k][i + 1] / h;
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

  // tql2: QL implícito sobre la tridiagonal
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
          for (let k = 0; k < n; k++) {
            const vk = V[k];
            h = vk[i + 1];
            vk[i + 1] = s * vk[i] + c * h;
            vk[i] = c * vk[i] - s * h;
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
  // orden creciente
  for (let i = 0; i < n - 1; i++) {
    let k = i;
    let p = d[i];
    for (let j = i + 1; j < n; j++)
      if (d[j] < p) {
        k = j;
        p = d[j];
      }
    if (k !== i) {
      d[k] = d[i];
      d[i] = p;
      for (let j = 0; j < n; j++) {
        const t = V[j][i];
        V[j][i] = V[j][k];
        V[j][k] = t;
      }
    }
  }
  return { values: d, V };
}

/** Autovalores y autovectores de una matriz simétrica m×m (fila mayor). Vectores en columnas de V (fila mayor). */
export function symEig(Ain: Float64Array, m: number): { w: Float64Array; V: Float64Array } {
  const { values, V: rows } = eigSymRows(Ain, m);
  const V = new Float64Array(m * m);
  for (let i = 0; i < m; i++) V.set(rows[i], i * m);
  return { w: values, V };
}

/** Valores singulares de una matriz gaussiana n×p de entradas N(0, 1), escalados por 1/√n. */
export function gaussianSingularValues(n: number, p: number, seed: number): Float64Array {
  const r = rng(seed);
  const X = new Float64Array(n * p);
  for (let i = 0; i < n * p; i++) X[i] = r.normal();
  const m = Math.min(n, p);
  const Gm = new Float64Array(m * m);
  if (p <= n) {
    for (let a = 0; a < p; a++)
      for (let b = a; b < p; b++) {
        let acc = 0;
        for (let i = 0; i < n; i++) acc += X[i * p + a] * X[i * p + b];
        Gm[a * m + b] = acc;
        Gm[b * m + a] = acc;
      }
  } else {
    for (let a = 0; a < n; a++)
      for (let b = a; b < n; b++) {
        let acc = 0;
        for (let k = 0; k < p; k++) acc += X[a * p + k] * X[b * p + k];
        Gm[a * m + b] = acc;
        Gm[b * m + a] = acc;
      }
  }
  const { w } = symEig(Gm, m);
  const s = new Float64Array(m);
  for (let i = 0; i < m; i++) s[i] = Math.sqrt(Math.max(w[i], 0) / n);
  return s.sort();
}

/* ------------------------------------------------------------------ */
/* Motor de características aleatorias                                 */
/* ------------------------------------------------------------------ */

export const RF_N = 40;
export const RF_D = 8;
export const RF_NTEST = 200;
export const RF_SEEDS = 16;
/** rejilla de p, aproximadamente logarítmica de 1 a 4n, densa cerca de p = n */
export const RF_PGRID = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 26, 30, 33, 36, 38, 39, 40, 41, 42, 44, 47, 52, 60, 70, 85, 100, 120, 140, 160];
export type FeatureKind = 'relu' | 'fourier';

interface RFFit {
  m: number;
  s: Float64Array;
  uf: Float64Array; // Uᵀ f*
  ue: Float64Array; // Uᵀ ε
  G: Float64Array; // F_test V, ntest × m
  ff: number;
  fe: number;
  ee: number;
}

export interface RFEngine {
  kind: FeatureKind;
  ftest: Float64Array;
  fits: RFFit[][]; // [índice de p][semilla]
  /** primeros puntos de test (semilla 0): f*(x) */
}

/** f*(x) = z + 0.5 sen(2z), con z = βᵀx y ‖β‖ = 1: lineal más una no linealidad suave. */
function makeBeta(): Float64Array {
  const r = rng(7);
  const b = new Float64Array(RF_D);
  let nn = 0;
  for (let i = 0; i < RF_D; i++) {
    b[i] = r.normal();
    nn += b[i] * b[i];
  }
  nn = Math.sqrt(nn);
  for (let i = 0; i < RF_D; i++) b[i] /= nn;
  return b;
}
const fstar = (x: Float64Array, off: number, beta: Float64Array) => {
  let z = 0;
  for (let k = 0; k < RF_D; k++) z += beta[k] * x[off + k];
  return z + 0.5 * Math.sin(2 * z);
};

export function buildRF(kind: FeatureKind): RFEngine {
  const n = RF_N;
  const d = RF_D;
  const nt = RF_NTEST;
  const pmax = RF_PGRID[RF_PGRID.length - 1];
  const beta = makeBeta();
  const rt = rng(12345);
  const Xt = new Float64Array(nt * d);
  for (let i = 0; i < nt * d; i++) Xt[i] = rt.normal();
  const ftest = new Float64Array(nt);
  for (let i = 0; i < nt; i++) ftest[i] = fstar(Xt, i * d, beta);
  const fits: RFFit[][] = RF_PGRID.map(() => []);
  for (let sd = 0; sd < RF_SEEDS; sd++) {
    const r = rng(1000 + sd);
    const X = new Float64Array(n * d);
    for (let i = 0; i < n * d; i++) X[i] = r.normal();
    const f = new Float64Array(n);
    const eps = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      f[i] = fstar(X, i * d, beta);
      eps[i] = r.normal();
    }
    // características anidadas: las p primeras columnas de una misma matriz W (d × pmax)
    const W = new Float64Array(d * pmax);
    for (let i = 0; i < d * pmax; i++) W[i] = r.normal() / Math.sqrt(d);
    const B = new Float64Array(pmax);
    for (let j = 0; j < pmax; j++) B[j] = r.uniform() * 2 * Math.PI;
    const raw = (Xs: Float64Array, rows: number) => {
      const out = new Float64Array(rows * pmax);
      for (let i = 0; i < rows; i++)
        for (let j = 0; j < pmax; j++) {
          let z = 0;
          for (let k = 0; k < d; k++) z += Xs[i * d + k] * W[k * pmax + j];
          out[i * pmax + j] = kind === 'relu' ? Math.max(0, z) : Math.cos(z + B[j]);
        }
      return out;
    };
    const F0 = raw(X, n);
    const Ft0 = raw(Xt, nt);
    let ff = 0;
    let fe = 0;
    let ee = 0;
    for (let i = 0; i < n; i++) {
      ff += f[i] * f[i];
      fe += f[i] * eps[i];
      ee += eps[i] * eps[i];
    }
    // gramianas sin escalar acumuladas columna a columna: K = Σ_j φ_j φ_jᵀ (n × n) y Kt (ntest × n)
    const K0 = new Float64Array(n * n);
    const Kt0 = new Float64Array(nt * n);
    let added = 0;
    RF_PGRID.forEach((p, pi) => {
      for (; added < p; added++) {
        const j = added;
        for (let a = 0; a < n; a++) {
          const fa = F0[a * pmax + j];
          if (fa === 0) continue;
          for (let b = 0; b < n; b++) K0[a * n + b] += fa * F0[b * pmax + j];
        }
        for (let i = 0; i < nt; i++) {
          const fi = Ft0[i * pmax + j];
          if (fi === 0) continue;
          for (let a = 0; a < n; a++) Kt0[i * n + a] += fi * F0[a * pmax + j];
        }
      }
      // escala 1/√p (ReLU) o √(2/p) (Fourier): la gramiana ΦΦᵀ converge al núcleo cuando p → ∞
      const sc2 = kind === 'relu' ? 1 / p : 2 / p;
      const K = new Float64Array(n * n);
      for (let i = 0; i < n * n; i++) K[i] = K0[i] * sc2;
      // Φ = U S Vᵀ; con la gramiana n × n: U = autovectores, s = √autovalores, G = Φ_test V = Kt U S⁻¹
      const { w, V } = symEig(K, n);
      const smax = Math.sqrt(Math.max(w[n - 1], 0));
      const rank = Math.min(n, p);
      const keep: number[] = [];
      for (let j = n - rank; j < n; j++) if (Math.sqrt(Math.max(w[j], 0)) > 1e-10 * smax) keep.push(j);
      const m = keep.length;
      const s = new Float64Array(m);
      const U = new Float64Array(n * m);
      const G = new Float64Array(nt * m);
      keep.forEach((j, c) => {
        const sj = Math.sqrt(w[j]);
        s[c] = sj;
        for (let i = 0; i < n; i++) U[i * m + c] = V[i * n + j];
      });
      for (let i = 0; i < nt; i++) {
        const row = i * n;
        for (let c = 0; c < m; c++) {
          let acc = 0;
          for (let a = 0; a < n; a++) acc += Kt0[row + a] * U[a * m + c];
          G[i * m + c] = (acc * sc2) / s[c];
        }
      }
      const uf = new Float64Array(m);
      const ue = new Float64Array(m);
      for (let c = 0; c < m; c++) {
        let a1 = 0;
        let a2 = 0;
        for (let i = 0; i < n; i++) {
          a1 += U[i * m + c] * f[i];
          a2 += U[i * m + c] * eps[i];
        }
        uf[c] = a1;
        ue[c] = a2;
      }
      fits[pi].push({ m, s, uf, ue, G, ff, fe, ee });
    });
  }
  return { kind, ftest, fits };
}

const rfCache = new Map<FeatureKind, RFEngine>();
/** Motor compartido entre interactivos (se construye una vez por tipo de característica). */
export function getRF(kind: FeatureKind): RFEngine {
  let E = rfCache.get(kind);
  if (!E) {
    E = buildRF(kind);
    rfCache.set(kind, E);
  }
  return E;
}

export interface RFPoint {
  p: number;
  train: number;
  test: number;
  bias2: number;
  variance: number;
  norm2: number;
  pTest: number;
  pTrain: number;
  smin: number;
  lambda: number;
}

/** Evalúa el motor para un ruido σ y un λ ≥ 0 (λ = 0: mínima norma). */
export function evalRF(E: RFEngine, sigma: number, lambda: number, onlyIndex?: number): RFPoint[] {
  const n = RF_N;
  const nt = RF_NTEST;
  const S = RF_SEEDS;
  const out: RFPoint[] = [];
  const idx = onlyIndex === undefined ? RF_PGRID.map((_, i) => i) : [onlyIndex];
  for (const pi of idx) {
    const mean = new Float64Array(nt);
    const sq = new Float64Array(nt);
    let train = 0;
    let norm2 = 0;
    let pTest = 0;
    let pTrain = 0;
    const smins: number[] = [];
    for (const F of E.fits[pi]) {
      const { m, s, uf, ue, G } = F;
      const k = new Float64Array(m);
      const h = new Float64Array(m);
      const uy = new Float64Array(m);
      let smin = Infinity;
      for (let c = 0; c < m; c++) {
        k[c] = lambda > 0 ? s[c] / (s[c] * s[c] + lambda) : 1 / s[c];
        h[c] = lambda > 0 ? (s[c] * s[c]) / (s[c] * s[c] + lambda) : 1;
        uy[c] = uf[c] + sigma * ue[c];
        smin = Math.min(smin, s[c]);
      }
      smins.push(m < Math.min(n, RF_PGRID[pi]) ? 0 : smin);
      const yy = F.ff + 2 * sigma * F.fe + sigma * sigma * F.ee;
      let fitPart = 0;
      let nw = 0;
      let pt = 0;
      for (let c = 0; c < m; c++) {
        fitPart += (2 * h[c] - h[c] * h[c]) * uy[c] * uy[c];
        nw += k[c] * k[c] * uy[c] * uy[c];
        pTrain += h[c] * h[c];
      }
      train += Math.max(0, yy - fitPart) / n;
      norm2 += nw;
      for (let i = 0; i < nt; i++) {
        let pred = 0;
        let sp = 0;
        for (let c = 0; c < m; c++) {
          const g = G[i * m + c] * k[c];
          pred += g * uy[c];
          sp += g * g;
        }
        mean[i] += pred;
        sq[i] += pred * pred;
        pt += sp;
      }
      pTest += (n * pt) / nt;
    }
    let test = 0;
    let b2naive = 0;
    let variance = 0;
    for (let i = 0; i < nt; i++) {
      const mu = mean[i] / S;
      const v = Math.max(0, (sq[i] - S * mu * mu) / (S - 1));
      b2naive += (mu - E.ftest[i]) ** 2;
      variance += v;
      test += sq[i] / S - 2 * mu * E.ftest[i] + E.ftest[i] ** 2;
    }
    test /= nt;
    variance /= nt;
    b2naive /= nt;
    smins.sort((a, b) => a - b);
    out.push({
      p: RF_PGRID[pi],
      train: train / S,
      test,
      // (f̄ − f*)² sobreestima el sesgo² en Var/S: se corrige restándolo
      bias2: Math.max(b2naive - variance / S, 0),
      variance,
      norm2: norm2 / S,
      pTest: pTest / S,
      pTrain: pTrain / S,
      smin: smins[Math.floor(S / 2)],
      lambda,
    });
  }
  return out;
}

export const LAMBDA_GRID = Array.from({ length: 29 }, (_, i) => 10 ** (-6 + (7 * i) / 28));

/** Para cada p, el λ de la rejilla con menor error de test medio (λ óptimo «oráculo»). */
export function evalRFOptimal(E: RFEngine, sigma: number): RFPoint[] {
  return RF_PGRID.map((_, pi) => {
    let best: RFPoint | null = null;
    for (const lam of LAMBDA_GRID) {
      const [pt] = evalRF(E, sigma, lam, pi);
      if (!best || pt.test < best.test) best = pt;
    }
    return best as RFPoint;
  });
}

/** Predicciones en test de la semilla 0 (para el diagrama de dispersión). */
export function predictSeed0(E: RFEngine, pi: number, sigma: number, lambda: number): Float64Array {
  const F = E.fits[pi][0];
  const out = new Float64Array(RF_NTEST);
  for (let i = 0; i < RF_NTEST; i++) {
    let pred = 0;
    for (let c = 0; c < F.m; c++) {
      const kc = lambda > 0 ? F.s[c] / (F.s[c] * F.s[c] + lambda) : 1 / F.s[c];
      pred += F.G[i * F.m + c] * kc * (F.uf[c] + sigma * F.ue[c]);
    }
    out[i] = pred;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Modelo lineal isotrópico                                            */
/* ------------------------------------------------------------------ */

/** Riesgo asintótico de mínima norma (Hastie et al., teorema 1). */
export function hastieRisk(gamma: number, r2: number, s2: number): number {
  if (gamma < 1) return (s2 * gamma) / (1 - gamma);
  if (gamma > 1) return r2 * (1 - 1 / gamma) + s2 / (gamma - 1);
  return Infinity;
}

/** Riesgo exacto en n finito con x ~ N(0, I_p), para n y p positivos y r², σ² no negativos. */
export function exactRisk(n: number, p: number, r2: number, s2: number): number {
  if (s2 === 0) return p <= n ? 0 : r2 * (1 - n / p);
  if (p <= n - 2) return (s2 * p) / (n - p - 1);
  if (p >= n + 2) return r2 * (1 - n / p) + (s2 * n) / (p - n - 1);
  return Infinity;
}

/** Densidad de Marchenko-Pastur de los autovalores no nulos de XᵀX/n (normalizada a 1 sobre su soporte). */
export function mpDensity(t: number, gamma: number): number {
  const a = (1 - Math.sqrt(gamma)) ** 2;
  const b = (1 + Math.sqrt(gamma)) ** 2;
  if (t <= a || t >= b) return 0;
  return Math.sqrt((b - t) * (t - a)) / (2 * Math.PI * Math.min(gamma, 1) * t);
}

/** Densidad de los valores singulares u = s/√n: g(u) = 2u f_MP(u²). */
export const mpSingularDensity = (u: number, gamma: number) => 2 * u * mpDensity(u * u, gamma);

/**
  Riesgo de ridge E‖ŵ_λ − w‖² con x ~ N(0, I_p), ‖w‖² = r², ruido σ², aproximado sustituyendo los
  autovalores de XᵀX por n veces la ley de Marchenko-Pastur con γ = p/n (más el átomo en 0 si p > n):
  R(λ) = Σᵢ (λ² r²/p + σ² μᵢ)/(μᵢ + λ)².
*/
export function ridgeRiskMP(n: number, p: number, r2: number, s2: number, lambda: number): number {
  const gamma = p / n;
  const a = (1 - Math.sqrt(gamma)) ** 2;
  const b = (1 + Math.sqrt(gamma)) ** 2;
  const m = Math.min(n, p);
  const K = 400;
  let acc = 0;
  // t = (a+b)/2 + (b−a)/2 cos θ: ∫ g(t) √((b−t)(t−a)) dt = ((b−a)/2)² ∫ g sin²θ dθ
  for (let i = 0; i < K; i++) {
    const th = ((i + 0.5) * Math.PI) / K;
    const t = (a + b) / 2 + ((b - a) / 2) * Math.cos(th);
    const mu = n * t;
    const g = ((lambda * lambda * r2) / p + s2 * mu) / (mu + lambda) ** 2;
    const dens = 1 / (2 * Math.PI * Math.min(gamma, 1) * t);
    acc += g * dens * Math.sin(th) ** 2;
  }
  acc *= ((b - a) / 2) ** 2 * (Math.PI / K);
  let R = m * acc;
  if (p > n) R += (p - n) * (lambda > 0 ? r2 / p : r2 / p); // autovalores nulos: término λ²(r²/p)/λ² = r²/p
  return R;
}

/** Resuelve A x = b con A simétrica definida positiva (m × m, fila mayor) por Cholesky. Devuelve null si falla. */
export function cholSolve(A: Float64Array, b: Float64Array, m: number): Float64Array | null {
  const L = new Float64Array(m * m);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * m + j];
      for (let k = 0; k < j; k++) s -= L[i * m + k] * L[j * m + k];
      if (i === j) {
        if (s <= 0) return null;
        L[i * m + i] = Math.sqrt(s);
      } else L[i * m + j] = s / L[j * m + j];
    }
  }
  const z = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i * m + k] * z[k];
    z[i] = s / L[i * m + i];
  }
  const x = new Float64Array(m);
  for (let i = m - 1; i >= 0; i--) {
    let s = z[i];
    for (let k = i + 1; k < m; k++) s -= L[k * m + i] * x[k];
    x[i] = s / L[i * m + i];
  }
  return x;
}

/**
  Media de ‖ŵ − w‖² del estimador de mínima norma con x ~ N(0, I_p), w = r·e₁, ruido N(0, σ²), en `reps` repeticiones.
  p < n: ŵ = (XᵀX)⁻¹Xᵀy; p > n: ŵ = Xᵀ(XXᵀ)⁻¹y.
*/
export function simulateMinNorm(n: number, p: number, r2: number, s2: number, reps: number, seed: number): number {
  const R = rng(seed);
  const r = Math.sqrt(r2);
  const sg = Math.sqrt(s2);
  let tot = 0;
  let used = 0;
  for (let t = 0; t < reps; t++) {
    const X = new Float64Array(n * p);
    for (let i = 0; i < n * p; i++) X[i] = R.normal();
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) y[i] = r * X[i * p] + sg * R.normal();
    let w: Float64Array | null;
    if (p < n) {
      const A = new Float64Array(p * p);
      const b = new Float64Array(p);
      for (let a = 0; a < p; a++) {
        for (let c = a; c < p; c++) {
          let s = 0;
          for (let i = 0; i < n; i++) s += X[i * p + a] * X[i * p + c];
          A[a * p + c] = s;
          A[c * p + a] = s;
        }
        let s = 0;
        for (let i = 0; i < n; i++) s += X[i * p + a] * y[i];
        b[a] = s;
      }
      w = cholSolve(A, b, p);
    } else {
      const K = new Float64Array(n * n);
      for (let a = 0; a < n; a++)
        for (let c = a; c < n; c++) {
          let s = 0;
          for (let k = 0; k < p; k++) s += X[a * p + k] * X[c * p + k];
          K[a * n + c] = s;
          K[c * n + a] = s;
        }
      const al = cholSolve(K, y, n);
      if (al) {
        w = new Float64Array(p);
        for (let i = 0; i < n; i++) for (let k = 0; k < p; k++) w[k] += X[i * p + k] * al[i];
      } else w = null;
    }
    if (!w) continue;
    let e = 0;
    for (let k = 0; k < p; k++) {
      const d = w[k] - (k === 0 ? r : 0);
      e += d * d;
    }
    tot += e;
    used++;
  }
  return used ? tot / used : NaN;
}
