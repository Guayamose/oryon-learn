// Utilidades de los interactivos de m08-l27 (P, NP y Cook-Levin).
// Sin dependencias del navegador: se puede probar con node (los tipos se eliminan al cargar).

/** Coordenada redondeada a centésimas (servidor y navegador coinciden). */
export const px = (v: number) => Math.round(v * 100) / 100;

/** Generador pseudoaleatorio con semilla (mulberry32). */
export function prng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const shuffle = <T,>(xs: T[]): T[] => {
    const a2 = [...xs];
    for (let i = a2.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [a2[i], a2[j]] = [a2[j], a2[i]];
    }
    return a2;
  };
  return { next, int, shuffle };
}

/* ------------------------------------------------------------------ */
/* Verificar frente a resolver                                         */
/* ------------------------------------------------------------------ */

export type ProblemKind = 'subset' | 'color' | 'sudoku';

export interface SubsetInstance {
  nums: number[];
  target: number;
  planted: boolean[];
}
export interface ColorInstance {
  n: number;
  edges: [number, number][];
  planted: number[];
}
export interface SudokuInstance {
  /** solución completa, 16 casillas por filas */
  solution: number[];
  /** índices (0..15) de las casillas vacías, en orden de lectura */
  blanks: number[];
}

/** Rango de tamaños de cada problema (el último valor es el máximo que resuelve el botón en el navegador). */
export const SIZE_RANGE: Record<ProblemKind, [number, number]> = { subset: [6, 20], color: [6, 12], sudoku: [4, 10] };
/** Hasta qué tamaño se extiende la curva del peor caso (más allá de lo que se puede ejecutar). */
export const CHART_MAX: Record<ProblemKind, number> = { subset: 60, color: 40, sudoku: 16 };

/** Número de candidatos que recorre la fuerza bruta en el peor caso. */
export const candidateCount = (k: ProblemKind, s: number) => (k === 'subset' ? 2 : k === 'color' ? 3 : 4) ** s;
/** Coste nominal (pasos) de verificar un certificado del tamaño s. */
export const verifyCost = (k: ProblemKind, s: number) => (k === 'subset' ? s + 1 : k === 'color' ? Math.floor(1.8 * s) : 48);

export function subsetInstance(n: number, seed: number): SubsetInstance {
  const r = prng(seed * 7919 + n * 131 + 11);
  // números de unos n bits: las instancias con números pequeños tienen demasiadas soluciones y no son difíciles
  const nums = Array.from({ length: n }, () => r.int(2 ** (n - 3), 2 ** n - 1));
  let planted = nums.map(() => r.next() < 0.5);
  const cnt = planted.filter(Boolean).length;
  if (cnt < 2 || cnt > n - 2) planted = nums.map((_, i) => i % 2 === 0);
  const target = nums.reduce((s, v, i) => s + (planted[i] ? v : 0), 0);
  return { nums, target, planted };
}

export function colorInstance(n: number, seed: number): ColorInstance {
  const r = prng(seed * 6007 + n * 977 + 5);
  const planted = r.shuffle(Array.from({ length: n }, (_, i) => i % 3));
  const m = Math.floor(1.8 * n);
  const all: [number, number][] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (planted[a] !== planted[b]) all.push([a, b]);
  const edges = r.shuffle(all).slice(0, Math.min(m, all.length));
  edges.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return { n, edges, planted };
}

const BASE_SUDOKU = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];

export function sudokuInstance(k: number, seed: number): SudokuInstance {
  const r = prng(seed * 4099 + k * 313 + 3);
  const perm = r.shuffle([1, 2, 3, 4]);
  const swapRows = [r.next() < 0.5, r.next() < 0.5];
  const swapCols = [r.next() < 0.5, r.next() < 0.5];
  const transpose = r.next() < 0.5;
  const g: number[] = new Array(16);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const ii = swapRows[i >> 1] ? (i & 2) | (1 - (i & 1)) : i;
      const jj = swapCols[j >> 1] ? (j & 2) | (1 - (j & 1)) : j;
      const v = perm[BASE_SUDOKU[ii * 4 + jj] - 1];
      g[transpose ? j * 4 + i : i * 4 + j] = v;
    }
  const blanks = r.shuffle(Array.from({ length: 16 }, (_, i) => i)).slice(0, k).sort((a, b) => a - b);
  return { solution: g, blanks };
}

