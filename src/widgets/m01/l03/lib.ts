// Utilidades de los interactivos de m01-l03 (conjuntos, funciones y cardinalidad).

/* ------------------------------------------------------------------ */
/* Geometría de los diagramas de Venn                                  */
/* ------------------------------------------------------------------ */

/** Elipse en coordenadas de SVG (y hacia abajo); rot en grados. */
export interface Ell {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
}

export const VENN_W = 300;
export const VENN_H = 230;

/** Tres círculos (calculados con Python para llenar el lienzo con margen). */
export const VENN3: Ell[] = [
  { cx: 109.6, cy: 81.33, rx: 67.33, ry: 67.33, rot: 0 },
  { cx: 190.4, cy: 81.33, rx: 67.33, ry: 67.33, rot: 0 },
  { cx: 150, cy: 148.67, rx: 67.33, ry: 67.33, rot: 0 },
];

/** Cuatro elipses congruentes: con círculos no hay diagrama de Venn de 4 conjuntos, con elipses sí (las 16 regiones existen). */
export const VENN4: Ell[] = [
  { cx: 107.88, cy: 129.33, rx: 103.15, ry: 64.47, rot: -140 },
  { cx: 136.53, cy: 100.67, rx: 103.15, ry: 64.47, rot: -140 },
  { cx: 163.47, cy: 100.67, rx: 103.15, ry: 64.47, rot: -40 },
  { cx: 192.12, cy: 129.33, rx: 103.15, ry: 64.47, rot: -40 },
];

/** Punto más alejado del borde dentro de cada región (código = bits de pertenencia, bit i = conjunto i). */
export const REGION_PT3: [number, number][] = [
  [40, 198], [86, 64], [214, 64], [150, 60], [150, 178], [112, 126], [188, 126], [150, 103],
];
export const REGION_PT4: [number, number][] = [
  [34, 196], [53, 134], [111, 37], [72, 71], [189, 37], [93, 161], [150, 55], [116, 86],
  [247, 134], [150, 196], [207, 161], [188, 173], [228, 71], [112, 173], [184, 86], [150, 139],
];

/** Posición de la letra de cada conjunto. */
export const SET_LABEL3: [number, number][] = [[52, 24], [248, 24], [92, 214]];
export const SET_LABEL4: [number, number][] = [[20, 56], [50, 26], [250, 26], [280, 56]];

export const SET_NAMES = ['A', 'B', 'C', 'D'];

export function insideEll(x: number, y: number, e: Ell): boolean {
  const t = (e.rot * Math.PI) / 180;
  const dx = x - e.cx;
  const dy = y - e.cy;
  const u = dx * Math.cos(t) + dy * Math.sin(t);
  const v = -dx * Math.sin(t) + dy * Math.cos(t);
  return (u / e.rx) ** 2 + (v / e.ry) ** 2 < 1;
}

/** Código de la región que contiene el punto (bit i encendido si está dentro del conjunto i). */
export function regionAt(x: number, y: number, ells: Ell[]): number {
  return ells.reduce((code, e, i) => (insideEll(x, y, e) ? code | (1 << i) : code), 0);
}

/* ------------------------------------------------------------------ */
/* Expresiones de conjuntos: análisis sintáctico y evaluación          */
/* ------------------------------------------------------------------ */

export type BinOp = 'or' | 'and' | 'diff' | 'xor';
export type Ast =
  | { k: 'var'; i: number }
  | { k: 'U' }
  | { k: 'empty' }
  | { k: 'not'; a: Ast }
  | { k: 'bin'; op: BinOp; a: Ast; b: Ast };

export type ParseResult = { ok: true; ast: Ast } | { ok: false; error: string; pos: number };

type Tok = { t: 'var'; i: number; pos: number } | { t: 'U' | 'empty' | '(' | ')' | 'comp' | 'pre' | 'U?' | 'n?'; pos: number } | { t: 'op'; op: BinOp; pos: number };

const OPS: Record<string, BinOp> = {
  '∪': 'or', '|': 'or', '+': 'or', u: 'or',
  '∩': 'and', '&': 'and', '*': 'and',
  '∖': 'diff', '\\': 'diff', '-': 'diff', '−': 'diff',
  '△': 'xor', 'Δ': 'xor', '⊕': 'xor', '^': 'xor',
};

