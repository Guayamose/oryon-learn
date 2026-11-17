/*
  Utilidades de los interactivos de m14-l09 (modelos de variables latentes).
  Todo es JS ligero y determinista (semillas con rng del kit): LDA generativo, mezcla de expertos con EM (compuerta
  softmax por Newton con retroceso), EM en una red con un nodo oculto, EM de los modelos de alineamiento IBM 1 y
  mezcla gaussiana isótropa con reinicios y alineamiento de etiquetas. Los datos de cada figura salen de estos modelos
  explícitos, que el texto de la lección describe.
*/
import { rng } from '@/widgets/kit';

export type P2 = [number, number];

export const logsumexp = (a: number[]) => {
  const m = Math.max(...a);
  if (!isFinite(m)) return m;
  let s = 0;
  for (const v of a) s += Math.exp(v - m);
  return m + Math.log(s);
};

/** Gamma(a, 1) por Marsaglia y Tsang (con el truco de potenciación para a < 1). */
export function gammaSample(r: ReturnType<typeof rng>, a: number): number {
  if (a < 1) {
    let u = r.uniform();
    while (u === 0) u = r.uniform();
    return gammaSample(r, a + 1) * Math.pow(u, 1 / a);
  }
  const d = a - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = r.normal();
    let v = 1 + c * x;
    while (v <= 0) {
      x = r.normal();
      v = 1 + c * x;
    }
    v = v * v * v;
    const u = r.uniform();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function dirichletSample(r: ReturnType<typeof rng>, alpha: number[]): number[] {
  const g = alpha.map((a) => Math.max(gammaSample(r, a), 1e-300));
  const s = g.reduce((p, q) => p + q, 0);
  return g.map((v) => v / s);
}

export function categorical(r: ReturnType<typeof rng>, p: number[]): number {
  let u = r.uniform();
  for (let k = 0; k < p.length; k++) {
    u -= p[k];
    if (u < 0) return k;
  }
  return p.length - 1;
}

/* ------------------------------------------------------------------ */
/* LDA: historia generativa                                            */
/* ------------------------------------------------------------------ */

export const VOCAB = ['red', 'dato', 'gol', 'célula', 'precio', 'campo', 'modelo', 'liga', 'gen', 'riesgo', 'pase', 'proteína'];
export const NTOPIC = 3;

export interface LdaCorpus {
  topics: number[][]; // K x V
  theta: number[][]; // D x K
  z: number[][]; // D x N
  w: number[][]; // D x N
}

/** Corpus de la historia generativa de LDA con K = 3 temas, V = 12 palabras y Dirichlet simétricas. */
export function ldaCorpus(alpha: number, beta: number, nDocs: number, nWords: number, seed: number): LdaCorpus {
  const rt = rng(1000 + seed);
  const topics = Array.from({ length: NTOPIC }, () => dirichletSample(rt, Array(VOCAB.length).fill(beta)));
  const theta: number[][] = [];
  const z: number[][] = [];
  const w: number[][] = [];
  for (let d = 0; d < nDocs; d++) {
    const r = rng(50000 + seed * 977 + d);
    const th = dirichletSample(r, Array(NTOPIC).fill(alpha));
    const zd: number[] = [];
    const wd: number[] = [];
    for (let n = 0; n < nWords; n++) {
      const k = categorical(r, th);
      zd.push(k);
      wd.push(categorical(r, topics[k]));
    }
    theta.push(th);
    z.push(zd);
    w.push(wd);
  }
  return { topics, theta, z, w };
}

/** Número efectivo de elementos exp(H(p)). */
export const effSupport = (p: number[]) => Math.exp(-p.reduce((s, q) => s + (q > 0 ? q * Math.log(q) : 0), 0));

/* ------------------------------------------------------------------ */
/* Mezcla de expertos lineales con compuerta softmax                   */
/* ------------------------------------------------------------------ */

export interface XY {
  x: number[];
  y: number[];
}

/** Función a trozos de la figura: tres regímenes lineales con saltos. */
export const PIECES = [
  { lo: -1, hi: -0.3, a: 1.3, b: 2.2 },
  { lo: -0.3, hi: 0.35, a: 0.55, b: -3.2 },
  { lo: 0.35, hi: 1, a: -1.1, b: 1.9 },
];
export const pieceF = (x: number) => {
  const p = PIECES.find((q) => x < q.hi) ?? PIECES[PIECES.length - 1];
  return p.a + p.b * x;
};
export const PIECE_NOISE = 0.12;

export function pieceData(n: number, seed: number, noise = PIECE_NOISE): XY {
  const r = rng(seed);
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < n; i++) {
    const xi = -1 + (2 * (i + r.uniform() * 0.999)) / n; // estratificado: cobertura pareja del eje
    x.push(xi);
    y.push(pieceF(xi) + noise * r.normal());
  }
  return { x, y };
}

