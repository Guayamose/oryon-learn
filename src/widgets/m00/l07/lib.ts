// Utilidades de los interactivos de m00-l07 (einsum, orden de contracción y einops).
// Sin dependencias del DOM salvo el hook de anchura, para poder probar la lógica con Node.
import { useEffect, useRef, useState, type CSSProperties } from 'react';

/* ------------------------------------------------------------------ */
/* Generales                                                           */
/* ------------------------------------------------------------------ */

export const r2 = (x: number) => Math.round(x * 100) / 100;
export const prod = (a: number[]) => a.reduce((p, x) => p * x, 1);
export const clampN = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Índice plano row-major a multi-índice. */
export function unravel(flat: number, shape: number[]): number[] {
  const out = new Array(shape.length).fill(0);
  for (let d = shape.length - 1; d >= 0; d--) {
    out[d] = flat % shape[d];
    flat = Math.floor(flat / shape[d]);
  }
  return out;
}

/** Multi-índice a índice plano row-major. */
export function ravel(idx: number[], shape: number[]): number {
  let f = 0;
  for (let d = 0; d < shape.length; d++) f = f * shape[d] + idx[d];
  return f;
}

/** Signo menos tipográfico. */
export const minus = (s: string | number) => String(s).replace(/-/g, '−');

/** Entero con separador de miles fino: 2 202 000. */
export function fmtInt(n: number): string {
  const s = Math.round(n).toString();
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
/** Número grande en notación científica compacta: 2.2·10⁶ (exacto por debajo de 10⁵). */
export function fmtBig(n: number): string {
  if (n < 1e5) return fmtInt(n);
  const e = Math.floor(Math.log10(n));
  const m = n / 10 ** e;
  const ms = m.toPrecision(3).replace(/\.?0+$/, '');
  return `${ms}·10${String(e)
    .split('')
    .map((c) => SUP[c])
    .join('')}`;
}

/** Forma como tupla de Python: (2, 3, 4), (5,) o (). */
export const shapeStr = (s: number[]) => (s.length === 1 ? `(${s[0]},)` : `(${s.join(', ')})`);

export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 600) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.round(el.getBoundingClientRect().width) || initial);
    const ro = new ResizeObserver((e) => {
      const w = Math.round(e[0].contentRect.width);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [initial]);
  return [ref, width] as const;
}

export const inputStyle: CSSProperties = {
  width: '100%',
  minWidth: 0,
  height: '2.1rem',
  padding: '0 0.6rem',
  // sin var() dentro de propiedades abreviadas (border, background...): el navegador las descompone en
  // longhands vacías y React avisa de una falsa diferencia de hidratación
  borderRadius: 8,
  borderWidth: 1,
  borderStyle: 'solid',
  backgroundColor: 'var(--surface)',
  color: 'var(--ink)',
  fontFamily: 'var(--font-mono)',
  fontSize: '0.88rem',
  fontVariantLigatures: 'none',
  boxSizing: 'border-box',
};

/** Color de borde con longhands (ver el comentario de inputStyle). */
export const borderColorOf = (c: string): CSSProperties => ({ borderTopColor: c, borderRightColor: c, borderBottomColor: c, borderLeftColor: c });

export const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: '0.75rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  marginBottom: 4,
};

/** Generador pseudoaleatorio determinista (mulberry32). */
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

/* ------------------------------------------------------------------ */
/* einsum: análisis de la cadena y bucles                              */
/* ------------------------------------------------------------------ */

export type EinsumSpec =
  | { ok: true; terms: string[]; out: string; implicit: boolean; letters: string[]; free: string[]; summed: string[]; explicitStr: string }
  | { ok: false; msg: string };

/**
 * Analiza una cadena einsum con la semántica de NumPy (sin «...»).
 * Modo implícito: la salida son las letras que aparecen exactamente una vez, en orden alfabético (código ASCII).
 */