/** Grupos del sudoku 4x4: 4 filas, 4 columnas y 4 cajas (12 grupos de 4 casillas). */
export const SUDOKU_GROUPS: number[][] = (() => {
  const gs: number[][] = [];
  for (let i = 0; i < 4; i++) gs.push([0, 1, 2, 3].map((j) => i * 4 + j));
  for (let j = 0; j < 4; j++) gs.push([0, 1, 2, 3].map((i) => i * 4 + j));
  for (let b = 0; b < 4; b++) {
    const r0 = (b >> 1) * 2;
    const c0 = (b & 1) * 2;
    gs.push([r0 * 4 + c0, r0 * 4 + c0 + 1, (r0 + 1) * 4 + c0, (r0 + 1) * 4 + c0 + 1]);
  }
  return gs;
})();

/** Verifica un certificado de suma de subconjuntos. */
export function verifySubset(inst: SubsetInstance, cert: boolean[]) {
  const sum = inst.nums.reduce((s, v, i) => s + (cert[i] ? v : 0), 0);
  return { ok: sum === inst.target, sum, ops: inst.nums.length + 1 };
}

/** Verifica una coloración (0 = sin color, 1..3 = colores). */
export function verifyColor(inst: ColorInstance, cert: number[]) {
  const bad: number[] = [];
  inst.edges.forEach(([a, b], e) => {
    if (cert[a] > 0 && cert[a] === cert[b]) bad.push(e);
  });
  const full = cert.every((c) => c > 0);
  return { ok: full && bad.length === 0, bad, full, ops: inst.edges.length };
}

/** Verifica un sudoku completo (rejilla de 16 valores, 0 = vacío). */
export function verifySudoku(grid: number[]) {
  const conflict = new Set<number>();
  let full = true;
  for (const g of SUDOKU_GROUPS) {
    const seen = new Map<number, number>();
    for (const c of g) {
      const v = grid[c];
      if (v === 0) {
        full = false;
        continue;
      }
      if (seen.has(v)) {
        conflict.add(c);
        conflict.add(seen.get(v)!);
      } else seen.set(v, c);
    }
  }
  return { ok: full && conflict.size === 0, conflict, full, ops: 48 };
}

/** Fuerza bruta: recorre todos los subconjuntos en orden de máscara hasta dar con uno que suma el objetivo. */
export function solveSubset(inst: SubsetInstance) {
  const n = inst.nums.length;
  const sums = new Int32Array(1 << n);
  for (let mask = 0; mask < 1 << n; mask++) {
    if (mask > 0) {
      const low = mask & -mask;
      sums[mask] = sums[mask ^ low] + inst.nums[31 - Math.clz32(low)];
    }
    if (sums[mask] === inst.target) {
      return { cert: inst.nums.map((_, i) => ((mask >> i) & 1) === 1), tried: mask + 1 };
    }
  }
  return null;
}

/** Fuerza bruta: todas las coloraciones en orden de contador en base 3 (el vértice 0 es la cifra menos significativa). */
export function solveColor(inst: ColorInstance) {
  const { n, edges } = inst;
  const c = new Array(n).fill(0);
  let tried = 0;
  for (;;) {
    tried++;
    let ok = true;
    for (let e = 0; e < edges.length; e++) {
      if (c[edges[e][0]] === c[edges[e][1]]) {
        ok = false;
        break;
      }
    }
    if (ok) return { cert: c.map((x) => x + 1), tried };
    let i = 0;
    while (i < n && c[i] === 2) c[i++] = 0;
    if (i === n) return null;
    c[i]++;
  }
}

