/*
  Utilidades de m10-l08 (MCTS avanzado). Todos los datos que no vienen de rave-hex.json se calculan aquí, en vivo,
  con modelos explícitos que describe el texto:
  - puctBandit: la raíz de PUCT como un bandit de 8 brazos con valores reales q conocidos y recompensas de Bernoulli.
  - piBar: la política regularizada de Grill et al. (2020), π̄ = λ_N P / (α − q), que las visitas de PUCT siguen.
  - vlTree: un árbol sintético de profundidad 3 recorrido por varios hilos con UCT y pérdida virtual.
  - juego de la carta oculta: determinización (PIMC) frente a ISMCTS de un solo observador.
  Aleatoriedad siempre con rng(seed) del kit: misma semilla, mismo resultado.
*/

import { rng } from '@/widgets/kit';

export type Rand = ReturnType<typeof rng>;

/** Intervalo de Wilson al 95 % para x éxitos en n ensayos. */
export function wilson(x: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 1];
  const p = x / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

/* ------------------------------------------------------------------ */
/* PUCT en la raíz: bandit con priors                                   */
/* ------------------------------------------------------------------ */

/** Valores reales de los 8 hijos (probabilidad de ganar tras cada jugada). El mejor es el 4.º (índice 3). */
export const Q_TRUE = [0.45, 0.52, 0.4, 0.6, 0.35, 0.5, 0.3, 0.42];
export const BEST = 3;

export type Fpu = 'loss' | 'parent' | 'win';

export interface PuctRun {
  /** visitas por hijo tras cada iteración t (solo se guardan las que se piden) */
  countsAt: (t: number) => number[];
  /** primera iteración a partir de la cual el hijo más visitado es siempre el mejor (Infinity si no ocurre) */
  correctedAt: number;
  /** Q estimado de cada hijo al final */
  qHat: number[];
}

/**
 * Simula T iteraciones de la selección PUCT en la raíz:
 *   a = argmax Q(a) + c P(a) √N / (1 + n(a)),
 * con recompensa de Bernoulli(q_a). Los hijos sin visitas usan Q = 0 (derrota, como el pseudocódigo publicado
 * de AlphaZero con valores en [0, 1]), la media de la raíz o 1. Empates: el de menor índice.
 */
export function puctBandit(P: number[], c: number, fpu: Fpu, T: number, seed: number, q = Q_TRUE): PuctRun {
  const K = P.length;
  const R = rng(seed);
  const n = new Array(K).fill(0);
  const w = new Array(K).fill(0);
  const snaps = new Map<number, number[]>();
  snaps.set(0, n.slice());
  let N = 0;
  let wRoot = 0;
  let lastWrong = 0; // última iteración en la que el más visitado no era el mejor
  for (let t = 1; t <= T; t++) {
    const sq = Math.sqrt(N);
    const qParent = N > 0 ? wRoot / N : 0.5;
    let best = 0;
    let bs = -Infinity;
    for (let a = 0; a < K; a++) {
      const qa = n[a] > 0 ? w[a] / n[a] : fpu === 'loss' ? 0 : fpu === 'win' ? 1 : qParent;
      // sin visitas en la raíz, el término de exploración es nulo: se elige el de mayor prior (como en las celdas)
      const s = N === 0 ? P[a] : qa + (c * P[a] * sq) / (1 + n[a]);
      if (s > bs + 1e-12) {
        bs = s;
        best = a;
      }
    }
    const r = R.uniform() < q[best] ? 1 : 0;
    n[best] += 1;
    w[best] += r;
    N += 1;
    wRoot += r;
    // ¿el más visitado es el mejor? (empate: no cuenta como corregido)
    let mv = 0;
    for (let a = 1; a < K; a++) if (n[a] > n[mv]) mv = a;
    const tie = n.some((x, a) => a !== BEST && x === n[BEST]);
    if (mv !== BEST || tie) lastWrong = t;
    snaps.set(t, n.slice());
  }
  return {
    countsAt: (t) => snaps.get(Math.max(0, Math.min(T, Math.round(t)))) ?? n.slice(),
    correctedAt: lastWrong >= T ? Infinity : lastWrong + 1,
    qHat: w.map((x, a) => (n[a] > 0 ? x / n[a] : NaN)),
  };
}

/**
 * Política regularizada de Grill et al. (2020): π̄ = argmax_y qᵀy − λ_N KL(P, y), con λ_N = c √N / (K + N).
 * Solución: π̄(a) = λ_N P(a) / (α − q(a)), con α el único valor ≥ máx(q + λ_N P) que hace que sume 1 (bisección).
 */
