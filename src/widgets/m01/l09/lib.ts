/*
  Utilidades de m01-l09 (lógica de Hoare): un lenguaje imperativo mínimo con su analizador, su intérprete,
  la sustitución simultánea Q[e/x], el cálculo de wp y de condiciones de verificación, un simplificador
  algebraico (polinomios con coeficientes enteros sobre átomos) y un «resolvedor acotado» que busca
  contraejemplos por enumeración exhaustiva en una caja [−D, D]^k. Todo es determinista y sin estado global,
  para que el HTML del servidor y el del cliente coincidan.
*/

export type AOp = '+' | '-' | '*' | 'div' | 'mod' | '^';
export type Expr =
  | { k: 'num'; v: number }
  | { k: 'var'; n: string }
  | { k: 'bin'; op: AOp; a: Expr; b: Expr }
  | { k: 'neg'; a: Expr }
  | { k: 'fact'; a: Expr }
  | { k: 'mark'; a: Expr; c: number };

export type ROp = '=' | '≠' | '<' | '≤' | '>' | '≥';
export type BExpr =
  | { k: 'bool'; v: boolean }
  | { k: 'cmp'; op: ROp; a: Expr; b: Expr }
  | { k: 'not'; a: BExpr }
  | { k: 'and'; a: BExpr; b: BExpr }
  | { k: 'or'; a: BExpr; b: BExpr }
  | { k: 'imp'; a: BExpr; b: BExpr }
  | { k: 'bmark'; a: BExpr; c: number };

export type Stmt =
  | { k: 'skip'; id: number }
  | { k: 'assign'; id: number; xs: string[]; es: Expr[] }
  | { k: 'seq'; id: number; ss: Stmt[] }
  | { k: 'if'; id: number; b: BExpr; t: Stmt; e: Stmt }
  | { k: 'while'; id: number; b: BExpr; inv: BExpr | null; vari: Expr | null; body: Stmt };

export interface Program {
  pre: BExpr;
  body: Stmt;
  post: BExpr;
}

export type State = Record<string, number>;

/* ------------------------------------------------------------------ */
/* Constructores                                                       */
/* ------------------------------------------------------------------ */

export const TRUE: BExpr = { k: 'bool', v: true };
export const FALSE: BExpr = { k: 'bool', v: false };
export const num = (v: number): Expr => ({ k: 'num', v });
export const vr = (n: string): Expr => ({ k: 'var', n });
export const and = (a: BExpr, b: BExpr): BExpr => ({ k: 'and', a, b });
export const or = (a: BExpr, b: BExpr): BExpr => ({ k: 'or', a, b });
export const imp = (a: BExpr, b: BExpr): BExpr => ({ k: 'imp', a, b });
export const not = (a: BExpr): BExpr => ({ k: 'not', a });
export const cmp = (op: ROp, a: Expr, b: Expr): BExpr => ({ k: 'cmp', op, a, b });
export const andAll = (xs: BExpr[]): BExpr => (xs.length === 0 ? TRUE : xs.reduce((p, q) => and(p, q)));

/* ------------------------------------------------------------------ */
/* Analizador                                                          */
/* ------------------------------------------------------------------ */

export class ParseError extends Error {
  pos: number;
  constructor(msg: string, pos: number) {
    super(msg);
    this.pos = pos;
  }
}

interface Tok {
  t: string; // tipo: num, id, kw o el propio símbolo
  v: string;
  pos: number;
}

const KEYWORDS = new Set(['if', 'then', 'else', 'end', 'while', 'inv', 'var', 'do', 'skip', 'true', 'false', 'and', 'or', 'not', 'div', 'mod', 'fact']);
const SYMBOLS = [':=', '<=', '>=', '!=', '==', '=>', '&&', '||', '≤', '≥', '≠', '∧', '∨', '¬', '⇒', '·', '−', '<', '>', '=', '+', '-', '*', '^', '(', ')', '{', '}', ';', ',', '!'];
const CANON: Record<string, string> = { '<=': '≤', '>=': '≥', '!=': '≠', '==': '=', '&&': '∧', '||': '∨', '!': '¬', '=>': '⇒', '·': '*', '−': '-' };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '#') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9]/.test(src[j])) j++;
      out.push({ t: 'num', v: src.slice(i, j), pos: i });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z_0-9]/.test(src[j])) j++;
      const w = src.slice(i, j);
      out.push({ t: KEYWORDS.has(w) ? w : 'id', v: w, pos: i });
      i = j;
      continue;
    }
    const sym = SYMBOLS.find((s) => src.startsWith(s, i));
    if (!sym) throw new ParseError(`carácter inesperado «${c}»`, i);
    const canon = CANON[sym] ?? sym;
    out.push({ t: canon, v: canon, pos: i });
    i += sym.length;
  }
  out.push({ t: 'eof', v: '', pos: src.length });
  return out;
}

class Parser {
  i = 0;
  nextId = 0;
  toks: Tok[];
  constructor(toks: Tok[]) {
    this.toks = toks;
  }
  peek(o = 0) {
    return this.toks[Math.min(this.i + o, this.toks.length - 1)];
  }
  at(...ts: string[]) {
    return ts.includes(this.peek().t);
  }
  eat(t: string, what?: string) {
    const tk = this.peek();
    if (tk.t !== t) throw new ParseError(`se esperaba ${what ?? `«${t}»`} y aparece ${tk.t === 'eof' ? 'el final' : `«${tk.v}»`}`, tk.pos);
    this.i++;
    return tk;
  }

