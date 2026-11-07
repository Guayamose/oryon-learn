/*
  Utilidades de los interactivos de m12-l22 (aprendizaje contrastivo de representaciones).
  - Piezas de presentación (escalas, texto SVG con halo, marcas de eje).
  - Una red pequeña (MLP de una capa oculta tanh con salida normalizada) con retropropagación a mano y la
    pérdida contrastiva del lote (NT-Xent estándar y la versión desacoplada con peso β sobre los negativos),
    para entrenar en el navegador sin dependencias.
*/
import { createElement as h, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

export const p2 = (x: number) => Math.round(x * 100) / 100;

/** Signo menos tipográfico. */
export const minus = (s: string) => s.replace(/^-/, '−');

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, q0: number, q1: number): Scale =>
  (v) =>
    p2(q0 + ((v - d0) / (d1 - d0 || 1)) * (q1 - q0));

/** Texto SVG con halo del color de fondo. */
export function SvgText({
  x,
  y,
  children,
  anchor = 'start',
  color = 'var(--ink-2)',
  size = 11,
  weight = 600,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  size?: number;
  weight?: number;
}) {
  return h(
    'text',
    {
      x: p2(x),
      y: p2(y),
      textAnchor: anchor,
      style: { ...TXT, fontSize: size, fontWeight: weight, fill: color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' },
    },
    children,
  );
}

/** Marcas «bonitas» para un eje lineal. */
export function linearTicks(lo: number, hi: number, target = 5): { v: number; label: string }[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const m = raw / pow;
  const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * pow;
  const out: { v: number; label: string }[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const vv = Number(v.toPrecision(10));
    out.push({ v: vv, label: minus(String(Math.abs(vv) < 1e-12 ? 0 : Number(vv.toPrecision(6)))) });
  }
  return out;
}

/** Marca de tiempo para ejecutar pasos hasta agotar un presupuesto de milisegundos. */
export const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/* ------------------------------------------------------------------ */
/* Red pequeña con salida normalizada                                  */
/* ------------------------------------------------------------------ */

/**
 * z = u / ‖u‖ con u = W₂ tanh(W₁ x + b₁) + b₂. Los lotes son matrices en fila (M x d) guardadas en Float64Array.
 */
export class Mlp {
  nin: number;
  nh: number;
  nout: number;
  W1: Float64Array;
  b1: Float64Array;
  W2: Float64Array;
  b2: Float64Array;

  constructor(nin: number, nh: number, nout: number, seed: number, gain = 0.9) {
    this.nin = nin;
    this.nh = nh;
    this.nout = nout;
    const g = rng(seed);
    this.W1 = Float64Array.from({ length: nh * nin }, () => g.normal() * gain);
    this.b1 = new Float64Array(nh);
    this.W2 = Float64Array.from({ length: nout * nh }, () => g.normal() / Math.sqrt(nh));
    this.b2 = new Float64Array(nout);
  }

  /** Pasada hacia delante: devuelve las activaciones ocultas A, las normas de u y los vectores unitarios Z. */
  forward(X: Float64Array, M: number): { A: Float64Array; n: Float64Array; Z: Float64Array } {
    const { nin, nh, nout } = this;
    const A = new Float64Array(M * nh);
    const Z = new Float64Array(M * nout);
    const n = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      for (let k = 0; k < nh; k++) {
        let s = this.b1[k];
        for (let j = 0; j < nin; j++) s += this.W1[k * nin + j] * X[i * nin + j];
        A[i * nh + k] = Math.tanh(s);
      }
      let sq = 0;
      for (let o = 0; o < nout; o++) {
        let s = this.b2[o];
        for (let k = 0; k < nh; k++) s += this.W2[o * nh + k] * A[i * nh + k];
        Z[i * nout + o] = s;
        sq += s * s;
      }
      const nr = Math.sqrt(sq) + 1e-12;
      n[i] = nr;
      for (let o = 0; o < nout; o++) Z[i * nout + o] /= nr;
    }
    return { A, n, Z };
  }

  /** Solo los vectores unitarios (para evaluar). */
  embed(X: Float64Array, M: number): Float64Array {
    return this.forward(X, M).Z;
  }

  /** Un paso de descenso con el gradiente dZ de la pérdida respecto a los vectores unitarios. */
  backward(X: Float64Array, M: number, f: { A: Float64Array; n: Float64Array; Z: Float64Array }, dZ: Float64Array, lr: number) {
    const { nin, nh, nout } = this;
    const dU = new Float64Array(M * nout);
    for (let i = 0; i < M; i++) {
      let dot = 0;
      for (let o = 0; o < nout; o++) dot += dZ[i * nout + o] * f.Z[i * nout + o];
      for (let o = 0; o < nout; o++) dU[i * nout + o] = (dZ[i * nout + o] - dot * f.Z[i * nout + o]) / f.n[i];
    }
    const dW2 = new Float64Array(nout * nh);
    const db2 = new Float64Array(nout);
    const dP = new Float64Array(M * nh);
    for (let i = 0; i < M; i++) {
      for (let o = 0; o < nout; o++) {
        const g = dU[i * nout + o];
        db2[o] += g;
        for (let k = 0; k < nh; k++) {
          dW2[o * nh + k] += g * f.A[i * nh + k];
          dP[i * nh + k] += g * this.W2[o * nh + k];
        }
      }
      for (let k = 0; k < nh; k++) {
        const a = f.A[i * nh + k];
        dP[i * nh + k] *= 1 - a * a;
      }
    }
    const dW1 = new Float64Array(nh * nin);
    const db1 = new Float64Array(nh);
    for (let i = 0; i < M; i++) {
      for (let k = 0; k < nh; k++) {
        const g = dP[i * nh + k];
        db1[k] += g;
        for (let j = 0; j < nin; j++) dW1[k * nin + j] += g * X[i * nin + j];
      }
    }
    for (let q = 0; q < this.W1.length; q++) this.W1[q] -= lr * dW1[q];
    for (let q = 0; q < this.b1.length; q++) this.b1[q] -= lr * db1[q];
    for (let q = 0; q < this.W2.length; q++) this.W2[q] -= lr * dW2[q];
    for (let q = 0; q < this.b2.length; q++) this.b2[q] -= lr * db2[q];
  }
}

