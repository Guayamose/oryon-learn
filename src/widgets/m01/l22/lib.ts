// Utilidades de m01-l22: λ-cálculo simplemente tipado con productos y sumas, derivaciones de deducción natural
// (Curry-Howard), reducción β, un procedimiento de decisión de la lógica proposicional intuicionista (G4ip de
// Dyckhoff) y una búsqueda de pruebas primero el mejor con una política simulada y un verificador de tácticas.

/* ------------------------------------------------------------------ */
/* Tipos = proposiciones                                               */
/* ------------------------------------------------------------------ */

export type Ty =
  | { k: 'atom'; n: string }
  | { k: 'bot' }
  | { k: 'arr'; a: Ty; b: Ty }
  | { k: 'and'; a: Ty; b: Ty }
  | { k: 'or'; a: Ty; b: Ty };

export const atom = (n: string): Ty => ({ k: 'atom', n });
export const BOT: Ty = { k: 'bot' };
export const arr = (a: Ty, b: Ty): Ty => ({ k: 'arr', a, b });
export const and = (a: Ty, b: Ty): Ty => ({ k: 'and', a, b });
export const or = (a: Ty, b: Ty): Ty => ({ k: 'or', a, b });
export const neg = (a: Ty): Ty => arr(a, BOT);

/** Analiza "(A->B)->~B->~A", "A&B", "A|B", "⊥". Precedencia: ~ > & > | > ->, con -> asociativa a la derecha. */
export function parseTy(src: string): Ty {
  const toks = src.replace(/\s+/g, '').match(/->|[A-Z]|⊥|[~&|()]/g) ?? [];
  let i = 0;
  const peek = () => toks[i];
  const eat = (t: string) => {
    if (toks[i] !== t) throw new Error(`se esperaba ${t} en ${src}`);
    i++;
  };
  const un = (): Ty => {
    const t = toks[i++];
    if (t === '~') return neg(un());
    if (t === '⊥') return BOT;
    if (t === '(') {
      const r = imp();
      eat(')');
      return r;
    }
    if (t && /^[A-Z]$/.test(t)) return atom(t);
    throw new Error(`símbolo inesperado ${t} en ${src}`);
  };
  const conj = (): Ty => {
    const l = un();
    if (peek() === '&') {
      i++;
      return and(l, conj());
    }
    return l;
  };
  const disj = (): Ty => {
    const l = conj();
    if (peek() === '|') {
      i++;
      return or(l, disj());
    }
    return l;
  };
  const imp = (): Ty => {
    const l = disj();
    if (peek() === '->') {
      i++;
      return arr(l, imp());
    }
    return l;
  };
  const r = imp();
  if (i !== toks.length) throw new Error(`sobra texto en ${src}`);
  return r;
}

/** Clave canónica (con paréntesis completos). */
export function tyKey(t: Ty): string {
  switch (t.k) {
    case 'atom':
      return t.n;
    case 'bot':
      return '⊥';
    case 'arr':
      return `(${tyKey(t.a)}→${tyKey(t.b)})`;
    case 'and':
      return `(${tyKey(t.a)}∧${tyKey(t.b)})`;
    case 'or':
      return `(${tyKey(t.a)}∨${tyKey(t.b)})`;
  }
}
export const tyEq = (a: Ty, b: Ty) => tyKey(a) === tyKey(b);

const isNeg = (t: Ty): t is { k: 'arr'; a: Ty; b: Ty } => t.k === 'arr' && t.b.k === 'bot';

/** Texto Unicode con los paréntesis mínimos. Niveles: → 1, ∨ 2, ∧ 3, ¬ y átomos 4. */
export function tyStr(t: Ty, p = 0): string {
  const wrap = (s: string, lvl: number) => (p > lvl ? `(${s})` : s);
  switch (t.k) {
    case 'atom':
      return t.n;
    case 'bot':
      return '⊥';
    case 'arr':
      if (isNeg(t)) return `¬${tyStr(t.a, 4)}`;
      return wrap(`${tyStr(t.a, 2)} → ${tyStr(t.b, 1)}`, 1);
    case 'or':
      return wrap(`${tyStr(t.a, 3)} ∨ ${tyStr(t.b, 2)}`, 2);
    case 'and':
      return wrap(`${tyStr(t.a, 4)} ∧ ${tyStr(t.b, 3)}`, 3);
  }
}