export function parseEinsum(raw: string, maxOps = 3, maxRank = 3, maxOutRank = 4): EinsumSpec {
  const s = raw.replace(/\s+/g, '');
  if (!s) return { ok: false, msg: 'Escribe una cadena, por ejemplo `ij,jk->ik`.' };
  if (s.includes('.')) return { ok: false, msg: 'Este visor no admite `...`: escribe una letra por eje.' };
  const parts = s.split('->');
  if (parts.length > 2) return { ok: false, msg: 'Solo puede haber una flecha `->`.' };
  const lhs = parts[0];
  if (/[^a-zA-Z,]/.test(lhs)) return { ok: false, msg: 'A la izquierda de la flecha solo puede haber letras y comas.' };
  const terms = lhs.split(',');
  if (terms.some((t) => t.length === 0)) return { ok: false, msg: 'Hay un operando sin índices (dos comas seguidas o una coma al final).' };
  if (terms.length > maxOps) return { ok: false, msg: `Este visor anima hasta ${maxOps} operandos.` };
  if (terms.some((t) => t.length > maxRank)) return { ok: false, msg: `Este visor dibuja operandos de hasta ${maxRank} ejes.` };
  const letters: string[] = [];
  const count: Record<string, number> = {};
  for (const t of terms)
    for (const c of t) {
      if (!(c in count)) letters.push(c);
      count[c] = (count[c] ?? 0) + 1;
    }
  let out: string;
  const implicit = parts.length === 1;
  if (implicit) {
    out = letters
      .filter((c) => count[c] === 1)
      .sort((a, b) => a.charCodeAt(0) - b.charCodeAt(0))
      .join('');
  } else {
    out = parts[1];
    if (/[^a-zA-Z]/.test(out)) return { ok: false, msg: 'A la derecha de la flecha solo puede haber letras.' };
    for (const c of out) if (!(c in count)) return { ok: false, msg: `La letra \`${c}\` de la salida no aparece en ningún operando: no hay de dónde sacar su tamaño.` };
    const seen = new Set<string>();
    for (const c of out) {
      if (seen.has(c)) return { ok: false, msg: `La letra \`${c}\` aparece dos veces en la salida (NumPy lo prohíbe).` };
      seen.add(c);
    }
  }
  if (out.length > maxOutRank) return { ok: false, msg: `Este visor dibuja salidas de hasta ${maxOutRank} ejes.` };
  const free = out.split('');
  const summed = letters.filter((c) => !out.includes(c));
  return { ok: true, terms, out, implicit, letters, free, summed, explicitStr: `${terms.join(',')}->${out}` };
}

/** Renombra las letras por orden de aparición (a, b, c...) para reconocer operaciones conocidas. */
export function canonical(terms: string[], out: string): string {
  const map: Record<string, string> = {};
  let k = 0;
  const ren = (c: string) => (map[c] ??= String.fromCharCode(97 + k++));
  const t = terms.map((x) => x.split('').map(ren).join(''));
  const o = out
    .split('')
    .map((c) => map[c] ?? c)
    .join('');
  return `${t.join(',')}->${o}`;
}

