/*
  Utilidades de m10-l17 (programación lógica). Todo lo que dibujan los interactivos sale de estos
  algoritmos, que son los mismos que las celdas de la lección:
  - evalPath: el cierre transitivo por T_P, ingenuo y seminaive (celda «T_P desde cero»).
  - Prolog mínimo: lector, unificación y árbol SLD con la regla de cómputo de Prolog y el corte.
  - ASP proposicional: reducto de Gelfond-Lifschitz, modelo mínimo y modelos estables por fuerza bruta.
  - Taint: las tres reglas Datalog de la celda del análisis de taint, evaluadas por iteraciones.
*/

/* ================================================================== */
/* 1. Cierre transitivo con T_P                                        */
/* ================================================================== */

export type Edge = [number, number];
export type Rule = 'lineal' | 'nolineal';
export type Mode = 'ingenua' | 'seminaive';

export const GRAPHS: Record<string, { label: string; n: number; edges: Edge[]; pos: [number, number][] }> = {
  cadena: {
    label: 'Cadena',
    n: 8,
    edges: [0, 1, 2, 3, 4, 5, 6].map((i) => [i, i + 1] as Edge),
    pos: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [0.06 + i * 0.125, i % 2 ? 0.38 : 0.62] as [number, number]),
  },
  ciclo: {
    label: 'Ciclo y cola',
    n: 8,
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6], [6, 7]],
    pos: [[0.08, 0.2], [0.34, 0.2], [0.34, 0.8], [0.08, 0.8], [0.56, 0.62], [0.72, 0.36], [0.86, 0.62], [0.96, 0.3]],
  },
  arbol: {
    label: 'Árbol',
    n: 8,
    edges: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6], [5, 7]],
    pos: [[0.5, 0.08], [0.27, 0.38], [0.73, 0.38], [0.1, 0.68], [0.4, 0.68], [0.6, 0.68], [0.9, 0.68], [0.6, 0.95]],
  },
};

export interface Iter {
  /** hechos path nuevos de esta aplicación de T_P */
  fresh: Edge[];
  /** tuplas que encajan en el join del cuerpo recursivo */
  joins: number;
  /** de ellas, cuántas producen un hecho ya conocido */
  redundant: number;
  /** |path| tras la iteración */
  total: number;
  /** filas del delta usadas (solo seminaive) */
  deltaUsed: Edge[];
}

const key = (a: number, b: number) => a * 1000 + b;

/**
 * Aplica T_P hasta el punto fijo, incluida la última aplicación que ya no añade nada.
 * Igual que la celda: la regla base path(X,Y) :- edge(X,Y) no cuenta joins; la recursiva cuenta una
 * unidad por cada par de tuplas que encaja (path(X,Y) con edge(Y,Z), o path(X,Y) con path(Y,Z)).
 */