/**
 * Gradiente de la pérdida contrastiva del lote respecto a los vectores unitarios Z (M x d, M = 2B vistas; la vista i
 * y la vista i + B son el par positivo). Con S = Z Zᵀ / τ y la diagonal excluida:
 *  - estándar (NT-Xent):  L_a = −S_{a,p(a)} + log Σ_{k ≠ a} e^{S_{ak}}           (el positivo está en el denominador)
 *  - desacoplada con peso β: L_a = −S_{a,p(a)} + β log Σ_{k ∉ {a, p(a)}} e^{S_{ak}} (β = 0: solo alineamiento)
 * La pérdida es la media sobre las M anclas, y el gradiente se multiplica por τ para que el ritmo de aprendizaje
 * sea comparable entre temperaturas. Devuelve dZ y el valor de la pérdida (sin multiplicar por τ).
 */
export function contrastiveGrad(Z: Float64Array, M: number, d: number, tau: number, beta: number, decoupled: boolean): { dZ: Float64Array; loss: number } {
  const B = M / 2;
  const S = new Float64Array(M * M);
  for (let a = 0; a < M; a++) {
    for (let b = 0; b < M; b++) {
      let s = 0;
      for (let o = 0; o < d; o++) s += Z[a * d + o] * Z[b * d + o];
      S[a * M + b] = s / tau;
    }
  }
  const dS = new Float64Array(M * M);
  let loss = 0;
  for (let a = 0; a < M; a++) {
    const p = a < B ? a + B : a - B;
    let mx = -Infinity;
    for (let k = 0; k < M; k++) {
      if (k === a || (decoupled && k === p)) continue;
      mx = Math.max(mx, S[a * M + k]);
    }
    let sum = 0;
    for (let k = 0; k < M; k++) {
      if (k === a || (decoupled && k === p)) continue;
      sum += Math.exp(S[a * M + k] - mx);
    }
    const lse = mx + Math.log(sum);
    const wgt = decoupled ? beta : 1;
    loss += (-S[a * M + p] + wgt * lse) / M;
    for (let k = 0; k < M; k++) {
      if (k === a || (decoupled && k === p)) continue;
      dS[a * M + k] += (wgt * Math.exp(S[a * M + k] - mx)) / sum / M;
    }
    dS[a * M + p] -= 1 / M;
  }
  const dZ = new Float64Array(M * d);
  for (let a = 0; a < M; a++) {
    for (let k = 0; k < M; k++) {
      const c = dS[a * M + k] + dS[k * M + a];
      if (c === 0) continue;
      for (let o = 0; o < d; o++) dZ[a * d + o] += c * Z[k * d + o];
    }
  }
  return { dZ, loss };
}