/** Lo mismo en LaTeX. */
export function tyTex(t: Ty, p = 0): string {
  const wrap = (s: string, lvl: number) => (p > lvl ? `(${s})` : s);
  switch (t.k) {
    case 'atom':
      return t.n;
    case 'bot':
      return '\\bot';
    case 'arr':
      if (isNeg(t)) return `\\lnot ${tyTex(t.a, 4)}`;
      return wrap(`${tyTex(t.a, 2)} \\to ${tyTex(t.b, 1)}`, 1);
    case 'or':
      return wrap(`${tyTex(t.a, 3)} \\lor ${tyTex(t.b, 2)}`, 2);
    case 'and':
      return wrap(`${tyTex(t.a, 4)} \\land ${tyTex(t.b, 3)}`, 3);
  }
}

/* ------------------------------------------------------------------ */
/* Términos = pruebas                                                  */
/* ------------------------------------------------------------------ */

export type Tm =
  | { k: 'var'; x: string }
  | { k: 'lam'; x: string; ty: Ty; body: Tm }
  | { k: 'app'; f: Tm; a: Tm }
  | { k: 'pair'; a: Tm; b: Tm }
  | { k: 'fst'; p: Tm }
  | { k: 'snd'; p: Tm }
  | { k: 'inl'; t: Tm; other: Ty }
  | { k: 'inr'; t: Tm; other: Ty }
  | { k: 'case'; s: Tm; x: string; l: Tm; y: string; r: Tm }
  | { k: 'abort'; t: Tm; ty: Ty }
  | { k: 'hole'; id: number; ty: Ty };

export const V = (x: string): Tm => ({ k: 'var', x });
export const Lam = (x: string, ty: Ty, body: Tm): Tm => ({ k: 'lam', x, ty, body });
export const App = (f: Tm, a: Tm): Tm => ({ k: 'app', f, a });
export const Pair = (a: Tm, b: Tm): Tm => ({ k: 'pair', a, b });
export const Fst = (p: Tm): Tm => ({ k: 'fst', p });
export const Snd = (p: Tm): Tm => ({ k: 'snd', p });
export const Inl = (t: Tm, other: Ty): Tm => ({ k: 'inl', t, other });
export const Inr = (other: Ty, t: Tm): Tm => ({ k: 'inr', t, other });
export const Case = (s: Tm, x: string, l: Tm, y: string, r: Tm): Tm => ({ k: 'case', s, x, l, y, r });
export const Hole = (id: number, ty: Ty): Tm => ({ k: 'hole', id, ty });

export interface Bind {
  x: string;
  ty: Ty;
}
export type Ctx = Bind[];

const lookup = (ctx: Ctx, x: string) => {
  for (let i = ctx.length - 1; i >= 0; i--) if (ctx[i].x === x) return ctx[i].ty;
  return null;
};

/** Hijos de un término en el orden en que aparecen en el árbol (y en el texto). */
export function kids(t: Tm): Tm[] {
  switch (t.k) {
    case 'lam':
      return [t.body];
    case 'app':
      return [t.f, t.a];
    case 'pair':
      return [t.a, t.b];
    case 'fst':
    case 'snd':
      return [t.p];
    case 'inl':
    case 'inr':
    case 'abort':
      return [t.t];
    case 'case':
      return [t.s, t.l, t.r];
    default:
      return [];
  }
}

/** Inferencia de tipos (verificador). Lanza Error con un mensaje legible si el término está mal tipado. */
export function infer(ctx: Ctx, t: Tm): Ty {
  switch (t.k) {
    case 'var': {
      const ty = lookup(ctx, t.x);
      if (!ty) throw new Error(`variable sin ligar: ${t.x}`);
      return ty;
    }
    case 'hole':
      return t.ty;
    case 'lam':
      return arr(t.ty, infer([...ctx, { x: t.x, ty: t.ty }], t.body));
    case 'app': {
      const f = infer(ctx, t.f);
      const a = infer(ctx, t.a);
      if (f.k !== 'arr') throw new Error(`se aplica algo de tipo ${tyStr(f)}, que no es una función`);
      if (!tyEq(f.a, a)) throw new Error(`argumento de tipo ${tyStr(a)} donde se esperaba ${tyStr(f.a)}`);
      return f.b;
    }
    case 'pair':
      return and(infer(ctx, t.a), infer(ctx, t.b));
    case 'fst':
    case 'snd': {
      const p = infer(ctx, t.p);
      if (p.k !== 'and') throw new Error(`proyección de algo de tipo ${tyStr(p)}`);
      return t.k === 'fst' ? p.a : p.b;
    }
    case 'inl':
      return or(infer(ctx, t.t), t.other);
    case 'inr':
      return or(t.other, infer(ctx, t.t));
    case 'case': {
      const s = infer(ctx, t.s);
      if (s.k !== 'or') throw new Error(`case sobre algo de tipo ${tyStr(s)}`);
      const l = infer([...ctx, { x: t.x, ty: s.a }], t.l);
      const r = infer([...ctx, { x: t.y, ty: s.b }], t.r);
      if (!tyEq(l, r)) throw new Error(`las ramas del case tienen tipos distintos: ${tyStr(l)} y ${tyStr(r)}`);
      return l;
    }
    case 'abort': {
      const b = infer(ctx, t.t);
      if (b.k !== 'bot') throw new Error(`abort de algo de tipo ${tyStr(b)}`);
      return t.ty;
    }
  }
}

