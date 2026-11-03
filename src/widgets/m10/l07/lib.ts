/*
  Utilidades de m10-l07 (Monte Carlo Tree Search y UCT).
  - Un MCTS genérico con UCT y retropropagación en perspectiva negamax, el mismo algoritmo que las celdas de la
    lección: cada nodo guarda N (visitas) y W (suma de recompensas en [0, 1] vistas por el jugador que hizo la jugada
    que lleva a ese nodo); al subir, la recompensa se transforma r -> 1 - r en cada nivel.
  - Juegos: tres en raya, Conecta 4 (tablero en arrays, comprobación local de cuatro en línea) y el árbol sintético
    con una trampa profunda que describe el texto.
  - Torneo por bloques para no bloquear el navegador.
  Aleatoriedad siempre con rng(seed) del kit: misma semilla, mismo árbol.
*/

import { useEffect, useState } from 'react';
import { rng } from '@/widgets/kit';

export type Rand = ReturnType<typeof rng>;

/** true solo en el cliente, tras montar: los cálculos con Math.log y Math.sqrt se hacen aquí y no en el servidor */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Interfaz de juego que usa el MCTS. Los estados son mutables: play los modifica y clone los copia. */
export interface GameDef<S> {
  clone(s: S): S;
  /** jugadas legales; vacío si la posición es terminal */
  moves(s: S): number[];
  play(s: S, m: number): void;
  /** tras una jugada: recompensa del jugador que acaba de mover (1, 0.5, 0) si la posición es terminal; si no, null */
  outcome(s: S): number | null;
  /** simulación desde s (no terminal) hasta el final; devuelve la recompensa del jugador que movió hasta s */
  rollout(s: S, R: Rand, trace?: number[]): number;
}

export interface IterTrace {
  /** nodos del camino de selección, desde la raíz (incluida) */
  path: number[];
  /** nodo creado en la expansión (−1 si se llegó a un terminal ya expandido) */
  expanded: number;
  /** jugadas de la simulación (vacío si el nodo es terminal) */
  rollout: number[];
  /** recompensa para el jugador que movió hasta el último nodo del camino */
  reward: number;
}

export class MCTS<S> {
  parent: number[] = [];
  move: number[] = [];
  kids: number[][] = [];
  untried: number[][] = [];
  N: number[] = [];
  W: number[] = [];
  term: (number | null)[] = [];
  depth: number[] = [];
  iterations = 0;
  maxDepth = 0;

  game: GameDef<S>;
  root: S;
  c: number;
  R: Rand;

  constructor(game: GameDef<S>, root: S, c: number, R: Rand) {
    this.game = game;
    this.root = root;
    this.c = c;
    this.R = R;
    this.newNode(-1, -1, game.moves(root), null, 0);
  }

  private newNode(parent: number, move: number, untried: number[], term: number | null, depth: number) {
    const id = this.parent.length;
    this.parent.push(parent);
    this.move.push(move);
    this.kids.push([]);
    this.untried.push(untried);
    this.N.push(0);
    this.W.push(0);
    this.term.push(term);
    this.depth.push(depth);
    if (depth > this.maxDepth) this.maxDepth = depth;
    if (parent >= 0) this.kids[parent].push(id);
    return id;
  }

  get size() {
    return this.parent.length;
  }

  /** puntuación UCT del hijo k (de su padre) */
  uct(k: number): number {
    const p = this.parent[k];
    return this.W[k] / this.N[k] + this.c * Math.sqrt(Math.log(this.N[p]) / this.N[k]);
  }

  /** hijo con mayor UCT; a igualdad, el primero en orden de creación */
  select(node: number): number {
    const ks = this.kids[node];
    let best = ks[0];
    let bv = -Infinity;
    const lnN = Math.log(this.N[node]);
    for (const k of ks) {
      const v = this.W[k] / this.N[k] + this.c * Math.sqrt(lnN / this.N[k]);
      if (v > bv) {
        bv = v;
        best = k;
      }
    }
    return best;
  }