/* ------------------------------------------------------------------ */
/* Experimento de vistas: contenido y estilo (ToyViews)                */
/* ------------------------------------------------------------------ */

/** Matriz ortogonal 4 x 4 por Gram-Schmidt sobre columnas normales con semilla fija. */
export function orthogonal4(seed: number): number[][] {
  const g = rng(seed);
  const cols: number[][] = [];
  for (let k = 0; k < 4; k++) {
    let v = Array.from({ length: 4 }, () => g.normal());
    for (const u of cols) {
      const d = v.reduce((s, x, i) => s + x * u[i], 0);
      v = v.map((x, i) => x - d * u[i]);
    }
    const n = Math.hypot(...v);
    cols.push(v.map((x) => x / n));
  }
  return cols; // cols[k] es la columna k
}

export interface Retention {
  content: number;
  style: number;
}

/** R² medio (sobre las dy coordenadas de Y) de una regresión de los k vecinos más próximos entrenada en las primeras ntr filas y evaluada en el resto. */
export function knnR2(Z: Float64Array, d: number, Y: Float64Array, dy: number, n: number, ntr: number, k = 5): number {
  let acc = 0;
  const nbrs: number[][] = [];
  for (let i = ntr; i < n; i++) {
    const best: [number, number][] = [];
    for (let j = 0; j < ntr; j++) {
      let s = 0;
      for (let o = 0; o < d; o++) s += (Z[i * d + o] - Z[j * d + o]) ** 2;
      if (best.length < k || s < best[best.length - 1][0]) {
        best.push([s, j]);
        best.sort((p, q) => p[0] - q[0]);
        if (best.length > k) best.pop();
      }
    }
    nbrs.push(best.map((b) => b[1]));
  }
  for (let c = 0; c < dy; c++) {
    let mean = 0;
    for (let i = ntr; i < n; i++) mean += Y[i * dy + c] / (n - ntr);
    let sse = 0;
    let sst = 0;
    for (let i = ntr; i < n; i++) {
      let pred = 0;
      for (const j of nbrs[i - ntr]) pred += Y[j * dy + c] / k;
      sse += (pred - Y[i * dy + c]) ** 2;
      sst += (Y[i * dy + c] - mean) ** 2;
    }
    acc += (1 - sse / sst) / dy;
  }
  return acc;
}

/**
 * Mundo de juguete con dos factores independientes: contenido c en [−1, 1]² y estilo s en [−1, 1]² (600 ejemplos).
 * Se observa x = Q [c; s] en R⁴ con Q ortogonal fija, de modo que ningún eje de x es «el contenido» ni «el estilo».
 * Un aumento suma ruido normal de desviación σ_c al contenido y σ_s al estilo antes de mezclar. El codificador es
 * un MLP 4 → 32 → 3 con salida unitaria, entrenado con NT-Xent (lotes de 64 ejemplos, 128 vistas, τ = 0.3).
 */
