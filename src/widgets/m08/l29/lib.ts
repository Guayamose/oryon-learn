// Utilidades compartidas por los interactivos de m08-l29 (más allá de NP).

/* ------------------------------------------------------------------ */
/* Savitch: traza de la recursión sobre el punto medio                  */
/* ------------------------------------------------------------------ */

export interface SavGraph {
  n: number;
  edges: Array<[number, number]>;
  pos: Array<[number, number]>; // posiciones normalizadas en [0, 1]²
  s: number;
  t: number;
  K: number; // se pregunta si t es alcanzable desde s en como mucho 2^K pasos
}

export interface SavEntry {
  u: number;
  v: number;
  k: number;
  w: number | null; // punto medio que se está probando
  half: 0 | 1 | 2; // 0: aún nada; 1: mitad izquierda u→w; 2: mitad derecha w→v
  leftOk: boolean;
}

export interface SavFrame {
  stack: SavEntry[];
  kind: 'call' | 'base' | 'return';
  result: boolean | null;
  calls: number;
  maxDepth: number;
}

export function savitchFrames(g: SavGraph, cap = 2400): { frames: SavFrame[]; answer: boolean; totalCalls: number } {
  const adj = new Set(g.edges.map(([a, b]) => `${a}-${b}`));
  const frames: SavFrame[] = [];
  const stack: SavEntry[] = [];
  let calls = 0;
  let maxDepth = 0;
  const snap = (kind: SavFrame['kind'], result: boolean | null) => {
    if (frames.length >= cap) return;
    frames.push({ stack: stack.map((e) => ({ ...e })), kind, result, calls, maxDepth });
  };
  const reach = (u: number, v: number, k: number): boolean => {
    calls++;
    stack.push({ u, v, k, w: null, half: 0, leftOk: false });
    maxDepth = Math.max(maxDepth, stack.length);
    if (k === 0) {
      const ok = u === v || adj.has(`${u}-${v}`);
      snap('base', ok);
      stack.pop();
      return ok;
    }
    snap('call', null);
    const top = stack[stack.length - 1];
    for (let w = 0; w < g.n; w++) {
      top.w = w;
      top.half = 1;
      top.leftOk = false;
      const left = reach(u, w, k - 1);
      top.leftOk = left;
      if (!left) continue;
      top.half = 2;
      const right = reach(w, v, k - 1);
      if (right) {
        snap('return', true);
        stack.pop();
        return true;
      }
    }
    top.w = null;
    top.half = 0;
    snap('return', false);
    stack.pop();
    return false;
  };
  const answer = reach(g.s, g.t, g.K);
  return { frames, answer, totalCalls: calls };
}

/* ------------------------------------------------------------------ */
/* Fórmulas booleanas cuantificadas                                     */
/* ------------------------------------------------------------------ */

/** Cláusula: literales ±(i+1) para la variable x_{i+1}. */
export type Clause = number[];

export const litTrue = (l: number, x: number[]) => (l > 0 ? x[l - 1] === 1 : x[-l - 1] === 0);

/** Estado de una cláusula con una asignación parcial (x[i] = -1 si no está asignada). */
export function clauseStatus(c: Clause, x: number[]): 'sat' | 'unsat' | 'open' {
  let open = false;
  for (const l of c) {
    const v = x[Math.abs(l) - 1];
    if (v < 0) open = true;
    else if (litTrue(l, x)) return 'sat';
  }
  return open ? 'open' : 'unsat';
}

export const cnfValue = (cls: Clause[], x: number[]) => cls.every((c) => c.some((l) => litTrue(l, x)));

/**
 * Árbol de juego completo en orden de montículo: nodo 1 es la raíz, los hijos de i son 2i (valor 0) y 2i + 1 (valor 1).
 * quant[d] es 'E' o 'A' para la variable d. Devuelve el valor minimax de cada nodo.
 */
export function qbfTree(cls: Clause[], quant: Array<'E' | 'A'>): boolean[] {
  const n = quant.length;
  const val: boolean[] = new Array(2 ** (n + 1)).fill(false);
  for (let i = 2 ** (n + 1) - 1; i >= 1; i--) {
    const d = Math.floor(Math.log2(i));
    if (d === n) {
      const bits = i - 2 ** n; // el bit más significativo es x1
      const x = Array.from({ length: n }, (_, j) => (bits >> (n - 1 - j)) & 1);
      val[i] = cnfValue(cls, x);
    } else {
      val[i] = quant[d] === 'E' ? val[2 * i] || val[2 * i + 1] : val[2 * i] && val[2 * i + 1];
    }
  }
  return val;
}

/** Asignación (con -1 en lo no fijado) de un nodo del árbol. */
export function nodeAssignment(i: number, n: number): number[] {
  const d = Math.floor(Math.log2(i));
  const x = new Array(n).fill(-1);
  for (let j = 0; j < d; j++) x[j] = (i >> (d - 1 - j)) & 1;
  return x;
}