export function evalPath(edges: Edge[], rule: Rule, mode: Mode): Iter[] {
  const out: Iter[] = [];
  const outE = new Map<number, number[]>();
  for (const [y, z] of edges) {
    if (!outE.has(y)) outE.set(y, []);
    outE.get(y)!.push(z);
  }
  const known = new Set<number>();
  const list: Edge[] = [];
  const add = (x: number, z: number, fresh: Edge[]) => {
    const k = key(x, z);
    if (known.has(k)) return false;
    known.add(k);
    list.push([x, z]);
    fresh.push([x, z]);
    return true;
  };
  // primera aplicación: path está vacío, solo dispara la regla base
  const first: Edge[] = [];
  for (const [a, b] of edges) add(a, b, first);
  out.push({ fresh: first, joins: 0, redundant: 0, total: list.length, deltaUsed: [] });
  let delta: Edge[] = first.slice();
  for (let guard = 0; guard < 200; guard++) {
    const fresh: Edge[] = [];
    let joins = 0;
    let redundant = 0;
    const snapshot = list.slice(); // path de la iteración anterior (completo)
    const pending: Edge[] = [];
    const visit = (x: number, z: number) => {
      joins++;
      pending.push([x, z]);
    };
    if (mode === 'ingenua') {
      // la regla base se vuelve a disparar, pero no cuenta joins (no hay join)
      if (rule === 'lineal') {
        for (const [x, y] of snapshot) for (const z of outE.get(y) ?? []) visit(x, z);
      } else {
        const outP = new Map<number, number[]>();
        for (const [y, z] of snapshot) {
          if (!outP.has(y)) outP.set(y, []);
          outP.get(y)!.push(z);
        }
        for (const [x, y] of snapshot) for (const z of outP.get(y) ?? []) visit(x, z);
      }
    } else if (rule === 'lineal') {
      for (const [x, y] of delta) for (const z of outE.get(y) ?? []) visit(x, z);
    } else {
      const outP = new Map<number, number[]>();
      const outD = new Map<number, number[]>();
      for (const [y, z] of snapshot) {
        if (!outP.has(y)) outP.set(y, []);
        outP.get(y)!.push(z);
      }
      for (const [y, z] of delta) {
        if (!outD.has(y)) outD.set(y, []);
        outD.get(y)!.push(z);
      }
      const dset = new Set(delta.map(([a, b]) => key(a, b)));
      for (const [x, y] of delta) for (const z of outP.get(y) ?? []) visit(x, z); // Δ ⋈ path
      for (const [x, y] of snapshot) if (!dset.has(key(x, y))) for (const z of outD.get(y) ?? []) visit(x, z); // (path − Δ) ⋈ Δ
    }
    const seenNow = new Set<number>();
    for (const [x, z] of pending) {
      const k = key(x, z);
      if (known.has(k) || seenNow.has(k)) {
        redundant++;
        continue;
      }
      seenNow.add(k);
    }
    for (const [x, z] of pending) add(x, z, fresh);
    out.push({ fresh, joins, redundant, total: list.length, deltaUsed: mode === 'seminaive' ? delta : [] });
    if (!fresh.length) break;
    delta = fresh;
  }
  return out;
}

/* ================================================================== */
/* 2. Prolog mínimo y árboles SLD                                      */
/* ================================================================== */

export type Term = { k: 'var'; name: string; id: number } | { k: 'atom'; name: string } | { k: 'num'; v: number } | { k: 'str'; f: string; args: Term[] };

const atom = (name: string): Term => ({ k: 'atom', name });
const NIL = atom('[]');
const cons = (h: Term, t: Term): Term => ({ k: 'str', f: '.', args: [h, t] });

const OPS: Record<string, [number, 'xfx' | 'xfy' | 'yfx']> = {
  ':-': [1200, 'xfx'],
  ',': [1000, 'xfy'],
  '=': [700, 'xfx'],
  '\\=': [700, 'xfx'],
  is: [700, 'xfx'],
  '<': [700, 'xfx'],
  '>': [700, 'xfx'],
  '=<': [700, 'xfx'],
  '>=': [700, 'xfx'],
  '+': [500, 'yfx'],
  '-': [500, 'yfx'],
  '*': [400, 'yfx'],
};

const TOKRE = /\s*(%[^\n]*|\d+|[A-Z_][A-Za-z0-9_]*|[a-z][A-Za-z0-9_]*|:-|\\=|=<|>=|[-+*=<>!()[\],|.])/y;

export class ParseError extends Error {}

function tokenize(src: string): string[] {
  const out: string[] = [];
  TOKRE.lastIndex = 0;
  let pos = 0;
  while (pos < src.length) {
    TOKRE.lastIndex = pos;
    const m = TOKRE.exec(src);
    if (!m) {
      if (src.slice(pos).trim() === '') break;
      throw new ParseError(`no entiendo «${src.slice(pos, pos + 12).trim()}»`);
    }
    pos = TOKRE.lastIndex;
    if (!m[1].startsWith('%')) out.push(m[1]);
  }
  return out;
}

let VAR_ID = 0;