/** Operaciones conocidas, con letras canónicas. */
export const KNOWN: Record<string, string> = {
  'aa->': 'traza: `np.trace(A)`',
  'aa->a': 'diagonal: `np.diag(A)` (una vista)',
  'ab->ba': 'traspuesta: `A.T`',
  'ab->ab': 'identidad: una vista de `A`',
  'ab->': 'suma total: `A.sum()`',
  'ab->a': 'suma de cada fila: `A.sum(axis=1)`',
  'ab->b': 'suma de cada columna: `A.sum(axis=0)`',
  'a->': 'suma: `x.sum()`',
  'a,a->': 'producto escalar: `x @ y`',
  'a,b->ab': 'producto exterior: `np.outer(x, y)`',
  'a,b->ba': 'producto exterior traspuesto: `np.outer(y, x)`',
  'a,a->a': 'producto elemento a elemento: `x * y`',
  'ab,b->a': 'matriz por vector: `A @ x`',
  'a,ab->b': 'vector por matriz: `x @ A`',
  'ab,bc->ac': 'producto de matrices: `A @ B`',
  'ab,bc->ca': 'la traspuesta del producto: `(A @ B).T`',
  'ab,cb->ac': '`A @ B.T`',
  'ab,ac->bc': '`A.T @ B`',
  'ab,ba->': 'traza del producto: `np.trace(A @ B)`',
  'ab,ab->': 'producto interno de Frobenius: `(A * B).sum()`',
  'ab,ab->ab': 'producto de Hadamard: `A * B`',
  'ab,ab->a': 'productos escalares fila a fila: `(A * B).sum(1)`',
  'a,ab,b->': 'forma bilineal: `x @ A @ y`',
  'ab,bc,cd->ad': 'cadena de tres matrices: `A @ B @ C`',
  'ab,bc,c->a': '`A @ B @ x`',
  'abc,acd->abd': 'producto de matrices por lotes: `A @ B`',
  'abc,adc->abd': '`A @ B.transpose(0, 2, 1)` por lotes',
  'abc,abd->acd': '`A.transpose(0, 2, 1) @ B` por lotes',
  'abb->a': 'traza por lotes',
  'abb->ab': 'diagonal por lotes',
  'abc->acb': 'traspuesta por lotes: `A.transpose(0, 2, 1)`',
  'abc->ab': 'suma del último eje: `A.sum(-1)`',
  'ab,bc->abc': 'productos sin sumar: `A[:, :, None] * B[None]`',
  'ab,b,ab->': '$\\sum_{ij} A_{ij}\\,x_j\\,B_{ij}$: tres operandos',
};

/** Nombre de un operando por posición. */
export const OPN = ['A', 'B', 'C'];

/** Valores enteros pequeños y deterministas para un operando de forma dada. */
export function operandValues(shape: number[], seed: number): number[] {
  const r = mulberry(seed * 7919 + 17);
  const pool = [-2, -1, 1, 2, 3, 1, 2, -1];
  return Array.from({ length: prod(shape) }, () => pool[Math.floor(r() * pool.length)]);
}

/* ------------------------------------------------------------------ */
/* Orden de contracción con la semántica de np.einsum_path             */
/* ------------------------------------------------------------------ */

export type Dims = Record<string, number>;
const sizeOf = (idx: Iterable<string>, dims: Dims) => {
  let p = 1;
  for (const c of idx) p *= dims[c];
  return p;
};
const union = (sets: Set<string>[]) => {
  const u = new Set<string>();
  for (const s of sets) for (const c of s) u.add(c);
  return u;
};
const isDisjoint = (a: Set<string>, b: Set<string>) => {
  for (const c of a) if (b.has(c)) return false;
  return true;
};

/** Traducción literal de numpy._core.einsumfunc._find_contraction. */
export function findContraction(positions: number[], inputSets: Set<string>[], outputSet: Set<string>) {
  const idxContract = new Set<string>();
  const idxRemain = new Set(outputSet);
  const remaining: Set<string>[] = [];
  inputSets.forEach((v, i) => {
    if (positions.includes(i)) for (const c of v) idxContract.add(c);
    else {
      remaining.push(v);
      for (const c of v) idxRemain.add(c);
    }
  });
  const newResult = new Set([...idxContract].filter((c) => idxRemain.has(c)));
  const idxRemoved = new Set([...idxContract].filter((c) => !newResult.has(c)));
  remaining.push(newResult);
  return { newResult, remaining, idxRemoved, idxContract };
}

/** numpy._core.einsumfunc._flop_count: tamaño del espacio de índices por (términos − 1, +1 si hay suma). */
export function flopCount(idxContract: Set<string>, inner: boolean, numTerms: number, dims: Dims) {
  let f = Math.max(1, numTerms - 1);
  if (inner) f += 1;
  return sizeOf(idxContract, dims) * f;
}

type Known = { sort: [number, number]; positions: [number, number]; sets: Set<string>[] };