function tokenize(s: string, nSets: number): { toks: Tok[] } | { error: string; pos: number } {
  const toks: Tok[] = [];
  for (let p = 0; p < s.length; p++) {
    const c = s[p];
    if (/\s/.test(c)) continue;
    if (c === '^' && (s[p + 1] === 'c' || s[p + 1] === 'C')) {
      toks.push({ t: 'comp', pos: p });
      p++;
      continue;
    }
    const idx = SET_NAMES.indexOf(c.toUpperCase());
    if (idx >= 0 && c !== 'U' && !(c === 'c' && toks.length && isOperandEnd(toks[toks.length - 1]))) {
      if (idx >= nSets) return { error: `«${c.toUpperCase()}» no existe con ${nSets} conjuntos`, pos: p };
      toks.push({ t: 'var', i: idx, pos: p });
      continue;
    }
    if (c === 'U') { toks.push({ t: 'U?', pos: p }); continue; }
    if (c === 'n') { toks.push({ t: 'n?', pos: p }); continue; }
    if (c === '∅' || c === 'Ø' || c === '0') { toks.push({ t: 'empty', pos: p }); continue; }
    if (c === 'Ω' || c === '1') { toks.push({ t: 'U', pos: p }); continue; }
    if (c === '(' || c === ')') { toks.push({ t: c, pos: p }); continue; }
    if (c === "'" || c === 'ᶜ' || c === '’' || c === '′' || c === 'c') { toks.push({ t: 'comp', pos: p }); continue; }
    if (c === '~' || c === '¬' || c === '!') { toks.push({ t: 'pre', pos: p }); continue; }
    if (OPS[c]) { toks.push({ t: 'op', op: OPS[c], pos: p }); continue; }
    return { error: `símbolo desconocido «${c}»`, pos: p };
  }
  // «U» y «n»: operador si siguen a un operando, universo (U) si no
  for (let k = 0; k < toks.length; k++) {
    const tk = toks[k];
    if (tk.t === 'U?' || tk.t === 'n?') {
      const prevOperand = k > 0 && isOperandEnd(toks[k - 1]);
      if (prevOperand) toks[k] = { t: 'op', op: tk.t === 'U?' ? 'or' : 'and', pos: tk.pos };
      else if (tk.t === 'U?') toks[k] = { t: 'U', pos: tk.pos };
      else return { error: '«n» solo vale como intersección entre dos conjuntos', pos: tk.pos };
    }
  }
  return { toks };
}

function isOperandEnd(t: Tok) {
  return t.t === 'var' || t.t === 'U' || t.t === 'empty' || t.t === ')' || t.t === 'comp';
}

export function parseExpr(src: string, nSets: number): ParseResult {
  const tk = tokenize(src, nSets);
  if ('error' in tk) return { ok: false, error: tk.error, pos: tk.pos };
  const toks = tk.toks;
  if (!toks.length) return { ok: false, error: 'expresión vacía', pos: 0 };
  let p = 0;
  const end = src.length;
  const fail = (error: string, pos = toks[p]?.pos ?? end): never => {
    throw { error, pos };
  };
  // expr := term (('∪' | '∖' | '△') term)*
  const expr = (): Ast => {
    let a = term();
    for (;;) {
      const t = toks[p];
      if (t && t.t === 'op' && t.op !== 'and') {
        p++;
        a = { k: 'bin', op: t.op, a, b: term() };
      } else return a;
    }
  };
  // term := factor ('∩' factor)*
  const term = (): Ast => {
    let a = factor();
    for (;;) {
      const t = toks[p];
      if (t && t.t === 'op' && t.op === 'and') {
        p++;
        a = { k: 'bin', op: 'and', a, b: factor() };
      } else return a;
    }
  };
  const factor = (): Ast => {
    const t = toks[p];
    if (!t) return fail('falta un operando al final');
    if (t.t === 'pre') {
      p++;
      return { k: 'not', a: factor() };
    }
    let a: Ast;
    if (t.t === 'var') { p++; a = { k: 'var', i: t.i }; }
    else if (t.t === 'U') { p++; a = { k: 'U' }; }
    else if (t.t === 'empty') { p++; a = { k: 'empty' }; }
    else if (t.t === '(') {
      p++;
      a = expr();
      if (!toks[p] || toks[p].t !== ')') fail('falta cerrar un paréntesis');
      p++;
    } else return fail(t.t === ')' ? 'paréntesis de cierre sin abrir' : 'falta un operando');
    while (toks[p] && toks[p].t === 'comp') {
      p++;
      a = { k: 'not', a };
    }
    return a;
  };
  try {
    const ast = expr();
    if (p < toks.length) {
      const t = toks[p];
      return { ok: false, error: t.t === ')' ? 'paréntesis de cierre sin abrir' : 'falta un operador entre dos operandos', pos: t.pos };
    }
    return { ok: true, ast };
  } catch (e) {
    const err = e as { error: string; pos: number };
    return { ok: false, error: err.error, pos: err.pos };
  }
}

