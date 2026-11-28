/*
  Utilidades compartidas por los interactivos de m02-l19 (tensores, broadcasting y einsum):
  - hooks de montaje y anchura,
  - análisis de cadenas einsum con mensajes de error en lenguaje natural y evaluación con bucles explícitos,
  - reglas de broadcasting,
  - un modelo mínimo de tensor con strides (vistas, reshape, permute, contiguous),
  - coste de contraer redes de tensores por pares (todas las órdenes posibles para pocos tensores).
*/
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

/* ------------------------------------------------------------------ */
/* Hooks y formato                                                     */
/* ------------------------------------------------------------------ */

export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function useElementWidth<T extends HTMLElement>(initial = 600) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => {
      const nw = Math.round(e[0].contentRect.width);
      if (nw > 0) setW(nw);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Entero con separador de miles fino (como en el texto: 2 000 000). */
export function intFmt(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return n < 0 ? `−${s}` : s;
}

/** Número compacto: enteros pequeños tal cual, grandes en notación científica legible (3.2·10⁶). */
export function compact(n: number): string {
  if (n < 1e5) return intFmt(n);
  const e = Math.floor(Math.log10(n));
  const m = n / 10 ** e;
  const sup = String(e)
    .split('')
    .map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])
    .join('');
  return `${m.toFixed(1)}·10${sup}`;
}

export const signed = (x: number) => (x < 0 ? `−${Math.abs(x)}` : String(x));

export const shapeStr = (s: number[]) => (s.length === 1 ? `(${s[0]},)` : `(${s.join(', ')})`);

export const prod = (a: number[]) => a.reduce((p, x) => p * x, 1);

/** Interpreta "2, 3,4" o "(2,3,4)" como forma; null si no es válida. "" o "()" es un escalar. */
export function parseShape(text: string): number[] | null {
  const t = text.replace(/[()[\]\s]/g, '');
  if (t === '') return [];
  const parts = t.split(',').filter((p) => p !== '');
  const out: number[] = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const v = Number(p);
    if (v < 1 || v > 4096) return null;
    out.push(v);
  }
  return out;
}

/** Estilo de campo de texto coherente con el kit (el kit no trae uno). */
export const inputStyle: CSSProperties = {
  width: '100%',
  height: '2rem',
  padding: '0 0.55rem',
  borderRadius: 'var(--r-md)',
  border: '1px solid var(--line-strong)',
  background: 'var(--viz-surface)',
  color: 'var(--ink)',
  fontFamily: 'var(--font-mono)',
  fontSize: '0.85rem',
  fontVariantLigatures: 'none',
  userSelect: 'text',
  WebkitUserSelect: 'text',
  boxSizing: 'border-box',
};

export const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: '0.75rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  marginBottom: 4,
};

/* ------------------------------------------------------------------ */
/* Índices row-major                                                   */
/* ------------------------------------------------------------------ */

export function rowMajorStrides(shape: number[]): number[] {
  const s = new Array(shape.length).fill(1);
  for (let k = shape.length - 2; k >= 0; k--) s[k] = s[k + 1] * shape[k + 1];
  return s;
}

/** Recorre todas las tuplas de índices de una forma en orden por filas (el último índice corre más rápido). */
export function allIndices(shape: number[]): number[][] {
  const n = prod(shape);
  const out: number[][] = [];
  const idx = new Array(shape.length).fill(0);
  for (let c = 0; c < n; c++) {
    out.push(idx.slice());
    for (let k = shape.length - 1; k >= 0; k--) {
      idx[k]++;
      if (idx[k] < shape[k]) break;
      idx[k] = 0;
    }
  }
  return out;
}

