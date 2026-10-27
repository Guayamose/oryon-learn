// Utilidades de m01-l06: relaciones como matrices booleanas, posets de divisores, aritmética modular y el bucle
// lexicográfico. Todo es determinista y puro, para que el servidor y el navegador calculen lo mismo.

/* ------------------------------------------------------------------ */
/* Relaciones binarias sobre {0, ..., n-1} como matrices booleanas      */
/* ------------------------------------------------------------------ */

export type Rel = boolean[][];

export const emptyRel = (n: number): Rel => Array.from({ length: n }, () => Array<boolean>(n).fill(false));
export const cloneRel = (r: Rel): Rel => r.map((row) => row.slice());
export const fromPairs = (n: number, pairs: [number, number][]): Rel => {
  const r = emptyRel(n);
  for (const [i, j] of pairs) if (i < n && j < n) r[i][j] = true;
  return r;
};
export const countPairs = (r: Rel) => r.reduce((s, row) => s + row.filter(Boolean).length, 0);
/** restringe (o amplía con ceros) una matriz a tamaño n */
export const resize = (r: Rel, n: number): Rel => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => !!r[i]?.[j]));

export interface RelProps {
  refl: boolean;
  sym: boolean;
  anti: boolean;
  trans: boolean;
  /** primer i sin (i, i) */
  reflW: number | null;
  /** primer (i, j) con (i, j) pero sin (j, i) */
  symW: [number, number] | null;
  /** primer (i, j), i ≠ j, con (i, j) y (j, i) */
  antiW: [number, number] | null;
  /** primer (i, j, k) con (i, j), (j, k) y sin (i, k) */
  transW: [number, number, number] | null;
}

export function relProps(r: Rel): RelProps {
  const n = r.length;
  let reflW: number | null = null;
  let symW: [number, number] | null = null;
  let antiW: [number, number] | null = null;
  let transW: [number, number, number] | null = null;
  for (let i = 0; i < n && reflW === null; i++) if (!r[i][i]) reflW = i;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (symW === null && r[i][j] && !r[j][i]) symW = [i, j];
      if (antiW === null && i < j && r[i][j] && r[j][i]) antiW = [i, j];
    }
  outer: for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (!r[i][j]) continue;
      for (let k = 0; k < n; k++)
        if (r[j][k] && !r[i][k]) {
          transW = [i, j, k];
          break outer;
        }
    }
  return { refl: reflW === null, sym: symW === null, anti: antiW === null, trans: transW === null, reflW, symW, antiW, transW };
}

export const reflexiveClosure = (r: Rel): Rel => r.map((row, i) => row.map((v, j) => v || i === j));
export const symmetricClosure = (r: Rel): Rel => r.map((row, i) => row.map((v, j) => v || r[j][i]));

export interface WarshallStep {
  /** W_k: hay camino de i a j cuyos vértices intermedios están todos en {0, ..., k-1} */
  W: Rel;
  /** pares que se añaden al pasar de W_{k-1} a W_k (con k ≥ 1), con el vértice intermedio usado */
  added: [number, number][];
}

/** Algoritmo de Warshall: W_k[i][j] = W_{k-1}[i][j] ∨ (W_{k-1}[i][k] ∧ W_{k-1}[k][j]). Devuelve W_0, ..., W_n. */
export function warshall(r: Rel): WarshallStep[] {
  const n = r.length;
  const steps: WarshallStep[] = [{ W: cloneRel(r), added: [] }];
  let W = cloneRel(r);
  for (let k = 0; k < n; k++) {
    const next = cloneRel(W);
    const added: [number, number][] = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (!W[i][j] && W[i][k] && W[k][j]) {
          next[i][j] = true;
          added.push([i, j]);
        }
    W = next;
    steps.push({ W: cloneRel(W), added });
  }
  return steps;
}

/* ------------------------------------------------------------------ */
/* Teoría de números elemental                                          */
/* ------------------------------------------------------------------ */

export const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
export const mod = (a: number, n: number) => ((a % n) + n) % n;

/** inverso de a módulo n con Euclides extendido, o null si mcd(a, n) ≠ 1 */
export function modInverse(a: number, n: number): number | null {
  let [r0, r1] = [mod(a, n), n];
  let [s0, s1] = [1, 0];
  while (r1) {
    const q = Math.floor(r0 / r1);
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
  }
  if (r0 !== 1) return n === 1 ? 0 : null;
  return mod(s0, n);
}

export const phi = (n: number) => {
  let c = 0;
  for (let a = 0; a < n; a++) if (gcd(a, n) === 1) c++;
  return c;
};

/** factorización en primos: [[p, e], ...] con p creciente */
export function factorize(n: number): [number, number][] {
  const out: [number, number][] = [];
  let m = n;
  for (let p = 2; p * p <= m; p++) {
    if (m % p) continue;
    let e = 0;
    while (m % p === 0) {
      m /= p;
      e++;
    }
    out.push([p, e]);
  }
  if (m > 1) out.push([m, 1]);
  return out;
}

export const divisorsOf = (n: number) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0);

