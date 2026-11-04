/*
  EM para PPCA con datos faltantes (el algoritmo de la lección, escrito en TypeScript para que el interactivo lo ejecute de verdad).
  Modelo: x_i = μ + W z_i + ε_i, z_i ~ N(0, I_k), ε_i ~ N(0, σ² I). De cada fila solo se observan los píxeles O_i.
  Paso E (fila i): M_i = σ² I + Σ_{j∈O_i} w_j w_jᵀ, E[z_i] = M_i⁻¹ Σ_{j∈O_i} (x_ij - μ_j) w_j, Cov[z_i] = σ² M_i⁻¹.
  Paso M (píxel j): [μ_j, w_j] = (Σ_{i: j∈O_i} x_ij [1, E z_i]) (Σ_{i: j∈O_i} E[[1, z_i][1, z_i]ᵀ])⁻¹.
  σ² = (1/|obs|) Σ_{(i,j) obs} [(x_ij - μ_j - w_jᵀ E z_i)² + w_jᵀ Cov[z_i] w_j].
  La log-verosimilitud observada es ℓ = Σ_i log N(x_{i,O_i}; μ_{O_i}, W_o W_oᵀ + σ² I), que EM no hace bajar nunca.
*/
import { invM, logDetSPD, rng, zeros, type Mat } from './lib';

export interface EmTrace {
  /** imputación (n x d) tras t pasos de EM, t = 0..T; los píxeles observados conservan su valor */
  imputed: number[][][];
  /** raíz del error cuadrático medio sobre los píxeles que faltan, por iteración */
  rmse: number[];
  /** log-verosimilitud observada con los parámetros de cada iteración */
  ll: number[];
}

export function emPpcaMissing(X: number[][], O: boolean[][], truth: number[][], k: number, T: number, seed = 1): EmTrace {
  const n = X.length;
  const d = X[0].length;
  const g = rng(seed);
  // inicio: μ = media de lo observado, W pequeña y aleatoria, σ² = varianza de lo observado
  const mu = new Array(d).fill(0);
  const cnt = new Array(d).fill(0);
  let tot = 0;
  let totSq = 0;
  let nObs = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) if (O[i][j]) {
    mu[j] += X[i][j];
    cnt[j]++;
    tot += X[i][j];
    totSq += X[i][j] * X[i][j];
    nObs++;
  }
  for (let j = 0; j < d; j++) mu[j] = cnt[j] ? mu[j] / cnt[j] : tot / nObs;
  let W: Mat = Array.from({ length: d }, () => Array.from({ length: k }, () => g.normal(0, 0.1)));
  let s2 = Math.max(totSq / nObs - (tot / nObs) ** 2, 1e-3);
  const out: EmTrace = { imputed: [], rmse: [], ll: [] };

  const record = (Ez: number[][]) => {
    const imp = X.map((row, i) => row.map((v, j) => (O[i][j] ? v : mu[j] + W[j].reduce((s, w, f) => s + w * Ez[i][f], 0))));
    let se = 0;
    let m = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) if (!O[i][j]) {
      se += (imp[i][j] - truth[i][j]) ** 2;
      m++;
    }
    out.imputed.push(imp);
    out.rmse.push(m ? Math.sqrt(se / m) : 0);
  };

  for (let t = 0; t <= T; t++) {
    // paso E con los parámetros actuales
    const Ez: number[][] = [];
    const Ezz: Mat[] = [];
    const Vs: Mat[] = [];
    let ll = 0;
    for (let i = 0; i < n; i++) {
      const M = zeros(k, k);
      for (let a = 0; a < k; a++) M[a][a] = s2;
      const b = new Array(k).fill(0);
      let rr = 0;
      let no = 0;
      for (let j = 0; j < d; j++) {
        if (!O[i][j]) continue;
        no++;
        const r = X[i][j] - mu[j];
        rr += r * r;
        const w = W[j];
        for (let a = 0; a < k; a++) {
          b[a] += r * w[a];
          for (let c = a; c < k; c++) M[a][c] += w[a] * w[c];
        }
      }
      for (let a = 0; a < k; a++) for (let c = 0; c < a; c++) M[a][c] = M[c][a];
      const Mi = invM(M);
      const e = Mi.map((row) => row.reduce((s, v, c) => s + v * b[c], 0));
      let bMb = 0;
      for (let a = 0; a < k; a++) bMb += b[a] * e[a];
      ll += -0.5 * (no * Math.log(2 * Math.PI) + (no - k) * Math.log(s2) + logDetSPD(M) + (rr - bMb) / s2);
      Ez.push(e);
      Vs.push(Mi.map((row) => row.map((v) => v * s2)));
      Ezz.push(Mi.map((row, a) => row.map((v, c) => v * s2 + e[a] * e[c])));
    }
    out.ll.push(ll);
    record(Ez);
    if (t === T) break;
    // paso M: un sistema (k+1) x (k+1) por píxel
    const Wn: Mat = zeros(d, k);
    const mun = new Array(d).fill(0);
    for (let j = 0; j < d; j++) {
      const A = zeros(k + 1, k + 1);
      const rhs = new Array(k + 1).fill(0);
      for (let i = 0; i < n; i++) {
        if (!O[i][j]) continue;
        const e = Ez[i];
        A[0][0] += 1;
        rhs[0] += X[i][j];
        for (let a = 0; a < k; a++) {
          A[0][a + 1] += e[a];
          A[a + 1][0] += e[a];
          rhs[a + 1] += X[i][j] * e[a];
          for (let c = 0; c < k; c++) A[a + 1][c + 1] += Ezz[i][a][c];
        }
      }
      for (let a = 0; a <= k; a++) A[a][a] += 1e-8;
      const Ai = invM(A);
      const sol = Ai.map((row) => row.reduce((s, v, c) => s + v * rhs[c], 0));
      mun[j] = sol[0];
      for (let a = 0; a < k; a++) Wn[j][a] = sol[a + 1];
    }
    mu.splice(0, d, ...mun);
    W = Wn;
    let num = 0;
    let m = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) {
      if (!O[i][j]) continue;
      m++;
      const w = W[j];
      let pred = mu[j];
      for (let a = 0; a < k; a++) pred += w[a] * Ez[i][a];
      num += (X[i][j] - pred) ** 2;
      for (let a = 0; a < k; a++) for (let c = 0; c < k; c++) num += w[a] * Vs[i][a][c] * w[c];
    }
    s2 = Math.max(num / m, 1e-6);
  }
  return out;
}