export function freeVars(t: Tm, acc = new Set<string>(), bound: string[] = []): Set<string> {
  switch (t.k) {
    case 'var':
      if (!bound.includes(t.x)) acc.add(t.x);
      return acc;
    case 'lam':
      return freeVars(t.body, acc, [...bound, t.x]);
    case 'case':
      freeVars(t.s, acc, bound);
      freeVars(t.l, acc, [...bound, t.x]);
      return freeVars(t.r, acc, [...bound, t.y]);
    default:
      for (const c of kids(t)) freeVars(c, acc, bound);
      return acc;
  }
}

export function allNames(t: Tm, acc = new Set<string>()): Set<string> {
  if (t.k === 'var') acc.add(t.x);
  if (t.k === 'lam') acc.add(t.x);
  if (t.k === 'case') {
    acc.add(t.x);
    acc.add(t.y);
  }
  for (const c of kids(t)) allNames(c, acc);
  return acc;
}

const freshen = (x: string, avoid: Set<string>) => {
  let y = x;
  while (avoid.has(y)) y += '′';
  return y;
};

/** Sustitución t[x := s] que evita la captura renombrando ligaduras. */
export function subst(t: Tm, x: string, s: Tm): Tm {
  const fvs = freeVars(s);
  const go = (u: Tm): Tm => {
    switch (u.k) {
      case 'var':
        return u.x === x ? s : u;
      case 'hole':
        return u;
      case 'lam': {
        if (u.x === x) return u;
        if (fvs.has(u.x)) {
          const y = freshen(u.x, new Set([...fvs, ...allNames(u.body), x]));
          return Lam(y, u.ty, go(subst(u.body, u.x, V(y))));
        }
        return Lam(u.x, u.ty, go(u.body));
      }
      case 'case': {
        const branch = (b: string, body: Tm): [string, Tm] => {
          if (b === x) return [b, body];
          if (fvs.has(b)) {
            const y = freshen(b, new Set([...fvs, ...allNames(body), x]));
            return [y, go(subst(body, b, V(y)))];
          }
          return [b, go(body)];
        };
        const [bx, l] = branch(u.x, u.l);
        const [by, r] = branch(u.y, u.r);
        return Case(go(u.s), bx, l, by, r);
      }
      case 'app':
        return App(go(u.f), go(u.a));
      case 'pair':
        return Pair(go(u.a), go(u.b));
      case 'fst':
        return Fst(go(u.p));
      case 'snd':
        return Snd(go(u.p));
      case 'inl':
        return Inl(go(u.t), u.other);
      case 'inr':
        return Inr(u.other, go(u.t));
      case 'abort':
        return { k: 'abort', t: go(u.t), ty: u.ty };
    }
  };
  return go(t);
}

/** ¿Es t un desvío (introducción seguida inmediatamente de eliminación)? */
export function isRedex(t: Tm): boolean {
  return (
    (t.k === 'app' && t.f.k === 'lam') ||
    ((t.k === 'fst' || t.k === 'snd') && t.p.k === 'pair') ||
    (t.k === 'case' && (t.s.k === 'inl' || t.s.k === 'inr'))
  );
}

function contract(t: Tm): Tm {
  if (t.k === 'app' && t.f.k === 'lam') return subst(t.f.body, t.f.x, t.a);
  if (t.k === 'fst' && t.p.k === 'pair') return t.p.a;
  if (t.k === 'snd' && t.p.k === 'pair') return t.p.b;
  if (t.k === 'case' && t.s.k === 'inl') return subst(t.l, t.x, t.s.t);
  if (t.k === 'case' && t.s.k === 'inr') return subst(t.r, t.y, t.s.t);
  return t;
}

function rebuild(t: Tm, cs: Tm[]): Tm {
  switch (t.k) {
    case 'lam':
      return { ...t, body: cs[0] };
    case 'app':
      return { ...t, f: cs[0], a: cs[1] };
    case 'pair':
      return { ...t, a: cs[0], b: cs[1] };
    case 'fst':
    case 'snd':
      return { ...t, p: cs[0] };
    case 'inl':
    case 'inr':
    case 'abort':
      return { ...t, t: cs[0] };
    case 'case':
      return { ...t, s: cs[0], l: cs[1], r: cs[2] };
    default:
      return t;
  }
}