/** Traducción de numpy._core.einsumfunc._greedy_path. */
export function greedyPath(inputSetsIn: Set<string>[], outputSet: Set<string>, dims: Dims, memoryLimit: number): number[][] {
  let inputSets = inputSetsIn.map((s) => new Set(s));
  if (inputSets.length === 1) return [[0]];
  if (inputSets.length === 2) return [[0, 1]];
  const all = findContraction(inputSets.map((_, i) => i), inputSets, outputSet);
  const naiveCost = flopCount(all.idxContract, all.idxRemoved.size > 0, inputSets.length, dims);
  const pairs = (n: number) => {
    const out: [number, number][] = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out.push([i, j]);
    return out;
  };
  let combIter: [number, number][] = pairs(inputSets.length);
  let known: Known[] = [];
  let pathCost = 0;
  const path: number[][] = [];
  const parse = (positions: [number, number]): Known | null => {
    const c = findContraction(positions, inputSets, outputSet);
    const newSize = sizeOf(c.newResult, dims);
    if (newSize > memoryLimit) return null;
    const removed = sizeOf(inputSets[positions[0]], dims) + sizeOf(inputSets[positions[1]], dims) - newSize;
    const cost = flopCount(c.idxContract, c.idxRemoved.size > 0, 2, dims);
    if (pathCost + cost > naiveCost) return null;
    return { sort: [-removed, cost], positions, sets: c.remaining };
  };
  const less = (a: [number, number], b: [number, number]) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const n0 = inputSets.length;
  for (let it = 0; it < n0 - 1; it++) {
    for (const p of combIter) {
      if (isDisjoint(inputSets[p[0]], inputSets[p[1]])) continue;
      const r = parse(p);
      if (r) known.push(r);
    }
    if (known.length === 0) {
      for (const p of pairs(inputSets.length)) {
        const r = parse(p);
        if (r) known.push(r);
      }
      if (known.length === 0) {
        path.push(inputSets.map((_, i) => i));
        break;
      }
    }
    let best = known[0];
    for (const k of known) if (less(k.sort, best.sort)) best = k;
    // _update_other_results
    const [bx, by] = best.positions;
    const mod: Known[] = [];
    for (const k of known) {
      const [x, y] = k.positions;
      if (x === bx || x === by || y === bx || y === by) continue;
      const sets = k.sets.slice();
      sets.splice(by - Number(by > x) - Number(by > y), 1);
      sets.splice(bx - Number(bx > x) - Number(bx > y), 1);
      sets.splice(sets.length - 1, 0, best.sets[best.sets.length - 1]);
      mod.push({ sort: k.sort, positions: [x - Number(x > bx) - Number(x > by), y - Number(y > bx) - Number(y > by)], sets });
    }
    known = mod;
    inputSets = best.sets;
    const np = inputSets.length - 1;
    combIter = Array.from({ length: np }, (_, i) => [i, np] as [number, number]);
    path.push([bx, by]);
    pathCost += best.sort[1];
  }
  return path;
}

/** Traducción de numpy._core.einsumfunc._optimal_path. */
export function optimalPath(inputSets: Set<string>[], outputSet: Set<string>, dims: Dims, memoryLimit: number): number[][] {
  let full: { cost: number; pos: number[][]; rem: Set<string>[] }[] = [{ cost: 0, pos: [], rem: inputSets }];
  const n = inputSets.length;
  for (let it = 0; it < n - 1; it++) {
    const iter: typeof full = [];
    for (const cur of full) {
      const m = n - it;
      for (let i = 0; i < m; i++)
        for (let j = i + 1; j < m; j++) {
          const c = findContraction([i, j], cur.rem, outputSet);
          if (sizeOf(c.newResult, dims) > memoryLimit) continue;
          iter.push({ cost: cur.cost + flopCount(c.idxContract, c.idxRemoved.size > 0, 2, dims), pos: [...cur.pos, [i, j]], rem: c.remaining });
        }
    }
    if (iter.length) full = iter;
    else {
      let best = full[0];
      for (const f of full) if (f.cost < best.cost) best = f;
      return [...best.pos, Array.from({ length: n - it }, (_, i) => i)];
    }
  }
  let best = full[0];
  for (const f of full) if (f.cost < best.cost) best = f;
  return best.pos;
}