  program(): Program {
    this.eat('{', '«{» con la precondición');
    const pre = this.bexpr();
    this.eat('}');
    const body = this.stmts();
    this.eat('{', '«{» con la postcondición');
    const post = this.bexpr();
    this.eat('}');
    this.eat('eof', 'el final del programa');
    return { pre, body, post };
  }

  stmts(): Stmt {
    const ss: Stmt[] = [this.stmt()];
    while (this.at(';')) {
      this.i++;
      if (this.at('end', 'else', '{', 'eof')) break;
      ss.push(this.stmt());
    }
    return ss.length === 1 ? ss[0] : { k: 'seq', id: this.nextId++, ss };
  }

  stmt(): Stmt {
    const tk = this.peek();
    if (tk.t === 'skip') {
      this.i++;
      return { k: 'skip', id: this.nextId++ };
    }
    if (tk.t === 'if') {
      this.i++;
      const id = this.nextId++;
      const b = this.bexpr();
      this.eat('then');
      const t = this.stmts();
      let e: Stmt = { k: 'skip', id: this.nextId++ };
      if (this.at('else')) {
        this.i++;
        e = this.stmts();
      }
      this.eat('end', '«end» al final del if');
      return { k: 'if', id, b, t, e };
    }
    if (tk.t === 'while') {
      this.i++;
      const id = this.nextId++;
      const b = this.bexpr();
      let inv: BExpr | null = null;
      let vari: Expr | null = null;
      if (this.at('inv')) {
        this.i++;
        inv = this.bexpr();
      }
      if (this.at('var')) {
        this.i++;
        vari = this.expr();
      }
      this.eat('do', '«do» (o «inv» con el invariante)');
      const body = this.stmts();
      this.eat('end', '«end» al final del while');
      return { k: 'while', id, b, inv, vari, body };
    }
    if (tk.t === 'id') {
      const xs = [this.eat('id').v];
      while (this.at(',')) {
        this.i++;
        xs.push(this.eat('id', 'una variable').v);
      }
      this.eat(':=', '«:=»');
      const es = [this.expr()];
      while (this.at(',')) {
        this.i++;
        es.push(this.expr());
      }
      if (xs.length !== es.length) throw new ParseError(`asignación simultánea con ${xs.length} variables y ${es.length} expresiones`, tk.pos);
      if (new Set(xs).size !== xs.length) throw new ParseError('una variable aparece dos veces a la izquierda de :=', tk.pos);
      return { k: 'assign', id: this.nextId++, xs, es };
    }
    throw new ParseError(`se esperaba una orden y aparece ${tk.t === 'eof' ? 'el final' : `«${tk.v}»`}`, tk.pos);
  }

  bexpr(): BExpr {
    const a = this.bor();
    if (this.at('⇒')) {
      this.i++;
      return imp(a, this.bexpr());
    }
    return a;
  }
  bor(): BExpr {
    let a = this.band();
    while (this.at('∨', 'or')) {
      this.i++;
      a = or(a, this.band());
    }
    return a;
  }
  band(): BExpr {
    let a = this.bnot();
    while (this.at('∧', 'and')) {
      this.i++;
      a = and(a, this.bnot());
    }
    return a;
  }
  bnot(): BExpr {
    if (this.at('¬', 'not')) {
      this.i++;
      return not(this.bnot());
    }
    return this.batom();
  }
  batom(): BExpr {
    if (this.at('true')) {
      this.i++;
      return TRUE;
    }
    if (this.at('false')) {
      this.i++;
      return FALSE;
    }
    if (this.at('(')) {
      // ¿paréntesis lógico o aritmético? Se prueba el lógico y se retrocede si detrás viene un operador de comparación o aritmético
      const save = this.i;
      try {
        this.i++;
        const b = this.bexpr();
        this.eat(')');
        if (!this.at('=', '≠', '<', '≤', '>', '≥', '+', '-', '*', '^', 'div', 'mod')) return b;
      } catch {
        /* era aritmético */
      }
      this.i = save;
    }
    return this.comparison();
  }
  comparison(): BExpr {
    const REL = ['=', '≠', '<', '≤', '>', '≥'];
    let a = this.expr();
    const tk = this.peek();
    if (!REL.includes(tk.t)) throw new ParseError(`se esperaba una comparación (=, <, ≤...) y aparece ${tk.t === 'eof' ? 'el final' : `«${tk.v}»`}`, tk.pos);
    const parts: BExpr[] = [];
    while (REL.includes(this.peek().t)) {
      const op = this.peek().t as ROp;
      this.i++;
      const b = this.expr();
      parts.push(cmp(op, a, b));
      a = b;
    }
    return andAll(parts);
  }

  expr(): Expr {
    let a = this.term();
    while (this.at('+', '-')) {
      const op = this.peek().t as AOp;
      this.i++;
      a = { k: 'bin', op, a, b: this.term() };
    }
    return a;
  }
  term(): Expr {
    let a = this.unary();
    while (this.at('*', 'div', 'mod')) {
      const op = this.peek().t as AOp;
      this.i++;
      a = { k: 'bin', op, a, b: this.unary() };
    }
    return a;
  }
  unary(): Expr {
    if (this.at('-')) {
      this.i++;
      const a = this.unary();
      return a.k === 'num' ? num(-a.v) : { k: 'neg', a };
    }
    return this.power();
  }
  power(): Expr {
    const a = this.primary();
    if (this.at('^')) {
      this.i++;
      return { k: 'bin', op: '^', a, b: this.unary() };
    }
    return a;
  }
  primary(): Expr {
    const tk = this.peek();
    if (tk.t === 'num') {
      this.i++;
      return num(parseInt(tk.v, 10));
    }
    if (tk.t === 'id') {
      this.i++;
      return vr(tk.v);
    }
    if (tk.t === 'fact') {
      this.i++;
      this.eat('(');
      const a = this.expr();
      this.eat(')');
      return { k: 'fact', a };
    }
    if (tk.t === '(') {
      this.i++;
      const a = this.expr();
      this.eat(')');
      return a;
    }
    throw new ParseError(`se esperaba un número, una variable o «(» y aparece ${tk.t === 'eof' ? 'el final' : `«${tk.v}»`}`, tk.pos);
  }
}

