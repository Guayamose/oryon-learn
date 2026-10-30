/*
  Utilidades compartidas por los interactivos de m07-l05 (códigos prefijo, Kraft y Huffman).
  Todo en bits (logaritmo en base 2). Los pesos de Huffman son enteros (frecuencias) para que los empates sean exactos.
*/
import { r2 } from '@/widgets/kit';

export const px = r2;

/** Número con signo menos tipográfico, sin "−0" y con ∞ para los infinitos. */
export function num(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'n/d';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

export const log2 = (x: number) => Math.log(x) / Math.LN2;

/** Entropía binaria h₂(p) en bits. */
export function h2(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return -p * log2(p) - (1 - p) * log2(1 - p);
}

export function entBits(p: number[]): number {
  let s = 0;
  for (const x of p) if (x > 0) s -= x * log2(x);
  return s;
}

/** Entropía cruzada H(p, q) = −Σ p log2 q (∞ si q es 0 donde p no lo es). */
export function crossBits(p: number[], q: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] > 0) {
      if (q[i] <= 0) return Infinity;
      s -= p[i] * log2(q[i]);
    }
  }
  return s;
}

/** D(p‖q) en bits. */
export function klBits(p: number[], q: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] <= 0) continue;
    if (q[i] <= 0) return Infinity;
    s += p[i] * log2(p[i] / q[i]);
  }
  return Math.max(0, s);
}

/** Fija p[i] = v y reparte el resto entre las demás en proporción a su peso actual. */
export function setMass(p: number[], i: number, v: number): number[] {
  const n = p.length;
  const x = Math.min(1, Math.max(0, v < 0.004 ? 0 : v));
  const restOld = p.reduce((s, a, j) => (j === i ? s : s + a), 0);
  return p.map((a, j) => {
    if (j === i) return x;
    if (restOld > 1e-12) return (a / restOld) * (1 - x);
    return (1 - x) / (n - 1);
  });
}

/* ------------------------------------------------------------------ */
/* Presupuesto de Kraft: colocación canónica de palabras en el árbol   */
/* ------------------------------------------------------------------ */

/** Profundidad máxima del árbol dibujado: el presupuesto total son 2^KD unidades. */
export const KD = 6;
export const KU = 2 ** KD;

export interface KraftSlot {
  sym: number;
  len: number;
  /** posición (en unidades de 2^-KD) donde cae la palabra; si no cabe, es la posición «envuelta» módulo 1 */
  pos: number;
  size: number;
  fits: boolean;
  /** código en binario (longitud len) */
  word: string;
  /** símbolos ya colocados cuyas palabras se solapan con esta (prefijos o iguales) */
  clash: number[];
}

export interface KraftLayout {
  slots: KraftSlot[];
  /** Σ 2^(KD−ℓ) en unidades de 2^-KD */
  units: number;
  free: { pos: number; size: number }[];
  ok: boolean;
}

/**
 * Coloca las palabras por orden de longitud creciente (a igual longitud, por símbolo) lo más a la izquierda posible,
 * como en la demostración constructiva de Kraft. Las que no caben se colocan «envueltas» (módulo 1) para mostrar
 * con qué palabra chocan.
 */
export function kraftLayout(lens: number[]): KraftLayout {
  const order = lens.map((_, i) => i).sort((a, b) => lens[a] - lens[b] || a - b);
  let cursor = 0;
  const slots: KraftSlot[] = [];
  for (const sym of order) {
    const len = lens[sym];
    const size = 2 ** (KD - len);
    const fits = cursor + size <= KU;
    const pos = fits ? cursor : cursor % KU;
    const clash: number[] = [];
    if (!fits) {
      for (const s of slots) {
        if (s.fits && s.pos < pos + size && pos < s.pos + s.size) clash.push(s.sym);
      }
    }
    const word = (pos / size).toString(2).padStart(len, '0');
    slots.push({ sym, len, pos, size, fits, word, clash });
    cursor += size;
  }
  const free: { pos: number; size: number }[] = [];
  let c = Math.min(cursor, KU);
  while (c < KU) {
    let size = c === 0 ? KU : c & -c;
    while (size > KU - c) size /= 2;
    free.push({ pos: c, size });
    c += size;
  }
  return { slots, units: cursor, free, ok: cursor <= KU };
}

/* ------------------------------------------------------------------ */
/* Huffman paso a paso                                                 */
/* ------------------------------------------------------------------ */

export interface HNode {
  id: number;
  w: number;
  /** índice del símbolo si es hoja */
  sym: number | null;
  /** hijos [ligero, pesado] si es interno */
  kids: [number, number] | null;
}

export interface Huff {
  nodes: HNode[];
  root: number;
  /** fusiones en orden: ids de los dos nodos fusionados y del nodo creado */
  merges: { a: number; b: number; c: number }[];
  /** profundidad de cada símbolo (longitud de su palabra) */
  lens: number[];
  /** palabra de cada símbolo: hijo ligero = 0, pesado = 1 */
  words: string[];
  total: number;
}