/** ¿Pertenece a la expresión un punto de la región `code`? */
export function evalAst(a: Ast, code: number): boolean {
  switch (a.k) {
    case 'var': return ((code >> a.i) & 1) === 1;
    case 'U': return true;
    case 'empty': return false;
    case 'not': return !evalAst(a.a, code);
    case 'bin': {
      const x = evalAst(a.a, code);
      const y = evalAst(a.b, code);
      return a.op === 'or' ? x || y : a.op === 'and' ? x && y : a.op === 'diff' ? x && !y : x !== y;
    }
  }
}

const TEX_OP: Record<BinOp, string> = { or: '\\cup', and: '\\cap', diff: '\\setminus', xor: '\\triangle' };
const LOGIC_OP: Record<BinOp, string> = { or: '\\lor', and: '\\land', diff: '\\land \\lnot', xor: '\\oplus' };

/** LaTeX con todos los paréntesis que evitan ambigüedad (solo se omiten en ∪∪, ∩∩, △△). */
export function astTex(a: Ast, logic = false): string {
  const wrap = (child: Ast, parent: BinOp) => {
    const s = astTex(child, logic);
    if (child.k === 'bin' && (child.op !== parent || parent === 'diff')) return `(${s})`;
    if (logic && child.k === 'bin') return `(${s})`;
    return s;
  };
  switch (a.k) {
    case 'var': return logic ? `x \\in ${SET_NAMES[a.i]}` : SET_NAMES[a.i];
    case 'U': return logic ? '\\top' : 'U';
    case 'empty': return logic ? '\\bot' : '\\varnothing';
    case 'not': {
      if (logic) {
        const s = astTex(a.a, true);
        return a.a.k === 'var' ? `x \\notin ${SET_NAMES[a.a.i]}` : `\\lnot ${a.a.k === 'bin' ? `(${s})` : s}`;
      }
      const s = astTex(a.a);
      return a.a.k === 'var' || a.a.k === 'U' || a.a.k === 'empty' ? `${s}^{c}` : `(${s})^{c}`;
    }
    case 'bin': {
      if (logic && a.op === 'diff') {
        const right = a.b.k === 'var' ? `x \\notin ${SET_NAMES[a.b.i]}` : `\\lnot (${astTex(a.b, true)})`;
        return `${wrap(a.a, a.op)} \\land ${right}`;
      }
      return `${wrap(a.a, a.op)} ${logic ? LOGIC_OP[a.op] : TEX_OP[a.op]} ${wrap(a.b, a.op)}`;
    }
  }
}

/** Orden de las columnas de la tabla de verdad: A es el bit más significativo de la fila. */
export function rowToCode(row: number, n: number): number {
  let code = 0;
  for (let i = 0; i < n; i++) if ((row >> (n - 1 - i)) & 1) code |= 1 << i;
  return code;
}

/** «x ∈ A, x ∉ B, x ∈ C» para la región `code`. */
export function regionTex(code: number, n: number): string {
  return Array.from({ length: n }, (_, i) => `x ${(code >> i) & 1 ? '\\in' : '\\notin'} ${SET_NAMES[i]}`).join(',\\ ');
}

/* ------------------------------------------------------------------ */
/* Funciones entre conjuntos finitos                                   */
/* ------------------------------------------------------------------ */