export interface MoE {
  w: number[][]; // K x 2: expertos y = w0 + w1 x
  sig2: number[]; // varianzas
  v: number[][]; // K x 2: logits de la compuerta v0 + v1 x (la última fila vale 0)
}

export const gate = (m: MoE, x: number): number[] => {
  const K = m.v.length;
  const a = Array.from({ length: K }, (_, k) => m.v[k][0] + m.v[k][1] * x);
  const mx = Math.max(...a);
  const e = a.map((q) => Math.exp(q - mx));
  const s = e.reduce((p, q) => p + q, 0);
  return e.map((q) => q / s);
};

const normPdfLog = (y: number, mu: number, s2: number) => -0.5 * Math.log(2 * Math.PI * s2) - ((y - mu) * (y - mu)) / (2 * s2);

export function moeResp(m: MoE, d: XY): { resp: number[][]; ll: number } {
  const K = m.v.length;
  let ll = 0;
  const resp = d.x.map((x, i) => {
    const g = gate(m, x);
    const lp = Array.from({ length: K }, (_, k) => Math.log(Math.max(g[k], 1e-300)) + normPdfLog(d.y[i], m.w[k][0] + m.w[k][1] * x, m.sig2[k]));
    const l = logsumexp(lp);
    ll += l;
    return lp.map((q) => Math.exp(q - l));
  });
  return { resp, ll: ll / d.x.length };
}

function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const piv = M[c][c] || 1e-12;
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / piv;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k];
    x[i] = s / (M[i][i] || 1e-12);
  }
  return x;
}

const RHO = 1e-6; // ridge mínima de la compuerta: evita pesos infinitos con datos separables
const gateQ = (v: number[][], d: XY, resp: number[][]) => {
  const K = v.length;
  let q = 0;
  for (let i = 0; i < d.x.length; i++) {
    const a = Array.from({ length: K }, (_, k) => v[k][0] + v[k][1] * d.x[i]);
    const l = logsumexp(a);
    for (let k = 0; k < K; k++) q += resp[i][k] * (a[k] - l);
  }
  let pen = 0;
  for (const row of v) pen += row[0] * row[0] + row[1] * row[1];
  return q - 0.5 * RHO * pen;
};

/**
 * Paso M de la compuerta: regresión logística multinomial con objetivos blandos (las responsabilidades). Hasta
 * `maxNewton` pasos de Newton con retroceso (IRLS); cada paso sube Q, así que el conjunto es un EM generalizado.
 */