/** ciclos de una permutación dada como lista de imágenes */
export function cycles(perm: number[]): number[][] {
  const seen = new Array(perm.length).fill(false);
  const out: number[][] = [];
  for (let s = 0; s < perm.length; s++) {
    if (seen[s]) continue;
    const c: number[] = [];
    let x = s;
    while (!seen[x]) {
      seen[x] = true;
      c.push(x);
      x = perm[x];
    }
    out.push(c);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Posets finitos con máscaras de bits (hasta ~20 elementos)           */
/* ------------------------------------------------------------------ */

export interface Poset {
  k: number;
  /** below[i]: máscara de los j < i (estrictamente por debajo) */
  below: number[];
  /** above[i]: máscara de los j > i */
  above: number[];
  /** relación de cobertura: pares (i, j) con i ⋖ j */
  covers: [number, number][];
}

export function posetFrom(k: number, less: (i: number, j: number) => boolean): Poset {
  const below = Array<number>(k).fill(0);
  const above = Array<number>(k).fill(0);
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++)
      if (i !== j && less(i, j)) {
        below[j] |= 1 << i;
        above[i] |= 1 << j;
      }
  const covers: [number, number][] = [];
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++) {
      if (!(above[i] & (1 << j))) continue;
      // i ⋖ j si no hay ningún m con i < m < j
      if ((above[i] & below[j]) === 0) covers.push([i, j]);
    }
  return { k, below, above, covers };
}

export const popcount = (x: number) => {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
};

/**
 * Contador de extensiones lineales con memoización sobre subconjuntos: ext(mask) es el número de formas de completar
 * un prefijo cuyo conjunto de elementos colocados es mask. ext(0) = e(P).
 */
export function linearExtensionCounter(P: Poset) {
  const full = (1 << P.k) - 1;
  const memo = new Map<number, number>();
  const ext = (mask: number): number => {
    if (mask === full) return 1;
    const hit = memo.get(mask);
    if (hit !== undefined) return hit;
    let s = 0;
    for (let i = 0; i < P.k; i++) if (!(mask & (1 << i)) && (P.below[i] & mask) === P.below[i]) s += ext(mask | (1 << i));
    memo.set(mask, s);
    return s;
  };
  return ext;
}

/** elementos minimales del subposet de los no colocados */
export const availableAfter = (P: Poset, mask: number) =>
  Array.from({ length: P.k }, (_, i) => i).filter((i) => !(mask & (1 << i)) && (P.below[i] & mask) === P.below[i]);

/** una cadena de longitud máxima (lista de índices de abajo arriba) */
export function longestChain(P: Poset, order: number[]): number[] {
  // order: una extensión lineal (por ejemplo, divisores en orden creciente)
  const len = Array<number>(P.k).fill(1);
  const prev = Array<number>(P.k).fill(-1);
  for (const j of order)
    for (const i of order) {
      if (!(P.below[j] & (1 << i))) continue;
      if (len[i] + 1 > len[j]) {
        len[j] = len[i] + 1;
        prev[j] = i;
      }
    }
  let best = 0;
  for (let i = 0; i < P.k; i++) if (len[i] > len[best]) best = i;
  const chain: number[] = [];
  for (let x = best; x >= 0; x = prev[x]) chain.push(x);
  return chain.reverse();
}

/** niveles de Mirsky: nivel(x) = longitud de la cadena más larga que termina en x, menos 1 */
export function mirskyLevels(P: Poset, order: number[]): number[] {
  const lv = Array<number>(P.k).fill(0);
  for (const j of order) for (const i of order) if (P.below[j] & (1 << i)) lv[j] = Math.max(lv[j], lv[i] + 1);
  return lv;
}

/** una anticadena de tamaño máximo, por fuerza bruta sobre subconjuntos (k ≤ 18) */
export function maxAntichain(P: Poset): number[] {
  const comp = Array.from({ length: P.k }, (_, i) => P.below[i] | P.above[i]);
  let best = 0;
  let bestSize = 0;
  const total = 1 << P.k;
  for (let s = 1; s < total; s++) {
    const c = popcount(s);
    if (c <= bestSize) continue;
    let ok = true;
    for (let i = 0; i < P.k && ok; i++) if (s & (1 << i) && comp[i] & s) ok = false;
    if (ok) {
      best = s;
      bestSize = c;
    }
  }
  return Array.from({ length: P.k }, (_, i) => i).filter((i) => best & (1 << i));
}

/**
 * Partición mínima en cadenas (teorema de Dilworth) mediante un emparejamiento máximo en el grafo bipartito
 * «i a la izquierda, j a la derecha, arista si i < j»: cada arista emparejada encadena i con su sucesor j.
 */
export function chainPartition(P: Poset): number[][] {
  const matchR = Array<number>(P.k).fill(-1);
  const tryAug = (i: number, seen: boolean[]): boolean => {
    for (let j = 0; j < P.k; j++) {
      if (!(P.above[i] & (1 << j)) || seen[j]) continue;
      seen[j] = true;
      if (matchR[j] < 0 || tryAug(matchR[j], seen)) {
        matchR[j] = i;
        return true;
      }
    }
    return false;
  };
  for (let i = 0; i < P.k; i++) tryAug(i, Array<boolean>(P.k).fill(false));
  const next = Array<number>(P.k).fill(-1);
  const hasPrev = Array<boolean>(P.k).fill(false);
  for (let j = 0; j < P.k; j++)
    if (matchR[j] >= 0) {
      next[matchR[j]] = j;
      hasPrev[j] = true;
    }
  const chains: number[][] = [];
  for (let s = 0; s < P.k; s++) {
    if (hasPrev[s]) continue;
    const c: number[] = [];
    for (let x = s; x >= 0; x = next[x]) c.push(x);
    chains.push(c);
  }
  return chains;
}

/* ------------------------------------------------------------------ */
/* El bucle lexicográfico                                               */
/* ------------------------------------------------------------------ */

export type Pair = [number, number];
export const lexLess = (a: Pair, b: Pair) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

/** número de pasos que quedan desde (x, y) si cada reinicio pone y = reset(x) */
export function stepsLeft(p: Pair, reset: (x: number) => number): number {
  let [x, y] = p;
  let s = 0;
  while (x > 0 || y > 0) {
    if (y > 0) {
      s += y;
      y = 0;
    } else {
      x -= 1;
      y = reset(x);
      s += 1;
    }
  }
  return s;
}