/** Lee cláusulas terminadas en punto. Devuelve los términos (con sus variables por nombre). */
export function parseClauses(src: string): { term: Term; vars: Map<string, Term> }[] {
  const toks = tokenize(src);
  let i = 0;
  const peek = () => toks[i];
  const expect = (t: string) => {
    if (toks[i] !== t) throw new ParseError(`esperaba «${t}» y encuentro «${toks[i] ?? 'el final'}»`);
    i++;
  };
  const term = (maxp: number, vars: Map<string, Term>): Term => {
    let left = primary(vars);
    let leftP = 0;
    while (i < toks.length && OPS[toks[i]]) {
      const op = toks[i];
      const [p, type] = OPS[op];
      if (p > maxp || (type === 'xfx' && leftP >= p) || (type === 'yfx' && leftP > p)) break;
      i++;
      const right = term(type === 'xfy' ? p : p - 1, vars);
      left = { k: 'str', f: op, args: [left, right] };
      leftP = p;
    }
    return left;
  };
  const primary = (vars: Map<string, Term>): Term => {
    const t = toks[i++];
    if (t === undefined) throw new ParseError('la expresión acaba antes de tiempo');
    if (t === '(') {
      const x = term(1200, vars);
      expect(')');
      return x;
    }
    if (t === '[') {
      if (peek() === ']') {
        i++;
        return NIL;
      }
      const xs = [term(999, vars)];
      while (peek() === ',') {
        i++;
        xs.push(term(999, vars));
      }
      let tail = NIL;
      if (peek() === '|') {
        i++;
        tail = term(999, vars);
      }
      expect(']');
      return xs.reduceRight((acc, x) => cons(x, acc), tail);
    }
    if (/^\d+$/.test(t)) return { k: 'num', v: Number(t) };
    if (/^[A-Z_]/.test(t)) {
      if (t === '_') return { k: 'var', name: '_', id: ++VAR_ID };
      if (!vars.has(t)) vars.set(t, { k: 'var', name: t, id: ++VAR_ID });
      return vars.get(t)!;
    }
    if (t === '!') return atom('!');
    if (!/^[a-z]/.test(t)) throw new ParseError(`no esperaba «${t}»`);
    if (peek() === '(') {
      i++;
      const args = [term(999, vars)];
      while (peek() === ',') {
        i++;
        args.push(term(999, vars));
      }
      expect(')');
      return { k: 'str', f: t, args };
    }
    return atom(t);
  };
  const out: { term: Term; vars: Map<string, Term> }[] = [];
  while (i < toks.length) {
    const vars = new Map<string, Term>();
    const t = term(1200, vars);
    expect('.');
    out.push({ term: t, vars });
  }
  return out;
}

export interface Clause {
  head: Term;
  body: Term[];
  text: string;
}

const conj = (t: Term): Term[] => (t.k === 'str' && t.f === ',' ? [...conj(t.args[0]), ...conj(t.args[1])] : [t]);

export function parseProgram(lines: string[]): Clause[] {
  return lines.map((text) => {
    const [{ term }] = parseClauses(text);
    if (term.k === 'str' && term.f === ':-') return { head: term.args[0], body: conj(term.args[1]), text };
    return { head: term, body: [], text };
  });
}

type Subst = Map<number, Term>;

function walk(t: Term, s: Subst): Term {
  while (t.k === 'var' && s.has(t.id)) t = s.get(t.id)!;
  return t;
}

export function resolveTerm(t: Term, s: Subst): Term {
  t = walk(t, s);
  if (t.k === 'str') return { k: 'str', f: t.f, args: t.args.map((a) => resolveTerm(a, s)) };
  return t;
}

function unify(a: Term, b: Term, s: Subst): Subst | null {
  const out = new Map(s);
  const stack: [Term, Term][] = [[a, b]];
  while (stack.length) {
    let [x, y] = stack.pop()!;
    x = walk(x, out);
    y = walk(y, out);
    if (x.k === 'var' && y.k === 'var' && x.id === y.id) continue;
    if (x.k === 'var') {
      out.set(x.id, y);
      continue;
    }
    if (y.k === 'var') {
      out.set(y.id, x);
      continue;
    }
    if (x.k === 'atom' && y.k === 'atom') {
      if (x.name !== y.name) return null;
      continue;
    }
    if (x.k === 'num' && y.k === 'num') {
      if (x.v !== y.v) return null;
      continue;
    }
    if (x.k === 'str' && y.k === 'str') {
      if (x.f !== y.f || x.args.length !== y.args.length) return null;
      for (let j = 0; j < x.args.length; j++) stack.push([x.args[j], y.args[j]]);
      continue;
    }
    return null;
  }
  return out;
}

function rename(t: Term, m: Map<number, Term>, tag: number): Term {
  if (t.k === 'var') {
    if (!m.has(t.id)) m.set(t.id, { k: 'var', name: `${t.name === '_' ? '_' : t.name}${tag}`, id: ++VAR_ID });
    return m.get(t.id)!;
  }
  if (t.k === 'str') return { k: 'str', f: t.f, args: t.args.map((a) => rename(a, m, tag)) };
  return t;
}

