/*
  Utilidades de m10-l06 (anatomía de un motor de juego).
  Sin dependencias del kit para poder comprobarlas con node: lo aleatorio entra como función rand() en [0, 1),
  que los widgets construyen con rng(seed) del kit.
  - Zobrist para Conecta 4 (claves de 64 bits como BigInt) y la aproximación del cumpleaños.
  - Efecto horizonte: árboles explícitos pequeños (captura envenenada, pieza atrapada) y minimax con quiescencia y
    extensión de jaques opcionales.
  - Expectiminimax: transformaciones monótonas de la evaluación.
  - Alfa-beta y PVS sobre árboles uniformes con una calidad de ordenación controlada, con traza de eventos.
  - Elo: probabilidades de una partida, simulación de un match y SPRT con la aproximación normal.
*/

export const INF = Number.POSITIVE_INFINITY;

/* ---------------- Zobrist ---------------- */

export const COLS = 7;
export const ROWS = 6;

/** 64 bits aleatorios a partir de dos llamadas a rand(). */
export function rand64(rand: () => number): bigint {
  const hi = BigInt(Math.floor(rand() * 4294967296));
  const lo = BigInt(Math.floor(rand() * 4294967296));
  return (hi << 32n) | lo;
}

export interface ZobristTable {
  /** z[jugador][casilla], casilla = col * ROWS + fila (fila 0 abajo) */
  z: bigint[][];
  turn: bigint;
}

export function makeZobrist(rand: () => number): ZobristTable {
  const z = [0, 1].map(() => Array.from({ length: COLS * ROWS }, () => rand64(rand)));
  return { z, turn: rand64(rand) };
}

/** Clave desde cero: XOR de las fichas y, si le toca al segundo jugador, de la clave de turno. */
export function keyFromScratch(t: ZobristTable, cells: (0 | 1 | null)[], toMove: 0 | 1): bigint {
  let k = toMove === 1 ? t.turn : 0n;
  cells.forEach((p, i) => {
    if (p !== null) k ^= t.z[p][i];
  });
  return k;
}

export const hex64 = (k: bigint) => k.toString(16).padStart(16, '0');
export const bitsOf = (k: bigint) => Array.from({ length: 64 }, (_, i) => Number((k >> BigInt(63 - i)) & 1n));

/** P(al menos una colisión) ≈ 1 − exp(−N(N−1)/2^(k+1)) y pares que colisionan en media, C(N,2)/2^k. */
export function birthday(kBits: number, N: number): { p: number; pairs: number } {
  const pairs = (N * (N - 1)) / 2 / Math.pow(2, kBits);
  return { p: -Math.expm1(-pairs), pairs };
}

/* ---------------- Efecto horizonte ---------------- */

/*
  Árboles explícitos y pequeños con jugadas etiquetadas (captura, jaque). La evaluación estática de un nodo es el
  material m desde el punto de vista de MAX. La búsqueda es minimax a profundidad fija con dos opciones:
  - quiescencia: en el horizonte, en lugar de devolver m, sigue solo por capturas; el bando al turno puede plantarse
    (stand-pat) con m, salvo si está en jaque, en cuyo caso debe probar todas sus respuestas.
  - extensión de jaques: una jugada que da jaque, y la respuesta forzada a un jaque, no gastan profundidad.
  Un nodo sin hijos es una posición final o tranquila: su valor es m.
*/

export interface GNode {
  id: number;
  /** etiqueta corta de la jugada que lleva aquí (vacía en la raíz) */
  move: string;
  /** descripción de la jugada */
  desc: string;
  capture: boolean;
  check: boolean;
  /** material para MAX tras la jugada (evaluación estática) */
  m: number;
  /** MAX juega en este nodo */
  max: boolean;
  parent: number;
  kids: number[];
  depth: number;
}

export interface GTree {
  nodes: GNode[];
}

type Spec = { move: string; desc: string; capture?: boolean; check?: boolean; m: number; kids?: Spec[] };

function build(rootM: number, kids: Spec[]): GTree {
  const nodes: GNode[] = [];
  const add = (s: Spec, parent: number, max: boolean, depth: number): number => {
    const id = nodes.length;
    nodes.push({ id, move: s.move, desc: s.desc, capture: !!s.capture, check: !!s.check, m: s.m, max, parent, kids: [], depth });
    for (const k of s.kids ?? []) nodes[id].kids.push(add(k, id, !max, depth + 1));
    return id;
  };
  add({ move: '', desc: 'posición inicial', m: rootM, kids }, -1, true, 0);
  return { nodes };
}

