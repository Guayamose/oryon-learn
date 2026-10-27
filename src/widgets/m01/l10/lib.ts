// Utilidades de conteo para los interactivos de m01-l10. Todo con enteros pequeños: los valores que se muestran
// caben holgadamente en un double (como mucho C(31, 15) ≈ 3·10⁸), así que la aritmética es exacta.

/** Coeficiente binomial exacto para n pequeño (0 si k < 0 o k > n). */
export function binom(n: number, k: number): number {
  if (k < 0 || k > n || n < 0) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

export const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

/** Potencia descendente n(n−1)···(n−k+1). */
export function falling(n: number, k: number): number {
  let r = 1;
  for (let i = 0; i < k; i++) r *= n - i;
  return Math.max(0, r);
}

/** Letras para los objetos: a, b, c, d, e. */
export const LETTERS = ['a', 'b', 'c', 'd', 'e'];

/** Nodo del árbol de decisiones: secuencia de índices elegidos hasta él. */
export interface TreeNode {
  seq: number[];
  /** se puede elegir este símbolo según la regla de repetición */
  allowed: boolean;
  /** es la representante canónica (secuencia creciente, estricta o no) */
  canonical: boolean;
  children: TreeNode[];
}

/**
 * Árbol completo de secuencias de longitud k sobre n símbolos. Las ramas que repiten un símbolo cuando no se
 * permite repetir se conservan, marcadas como no permitidas (allowed = false), para poder dibujarlas atenuadas.
 */
export function buildTree(n: number, k: number, repeat: boolean): TreeNode {
  const make = (seq: number[], allowed: boolean, canonical: boolean): TreeNode => {
    const node: TreeNode = { seq, allowed, canonical, children: [] };
    if (seq.length < k) {
      for (let s = 0; s < n; s++) {
        const childAllowed = allowed && (repeat || !seq.includes(s));
        const last = seq.length ? seq[seq.length - 1] : -1;
        const childCanon = canonical && childAllowed && (repeat ? s >= last : s > last);
        node.children.push(make([...seq, s], childAllowed, childCanon));
      }
    }
    return node;
  };
  return make([], true, true);
}

/** Clave de la clase de una secuencia cuando no importa el orden: el multiconjunto ordenado. */
export const classKey = (seq: number[]) => [...seq].sort((a, b) => a - b).join(',');

export const word = (seq: number[]) => seq.map((s) => LETTERS[s]).join('');

/** Todas las secuencias de longitud k sobre n símbolos, con o sin repetición, en orden lexicográfico. */
export function sequences(n: number, k: number, repeat: boolean): number[][] {
  const out: number[][] = [];
  const rec = (seq: number[]) => {
    if (seq.length === k) {
      out.push(seq);
      return;
    }
    for (let s = 0; s < n; s++) if (repeat || !seq.includes(s)) rec([...seq, s]);
  };
  rec([]);
  return out;
}

/**
 * Estrellas y barras: una configuración es la lista de símbolos (true = barra) de longitud n + k − 1 con k − 1
 * barras. De ella sale la solución x₁ + ··· + x_k = n contando estrellas entre barras.
 */
export function partsFromSymbols(sym: boolean[]): number[] {
  const parts: number[] = [0];
  for (const b of sym) {
    if (b) parts.push(0);
    else parts[parts.length - 1]++;
  }
  return parts;
}

export function symbolsFromParts(parts: number[]): boolean[] {
  const sym: boolean[] = [];
  parts.forEach((x, i) => {
    for (let j = 0; j < x; j++) sym.push(false);
    if (i < parts.length - 1) sym.push(true);
  });
  return sym;
}

/** Posiciones de las barras (desde 1) en la cadena de símbolos. */
export const barPositions = (sym: boolean[]) => sym.flatMap((b, i) => (b ? [i + 1] : []));

/**
 * Rango (desde 0) de una configuración en el recorrido que usa el contador: soluciones (x₁, ..., x_k) en orden
 * lexicográfico inverso de x₁ (primero x₁ = n). Se calcula contando las soluciones que van antes.
 */
export function rankParts(parts: number[]): number {
  let n = parts.reduce((a, b) => a + b, 0);
  let rank = 0;
  for (let i = 0; i < parts.length - 1; i++) {
    const rest = parts.length - i - 1; // partes que quedan después de la i
    // van antes las soluciones con x_i mayor que el actual
    for (let v = n; v > parts[i]; v--) rank += binom(n - v + rest - 1, rest - 1);
    n -= parts[i];
  }
  return rank;
}

export function unrankParts(rank: number, n: number, k: number): number[] {
  const parts: number[] = [];
  let left = n;
  for (let i = 0; i < k - 1; i++) {
    const rest = k - i - 1;
    let v = left;
    for (; v >= 0; v--) {
      const c = binom(left - v + rest - 1, rest - 1);
      if (rank < c) break;
      rank -= c;
    }
    parts.push(v);
    left -= v;
  }
  parts.push(left);
  return parts;
}

/** Dígitos de n en base p, del menos significativo al más. */
export function digits(n: number, p: number): number[] {
  if (n === 0) return [0];
  const d: number[] = [];
  while (n > 0) {
    d.push(n % p);
    n = Math.floor(n / p);
  }
  return d;
}

/** C(n, k) mod p con el teorema de Lucas (p primo). */
export function binomModLucas(n: number, k: number, p: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  while (n > 0 || k > 0) {
    const ni = n % p;
    const ki = k % p;
    if (ki > ni) return 0;
    r = (r * (binom(ni, ki) % p)) % p;
    n = Math.floor(n / p);
    k = Math.floor(k / p);
  }
  return r;
}

/* ------------------------------------------------------------------ */
/* Ramsey: coloraciones de aristas de K_n                              */
/* ------------------------------------------------------------------ */

export type EdgeColor = 0 | 1 | 2; // 0 sin color, 1 rojo, 2 azul

export function edgeList(n: number): [number, number][] {
  const e: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) e.push([i, j]);
  return e;
}

export function edgeIndex(n: number, i: number, j: number): number {
  if (i > j) [i, j] = [j, i];
  // índice en el orden de edgeList
  return i * n - (i * (i + 1)) / 2 + (j - i - 1);
}

export function triangles(n: number): [number, number, number][] {
  const t: [number, number, number][] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) t.push([a, b, c]);
  return t;
}

/** Triángulos monocromáticos de una coloración (parcial o completa). */
export function monoTriangles(n: number, col: EdgeColor[]): { tri: [number, number, number]; color: EdgeColor }[] {
  const out: { tri: [number, number, number]; color: EdgeColor }[] = [];
  for (const [a, b, c] of triangles(n)) {
    const x = col[edgeIndex(n, a, b)];
    if (x && x === col[edgeIndex(n, a, c)] && x === col[edgeIndex(n, b, c)]) out.push({ tri: [a, b, c], color: x });
  }
  return out;
}

/** ¿Colorear la arista e con el color c cerraría un triángulo monocromático? */
export function closesTriangle(n: number, col: EdgeColor[], e: number, c: EdgeColor): boolean {
  const [i, j] = edgeList(n)[e];
  for (let v = 0; v < n; v++) {
    if (v === i || v === j) continue;
    if (col[edgeIndex(n, i, v)] === c && col[edgeIndex(n, j, v)] === c) return true;
  }
  return false;
}

/** Generador pseudoaleatorio simple y determinista (mulberry32). */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Formato de enteros con separador de miles fino. */
export const int = (x: number) => Math.round(x).toLocaleString('en-US').replace(/,/g, ' ');