const SUBS = '₀₁₂₃₄₅₆₇₈₉';
const subscript = (s: string) => s.replace(/\d/g, (d) => SUBS[Number(d)]);

export function show(t: Term): string {
  if (t.k === 'var') return subscript(t.name);
  if (t.k === 'atom') return t.name;
  if (t.k === 'num') return String(t.v);
  if (t.f === '.') {
    const xs: string[] = [];
    let c: Term = t;
    while (c.k === 'str' && c.f === '.') {
      xs.push(show(c.args[0]));
      c = c.args[1];
    }
    return `[${xs.join(', ')}${c.k === 'atom' && c.name === '[]' ? '' : `|${show(c)}`}]`;
  }
  if (OPS[t.f] && t.args.length === 2) return `${show(t.args[0])} ${t.f} ${show(t.args[1])}`;
  return `${t.f}(${t.args.map(show).join(', ')})`;
}

function arith(t: Term, s: Subst): number | null {
  t = walk(t, s);
  if (t.k === 'num') return t.v;
  if (t.k === 'str' && t.args.length === 2 && ['+', '-', '*'].includes(t.f)) {
    const a = arith(t.args[0], s);
    const b = arith(t.args[1], s);
    if (a === null || b === null) return null;
    return t.f === '+' ? a + b : t.f === '-' ? a - b : a * b;
  }
  return null;
}

export type NodeStatus = 'open' | 'success' | 'fail' | 'pruned' | 'limit' | 'error';

export interface SldNode {
  id: number;
  depth: number;
  goals: string;
  /** el átomo seleccionado (el de más a la izquierda) */
  selected: string;
  /** cláusula usada para llegar aquí (índice) o null en la raíz y en los pasos de predicados predefinidos */
  via: number | null;
  status: NodeStatus;
  children: SldNode[];
  /** orden de visita de Prolog (null si Prolog no llega) */
  visit: number | null;
  answer?: string;
  note?: string;
}

/** dos términos son variantes si son iguales salvo un renombramiento biyectivo de variables */
function isVariant(a: Term, b: Term): boolean {
  const ab = new Map<number, number>();
  const ba = new Map<number, number>();
  const go = (x: Term, y: Term): boolean => {
    if (x.k === 'var' && y.k === 'var') {
      const fx = ab.get(x.id);
      const fy = ba.get(y.id);
      if (fx === undefined && fy === undefined) {
        ab.set(x.id, y.id);
        ba.set(y.id, x.id);
        return true;
      }
      return fx === y.id && fy === x.id;
    }
    if (x.k === 'atom' && y.k === 'atom') return x.name === y.name;
    if (x.k === 'num' && y.k === 'num') return x.v === y.v;
    if (x.k === 'str' && y.k === 'str') return x.f === y.f && x.args.length === y.args.length && x.args.every((xa, i) => go(xa, y.args[i]));
    return false;
  };
  return go(a, b);
}

/** repeticiones de un bucle: a partir de cuántas se da la rama por infinita */
export const LOOP_REPEATS = 3;

interface GoalItem {
  t: Term;
  /** nodo del árbol en el que se hizo la llamada que introdujo este objetivo (barrera del corte) */
  barrier: SldNode | null;
}

export interface SldResult {
  root: SldNode;
  nodes: SldNode[];
  /** respuestas en el orden en que las da Prolog */
  prologAnswers: string[];
  /** respuestas que hay en el árbol (hasta la profundidad dibujada), alcance Prolog o no */
  treeAnswers: string[];
  /** Prolog se mete en una rama infinita (bucle detectado) antes de agotar el árbol */
  stuck: boolean;
  /** el recorrido de Prolog llega al límite del dibujo sin que se haya detectado un bucle */
  cutOff: boolean;
  truncated: boolean;
}

/**
 * Construye el árbol SLD de la consulta con la regla de cómputo de Prolog (el átomo de más a la izquierda),
 * con todos los hijos en el orden de las cláusulas. El corte se aplica como en Prolog: al ejecutarse, poda
 * los hijos pendientes de todos los nodos desde la llamada hasta él. Las ramas se cortan a profundidad maxDepth.
 */