/** Fuerza bruta: todas las asignaciones de dígitos a las casillas vacías (la última casilla vacía varía más deprisa). */
export function solveSudoku(inst: SudokuInstance) {
  const k = inst.blanks.length;
  const given = inst.solution.map((v, i) => (inst.blanks.includes(i) ? 0 : v));
  const d = new Array(k).fill(1);
  let tried = 0;
  for (;;) {
    tried++;
    const g = given.slice();
    for (let i = 0; i < k; i++) g[inst.blanks[i]] = d[i];
    if (verifySudoku(g).ok) return { cert: d.slice(), tried };
    let i = k - 1;
    while (i >= 0 && d[i] === 4) d[i--] = 1;
    if (i < 0) return null;
    d[i]++;
  }
}

/** Duración legible de un número de pasos a 10^9 pasos por segundo. */
export function humanTime(steps: number): string {
  const s = steps / 1e9;
  if (s < 1e-6) return 'menos de 1 µs';
  if (s < 1e-3) return `${(s * 1e6).toFixed(1)} µs`.replace(/\.0 /, ' ');
  if (s < 1) return `${(s * 1e3).toFixed(1)} ms`.replace(/\.0 /, ' ');
  if (s < 120) return `${s.toFixed(1)} s`.replace(/\.0 /, ' ');
  if (s < 7200) return `${Math.round(s / 60)} min`;
  if (s < 172800) return `${Math.round(s / 3600)} h`;
  if (s < 86400 * 365 * 2) return `${Math.round(s / 86400)} días`;
  const y = s / (86400 * 365.25);
  if (y < 1e4) return `${Math.round(y)} años`;
  const e = Math.floor(Math.log10(y));
  return `${(y / 10 ** e).toFixed(1)}·10^${e} años`;
}

/** Notación científica compacta para un número grande. */
export function sci(x: number): string {
  if (x < 1e4) return String(Math.round(x));
  const e = Math.floor(Math.log10(x));
  return `${(x / 10 ** e).toFixed(1)}·10^${e}`;
}

/* ------------------------------------------------------------------ */
/* Cook-Levin: una máquina de Turing diminuta y su tabla de cómputo    */
/* ------------------------------------------------------------------ */

/** Columnas y filas de la tabla: T = 5 pasos, 6 filas. */
export const COLS = 7;
export const ROWS = 6;
export const TAPE_SYMS = ['0', '1', '_'];
export const STATES = ['A', 'B', 'Y', 'N'];
export const isHead = (s: string) => s.length === 2;
export const isHalting = (q: string) => q === 'Y' || q === 'N';

/** Alfabeto de celda: símbolos de cinta y celdas con cabezal (estado + símbolo leído). 15 símbolos. */
export const ALL_SYMS: string[] = [...TAPE_SYMS, ...STATES.flatMap((q) => TAPE_SYMS.map((a) => q + a))];

/**
 * Función de transición. Acepta cadenas que no contienen ningún 1 consecutivo.
 * A: el símbolo anterior no fue 1; B: el anterior fue 1; Y: acepta; N: rechaza.
 */
export const DELTA: Record<string, [string, string, 'L' | 'R']> = {
  A0: ['A', '0', 'R'],
  A1: ['B', '1', 'R'],
  'A_': ['Y', '_', 'R'],
  B0: ['A', '0', 'R'],
  B1: ['N', '1', 'R'],
  'B_': ['Y', '_', 'R'],
};

/** Regla local: el nuevo contenido de una celda depende solo de ella y de sus dos vecinas de la fila anterior. */
export function F(l: string, c: string, r: string): string {
  if (isHead(c)) {
    if (isHalting(c[0])) return c;
    return DELTA[c][1];
  }
  if (isHead(l) && !isHalting(l[0])) {
    const [q2, , d] = DELTA[l];
    if (d === 'R') return q2 + c;
  }
  if (isHead(r) && !isHalting(r[0])) {
    const [q2, , d] = DELTA[r];
    if (d === 'L') return q2 + c;
  }
  return c;
}