/**
 * Escenario A: una captura envenenada y un intercambio largo que sí es bueno.
 * MAX: D×T gana una torre (+5) pero la dama se pierde (P×D: 5 − 9 = −4). C×P gana un peón; si MIN lo toma con la
 * dama (D×C, −2), el alfil gana la dama (A×D, +7) y el peón recupera el alfil (P×A, +4); MIN prefiere no tomar (+1).
 */
export function poisonedTree(): GTree {
  return build(0, [
    {
      move: 'D×T',
      desc: 'la dama captura una torre defendida',
      capture: true,
      m: 5,
      kids: [
        { move: 'P×D', desc: 'un peón captura la dama', capture: true, m: -4 },
        { move: 'tranq.', desc: 'MIN no captura', m: 5 },
      ],
    },
    {
      move: 'C×P',
      desc: 'el caballo captura un peón',
      capture: true,
      m: 1,
      kids: [
        {
          move: 'D×C',
          desc: 'la dama captura el caballo',
          capture: true,
          m: -2,
          kids: [{ move: 'A×D', desc: 'el alfil captura la dama', capture: true, m: 7, kids: [{ move: 'P×A', desc: 'un peón captura el alfil', capture: true, m: 4 }] }],
        },
        { move: 'tranq.', desc: 'MIN no captura', m: 1 },
      ],
    },
    { move: 'tranq.', desc: 'jugada tranquila', m: 0, kids: [{ move: 'tranq.', desc: 'jugada tranquila', m: 0 }] },
  ]);
}

/** Valor de la pieza atrapada en el escenario B (una torre). */
export const PIECE = 5;

/**
 * Escenario B: MAX tiene una torre atrapada y k peones con los que puede dar jaque sacrificándolos.
 * - «salva»: la torre captura un peón y queda perdida a cambio (fin: material −PIECE + 1 respecto a ahora).
 * - «jaque»: sacrifica un peón dando jaque; la única respuesta de MIN es capturarlo (−1). Retrasa la pérdida.
 * - «espera»: jugada tranquila; MIN captura la torre (−PIECE).
 * Lo mejor es «salva» ya (−4): cada jaque cuesta un peón y la torre se pierde igual.
 */
export function trappedTree(k: number): GTree {
  const maxNode = (left: number, m: number): Spec[] => {
    const out: Spec[] = [{ move: 'salva', desc: 'la torre captura un peón y se pierde', capture: true, m: m - PIECE + 1 }];
    if (left > 0)
      out.push({
        move: 'jaque',
        desc: 'sacrifica un peón dando jaque',
        check: true,
        m,
        kids: [{ move: '×peón', desc: 'MIN, en jaque, captura el peón', capture: true, m: m - 1, kids: maxNode(left - 1, m - 1) }],
      });
    out.push({ move: 'espera', desc: 'jugada tranquila', m, kids: [{ move: '×torre', desc: 'MIN captura la torre', capture: true, m: m - PIECE }] });
    return out;
  };
  return build(0, maxNode(k, 0));
}

export interface HConfig {
  depth: number;
  qs: boolean;
  ext: boolean;
}

export interface Visit {
  /** cómo se visitó: búsqueda principal o quiescencia */
  kind: 'main' | 'qs';
  value: number;
  /** cómo se obtuvo el valor */
  how: 'leaf' | 'horizon' | 'standpat' | 'search';
}

export interface HResult {
  value: number;
  best: number | null;
  visits: Map<number, Visit>;
  mainNodes: number;
  qsNodes: number;
}