export function piBar(P: number[], q: number[], c: number, N: number): number[] {
  const K = P.length;
  const lam = (c * Math.sqrt(N)) / (K + N);
  if (lam < 1e-12) {
    const out = new Array(K).fill(0);
    let b = 0;
    for (let a = 1; a < K; a++) if (q[a] > q[b]) b = a;
    out[b] = 1;
    return out;
  }
  let lo = Math.max(...q.map((x, a) => x + lam * P[a]));
  let hi = Math.max(...q) + lam; // aquí la suma ya es ≤ 1
  const sum = (al: number) => P.reduce((s, p, a) => s + (lam * p) / (al - q[a]), 0);
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (sum(mid) > 1) lo = mid;
    else hi = mid;
  }
  const al = (lo + hi) / 2;
  return P.map((p, a) => (lam * p) / (al - q[a]));
}

/* ------------------------------------------------------------------ */
/* Árbol para los hilos con pérdida virtual                             */
/* ------------------------------------------------------------------ */

export const VB = 3; // ramificación
export const VD = 3; // profundidad (hojas a profundidad 3: 27)

/**
 * Valor real de cada hoja: probabilidad de que gane el jugador de la raíz. Hojas fijas, generadas con rng(11) y
 * con una rama claramente mejor (la del centro), para que la calidad de la jugada final sea medible.
 */
export function vlLeaves(): number[] {
  const R = rng(11);
  const out: number[] = [];
  const base = [0.42, 0.58, 0.47];
  for (let i = 0; i < VB ** VD; i++) {
    const root = Math.floor(i / (VB * VB));
    out.push(Math.max(0.05, Math.min(0.95, base[root] + 0.22 * (R.uniform() - 0.5))));
  }
  return out;
}

/** Valor minimax real de cada hijo de la raíz (MAX en la raíz, MIN debajo, MAX encima de las hojas). */
export function vlRootValues(leaves: number[]): number[] {
  const out: number[] = [];
  for (let a = 0; a < VB; a++) {
    let mn = Infinity;
    for (let b = 0; b < VB; b++) {
      let mx = -Infinity;
      for (let c = 0; c < VB; c++) mx = Math.max(mx, leaves[a * 9 + b * 3 + c]);
      mn = Math.min(mn, mx);
    }
    out.push(mn);
  }
  return out;
}

/** Índice de nodo: nivel k (0 raíz) y posición i en el nivel. Nodos guardados en arrays planos por nivel. */
export interface VLState {
  N: number[][]; // visitas reales + virtuales
  W: number[][]; // victorias del jugador que movió hasta el nodo (+0 por pérdida virtual)
  V: number[][]; // pérdidas virtuales pendientes
}

export function vlNew(): VLState {
  const N: number[][] = [];
  const W: number[][] = [];
  const V: number[][] = [];
  for (let k = 0; k <= VD; k++) {
    N.push(new Array(VB ** k).fill(0));
    W.push(new Array(VB ** k).fill(0));
    V.push(new Array(VB ** k).fill(0));
  }
  return { N, W, V };
}

/** Un lote: T hilos bajan uno tras otro con UCT sobre N y W que incluyen la pérdida virtual de los anteriores. */
export interface VLBatch {
  paths: number[][]; // índice del nodo en cada nivel 1..VD
  leaves: number[];
  unique: number;
  rewards: number[];
}

/**
 * Selección UCT con pérdida virtual vl (Chaslot et al. 2008): al pasar, el hilo suma vl visitas y 0 victorias,
 * de modo que el nodo parece haber perdido vl partidas más. Hijos sin visitas (reales ni virtuales): prioridad
 * máxima. Al retropropagar se retira la pérdida virtual y se suma el resultado real.
 */