/** Camino (p. ej. "r.0.1") del primer desvío en orden normal (el más externo y a la izquierda), o null. */
export function firstRedex(t: Tm, path = 'r'): string | null {
  if (isRedex(t)) return path;
  const cs = kids(t);
  for (let i = 0; i < cs.length; i++) {
    const p = firstRedex(cs[i], `${path}.${i}`);
    if (p) return p;
  }
  return null;
}

/** Un paso de reducción en orden normal. Devuelve null si t ya es normal. */
export function stepBeta(t: Tm): Tm | null {
  if (isRedex(t)) return contract(t);
  const cs = kids(t);
  for (let i = 0; i < cs.length; i++) {
    const r = stepBeta(cs[i]);
    if (r) {
      const n = [...cs];
      n[i] = r;
      return rebuild(t, n);
    }
  }
  return null;
}

export function countRedexes(t: Tm): number {
  return (isRedex(t) ? 1 : 0) + kids(t).reduce((s, c) => s + countRedexes(c), 0);
}
export function size(t: Tm): number {
  return 1 + kids(t).reduce((s, c) => s + size(c), 0);
}
export function height(t: Tm): number {
  return 1 + Math.max(0, ...kids(t).map(height));
}

/* ------------------------------------------------------------------ */
/* Derivación en deducción natural correspondiente a un término        */
/* ------------------------------------------------------------------ */

export interface DNode {
  path: string;
  /** etiqueta LaTeX de la regla */
  rule: string;
  ty: Ty;
  ctx: Ctx;
  kids: DNode[];
  leaf?: 'hyp' | 'disch' | 'hole';
  name?: string;
  holeId?: number;
  /** eliminación de un desvío */
  redex?: boolean;
}

/** Nombre de variable en LaTeX: a′ -> a' */
export const nameTex = (x: string) => x.replace(/′/g, "'");

export function derive(t: Tm, ctx: Ctx = [], bound: Set<string> = new Set(), path = 'r'): DNode {
  const ty = infer(ctx, t);
  const base = { path, ty, ctx, redex: isRedex(t) };
  const sub = (u: Tm, i: number, c = ctx, b = bound) => derive(u, c, b, `${path}.${i}`);
  switch (t.k) {
    case 'var':
      return { ...base, rule: '', kids: [], leaf: bound.has(t.x) ? 'disch' : 'hyp', name: t.x };
    case 'hole':
      return { ...base, rule: '', kids: [], leaf: 'hole', holeId: t.id };
    case 'lam':
      return { ...base, rule: `{\\to}\\mathrm{I}^{${nameTex(t.x)}}`, kids: [sub(t.body, 0, [...ctx, { x: t.x, ty: t.ty }], new Set([...bound, t.x]))] };
    case 'app':
      return { ...base, rule: '{\\to}\\mathrm{E}', kids: [sub(t.f, 0), sub(t.a, 1)] };
    case 'pair':
      return { ...base, rule: '{\\land}\\mathrm{I}', kids: [sub(t.a, 0), sub(t.b, 1)] };
    case 'fst':
      return { ...base, rule: '{\\land}\\mathrm{E}_1', kids: [sub(t.p, 0)] };
    case 'snd':
      return { ...base, rule: '{\\land}\\mathrm{E}_2', kids: [sub(t.p, 0)] };
    case 'inl':
      return { ...base, rule: '{\\lor}\\mathrm{I}_1', kids: [sub(t.t, 0)] };
    case 'inr':
      return { ...base, rule: '{\\lor}\\mathrm{I}_2', kids: [sub(t.t, 0)] };
    case 'abort':
      return { ...base, rule: '{\\bot}\\mathrm{E}', kids: [sub(t.t, 0)] };
    case 'case': {
      const s = infer(ctx, t.s);
      const [A, B] = s.k === 'or' ? [s.a, s.b] : [BOT, BOT];
      return {
        ...base,
        rule: `{\\lor}\\mathrm{E}^{${nameTex(t.x)},${nameTex(t.y)}}`,
        kids: [sub(t.s, 0), sub(t.l, 1, [...ctx, { x: t.x, ty: A }], new Set([...bound, t.x])), sub(t.r, 2, [...ctx, { x: t.y, ty: B }], new Set([...bound, t.y]))],
      };
    }
  }
}

/** Huecos abiertos de un término, de izquierda a derecha, con su contexto. */
export function holes(t: Tm, ctx: Ctx = []): { id: number; ty: Ty; ctx: Ctx; path: string }[] {
  const out: { id: number; ty: Ty; ctx: Ctx; path: string }[] = [];
  const walk = (d: DNode) => {
    if (d.leaf === 'hole') out.push({ id: d.holeId!, ty: d.ty, ctx: d.ctx, path: d.path });
    d.kids.forEach(walk);
  };
  walk(derive(t, ctx));
  return out;
}