/** El camino que devolvería np.einsum_path(..., optimize=kind), con su límite de memoria por defecto. */
export function npEinsumPath(terms: string[], out: string, dims: Dims, kind: 'greedy' | 'optimal') {
  const sets = terms.map((t) => new Set(t));
  const outSet = new Set(out);
  const memoryLimit = Math.max(...[...terms, out].map((t) => sizeOf(t, dims)));
  const allIdx = union(sets);
  if (terms.length <= 2 || allIdx.size === outSet.size) return { path: [terms.map((_, i) => i)], memoryLimit };
  return { path: kind === 'greedy' ? greedyPath(sets, outSet, dims, memoryLimit) : optimalPath(sets, outSet, dims, memoryLimit), memoryLimit };
}

/** Convierte un camino de posiciones (convención de NumPy: el resultado va al final) en un árbol canónico. */
export function pathToTree(path: number[][], labels: string[]): string {
  const nodes = labels.map((l, i) => ({ s: l, min: i }));
  for (const step of path) {
    const ps = [...step].sort((a, b) => b - a);
    const sub = ps.map((p) => nodes.splice(p, 1)[0]).sort((a, b) => a.min - b.min);
    if (sub.length === 1) nodes.push(sub[0]);
    else nodes.push({ s: `(${sub.map((x) => x.s).join('')})`, min: Math.min(...sub.map((x) => x.min)) });
  }
  return stripOuter(nodes[0].s);
}

const stripOuter = (s: string) => (s.startsWith('(') && s.endsWith(')') && matchingParen(s, 0) === s.length - 1 ? s.slice(1, -1) : s);
function matchingParen(s: string, i: number) {
  let d = 0;
  for (let k = i; k < s.length; k++) {
    if (s[k] === '(') d++;
    else if (s[k] === ')') {
      d--;
      if (d === 0) return k;
    }
  }
  return -1;
}

export interface TreeNode {
  label: string; // "(AB)" o "A"
  idx: string; // índices que conserva, en orden de aparición
  size: number; // elementos
  mults: number; // multiplicaciones de esta contracción (0 en las hojas)
  summed: string; // índices que se suman en esta contracción
  children?: [TreeNode, TreeNode];
  leaves: number[];
}

export interface ContractionTree {
  key: string; // árbol canónico, p. ej. "((AB)C)D"
  root: TreeNode;
  mults: number; // total de multiplicaciones
  maxInter: number; // mayor intermedio (elementos), sin contar la salida
  outer: boolean; // contiene algún producto exterior (contracción sin índices comunes)
}

/** Enumera todos los árboles binarios de contracción por parejas (sin repetir árboles). */
export function enumerateTrees(terms: string[], out: string, dims: Dims, labels: string[]): ContractionTree[] {
  const order = [...new Set(terms.join('') + out)];
  const sortIdx = (s: Set<string>) => order.filter((c) => s.has(c)).join('');
  const leaves: TreeNode[] = terms.map((t, i) => ({ label: labels[i], idx: [...new Set(t)].join(''), size: sizeOf(new Set(t), dims), mults: 0, summed: '', leaves: [i] }));
  const result = new Map<string, ContractionTree>();
  const rec = (nodes: TreeNode[]) => {
    if (nodes.length === 1) {
      const root = nodes[0];
      const key = stripOuter(root.label);
      if (result.has(key)) return;
      let mults = 0;
      let maxInter = 0;
      let outer = false;
      const walk = (n: TreeNode, isRoot: boolean) => {
        if (!n.children) return;
        mults += n.mults;
        if (!isRoot) maxInter = Math.max(maxInter, n.size);
        const [a, b] = n.children;
        if (![...a.idx].some((c) => b.idx.includes(c))) outer = true;
        walk(a, false);
        walk(b, false);
      };
      walk(root, true);
      result.set(key, { key, root, mults, maxInter, outer });
      return;
    }
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const rest = nodes.filter((_, k) => k !== i && k !== j);
        const [a, b] = nodes[i].leaves[0] < nodes[j].leaves[0] ? [nodes[i], nodes[j]] : [nodes[j], nodes[i]];
        const contract = new Set(a.idx + b.idx);
        const needed = new Set(out + rest.map((r) => r.idx).join(''));
        const kept = new Set([...contract].filter((c) => needed.has(c)));
        const node: TreeNode = {
          label: `(${a.label}${b.label})`,
          idx: sortIdx(kept),
          size: sizeOf(kept, dims),
          mults: sizeOf(contract, dims),
          summed: sortIdx(new Set([...contract].filter((c) => !kept.has(c)))),
          children: [a, b],
          leaves: [...a.leaves, ...b.leaves].sort((x, y) => x - y),
        };
        rec([...rest, node].sort((x, y) => x.leaves[0] - y.leaves[0]));
      }
  };
  rec(leaves);
  return [...result.values()];
}