export function startRow(bits: number[]): string[] {
  return ['_', 'A' + bits[0], String(bits[1]), String(bits[2]), '_', '_', '_'];
}

/** Tabla del cómputo con el certificado dado (ROWS filas de COLS celdas). */
export function simulate(bits: number[]): string[][] {
  const t: string[][] = [startRow(bits)];
  for (let i = 1; i < ROWS; i++) {
    const p = t[i - 1];
    t.push(p.map((c, j) => F(j > 0 ? p[j - 1] : '_', c, j < COLS - 1 ? p[j + 1] : '_')));
  }
  return t;
}

export const accepts = (table: string[][]) => table[ROWS - 1].some((c) => isHead(c) && c[0] === 'Y');

/** Análisis de una tabla (quizá corrompida) frente a las cláusulas de la fórmula. */
export function analyze(table: string[][]) {
  const row0 = table[0];
  const startOk =
    row0[0] === '_' && (row0[1] === 'A0' || row0[1] === 'A1') && (row0[2] === '0' || row0[2] === '1') && (row0[3] === '0' || row0[3] === '1') && row0[4] === '_' && row0[5] === '_' && row0[6] === '_';
  const bad: [number, number][] = [];
  for (let i = 1; i < ROWS; i++)
    for (let j = 0; j < COLS; j++) {
      const p = table[i - 1];
      if (table[i][j] !== F(j > 0 ? p[j - 1] : '_', p[j], j < COLS - 1 ? p[j + 1] : '_')) bad.push([i, j]);
    }
  return { startOk, bad, acceptOk: accepts(table) };
}

/** Tamaño de la fórmula de Cook-Levin para esta tabla (todas las ternas de símbolos, sin podar). */
export function formulaSize() {
  const S = ALL_SYMS.length;
  const cells = ROWS * COLS;
  const cellClauses = cells * (1 + (S * (S - 1)) / 2);
  const interior = (ROWS - 1) * (COLS - 2) * S ** 3;
  const border = (ROWS - 1) * 2 * S ** 2;
  return { S, cells, vars: cells * S, cellClauses, startClauses: COLS, acceptClauses: 1, moveClauses: interior + border, total: cellClauses + COLS + 1 + interior + border };
}

/** TeX de un símbolo de celda. */
export function symTex(s: string): string {
  const t = (a: string) => (a === '_' ? '\\sqcup' : `\\mathtt{${a}}`);
  if (!isHead(s)) return t(s);
  return `\\mathtt{${s[0]}}{\\cdot}${t(s[1])}`;
}

/** Cláusula (en TeX) de la ventana cuya celda central inferior es (i, j). */
export function clauseTex(table: string[][], i: number, j: number): string {
  const p = table[i - 1];
  const l = j > 0 ? p[j - 1] : null;
  const c = p[j];
  const r = j < COLS - 1 ? p[j + 1] : null;
  const f = F(l ?? '_', c, r ?? '_');
  const lits: string[] = [];
  if (l !== null) lits.push(`\\lnot x_{${i - 1},${j - 1},${symTex(l)}}`);
  lits.push(`\\lnot x_{${i - 1},${j},${symTex(c)}}`);
  if (r !== null) lits.push(`\\lnot x_{${i - 1},${j + 1},${symTex(r)}}`);
  lits.push(`x_{${i},${j},${symTex(f)}}`);
  return lits.join(' \\lor ');
}

/** Todos los certificados de 3 bits y si el verificador los acepta. */
export function allCerts(): { bits: number[]; ok: boolean }[] {
  return Array.from({ length: 8 }, (_, k) => {
    const bits = [(k >> 2) & 1, (k >> 1) & 1, k & 1];
    return { bits, ok: accepts(simulate(bits)) };
  });
}

/* ------------------------------------------------------------------ */
/* Mapa de reducciones                                                 */
/* ------------------------------------------------------------------ */

export type NodeId = 'NP' | 'MATCH' | 'FLOW' | 'TWOSAT' | 'SAT' | 'THREESAT' | 'IS' | 'CLIQUE' | 'VC' | 'COL' | 'HC' | 'TSP' | 'SSUM' | 'PART';

