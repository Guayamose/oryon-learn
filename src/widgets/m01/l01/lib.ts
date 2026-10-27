/*
  Utilidades compartidas por los interactivos de m01-l01 (lógica proposicional).
  AST de fórmulas, analizador con precedencia (y una lectura «ingenua» de izquierda a derecha), impresión con
  paréntesis mínimos en Unicode y en LaTeX, evaluación, enumeración de valoraciones, subfórmulas por rutas y
  reglas de reescritura (leyes válidas y reglas tentadoras que no lo son).
*/

export type BinOp = 'and' | 'or' | 'imp' | 'iff';
export type F =
  | { k: 'var'; name: string }
  | { k: 'const'; v: boolean }
  | { k: 'not'; a: F }
  | { k: BinOp; a: F; b: F };

export type Valuation = Record<string, boolean>;

/* ------------------------------------------------------------------ */
/* Constructores                                                       */
/* ------------------------------------------------------------------ */

export const V = (name: string): F => ({ k: 'var', name });
export const TOP: F = { k: 'const', v: true };
export const BOT: F = { k: 'const', v: false };
export const not = (a: F): F => ({ k: 'not', a });
export const and = (a: F, b: F): F => ({ k: 'and', a, b });
export const or = (a: F, b: F): F => ({ k: 'or', a, b });
export const imp = (a: F, b: F): F => ({ k: 'imp', a, b });
export const iff = (a: F, b: F): F => ({ k: 'iff', a, b });

/* ------------------------------------------------------------------ */
/* Analizador                                                          */
/* ------------------------------------------------------------------ */

type Tok = { t: 'id'; v: string; pos: number } | { t: 'op'; v: BinOp | 'not' | '(' | ')' | 'top' | 'bot'; pos: number };

export interface ParseError {
  message: string;
  pos: number;
}

function tokenize(src: string): Tok[] | ParseError {
  const out: Tok[] = [];
  let i = 0;
  const sym: [string, Tok['v']][] = [
    ['<->', 'iff'], ['<=>', 'iff'], ['↔', 'iff'], ['⇔', 'iff'],
    ['->', 'imp'], ['=>', 'imp'], ['→', 'imp'], ['⇒', 'imp'],
    ['/\\', 'and'], ['&&', 'and'], ['&', 'and'], ['∧', 'and'], ['^', 'and'],
    ['\\/', 'or'], ['||', 'or'], ['|', 'or'], ['∨', 'or'],
    ['¬', 'not'], ['~', 'not'], ['!', 'not'], ['-', 'not'],
    ['(', '('], [')', ')'], ['⊤', 'top'], ['⊥', 'bot'],
  ];
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const m = sym.find(([s]) => src.startsWith(s, i));
    if (m) {
      out.push({ t: 'op', v: m[1], pos: i } as Tok);
      i += m[0].length;
      continue;
    }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (id) {
      const w = id[0];
      const low = w.toLowerCase();
      if (low === 'and') out.push({ t: 'op', v: 'and', pos: i });
      else if (low === 'or') out.push({ t: 'op', v: 'or', pos: i });
      else if (low === 'not') out.push({ t: 'op', v: 'not', pos: i });
      else if (low === 'true' || w === 'T') out.push({ t: 'op', v: 'top', pos: i });
      else if (low === 'false' || w === 'F') out.push({ t: 'op', v: 'bot', pos: i });
      else out.push({ t: 'id', v: w, pos: i });
      i += w.length;
      continue;
    }
    if (c === '1' || c === '0') {
      out.push({ t: 'op', v: c === '1' ? 'top' : 'bot', pos: i });
      i++;
      continue;
    }
    return { message: `carácter no reconocido «${c}»`, pos: i };
  }
  return out;
}

/** Precedencia estándar: ¬ > ∧ > ∨ > → > ↔; → y ↔ asocian a la derecha, ∧ y ∨ a la izquierda. */
const PREC: Record<BinOp, number> = { iff: 1, imp: 2, or: 3, and: 4 };
const RIGHT: Record<BinOp, boolean> = { iff: true, imp: true, or: false, and: false };