/** Minimax a profundidad fija desde el nodo r, con quiescencia y extensión de jaques opcionales. */
export function hSearch(t: GTree, r: number, cfg: HConfig): HResult {
  const N = t.nodes;
  const visits = new Map<number, Visit>();
  let mainNodes = 0;
  let qsNodes = 0;
  const inCheck = (i: number) => N[i].check;
  const qsearch = (i: number): number => {
    qsNodes++;
    const n = N[i];
    if (n.kids.length === 0) {
      visits.set(i, { kind: 'qs', value: n.m, how: 'leaf' });
      return n.m;
    }
    const chk = inCheck(i);
    let best = chk ? (n.max ? -INF : INF) : n.m;
    let improved = false;
    for (const c of n.kids) {
      if (!chk && !N[c].capture) continue;
      const v = qsearch(c);
      if (n.max ? v > best : v < best) {
        best = v;
        improved = true;
      }
    }
    if (best === INF || best === -INF) best = n.m;
    visits.set(i, { kind: 'qs', value: best, how: improved || chk ? 'search' : 'standpat' });
    return best;
  };
  let rootBest: number | null = null;
  const search = (i: number, depth: number, isRoot: boolean): number => {
    const n = N[i];
    if (n.kids.length === 0) {
      mainNodes++;
      visits.set(i, { kind: 'main', value: n.m, how: 'leaf' });
      return n.m;
    }
    if (depth <= 0) {
      if (cfg.qs) return qsearch(i);
      mainNodes++;
      visits.set(i, { kind: 'main', value: n.m, how: 'horizon' });
      return n.m;
    }
    mainNodes++;
    let best = n.max ? -INF : INF;
    let bm: number | null = null;
    for (const c of n.kids) {
      const free = cfg.ext && (N[c].check || inCheck(i));
      const v = search(c, free ? depth : depth - 1, false);
      if (n.max ? v > best : v < best) {
        best = v;
        bm = c;
      }
    }
    if (isRoot) rootBest = bm;
    visits.set(i, { kind: 'main', value: best, how: 'search' });
    return best;
  };
  const value = search(r, cfg.depth, true);
  return { value, best: rootBest, visits, mainNodes, qsNodes };
}

/** Valor exacto (búsqueda hasta el final del árbol). */
export const hTrue = (t: GTree, r = 0) => hSearch(t, r, { depth: 99, qs: false, ext: false }).value;

export interface HStep {
  node: number;
  /** en los turnos de MAX: lo que creía el motor al elegir */
  belief?: number;
}

/** Partida: MAX elige con la búsqueda configurada; MIN responde con juego perfecto. */
export function hGame(t: GTree, cfg: HConfig): HStep[] {
  const steps: HStep[] = [];
  let i = 0;
  for (let guard = 0; guard < 60; guard++) {
    const n = t.nodes[i];
    if (n.kids.length === 0) {
      steps.push({ node: i });
      break;
    }
    if (n.max) {
      const r = hSearch(t, i, cfg);
      steps.push({ node: i, belief: r.value });
      i = r.best!;
    } else {
      steps.push({ node: i });
      let best = n.kids[0];
      let bv = INF;
      for (const c of n.kids) {
        const v = hTrue(t, c);
        if (v < bv) {
          bv = v;
          best = c;
        }
      }
      i = best;
    }
  }
  return steps;
}

/** Disposición de un árbol: hojas en columnas consecutivas, padres centrados. x en [0, 1) por hoja, y = profundidad. */
export function layoutTree(t: GTree): { x: number[]; leaves: number; depth: number } {
  const x = new Array(t.nodes.length).fill(0);
  let next = 0;
  let depth = 0;
  const rec = (i: number) => {
    const n = t.nodes[i];
    depth = Math.max(depth, n.depth);
    if (n.kids.length === 0) {
      x[i] = next++;
      return;
    }
    for (const c of n.kids) rec(c);
    x[i] = (x[n.kids[0]] + x[n.kids[n.kids.length - 1]]) / 2;
  };
  rec(0);
  return { x, leaves: next, depth };
}

/* ---------------- Expectiminimax ---------------- */

export type TransformKey = 'id' | 'affine' | 'square' | 'sqrt' | 'exp';

export const TRANSFORMS: Record<TransformKey, { label: string; tex: string; f: (x: number) => number; affine: boolean }> = {
  id: { label: 'x', tex: 'f(x) = x', f: (x) => x, affine: true },
  affine: { label: '2x + 3', tex: 'f(x) = 2x + 3', f: (x) => 2 * x + 3, affine: true },
  square: { label: 'x²', tex: 'f(x) = x^2', f: (x) => x * x, affine: false },
  sqrt: { label: '√x', tex: 'f(x) = \\sqrt{x}', f: (x) => Math.sqrt(x), affine: false },
  exp: { label: '2ˣ', tex: 'f(x) = 2^x', f: (x) => Math.pow(2, x), affine: false },
};