export const X_NAMES = ['a', 'b', 'c', 'd', 'e'];
export const Y_NAMES = ['1', '2', '3', '4', '5'];
export const Z_NAMES = ['p', 'q', 'r', 's'];

export interface FnInfo {
  inj: boolean;
  surj: boolean;
  /** imágenes con más de una preimagen: [y, [x...]] */
  collisions: [number, number[]][];
  /** elementos del codominio sin preimagen */
  missing: number[];
  image: number[];
}

export function analyze(f: number[], ny: number): FnInfo {
  const pre: number[][] = Array.from({ length: ny }, () => []);
  f.forEach((y, x) => pre[y].push(x));
  const collisions = pre.map((xs, y) => [y, xs] as [number, number[]]).filter(([, xs]) => xs.length > 1);
  const missing = pre.map((xs, y) => (xs.length === 0 ? y : -1)).filter((y) => y >= 0);
  return { inj: collisions.length === 0, surj: missing.length === 0, collisions, missing, image: pre.map((xs, y) => (xs.length ? y : -1)).filter((y) => y >= 0) };
}

export const compose = (g: number[], f: number[]) => f.map((y) => g[y]);

export const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
export const binom = (n: number, k: number) => (k < 0 || k > n ? 0 : factorial(n) / (factorial(k) * factorial(n - k)));
/** número de funciones, inyecciones y sobreyecciones de un conjunto de m elementos en uno de n */
export const countAll = (m: number, n: number) => n ** m;
export const countInj = (m: number, n: number) => (m > n ? 0 : factorial(n) / factorial(n - m));
export function countSurj(m: number, n: number) {
  let s = 0;
  for (let k = 0; k <= n; k++) s += (-1) ** k * binom(n, k) * (n - k) ** m;
  return s;
}

/** Todas las funciones de un conjunto de m elementos en uno de n (como arrays de imágenes). */
export function allFunctions(m: number, n: number): number[][] {
  const out: number[][] = [];
  const total = n ** m;
  for (let c = 0; c < total; c++) {
    const f: number[] = [];
    let r = c;
    for (let i = 0; i < m; i++) {
      f.push(r % n);
      r = Math.floor(r / n);
    }
    out.push(f);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Emparejamiento de Cantor con enteros exactos (BigInt)               */
/* ------------------------------------------------------------------ */

export const tri = (w: number) => (w * (w + 1)) / 2;
export const pair = (x: number, y: number) => tri(x + y) + y;

export const pairB = (x: bigint, y: bigint) => ((x + y) * (x + y + 1n)) / 2n + y;

/**
 * Raíz cuadrada entera exacta: el mayor r con r² ≤ n (Newton con enteros).
 * Se parte de 2^⌈b/2⌉ ≥ √n (b = número de bits de n): desde arriba, la iteración de Newton entera decrece
 * estrictamente hasta ⌊√n⌋ y se detiene ahí. Partir de Math.sqrt no sirve: con números grandes la estimación en coma
 * flotante puede quedar muy por debajo de la raíz, Newton se para enseguida y habría que subir de uno en uno.
 */
export function isqrtB(n: bigint): bigint {
  if (n < 0n) throw new RangeError('isqrtB: n negativo');
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const y = (x + n / x) / 2n;
    if (y >= x) return x;
    x = y;
  }
}

export function unpairB(n: bigint): { w: bigint; t: bigint; x: bigint; y: bigint } {
  const w = (isqrtB(8n * n + 1n) - 1n) / 2n;
  const t = (w * (w + 1n)) / 2n;
  const y = n - t;
  return { w, t, x: w - y, y };
}

/** La versión ingenua con coma flotante, como `int((math.sqrt(8*n + 1) - 1) // 2)` en Python. */
export function unpairFloat(n: bigint): { w: bigint; x: bigint; y: bigint } {
  const w = BigInt(Math.floor((Math.sqrt(Number(8n * n + 1n)) - 1) / 2));
  const t = (w * (w + 1n)) / 2n;
  const y = n - t;
  return { w, x: w - y, y };
}

export const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Separa los miles con un espacio fino para leer números grandes. */
export function groupDigits(s: string): string {
  const neg = s.startsWith('-');
  const d = neg ? s.slice(1) : s;
  const g = d.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (neg ? '−' : '') + g;
}

/* ------------------------------------------------------------------ */
/* Sucesiones binarias y enumeraciones (argumento diagonal)            */
/* ------------------------------------------------------------------ */

export type Seq = (i: number) => number;

/** Hash entero determinista de (semilla, n, i) a un bit. */
export function hashBit(seed: number, n: number, i: number): number {
  let h = (seed * 0x9e3779b1) ^ (n * 0x85ebca6b) ^ (i * 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 7) & 1;
}

const isPrime = (n: number) => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
};
/** bits de la parte fraccionaria de π: 0.001001000011111101101010100010001000010110100011... */
const PI_BITS = '0010010000111111011010101000100010000101101000110000100011010011';