export function gateMStep(v0: number[][], d: XY, resp: number[][], maxNewton = 3): number[][] {
  const K = v0.length;
  if (K === 1) return v0;
  let v = v0.map((r) => [...r]);
  let q = gateQ(v, d, resp);
  const F = K - 1; // la última clase es la de referencia
  for (let it = 0; it < maxNewton; it++) {
    const g = Array(2 * F).fill(0);
    const H = Array.from({ length: 2 * F }, () => Array(2 * F).fill(0));
    for (let i = 0; i < d.x.length; i++) {
      const phi = [1, d.x[i]];
      const p = gate({ w: [], sig2: [], v }, d.x[i]);
      for (let j = 0; j < F; j++) {
        for (let a = 0; a < 2; a++) g[2 * j + a] += (resp[i][j] - p[j]) * phi[a];
        for (let k = 0; k < F; k++) {
          const hjk = p[j] * ((j === k ? 1 : 0) - p[k]);
          for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) H[2 * j + a][2 * k + b] += hjk * phi[a] * phi[b];
        }
      }
    }
    for (let j = 0; j < F; j++)
      for (let a = 0; a < 2; a++) {
        g[2 * j + a] -= RHO * v[j][a];
        H[2 * j + a][2 * j + a] += RHO + 1e-9;
      }
    const step = solve(H, g);
    let t = 1;
    let accepted = false;
    for (let bt = 0; bt < 12; bt++) {
      const cand = v.map((r, j) => (j < F ? [r[0] + t * step[2 * j], r[1] + t * step[2 * j + 1]] : [0, 0]));
      const qc = gateQ(cand, d, resp);
      if (qc >= q - 1e-12) {
        v = cand;
        q = qc;
        accepted = true;
        break;
      }
      t /= 2;
    }
    if (!accepted) break;
  }
  return v;
}

/** Un paso de EM completo (E implícito en moeResp). */
export function moeStep(m: MoE, d: XY): MoE {
  const K = m.v.length;
  const { resp } = moeResp(m, d);
  const w: number[][] = [];
  const sig2: number[] = [];
  for (let k = 0; k < K; k++) {
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    let t0 = 0;
    let t1 = 0;
    for (let i = 0; i < d.x.length; i++) {
      const r = resp[i][k];
      s0 += r;
      s1 += r * d.x[i];
      s2 += r * d.x[i] * d.x[i];
      t0 += r * d.y[i];
      t1 += r * d.x[i] * d.y[i];
    }
    const det = s0 * s2 - s1 * s1;
    if (s0 < 1e-8 || Math.abs(det) < 1e-12) {
      w.push(m.w[k]);
      sig2.push(m.sig2[k]);
      continue;
    }
    const w0 = (s2 * t0 - s1 * t1) / det;
    const w1 = (s0 * t1 - s1 * t0) / det;
    let rss = 0;
    for (let i = 0; i < d.x.length; i++) rss += resp[i][k] * (d.y[i] - w0 - w1 * d.x[i]) ** 2;
    w.push([w0, w1]);
    sig2.push(Math.max(rss / s0, 1e-3));
  }
  return { w, sig2, v: gateMStep(m.v, d, resp) };
}

export function moeInit(K: number, d: XY, seed: number, symmetric: boolean): MoE {
  const r = rng(seed);
  const my = d.y.reduce((p, q) => p + q, 0) / d.y.length;
  const vy = d.y.reduce((p, q) => p + (q - my) ** 2, 0) / d.y.length;
  if (symmetric) {
    return { w: Array.from({ length: K }, () => [my, 0]), sig2: Array(K).fill(vy), v: Array.from({ length: K }, () => [0, 0]) };
  }
  return {
    w: Array.from({ length: K }, () => [my + 0.8 * r.normal(), 1.5 * r.normal()]),
    sig2: Array(K).fill(vy),
    v: Array.from({ length: K }, (_, k) => (k === K - 1 ? [0, 0] : [0.3 * r.normal(), 0.8 * r.normal()])),
  };
}

export interface MoERun {
  models: MoE[]; // models[0] es la inicialización
  ll: number[]; // log-verosimilitud media tras cada modelo
  resp: number[][][]; // responsabilidades de cada modelo
}

export function moeRun(K: number, d: XY, seed: number, symmetric: boolean, iters: number): MoERun {
  let m = moeInit(K, d, seed, symmetric);
  const models = [m];
  const first = moeResp(m, d);
  const ll = [first.ll];
  const resp = [first.resp];
  for (let it = 0; it < iters; it++) {
    m = moeStep(m, d);
    const e = moeResp(m, d);
    models.push(m);
    ll.push(e.ll);
    resp.push(e.resp);
  }
  return { models, ll, resp };
}

/* ------------------------------------------------------------------ */
/* Una causa oculta y tres síntomas                                    */
/* ------------------------------------------------------------------ */