export interface MapNode {
  id: NodeId;
  label: string;
  /** estado conocido: en P, NP-completo o la clase entera */
  truth: 'P' | 'NPC' | 'class';
}

export const MAP_NODES: MapNode[] = [
  { id: 'NP', label: 'Todo NP', truth: 'class' },
  { id: 'MATCH', label: 'Emparejamiento', truth: 'P' },
  { id: 'FLOW', label: 'Flujo máximo', truth: 'P' },
  { id: 'TWOSAT', label: '2-SAT', truth: 'P' },
  { id: 'SAT', label: 'SAT', truth: 'NPC' },
  { id: 'THREESAT', label: '3-SAT', truth: 'NPC' },
  { id: 'IS', label: 'Conj. indep.', truth: 'NPC' },
  { id: 'CLIQUE', label: 'Clique', truth: 'NPC' },
  { id: 'VC', label: 'Recubr. vért.', truth: 'NPC' },
  { id: 'COL', label: '3-coloración', truth: 'NPC' },
  { id: 'HC', label: 'Ciclo hamilt.', truth: 'NPC' },
  { id: 'TSP', label: 'Viajante', truth: 'NPC' },
  { id: 'SSUM', label: 'Suma subconj.', truth: 'NPC' },
  { id: 'PART', label: 'Partición', truth: 'NPC' },
];

/** Flecha [A, B] = A se reduce a B (A ≤ B). */
export const MAP_EDGES: [NodeId, NodeId][] = [
  ['MATCH', 'FLOW'],
  ['TWOSAT', 'SAT'],
  ['NP', 'SAT'],
  ['SAT', 'THREESAT'],
  ['THREESAT', 'SAT'],
  ['THREESAT', 'IS'],
  ['IS', 'CLIQUE'],
  ['CLIQUE', 'IS'],
  ['IS', 'VC'],
  ['VC', 'IS'],
  ['THREESAT', 'COL'],
  ['THREESAT', 'HC'],
  ['HC', 'TSP'],
  ['THREESAT', 'SSUM'],
  ['SSUM', 'PART'],
  ['PART', 'SSUM'],
];

/** Nodos alcanzables desde `starts` siguiendo las flechas (forward) o en sentido contrario. */
export function reach(starts: NodeId[], forward: boolean): Set<NodeId> {
  const seen = new Set<NodeId>(starts);
  const stack = [...starts];
  while (stack.length) {
    const u = stack.pop()!;
    for (const [a, b] of MAP_EDGES) {
      const from = forward ? a : b;
      const to = forward ? b : a;
      if (from === u && !seen.has(to)) {
        seen.add(to);
        stack.push(to);
      }
    }
  }
  return seen;
}

export type Mark = 'none' | 'easy' | 'hard';

/**
 * Consecuencias de las marcas. Sentido correcto: si B es fácil y A ≤ B, A es fácil (la facilidad viaja contra las flechas);
 * si A es difícil y A ≤ B, B es difícil (la dificultad viaja con las flechas). Sentido erróneo: al revés.
 */
export function propagate(marks: Partial<Record<NodeId, Mark>>, wrong: boolean) {
  const easyMarks = MAP_NODES.filter((n) => marks[n.id] === 'easy').map((n) => n.id);
  const hardMarks = MAP_NODES.filter((n) => marks[n.id] === 'hard').map((n) => n.id);
  let easy = reach(easyMarks, wrong); // correcto: contra las flechas (forward = false)
  let hard = reach(hardMarks, !wrong); // correcto: con las flechas (forward = true)
  if (!wrong) {
    // un NP-completo fácil arrastra a todo NP (todo problema de NP se reduce a él)
    if ([...easy].some((id) => id === 'NP' || MAP_NODES.find((n) => n.id === id)!.truth === 'NPC')) MAP_NODES.forEach((n) => easy.add(n.id));
  }
  return { easy, hard, easyMarks, hardMarks };
}