/* ------------------------------------------------------------------ */
/* einops.rearrange mínimo                                             */
/* ------------------------------------------------------------------ */

type Entry = string[]; // un eje del patrón: lista de identificadores (agrupados si hay varios); [] es «()» o «1»

function parseSide(side: string): { ok: true; entries: Entry[]; grouped: boolean[] } | { ok: false; msg: string } {
  const entries: Entry[] = [];
  const grouped: boolean[] = [];
  const re = /\s*(\(|\)|[A-Za-z_][A-Za-z0-9_]*|\d+|\.\.\.|\S)/g;
  let m: RegExpExecArray | null;
  let group: string[] | null = null;
  while ((m = re.exec(side))) {
    const t = m[1];
    if (t === '(') {
      if (group) return { ok: false, msg: 'Los paréntesis no se pueden anidar.' };
      group = [];
    } else if (t === ')') {
      if (!group) return { ok: false, msg: 'Hay un `)` sin su `(`.' };
      entries.push(group);
      grouped.push(true);
      group = null;
    } else if (t === '...') return { ok: false, msg: 'Este visor no admite `...` (einops sí: representa cualquier número de ejes).' };
    else if (/^\d+$/.test(t)) {
      if (t !== '1') return { ok: false, msg: `Este visor no admite ejes anónimos como \`${t}\`; usa un nombre y pásalo como tamaño.` };
      if (!group) {
        entries.push([]);
        grouped.push(true);
      }
    } else if (/^[A-Za-z_]/.test(t)) {
      if (group) group.push(t);
      else {
        entries.push([t]);
        grouped.push(false);
      }
    } else return { ok: false, msg: `Carácter no válido en el patrón: \`${t}\`.` };
  }
  if (group) return { ok: false, msg: 'Falta cerrar un paréntesis.' };
  return { ok: true, entries, grouped };
}

export type Rearranged =
  | {
      ok: true;
      inNames: string[]; // ejes elementales de la entrada, en su orden
      decomposed: number[]; // forma tras el primer reshape
      perm: number[]; // permutación de transpose
      outNames: string[]; // ejes elementales de la salida, en su orden
      outEntries: Entry[];
      outShape: number[];
      code: string;
      sizes: Dims;
      srcOf: (flatOut: number) => number;
    }
  | { ok: false; msg: string; where: 'pattern' | 'left' | 'right' | 'sizes' };

/** Parsea «p1=2, p2=2». */
export function parseSizes(s: string): { ok: true; sizes: Dims } | { ok: false; msg: string } {
  const sizes: Dims = {};
  const t = s.trim();
  if (!t) return { ok: true, sizes };
  for (const part of t.split(',')) {
    const m = part.trim().match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(\d+)$/);
    if (!m) return { ok: false, msg: `No entiendo \`${part.trim()}\`: escribe los tamaños como \`p1=2, p2=2\`.` };
    const v = Number(m[2]);
    if (v < 1) return { ok: false, msg: `El tamaño de \`${m[1]}\` debe ser positivo.` };
    sizes[m[1]] = v;
  }
  return { ok: true, sizes };
}