export interface HiddenNet {
  pi: number; // P(D = 1)
  a: [number[], number[]]; // a[d][i] = P(S_i = 1 | D = d)
}
export const NSYM = 3;
export const TRUE_NET: HiddenNet = { pi: 0.4, a: [[0.15, 0.2, 0.1], [0.8, 0.7, 0.75]] };
export const N_ROWS = 300;
export const patternBits = (x: number): number[] => [x & 1, (x >> 1) & 1, (x >> 2) & 1];

/** Datos de la figura: 300 filas simuladas de TRUE_NET con semilla fija. cnt[x][d] cuenta las filas con patrón x y causa real d. */
export function hiddenData(seed: number): { cnt: number[][]; n: number[] } {
  const r = rng(seed);
  const cnt = Array.from({ length: 8 }, () => [0, 0]);
  for (let i = 0; i < N_ROWS; i++) {
    const d = r.uniform() < TRUE_NET.pi ? 1 : 0;
    let x = 0;
    for (let s = 0; s < NSYM; s++) if (r.uniform() < TRUE_NET.a[d][s]) x |= 1 << s;
    cnt[x][d] += 1;
  }
  return { cnt, n: cnt.map((c) => c[0] + c[1]) };
}

export const hiddenJoint = (t: HiddenNet, x: number): [number, number] => {
  const bits = patternBits(x);
  const out: [number, number] = [0, 0];
  for (let d = 0; d < 2; d++) {
    let p = d ? t.pi : 1 - t.pi;
    for (let s = 0; s < NSYM; s++) p *= bits[s] ? t.a[d][s] : 1 - t.a[d][s];
    out[d] = p;
  }
  return out;
};

/** Paso E: P(D = 1 | patrón) para cada uno de los 8 patrones. */
export const hiddenResp = (t: HiddenNet): number[] =>
  Array.from({ length: 8 }, (_, x) => {
    const [p0, p1] = hiddenJoint(t, x);
    return p1 / (p0 + p1);
  });

export const hiddenLogLik = (t: HiddenNet, n: number[]) => n.reduce((s, c, x) => (c > 0 ? s + c * Math.log(hiddenJoint(t, x)[0] + hiddenJoint(t, x)[1]) : s), 0);

export interface HiddenCounts {
  nD: [number, number]; // conteos de D
  nS: [number[], number[]]; // nS[d][i] = conteo esperado de (S_i = 1, D = d)
}

/** Conteos (esperados si r viene de la inferencia; enteros si viene de la causa real). */
export function hiddenCounts(n0: number[], n1: number[]): HiddenCounts {
  const nD: [number, number] = [0, 0];
  const nS: [number[], number[]] = [Array(NSYM).fill(0), Array(NSYM).fill(0)];
  for (let x = 0; x < 8; x++) {
    const bits = patternBits(x);
    nD[0] += n0[x];
    nD[1] += n1[x];
    for (let s = 0; s < NSYM; s++)
      if (bits[s]) {
        nS[0][s] += n0[x];
        nS[1][s] += n1[x];
      }
  }
  return { nD, nS };
}

/** Paso M: frecuencias relativas de los conteos. */
export function hiddenMStep(c: HiddenCounts): HiddenNet {
  const tot = c.nD[0] + c.nD[1];
  return {
    pi: c.nD[1] / tot,
    a: [c.nS[0].map((q) => q / c.nD[0]), c.nS[1].map((q) => q / c.nD[1])] as [number[], number[]],
  };
}

/* ------------------------------------------------------------------ */
/* Modelo 1 de IBM                                                      */
/* ------------------------------------------------------------------ */

export const IBM_PAIRS: { e: string[]; f: string[] }[] = [
  { e: ['the', 'house'], f: ['la', 'casa'] },
  { e: ['the', 'flower'], f: ['la', 'flor'] },
  { e: ['a', 'flower'], f: ['una', 'flor'] },
  { e: ['the', 'green', 'house'], f: ['la', 'casa', 'verde'] },
];
export const IBM_E = ['NULL', 'the', 'a', 'house', 'flower', 'green'];
export const IBM_F = ['la', 'una', 'casa', 'flor', 'verde'];