export class ViewsLab {
  static N = 600;
  static NTR = 400;
  C: Float64Array;
  S: Float64Array;
  Q: number[][];
  net: Mlp;
  gen: ReturnType<typeof rng>;
  step = 0;
  constructor(seed = 0) {
    const g = rng(100 + seed);
    const N = ViewsLab.N;
    this.C = Float64Array.from({ length: N * 2 }, () => 2 * g.uniform() - 1);
    this.S = Float64Array.from({ length: N * 2 }, () => 2 * g.uniform() - 1);
    this.Q = orthogonal4(5);
    this.net = new Mlp(4, 32, 3, seed);
    this.gen = rng(200 + seed);
  }
  observe(c0: number, c1: number, s0: number, s1: number, out: Float64Array, o: number) {
    const f = [c0, c1, s0, s1];
    for (let r = 0; r < 4; r++) {
      let v = 0;
      for (let k = 0; k < 4; k++) v += this.Q[k][r] * f[k];
      out[o + r] = v;
    }
  }
  view(i: number, sc: number, ss: number, out: Float64Array, o: number) {
    const g = this.gen;
    this.observe(this.C[2 * i] + sc * g.normal(), this.C[2 * i + 1] + sc * g.normal(), this.S[2 * i] + ss * g.normal(), this.S[2 * i + 1] + ss * g.normal(), out, o);
  }
  train(sc: number, ss: number, steps: number, B = 64, tau = 0.3, lr = 0.5) {
    const N = ViewsLab.N;
    const M = 2 * B;
    for (let t = 0; t < steps; t++) {
      const idx = Array.from({ length: N }, (_, i) => i);
      for (let i = 0; i < B; i++) {
        const j = i + Math.floor(this.gen.uniform() * (N - i));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
      const X = new Float64Array(M * 4);
      for (let i = 0; i < B; i++) {
        this.view(idx[i], sc, ss, X, 4 * i);
        this.view(idx[i], sc, ss, X, 4 * (i + B));
      }
      const f = this.net.forward(X, M);
      const { dZ } = contrastiveGrad(f.Z, M, 3, tau, 1, false);
      this.net.backward(X, M, f, dZ, lr);
      this.step++;
    }
  }
  embedAll(): Float64Array {
    const N = ViewsLab.N;
    const X = new Float64Array(N * 4);
    for (let i = 0; i < N; i++) this.observe(this.C[2 * i], this.C[2 * i + 1], this.S[2 * i], this.S[2 * i + 1], X, 4 * i);
    return this.net.embed(X, N);
  }
  retention(): Retention {
    const N = ViewsLab.N;
    const Z = this.embedAll();
    return { content: knnR2(Z, 3, this.C, 2, N, ViewsLab.NTR), style: knnR2(Z, 3, this.S, 2, N, ViewsLab.NTR) };
  }
}

/* ------------------------------------------------------------------ */
/* Deriva de las claves de la cola (MocoQueue)                         */
/* ------------------------------------------------------------------ */

export const DRIFT_N = 8;
export const DRIFT_PER = 25;

/** Puntos de evaluación: 8 grupos de 25 puntos del plano. */
export function driftPoints(): Float64Array {
  const g = rng(11);
  const X = new Float64Array(DRIFT_N * DRIFT_PER * 2);
  for (let c = 0; c < DRIFT_N; c++) {
    const a = (2 * Math.PI * c) / DRIFT_N;
    for (let i = 0; i < DRIFT_PER; i++) {
      const k = c * DRIFT_PER + i;
      X[2 * k] = 1.7 * Math.cos(a) + 0.5 * g.normal();
      X[2 * k + 1] = 1.7 * Math.sin(a) + 0.5 * g.normal();
    }
  }
  return X;
}

export interface DriftCfg {
  /** momento m del codificador de claves */
  m: number;
  /** tamaño de la cola */
  K: number;
  /** claves nuevas por paso (tamaño del lote) */
  B: number;
  /** distancia que recorre la tendencia sistemática de los parámetros cada 1000 pasos */
  speed: number;
  /** desviación típica del ruido de minilote en cada parámetro */
  noise: number;
}

export interface DriftResult {
  /** coordenada de los parámetros a lo largo de la dirección de la tendencia, en los últimos pasos */
  series: { t: number; q: number; k: number }[];
  /** coseno medio entre la clave almacenada con una cierta edad y la recalculada con el codificador de claves actual */
  ageCurve: { age: number; cos: number }[];
  /** media de esa consistencia sobre toda la cola (edades 1 a K/B) */
  meanCos: number;
  /** coseno medio entre la clave y la del codificador de la tendencia sin ruido (lo que la consulta intenta igualar) en el mismo punto */
  lagCos: number;
  oldest: number;
  timeConstant: number;
}

/**
 * Modelo estilizado de la deriva. Los parámetros del codificador de consultas siguen
 *   θ_q(t) = θ_0 + v t u + ν ξ_t,
 * con u una dirección fija de norma 1, v la velocidad de la tendencia y ξ_t ruido normal independiente en cada paso
 * (la fluctuación de un paso de SGD alrededor de la trayectoria). El codificador de claves es la media móvil
 * θ_k(t+1) = m θ_k(t) + (1 − m) θ_q(t+1). Las claves son las salidas normalizadas del MLP 2 → 32 → 3 de lib sobre 200 puntos fijos.
 * No hay aprendizaje: se prescribe la trayectoria para aislar lo que hace el momento.
 */
export function driftSim(cfg: DriftCfg, T = 2500, W = 1000): DriftResult {
  const net = new Mlp(2, 32, 3, 5);
  const keys = new Mlp(2, 32, 3, 5);
  const X = driftPoints();
  const n = DRIFT_N * DRIFT_PER;
  const parts = ['W1', 'b1', 'W2', 'b2'] as const;
  const theta0 = parts.map((p) => Float64Array.from(net[p]));
  const P = theta0.reduce((s, a) => s + a.length, 0);
  const g = rng(17);
  const dir = parts.map((p) => Float64Array.from({ length: net[p].length }, () => g.normal()));
  const nrm = Math.sqrt(dir.reduce((s, a) => s + a.reduce((t, x) => t + x * x, 0), 0));
  const noiseRng = rng(23);
  const kTheta = theta0.map((a) => Float64Array.from(a));
  const qTheta = theta0.map((a) => Float64Array.from(a));
  const hist: Float64Array[][] = [];
  const series: { t: number; q: number; k: number }[] = [];
  const coord = (th: Float64Array[]) => {
    let s = 0;
    for (let i = 0; i < parts.length; i++) for (let j = 0; j < th[i].length; j++) s += ((th[i][j] - theta0[i][j]) * dir[i][j]) / nrm;
    return s;
  };
  const oldest = Math.max(1, Math.ceil(cfg.K / cfg.B));
  const keep = Math.max(oldest, 1) + 1;
  for (let t = 1; t <= T; t++) {
    for (let i = 0; i < parts.length; i++) {
      for (let j = 0; j < qTheta[i].length; j++) {
        qTheta[i][j] = theta0[i][j] + ((cfg.speed * t) / 1000) * (dir[i][j] / nrm) + cfg.noise * noiseRng.normal();
        kTheta[i][j] = cfg.m * kTheta[i][j] + (1 - cfg.m) * qTheta[i][j];
      }
    }
    if (t > T - keep) hist.push(kTheta.map((a) => Float64Array.from(a)));
    if (t > T - W) series.push({ t, q: coord(qTheta), k: coord(kTheta) });
  }
  const setNet = (m: Mlp, th: Float64Array[]) => parts.forEach((p, i) => m[p].set(th[i]));
  const cosMean = (A: Float64Array, Bv: Float64Array) => {
    let tot = 0;
    for (let i = 0; i < n; i++) {
      let c = 0;
      for (let o = 0; o < 3; o++) c += A[3 * i + o] * Bv[3 * i + o];
      tot += c / n;
    }
    return tot;
  };
  setNet(keys, kTheta);
  const fresh = keys.embed(X, n);
  const nb = Math.min(oldest, 16);
  const ageCurve: { age: number; cos: number }[] = [];
  let tot = 0;
  let cnt = 0;
  const probe = new Mlp(2, 32, 3, 5);
  for (let a = 1; a <= oldest; a++) {
    const snap = hist[hist.length - 1 - a];
    if (!snap) break;
    setNet(probe, snap);
    const c = cosMean(probe.embed(X, n), fresh);
    tot += c;
    cnt++;
    const stride = Math.max(1, Math.floor(oldest / nb));
    if (a % stride === 0 || a === 1 || a === oldest) ageCurve.push({ age: a, cos: c });
  }
  const trendNet = new Mlp(2, 32, 3, 5);
  setNet(
    trendNet,
    theta0.map((a, i) => Float64Array.from(a, (x, j) => x + ((cfg.speed * T) / 1000) * (dir[i][j] / nrm))),
  );
  const lagCos = cosMean(trendNet.embed(X, n), fresh);
  return { series, ageCurve, meanCos: cnt ? tot / cnt : 1, lagCos, oldest, timeConstant: 1 / (1 - cfg.m) };
}

/* ------------------------------------------------------------------ */
/* Pesos de los negativos según la temperatura (TemperatureWeights)    */
/* ------------------------------------------------------------------ */

/** N similitudes coseno entre un ancla fija y N vectores uniformes sobre S^{d−1}: la primera coordenada de un vector normal normalizado. */
export function sphereSimilarities(d: number, N: number, seed: number): Float64Array {
  const g = rng(seed);
  const out = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let first = 0;
    let sq = 0;
    for (let o = 0; o < d; o++) {
      const v = g.normal();
      if (o === 0) first = v;
      sq += v * v;
    }
    out[i] = first / Math.sqrt(sq);
  }
  return out;
}

/** Densidad de la similitud coseno de dos vectores uniformes en S^{d−1}, proporcional a (1 − s²)^{(d−3)/2}, normalizada numéricamente. */
export function sphereDensity(d: number, n = 400): { s: Float64Array; p: Float64Array } {
  const s = new Float64Array(n);
  const p = new Float64Array(n);
  let tot = 0;
  for (let i = 0; i < n; i++) {
    s[i] = -1 + (2 * (i + 0.5)) / n;
    p[i] = Math.pow(1 - s[i] * s[i], (d - 3) / 2);
    tot += p[i] * (2 / n);
  }
  for (let i = 0; i < n; i++) p[i] /= tot;
  return { s, p };
}