export function unravel(flat: number, shape: number[]): number[] {
  const out = new Array(shape.length).fill(0);
  for (let k = shape.length - 1; k >= 0; k--) {
    out[k] = flat % shape[k];
    flat = Math.floor(flat / shape[k]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* einsum                                                              */
/* ------------------------------------------------------------------ */

export interface EinsumOk {
  ok: true;
  inputs: string[];
  output: string;
  implicit: boolean;
  sizes: Record<string, number>;
  /** índices de la salida, en su orden */
  free: string[];
  /** índices que se suman, en orden de aparición */
  summed: string[];
  /** orden del anidamiento de bucles: libres y después sumados */
  loop: string[];
  /** avisos no fatales (broadcasting de ejes de tamaño 1, modo implícito, diagonales) */
  notes: string[];
}
export interface EinsumErr {
  ok: false;
  error: string;
  /** operando (0, 1, ...) o -1 si el error es de la salida o de la cadena */
  where: number;
}
export type EinsumParse = EinsumOk | EinsumErr;

const OPN = ['A', 'B', 'C', 'D', 'E'];
export const operandName = (k: number) => OPN[k] ?? `X${k}`;

/** Analiza una cadena einsum (sin puntos suspensivos) frente a unas formas, como haría np.einsum. */
export function parseEinsum(specRaw: string, shapes: (number[] | null)[], locale: 'es' | 'en' = 'es'): EinsumParse {
  const en = locale === 'en';
  const spec = specRaw.replace(/\s+/g, '');
  if (spec.length === 0) return { ok: false, error: en ? 'Enter a specification, for example ij,jk->ik.' : 'Escribe una cadena, por ejemplo ij,jk->ik.', where: -1 };
  if (spec.includes('.')) return { ok: false, error: en ? 'This visualizer does not support ellipses (...): enter every index.' : 'Este visualizador no admite los puntos suspensivos (...): escribe todos los índices.', where: -1 };
  const arrowCount = spec.split('->').length - 1;
  if (arrowCount > 1) return { ok: false, error: en ? 'The arrow -> can appear only once.' : 'La flecha -> solo puede aparecer una vez.', where: -1 };
  const [lhs, rhsRaw] = spec.split('->');
  const implicit = arrowCount === 0;
  const inputs = lhs.split(',');
  for (let k = 0; k < inputs.length; k++) {
    if (!/^[a-zA-Z]*$/.test(inputs[k])) return { ok: false, error: en ? `Operand ${operandName(k)} (“${inputs[k]}”) contains non-letter characters.` : `El operando ${operandName(k)} («${inputs[k]}») contiene caracteres que no son letras.`, where: k };
  }
  if (inputs.length > 4) return { ok: false, error: en ? 'This visualizer supports at most four operands.' : 'Este visualizador admite como mucho cuatro operandos.', where: -1 };
  if (!implicit && !/^[a-zA-Z]*$/.test(rhsRaw)) return { ok: false, error: en ? `Output “${rhsRaw}” contains non-letter characters.` : `La salida «${rhsRaw}» contiene caracteres que no son letras.`, where: -1 };
  if (shapes.length !== inputs.length)
    return { ok: false, error: en ? `The specification has ${inputs.length} operand(s), but ${shapes.length} shape(s) were provided.` : `La cadena tiene ${inputs.length} operando${inputs.length > 1 ? 's' : ''} y hay ${shapes.length} forma${shapes.length > 1 ? 's' : ''}.`, where: -1 };
  const notes: string[] = [];
  const sizes: Record<string, number> = {};
  const where: Record<string, string> = {};
  const counts: Record<string, number> = {};
  for (let k = 0; k < inputs.length; k++) {
    const sh = shapes[k];
    if (!sh) return { ok: false, error: en ? `The shape of ${operandName(k)} is invalid: enter positive integers separated by commas, for example 2, 3.` : `La forma de ${operandName(k)} no se entiende: escribe enteros positivos separados por comas, por ejemplo 2, 3.`, where: k };
    const term = inputs[k];
    if (term.length !== sh.length) {
      return {
        ok: false,
        error: en ? `${operandName(k)} has ${term.length} index(es) (“${term}”) but shape ${shapeStr(sh)} has ${sh.length} axis/axes: each axis needs exactly one letter.` : `${operandName(k)} tiene ${term.length} índice${term.length === 1 ? '' : 's'} («${term}») pero su forma ${shapeStr(sh)} tiene ${sh.length} eje${sh.length === 1 ? '' : 's'}: cada eje necesita exactamente una letra.`,
        where: k,
      };
    }
    const seenHere: Record<string, number> = {};
    for (let a = 0; a < term.length; a++) {
      const c = term[a];
      counts[c] = (counts[c] ?? 0) + 1;
      if (seenHere[c] !== undefined && sh[seenHere[c]] !== sh[a]) {
        return { ok: false, error: en ? `In ${operandName(k)}, index ${c} appears twice with sizes ${sh[seenHere[c]]} and ${sh[a]}: the two axes must match to take a diagonal.` : `En ${operandName(k)} el índice ${c} aparece dos veces con tamaños ${sh[seenHere[c]]} y ${sh[a]}: para tomar una diagonal los dos ejes deben medir lo mismo.`, where: k };
      }
      if (seenHere[c] !== undefined) notes.push(en ? `In ${operandName(k)}, index ${c} repeats: the diagonal of those two axes is traversed.` : `En ${operandName(k)} el índice ${c} se repite: se recorre la diagonal de esos dos ejes.`);
      seenHere[c] = a;
      const d = sh[a];
      if (sizes[c] === undefined) {
        sizes[c] = d;
        where[c] = operandName(k);
      } else if (sizes[c] !== d) {
        if (sizes[c] === 1 || d === 1) {
          notes.push(en ? `Index ${c} has size ${sizes[c]} in ${where[c]} and ${d} in ${operandName(k)}: NumPy accepts this and broadcasts the size-1 axis.` : `El índice ${c} mide ${sizes[c]} en ${where[c]} y ${d} en ${operandName(k)}: NumPy lo acepta y difunde (broadcasting) el eje de tamaño 1.`);
          sizes[c] = Math.max(sizes[c], d);
        } else {
          return {
            ok: false,
            error: en ? `Index ${c} has size ${sizes[c]} in ${where[c]} and ${d} in ${operandName(k)}. A repeated letter is the same loop variable everywhere it appears, so it must span the same range.` : `El índice ${c} mide ${sizes[c]} en ${where[c]} y ${d} en ${operandName(k)}. Una letra repetida es la misma variable de bucle en todos los sitios donde aparece, así que tiene que recorrer el mismo rango.`,
            where: k,
          };
        }
      }
    }
  }
  let output: string;
  if (implicit) {
    output = Object.keys(counts)
      .filter((c) => counts[c] === 1)
      .sort()
      .join('');
    notes.push(en ? `Without an arrow (implicit mode), the output contains indices appearing once, in alphabetical order: “${output || '(scalar)'}”.` : `Sin flecha (modo implícito) la salida son los índices que aparecen una sola vez, en orden alfabético: «${output || '(escalar)'}».`);
  } else {
    output = rhsRaw;
    const seenOut = new Set<string>();
    for (const c of output) {
      if (seenOut.has(c)) return { ok: false, error: en ? `The output repeats index ${c}: einsum cannot write to an output diagonal (create the matrix and use np.diag or a mask instead).` : `La salida repite el índice ${c}: einsum no puede escribir en una diagonal de la salida (para eso hay que crear la matriz y usar np.diag o una máscara).`, where: -1 };
      seenOut.add(c);
      if (sizes[c] === undefined) return { ok: false, error: en ? `Index ${c} occurs in the output but in no operand, so its range is undefined.` : `El índice ${c} está en la salida pero en ningún operando: no hay de dónde sacar su rango.`, where: -1 };
    }
  }
  const free = output.split('').filter(Boolean);
  const summed: string[] = [];
  for (const t of inputs) for (const c of t) if (!free.includes(c) && !summed.includes(c)) summed.push(c);
  const totalLoop = prod([...free, ...summed].map((c) => sizes[c]));
  if (totalLoop > 1e9) return { ok: false, error: en ? 'The loop would exceed one billion iterations: reduce the shapes.' : 'El bucle tendría más de mil millones de iteraciones: reduce las formas.', where: -1 };
  return { ok: true, inputs, output, implicit, sizes, free, summed, loop: [...free, ...summed], notes };
}

/** Posición plana en un operando para una asignación de índices (con broadcasting de ejes de tamaño 1). */
export function operandFlat(term: string, shape: number[], assign: Record<string, number>): number {
  let f = 0;
  for (let a = 0; a < term.length; a++) {
    const v = shape[a] === 1 ? 0 : assign[term[a]];
    f = f * shape[a] + v;
  }
  return f;
}

/** Evalúa un einsum con bucles explícitos sobre todos los índices (como el intérprete de juguete de la lección). */
export function evalEinsum(p: EinsumOk, shapes: number[][], data: number[][]): number[] {
  const outShape = p.free.map((c) => p.sizes[c]);
  const out = new Array(prod(outShape)).fill(0);
  const loopShape = p.loop.map((c) => p.sizes[c]);
  for (const tuple of allIndices(loopShape)) {
    const assign: Record<string, number> = {};
    p.loop.forEach((c, i) => (assign[c] = tuple[i]));
    let term = 1;
    for (let k = 0; k < p.inputs.length; k++) term *= data[k][operandFlat(p.inputs[k], shapes[k], assign)];
    out[operandFlat(p.output, outShape, assign)] += term;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Broadcasting                                                        */
/* ------------------------------------------------------------------ */

export type AxisVerdict = 'equal' | 'stretchA' | 'stretchB' | 'both1' | 'error';
export interface BroadcastAxis {
  a: number; // tamaño de A en este eje tras rellenar con 1 por la izquierda
  b: number;
  padA: boolean; // eje añadido a A (no existía)
  padB: boolean;
  out: number | null;
  verdict: AxisVerdict;
}

/** Alinea dos formas por la derecha y aplica las reglas de broadcasting eje a eje. */
export function broadcastAxes(A: number[], B: number[]): { axes: BroadcastAxis[]; ok: boolean; shape: number[] | null } {
  const n = Math.max(A.length, B.length);
  const axes: BroadcastAxis[] = [];
  for (let k = 0; k < n; k++) {
    const ia = k - (n - A.length);
    const ib = k - (n - B.length);
    const a = ia >= 0 ? A[ia] : 1;
    const b = ib >= 0 ? B[ib] : 1;
    let verdict: AxisVerdict;
    let out: number | null;
    if (a === b) {
      verdict = a === 1 ? 'both1' : 'equal';
      out = a;
    } else if (a === 1) {
      verdict = 'stretchA';
      out = b;
    } else if (b === 1) {
      verdict = 'stretchB';
      out = a;
    } else {
      verdict = 'error';
      out = null;
    }
    axes.push({ a, b, padA: ia < 0, padB: ib < 0, out, verdict });
  }
  const ok = axes.every((x) => x.verdict !== 'error');
  return { axes, ok, shape: ok ? axes.map((x) => x.out as number) : null };
}

/* ------------------------------------------------------------------ */
/* Tensor con strides: vistas, reshape, permute                        */
/* ------------------------------------------------------------------ */

export interface Strided {
  /** almacenamiento: cada celda guarda el identificador del elemento original */
  storage: number[];
  shape: number[];
  strides: number[];
  /** número de copias que ha habido desde el tensor original (0: comparte memoria con él) */
  copies: number;
}

export const isContiguous = (t: Strided) => {
  const rm = rowMajorStrides(t.shape);
  return t.shape.every((d, k) => d === 1 || t.strides[k] === rm[k]);
};

export const addressOf = (t: Strided, idx: number[]) => idx.reduce((a, i, k) => a + i * t.strides[k], 0);

/** Elementos en orden lógico (por filas) de la vista. */
export const logicalOrder = (t: Strided) => allIndices(t.shape).map((idx) => t.storage[addressOf(t, idx)]);

/**
 * Strides de una vista con la nueva forma si existe sin copiar (el algoritmo de PyTorch, computeStride);
 * null si hace falta copiar.
 */
export function viewStrides(oldShape: number[], oldStrides: number[], newShape: number[]): number[] | null {
  if (prod(oldShape) !== prod(newShape)) return null;
  const newStrides = new Array(newShape.length).fill(0);
  let viewD = newShape.length - 1;
  let chunkBase = oldStrides[oldStrides.length - 1];
  let tensorNumel = 1;
  let viewNumel = 1;
  for (let td = oldShape.length - 1; td >= 0; td--) {
    tensorNumel *= oldShape[td];
    if (td === 0 || (oldShape[td - 1] !== 1 && oldStrides[td - 1] !== tensorNumel * chunkBase)) {
      while (viewD >= 0 && (viewNumel < tensorNumel || newShape[viewD] === 1)) {
        newStrides[viewD] = viewNumel * chunkBase;
        viewNumel *= newShape[viewD];
        viewD--;
      }
      if (viewNumel !== tensorNumel) return null;
      if (td > 0) {
        chunkBase = oldStrides[td - 1];
        tensorNumel = 1;
        viewNumel = 1;
      }
    }
  }
  if (viewD !== -1) return null;
  return newStrides;
}

export function contiguous(t: Strided): Strided {
  if (isContiguous(t)) return t;
  return { storage: logicalOrder(t), shape: t.shape.slice(), strides: rowMajorStrides(t.shape), copies: t.copies + 1 };
}

/** reshape de PyTorch: vista si es posible, copia en orden lógico si no. */
export function reshape(t: Strided, shape: number[]): { t: Strided; copied: boolean } {
  const vs = viewStrides(t.shape, t.strides, shape);
  if (vs) return { t: { storage: t.storage, shape: shape.slice(), strides: vs, copies: t.copies }, copied: false };
  const c = contiguous(t);
  return { t: { storage: c.storage, shape: shape.slice(), strides: rowMajorStrides(shape), copies: c.copies }, copied: true };
}

export function permute(t: Strided, perm: number[]): Strided {
  return { storage: t.storage, shape: perm.map((p) => t.shape[p]), strides: perm.map((p) => t.strides[p]), copies: t.copies };
}

/* ------------------------------------------------------------------ */
/* Redes de tensores: coste de contraer por pares                      */
/* ------------------------------------------------------------------ */

export interface Network {
  terms: string[]; // índices de cada tensor
  output: string;
  sizes: Record<string, number>;
}

/** Índices que conserva el resultado de contraer el grupo `mask` (los que aparecen fuera o en la salida). */
export function keptIndices(net: Network, mask: number): string {
  const inside = new Set<string>();
  const outside = new Set<string>(net.output.split(''));
  net.terms.forEach((t, k) => {
    for (const c of t) ((mask >> k) & 1 ? inside : outside).add(c);
  });
  const order: string[] = [];
  net.terms.forEach((t, k) => {
    if ((mask >> k) & 1) for (const c of t) if (!order.includes(c)) order.push(c);
  });
  // la salida final respeta el orden pedido
  const full = (1 << net.terms.length) - 1;
  if (mask === full) return net.output;
  return order.filter((c) => inside.has(c) && outside.has(c)).join('');
}

/** Multiplicaciones escalares de contraer los grupos m1 y m2: producto de los tamaños de todos los índices implicados. */
export function pairCost(net: Network, m1: number, m2: number): { mults: number; result: string; resultSize: number; touched: string } {
  const a = keptIndices(net, m1);
  const b = keptIndices(net, m2);
  const touched = Array.from(new Set((a + b).split(''))).join('');
  const result = keptIndices(net, m1 | m2);
  const sz = (s: string) => prod(s.split('').map((c) => net.sizes[c]));
  return { mults: sz(touched), result, resultSize: sz(result), touched };
}

export interface ContractionTree {
  /** grupos internos en el orden de una secuencia válida */
  merges: [number, number][];
  key: string;
  mults: number;
  peak: number;
}

/** Enumera todos los árboles de contracción por pares (sin repetir árboles equivalentes). */
export function allTrees(net: Network): ContractionTree[] {
  const n = net.terms.length;
  const seen = new Map<string, ContractionTree>();
  const rec = (groups: number[], merges: [number, number][]) => {
    if (groups.length === 1) {
      const key = merges
        .map(([a, b]) => a | b)
        .sort((x, y) => x - y)
        .join('-');
      if (seen.has(key)) return;
      let mults = 0;
      let peak = 0;
      for (const [a, b] of merges) {
        const c = pairCost(net, a, b);
        mults += c.mults;
        peak = Math.max(peak, c.resultSize);
      }
      seen.set(key, { merges: merges.slice(), key, mults, peak });
      return;
    }
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const rest = groups.filter((_, k) => k !== i && k !== j);
        rec([...rest, groups[i] | groups[j]], [...merges, [groups[i], groups[j]]]);
      }
  };
  rec(
    Array.from({ length: n }, (_, k) => 1 << k),
    [],
  );
  return Array.from(seen.values()).sort((x, y) => x.mults - y.mults || x.peak - y.peak);
}

/** Coste de np.einsum sin optimize: un único anidamiento de bucles sobre todos los índices, n-1 productos por iteración. */
export function naiveCost(net: Network): number {
  const all = Array.from(new Set(net.terms.join('').split('')));
  return prod(all.map((c) => net.sizes[c])) * Math.max(1, net.terms.length - 1);
}

/** Nombre de un grupo de tensores: A, B, AB, ... */
export const groupName = (mask: number, names: string[]) =>
  names.filter((_, k) => (mask >> k) & 1).join('');