export function fillHole(t: Tm, id: number, r: Tm): Tm {
  if (t.k === 'hole') return t.id === id ? r : t;
  const cs = kids(t);
  if (!cs.length) return t;
  return rebuild(t, cs.map((c) => fillHole(c, id, r)));
}

/* ------------------------------------------------------------------ */
/* Movimientos del constructor dirigido por el objetivo                */
/* ------------------------------------------------------------------ */

export interface Move {
  /** nombre de la regla, para el botón */
  rule: string;
  /** descripción con $...$ */
  label: string;
  build: Tm;
  /** ids de hueco nuevos que crea */
  newHoles: number;
}

/** Nombre libre según el tipo: a, b... para átomos; f, g... para implicaciones; p, q para conjunciones. */
export function freshName(ty: Ty, used: Set<string>): string {
  const pool =
    ty.k === 'atom'
      ? [ty.n.toLowerCase()]
      : ty.k === 'arr'
        ? ty.b.k === 'bot'
          ? ['n', 'm']
          : ['f', 'g', 'h', 'k']
        : ty.k === 'and'
          ? ['p', 'q']
          : ty.k === 'or'
            ? ['s', 'w']
            : ['z'];
  for (const c of pool) if (!used.has(c)) return c;
  return freshen(pool[0], used);
}

/** Todos los movimientos aplicables a un hueco de tipo goal en el contexto ctx. */
export function movesFor(goal: Ty, ctx: Ctx, used: Set<string>, nextId: number): Move[] {
  const moves: Move[] = [];
  let id = nextId;
  const H = (ty: Ty) => Hole(id++, ty);
  const add = (rule: string, label: string, mk: () => Tm) => {
    id = nextId;
    const build = mk();
    moves.push({ rule, label, build, newHoles: id - nextId });
  };
  if (goal.k === 'arr') {
    const x = freshName(goal.a, used);
    add('→I', `suponer $${tyTex(goal.a)}$ como $${nameTex(x)}$`, () => Lam(x, goal.a, H(goal.b)));
  }
  if (goal.k === 'and') add('∧I', 'demostrar las dos partes', () => Pair(H(goal.a), H(goal.b)));
  if (goal.k === 'or') {
    add('∨I₁', `demostrar el lado izquierdo, $${tyTex(goal.a)}$`, () => Inl(H(goal.a), goal.b));
    add('∨I₂', `demostrar el lado derecho, $${tyTex(goal.b)}$`, () => Inr(goal.a, H(goal.b)));
  }
  // eliminaciones: caminos desde cada hipótesis por aplicaciones y proyecciones
  const seen = new Set<string>();
  for (const h of [...ctx].reverse()) {
    if (seen.has(h.x)) continue;
    seen.add(h.x);
    type Step = { kind: 'app'; ty: Ty } | { kind: 'fst' } | { kind: 'snd' };
    const paths: { steps: Step[]; ty: Ty }[] = [];
    const walk = (ty: Ty, steps: Step[], depth: number) => {
      paths.push({ steps, ty });
      if (depth > 4) return;
      if (ty.k === 'arr') walk(ty.b, [...steps, { kind: 'app', ty: ty.a }], depth + 1);
      if (ty.k === 'and') {
        walk(ty.a, [...steps, { kind: 'fst' }], depth + 1);
        walk(ty.b, [...steps, { kind: 'snd' }], depth + 1);
      }
    };
    walk(h.ty, [], 0);
    const realize = (steps: Step[]) => {
      let t: Tm = V(h.x);
      for (const s of steps) t = s.kind === 'app' ? App(t, H(s.ty)) : s.kind === 'fst' ? Fst(t) : Snd(t);
      return t;
    };
    const ruleOf = (steps: Step[]) => {
      if (!steps.length) return 'hipótesis';
      const last = steps[steps.length - 1];
      return last.kind === 'app' ? '→E' : last.kind === 'fst' ? '∧E₁' : '∧E₂';
    };
    const descr = (steps: Step[]) => {
      const nApp = steps.filter((s) => s.kind === 'app').length;
      const n = nameTex(h.x);
      if (!steps.length) return `usar $${n}$`;
      if (nApp === steps.length) return `aplicar $${n}$ (${nApp === 1 ? 'un argumento' : `${nApp} argumentos`})`;
      return `eliminar $${n}$ (${steps.map((s) => (s.kind === 'app' ? 'aplicar' : s.kind === 'fst' ? 'izquierda' : 'derecha')).join(', ')})`;
    };
    for (const p of paths) {
      if (tyEq(p.ty, goal)) add(ruleOf(p.steps), descr(p.steps), () => realize(p.steps));
      else if (p.ty.k === 'or') {
        const A = p.ty.a;
        const B = p.ty.b;
        add('∨E', `casos sobre $${tyTex(p.ty)}$${p.steps.length ? ` (desde $${nameTex(h.x)}$)` : ''}`, () => {
          const s = realize(p.steps);
          const u2 = new Set(used);
          const x = freshName(A, u2);
          u2.add(x);
          const y = freshName(B, u2);
          return Case(s, x, H(goal), y, H(goal));
        });
      } else if (p.ty.k === 'bot' && goal.k !== 'bot') {
        add('⊥E', `de $\\bot$ ($${nameTex(h.x)}$) se sigue cualquier cosa`, () => ({ k: 'abort', t: realize(p.steps), ty: goal }));
      }
    }
  }
  return moves;
}