export function buildSld(program: Clause[], query: Term, qvars: Map<string, Term>, maxDepth = 9, maxNodes = 140): SldResult {
  let nextId = 0;
  const nodes: SldNode[] = [];
  const parent = new Map<SldNode, SldNode | null>();
  const selTerm = new Map<SldNode, { t: Term | null; len: number }>();
  const childIndexPruned = new Map<SldNode, number>(); // a partir de qué hijo está podado
  const treeAnswers: string[] = [];
  const prologAnswers: string[] = [];
  let visitCounter = 0;
  let prologAlive = true; // false en cuanto Prolog entra en una rama sin fin
  let stuck = false;
  let cutOff = false;
  let truncated = false;

  const goalsText = (goals: GoalItem[], s: Subst) => (goals.length ? goals.map((g) => show(resolveTerm(g.t, s))).join(', ') : '□');
  const answerText = (s: Subst) => {
    const parts: string[] = [];
    qvars.forEach((v, name) => {
      if (name.startsWith('_')) return;
      parts.push(`${name} = ${show(resolveTerm(v, s))}`);
    });
    return parts.length ? parts.join(', ') : 'sí';
  };

  const make = (goals: GoalItem[], s: Subst, depth: number, via: number | null, par: SldNode | null): SldNode => {
    const n: SldNode = {
      id: nextId++,
      depth,
      goals: goalsText(goals, s),
      selected: goals.length ? show(resolveTerm(goals[0].t, s)) : '',
      via,
      status: 'open',
      children: [],
      visit: null,
    };
    nodes.push(n);
    parent.set(n, par);
    selTerm.set(n, { t: goals.length ? resolveTerm(goals[0].t, s) : null, len: goals.length });
    return n;
  };

  /** expande n; visiting = Prolog está recorriendo esta rama en su orden */
  const expand = (n: SldNode, goals: GoalItem[], s: Subst, visiting: boolean): void => {
    if (visiting && prologAlive) n.visit = ++visitCounter;
    else visiting = false;
    if (!goals.length) {
      n.status = 'success';
      n.answer = answerText(s);
      treeAnswers.push(n.answer);
      if (visiting) prologAnswers.push(n.answer);
      return;
    }
    // detección de bucles: el átomo seleccionado es una variante del de un antepasado y la lista de
    // objetivos ha crecido. Desde ahí, la misma secuencia de pasos se puede repetir sin fin: tras
    // LOOP_REPEATS repeticiones se marca la rama como infinita.
    const me = selTerm.get(n)!;
    let reps = 0;
    for (let a = parent.get(n) ?? null; a; a = parent.get(a) ?? null) {
      const sa = selTerm.get(a)!;
      if (sa.t && me.t && sa.len < me.len && isVariant(sa.t, me.t)) reps++;
    }
    if (reps >= LOOP_REPEATS) {
      n.status = 'limit';
      n.note = `el átomo seleccionado repite el de un antepasado con más objetivos detrás (${reps} veces): la rama es infinita`;
      truncated = true;
      if (visiting && prologAlive) {
        prologAlive = false;
        stuck = true;
      }
      return;
    }
    if (n.depth >= maxDepth || nodes.length >= maxNodes) {
      n.status = 'limit';
      n.note = n.depth >= maxDepth ? `profundidad máxima del dibujo (${maxDepth})` : 'demasiados nodos para el dibujo';
      truncated = true;
      if (visiting && prologAlive) {
        prologAlive = false;
        cutOff = true;
      }
      return;
    }
    const [g, ...rest] = goals;
    const t = walk(g.t, s);
    // predefinidos
    const builtin = (ok: Subst | null, note?: string) => {
      if (!ok) {
        n.status = 'fail';
        n.note = note;
        return;
      }
      const c = make(rest, ok, n.depth + 1, null, n);
      n.children.push(c);
      expand(c, rest, ok, visiting);
    };
    if (t.k === 'atom' && t.name === 'true') return builtin(s);
    if (t.k === 'atom' && t.name === 'fail') return builtin(null, 'fail');
    if (t.k === 'atom' && t.name === '!') {
      const c = make(rest, s, n.depth + 1, null, n);
      c.note = 'corte';
      n.children.push(c);
      // el corte se ejecuta al pasar por aquí: poda los hijos pendientes desde la llamada
      if (visiting && prologAlive) {
        let cur: SldNode | null = n;
        let child: SldNode = c;
        const stop = g.barrier;
        while (cur) {
          const idx = cur.children.indexOf(child);
          childIndexPruned.set(cur, idx + 1);
          if (cur === stop) break;
          child = cur;
          cur = parent.get(cur) ?? null;
        }
      }
      expand(c, rest, s, visiting);
      return;
    }
    if (t.k === 'str' && t.args.length === 2 && ['=', '\\=', 'is', '<', '>', '=<', '>='].includes(t.f)) {
      const [a, b] = t.args;
      if (t.f === '=') return builtin(unify(a, b, s), 'no unifican');
      if (t.f === '\\=') return builtin(unify(a, b, s) ? null : s, 'unifican');
      if (t.f === 'is') {
        const v = arith(b, s);
        if (v === null) {
          n.status = 'error';
          n.note = 'is con variables sin valor';
          return;
        }
        return builtin(unify(a, { k: 'num', v }, s), 'distinto valor');
      }
      const x = arith(a, s);
      const y = arith(b, s);
      if (x === null || y === null) {
        n.status = 'error';
        n.note = 'comparación con variables sin valor';
        return;
      }
      const ok = t.f === '<' ? x < y : t.f === '>' ? x > y : t.f === '=<' ? x <= y : x >= y;
      return builtin(ok ? s : null, 'la comparación es falsa');
    }
    if (t.k !== 'str' && t.k !== 'atom') {
      n.status = 'error';
      n.note = 'objetivo que no es un átomo';
      return;
    }
    const name = t.k === 'str' ? t.f : t.name;
    const arity = t.k === 'str' ? t.args.length : 0;
    let any = false;
    program.forEach((cl, ci) => {
      const hname = cl.head.k === 'str' ? cl.head.f : cl.head.k === 'atom' ? cl.head.name : '';
      const harity = cl.head.k === 'str' ? cl.head.args.length : 0;
      if (hname !== name || harity !== arity) return;
      const m = new Map<number, Term>();
      const head = rename(cl.head, m, n.depth + 1);
      const s2 = unify(head, t, s);
      if (!s2) return;
      any = true;
      const body: GoalItem[] = cl.body.map((b) => ({ t: rename(b, m, n.depth + 1), barrier: n }));
      const newGoals = [...body, ...rest];
      const c = make(newGoals, s2, n.depth + 1, ci, n);
      n.children.push(c);
      const prunedFrom = childIndexPruned.get(n);
      if (prunedFrom !== undefined && n.children.length - 1 >= prunedFrom) {
        c.status = 'pruned';
        return;
      }
      expand(c, newGoals, s2, visiting);
    });
    if (!any) {
      n.status = 'fail';
      n.note = 'ninguna cabeza unifica';
    }
  };

  const root = make(
    conj(query).map((t) => ({ t, barrier: null })),
    new Map(),
    0,
    null,
    null,
  );
  expand(root, conj(query).map((t) => ({ t, barrier: null })), new Map(), true);
  return { root, nodes, prologAnswers, treeAnswers, stuck, cutOff, truncated };
}