/**
 * Analiza una fórmula. Con `flat`, todas las conectivas binarias tienen la misma precedencia y se agrupan de
 * izquierda a derecha: la lectura «ingenua» de quien no conoce las convenciones.
 */
export function parse(src: string, flat = false): { ok: true; f: F } | { ok: false; error: ParseError } {
  const toks = tokenize(src);
  if (!Array.isArray(toks)) return { ok: false, error: toks };
  if (toks.length === 0) return { ok: false, error: { message: 'la fórmula está vacía', pos: 0 } };
  let i = 0;
  const peek = () => toks[i];
  const fail = (message: string, pos = peek()?.pos ?? src.length): never => {
    throw { message, pos } as ParseError;
  };
  const atom = (): F => {
    const t = peek();
    if (!t) return fail('falta una fórmula al final');
    if (t.t === 'id') {
      i++;
      return V(t.v);
    }
    if (t.v === 'not') {
      i++;
      return not(atom());
    }
    if (t.v === 'top' || t.v === 'bot') {
      i++;
      return t.v === 'top' ? TOP : BOT;
    }
    if (t.v === '(') {
      i++;
      const e = expr(0);
      if (peek()?.t !== 'op' || peek()?.v !== ')') fail('falta un paréntesis de cierre');
      i++;
      return e;
    }
    return fail(t.v === ')' ? 'paréntesis de cierre sin abrir o fórmula vacía' : 'falta un operando antes de la conectiva');
  };
  const binOf = (t: Tok | undefined): BinOp | null => (t && t.t === 'op' && (t.v === 'and' || t.v === 'or' || t.v === 'imp' || t.v === 'iff') ? t.v : null);
  const expr = (minPrec: number): F => {
    let left = atom();
    for (;;) {
      const op = binOf(peek());
      if (!op) break;
      const p = flat ? 1 : PREC[op];
      if (p < minPrec) break;
      i++;
      const next = flat ? p + 1 : RIGHT[op] ? p : p + 1;
      const right = expr(next);
      left = { k: op, a: left, b: right };
    }
    return left;
  };
  try {
    const f = expr(0);
    if (i < toks.length) {
      const t = toks[i];
      fail(t.t === 'id' ? `falta una conectiva antes de «${t.v}»` : t.v === ')' ? 'paréntesis de cierre de más' : 'conectiva inesperada', t.pos);
    }
    return { ok: true, f };
  } catch (e) {
    return { ok: false, error: e as ParseError };
  }
}

/** Analiza una fórmula fija (presets); lanza si no es válida. */
export const P = (src: string): F => {
  const r = parse(src);
  if (!r.ok) throw new Error(`${src}: ${r.error.message}`);
  return r.f;
};

/* ------------------------------------------------------------------ */
/* Impresión                                                           */
/* ------------------------------------------------------------------ */

export const SYM: Record<BinOp, string> = { and: '∧', or: '∨', imp: '→', iff: '↔' };
export const TEXSYM: Record<BinOp, string> = { and: '\\land', or: '\\lor', imp: '\\to', iff: '\\leftrightarrow' };
export const OPNAME: Record<F['k'], string> = { var: 'variable', const: 'constante', not: 'negación', and: 'conjunción', or: 'disyunción', imp: 'condicional', iff: 'bicondicional' };

const precOf = (f: F) => (f.k === 'var' || f.k === 'const' || f.k === 'not' ? 9 : PREC[f.k]);

/** ¿Necesita paréntesis el hijo `c` en el lado `side` del padre binario `op`? */
export function needParens(op: BinOp, c: F, side: 'a' | 'b', full = false): boolean {
  if (c.k === 'var' || c.k === 'const' || c.k === 'not') return false;
  if (full) return true;
  const pc = precOf(c);
  const pp = PREC[op];
  if (pc < pp) return true;
  if (pc > pp) return false;
  // misma precedencia: el lado contrario a la asociatividad lleva paréntesis
  return RIGHT[op] ? side === 'a' : side === 'b';
}