export function vlBatch(s: VLState, leaves: number[], threads: number, vl: number, c: number, R: Rand, shared = false): VLBatch {
  const paths: number[][] = [];
  for (let t = 0; t < threads; t++) {
    let i = 0;
    const path: number[] = [];
    for (let k = 0; k < VD; k++) {
      const Np = s.N[k][i];
      let best = -1;
      let bs = -Infinity;
      for (let j = 0; j < VB; j++) {
        const ch = i * VB + j;
        const n = s.N[k + 1][ch];
        const sc = n === 0 ? 1e9 - j : s.W[k + 1][ch] / n + c * Math.sqrt(Math.log(Math.max(Np, 1)) / n);
        if (sc > bs) {
          bs = sc;
          best = ch;
        }
      }
      i = best;
      path.push(i);
      if (vl > 0) {
        s.N[k + 1][i] += vl;
        s.V[k + 1][i] += vl;
      }
    }
    if (vl > 0) {
      s.N[0][0] += vl;
      s.V[0][0] += vl;
    }
    paths.push(path);
  }
  const leavesHit = paths.map((p) => p[VD - 1]);
  // shared = true: evaluación por lotes de una red, una sola evaluación por hoja distinta del lote (los hilos que
  // llegan a la misma hoja reciben el mismo valor); false: cada hilo hace su propia simulación de Bernoulli.
  const memo = new Map<number, number>();
  const rewards = leavesHit.map((l) => {
    if (shared && memo.has(l)) return memo.get(l)!;
    const z = R.uniform() < leaves[l] ? 1 : 0;
    memo.set(l, z);
    return z;
  });
  // retropropagación: se deshace la pérdida virtual de este hilo y se suma la partida real
  paths.forEach((p, t) => {
    const z = rewards[t]; // 1: gana el jugador de la raíz
    s.N[0][0] += 1 - (vl > 0 ? vl : 0);
    s.V[0][0] -= vl > 0 ? vl : 0;
    p.forEach((node, k) => {
      const lvl = k + 1;
      s.N[lvl][node] += 1 - (vl > 0 ? vl : 0);
      s.V[lvl][node] -= vl > 0 ? vl : 0;
      // en el nivel 1 movió el jugador de la raíz; en el 2, el rival; en el 3, otra vez el de la raíz
      s.W[lvl][node] += lvl % 2 === 1 ? z : 1 - z;
    });
  });
  return { paths, leaves: leavesHit, unique: new Set(leavesHit).size, rewards };
}

/** Jugada final: el hijo de la raíz más visitado. */
export function vlChoice(s: VLState): number {
  let b = 0;
  for (let j = 1; j < VB; j++) if (s.N[1][j] > s.N[1][b]) b = j;
  return b;
}

export interface VLSummary {
  uniquePerBatch: number;
  pBest: number; // fracción de ejecuciones que eligen el mejor hijo de la raíz
  tv: number; // distancia de variación total entre el reparto MEDIO de visitas de la raíz y el de UCT secuencial
  mean: number[]; // reparto medio de las visitas de la raíz
}

/** Reparto medio de las visitas de la raíz y acierto de la jugada final, sobre `seeds` búsquedas. */
function vlRuns(threads: number, vl: number, evals: number, seeds: number, shared: boolean, c: number) {
  const leaves = vlLeaves();
  const rv = vlRootValues(leaves);
  let bestRoot = 0;
  for (let j = 1; j < VB; j++) if (rv[j] > rv[bestRoot]) bestRoot = j;
  let uq = 0;
  let nb = 0;
  let ok = 0;
  const mean = new Array(VB).fill(0);
  for (let sd = 0; sd < seeds; sd++) {
    const s = vlNew();
    const R = rng(1000 + sd);
    for (let e = 0; e < evals; e += threads) {
      const b = vlBatch(s, leaves, threads, vl, c, R, shared);
      uq += b.unique;
      nb += 1;
    }
    if (vlChoice(s) === bestRoot) ok += 1;
    const tot = s.N[1].reduce((x, y) => x + y, 0);
    s.N[1].forEach((x, j) => (mean[j] += x / tot / seeds));
  }
  return { uniquePerBatch: uq / nb, pBest: ok / seeds, mean };
}

const seqCache = new Map<string, number[]>();

/**
 * Media sobre semillas: diversidad (hojas distintas por lote), calidad (fracción de búsquedas que eligen el mejor
 * hijo) y fidelidad: distancia de variación total entre el reparto medio de las visitas de la raíz y el de UCT
 * secuencial con las mismas evaluaciones. Promediar antes de comparar quita el ruido de una sola búsqueda.
 */
export function vlSummary(threads: number, vl: number, evals: number, seeds: number, shared = true, c = 0.5): VLSummary {
  const key = `${evals}|${seeds}|${shared}|${c}`;
  let seq = seqCache.get(key);
  if (!seq) {
    seq = vlRuns(1, 0, evals, seeds, shared, c).mean;
    seqCache.set(key, seq);
  }
  const r = vlRuns(threads, vl, evals, seeds, shared, c);
  const ref = seq;
  const tv = 0.5 * r.mean.reduce((acc, x, j) => acc + Math.abs(x - ref[j]), 0);
  return { ...r, tv };
}

/* ------------------------------------------------------------------ */
/* El juego de la carta oculta                                          */
/* ------------------------------------------------------------------ */