export interface IbmState {
  t: number[][]; // t[e][f] = t(f | e)
  ll: number; // log-verosimilitud del corpus bajo t (sin el factor constante de longitudes)
}

export function ibmLogLik(t: number[][]): number {
  let ll = 0;
  for (const p of IBM_PAIRS) {
    const es = [0, ...p.e.map((w) => IBM_E.indexOf(w))];
    for (const fw of p.f) {
      const j = IBM_F.indexOf(fw);
      let s = 0;
      for (const e of es) s += t[e][j];
      ll += Math.log(s / es.length);
    }
  }
  return ll;
}

/** Posteriores de alineamiento de una pareja: post[j][i] = P(a_j = i | e, f) con i = 0 el NULL. */
export function ibmPosterior(t: number[][], pair: number): number[][] {
  const p = IBM_PAIRS[pair];
  const es = [0, ...p.e.map((w) => IBM_E.indexOf(w))];
  return p.f.map((fw) => {
    const j = IBM_F.indexOf(fw);
    const row = es.map((e) => t[e][j]);
    const s = row.reduce((a, b) => a + b, 0);
    return row.map((q) => q / s);
  });
}

export function ibmRun(iters: number): IbmState[] {
  const E = IBM_E.length;
  const F = IBM_F.length;
  let t = Array.from({ length: E }, () => Array(F).fill(1 / F));
  const out: IbmState[] = [{ t, ll: ibmLogLik(t) }];
  for (let it = 0; it < iters; it++) {
    const c = Array.from({ length: E }, () => Array(F).fill(0));
    IBM_PAIRS.forEach((p, k) => {
      const es = [0, ...p.e.map((w) => IBM_E.indexOf(w))];
      const post = ibmPosterior(t, k);
      p.f.forEach((fw, j) => {
        const jf = IBM_F.indexOf(fw);
        es.forEach((e, i) => {
          c[e][jf] += post[j][i];
        });
      });
    });
    t = c.map((row) => {
      const s = row.reduce((a, b) => a + b, 0);
      return row.map((q) => (s > 0 ? q / s : 1 / F));
    });
    out.push({ t, ll: ibmLogLik(t) });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Mezcla gaussiana isótropa: reinicios y alineamiento de etiquetas     */
/* ------------------------------------------------------------------ */

export const TRUE_MEANS: P2[] = [
  [-1, -0.6],
  [1, -0.6],
  [0, 1.1],
];

export function gmmData(n: number, sep: number, seed: number): P2[] {
  const r = rng(seed);
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const k = i % 3;
    pts.push([TRUE_MEANS[k][0] * sep + 0.55 * r.normal(), TRUE_MEANS[k][1] * sep + 0.55 * r.normal()]);
  }
  return pts;
}

export interface GmmFit {
  mu: P2[];
  sig2: number[];
  pi: number[];
  ll: number; // log-verosimilitud media
}

export function gmmFit(X: P2[], K: number, seed: number, iters = 80): GmmFit {
  const r = rng(seed);
  const n = X.length;
  // inicialización: K puntos distintos al azar como medias, varianza global
  const idx: number[] = [];
  while (idx.length < K) {
    const i = r.int(0, n - 1);
    if (!idx.includes(i)) idx.push(i);
  }
  let mu: P2[] = idx.map((i) => [X[i][0], X[i][1]]);
  const gm: P2 = [X.reduce((s, p) => s + p[0], 0) / n, X.reduce((s, p) => s + p[1], 0) / n];
  const gv = X.reduce((s, p) => s + (p[0] - gm[0]) ** 2 + (p[1] - gm[1]) ** 2, 0) / (2 * n);
  let sig2 = Array(K).fill(gv);
  let pi = Array(K).fill(1 / K);
  let ll = 0;
  for (let it = 0; it < iters; it++) {
    const R: number[][] = [];
    ll = 0;
    for (let i = 0; i < n; i++) {
      const lp = Array.from({ length: K }, (_, k) => {
        const d2 = (X[i][0] - mu[k][0]) ** 2 + (X[i][1] - mu[k][1]) ** 2;
        return Math.log(pi[k]) - Math.log(2 * Math.PI * sig2[k]) - d2 / (2 * sig2[k]);
      });
      const l = logsumexp(lp);
      ll += l;
      R.push(lp.map((q) => Math.exp(q - l)));
    }
    const Nk = Array.from({ length: K }, (_, k) => R.reduce((s, row) => s + row[k], 0));
    mu = Array.from({ length: K }, (_, k) => [R.reduce((s, row, i) => s + row[k] * X[i][0], 0) / Nk[k], R.reduce((s, row, i) => s + row[k] * X[i][1], 0) / Nk[k]] as P2);
    sig2 = Array.from({ length: K }, (_, k) => Math.max(R.reduce((s, row, i) => s + row[k] * ((X[i][0] - mu[k][0]) ** 2 + (X[i][1] - mu[k][1]) ** 2), 0) / (2 * Nk[k]), 1e-3));
    pi = Nk.map((q) => q / n);
  }
  // La última actualización M cambió los parámetros: evalúa la verosimilitud
  // de los parámetros que realmente devolvemos, no la anterior a ese paso.
  ll = X.reduce((sum, point) => sum + logsumexp(Array.from({ length: K }, (_, k) => {
    const d2 = (point[0] - mu[k][0]) ** 2 + (point[1] - mu[k][1]) ** 2;
    return Math.log(pi[k]) - Math.log(2 * Math.PI * sig2[k]) - d2 / (2 * sig2[k]);
  })), 0);
  return { mu, sig2, pi, ll: ll / n };
}

export function permutations(K: number): number[][] {
  if (K === 1) return [[0]];
  const out: number[][] = [];
  for (const p of permutations(K - 1)) for (let pos = 0; pos <= p.length; pos++) out.push([...p.slice(0, pos), K - 1, ...p.slice(pos)]);
  return out;
}

/** Asignación óptima por fuerza bruta (K! permutaciones; equivale a la húngara para K pequeño): perm[k] = índice de referencia asignado a k. */
export function bestAssignment(mu: P2[], ref: P2[]): number[] {
  const K = mu.length;
  let best = 0;
  let bc = Infinity;
  const perms = permutations(K);
  perms.forEach((p, pi) => {
    let c = 0;
    for (let k = 0; k < K; k++) c += (mu[k][0] - ref[p[k]][0]) ** 2 + (mu[k][1] - ref[p[k]][1]) ** 2;
    if (c < bc - 1e-12) {
      bc = c;
      best = pi;
    }
  });
  return perms[best];
}

export type Align = 'none' | 'sort' | 'hungarian';

/** Reordena los parámetros de cada ejecución: 'sort' por la coordenada x, 'hungarian' (asignación óptima) contra la mejor ejecución. */
export function alignRuns(fits: GmmFit[], mode: Align): P2[][] {
  const K = fits[0].mu.length;
  if (mode === 'none') return fits.map((f) => f.mu);
  if (mode === 'sort') return fits.map((f) => [...f.mu].sort((a, b) => a[0] - b[0]));
  let b = 0;
  fits.forEach((f, i) => {
    if (f.ll > fits[b].ll) b = i;
  });
  const ref = fits[b].mu;
  return fits.map((f) => {
    const p = bestAssignment(f.mu, ref);
    const out: P2[] = Array(K);
    for (let k = 0; k < K; k++) out[p[k]] = f.mu[k];
    return out;
  });
}

/** Error medio (distancia) entre una lista de medias y las verdaderas, con la mejor asignación. */
export function errorToTruth(mu: P2[], sep: number): number {
  const ref = TRUE_MEANS.map((m) => [m[0] * sep, m[1] * sep] as P2);
  const p = bestAssignment(mu, ref);
  let s = 0;
  for (let k = 0; k < mu.length; k++) s += Math.hypot(mu[k][0] - ref[p[k]][0], mu[k][1] - ref[p[k]][1]);
  return s / mu.length;
}