  /** una iteración: selección, expansión, simulación y retropropagación */
  iterate(trace = false): IterTrace | null {
    const g = this.game;
    const s = g.clone(this.root);
    let node = 0;
    const path = trace ? [0] : null;
    // 1. selección: mientras el nodo esté completamente expandido y tenga hijos
    while (this.untried[node].length === 0 && this.kids[node].length > 0) {
      node = this.select(node);
      g.play(s, this.move[node]);
      if (path) path.push(node);
    }
    // 2. expansión: una jugada no probada, elegida al azar
    let expanded = -1;
    if (this.term[node] === null && this.untried[node].length > 0) {
      const u = this.untried[node];
      const i = this.R.int(0, u.length - 1);
      const m = u[i];
      u[i] = u[u.length - 1];
      u.pop();
      g.play(s, m);
      const t = g.outcome(s);
      node = this.newNode(node, m, t === null ? g.moves(s) : [], t, this.depth[node] + 1);
      expanded = node;
      if (path) path.push(node);
    }
    // 3. simulación
    const ro: number[] | undefined = trace ? [] : undefined;
    const t = this.term[node];
    let r = t !== null ? t : g.rollout(s, this.R, ro);
    const reward = r;
    // 4. retropropagación en perspectiva negamax
    let k = node;
    while (k >= 0) {
      this.N[k] += 1;
      this.W[k] += r;
      r = 1 - r;
      k = this.parent[k];
    }
    this.iterations++;
    return path ? { path, expanded, rollout: ro ?? [], reward } : null;
  }

  run(n: number) {
    for (let i = 0; i < n; i++) this.iterate(false);
  }

  /** hijos de la raíz */
  rootKids() {
    return this.kids[0];
  }

  /** jugada final: hijo de la raíz más visitado (robusto), a igualdad el de mayor media */
  bestMove(): number {
    let best = -1;
    for (const k of this.kids[0]) {
      if (best < 0 || this.N[k] > this.N[best] || (this.N[k] === this.N[best] && this.W[k] / this.N[k] > this.W[best] / this.N[best])) best = k;
    }
    return best < 0 ? -1 : this.move[best];
  }
}

/* ------------------------------------------------------------------ */
/* Tres en raya                                                        */
/* ------------------------------------------------------------------ */

export interface TTT {
  b: number[]; // 0 vacía, 1 X, 2 O
  p: 1 | 2; // al turno
}

export const TTT_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function tttWinner(b: number[]): number {
  for (const [a, c, d] of TTT_LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  return 0;
}

export const tttGame: GameDef<TTT> = {
  clone: (s) => ({ b: s.b.slice(), p: s.p }),
  moves: (s) => {
    if (tttWinner(s.b)) return [];
    const out: number[] = [];
    for (let i = 0; i < 9; i++) if (!s.b[i]) out.push(i);
    return out;
  },
  play: (s, m) => {
    s.b[m] = s.p;
    s.p = s.p === 1 ? 2 : 1;
  },
  outcome: (s) => {
    if (tttWinner(s.b)) return 1; // gana quien acaba de mover
    return s.b.every((x) => x) ? 0.5 : null;
  },
  rollout: (s, R, trace) => {
    const mover = s.p === 1 ? 2 : 1; // movió hasta s
    for (;;) {
      const free: number[] = [];
      for (let i = 0; i < 9; i++) if (!s.b[i]) free.push(i);
      if (!free.length) return 0.5;
      const m = free[R.int(0, free.length - 1)];
      trace?.push(m);
      s.b[m] = s.p;
      const w = tttWinner(s.b);
      s.p = s.p === 1 ? 2 : 1;
      if (w) return w === mover ? 1 : 0;
    }
  },
};

/** valor minimax exacto para el jugador al turno (1, 0.5, 0) */
export function tttMinimax(b: number[], p: 1 | 2, memo = new Map<string, number>()): number {
  const key = b.join('') + p;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  let v: number;
  if (tttWinner(b)) v = 0;
  else if (b.every((x) => x)) v = 0.5;
  else {
    v = 0;
    const q = p === 1 ? 2 : 1;
    for (let i = 0; i < 9; i++) {
      if (b[i]) continue;
      b[i] = p;
      v = Math.max(v, 1 - tttMinimax(b, q, memo));
      b[i] = 0;
    }
  }
  memo.set(key, v);
  return v;
}

/* ------------------------------------------------------------------ */
/* Conecta 4: 7 columnas x 6 filas; casilla (c, f) en c * 6 + f, f = 0 abajo */
/* ------------------------------------------------------------------ */

export interface C4 {
  b: Int8Array;
  h: Int8Array;
  p: 1 | 2;
  n: number;
  /** ganador tras la última jugada (0 si no hay) */
  w: number;
}

export const C4_ORDER = [3, 2, 4, 1, 5, 0, 6];

export function c4New(): C4 {
  return { b: new Int8Array(42), h: new Int8Array(7), p: 1, n: 0, w: 0 };
}

/** ¿forma la ficha recién puesta en (c, f) cuatro en línea? */
export function c4Four(b: Int8Array, c: number, f: number): boolean {
  const who = b[c * 6 + f];
  const dirs = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
  ];
  for (const [dc, df] of dirs) {
    let k = 1;
    for (let s = 1; s < 4; s++) {
      const cc = c + dc * s;
      const ff = f + df * s;
      if (cc < 0 || cc > 6 || ff < 0 || ff > 5 || b[cc * 6 + ff] !== who) break;
      k++;
    }
    for (let s = 1; s < 4; s++) {
      const cc = c - dc * s;
      const ff = f - df * s;
      if (cc < 0 || cc > 6 || ff < 0 || ff > 5 || b[cc * 6 + ff] !== who) break;
      k++;
    }
    if (k >= 4) return true;
  }
  return false;
}