/** Cadena Unicode con paréntesis mínimos (o completos con `full`). */
export function show(f: F, full = false): string {
  switch (f.k) {
    case 'var':
      return f.name;
    case 'const':
      return f.v ? '⊤' : '⊥';
    case 'not': {
      const s = show(f.a, full);
      return f.a.k === 'var' || f.a.k === 'const' || f.a.k === 'not' ? `¬${s}` : `¬(${s})`;
    }
    default: {
      const l = show(f.a, full);
      const r = show(f.b, full);
      return `${needParens(f.k, f.a, 'a', full) ? `(${l})` : l} ${SYM[f.k]} ${needParens(f.k, f.b, 'b', full) ? `(${r})` : r}`;
    }
  }
}

/** Nombre de variable en LaTeX: x1 → x_{1}. */
export const texVar = (name: string) => {
  const m = /^([A-Za-z]+)_?(\d+)$/.exec(name);
  if (m) return `${m[1].length > 1 ? `\\mathit{${m[1]}}` : m[1]}_{${m[2]}}`;
  return name.length > 1 ? `\\mathit{${name.replace(/_/g, '\\_')}}` : name;
};

/** LaTeX con paréntesis mínimos (o completos). */
export function tex(f: F, full = false): string {
  switch (f.k) {
    case 'var':
      return texVar(f.name);
    case 'const':
      return f.v ? '\\top' : '\\bot';
    case 'not': {
      const s = tex(f.a, full);
      return f.a.k === 'var' || f.a.k === 'const' || f.a.k === 'not' ? `\\lnot ${s}` : `\\lnot(${s})`;
    }
    default: {
      const l = tex(f.a, full);
      const r = tex(f.b, full);
      return `${needParens(f.k, f.a, 'a', full) ? `(${l})` : l} ${TEXSYM[f.k]} ${needParens(f.k, f.b, 'b', full) ? `(${r})` : r}`;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Semántica                                                           */
/* ------------------------------------------------------------------ */

export function evalF(f: F, v: Valuation): boolean {
  switch (f.k) {
    case 'var':
      return !!v[f.name];
    case 'const':
      return f.v;
    case 'not':
      return !evalF(f.a, v);
    case 'and':
      return evalF(f.a, v) && evalF(f.b, v);
    case 'or':
      return evalF(f.a, v) || evalF(f.b, v);
    case 'imp':
      return !evalF(f.a, v) || evalF(f.b, v);
    case 'iff':
      return evalF(f.a, v) === evalF(f.b, v);
  }
}

const natCmp = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true });

/** Variables que aparecen, en orden natural (p, q, r; x1, x2, ..., x10). */
export function varsOf(...fs: F[]): string[] {
  const s = new Set<string>();
  const go = (f: F) => {
    if (f.k === 'var') s.add(f.name);
    else if (f.k === 'not') go(f.a);
    else if (f.k !== 'const') {
      go(f.a);
      go(f.b);
    }
  };
  fs.forEach(go);
  return [...s].sort(natCmp);
}

/** Las 2^n valoraciones en orden binario: la fila i tiene los bits de i, la primera variable es la más significativa. */
export function valuations(vars: string[]): Valuation[] {
  const n = vars.length;
  const out: Valuation[] = [];
  for (let i = 0; i < 1 << n; i++) {
    const v: Valuation = {};
    vars.forEach((x, j) => (v[x] = ((i >> (n - 1 - j)) & 1) === 1));
    out.push(v);
  }
  return out;
}

export const bit = (b: boolean) => (b ? '1' : '0');
export const fmtVal = (vars: string[], v: Valuation) => vars.map((x) => `${x} = ${bit(v[x])}`).join(', ');

/* ------------------------------------------------------------------ */
/* Estructura: igualdad, tamaño, rutas                                 */
/* ------------------------------------------------------------------ */

export function eq(f: F, g: F): boolean {
  if (f.k !== g.k) return false;
  switch (f.k) {
    case 'var':
      return f.name === (g as typeof f).name;
    case 'const':
      return f.v === (g as typeof f).v;
    case 'not':
      return eq(f.a, (g as typeof f).a);
    default:
      return eq(f.a, (g as typeof f).a) && eq(f.b, (g as typeof f).b);
  }
}

export const size = (f: F): number => (f.k === 'var' || f.k === 'const' ? 1 : f.k === 'not' ? 1 + size(f.a) : 1 + size(f.a) + size(f.b));
export const height = (f: F): number => (f.k === 'var' || f.k === 'const' ? 0 : f.k === 'not' ? 1 + height(f.a) : 1 + Math.max(height(f.a), height(f.b)));

/** Ruta de un nodo: cadena de 'a' (hijo izquierdo o único) y 'b' (derecho). '' es la raíz. */
export function getAt(f: F, path: string): F | null {
  let g: F = f;
  for (const c of path) {
    if (g.k === 'var' || g.k === 'const') return null;
    if (c === 'a') g = g.a;
    else if (g.k === 'not') return null;
    else g = g.b;
  }
  return g;
}

export function setAt(f: F, path: string, h: F): F {
  if (path === '') return h;
  const [c, rest] = [path[0], path.slice(1)];
  if (f.k === 'not') return not(setAt(f.a, rest, h));
  if (f.k === 'var' || f.k === 'const') return f;
  return c === 'a' ? { k: f.k, a: setAt(f.a, rest, h), b: f.b } : { k: f.k, a: f.a, b: setAt(f.b, rest, h) };
}

/** Recorre en postorden (hijos antes que el padre) devolviendo las rutas. */
export function postorder(f: F, path = ''): string[] {
  if (f.k === 'var' || f.k === 'const') return [path];
  if (f.k === 'not') return [...postorder(f.a, path + 'a'), path];
  return [...postorder(f.a, path + 'a'), ...postorder(f.b, path + 'b'), path];
}

/* ------------------------------------------------------------------ */
/* Reglas de reescritura                                               */
/* ------------------------------------------------------------------ */

export interface Rule {
  id: string;
  name: string;
  /** esquema en LaTeX, con metavariables φ, ψ, χ */
  tex: string;
  /** ¿es una ley (preserva la equivalencia)? No se muestra al lector: lo descubre con la tabla. */
  valid: boolean;
  apply: (f: F) => F | null;
}

const isNot = (f: F): f is { k: 'not'; a: F } => f.k === 'not';

export const RULES: Rule[] = [
  { id: 'imp-elim', name: 'Definición del condicional', tex: String.raw`\varphi \to \psi \;\Rightarrow\; \lnot\varphi \lor \psi`, valid: true, apply: (f) => (f.k === 'imp' ? or(not(f.a), f.b) : null) },
  { id: 'imp-intro', name: 'Condicional desde la disyunción', tex: String.raw`\lnot\varphi \lor \psi \;\Rightarrow\; \varphi \to \psi`, valid: true, apply: (f) => (f.k === 'or' && isNot(f.a) ? imp(f.a.a, f.b) : null) },
  { id: 'contra', name: 'Contrarrecíproco', tex: String.raw`\varphi \to \psi \;\Rightarrow\; \lnot\psi \to \lnot\varphi`, valid: true, apply: (f) => (f.k === 'imp' ? imp(not(f.b), not(f.a)) : null) },
  { id: 'converse', name: 'Recíproco', tex: String.raw`\varphi \to \psi \;\Rightarrow\; \psi \to \varphi`, valid: false, apply: (f) => (f.k === 'imp' ? imp(f.b, f.a) : null) },
  { id: 'inverse', name: 'Negar antecedente y consecuente', tex: String.raw`\varphi \to \psi \;\Rightarrow\; \lnot\varphi \to \lnot\psi`, valid: false, apply: (f) => (f.k === 'imp' ? imp(not(f.a), not(f.b)) : null) },
  { id: 'iff-elim', name: 'Definición del bicondicional', tex: String.raw`\varphi \leftrightarrow \psi \;\Rightarrow\; (\varphi \to \psi) \land (\psi \to \varphi)`, valid: true, apply: (f) => (f.k === 'iff' ? and(imp(f.a, f.b), imp(f.b, f.a)) : null) },
  { id: 'dneg', name: 'Doble negación', tex: String.raw`\lnot\lnot\varphi \;\Rightarrow\; \varphi`, valid: true, apply: (f) => (isNot(f) && isNot(f.a) ? f.a.a : null) },
  { id: 'dneg-intro', name: 'Introducir doble negación', tex: String.raw`\varphi \;\Rightarrow\; \lnot\lnot\varphi`, valid: true, apply: (f) => not(not(f)) },
  { id: 'dm-and', name: 'De Morgan para ∧', tex: String.raw`\lnot(\varphi \land \psi) \;\Rightarrow\; \lnot\varphi \lor \lnot\psi`, valid: true, apply: (f) => (isNot(f) && f.a.k === 'and' ? or(not(f.a.a), not(f.a.b)) : null) },
  { id: 'dm-or', name: 'De Morgan para ∨', tex: String.raw`\lnot(\varphi \lor \psi) \;\Rightarrow\; \lnot\varphi \land \lnot\psi`, valid: true, apply: (f) => (isNot(f) && f.a.k === 'or' ? and(not(f.a.a), not(f.a.b)) : null) },
  { id: 'dm-bad-and', name: 'Negar término a término (∧)', tex: String.raw`\lnot(\varphi \land \psi) \;\Rightarrow\; \lnot\varphi \land \lnot\psi`, valid: false, apply: (f) => (isNot(f) && f.a.k === 'and' ? and(not(f.a.a), not(f.a.b)) : null) },
  { id: 'dm-bad-or', name: 'Negar término a término (∨)', tex: String.raw`\lnot(\varphi \lor \psi) \;\Rightarrow\; \lnot\varphi \lor \lnot\psi`, valid: false, apply: (f) => (isNot(f) && f.a.k === 'or' ? or(not(f.a.a), not(f.a.b)) : null) },
  { id: 'neg-imp-bad', name: 'Negar las dos partes del condicional', tex: String.raw`\lnot(\varphi \to \psi) \;\Rightarrow\; \lnot\varphi \to \lnot\psi`, valid: false, apply: (f) => (isNot(f) && f.a.k === 'imp' ? imp(not(f.a.a), not(f.a.b)) : null) },
  { id: 'comm', name: 'Conmutativa', tex: String.raw`\varphi \circ \psi \;\Rightarrow\; \psi \circ \varphi \quad (\circ \in \{\land, \lor, \leftrightarrow\})`, valid: true, apply: (f) => (f.k === 'and' || f.k === 'or' || f.k === 'iff' ? { k: f.k, a: f.b, b: f.a } : null) },
  { id: 'assoc', name: 'Asociativa', tex: String.raw`(\varphi \circ \psi) \circ \chi \;\Rightarrow\; \varphi \circ (\psi \circ \chi)`, valid: true, apply: (f) => ((f.k === 'and' || f.k === 'or') && f.a.k === f.k ? { k: f.k, a: f.a.a, b: { k: f.k, a: f.a.b, b: f.b } } : null) },
  { id: 'assoc-r', name: 'Asociativa (hacia la izquierda)', tex: String.raw`\varphi \circ (\psi \circ \chi) \;\Rightarrow\; (\varphi \circ \psi) \circ \chi`, valid: true, apply: (f) => ((f.k === 'and' || f.k === 'or') && f.b.k === f.k ? { k: f.k, a: { k: f.k, a: f.a, b: f.b.a }, b: f.b.b } : null) },
  { id: 'imp-assoc-bad', name: 'Reasociar el condicional', tex: String.raw`(\varphi \to \psi) \to \chi \;\Rightarrow\; \varphi \to (\psi \to \chi)`, valid: false, apply: (f) => (f.k === 'imp' && f.a.k === 'imp' ? imp(f.a.a, imp(f.a.b, f.b)) : null) },
  {
    id: 'dist-and', name: 'Distributiva de ∧ sobre ∨', tex: String.raw`\varphi \land (\psi \lor \chi) \;\Rightarrow\; (\varphi \land \psi) \lor (\varphi \land \chi)`, valid: true,
    apply: (f) => (f.k === 'and' && f.b.k === 'or' ? or(and(f.a, f.b.a), and(f.a, f.b.b)) : f.k === 'and' && f.a.k === 'or' ? or(and(f.a.a, f.b), and(f.a.b, f.b)) : null),
  },
  {
    id: 'dist-or', name: 'Distributiva de ∨ sobre ∧', tex: String.raw`\varphi \lor (\psi \land \chi) \;\Rightarrow\; (\varphi \lor \psi) \land (\varphi \lor \chi)`, valid: true,
    apply: (f) => (f.k === 'or' && f.b.k === 'and' ? and(or(f.a, f.b.a), or(f.a, f.b.b)) : f.k === 'or' && f.a.k === 'and' ? and(or(f.a.a, f.b), or(f.a.b, f.b)) : null),
  },
  { id: 'dist-bad', name: 'Distribuir una sola vez', tex: String.raw`\varphi \lor (\psi \land \chi) \;\Rightarrow\; (\varphi \lor \psi) \land \chi`, valid: false, apply: (f) => (f.k === 'or' && f.b.k === 'and' ? and(or(f.a, f.b.a), f.b.b) : null) },
  {
    id: 'factor', name: 'Sacar factor común', tex: String.raw`(\varphi \land \psi) \lor (\varphi \land \chi) \;\Rightarrow\; \varphi \land (\psi \lor \chi)`, valid: true,
    apply: (f) => {
      if ((f.k === 'or' || f.k === 'and') && f.a.k !== f.k && f.a.k === f.b.k && (f.a.k === 'and' || f.a.k === 'or')) {
        const inner = f.a.k;
        const A = f.a as { a: F; b: F };
        const B = f.b as { a: F; b: F };
        if (eq(A.a, B.a)) return { k: inner, a: A.a, b: { k: f.k, a: A.b, b: B.b } };
        if (eq(A.b, B.b)) return { k: inner, a: { k: f.k, a: A.a, b: B.a }, b: A.b };
      }
      return null;
    },
  },
  {
    id: 'absorb', name: 'Absorción', tex: String.raw`\varphi \lor (\varphi \land \psi) \;\Rightarrow\; \varphi`, valid: true,
    apply: (f) => {
      if ((f.k === 'or' || f.k === 'and') && f.b.k === (f.k === 'or' ? 'and' : 'or')) {
        const B = f.b as { a: F; b: F };
        if (eq(f.a, B.a) || eq(f.a, B.b)) return f.a;
      }
      return null;
    },
  },
  {
    id: 'idem', name: 'Idempotencia', tex: String.raw`\varphi \land \varphi \;\Rightarrow\; \varphi`, valid: true,
    apply: (f) => ((f.k === 'and' || f.k === 'or') && eq(f.a, f.b) ? f.a : null),
  },
  {
    id: 'compl', name: 'Tercero excluido y contradicción', tex: String.raw`\varphi \lor \lnot\varphi \Rightarrow \top, \quad \varphi \land \lnot\varphi \Rightarrow \bot`, valid: true,
    apply: (f) => {
      if (f.k !== 'and' && f.k !== 'or') return null;
      const cmp = (isNot(f.b) && eq(f.a, f.b.a)) || (isNot(f.a) && eq(f.a.a, f.b));
      return cmp ? (f.k === 'or' ? TOP : BOT) : null;
    },
  },
  {
    id: 'const', name: 'Elemento neutro y absorbente', tex: String.raw`\varphi \land \top \Rightarrow \varphi, \quad \varphi \lor \top \Rightarrow \top, \;\dots`, valid: true,
    apply: (f) => {
      if (isNot(f) && f.a.k === 'const') return f.a.v ? BOT : TOP;
      if (f.k !== 'and' && f.k !== 'or') return null;
      for (const [c, o] of [[f.a, f.b], [f.b, f.a]] as [F, F][]) {
        if (c.k === 'const') {
          if (f.k === 'and') return c.v ? o : BOT;
          return c.v ? TOP : o;
        }
      }
      return null;
    },
  },
];

/* ------------------------------------------------------------------ */
/* Colores y estilos compartidos                                       */
/* ------------------------------------------------------------------ */

/** Verdadero y falso: siempre los mismos colores en toda la lección. */
export const C_TRUE = 'var(--viz-3)';
export const C_FALSE = 'var(--viz-2)';
export const C_BAD = 'var(--danger-ink)';
export const MATH_FONT = "KaTeX_Main, 'Latin Modern Math', 'Cambria Math', var(--font-serif), serif";

/** Una lista en español: «a, b y c». */
export function joinEs(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

export const r2 = (x: number) => Math.round(x * 100) / 100;