export function parseProgram(src: string): Program {
  return new Parser(tokenize(src)).program();
}
export function parseB(src: string): BExpr {
  const p = new Parser(tokenize(src));
  const b = p.bexpr();
  p.eat('eof', 'el final de la fórmula');
  return b;
}
export function parseE(src: string): Expr {
  const p = new Parser(tokenize(src));
  const e = p.expr();
  p.eat('eof', 'el final de la expresión');
  return e;
}
export function parseS(src: string): Stmt {
  const p = new Parser(tokenize(src));
  const s = p.stmts();
  p.eat('eof', 'el final del programa');
  return s;
}

/* ------------------------------------------------------------------ */
/* Evaluación e intérprete                                             */
/* ------------------------------------------------------------------ */

/** Operación no definida (división por cero, exponente negativo...). */
export class Undef extends Error {}

const fdiv = (a: number, b: number) => {
  if (b === 0) throw new Undef('división por cero');
  return Math.floor(a / b);
};

export function evalE(e: Expr, s: State): number {
  switch (e.k) {
    case 'num':
      return e.v;
    case 'var': {
      const v = s[e.n];
      if (v === undefined) throw new Undef(`variable sin valor: ${e.n}`);
      return v;
    }
    case 'neg':
      return -evalE(e.a, s);
    case 'mark':
      return evalE(e.a, s);
    case 'fact': {
      // convenio de los verificadores: n! = 1 para n ≤ 0
      const n = evalE(e.a, s);
      if (n > 20) throw new Undef('factorial demasiado grande');
      let r = 1;
      for (let i = 2; i <= n; i++) r *= i;
      return r;
    }
    case 'bin': {
      const a = evalE(e.a, s);
      const b = evalE(e.b, s);
      switch (e.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case 'div':
          return fdiv(a, b);
        case 'mod':
          return a - b * fdiv(a, b);
        case '^': {
          if (b < 0) throw new Undef('exponente negativo');
          if (b > 60) throw new Undef('exponente demasiado grande');
          return a ** b;
        }
      }
    }
  }
}

export function evalB(f: BExpr, s: State): boolean {
  switch (f.k) {
    case 'bool':
      return f.v;
    case 'bmark':
      return evalB(f.a, s);
    case 'not':
      return !evalB(f.a, s);
    case 'and':
      return evalB(f.a, s) && evalB(f.b, s);
    case 'or':
      return evalB(f.a, s) || evalB(f.b, s);
    case 'imp':
      return !evalB(f.a, s) || evalB(f.b, s);
    case 'cmp': {
      const a = evalE(f.a, s);
      const b = evalE(f.b, s);
      switch (f.op) {
        case '=':
          return a === b;
        case '≠':
          return a !== b;
        case '<':
          return a < b;
        case '≤':
          return a <= b;
        case '>':
          return a > b;
        case '≥':
          return a >= b;
      }
    }
  }
}