/*
  El rival tiene una carta boca abajo, roja o negra con probabilidad 1/2. Tú eliges:
    P  «Plantarte»: ganas con probabilidad pP.
    M  «Mirar pagando»: ves la carta y la nombras; aciertas siempre, pero el premio es pM (< 1).
    A  «Adivinar a ciegas»: nombras roja o negra sin verla; 1 si aciertas, 0 si fallas.
  Valor real (información imperfecta): P → pP, M → pM, A → 1/2.
  Determinización (la carta se fija en cada mundo y se resuelve con información perfecta): P → pP, M → pM, A → 1.
*/

export type Card = 0 | 1; // 0 roja, 1 negra
export const ROOT_MOVES = ['Plantarte', 'Mirar pagando', 'Adivinar a ciegas'] as const;

/** Recompensa esperada de una hoja: jugada de raíz m, carta real, color nombrado g (si procede). */
export function cardReward(m: number, card: Card, guess: Card, pP: number, pM: number): number {
  if (m === 0) return pP;
  if (m === 1) return pM; // tras mirar, se nombra la carta vista: el acierto es seguro
  return guess === card ? 1 : 0;
}

export interface IsmctsSnapshot {
  N: number[]; // visitas de cada jugada de la raíz
  Q: number[]; // valor medio de cada jugada de la raíz
  guessN: [number, number]; // visitas de «roja» y «negra» tras «Adivinar a ciegas» (nodo compartido)
  guessQ: [number, number];
  card: number; // mundo sorteado en esta iteración: 0 rojo, 1 negro (−1 antes de empezar)
  move: number; // jugada de la raíz elegida en esta iteración (−1 antes de empezar)
}

/**
 * SO-ISMCTS en el juego de la carta: en cada iteración se muestrea una determinización (la carta), pero el árbol
 * es de conjuntos de información: el nodo tras «Adivinar a ciegas» es el MISMO en los dos mundos, porque tú no ves
 * la carta. Tras «Mirar», el jugador ve la carta y nombra la que ve. Recompensas: P y M deterministas (pP, pM);
 * A de Bernoulli según el acierto. UCB1 con constante c.
 */
export function ismcts(iters: number, pP: number, pM: number, seed: number, c = 0.7): IsmctsSnapshot[] {
  const R = rng(seed);
  const N = [0, 0, 0];
  const W = [0, 0, 0];
  const gN: [number, number] = [0, 0];
  const gW: [number, number] = [0, 0];
  const snaps: IsmctsSnapshot[] = [{ N: N.slice(), Q: [NaN, NaN, NaN], guessN: [0, 0], guessQ: [NaN, NaN], card: -1, move: -1 }];
  const ucb = (w: number, n: number, Np: number) => (n === 0 ? Infinity : w / n + c * Math.sqrt(Math.log(Np) / n));
  for (let t = 1; t <= iters; t++) {
    const card: Card = R.uniform() < 0.5 ? 0 : 1; // determinización de esta iteración
    const Np = Math.max(1, t - 1);
    let m = 0;
    let bs = -Infinity;
    for (let a = 0; a < 3; a++) {
      const s = ucb(W[a], N[a], Np);
      if (s > bs) {
        bs = s;
        m = a;
      }
    }
    let z: number;
    if (m === 2) {
      const gp = Math.max(1, gN[0] + gN[1]);
      const g: Card = ucb(gW[0], gN[0], gp) >= ucb(gW[1], gN[1], gp) ? 0 : 1;
      z = g === card ? 1 : 0;
      gN[g] += 1;
      gW[g] += z;
    } else {
      z = cardReward(m, card, card, pP, pM);
    }
    N[m] += 1;
    W[m] += z;
    snaps.push({
      N: N.slice(),
      Q: W.map((x, a) => (N[a] ? x / N[a] : NaN)),
      guessN: [gN[0], gN[1]],
      guessQ: [gN[0] ? gW[0] / gN[0] : NaN, gN[1] ? gW[1] / gN[1] : NaN],
      card,
      move: m,
    });
  }
  return snaps;
}

/** Valores que asigna la determinización ingenua: en cada mundo, A vale 1 porque «sabes» la carta. */
export function determinizedValues(pP: number, pM: number): { perWorld: number[][]; mean: number[] } {
  const perWorld = ([0, 1] as Card[]).map((card) => [pP, pM, Math.max(cardReward(2, card, 0, pP, pM), cardReward(2, card, 1, pP, pM))]);
  return { perWorld, mean: [0, 1, 2].map((a) => (perWorld[0][a] + perWorld[1][a]) / 2) };
}

export const trueValues = (pP: number, pM: number) => [pP, pM, 0.5];