/**
 * Subárbol de una estrategia ganadora para `who`: en sus nodos se queda con un hijo ganador (el 0 si valen los dos),
 * en los del rival, con los dos. Devuelve el conjunto de nodos, o null si `who` no gana.
 */
export function winningStrategy(val: boolean[], quant: Array<'E' | 'A'>, who: 'E' | 'A'): Set<number> | null {
  const n = quant.length;
  const wins = (i: number) => (who === 'E' ? val[i] : !val[i]);
  if (!wins(1)) return null;
  const out = new Set<number>();
  const go = (i: number) => {
    out.add(i);
    const d = Math.floor(Math.log2(i));
    if (d === n) return;
    if (quant[d] === who) go(wins(2 * i) ? 2 * i : 2 * i + 1);
    else {
      go(2 * i);
      go(2 * i + 1);
    }
  };
  go(1);
  return out;
}

/* ------------------------------------------------------------------ */
/* Permanente, determinante y emparejamientos perfectos                 */
/* ------------------------------------------------------------------ */

/** Fórmula de Ryser con código Gray: O(2^n n). Exacta en enteros pequeños. */
export function ryser(A: number[][]): number {
  const n = A.length;
  if (n === 0) return 1;
  const rowSums = new Array(n).fill(0);
  let total = 0;
  let prevGray = 0;
  for (let k = 1; k < 1 << n; k++) {
    const gray = k ^ (k >> 1);
    const diff = gray ^ prevGray;
    const j = Math.log2(diff) | 0;
    const add = (gray & diff) !== 0 ? 1 : -1;
    for (let i = 0; i < n; i++) rowSums[i] += add * A[i][j];
    prevGray = gray;
    let prod = 1;
    for (let i = 0; i < n; i++) prod *= rowSums[i];
    let bits = 0;
    for (let g = gray; g; g &= g - 1) bits++;
    total += (bits % 2 === n % 2 ? 1 : -1) * prod;
  }
  return total;
}

/** Determinante por eliminación con pivoteo parcial, redondeado (las entradas son enteras). */
export function detInt(A: number[][]): number {
  const n = A.length;
  const M = A.map((r) => r.slice());
  let d = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return 0;
    if (p !== c) {
      [M[p], M[c]] = [M[c], M[p]];
      d = -d;
    }
    d *= M[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k < n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return Math.round(d);
}

export function permSign(p: number[]): 1 | -1 {
  const seen = new Array(p.length).fill(false);
  let s: 1 | -1 = 1;
  for (let i = 0; i < p.length; i++) {
    if (seen[i]) continue;
    let len = 0;
    for (let j = i; !seen[j]; j = p[j]) {
      seen[j] = true;
      len++;
    }
    if (len % 2 === 0) s = s === 1 ? -1 : 1;
  }
  return s;
}

/** Todas las permutaciones σ con a_{i σ(i)} = 1 (los emparejamientos perfectos), en orden lexicográfico. */
export function perfectMatchings(A: number[][], cap = 800): number[][] {
  const n = A.length;
  const out: number[][] = [];
  const used = new Array(n).fill(false);
  const cur: number[] = [];
  const go = (i: number) => {
    if (out.length >= cap) return;
    if (i === n) {
      out.push(cur.slice());
      return;
    }
    for (let j = 0; j < n; j++) {
      if (!used[j] && A[i][j]) {
        used[j] = true;
        cur.push(j);
        go(i + 1);
        cur.pop();
        used[j] = false;
      }
    }
  };
  go(0);
  return out;
}

/** Decide si hay emparejamiento perfecto con caminos aumentantes (Kuhn) y cuenta las búsquedas hechas. */
export function kuhn(A: number[][]): { size: number; match: number[]; visits: number } {
  const n = A.length;
  const matchR = new Array(n).fill(-1);
  let visits = 0;
  const tryKuhn = (u: number, seen: boolean[]): boolean => {
    for (let v = 0; v < n; v++) {
      if (!A[u][v] || seen[v]) continue;
      seen[v] = true;
      visits++;
      if (matchR[v] < 0 || tryKuhn(matchR[v], seen)) {
        matchR[v] = u;
        return true;
      }
    }
    return false;
  };
  let size = 0;
  for (let u = 0; u < n; u++) if (tryKuhn(u, new Array(n).fill(false))) size++;
  const match = new Array(n).fill(-1);
  matchR.forEach((u, v) => {
    if (u >= 0) match[u] = v;
  });
  return { size, match, visits };
}

export function factorial(n: number): number {
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
}

/** Entero con separador de miles fino (como en el resto de la plataforma). */
export function intFmt(x: number): string {
  const s = Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (x < 0 ? '−' : '') + s;
}