/** Ejecuta C desde s. Devuelve el estado final, o null si no termina en `fuel` iteraciones de bucle. */
export function exec(c: Stmt, s: State, fuel = { n: 400 }, trace?: State[]): State | null {
  switch (c.k) {
    case 'skip':
      return s;
    case 'assign': {
      const vals = c.es.map((e) => evalE(e, s));
      const t = { ...s };
      c.xs.forEach((x, i) => (t[x] = vals[i]));
      trace?.push(t);
      return t;
    }
    case 'seq': {
      let t: State | null = s;
      for (const d of c.ss) {
        t = exec(d, t, fuel, trace);
        if (!t) return null;
      }
      return t;
    }
    case 'if':
      return exec(evalB(c.b, s) ? c.t : c.e, s, fuel, trace);
    case 'while': {
      let t: State | null = s;
      while (evalB(c.b, t)) {
        if (--fuel.n < 0) return null;
        t = exec(c.body, t, fuel, trace);
        if (!t) return null;
      }
      return t;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Variables libres y sustitución                                      */
/* ------------------------------------------------------------------ */

export function fvE(e: Expr, out = new Set<string>()): Set<string> {
  switch (e.k) {
    case 'var':
      out.add(e.n);
      break;
    case 'bin':
      fvE(e.a, out);
      fvE(e.b, out);
      break;
    case 'neg':
    case 'fact':
    case 'mark':
      fvE(e.a, out);
      break;
  }
  return out;
}
export function fvB(f: BExpr, out = new Set<string>()): Set<string> {
  switch (f.k) {
    case 'cmp':
      fvE(f.a, out);
      fvE(f.b, out);
      break;
    case 'not':
    case 'bmark':
      fvB(f.a, out);
      break;
    case 'and':
    case 'or':
    case 'imp':
      fvB(f.a, out);
      fvB(f.b, out);
      break;
  }
  return out;
}

/** Sustitución simultánea de variables por expresiones. Con `mark`, cada hueco sustituido queda resaltado. */
export function substE(e: Expr, m: Record<string, Expr>, mark?: number): Expr {
  switch (e.k) {
    case 'var':
      if (e.n in m) return mark !== undefined ? { k: 'mark', a: m[e.n], c: mark } : m[e.n];
      return e;
    case 'num':
      return e;
    case 'bin':
      return { k: 'bin', op: e.op, a: substE(e.a, m, mark), b: substE(e.b, m, mark) };
    case 'neg':
    case 'fact':
      return { k: e.k, a: substE(e.a, m, mark) };
    case 'mark':
      return { k: 'mark', a: substE(e.a, m, mark), c: e.c };
  }
}
export function substB(f: BExpr, m: Record<string, Expr>, mark?: number): BExpr {
  switch (f.k) {
    case 'bool':
      return f;
    case 'cmp':
      return { k: 'cmp', op: f.op, a: substE(f.a, m, mark), b: substE(f.b, m, mark) };
    case 'not':
      return { k: 'not', a: substB(f.a, m, mark) };
    case 'bmark':
      return { k: 'bmark', a: substB(f.a, m, mark), c: f.c };
    case 'and':
    case 'or':
    case 'imp':
      return { k: f.k, a: substB(f.a, m, mark), b: substB(f.b, m, mark) };
  }
}
/** Resalta las apariciones de las variables `xs` (para mostrar dónde caerá la sustitución). */
export const markVarsB = (f: BExpr, xs: string[], c: number): BExpr => substB(f, Object.fromEntries(xs.map((x) => [x, vr(x)])), c);

export function unmarkE(e: Expr): Expr {
  switch (e.k) {
    case 'mark':
      return unmarkE(e.a);
    case 'bin':
      return { k: 'bin', op: e.op, a: unmarkE(e.a), b: unmarkE(e.b) };
    case 'neg':
    case 'fact':
      return { k: e.k, a: unmarkE(e.a) };
    default:
      return e;
  }
}
export function unmarkB(f: BExpr): BExpr {
  switch (f.k) {
    case 'bmark':
      return unmarkB(f.a);
    case 'cmp':
      return { k: 'cmp', op: f.op, a: unmarkE(f.a), b: unmarkE(f.b) };
    case 'not':
      return { k: 'not', a: unmarkB(f.a) };
    case 'and':
    case 'or':
    case 'imp':
      return { k: f.k, a: unmarkB(f.a), b: unmarkB(f.b) };
    default:
      return f;
  }
}

/* ------------------------------------------------------------------ */
/* Impresión: TeX y texto                                              */
/* ------------------------------------------------------------------ */

const PA: Record<AOp, number> = { '+': 10, '-': 10, '*': 20, div: 20, mod: 20, '^': 30 };

export function varTex(n: string): string {
  const m = /^([A-Za-z])([0-9]+)$/.exec(n);
  if (m) return `${m[1]}_{${m[2]}}`;
  if (n.length === 1) return n;
  return `\\mathit{${n.replace(/_/g, '\\_')}}`;
}

export interface TexOpts {
  /** colores (hex) para las marcas: índice c → colors[c] */
  colors?: string[];
}

const paren = (s: string, yes: boolean) => (yes ? `\\left(${s}\\right)` : s);

export function texE(e: Expr, o: TexOpts = {}, ctx = 0): string {
  switch (e.k) {
    case 'num':
      return e.v < 0 && ctx > 10 ? `(${e.v})` : String(e.v);
    case 'var':
      return varTex(e.n);
    case 'mark': {
      const inner = texE(e.a, o, ctx);
      const col = o.colors?.[e.c];
      return col ? `\\textcolor{${col}}{${inner}}` : inner;
    }
    case 'neg':
      return paren(`-${texE(e.a, o, 25)}`, ctx > 10);
    case 'fact':
      return `${texE(e.a, o, 40)}!`;
    case 'bin': {
      const p = PA[e.op];
      if (e.op === '^') return paren(`{${texE(e.a, o, 31)}}^{${texE(e.b, o, 0)}}`, ctx > 30);
      const l = texE(e.a, o, p);
      const r = texE(e.b, o, p + 1);
      let s: string;
      if (e.op === '*') {
        const la = unmarkE(e.a);
        const rb = unmarkE(e.b);
        // 2s, 3x^2; pero 1 · x! y 2 · 3 (la yuxtaposición confundiría)
        const juxt = la.k === 'num' && la.v > 1 && (rb.k === 'var' || (rb.k === 'bin' && rb.op === '^' && unmarkE(rb.a).k === 'var'));
        s = juxt ? `${l}${r}` : `${l} \\cdot ${r}`;
      } else if (e.op === 'div') s = `${l} \\operatorname{div} ${r}`;
      else if (e.op === 'mod') s = `${l} \\bmod ${r}`;
      else s = `${l} ${e.op} ${r}`;
      return paren(s, p < ctx);
    }
  }
}

const RTEX: Record<ROp, string> = { '=': '=', '≠': '\\neq', '<': '<', '≤': '\\le', '>': '>', '≥': '\\ge' };

function flatten(f: BExpr, k: 'and' | 'or'): BExpr[] {
  return f.k === k ? [...flatten(f.a, k), ...flatten(f.b, k)] : [f];
}

const keyE = (e: Expr) => codeE(unmarkE(e));

export function texB(f: BExpr, o: TexOpts = {}, ctx = 0): string {
  switch (f.k) {
    case 'bool':
      return f.v ? '\\mathrm{V}' : '\\mathrm{F}';
    case 'bmark': {
      const inner = texB(f.a, o, ctx);
      const col = o.colors?.[f.c];
      return col ? `\\textcolor{${col}}{${inner}}` : inner;
    }
    case 'cmp':
      return `${texE(f.a, o)} ${RTEX[f.op]} ${texE(f.b, o)}`;
    case 'not':
      return f.a.k === 'cmp' || (f.a.k === 'bmark' && f.a.a.k === 'cmp') ? `\\neg(${texB(f.a, o)})` : `\\neg ${texB(f.a, o, 4)}`;
    case 'and': {
      const xs = flatten(f, 'and');
      const parts: string[] = [];
      for (let i = 0; i < xs.length; i++) {
        const x = xs[i];
        const y = xs[i + 1];
        // cadenas a ≤ b < c
        if (x.k === 'cmp' && y && y.k === 'cmp' && keyE(x.b) === keyE(y.a) && ['<', '≤'].includes(x.op) && ['<', '≤'].includes(y.op)) {
          parts.push(`${texE(x.a, o)} ${RTEX[x.op]} ${texE(x.b, o)} ${RTEX[y.op]} ${texE(y.b, o)}`);
          i++;
          continue;
        }
        parts.push(texB(x, o, 4));
      }
      return paren(parts.join(' \\wedge '), ctx > 3);
    }
    case 'or':
      return paren(
        flatten(f, 'or')
          .map((x) => texB(x, o, 3))
          .join(' \\vee '),
        ctx > 2,
      );
    case 'imp':
      return paren(`${texB(f.a, o, 2)} \\Rightarrow ${texB(f.b, o, 1)}`, ctx > 1);
  }
}

/** Texto plano (para listados de código y claves). */
export function codeE(e: Expr, ctx = 0): string {
  switch (e.k) {
    case 'num':
      return e.v < 0 && ctx > 10 ? `(−${-e.v})` : String(e.v).replace('-', '−');
    case 'var':
      return e.n;
    case 'mark':
      return codeE(e.a, ctx);
    case 'neg': {
      const s = `−${codeE(e.a, 25)}`;
      return ctx > 10 ? `(${s})` : s;
    }
    case 'fact':
      return `${codeE(e.a, 40)}!`;
    case 'bin': {
      const p = PA[e.op];
      const l = codeE(e.a, e.op === '^' ? 31 : p);
      const r = codeE(e.b, e.op === '^' ? 30 : p + 1);
      const op = e.op === '*' ? '·' : e.op === '-' ? '−' : e.op;
      const s = e.op === '^' ? `${l}^${r}` : `${l} ${op} ${r}`;
      return p < ctx ? `(${s})` : s;
    }
  }
}
export function codeB(f: BExpr, ctx = 0): string {
  switch (f.k) {
    case 'bool':
      return f.v ? 'true' : 'false';
    case 'bmark':
      return codeB(f.a, ctx);
    case 'cmp':
      return `${codeE(f.a)} ${f.op} ${codeE(f.b)}`;
    case 'not':
      return `¬${f.a.k === 'cmp' ? `(${codeB(f.a)})` : codeB(f.a, 4)}`;
    case 'and': {
      const s = flatten(f, 'and')
        .map((x) => codeB(x, 4))
        .join(' ∧ ');
      return ctx > 3 ? `(${s})` : s;
    }
    case 'or': {
      const s = flatten(f, 'or')
        .map((x) => codeB(x, 3))
        .join(' ∨ ');
      return ctx > 2 ? `(${s})` : s;
    }
    case 'imp': {
      const s = `${codeB(f.a, 2)} ⇒ ${codeB(f.b, 1)}`;
      return ctx > 1 ? `(${s})` : s;
    }
  }
}

/** Una orden en una línea, con paréntesis en los cuerpos compuestos. */
export function codeS(c: Stmt): string {
  switch (c.k) {
    case 'skip':
      return 'skip';
    case 'assign':
      return `${c.xs.join(', ')} := ${c.es.map((e) => codeE(e)).join(', ')}`;
    case 'seq':
      return c.ss.map(codeS).join('; ');
    case 'if': {
      const wrap = (d: Stmt) => (d.k === 'seq' ? `(${codeS(d)})` : codeS(d));
      return c.e.k === 'skip' ? `if ${codeB(c.b)} then ${wrap(c.t)}` : `if ${codeB(c.b)} then ${wrap(c.t)} else ${wrap(c.e)}`;
    }
    case 'while':
      return `while ${codeB(c.b)} do ${c.body.k === 'seq' ? `(${codeS(c.body)})` : codeS(c.body)}`;
  }
}

/** La misma orden en TeX (para las tripletas del constructor de derivaciones). */
export function texS(c: Stmt): string {
  const kw = (w: string) => `\\mathbf{${w}}`;
  switch (c.k) {
    case 'skip':
      return kw('skip');
    case 'assign':
      return `${c.xs.map(varTex).join(', ')} := ${c.es.map((e) => texE(e)).join(', ')}`;
    case 'seq':
      return c.ss.map(texS).join(';\\ ');
    case 'if': {
      const wrap = (d: Stmt) => (d.k === 'seq' ? `(${texS(d)})` : texS(d));
      return `${kw('if')}\\ ${texB(c.b)}\\ ${kw('then')}\\ ${wrap(c.t)}${c.e.k === 'skip' ? '' : `\\ ${kw('else')}\\ ${wrap(c.e)}`}`;
    }
    case 'while':
      return `${kw('while')}\\ ${texB(c.b)}\\ ${kw('do')}\\ ${c.body.k === 'seq' ? `(${texS(c.body)})` : texS(c.body)}`;
  }
}

/* ------------------------------------------------------------------ */
/* Simplificación: polinomios enteros sobre átomos                     */
/* ------------------------------------------------------------------ */

type Mono = string[]; // átomos ordenados (con repetición)
type Poly = Map<string, { m: Mono; c: number }>;

const mkey = (m: Mono) => m.join('\u0001');
/** orden de los átomos dentro de un monomio: variables antes que términos opacos */
const atomCmp = (a: string, b: string) => (a.startsWith('#') !== b.startsWith('#') ? (a.startsWith('#') ? 1 : -1) : a < b ? -1 : a > b ? 1 : 0);

function padd(p: Poly, q: Poly, s = 1): Poly {
  const r: Poly = new Map();
  for (const [k, t] of p) r.set(k, { m: t.m, c: t.c });
  for (const [k, t] of q) {
    const c = (r.get(k)?.c ?? 0) + s * t.c;
    if (c === 0) r.delete(k);
    else r.set(k, { m: t.m, c });
  }
  return r;
}
function pmul(p: Poly, q: Poly): Poly {
  let r: Poly = new Map();
  for (const [, a] of p)
    for (const [, b] of q) {
      const m = [...a.m, ...b.m].sort(atomCmp);
      const one: Poly = new Map([[mkey(m), { m, c: a.c * b.c }]]);
      r = padd(r, one);
    }
  return r;
}
const pconst = (c: number): Poly => (c === 0 ? new Map() : new Map([['', { m: [], c }]]));
const constOf = (p: Poly): number | null => (p.size === 0 ? 0 : p.size === 1 && p.has('') ? p.get('')!.c : null);

interface Atoms {
  map: Map<string, Expr>;
}

function poly(e: Expr, at: Atoms): Poly {
  switch (e.k) {
    case 'num':
      return pconst(e.v);
    case 'mark':
      return poly(e.a, at);
    case 'var': {
      at.map.set(e.n, e);
      return new Map([[e.n, { m: [e.n], c: 1 }]]);
    }
    case 'neg':
      return padd(new Map(), poly(e.a, at), -1);
    case 'fact': {
      const a = poly(e.a, at);
      const c = constOf(a);
      if (c !== null && c <= 12) return pconst(evalE({ k: 'fact', a: num(c) }, {}));
      return opaque({ k: 'fact', a: toExpr(a, at) }, at);
    }
    case 'bin': {
      const a = poly(e.a, at);
      const b = poly(e.b, at);
      const ca = constOf(a);
      const cb = constOf(b);
      switch (e.op) {
        case '+':
          return padd(a, b);
        case '-':
          return padd(a, b, -1);
        case '*':
          return pmul(a, b);
        case '^':
          if (cb !== null && cb >= 0 && cb <= 6) {
            let r = pconst(1);
            for (let i = 0; i < cb; i++) r = pmul(r, a);
            return r;
          }
          return opaque({ k: 'bin', op: '^', a: toExpr(a, at), b: toExpr(b, at) }, at);
        case 'div':
        case 'mod':
          if (ca !== null && cb !== null && cb !== 0) return pconst(evalE({ k: 'bin', op: e.op, a: num(ca), b: num(cb) }, {}));
          if (cb === 1) return e.op === 'div' ? a : pconst(0);
          return opaque({ k: 'bin', op: e.op, a: toExpr(a, at), b: toExpr(b, at) }, at);
      }
    }
  }
}
function opaque(e: Expr, at: Atoms): Poly {
  const key = `#${codeE(e)}`;
  at.map.set(key, e);
  return new Map([[key, { m: [key], c: 1 }]]);
}

function monoExpr(m: Mono, at: Atoms): Expr {
  // agrupa repeticiones en potencias
  const groups: [string, number][] = [];
  for (const a of m) {
    const g = groups[groups.length - 1];
    if (g && g[0] === a) g[1]++;
    else groups.push([a, 1]);
  }
  const factors = groups.map(([a, n]) => {
    const base = at.map.get(a) ?? vr(a);
    return n === 1 ? base : ({ k: 'bin', op: '^', a: base, b: num(n) } as Expr);
  });
  return factors.reduce((p, q) => ({ k: 'bin', op: '*', a: p, b: q }));
}

function termOrder(a: { m: Mono }, b: { m: Mono }) {
  if (a.m.length !== b.m.length) return b.m.length - a.m.length;
  const ka = mkey(a.m);
  const kb = mkey(b.m);
  // variables antes que átomos opacos
  const oa = ka.startsWith('#') ? 1 : 0;
  const ob = kb.startsWith('#') ? 1 : 0;
  if (oa !== ob) return oa - ob;
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

function toExpr(p: Poly, at: Atoms): Expr {
  const terms = [...p.values()].sort(termOrder);
  if (terms.length === 0) return num(0);
  let out: Expr | null = null;
  for (const t of terms) {
    const mag = Math.abs(t.c);
    const body: Expr = t.m.length === 0 ? num(mag) : mag === 1 ? monoExpr(t.m, at) : { k: 'bin', op: '*', a: num(mag), b: monoExpr(t.m, at) };
    if (out === null) out = t.c < 0 ? (body.k === 'num' ? num(-mag) : { k: 'neg', a: body }) : body;
    else out = { k: 'bin', op: t.c < 0 ? '-' : '+', a: out, b: body };
  }
  return out!;
}

export function simpE(e: Expr): Expr {
  const at: Atoms = { map: new Map() };
  return toExpr(poly(e, at), at);
}

const FLIP: Record<ROp, ROp> = { '=': '=', '≠': '≠', '<': '>', '≤': '≥', '>': '<', '≥': '≤' };
const NEG: Record<ROp, ROp> = { '=': '≠', '≠': '=', '<': '≥', '≤': '>', '>': '≤', '≥': '<' };

function decide(op: ROp, d: number): boolean {
  switch (op) {
    case '=':
      return d === 0;
    case '≠':
      return d !== 0;
    case '<':
      return d < 0;
    case '≤':
      return d <= 0;
    case '>':
      return d > 0;
    case '≥':
      return d >= 0;
  }
}

function simpCmp(op: ROp, a: Expr, b: Expr): BExpr {
  const at: Atoms = { map: new Map() };
  const d = padd(poly(a, at), poly(b, at), -1);
  const c = constOf(d);
  if (c !== null) return decide(op, c) ? TRUE : FALSE;
  const L: Poly = new Map();
  const R: Poly = new Map();
  let k = 0;
  for (const [key, t] of d) {
    if (t.m.length === 0) k = t.c;
    else if (t.c > 0) L.set(key, t);
    else R.set(key, { m: t.m, c: -t.c });
  }
  // L − R + k op 0
  if (L.size === 0) {
    // R flip(op) k
    return cmp(FLIP[op], toExpr(R, at), num(k));
  }
  return cmp(op, toExpr(L, at), toExpr(padd(R, pconst(-k)), at));
}

const keyB = (f: BExpr) => codeB(unmarkB(f));

/** Simplificación algebraica y proposicional (conservadora: nunca cambia el significado). */
export function simpB(f: BExpr): BExpr {
  switch (f.k) {
    case 'bool':
      return f;
    case 'bmark':
      return simpB(f.a);
    case 'cmp':
      return simpCmp(f.op, unmarkE(f.a), unmarkE(f.b));
    case 'not': {
      const a = simpB(f.a);
      if (a.k === 'bool') return a.v ? FALSE : TRUE;
      if (a.k === 'cmp') return cmp(NEG[a.op], a.a, a.b);
      if (a.k === 'not') return a.a;
      return not(a);
    }
    case 'and': {
      const xs = flatten(f, 'and').map(simpB).flatMap((x) => flatten(x, 'and'));
      if (xs.some((x) => x.k === 'bool' && !x.v)) return FALSE;
      const seen = new Set<string>();
      const ys = xs.filter((x) => {
        if (x.k === 'bool') return false;
        const key = keyB(x);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return andAll(ys);
    }
    case 'or': {
      const xs = flatten(f, 'or').map(simpB).flatMap((x) => flatten(x, 'or'));
      if (xs.some((x) => x.k === 'bool' && x.v)) return TRUE;
      const seen = new Set<string>();
      const ys = xs.filter((x) => {
        if (x.k === 'bool') return false;
        const key = keyB(x);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return ys.length === 0 ? FALSE : ys.reduce((p, q) => or(p, q));
    }
    case 'imp': {
      const a = simpB(f.a);
      const b = simpB(f.b);
      if (a.k === 'bool') return a.v ? b : TRUE;
      if (b.k === 'bool') return b.v ? TRUE : simpB(not(a));
      // descarga sintáctica: cada conjunto de la conclusión es un conjunto de la hipótesis
      const hyp = new Set(flatten(a, 'and').map(keyB));
      const rest = flatten(b, 'and').filter((x) => !hyp.has(keyB(x)));
      if (rest.length === 0) return TRUE;
      return imp(a, andAll(rest));
    }
  }
}

export const conjuncts = (f: BExpr) => flatten(f, 'and');
export const sameB = (f: BExpr, g: BExpr) => keyB(f) === keyB(g);

/* ------------------------------------------------------------------ */
/* wp y condiciones de verificación                                    */
/* ------------------------------------------------------------------ */

export interface VC {
  /** inicial, conservación, salida, cota, decrecimiento */
  kind: 'init' | 'pres' | 'exit' | 'bound' | 'dec';
  label: string;
  f: BExpr;
  /** id del bucle al que pertenece (si procede) */
  loop?: number;
}

/** Precondición calculada con las anotaciones (wp exacta sin bucles; con bucles, el invariante). */
export function pre(c: Stmt, q: BExpr, vcs: VC[] = [], total = false, ghost = { n: 0 }): BExpr {
  switch (c.k) {
    case 'skip':
      return q;
    case 'assign':
      return substB(q, Object.fromEntries(c.xs.map((x, i) => [x, c.es[i]])));
    case 'seq': {
      let r = q;
      for (let i = c.ss.length - 1; i >= 0; i--) r = pre(c.ss[i], r, vcs, total, ghost);
      return r;
    }
    case 'if':
      return and(imp(c.b, pre(c.t, q, vcs, total, ghost)), imp(not(c.b), pre(c.e, q, vcs, total, ghost)));
    case 'while': {
      const I = c.inv ?? TRUE;
      vcs.push({ kind: 'exit', label: 'salida', f: imp(and(I, not(c.b)), q), loop: c.id });
      if (total && c.vari) {
        const g = `v${ghost.n++}`;
        const body = pre(c.body, and(I, cmp('<', c.vari, vr(g))), vcs, total, ghost);
        vcs.push({ kind: 'bound', label: 'cota de la variante', f: imp(and(I, c.b), cmp('≥', c.vari, num(0))), loop: c.id });
        vcs.push({ kind: 'pres', label: 'conservación y decrecimiento', f: imp(and(and(I, c.b), cmp('=', vr(g), c.vari)), body), loop: c.id });
      } else {
        const body = pre(c.body, I, vcs, total, ghost);
        vcs.push({ kind: 'pres', label: 'conservación', f: imp(and(I, c.b), body), loop: c.id });
      }
      return I;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Resolvedor acotado                                                  */
/* ------------------------------------------------------------------ */

export interface Check {
  status: 'valid' | 'counter' | 'trivial';
  /** valoraciones evaluadas */
  n: number;
  /** valoraciones en las que alguna operación no está definida */
  undef: number;
  D: number;
  vars: string[];
  cex?: State;
}

type EnvF = (s: Float64Array) => number;
type EnvB = (s: Float64Array) => boolean;

/** Compila una expresión a una clausura; lo no definido es NaN. */
function compileE(e: Expr, ix: Map<string, number>): EnvF {
  switch (e.k) {
    case 'num': {
      const v = e.v;
      return () => v;
    }
    case 'var': {
      const i = ix.get(e.n)!;
      return (s) => s[i];
    }
    case 'mark':
      return compileE(e.a, ix);
    case 'neg': {
      const a = compileE(e.a, ix);
      return (s) => -a(s);
    }
    case 'fact': {
      const a = compileE(e.a, ix);
      return (s) => {
        const n = a(s);
        if (!(n <= 20)) return NaN;
        let r = 1;
        for (let i = 2; i <= n; i++) r *= i;
        return r;
      };
    }
    case 'bin': {
      const a = compileE(e.a, ix);
      const b = compileE(e.b, ix);
      switch (e.op) {
        case '+':
          return (s) => a(s) + b(s);
        case '-':
          return (s) => a(s) - b(s);
        case '*':
          return (s) => a(s) * b(s);
        case 'div':
          return (s) => {
            const y = b(s);
            return y === 0 ? NaN : Math.floor(a(s) / y);
          };
        case 'mod':
          return (s) => {
            const x = a(s);
            const y = b(s);
            return y === 0 ? NaN : x - y * Math.floor(x / y);
          };
        case '^':
          return (s) => {
            const y = b(s);
            return y < 0 || y > 60 ? NaN : a(s) ** y;
          };
      }
    }
  }
}

function compileB(f: BExpr, ix: Map<string, number>, flag: { u: boolean }): EnvB {
  switch (f.k) {
    case 'bool': {
      const v = f.v;
      return () => v;
    }
    case 'bmark':
      return compileB(f.a, ix, flag);
    case 'not': {
      const a = compileB(f.a, ix, flag);
      return (s) => !a(s);
    }
    case 'and': {
      const a = compileB(f.a, ix, flag);
      const b = compileB(f.b, ix, flag);
      return (s) => a(s) && b(s);
    }
    case 'or': {
      const a = compileB(f.a, ix, flag);
      const b = compileB(f.b, ix, flag);
      return (s) => a(s) || b(s);
    }
    case 'imp': {
      const a = compileB(f.a, ix, flag);
      const b = compileB(f.b, ix, flag);
      return (s) => !a(s) || b(s);
    }
    case 'cmp': {
      const a = compileE(f.a, ix);
      const b = compileE(f.b, ix);
      const test = (x: number, y: number) => decide(f.op, x - y);
      return (s) => {
        const x = a(s);
        const y = b(s);
        if (x !== x || y !== y) {
          flag.u = true;
          return false;
        }
        return test(x, y);
      };
    }
  }
}

/** Busca un contraejemplo de la validez de f en la caja [−D, D]^k (D según el número de variables). */
export function check(f: BExpr, opts: { budget?: number; Dmax?: number } = {}): Check {
  const s = simpB(f);
  const vars = [...fvB(f)].sort();
  if (s.k === 'bool' && s.v) return { status: 'trivial', n: 0, undef: 0, D: 0, vars };
  const budget = opts.budget ?? 120000;
  const Dmax = opts.Dmax ?? 6;
  let D = Dmax;
  while (D > 1 && (2 * D + 1) ** vars.length > budget) D--;
  const vals: number[] = [0];
  for (let i = 1; i <= D; i++) vals.push(i, -i);
  const k = vars.length;
  const ix = new Map(vars.map((v, i) => [v, i]));
  const flag = { u: false };
  const g = compileB(f, ix, flag);
  const idx = new Array(k).fill(0);
  const env = new Float64Array(Math.max(1, k));
  let n = 0;
  let undef = 0;
  let best: State | undefined;
  let bestCost = Infinity;
  for (;;) {
    let cost = 0;
    for (let j = 0; j < k; j++) {
      const v = vals[idx[j]];
      env[j] = v;
      cost += Math.abs(v);
    }
    n++;
    flag.u = false;
    const ok = g(env);
    if (flag.u) undef++;
    else if (!ok && cost < bestCost) {
      best = Object.fromEntries(vars.map((v, j) => [v, env[j]]));
      bestCost = cost;
    }
    let j = k - 1;
    while (j >= 0) {
      idx[j]++;
      if (idx[j] < vals.length) break;
      idx[j] = 0;
      j--;
    }
    if (j < 0) break;
  }
  return best ? { status: 'counter', n, undef, D, vars, cex: best } : { status: 'valid', n, undef, D, vars };
}

/** «x = 1, y = −2» */
export function stateText(s: State, vars?: string[]): string {
  return (vars ?? Object.keys(s).sort())
    .filter((v) => v in s)
    .map((v) => `${v} = ${String(s[v]).replace('-', '−')}`)
    .join(', ');
}
export function stateTex(s: State, vars?: string[]): string {
  return (vars ?? Object.keys(s).sort())
    .filter((v) => v in s)
    .map((v) => `${varTex(v)} = ${s[v]}`)
    .join(',\\ ');
}

/** Valor de verdad seguro (null si no está definido). */
export function safeEvalB(f: BExpr, s: State): boolean | null {
  try {
    return evalB(f, s);
  } catch (e) {
    if (e instanceof Undef) return null;
    throw e;
  }
}
