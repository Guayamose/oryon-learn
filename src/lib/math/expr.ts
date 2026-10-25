/**
 * Evaluador seguro de expresiones numéricas para respuestas de ejercicios.
 * Admite: números (con coma o punto decimal y notación científica), + - * / ^, paréntesis,
 * constantes pi, e, y funciones sqrt, exp, ln, log, log2, log10, sin, cos, tan, asin, acos, atan, abs.
 * No usa eval.
 */

const FUNCS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log,
  log2: Math.log2,
  log10: Math.log10,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  abs: Math.abs,
};
const CONSTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E };

type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

function lex(src: string): Tok[] {
  const s = src.replace(/,/g, '.').replace(/·|×/g, '*').replace(/−/g, '-').trim();
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) {
      out.push({ t: 'num', v: parseFloat(num[0]) });
      i += num[0].length;
      continue;
    }
    const id = /^[a-zA-Zπ][a-zA-Z0-9]*/.exec(s.slice(i));
    if (id) {
      out.push({ t: 'id', v: id[0].toLowerCase() });
      i += id[0].length;
      continue;
    }
    if ('+-*/^()'.includes(c)) {
      if (c === '*' && s[i + 1] === '*') {
        out.push({ t: 'op', v: '^' });
        i += 2;
        continue;
      }
      out.push({ t: 'op', v: c });
      i++;
      continue;
    }
    throw new Error(`Carácter no válido: «${c}»`);
  }
  return out;
}

export function evaluate(src: string): number {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  const eat = (v?: string) => {
    const t = toks[p];
    if (!t || (v !== undefined && (t.t !== 'op' || t.v !== v))) throw new Error('Expresión incompleta o mal formada');
    p++;
    return t;
  };

  // expr := term (('+'|'-') term)*
  const expr = (): number => {
    let v = term();
    while (peek()?.t === 'op' && (peek()!.v === '+' || peek()!.v === '-')) {
      const op = eat().v;
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  // term := unary (('*'|'/'|implícita) unary)*
  const term = (): number => {
    let v = unary();
    for (;;) {
      const t = peek();
      if (t?.t === 'op' && (t.v === '*' || t.v === '/')) {
        eat();
        const r = unary();
        v = t.v === '*' ? v * r : v / r;
      } else if (t && (t.t === 'num' || t.t === 'id' || (t.t === 'op' && t.v === '('))) {
        v *= unary(); // multiplicación implícita: 2pi, 3(4+1)
      } else break;
    }
    return v;
  };
  // unary := ('-'|'+') unary | power
  const unary = (): number => {
    const t = peek();
    if (t?.t === 'op' && (t.v === '-' || t.v === '+')) {
      eat();
      const v = unary();
      return t.v === '-' ? -v : v;
    }
    return power();
  };
  // power := atom ('^' unary)?
  const power = (): number => {
    const base = atom();
    if (peek()?.t === 'op' && peek()!.v === '^') {
      eat();
      return Math.pow(base, unary());
    }
    return base;
  };
  const atom = (): number => {
    const t = eat();
    if (t.t === 'num') return t.v;
    if (t.t === 'op' && t.v === '(') {
      const v = expr();
      eat(')');
      return v;
    }
    if (t.t === 'id') {
      if (t.v in FUNCS) {
        eat('(');
        const v = expr();
        eat(')');
        return FUNCS[t.v](v);
      }
      if (t.v in CONSTS) return CONSTS[t.v];
      throw new Error(`Desconocido: «${t.v}»`);
    }
    throw new Error('Expresión mal formada');
  };

  const v = expr();
  if (p !== toks.length) throw new Error('Sobran símbolos al final');
  return v;
}

/** Compara con tolerancia relativa y absoluta. */
export function approxEqual(x: number, target: number, rtol = 1e-3, atol = 1e-9): boolean {
  return Math.abs(x - target) <= Math.max(atol, rtol * Math.abs(target));
}
