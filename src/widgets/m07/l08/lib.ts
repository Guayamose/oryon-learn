import { createElement, Fragment, useEffect, useState, type ReactNode } from 'react';

/* Utilidades compartidas por los interactivos de m07-l08. */

export const r2 = (x: number) => Math.round(x * 100) / 100;
export const log2 = (x: number) => Math.log(x) / Math.LN2;

/** Número con signo menos tipográfico y punto decimal. */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const s = x.toFixed(digits);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Tamaño en bytes con unidades decimales (1 GB = 10⁹ bytes). */
export function bytesLabel(b: number, digits = 1): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let u = 0;
  let v = b;
  while (Math.abs(v) >= 1000 && u < units.length - 1) {
    v /= 1000;
    u++;
  }
  return `${num(v, u === 0 ? 0 : digits)} ${units[u]}`;
}

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

/* ------------------------------------------------------------------ */
/* Alfabeto del juego de Shannon: 27 letras y el espacio               */
/* ------------------------------------------------------------------ */

export const ALPHABET = 'abcdefghijklmnñopqrstuvwxyz ';
export const A_SIZE = ALPHABET.length; // 28

/** Minúsculas, sin tildes (salvo la ñ), sin puntuación y con espacios simples. */
export function normalizeEs(s: string): string {
  const out: string[] = [];
  for (const ch0 of s.toLowerCase()) {
    let ch = ch0;
    if (ch === 'ñ') ch = 'ñ';
    else ch = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (ALPHABET.includes(ch) && ch !== ' ') out.push(ch);
    else if (out.length && out[out.length - 1] !== ' ') out.push(' ');
  }
  return out.join('').trim();
}

/**
 * Modelo de contexto de orden K con interpolación de Witten-Bell sobre un alfabeto fijo:
 *   P_k(c | h) = (C(h, c) + T(h) P_{k−1}(c | h')) / (C(h) + T(h)),
 * donde h' es h sin su primer símbolo, C(h) el número de veces que se ha visto h seguido de algo y T(h) el
 * número de símbolos distintos que lo han seguido. La base es la uniforme.
 */
export class WittenBell {
  readonly K: number;
  readonly alphabet: string;
  private counts = new Map<string, Map<string, number>>();
  constructor(K: number, alphabet: string) {
    this.K = K;
    this.alphabet = alphabet;
  }
  train(text: string) {
    for (let i = 0; i < text.length; i++) this.update(text.slice(Math.max(0, i - this.K), i), text[i]);
  }
  /** Cuenta el símbolo c tras el contexto ctx (de longitud ≤ K) en todos los órdenes. */
  update(ctx: string, c: string) {
    for (let k = 0; k <= Math.min(this.K, ctx.length); k++) {
      const h = ctx.slice(ctx.length - k);
      let m = this.counts.get(h);
      if (!m) this.counts.set(h, (m = new Map()));
      m.set(c, (m.get(c) ?? 0) + 1);
    }
  }
  /** Distribución completa sobre el alfabeto tras el contexto dado. */
  dist(context: string): number[] {
    const ctx = context.slice(Math.max(0, context.length - this.K));
    let p = new Array(this.alphabet.length).fill(1 / this.alphabet.length);
    for (let k = 0; k <= ctx.length; k++) {
      const m = this.counts.get(ctx.slice(ctx.length - k));
      if (!m) break; // si no se ha visto el contexto corto, tampoco el largo
      let C = 0;
      for (const v of m.values()) C += v;
      const T = m.size;
      p = p.map((pl, i) => ((m.get(this.alphabet[i]) ?? 0) + T * pl) / (C + T));
    }
    return p;
  }
}

/** Orden en que un predictor probaría los símbolos (de más a menos probable; desempate por orden alfabético). */
export function guessOrder(p: number[]): number[] {
  return p.map((_, i) => i).sort((a, b) => p[b] - p[a] || a - b);
}

/**
 * Cotas de Shannon (1951) a partir de las frecuencias q_i de «acertar al i-ésimo intento», i = 1..N:
 *   Σ i (q_i − q_{i+1}) log₂ i  ≤  H  ≤  −Σ q_i log₂ q_i.
 */
export function shannonBounds(counts: number[]): { lower: number; upper: number; n: number } {
  const n = counts.reduce((s, c) => s + c, 0);
  if (!n) return { lower: NaN, upper: NaN, n: 0 };
  const q = counts.map((c) => c / n);
  let upper = 0;
  let lower = 0;
  for (let i = 0; i < q.length; i++) {
    if (q[i] > 0) upper -= q[i] * log2(q[i]);
    const next = i + 1 < q.length ? q[i + 1] : 0;
    lower += (i + 1) * (q[i] - next) * log2(i + 1);
  }
  return { lower, upper, n };
}

/* ------------------------------------------------------------------ */
/* Compresores para la NCD                                             */
/* ------------------------------------------------------------------ */

export const utf8 = (s: string) => new TextEncoder().encode(s);

/** Deflate real (el algoritmo de zlib y gzip), con la API nativa del navegador. Devuelve bytes comprimidos. */
export async function deflateSize(data: Uint8Array): Promise<number> {
  const cs = new CompressionStream('deflate-raw');
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(cs);
  const buf = await new Response(stream).arrayBuffer();
  return buf.byteLength;
}