/** Valor de un nodo de azar (media con probabilidades p) y de un nodo MIN (peor caso) tras transformar las hojas. */
export function chanceValues(leaves: number[], p: number[], f: (x: number) => number): { mean: number; worst: number } {
  let mean = 0;
  let worst = INF;
  leaves.forEach((v, i) => {
    const y = f(v);
    mean += p[i] * y;
    worst = Math.min(worst, y);
  });
  return { mean, worst };
}

/* ---------------- Alfa-beta y PVS en árboles uniformes ---------------- */

export interface UTree {
  b: number;
  d: number;
  leaves: number[];
}

export const isMax = (k: number) => k % 2 === 0;

/** Valores minimax de todos los nodos por niveles. */
export function levelValues(t: UTree): number[][] {
  const vals: number[][] = new Array(t.d + 1);
  vals[t.d] = t.leaves.slice();
  for (let k = t.d - 1; k >= 0; k--) {
    const below = vals[k + 1];
    const n = below.length / t.b;
    vals[k] = Array.from({ length: n }, (_, i) => {
      let v = isMax(k) ? -INF : INF;
      for (let j = 0; j < t.b; j++) v = isMax(k) ? Math.max(v, below[i * t.b + j]) : Math.min(v, below[i * t.b + j]);
      return v;
    });
  }
  return vals;
}

/**
 * Reordena los hijos de cada nodo: con probabilidad q el mejor hijo para el jugador al turno va primero y el resto
 * en orden aleatorio; si no, todos en orden aleatorio. Devuelve las hojas reordenadas.
 */
export function orderTree(t: UTree, q: number, rand: () => number): UTree {
  const vals = levelValues(t);
  const out: number[] = [];
  const shuffle = (a: number[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const r = Math.floor(rand() * (i + 1));
      [a[i], a[r]] = [a[r], a[i]];
    }
    return a;
  };
  const rec = (k: number, i: number) => {
    if (k === t.d) {
      out.push(t.leaves[i]);
      return;
    }
    let kids = shuffle(Array.from({ length: t.b }, (_, j) => j));
    if (rand() < q) {
      const sc = (j: number) => vals[k + 1][i * t.b + j];
      let best = kids[0];
      for (const j of kids) if (isMax(k) ? sc(j) > sc(best) : sc(j) < sc(best)) best = j;
      kids = [best, ...kids.filter((j) => j !== best)];
    }
    for (const j of kids) rec(k + 1, i * t.b + j);
  };
  rec(0, 0);
  return { b: t.b, d: t.d, leaves: out };
}

export interface SEvent {
  kind: 'enter' | 'leaf' | 'cut' | 'return' | 'research';
  k: number;
  i: number;
  alpha: number;
  beta: number;
  v?: number;
  /** en 'enter': ventana nula */
  nullWin?: boolean;
  /** en 'research': el hijo que se vuelve a buscar */
  child?: number;
}

export interface STrace {
  events: SEvent[];
  value: number;
  leaves: number;
  researches: number;
}

/**
 * Alfa-beta fail-soft (pvs = false) o PVS (pvs = true) en forma minimax sobre un árbol uniforme con hojas enteras.
 * PVS: primer hijo con la ventana del nodo; los demás con ventana nula [α, α+1] en MAX o [β−1, β] en MIN; si el
 * resultado cae estrictamente dentro de (α, β), se vuelve a buscar ese hijo con la ventana (α, β) actual.
 */