export function c4Play(s: C4, c: number) {
  const f = s.h[c];
  s.b[c * 6 + f] = s.p;
  s.h[c] = f + 1;
  s.n++;
  if (c4Four(s.b, c, f)) s.w = s.p;
  s.p = s.p === 1 ? 2 : 1;
}

/** posición a partir de una cadena de columnas numeradas de 1 a 7 (como en las celdas) */
export function c4FromString(str: string): C4 {
  const s = c4New();
  for (const ch of str) c4Play(s, Number(ch) - 1);
  return s;
}

export const c4Game: GameDef<C4> = {
  clone: (s) => ({ b: s.b.slice(), h: s.h.slice(), p: s.p, n: s.n, w: s.w }),
  moves: (s) => (s.w || s.n === 42 ? [] : C4_ORDER.filter((c) => s.h[c] < 6)),
  play: c4Play,
  outcome: (s) => (s.w ? 1 : s.n === 42 ? 0.5 : null),
  rollout: (s, R, trace) => {
    const mover = s.p === 1 ? 2 : 1;
    while (s.n < 42) {
      let c = R.int(0, 6);
      while (s.h[c] >= 6) c = R.int(0, 6); // rechazo: columnas llenas
      trace?.push(c);
      c4Play(s, c);
      if (s.w) return s.w === mover ? 1 : 0;
    }
    return 0.5;
  },
};

/* ------------------------------------------------------------------ */
/* Árbol sintético con una trampa profunda                             */
/* ------------------------------------------------------------------ */
/*
  La raíz es de MAX y tiene dos jugadas: «segura» (tablas, recompensa 0.5 para MAX) y «trampa». Tras la trampa juega
  MIN en un nodo de la línea crítica de nivel 1. En un nodo MIN de nivel j hay b jugadas: la 0 sigue la refutación y
  las otras b − 1 dan la victoria inmediata a MAX. Si j = k, la refutación gana para MIN; si no, lleva a un nodo MAX
  de la línea con m jugadas (m = b si MAX puede elegir, m = 1 si su respuesta es forzada), todas hacia un nodo MIN
  de nivel j + 1. Valor minimax de la trampa: 0 (MIN gana); el de la jugada segura: 0.5.
  En las simulaciones MIN elige la refutación con probabilidad ρ y si no, una jugada uniforme entre las b.
*/

export const TK = { ROOT: 0, SAFE: 1, MIN: 2, MAX: 3, WIN: 4, LOSS: 5 } as const;