/* ------------------------------------------------------------------ */
/* Decisión de la lógica intuicionista: cálculo G4ip (Dyckhoff, 1992)  */
/* ------------------------------------------------------------------ */

const memoG4 = new Map<string, boolean>();

/** ¿Es demostrable Γ ⇒ goal en lógica proposicional intuicionista? Correcto, completo y siempre termina. */
export function provable(ctx: Ty[], goal: Ty): boolean {
  const uniq = new Map<string, Ty>();
  for (const h of ctx) uniq.set(tyKey(h), h);
  const G = [...uniq.values()];
  const key = [...uniq.keys()].sort().join(',') + '⇒' + tyKey(goal);
  const hit = memoG4.get(key);
  if (hit !== undefined) return hit;
  memoG4.set(key, false); // la terminación de G4ip garantiza que no se consulta un ciclo; por seguridad
  const res = g4(G, goal);
  memoG4.set(key, res);
  return res;
}

function g4(G: Ty[], goal: Ty): boolean {
  const without = (i: number) => G.filter((_, j) => j !== i);
  const has = (t: Ty) => G.some((h) => tyEq(h, t));
  // reglas invertibles a la izquierda
  for (let i = 0; i < G.length; i++) {
    const h = G[i];
    if (h.k === 'bot') return true;
    if (h.k === 'and') return provable([...without(i), h.a, h.b], goal);
    if (h.k === 'or') return provable([...without(i), h.a], goal) && provable([...without(i), h.b], goal);
    if (h.k === 'arr') {
      const a = h.a;
      if (a.k === 'atom' && has(a)) return provable([...without(i), h.b], goal);
      if (a.k === 'bot') return provable(without(i), goal);
      if (a.k === 'and') return provable([...without(i), arr(a.a, arr(a.b, h.b))], goal);
      if (a.k === 'or') return provable([...without(i), arr(a.a, h.b), arr(a.b, h.b)], goal);
    }
  }
  if (goal.k === 'atom' && has(goal)) return true;
  // reglas invertibles a la derecha
  if (goal.k === 'arr') return provable([...G, goal.a], goal.b);
  if (goal.k === 'and') return provable(G, goal.a) && provable(G, goal.b);
  // reglas no invertibles
  if (goal.k === 'or' && (provable(G, goal.a) || provable(G, goal.b))) return true;
  for (let i = 0; i < G.length; i++) {
    const h = G[i];
    if (h.k === 'arr' && h.a.k === 'arr') {
      const c = h.a.a;
      const d = h.a.b;
      const rest = without(i);
      if (provable([...rest, arr(d, h.b)], arr(c, d)) && provable([...rest, h.b], goal)) return true;
    }
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Tácticas, verificador y búsqueda primero el mejor                   */
/* ------------------------------------------------------------------ */

export interface Hyp {
  n: string;
  ty: Ty;
}
export interface Goal {
  hyps: Hyp[];
  target: Ty;
}
export type PState = Goal[];

export type Tactic =
  | { t: 'intro' }
  | { t: 'constructor' }
  | { t: 'left' }
  | { t: 'right' }
  | { t: 'exfalso' }
  | { t: 'contradiction' }
  | { t: 'exact'; h: string }
  | { t: 'apply'; h: string }
  | { t: 'cases'; h: string };

export const tacStr = (c: Tactic) => ('h' in c ? `${c.t} ${c.h}` : c.t);

const nextName = (g: Goal) => {
  let m = 0;
  for (const h of g.hyps) {
    const k = Number(h.n.slice(1));
    if (Number.isFinite(k)) m = Math.max(m, k);
  }
  return `h${m + 1}`;
};

/** Todas las tácticas sintácticamente posibles sobre el primer objetivo (válidas o no). */
export function candidates(s: PState): Tactic[] {
  const g = s[0];
  const out: Tactic[] = [{ t: 'intro' }, { t: 'constructor' }, { t: 'left' }, { t: 'right' }, { t: 'exfalso' }, { t: 'contradiction' }];
  for (const h of g.hyps) out.push({ t: 'exact', h: h.n }, { t: 'apply', h: h.n }, { t: 'cases', h: h.n });
  return out;
}

/** El verificador: ejecuta una táctica. Devuelve el nuevo estado o el error que daría el asistente. */
export function runTactic(s: PState, c: Tactic): PState | { error: string } {
  const [g, ...rest] = s;
  const T = g.target;
  const find = (n: string) => g.hyps.find((h) => h.n === n);
  switch (c.t) {
    case 'intro':
      if (T.k !== 'arr') return { error: 'intro: el objetivo no es una implicación' };
      return [{ hyps: [...g.hyps, { n: nextName(g), ty: T.a }], target: T.b }, ...rest];
    case 'constructor':
      if (T.k !== 'and') return { error: 'constructor: el objetivo no es una conjunción' };
      return [{ hyps: g.hyps, target: T.a }, { hyps: g.hyps, target: T.b }, ...rest];
    case 'left':
    case 'right':
      if (T.k !== 'or') return { error: `${c.t}: el objetivo no es una disyunción` };
      return [{ hyps: g.hyps, target: c.t === 'left' ? T.a : T.b }, ...rest];
    case 'exfalso':
      if (T.k === 'bot') return { error: 'exfalso: el objetivo ya es ⊥' };
      return [{ hyps: g.hyps, target: BOT }, ...rest];
    case 'contradiction': {
      const ok = g.hyps.some((h) => h.ty.k === 'bot' || g.hyps.some((k) => tyEq(k.ty, neg(h.ty))));
      return ok ? rest : { error: 'contradiction: no hay ⊥ ni un par P, ¬P entre las hipótesis' };
    }
    case 'exact': {
      const h = find(c.h)!;
      return tyEq(h.ty, T) ? rest : { error: `exact ${c.h}: tiene tipo ${tyStr(h.ty)}, se esperaba ${tyStr(T)}` };
    }
    case 'apply': {
      const h = find(c.h)!;
      const args: Ty[] = [];
      let ty = h.ty;
      for (;;) {
        if (tyEq(ty, T)) return [...args.map((a) => ({ hyps: g.hyps, target: a })), ...rest];
        if (ty.k !== 'arr') return { error: `apply ${c.h}: su conclusión no unifica con ${tyStr(T)}` };
        args.push(ty.a);
        ty = ty.b;
      }
    }
    case 'cases': {
      const h = find(c.h)!;
      const others = g.hyps.filter((k) => k.n !== c.h);
      if (h.ty.k === 'bot') return rest;
      if (h.ty.k === 'and') {
        const n1 = nextName(g);
        const n2 = `h${Number(n1.slice(1)) + 1}`;
        return [{ hyps: [...others, { n: n1, ty: h.ty.a }, { n: n2, ty: h.ty.b }], target: T }, ...rest];
      }
      if (h.ty.k === 'or') {
        return [{ hyps: [...others, { n: c.h, ty: h.ty.a }], target: T }, { hyps: [...others, { n: c.h, ty: h.ty.b }], target: T }, ...rest];
      }
      return { error: `cases ${c.h}: ${tyStr(h.ty)} no es ∧, ∨ ni ⊥` };
    }
  }
}

export const stateKey = (s: PState) => s.map((g) => g.hyps.map((h) => tyKey(h.ty)).sort().join(',') + '⊢' + tyKey(g.target)).join(' ; ');
export const goalProvable = (g: Goal) => provable(g.hyps.map((h) => h.ty), g.target);

/** Hash FNV-1a de 32 bits: ruido reproducible por (semilla, estado, táctica). */
function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
function unit(seed: number, s: string) {
  let a = (hash(s) ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0;
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967297;
}
const gauss = (seed: number, s: string) => {
  const u = unit(seed, s + '#u');
  const v = unit(seed, s + '#v');
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

export interface SNode {
  id: number;
  parent: number | null;
  depth: number;
  tac: string;
  state: PState | null;
  logp: number;
  prob: number;
  status: 'open' | 'expanded' | 'rejected' | 'dup' | 'proved';
  err?: string;
  /** orden de la llamada al verificador que lo creó (0 para la raíz) */
  call: number;
  /** llamada en la que se expandió */
  expandedAt?: number;
  children: number[];
}

export interface SearchResult {
  nodes: SNode[];
  calls: number;
  solvedAt: number | null;
  proof: number | null;
}

/**
 * Búsqueda primero el mejor al estilo de GPT-f, sobre pares (estado, táctica): la prioridad de probar la táctica c en
 * el nodo n es log p(n) + log π(c | n), la log-probabilidad acumulada del camino. Cada extracción es una llamada al
 * verificador, que ejecuta la táctica: si falla, la rama se poda; si da un estado ya visto, se descarta.
 * Política simulada: logit = q·(3·[lleva a objetivos demostrables] + 1.5·[es válida]) + 0.8·ruido(semilla).
 * Con q = 0 es ruido puro; con q = 1 casi un oráculo, pero no del todo: no sabe cuál es la prueba más corta.
 */
export function search(theorem: Ty, q: number, seed: number, budget: number, maxDepth = 14): SearchResult {
  const nodes: SNode[] = [{ id: 0, parent: null, depth: 0, tac: '', state: [{ hyps: [], target: theorem }], logp: 0, prob: 1, status: 'open', call: 0, children: [] }];
  const seen = new Set<string>([stateKey(nodes[0].state!)]);
  const frontier: { node: number; tac: Tactic; p: number; prio: number }[] = [];
  const evaluate = (n: SNode) => {
    if (n.depth >= maxDepth) return;
    const st = n.state!;
    const sk = stateKey(st);
    const cands = candidates(st);
    const logits = cands.map((c) => {
      const r = runTactic(st, c);
      const valid = Array.isArray(r);
      const good = valid && r.every(goalProvable);
      return q * (3 * +good + 1.5 * +valid) + 0.8 * gauss(seed, sk + '|' + tacStr(c));
    });
    const mx = Math.max(...logits);
    const ex = logits.map((l) => Math.exp(l - mx));
    const Z = ex.reduce((x, y) => x + y, 0);
    cands.forEach((c, i) => frontier.push({ node: n.id, tac: c, p: ex[i] / Z, prio: n.logp + Math.log(ex[i] / Z) }));
  };
  evaluate(nodes[0]);
  let calls = 0;
  while (calls < budget && frontier.length) {
    let bi = 0;
    for (let i = 1; i < frontier.length; i++) if (frontier[i].prio > frontier[bi].prio) bi = i;
    const e = frontier.splice(bi, 1)[0];
    const n = nodes[e.node];
    calls++;
    if (n.status === 'open') {
      n.status = 'expanded';
      n.expandedAt = calls;
    }
    const r = runTactic(n.state!, e.tac);
    const child: SNode = { id: nodes.length, parent: n.id, depth: n.depth + 1, tac: tacStr(e.tac), state: null, logp: e.prio, prob: e.p, status: 'open', call: calls, children: [] };
    nodes.push(child);
    n.children.push(child.id);
    if (!Array.isArray(r)) {
      child.status = 'rejected';
      child.err = r.error;
      continue;
    }
    child.state = r;
    if (r.length === 0) {
      child.status = 'proved';
      return { nodes, calls, solvedAt: calls, proof: child.id };
    }
    const key = stateKey(r);
    if (seen.has(key)) {
      child.status = 'dup';
      continue;
    }
    seen.add(key);
    evaluate(child);
  }
  return { nodes, calls, solvedAt: null, proof: null };
}

/** Tácticas del camino de la raíz a un nodo. */
export function proofScript(res: SearchResult, id: number): string[] {
  const out: string[] = [];
  let n: SNode | undefined = res.nodes[id];
  while (n && n.parent !== null) {
    out.push(n.tac);
    n = res.nodes[n.parent];
  }
  return out.reverse();
}

/** Teoremas de la batería de búsqueda (todos demostrables salvo Peirce). */
export const SUITE: { id: string; src: string; label: string }[] = [
  { id: 'comp', src: '(A->B)->(B->C)->A->C', label: 'composición' },
  { id: 'andc', src: 'A&B->B&A', label: '∧ conmutativa' },
  { id: 'orc', src: 'A|B->B|A', label: '∨ conmutativa' },
  { id: 'curry', src: '(A->B->C)->A&B->C', label: 'descurrificar' },
  { id: 'uncurry', src: '(A&B->C)->A->B->C', label: 'currificar' },
  { id: 'cases', src: '(A->C)->(B->C)->A|B->C', label: 'casos' },
  { id: 'contra', src: '(A->B)->~B->~A', label: 'contrarrecíproco' },
  { id: 'nnlem', src: '~~(A|~A)', label: 'doble negación del tercero excluido' },
  { id: 'dist', src: 'A|B&C->(A|B)&(A|C)', label: 'distributiva' },
  { id: 'demorgan', src: '~(A|B)->~A&~B', label: 'De Morgan' },
  { id: 'pair', src: '(A->B)&(A->C)->A->B&C', label: 'par de funciones' },
];
export const PEIRCE = { id: 'peirce', src: '((A->B)->A)->A', label: 'ley de Peirce (no demostrable)' };