/**
 * LZ77 voraz con ventana deslizante de W bytes y cadenas hash. Devuelve la longitud del código en bytes con un
 * coste fijo por token: literal = 1 + 8 bits; coincidencia = 1 + ⌈log₂ W⌉ + 8 bits (longitudes 3..258).
 * No es deflate (no hay Huffman), pero tiene su misma limitación: no ve nada más atrás que W bytes.
 */
export function lz77Bytes(data: Uint8Array, W: number): number {
  const n = data.length;
  const head = new Map<number, number[]>();
  const offBits = Math.max(1, Math.ceil(log2(W)));
  let bits = 0;
  let i = 0;
  const key = (j: number) => (data[j] << 16) | (data[j + 1] << 8) | data[j + 2];
  const insert = (j: number) => {
    if (j + 2 >= n) return;
    const k = key(j);
    let arr = head.get(k);
    if (!arr) head.set(k, (arr = []));
    arr.push(j);
  };
  while (i < n) {
    let bestLen = 0;
    if (i + 2 < n) {
      const arr = head.get(key(i));
      if (arr) {
        // candidatos dentro de la ventana, del más reciente al más antiguo (como mucho 48)
        for (let a = arr.length - 1, tries = 0; a >= 0 && tries < 48; a--, tries++) {
          const j = arr[a];
          if (i - j > W) break;
          let L = 0;
          while (i + L < n && L < 258 && data[j + L] === data[i + L]) L++;
          if (L > bestLen) bestLen = L;
        }
      }
    }
    if (bestLen >= 3) {
      bits += 1 + offBits + 8;
      for (let t = 0; t < bestLen; t++) insert(i + t);
      i += bestLen;
    } else {
      bits += 9;
      insert(i);
      i++;
    }
  }
  return Math.ceil(bits / 8);
}

/**
 * Compresor guiado por un modelo predictivo: modelo de contexto adaptativo de orden K sobre bytes (Witten-Bell,
 * empieza vacío y aprende sobre la marcha) más un codificador aritmético ideal. Devuelve Σ −log₂ q / 8 + 2 bits.
 */
export function ctxModelBytes(data: Uint8Array, K = 3): number {
  const counts = new Map<number, Map<number, number>>();
  const tot = new Map<number, number>();
  let bits = 0;
  // el contexto de longitud k se codifica como entero con un prefijo de orden para no colisionar
  const ctxKey = (i: number, k: number) => {
    let h = k + 1;
    for (let j = i - k; j < i; j++) h = h * 257 + data[j];
    return h;
  };
  for (let i = 0; i < data.length; i++) {
    const c = data[i];
    let p = 1 / 256;
    const kmax = Math.min(K, i);
    for (let k = 0; k <= kmax; k++) {
      const h = ctxKey(i, k);
      const m = counts.get(h);
      if (!m) break;
      const C = tot.get(h)!;
      p = ((m.get(c) ?? 0) + m.size * p) / (C + m.size);
    }
    bits -= log2(p);
    for (let k = 0; k <= kmax; k++) {
      const h = ctxKey(i, k);
      let m = counts.get(h);
      if (!m) counts.set(h, (m = new Map()));
      m.set(c, (m.get(c) ?? 0) + 1);
      tot.set(h, (tot.get(h) ?? 0) + 1);
    }
  }
  return (bits + 2) / 8;
}

/** NCD(x, y) = (C(xy) − min(C(x), C(y))) / max(C(x), C(y)). */
export const ncd = (cx: number, cy: number, cxy: number) => (cxy - Math.min(cx, cy)) / Math.max(cx, cy);

export interface DendroNode {
  id: number;
  left?: DendroNode;
  right?: DendroNode;
  height: number;
  members: number[];
}

/** Agrupamiento jerárquico aglomerativo con enlace medio (UPGMA) sobre una matriz de distancias simétrica. */
export function upgma(D: number[][]): DendroNode {
  let clusters: DendroNode[] = D.map((_, i) => ({ id: i, height: 0, members: [i] }));
  let next = D.length;
  const dist = (a: DendroNode, b: DendroNode) => {
    let s = 0;
    for (const i of a.members) for (const j of b.members) s += D[i][j];
    return s / (a.members.length * b.members.length);
  };
  while (clusters.length > 1) {
    let best = [0, 1];
    let bd = Infinity;
    for (let a = 0; a < clusters.length; a++)
      for (let b = a + 1; b < clusters.length; b++) {
        const d = dist(clusters[a], clusters[b]);
        if (d < bd - 1e-12) {
          bd = d;
          best = [a, b];
        }
      }
    const [a, b] = best;
    const node: DendroNode = { id: next++, left: clusters[a], right: clusters[b], height: bd, members: [...clusters[a].members, ...clusters[b].members] };
    clusters = clusters.filter((_, k) => k !== a && k !== b);
    clusters.push(node);
  }
  return clusters[0];
}

/** Orden de las hojas de un dendrograma (recorrido en profundidad). */
export function leafOrder(n: DendroNode): number[] {
  return n.left && n.right ? [...leafOrder(n.left), ...leafOrder(n.right)] : [n.id];
}