export interface TrapState {
  kind: number;
  j: number;
  /** 1 juega MAX, 2 juega MIN */
  p: 1 | 2;
}

export interface TrapParams {
  k: number;
  b: number;
  maxChoices: boolean;
  rho: number;
}

export function trapGame(P: TrapParams): GameDef<TrapState> {
  const m = P.maxChoices ? P.b : 1;
  const moves = (s: TrapState): number[] => {
    if (s.kind === TK.ROOT) return [0, 1];
    if (s.kind === TK.MIN) return Array.from({ length: P.b }, (_, i) => i);
    if (s.kind === TK.MAX) return Array.from({ length: m }, (_, i) => i);
    return [];
  };
  const play = (s: TrapState, a: number) => {
    if (s.kind === TK.ROOT) {
      s.kind = a === 0 ? TK.SAFE : TK.MIN;
      s.j = a === 0 ? 0 : 1;
    } else if (s.kind === TK.MIN) {
      if (a !== 0) s.kind = TK.WIN;
      else if (s.j === P.k) s.kind = TK.LOSS;
      else s.kind = TK.MAX;
    } else if (s.kind === TK.MAX) {
      s.kind = TK.MIN;
      s.j += 1;
    }
    s.p = s.p === 1 ? 2 : 1;
  };
  /** recompensa de MAX en un terminal */
  const maxValue = (kind: number) => (kind === TK.SAFE ? 0.5 : kind === TK.WIN ? 1 : 0);
  const terminal = (kind: number) => kind === TK.SAFE || kind === TK.WIN || kind === TK.LOSS;
  return {
    clone: (s) => ({ kind: s.kind, j: s.j, p: s.p }),
    moves,
    play,
    outcome: (s) => {
      if (!terminal(s.kind)) return null;
      const v = maxValue(s.kind);
      // movió el que no está al turno: MAX si ahora juega MIN (p = 2)
      return s.p === 2 ? v : 1 - v;
    },
    rollout: (s, R) => {
      const moverIsMax = s.p === 2;
      while (!terminal(s.kind)) {
        let a = 0;
        if (s.kind === TK.MIN) a = R.uniform() < P.rho ? 0 : R.int(0, P.b - 1);
        else if (s.kind === TK.MAX) a = R.int(0, m - 1);
        else a = R.int(0, 1);
        play(s, a);
      }
      const v = maxValue(s.kind);
      return moverIsMax ? v : 1 - v;
    },
  };
}

export const trapRoot = (): TrapState => ({ kind: TK.ROOT, j: 0, p: 1 });

/** nodos del árbol completo bajo la jugada trampa (lo que recorre minimax sin poda) */
export function trapTreeSize(P: TrapParams): number {
  const m = P.maxChoices ? P.b : 1;
  // nodo MIN de nivel j: él mismo + (b − 1) terminales + (j = k ? 1 terminal : un nodo MAX con m subárboles MIN)
  let minSize = 1 + P.b; // nivel k: b hijos terminales
  for (let j = P.k - 1; j >= 1; j--) minSize = 1 + (P.b - 1) + (1 + m * minSize);
  return minSize;
}

/** valor esperado para MAX de una simulación desde la jugada trampa: 1 − q^k con q = ρ + (1 − ρ)/b */
export function trapRolloutValue(P: TrapParams): number {
  const q = P.rho + (1 - P.rho) / P.b;
  return 1 - Math.pow(q, P.k);
}

/* ------------------------------------------------------------------ */
/* Estadística                                                         */
/* ------------------------------------------------------------------ */

/** intervalo de Wilson al 95 % para una proporción */
export function wilson(x: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 1];
  const p = x / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

/** puntos de control logarítmicos entre 1 y n (incluidos) */
export function logCheckpoints(n: number, perDecade = 12): number[] {
  const out = new Set<number>();
  const L = Math.log10(n);
  for (let i = 0; i <= Math.ceil(L * perDecade); i++) out.add(Math.min(n, Math.round(Math.pow(10, i / perDecade))));
  out.add(n);
  return [...out].sort((a, b) => a - b);
}