export interface NamedSeq {
  f: Seq;
  name: string;
  /** descripción como conjunto {i : s(i) = 1} */
  set: string;
}

export const MIX: NamedSeq[] = [
  { f: () => 0, name: 'todo ceros', set: '\\varnothing' },
  { f: (i) => (i % 2 === 0 ? 1 : 0), name: 'alterna 1, 0', set: '\\{0, 2, 4, 6, \\dots\\}' },
  { f: (i) => (isPrime(i) ? 1 : 0), name: '1 en los primos', set: '\\{2, 3, 5, 7, 11, \\dots\\}' },
  { f: () => 1, name: 'todo unos', set: '\\N' },
  { f: (i) => (i > 0 && (i & (i - 1)) === 0 ? 1 : 0), name: '1 en las potencias de 2', set: '\\{1, 2, 4, 8, \\dots\\}' },
  { f: (i) => (Math.round(Math.sqrt(i)) ** 2 === i ? 1 : 0), name: '1 en los cuadrados', set: '\\{0, 1, 4, 9, \\dots\\}' },
  { f: (i) => (i % 3 === 0 ? 1 : 0), name: '1 en los múltiplos de 3', set: '\\{0, 3, 6, 9, \\dots\\}' },
  { f: (i) => Number(PI_BITS[i % PI_BITS.length]), name: 'bits de π', set: '\\{2, 5, 10, 11, \\dots\\}' },
];

export type EnumKind = 'mix' | 'random' | 'finite';

/** n-ésima sucesión de la enumeración base (definida para todo n). */
export function baseRow(kind: EnumKind, n: number): NamedSeq {
  if (kind === 'mix' && n < MIX.length) return MIX[n];
  if (kind === 'finite') {
    const bits: number[] = [];
    for (let i = 0; i < 31; i++) if ((n >> i) & 1) bits.push(i);
    return {
      f: (i) => (i < 31 ? (n >> i) & 1 : 0),
      name: `${n} en binario, al revés`,
      set: bits.length ? `\\{${bits.join(', ')}\\}` : '\\varnothing',
    };
  }
  const seed = kind === 'mix' ? 11 : 5;
  return { f: (i) => hashBit(seed, n, i), name: 'pseudoaleatoria', set: '\\{\\dots\\}' };
}

/** Operación sobre la lista: insertar la diagonal de la lista anterior o cambiar un bit. */
export type ListOp = { k: 'insert'; at: number } | { k: 'flip'; n: number; i: number };

export interface ListState {
  row: (n: number) => NamedSeq;
}

/** Lista efectiva tras aplicar las operaciones en orden; la diagonal insertada es la de la lista de ese momento. */
export function buildList(kind: EnumKind, ops: ListOp[]): ListState {
  let row = (n: number) => baseRow(kind, n);
  let patch = 0;
  for (const op of ops) {
    const prev = row;
    if (op.k === 'insert') {
      patch++;
      const d: NamedSeq = { f: (i) => 1 - prev(i).f(i), name: `diagonal insertada (parche ${patch})`, set: `D_{${patch}}` };
      row = (n) => (n < op.at ? prev(n) : n === op.at ? d : prev(n - 1));
    } else {
      row = (n) => {
        const r = prev(n);
        if (n !== op.n) return r;
        return { f: (i) => (i === op.i ? 1 - r.f(i) : r.f(i)), name: `${r.name} (editada)`, set: r.set === '\\{\\dots\\}' ? r.set : '\\text{editado}' };
      };
    }
  }
  return { row };
}