/* ================================================================== */
/* 3. ASP proposicional                                                */
/* ================================================================== */

export interface AspRule {
  head: string | null;
  pos: string[];
  neg: string[];
  text: string;
}

const ATOM_RE = /[a-z]\w*(?:\([^()]*\))?/y;

export function parseAsp(src: string): { rules: AspRule[]; error: string | null } {
  const rules: AspRule[] = [];
  const clean = src.replace(/%[^\n]*/g, '');
  const parts = clean.split(/\.(?=\s|$)/);
  for (const raw of parts) {
    const r = raw.trim();
    if (!r) continue;
    const idx = r.indexOf(':-');
    const headTxt = (idx >= 0 ? r.slice(0, idx) : r).trim();
    const bodyTxt = idx >= 0 ? r.slice(idx + 2).trim() : '';
    let head: string | null = null;
    if (headTxt) {
      ATOM_RE.lastIndex = 0;
      const m = ATOM_RE.exec(headTxt);
      if (!m || m[0] !== headTxt) return { rules, error: `cabeza no válida: «${headTxt}»` };
      head = headTxt.replace(/\s+/g, '');
    }
    const pos: string[] = [];
    const neg: string[] = [];
    if (bodyTxt) {
      // separa por comas que no estén dentro de paréntesis
      let depth = 0;
      let cur = '';
      const lits: string[] = [];
      for (const ch of bodyTxt) {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (ch === ',' && depth === 0) {
          lits.push(cur);
          cur = '';
        } else cur += ch;
      }
      lits.push(cur);
      for (const l0 of lits) {
        const l = l0.trim();
        const isNeg = /^not\s+/.test(l);
        const a = (isNeg ? l.replace(/^not\s+/, '') : l).replace(/\s+/g, '');
        ATOM_RE.lastIndex = 0;
        const m = ATOM_RE.exec(a);
        if (!m || m[0] !== a) return { rules, error: `literal no válido: «${l}»` };
        (isNeg ? neg : pos).push(a);
      }
    }
    if (!head && !bodyTxt) continue;
    rules.push({ head, pos, neg, text: r + '.' });
  }
  return { rules, error: null };
}