/** rearrange(x, pattern, **sizes) con la semántica de einops (sin «...» ni ejes anónimos salvo 1). */
export function rearrange(pattern: string, inShape: number[], given: Dims): Rearranged {
  const sides = pattern.split('->');
  if (sides.length !== 2) return { ok: false, msg: 'El patrón necesita exactamente una flecha `->`.', where: 'pattern' };
  const L = parseSide(sides[0]);
  if (!L.ok) return { ok: false, msg: L.msg, where: 'left' };
  const R = parseSide(sides[1]);
  if (!R.ok) return { ok: false, msg: R.msg, where: 'right' };
  const lNames = L.entries.flat();
  const rNames = R.entries.flat();
  const dup = (a: string[]) => a.find((x, i) => a.indexOf(x) !== i);
  const dl = dup(lNames);
  if (dl) return { ok: false, msg: `\`${dl}\` aparece dos veces a la izquierda: cada eje tiene un nombre único.`, where: 'left' };
  const dr = dup(rNames);
  if (dr) return { ok: false, msg: `\`${dr}\` aparece dos veces a la derecha: rearrange no copia datos (eso es \`repeat\`).`, where: 'right' };
  const onlyL = lNames.filter((x) => !rNames.includes(x));
  const onlyR = rNames.filter((x) => !lNames.includes(x));
  if (onlyL.length || onlyR.length)
    return {
      ok: false,
      msg: `Identificadores solo a un lado: {${[...onlyL, ...onlyR].join(', ')}}. ${onlyL.length ? 'rearrange no puede hacer desaparecer un eje (para sumarlo o promediarlo está `reduce`).' : 'rearrange no puede inventar un eje (para eso está `repeat`).'}`,
      where: onlyL.length ? 'right' : 'left',
    };
  if (L.entries.length !== inShape.length)
    return { ok: false, msg: `La izquierda describe ${L.entries.length} ejes, pero el tensor tiene ${inShape.length}, con forma ${shapeStr(inShape)}.`, where: 'left' };
  for (const k of Object.keys(given))
    if (!lNames.includes(k)) return { ok: false, msg: `Has dado el tamaño de \`${k}\`, que no aparece en el patrón.`, where: 'sizes' };
  const sizes: Dims = {};
  for (let d = 0; d < L.entries.length; d++) {
    const e = L.entries[d];
    const n = inShape[d];
    if (e.length === 0) {
      if (n !== 1) return { ok: false, msg: `El eje ${d} mide ${n}, pero el patrón dice \`()\` o \`1\` (tamaño 1).`, where: 'left' };
      continue;
    }
    const unknown = e.filter((x) => !(x in given));
    const known = e.filter((x) => x in given);
    const kp = prod(known.map((x) => given[x]));
    if (unknown.length > 1)
      return { ok: false, msg: `En \`(${e.join(' ')})\` hay ${unknown.length} tamaños desconocidos (${unknown.join(', ')}): einops solo puede deducir uno por grupo. Pasa los demás, por ejemplo \`${unknown[1]}=2\`.`, where: 'sizes' };
    if (unknown.length === 1) {
      if (n % kp !== 0) return { ok: false, msg: `El eje ${d} mide ${n} y no se puede partir en \`(${e.join(' ')})\` con ${known.map((x) => `${x}=${given[x]}`).join(', ')}: ${n} no es divisible por ${kp}.`, where: 'sizes' };
      sizes[unknown[0]] = n / kp;
    } else if (kp !== n) return { ok: false, msg: `El eje ${d} mide ${n}, pero \`(${e.join(' ')})\` daría ${kp}.`, where: 'sizes' };
    for (const x of known) sizes[x] = given[x];
  }
  const decomposed = lNames.map((x) => sizes[x]);
  const perm = rNames.map((x) => lNames.indexOf(x));
  const outShape = R.entries.map((e) => prod(e.map((x) => sizes[x])));
  const outElem = rNames.map((x) => sizes[x]);
  const srcOf = (flatOut: number) => {
    const o = unravel(flatOut, outElem);
    const src = new Array(lNames.length).fill(0);
    perm.forEach((p, k) => (src[p] = o[k]));
    return ravel(src, decomposed);
  };
  // código equivalente con reshape y transpose
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  const idPerm = perm.every((p, i) => p === i);
  let code = 'x';
  if (!same(decomposed, inShape)) code += `.reshape(${decomposed.join(', ')})`;
  if (!idPerm) code += `.transpose(${perm.join(', ')})`;
  const transposed = perm.map((p) => decomposed[p]);
  if (!same(outShape, transposed)) code += `.reshape(${outShape.join(', ')})`;
  return { ok: true, inNames: lNames, decomposed, perm, outNames: rNames, outEntries: R.entries, outShape, code, sizes, srcOf };
}