/** Huffman sobre pesos enteros. Empates: menor peso, luego menor id (las hojas van antes que los nodos internos). */
export function buildHuffman(weights: number[]): Huff {
  const nodes: HNode[] = weights.map((w, i) => ({ id: i, w, sym: i, kids: null }));
  const merges: Huff['merges'] = [];
  let queue = nodes.map((n) => n.id);
  while (queue.length > 1) {
    queue.sort((x, y) => nodes[x].w - nodes[y].w || x - y);
    const [a, b] = queue;
    const c = nodes.length;
    nodes.push({ id: c, w: nodes[a].w + nodes[b].w, sym: null, kids: [a, b] });
    merges.push({ a, b, c });
    queue = [...queue.slice(2), c];
  }
  const root = queue[0];
  const lens = weights.map(() => 0);
  const words = weights.map(() => '');
  const walk = (id: number, d: number, word: string) => {
    const n = nodes[id];
    if (n.kids) {
      walk(n.kids[0], d + 1, word + '0');
      walk(n.kids[1], d + 1, word + '1');
    } else if (n.sym !== null) {
      lens[n.sym] = d;
      words[n.sym] = word;
    }
  };
  walk(root, 0, '');
  const total = weights.reduce((a, b) => a + b, 0);
  return { nodes, root, merges, lens, words, total };
}

/** Raíces vivas tras s fusiones, ordenadas como la cola de prioridad. */
export function queueAt(h: Huff, s: number): number[] {
  const alive = new Set<number>(h.nodes.filter((n) => n.sym !== null).map((n) => n.id));
  for (let i = 0; i < s; i++) {
    alive.delete(h.merges[i].a);
    alive.delete(h.merges[i].b);
    alive.add(h.merges[i].c);
  }
  return [...alive].sort((x, y) => h.nodes[x].w - h.nodes[y].w || x - y);
}

/** Hojas de un nodo en orden de dibujo. */
export function leavesOf(h: Huff, id: number): number[] {
  const n = h.nodes[id];
  if (!n.kids) return [id];
  return [...leavesOf(h, n.kids[0]), ...leavesOf(h, n.kids[1])];
}

/** Longitud media del código de Shannon ⌈−log p⌉. */
export function shannonLength(p: number[]): number {
  return p.reduce((s, x) => (x > 0 ? s + x * Math.ceil(-log2(x) - 1e-12) : s), 0);
}

/* ------------------------------------------------------------------ */
/* Huffman de bloques para una fuente de Bernoulli                     */
/* ------------------------------------------------------------------ */

/**
 * Longitud media total (en bits por bloque) del Huffman sobre los 2^k bloques de una fuente binaria con
 * P(a) = p y P(b) = 1 − p, con el método de las dos colas, y número de hojas.
 */
export function blockHuffman(p: number, k: number): { total: number; n: number } {
  const n = 2 ** k;
  const probs: number[] = new Array(n);
  for (let m = 0; m < n; m++) {
    let ones = 0;
    for (let x = m; x > 0; x >>= 1) ones += x & 1;
    probs[m] = p ** (k - ones) * (1 - p) ** ones;
  }
  probs.sort((a, b) => a - b);
  // dos colas: hojas ordenadas y nodos internos (que se generan ya ordenados)
  const inner: number[] = [];
  let i = 0;
  let j = 0;
  let total = 0;
  const pop = (): number => {
    if (i < n && (j >= inner.length || probs[i] <= inner[j])) return probs[i++];
    return inner[j++];
  };
  for (let m = 0; m < n - 1; m++) {
    const a = pop();
    const b = pop();
    inner.push(a + b);
    total += a + b;
  }
  return { total, n };
}

/** Tabla del código de Huffman de bloques de k símbolos (para k ≤ 3): palabra de cada bloque. */
export function blockTable(p: number, k: number): { block: string; prob: number; word: string }[] {
  const n = 2 ** k;
  const w: number[] = [];
  const blocks: string[] = [];
  for (let m = 0; m < n; m++) {
    const b = m.toString(2).padStart(k, '0');
    let ones = 0;
    for (const ch of b) ones += ch === '1' ? 1 : 0;
    blocks.push(b);
    // escala entera enorme para que los empates sean exactos entre bloques equiprobables
    w.push(Math.round(p ** (k - ones) * (1 - p) ** ones * 1e9));
  }
  const h = buildHuffman(w);
  // se complementan los bits (en cada nodo el hijo más pesado pasa a ser el 0): el bloque más probable lleva la palabra más corta con ceros
  const flip = (s: string) => s.replace(/0/g, 'x').replace(/1/g, '0').replace(/x/g, '1');
  return blocks
    .map((b, i) => ({ block: b.replace(/0/g, 'a').replace(/1/g, 'b'), prob: w[i] / 1e9, word: flip(h.words[i]) }))
    .sort((x, y) => y.prob - x.prob || x.block.localeCompare(y.block));
}