export const aspAtoms = (rules: AspRule[]) => {
  const s = new Set<string>();
  for (const r of rules) {
    if (r.head) s.add(r.head);
    r.pos.forEach((a) => s.add(a));
    r.neg.forEach((a) => s.add(a));
  }
  return [...s].sort();
};

/** reducto de Gelfond-Lifschitz: kept[i] dice si la regla i sobrevive (sin sus not) */
export const reductKeeps = (rules: AspRule[], M: Set<string>) => rules.map((r) => !r.neg.some((a) => M.has(a)));

/** modelo mínimo del programa definido (las reglas que se conservan); violated = alguna restricción se dispara */
export function leastModel(rules: AspRule[], keep: boolean[]): { model: Set<string>; violated: number[]; order: string[] } {
  const M = new Set<string>();
  const order: string[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    rules.forEach((r, i) => {
      if (!keep[i] || !r.head) return;
      if (r.pos.every((a) => M.has(a)) && !M.has(r.head)) {
        M.add(r.head);
        order.push(r.head);
        changed = true;
      }
    });
  }
  const violated: number[] = [];
  rules.forEach((r, i) => {
    if (keep[i] && !r.head && r.pos.every((a) => M.has(a))) violated.push(i);
  });
  return { model: M, violated, order };
}

export function isStable(rules: AspRule[], M: Set<string>): boolean {
  const { model, violated } = leastModel(rules, reductKeeps(rules, M));
  if (violated.length) return false;
  if (model.size !== M.size) return false;
  for (const a of M) if (!model.has(a)) return false;
  return true;
}

const bodyTrue = (r: AspRule, M: Set<string>) => r.pos.every((a) => M.has(a)) && !r.neg.some((a) => M.has(a));

/** M es modelo clásico (satisface todas las reglas, leídas como implicaciones) */
export const isClassicalModel = (rules: AspRule[], M: Set<string>) => rules.every((r) => !bodyTrue(r, M) || (r.head !== null && M.has(r.head)));

/** M es modelo del completado de Clark: modelo clásico y cada átomo verdadero tiene una regla con cuerpo verdadero */
export const isSupported = (rules: AspRule[], M: Set<string>) =>
  isClassicalModel(rules, M) && [...M].every((a) => rules.some((r) => r.head === a && bodyTrue(r, M)));

export function allStable(rules: AspRule[], limit = 14): Set<string>[] | null {
  const atoms = aspAtoms(rules);
  if (atoms.length > limit) return null;
  const out: Set<string>[] = [];
  for (let mask = 0; mask < 1 << atoms.length; mask++) {
    const M = new Set(atoms.filter((_, i) => mask & (1 << i)));
    if (isStable(rules, M)) out.push(M);
  }
  return out.sort((a, b) => a.size - b.size || [...a].join().localeCompare([...b].join()));
}

/* ================================================================== */
/* 4. Taint con Datalog                                                */
/* ================================================================== */

export type Kind = 'sql' | 'html';
export const KINDS: Kind[] = ['sql', 'html'];

export interface FlowNode {
  id: string;
  label: string;
  short: string;
  role: 'source' | 'mid' | 'sink' | 'const';
  sinkKind?: Kind;
  x: number;
  y: number;
}