export function searchTree(t: UTree, pvs: boolean, record = true): STrace {
  const { b, d } = t;
  const events: SEvent[] = [];
  let leaves = 0;
  let researches = 0;
  const rec = (k: number, i: number, a: number, bt: number, nullWin: boolean): number => {
    if (record) events.push({ kind: 'enter', k, i, alpha: a, beta: bt, nullWin });
    if (k === d) {
      leaves++;
      const v = t.leaves[i];
      if (record) events.push({ kind: 'leaf', k, i, alpha: a, beta: bt, v });
      return v;
    }
    const mx = isMax(k);
    let best = mx ? -INF : INF;
    for (let j = 0; j < b; j++) {
      const c = i * b + j;
      let v: number;
      if (!pvs || j === 0) v = rec(k + 1, c, a, bt, nullWin);
      else if (mx) {
        v = rec(k + 1, c, a, a + 1, true);
        if (v > a && v < bt) {
          researches++;
          if (record) events.push({ kind: 'research', k, i, alpha: a, beta: bt, v, child: j });
          v = rec(k + 1, c, a, bt, false);
        }
      } else {
        v = rec(k + 1, c, bt - 1, bt, true);
        if (v < bt && v > a) {
          researches++;
          if (record) events.push({ kind: 'research', k, i, alpha: a, beta: bt, v, child: j });
          v = rec(k + 1, c, a, bt, false);
        }
      }
      if (mx) {
        if (v > best) best = v;
        if (best > a) a = best;
      } else {
        if (v < best) best = v;
        if (best < bt) bt = best;
      }
      if (a >= bt) {
        if (record && j < b - 1) events.push({ kind: 'cut', k, i, alpha: a, beta: bt, v: best, child: j + 1 });
        break;
      }
    }
    if (record) events.push({ kind: 'return', k, i, alpha: a, beta: bt, v: best });
    return best;
  };
  const value = rec(0, 0, -INF, INF, false);
  return { events, value, leaves, researches };
}

/** Árbol uniforme con hojas enteras uniformes en [0, maxLeaf]. */
export function randomTree(b: number, d: number, rand: () => number, maxLeaf = 99): UTree {
  return { b, d, leaves: Array.from({ length: Math.pow(b, d) }, () => Math.floor(rand() * (maxLeaf + 1))) };
}

/* ---------------- Elo y SPRT ---------------- */

/** Puntuación esperada para una diferencia de Elo Δ (modelo logístico). */
export const eloScore = (elo: number) => 1 / (1 + Math.pow(10, -elo / 400));
/** Diferencia de Elo correspondiente a una puntuación s en (0, 1). */
export const scoreElo = (s: number) => -400 * Math.log10(1 / s - 1);

/** Probabilidades de victoria, tablas y derrota con Elo Δ y tasa de tablas D (ajustada si no cabe). */
export function wdl(elo: number, draw: number): [number, number, number] {
  const s = eloScore(elo);
  const D = Math.min(draw, 2 * Math.min(s, 1 - s));
  return [s - D / 2, D, 1 - s - D / 2];
}

export interface MatchPoint {
  n: number;
  elo: number;
  lo: number;
  hi: number;
  llr: number;
}

/**
 * Simula N partidas y registra la estimación de Elo con su intervalo del 95 % (aproximación normal de la media de
 * puntos) y el logaritmo de la razón de verosimilitudes del SPRT para H0: Δ = elo0 frente a H1: Δ = elo1, con la
 * aproximación normal LLR ≈ n (s1 − s0)(2 s̄ − s0 − s1) / (2 σ̂²).
 */
export function simulateMatch(elo: number, draw: number, N: number, elo0: number, elo1: number, rand: () => number, every = 1): MatchPoint[] {
  const [w, dr] = wdl(elo, draw);
  const s0 = eloScore(elo0);
  const s1 = eloScore(elo1);
  let sum = 0;
  let sum2 = 0;
  const out: MatchPoint[] = [];
  for (let n = 1; n <= N; n++) {
    const u = rand();
    const x = u < w ? 1 : u < w + dr ? 0.5 : 0;
    sum += x;
    sum2 += x * x;
    if (n % every === 0 || n === N) {
      const m = sum / n;
      // suelo de la varianza: con pocas partidas, todas tablas, la varianza muestral es 0 y el LLR se dispararía
      const v = Math.max(sum2 / n - m * m, 0.01);
      const se = Math.sqrt(v / n);
      const cl = (s: number) => Math.min(Math.max(s, 1e-4), 1 - 1e-4);
      const llr = (n * (s1 - s0) * (2 * m - s0 - s1)) / (2 * v);
      out.push({ n, elo: scoreElo(cl(m)), lo: scoreElo(cl(m - 1.96 * se)), hi: scoreElo(cl(m + 1.96 * se)), llr });
    }
  }
  return out;
}

/** Cotas de Wald del SPRT: [log(β/(1−α)), log((1−β)/α)]. */
export const sprtBounds = (alpha: number, beta: number): [number, number] => [Math.log(beta / (1 - alpha)), Math.log((1 - beta) / alpha)];