/* el mismo grafo que la celda del análisis de taint */
export const TAINT_NODES: FlowNode[] = [
  { id: 'q', label: 'req.args["q"]', short: 'q', role: 'source', x: 0.11, y: 0.17 },
  { id: 'term', label: 'term = q.strip()', short: 'term', role: 'mid', x: 0.36, y: 0.17 },
  { id: 'cfg', label: 'settings.TABLA', short: 'cfg', role: 'const', x: 0.36, y: 0.03 },
  { id: 'sql1', label: 'sql1 = "…LIKE" + term', short: 'sql1', role: 'mid', x: 0.62, y: 0.08 },
  { id: 'exec1', label: 'db.execute(sql1)', short: 'exec1', role: 'sink', sinkKind: 'sql', x: 0.88, y: 0.08 },
  { id: 'html1', label: 'html1 = "<h1>" + term', short: 'html1', role: 'mid', x: 0.62, y: 0.27 },
  { id: 'render1', label: 'render(html1)', short: 'render1', role: 'sink', sinkKind: 'html', x: 0.88, y: 0.27 },
  { id: 'uid', label: 'req.args["id"]', short: 'uid', role: 'source', x: 0.11, y: 0.5 },
  { id: 'n', label: 'n = int(uid)', short: 'n', role: 'mid', x: 0.36, y: 0.5 },
  { id: 'sql2', label: 'sql2 = "…id=" + str(n)', short: 'sql2', role: 'mid', x: 0.62, y: 0.5 },
  { id: 'exec2', label: 'db.execute(sql2)', short: 'exec2', role: 'sink', sinkKind: 'sql', x: 0.88, y: 0.5 },
  { id: 'txt', label: 'req.form["texto"]', short: 'txt', role: 'source', x: 0.11, y: 0.82 },
  { id: 'c2', label: 'c2 = escape_html(txt)', short: 'c2', role: 'mid', x: 0.36, y: 0.82 },
  { id: 'sql3', label: 'sql3 = "INSERT…" + c2', short: 'sql3', role: 'mid', x: 0.62, y: 0.73 },
  { id: 'exec3', label: 'db.execute(sql3)', short: 'exec3', role: 'sink', sinkKind: 'sql', x: 0.88, y: 0.73 },
  { id: 'render3', label: 'render(c2)', short: 'render3', role: 'sink', sinkKind: 'html', x: 0.88, y: 0.94 },
];

export const TAINT_FLOW: [string, string][] = [
  ['q', 'term'],
  ['term', 'sql1'],
  ['cfg', 'sql1'],
  ['sql1', 'exec1'],
  ['term', 'html1'],
  ['html1', 'render1'],
  ['uid', 'n'],
  ['n', 'sql2'],
  ['sql2', 'exec2'],
  ['txt', 'c2'],
  ['c2', 'sql3'],
  ['sql3', 'exec3'],
  ['c2', 'render3'],
];

/** sanitizadores por defecto: int() limpia para los dos sumideros; escape_html, solo para HTML */
export const DEFAULT_SAN: Record<string, Kind[]> = { n: ['sql', 'html'], c2: ['html'] };

export interface TaintFact {
  src: string;
  node: string;
  kind: Kind;
  iter: number;
}

/**
 * taint(S, S, K)  :- source(S), kind(K).
 * taint(S, W, K)  :- taint(S, V, K), flow(V, W), not sanitizes(W, K).
 * alert(S, T, K)  :- taint(S, T, K), sink(T, K).
 * Evaluación seminaive: iter = iteración en la que se deriva cada hecho (0 = los de las fuentes).
 */
export function runTaint(san: Record<string, Kind[]>, paramSinks: Set<string>) {
  const facts: TaintFact[] = [];
  const seen = new Set<string>();
  const add = (src: string, node: string, kind: Kind, iter: number, into: TaintFact[]) => {
    const k = `${src}|${node}|${kind}`;
    if (seen.has(k)) return;
    seen.add(k);
    const f = { src, node, kind, iter };
    facts.push(f);
    into.push(f);
  };
  let delta: TaintFact[] = [];
  for (const n of TAINT_NODES) if (n.role === 'source') for (const k of KINDS) add(n.id, n.id, k, 0, delta);
  let iter = 0;
  while (delta.length) {
    iter++;
    const next: TaintFact[] = [];
    for (const f of delta)
      for (const [v, w] of TAINT_FLOW)
        if (v === f.node && !(san[w] ?? []).includes(f.kind)) add(f.src, w, f.kind, iter, next);
    delta = next;
  }
  const alerts = facts
    .filter((f) => {
      const n = TAINT_NODES.find((x) => x.id === f.node)!;
      return n.role === 'sink' && n.sinkKind === f.kind && !paramSinks.has(n.id);
    })
    .map((f) => ({ src: f.src, sink: f.node, kind: f.kind }));
  // iteraciones con hechos nuevos, contando la 0 (las fuentes), como la celda
  return { facts, alerts, iterations: iter };
}
