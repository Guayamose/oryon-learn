/*
  Utilidades de m10-l16: términos de primer orden, unificación (Robinson y Martelli-Montanari),
  resolución con factorización y selección, subsunción, el bucle de la cláusula dada y la
  saturación de Herbrand. Es un port fiel del demostrador de las celdas de la lección (mismas
  reglas, mismo orden de exploración y mismos desempates), para que las cifras coincidan.
  Convención de TPTP: una variable empieza por mayúscula; constantes, funciones y predicados, por minúscula.
*/

export interface App {
  f: string;
  a: Term[];
}
export type Term = string | App; // string = variable
export interface Lit {
  pos: boolean;
  atom: App;
}
export type Clause = Lit[];
export type Subst = Map<string, Term>;

export const isVar = (t: Term): t is string => typeof t === 'string';

/* ------------------------------------------------------------------ */
/* Lectura y escritura                                                 */
/* ------------------------------------------------------------------ */

function tokenize(s: string): string[] {
  const re = /\s*(<=>|=>|[()\[\],:~&|!?¬∨]|[A-Za-z_][A-Za-z0-9_']*)/y;
  const out: string[] = [];
  let pos = 0;
  const src = s.trim();
  while (pos < src.length) {
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) throw new Error(`no entiendo «${src.slice(pos, pos + 8)}»`);
    out.push(m[1]);
    pos = re.lastIndex;
    while (pos < src.length && /\s/.test(src[pos])) pos++;
  }
  return out;
}

class Reader {
  i = 0;
  tk: string[];
  constructor(tk: string[]) {
    this.tk = tk;
  }
  peek() {
    return this.tk[this.i];
  }
  take(expected?: string) {
    const t = this.tk[this.i];
    if (t === undefined) throw new Error(expected ? `falta «${expected}»` : 'la expresión termina antes de tiempo');
    if (expected && t !== expected) throw new Error(`esperaba «${expected}» y encontré «${t}»`);
    this.i++;
    return t;
  }
  term(): Term {
    const name = this.take();
    if (!/^[A-Za-z_]/.test(name)) throw new Error(`esperaba un nombre y encontré «${name}»`);
    if (this.peek() !== '(') return /^[A-Z_]/.test(name) ? name : { f: name, a: [] };
    if (/^[A-Z_]/.test(name)) throw new Error(`«${name}» es una variable: no puede llevar argumentos`);
    this.take('(');
    const a = [this.term()];
    while (this.peek() === ',') {
      this.take(',');
      a.push(this.term());
    }
    this.take(')');
    return { f: name, a };
  }
}

export function parseTerm(s: string): Term {
  const r = new Reader(tokenize(s));
  const t = r.term();
  if (r.i !== r.tk.length) throw new Error(`sobra «${r.tk.slice(r.i).join(' ')}»`);
  return t;
}

/** Cláusula en sintaxis cnf de TPTP: "~p(X) | q(f(X), a)". */
export function parseClause(s: string): Clause {
  const r = new Reader(tokenize(s));
  const lits: Clause = [];
  if (r.tk.length === 1 && (r.tk[0] === '□' || r.tk[0] === '$false')) return [];
  for (;;) {
    let pos = true;
    while (r.peek() === '~' || r.peek() === '¬') {
      r.take();
      pos = !pos;
    }
    const t = r.term();
    if (isVar(t)) throw new Error(`un literal no puede ser una variable («${t}»)`);
    lits.push({ pos, atom: t });
    if (r.peek() === undefined) break;
    const op = r.take();
    if (op !== '|' && op !== '∨') throw new Error(`esperaba «|» y encontré «${op}»`);
  }
  return lits;
}

export function show(t: Term): string {
  if (isVar(t)) return t;
  return t.a.length === 0 ? t.f : `${t.f}(${t.a.map(show).join(', ')})`;
}
export const showLit = (l: Lit) => (l.pos ? '' : '¬') + show(l.atom);
export const showClause = (C: Clause) => (C.length === 0 ? '□' : C.map(showLit).join(' ∨ '));

/* ------------------------------------------------------------------ */
/* Sustituciones y unificación (Robinson, sustitución triangular)      */
/* ------------------------------------------------------------------ */

export function walk(t: Term, s: Subst, guard = 0): Term {
  while (isVar(t) && s.has(t) && guard++ < 10000) t = s.get(t)!;
  return t;
}

export function occurs(v: string, t: Term, s: Subst): boolean {
  t = walk(t, s);
  if (isVar(t)) return t === v;
  return t.a.some((x) => occurs(v, x, s));
}

export function termEq(a: Term, b: Term): boolean {
  if (isVar(a) || isVar(b)) return a === b;
  return a.f === b.f && a.a.length === b.a.length && a.a.every((x, i) => termEq(x, b.a[i]));
}

/** Igual que unificar() de la lección: pila LIFO, variable a la izquierda, comprobación de ocurrencia. */
export function unify(a: Term, b: Term, s0?: Subst, occursCheck = true): Subst | null {
  const s: Subst = new Map(s0 ?? []);
  const stack: [Term, Term][] = [[a, b]];
  while (stack.length) {
    let [x, y] = stack.pop()!;
    x = walk(x, s);
    y = walk(y, s);
    if (termEq(x, y)) continue;
    if (isVar(x) || isVar(y)) {
      if (!isVar(x)) [x, y] = [y, x];
      const v = x as string;
      if (occursCheck && occurs(v, y, s)) return null;
      s.set(v, y);
    } else if (x.f !== y.f || x.a.length !== y.a.length) {
      return null;
    } else {
      for (let i = 0; i < x.a.length; i++) stack.push([x.a[i], y.a[i]]);
    }
  }
  return s;
}

/** Aplica una sustitución triangular. Con ligaduras cíclicas corta a la profundidad indicada (devuelve '…'). */
export function apply(t: Term, s: Subst, depth = 60): Term {
  t = walk(t, s);
  if (isVar(t)) return t;
  if (depth <= 0) return '…';
  return { f: t.f, a: t.a.map((x) => apply(x, s, depth - 1)) };
}

export function rename(t: Term, ren: Map<string, string>): Term {
  if (isVar(t)) return ren.get(t) ?? t;
  return { f: t.f, a: t.a.map((x) => rename(x, ren)) };
}

export function varsOf(t: Term, acc: string[] = []): string[] {
  if (isVar(t)) {
    if (!acc.includes(t)) acc.push(t);
  } else t.a.forEach((x) => varsOf(x, acc));
  return acc;
}
export const clauseVars = (C: Clause) => C.reduce((acc, l) => varsOf(l.atom, acc), [] as string[]);

export function termSize(t: Term): number {
  return isVar(t) ? 1 : 1 + t.a.reduce((s, x) => s + termSize(x), 0);
}
export const weight = (C: Clause) => C.reduce((s, l) => s + termSize(l.atom), 0);

/** Sustitución en forma resuelta (idempotente) a partir de una triangular. */
export function solvedForm(s: Subst): [string, Term][] {
  return [...s.keys()].map((v) => [v, apply(v, s)] as [string, Term]);
}

/* ------------------------------------------------------------------ */
/* Martelli-Montanari paso a paso                                      */
/* ------------------------------------------------------------------ */

export type MMRule = 'inicio' | 'eliminar trivial' | 'descomponer' | 'conflicto' | 'orientar' | 'ocurrencia' | 'eliminar variable' | 'ligadura cíclica' | 'fin';
export interface Equation {
  l: Term;
  r: Term;
  path: number[]; // posición en los dos términos de partida
}
export interface MMStep {
  rule: MMRule;
  eqs: Equation[];
  sigma: [string, Term][];
  focus: Equation | null; // ecuación a la que se aplica la regla
  text: string;
  status: 'sigue' | 'éxito' | 'fallo' | 'sin terminar';
}

function substInto(t: Term, v: string, by: Term): Term {
  if (isVar(t)) return t === v ? by : t;
  return { f: t.f, a: t.a.map((x) => substInto(x, v, by)) };
}

/** Traza del algoritmo de Martelli-Montanari sobre {s = t}: siempre trata la primera ecuación. */
export function mmTrace(s: Term, t: Term, occursCheck = true, maxSteps = 60, locale: 'es' | 'en' = 'es'): MMStep[] {
  const en = locale === 'en';
  let eqs: Equation[] = [{ l: s, r: t, path: [] }];
  let sigma: [string, Term][] = [];
  const cyclic = new Map<string, Term>();
  const steps: MMStep[] = [{ rule: 'inicio', eqs, sigma, focus: null, text: en ? 'Start with a system containing one equation.' : 'Partimos del sistema con una sola ecuación.', status: 'sigue' }];
  const push = (rule: MMRule, focus: Equation | null, text: string, status: MMStep['status'] = 'sigue') =>
    steps.push({ rule, eqs, sigma, focus, text, status });
  while (eqs.length) {
    if (steps.length > maxSteps) {
      push('fin', null, en ? 'The algorithm does not terminate: without the occurs check, the cyclic binding reappears at every step.' : 'El algoritmo no termina: sin comprobación de ocurrencia, la ligadura cíclica reaparece en cada paso.', 'sin terminar');
      return steps;
    }
    const e = eqs[0];
    let { l, r } = e;
    // con ligaduras cíclicas (sin comprobación) se leen a través de ellas, como hace Prolog
    if (isVar(l) && cyclic.has(l)) l = cyclic.get(l)!;
    if (isVar(r) && cyclic.has(r)) r = cyclic.get(r)!;
    const rest = eqs.slice(1);
    const eqStr = `${show(e.l)} = ${show(e.r)}`;
    if (termEq(l, r)) {
      eqs = rest;
      push('eliminar trivial', e, en ? `${eqStr} is trivial: delete it.` : `${eqStr} es trivial: se borra.`);
    } else if (!isVar(l) && !isVar(r)) {
      if (l.f !== r.f || l.a.length !== r.a.length) {
        push('conflicto', e, en ? `${eqStr}: head symbols ${l.f}/${l.a.length} and ${r.f}/${r.a.length} differ. There is no unifier.` : `${eqStr}: los símbolos de cabeza ${l.f}/${l.a.length} y ${r.f}/${r.a.length} son distintos. No hay unificador.`, 'fallo');
        return steps;
      }
      const L = l as App;
      const R = r as App;
      eqs = [...L.a.map((x, i) => ({ l: x, r: R.a[i], path: [...e.path, i] })), ...rest];
      push('descomponer', e, en ? (L.a.length ? `${eqStr}: same head ${L.f}; replace with ${L.a.length === 1 ? 'one equation' : `${L.a.length} equations`} between arguments.` : `${eqStr}: same constant.`) : (L.a.length ? `${eqStr}: misma cabeza ${L.f}, se sustituye por ${L.a.length === 1 ? 'una ecuación' : `${L.a.length} ecuaciones`} entre argumentos.` : `${eqStr}: misma constante.`));
    } else if (!isVar(l) && isVar(r)) {
      eqs = [{ l: r, r: l, path: e.path }, ...rest];
      push('orientar', e, en ? `${eqStr}: reverse it to place the variable on the left.` : `${eqStr}: se da la vuelta para dejar la variable a la izquierda.`);
    } else {
      const v = l as string;
      if (occursIn(v, r)) {
        if (occursCheck) {
          push('ocurrencia', e, en ? `${v} occurs within ${show(r)}: ${v} would have to be an infinite term. There is no unifier.` : `${v} aparece dentro de ${show(r)}: ${v} tendría que ser un término infinito. No hay unificador.`, 'fallo');
          return steps;
        }
        cyclic.set(v, r);
        eqs = rest;
        sigma = [...sigma, [v, r]];
        push('ligadura cíclica', e, en ? `Without the occurs check, accept ${v} ↦ ${show(r)}: ${v} denotes the infinite term ${show(unroll(v, r, 4))}.` : `Sin comprobación de ocurrencia se acepta ${v} ↦ ${show(r)}: ${v} pasa a denotar el término infinito ${show(unroll(v, r, 4))}.`);
      } else {
        eqs = rest.map((q) => ({ ...q, l: substInto(q.l, v, r), r: substInto(q.r, v, r) }));
        sigma = [...sigma.map(([w, u]) => [w, substInto(u, v, r)] as [string, Term]), [v, r]];
        push('eliminar variable', e, en ? `${v} does not occur in ${show(r)}: add ${v} ↦ ${show(r)} and substitute ${v} in the rest.` : `${v} no aparece en ${show(r)}: se añade ${v} ↦ ${show(r)} y se sustituye ${v} en el resto.`);
      }
    }
  }
  push('fin', null, en ? (cyclic.size ? 'It terminates, but the “unifier” contains cyclic bindings: it is not a substitution of finite terms.' : 'Empty system: the accumulated substitution is the most general unifier.') : (cyclic.size ? 'Termina, pero el «unificador» contiene ligaduras cíclicas: no es una sustitución de términos finitos.' : 'Sistema vacío: la sustitución acumulada es el unificador más general.'), cyclic.size ? 'sin terminar' : 'éxito');
  return steps;
}

function occursIn(v: string, t: Term): boolean {
  return isVar(t) ? t === v : t.a.some((x) => occursIn(v, x));
}

/** Despliega una ligadura cíclica v ↦ t hasta la profundidad dada, con «…» al final. */
export function unroll(v: string, t: Term, depth: number): Term {
  if (depth <= 0) return '…';
  return substInto(t, v, unroll(v, t, depth - 1));
}

/** Subtérmino en una posición (o el antecesor más profundo que existe). */
export function deepestAt(t: Term, path: number[]): number[] {
  const out: number[] = [];
  let cur = t;
  for (const i of path) {
    if (isVar(cur) || i >= cur.a.length) break;
    out.push(i);
    cur = cur.a[i];
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Cláusulas: normalización, resolución, factorización, subsunción      */
/* ------------------------------------------------------------------ */

const litKey = (l: Lit) => show(l.atom);
function cmpLit(x: Lit, y: Lit) {
  const a = litKey(x);
  const b = litKey(y);
  if (a !== b) return a < b ? -1 : 1;
  return x.pos === y.pos ? 0 : x.pos ? 1 : -1; // False < True, como en Python
}

/** normalizar() de la lección: aplica s, quita repetidos, ordena y renombra a V0, V1... */
export function normalize(lits: Lit[], s?: Subst): Clause {
  const seen = new Map<string, Lit>();
  for (const l of lits) {
    const atom = (s ? apply(l.atom, s) : l.atom) as App;
    const k = (l.pos ? '+' : '-') + show(atom);
    if (!seen.has(k)) seen.set(k, { pos: l.pos, atom });
  }
  const sorted = [...seen.values()].sort(cmpLit);
  const vs: string[] = [];
  sorted.forEach((l) => varsOf(l.atom, vs));
  const ren = new Map(vs.map((v, i) => [v, `V${i}`]));
  return sorted.map((l) => ({ pos: l.pos, atom: rename(l.atom, ren) as App })).sort(cmpLit);
}

export const clauseKey = (C: Clause) => showClause(C);
export const isTautology = (C: Clause) => C.some((l) => C.some((m) => m.pos !== l.pos && termEq(m.atom, l.atom)));

export function renameClause(C: Clause, suffix: string): Clause {
  const ren = new Map(clauseVars(C).map((v) => [v, v + suffix]));
  return C.map((l) => ({ pos: l.pos, atom: rename(l.atom, ren) as App }));
}

export function eligible(C: Clause, selection: boolean): number[] {
  if (selection) {
    const negs = C.map((l, i) => (l.pos ? -1 : i)).filter((i) => i >= 0);
    if (negs.length) {
      let best = negs[0];
      for (const i of negs) if (termSize(C[i].atom) > termSize(C[best].atom)) best = i;
      return [best];
    }
  }
  return C.map((_, i) => i);
}

export interface ResolventInfo {
  i: number; // literal de C
  j: number; // literal de D
  mgu: [string, Term][] | null;
  result: Clause | null;
  reason?: string;
}

/** Resolventes binarias de C y D (D renombrada con '), con su información para explicarlas. */
export function resolventsInfo(C: Clause, D0: Clause, selection = false, renameApart = true, locale: 'es' | 'en' = 'es'): ResolventInfo[] {
  const out: ResolventInfo[] = [];
  const eC = eligible(C, selection);
  const eD = eligible(D0, selection);
  const pairs: [number, number][] = [];
  for (const i of eC) for (const j of eD) if (C[i].pos !== D0[j].pos && C[i].atom.f === D0[j].atom.f) pairs.push([i, j]);
  if (!pairs.length) return out;
  const D = renameApart ? renameClause(D0, "'") : D0;
  for (const [i, j] of pairs) {
    const s = unify(C[i].atom, D[j].atom);
    if (!s) {
      out.push({ i, j, mgu: null, result: null, reason: whyNotUnify(C[i].atom, D[j].atom, locale) });
      continue;
    }
    const lits = [...C.slice(0, i), ...C.slice(i + 1), ...D.slice(0, j), ...D.slice(j + 1)];
    out.push({ i, j, mgu: solvedForm(s), result: normalize(lits, s) });
  }
  return out;
}

export function whyNotUnify(a: Term, b: Term, locale: 'es' | 'en' = 'es'): string {
  const tr = mmTrace(a, b, true, 60, locale);
  const last = tr[tr.length - 1];
  return last.text;
}

export function resolvents(C: Clause, D: Clause, selection = false): Clause[] {
  return resolventsInfo(C, D, selection)
    .filter((r) => r.result)
    .map((r) => r.result!);
}

export function factors(C: Clause, selection = false): Clause[] {
  if (selection && C.some((l) => !l.pos)) return [];
  const out: Clause[] = [];
  for (let i = 0; i < C.length; i++)
    for (let j = i + 1; j < C.length; j++) {
      if (C[i].pos !== C[j].pos || C[i].atom.f !== C[j].atom.f) continue;
      const s = unify(C[i].atom, C[j].atom);
      if (s) out.push(normalize([...C.slice(0, j), ...C.slice(j + 1)], s));
    }
  return out;
}

function match(p: Term, t: Term, s: Map<string, Term>): Map<string, Term> | null {
  if (isVar(p)) {
    if (s.has(p)) return termEq(s.get(p)!, t) ? s : null;
    const n = new Map(s);
    n.set(p, t);
    return n;
  }
  if (isVar(t) || p.f !== t.f || p.a.length !== t.a.length) return null;
  let cur: Map<string, Term> | null = s;
  for (let i = 0; i < p.a.length && cur; i++) cur = match(p.a[i], t.a[i], cur);
  return cur;
}

/** C subsume a D: Cσ ⊆ D y |C| ≤ |D|. */
export function subsumes(C: Clause, D: Clause): boolean {
  if (C.length > D.length) return false;
  const sig = (X: Clause) => new Set(X.map((l) => (l.pos ? '+' : '-') + l.atom.f));
  const sd = sig(D);
  for (const k of sig(C)) if (!sd.has(k)) return false;
  const go = (i: number, s: Map<string, Term>): boolean => {
    if (i === C.length) return true;
    for (const l of D) {
      if (l.pos !== C[i].pos || l.atom.f !== C[i].atom.f) continue;
      const s2 = match(C[i].atom, l.atom, s);
      if (s2 && go(i + 1, s2)) return true;
    }
    return false;
  };
  return go(0, new Map());
}

/* ------------------------------------------------------------------ */
/* El bucle de la cláusula dada                                        */
/* ------------------------------------------------------------------ */

export type Pick = 'peso' | 'mixta' | 'edad';
export interface ProverOpts {
  pick: Pick;
  ratio?: number;
  sos?: boolean;
  selection?: boolean;
  subsumption?: boolean;
  maxGenerated?: number;
}
export interface Stored {
  C: Clause;
  parents: number[] | 'axioma' | 'conjetura negada';
  w: number;
  /** número que le da la celda de la lección (solo las que entran en la lista: iniciales, retenidas y la vacía) */
  num: number | null;
}
export type NewStatus = 'retenida' | 'subsumida' | 'tautología' | 'vacía';
export interface GivenSnap {
  given: number;
  skipped: number[]; // seleccionadas antes que se descartaron por estar subsumidas
  backward: number[]; // procesadas eliminadas por subsunción hacia atrás
  processed: number[];
  pending: number[];
  fresh: { id: number; status: NewStatus }[];
  stats: Stats;
}
export interface Stats {
  dadas: number;
  generadas: number;
  retenidas: number;
  subsumidas: number;
  tautologias: number;
  eliminadas: number;
}
export interface ProverRun {
  store: Stored[];
  snaps: GivenSnap[];
  result: 'refutación' | 'saturado sin cláusula vacía' | 'presupuesto agotado';
  stats: Stats;
  proof: number[];
}

/** demostrar() de la lección, con una foto tras cada cláusula dada. */
export function prove(axioms: Clause[], negated: Clause[], o: ProverOpts): ProverRun {
  const ratio = o.ratio ?? 4;
  const sel = o.selection ?? true;
  const sub = o.subsumption ?? true;
  const maxGen = o.maxGenerated ?? 5000;
  const store: Stored[] = [];
  const st: Stats = { dadas: 0, generadas: 0, retenidas: 0, subsumidas: 0, tautologias: 0, eliminadas: 0 };
  let processed: number[] = [];
  const alive = new Set<number>();
  let nums = 0;
  const add = (C: Clause, parents: Stored['parents'], numbered = true) => {
    store.push({ C, parents, w: weight(C), num: numbered ? nums++ : null });
    return store.length - 1;
  };
  for (const C of axioms) {
    const id = add(C, 'axioma');
    if (o.sos) processed.push(id);
    else alive.add(id);
  }
  for (const C of negated) alive.add(add(C, 'conjetura negada'));
  const snaps: GivenSnap[] = [];
  let n = 0;
  let skipped: number[] = [];
  const finish = (result: ProverRun['result']): ProverRun => {
    let proof: number[] = [];
    if (result === 'refutación') {
      const seen = new Set<number>();
      const stack = [store.length - 1];
      while (stack.length) {
        const c = stack.pop()!;
        if (seen.has(c)) continue;
        seen.add(c);
        const p = store[c].parents;
        if (Array.isArray(p)) stack.push(...p);
      }
      proof = [...seen].sort((a, b) => a - b);
    }
    return { store, snaps, result, stats: { ...st }, proof };
  };
  while (alive.size) {
    if (st.generadas >= maxGen) return finish('presupuesto agotado');
    const byAge = o.pick === 'edad' || (o.pick === 'mixta' && n % (ratio + 1) === ratio);
    let cid = -1;
    for (const id of alive) {
      if (cid < 0) {
        cid = id;
        continue;
      }
      if (byAge ? id < cid : store[id].w < store[cid].w || (store[id].w === store[cid].w && id < cid)) cid = id;
    }
    alive.delete(cid);
    n++;
    const G = store[cid].C;
    if (sub && processed.some((p) => subsumes(store[p].C, G))) {
      st.subsumidas++;
      skipped.push(cid);
      continue;
    }
    st.dadas++;
    let backward: number[] = [];
    if (sub) {
      backward = processed.filter((p) => subsumes(G, store[p].C));
      processed = processed.filter((p) => !backward.includes(p));
      st.eliminadas += backward.length;
    }
    processed.push(cid);
    const kids: [Clause, number[]][] = factors(G, sel).map((F) => [F, [cid]]);
    for (const p of processed) for (const R of resolvents(G, store[p].C, sel)) kids.push([R, [cid, p]]);
    const fresh: GivenSnap['fresh'] = [];
    let empty = false;
    for (const [R, parents] of kids) {
      st.generadas++;
      if (R.length === 0) {
        fresh.push({ id: add(R, parents), status: 'vacía' });
        empty = true;
        break;
      }
      if (isTautology(R)) {
        st.tautologias++;
        fresh.push({ id: add(R, parents, false), status: 'tautología' });
      } else if (sub && processed.some((p) => subsumes(store[p].C, R))) {
        st.subsumidas++;
        fresh.push({ id: add(R, parents, false), status: 'subsumida' });
      } else {
        st.retenidas++;
        const id = add(R, parents);
        alive.add(id);
        fresh.push({ id, status: 'retenida' });
      }
    }
    snaps.push({ given: cid, skipped, backward, processed: [...processed], pending: [...alive], fresh, stats: { ...st } });
    skipped = [];
    if (empty) return finish('refutación');
  }
  return finish('saturado sin cláusula vacía');
}

/* ------------------------------------------------------------------ */
/* Herbrand: universo por niveles, instancias cerradas y DPLL           */
/* ------------------------------------------------------------------ */

export function signatureOf(clauses: Clause[]): { consts: string[]; funs: [string, number][] } {
  const consts = new Set<string>();
  const funs = new Map<string, number>();
  const see = (t: Term) => {
    if (isVar(t)) return;
    if (t.a.length === 0) consts.add(t.f);
    else funs.set(t.f, t.a.length);
    t.a.forEach(see);
  };
  clauses.forEach((C) => C.forEach((l) => l.atom.a.forEach(see)));
  return { consts: consts.size ? [...consts].sort() : ['c0'], funs: [...funs.entries()].sort() };
}

function cartesian<T>(xs: T[], k: number): T[][] {
  let out: T[][] = [[]];
  for (let i = 0; i < k; i++) out = out.flatMap((p) => xs.map((x) => [...p, x]));
  return out;
}

/** H_k: términos cerrados de profundidad ≤ k, ordenados por longitud y texto, como en la celda. */
export function herbrandLevel(clauses: Clause[], k: number, cap = 4000): Term[] | null {
  const { consts, funs } = signatureOf(clauses);
  const H = new Map<string, Term>(consts.map((c) => [c, { f: c, a: [] }]));
  for (let lvl = 0; lvl < k; lvl++) {
    const cur = [...H.values()].sort((a, b) => (show(a) < show(b) ? -1 : show(a) > show(b) ? 1 : 0));
    for (const [f, n] of funs) {
      if (Math.pow(cur.length, n) > cap) return null;
      for (const args of cartesian(cur, n)) {
        const t: Term = { f, a: args };
        H.set(show(t), t);
      }
    }
    if (H.size > cap) return null;
  }
  return [...H.values()].sort((a, b) => show(a).length - show(b).length || (show(a) < show(b) ? -1 : show(a) > show(b) ? 1 : 0));
}

export function instanceCount(clauses: Clause[], hSize: number) {
  return clauses.reduce((s, C) => s + Math.pow(hSize, clauseVars(C).length), 0);
}

export type GroundClause = { lits: [boolean, string][]; from: number };

export function groundInstances(clauses: Clause[], H: Term[]): GroundClause[] {
  const seen = new Map<string, GroundClause>();
  clauses.forEach((C, ci) => {
    const vs = clauseVars(C);
    for (const vals of cartesian(H, vs.length)) {
      const s: Subst = new Map(vs.map((v, i) => [v, vals[i]]));
      const lits = new Map<string, [boolean, string]>();
      for (const l of C) {
        const a = show(apply(l.atom, s));
        lits.set((l.pos ? '+' : '-') + a, [l.pos, a]);
      }
      const arr = [...lits.values()].sort((x, y) => (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : Number(x[0]) - Number(y[0])));
      const key = arr.map(([p, a]) => (p ? '+' : '-') + a).join('|');
      if (!seen.has(key)) seen.set(key, { lits: arr, from: ci });
    }
  });
  return [...seen.values()];
}

/** DPLL con propagación unitaria sobre cláusulas cerradas. */
export function dpllSat(F: [boolean, string][][]): boolean {
  const assign = new Map<string, boolean>();
  const rec = (): boolean => {
    // propagación unitaria
    const trail: string[] = [];
    for (;;) {
      let unit: [boolean, string] | null = null;
      for (const C of F) {
        let open: [boolean, string] | null = null;
        let nOpen = 0;
        let sat = false;
        for (const [p, a] of C) {
          const v = assign.get(a);
          if (v === undefined) {
            nOpen++;
            open = [p, a];
          } else if (v === p) {
            sat = true;
            break;
          }
        }
        if (sat) continue;
        if (nOpen === 0) {
          trail.forEach((a) => assign.delete(a));
          return false;
        }
        if (nOpen === 1) {
          unit = open;
          break;
        }
      }
      if (!unit) break;
      assign.set(unit[1], unit[0]);
      trail.push(unit[1]);
    }
    let free: string | null = null;
    outer: for (const C of F) {
      if (C.some(([p, a]) => assign.get(a) === p)) continue;
      for (const [, a] of C)
        if (!assign.has(a)) {
          free = a;
          break outer;
        }
    }
    if (free === null) return true;
    for (const v of [true, false]) {
      assign.set(free, v);
      if (rec()) return true;
      assign.delete(free);
    }
    trail.forEach((a) => assign.delete(a));
    return false;
  };
  return rec();
}

/** Núcleo insatisfacible mínimo por eliminación (cada instancia que queda es imprescindible). */
export function minimalCore(F: GroundClause[]): GroundClause[] {
  let core = [...F];
  for (let i = core.length - 1; i >= 0; i--) {
    const trial = core.filter((_, k) => k !== i);
    if (!dpllSat(trial.map((g) => g.lits))) core = trial;
  }
  return core;
}

/* ------------------------------------------------------------------ */
/* Dibujo de árboles de términos                                       */
/* ------------------------------------------------------------------ */

export interface TreeNode {
  label: string;
  isVar: boolean;
  x: number; // en unidades de hoja
  depth: number;
  path: number[];
  children: TreeNode[];
}

export function layoutTerm(t: Term): { root: TreeNode; leaves: number; depth: number } {
  let next = 0;
  let maxD = 0;
  const go = (u: Term, depth: number, path: number[]): TreeNode => {
    maxD = Math.max(maxD, depth);
    if (isVar(u) || u.a.length === 0) {
      const x = next++;
      return { label: isVar(u) ? u : u.f, isVar: isVar(u) && u !== '…', x, depth, path, children: [] };
    }
    const children = u.a.map((c, i) => go(c, depth + 1, [...path, i]));
    const x = (children[0].x + children[children.length - 1].x) / 2;
    return { label: u.f, isVar: false, x, depth, path, children };
  };
  const root = go(t, 0, []);
  return { root, leaves: Math.max(1, next), depth: maxD };
}

export const samePath = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
export const MONO = { fontFamily: 'var(--font-mono)' } as const;
export const isPrefix = (p: number[], q: number[]) => p.length <= q.length && p.every((x, i) => x === q[i]);

/* Cláusulas que produce la celda de forma clausal de la lección (mismos nombres de Skolem). */
export const PROBLEM_CLAUSES: Record<'curiosidad' | 'acceso' | 'apisonadora' | 'orden', { axiomas: string[]; negadas: string[] }> = {
  curiosidad: {
    axiomas: ['ama(sk15(V0), V0) | animal(sk14(V0))', '~ama(V0, sk14(V0)) | ama(sk15(V0), V0)', '~ama(V0, V1) | ~animal(V2) | ~mata(V1, V2)', 'ama(jack, V0) | ~animal(V0)', 'mata(curiosidad, tuna) | mata(jack, tuna)', 'gato(tuna)', 'animal(V0) | ~gato(V0)'],
    negadas: ['~mata(curiosidad, tuna)'],
  },
  acceso: {
    axiomas: ['miembro(ana, desarrollo)', 'hereda(desarrollo, plantilla)', '~hereda(V0, V1) | ~miembro(V2, V0) | miembro(V2, V1)', '~miembro(V0, V1) | ~permiso(V1, V2) | puede_leer(V0, V2)', '~dentro(V0, V1) | permiso(V2, V0) | ~permiso(V2, V1)', 'permiso(plantilla, documentos)', 'dentro(informe, documentos)'],
    negadas: ['~puede_leer(ana, informe)'],
  },
  apisonadora: {
    axiomas: ['animal(V0) | ~lobo(V0)', 'lobo(sk31)', 'animal(V0) | ~zorro(V0)', 'zorro(sk33)', 'animal(V0) | ~ave(V0)', 'ave(sk35)', 'animal(V0) | ~oruga(V0)', 'oruga(sk37)', 'animal(V0) | ~caracol(V0)', 'caracol(sk39)', 'grano(sk40)', '~grano(V0) | planta(V0)', '~animal(V0) | ~animal(V1) | come(V0, V1) | come(V0, V2) | ~come(V1, V3) | ~menor(V1, V0) | ~planta(V2) | ~planta(V3)', '~ave(V0) | ~caracol(V1) | menor(V1, V0)', '~ave(V0) | menor(V1, V0) | ~oruga(V1)', '~ave(V0) | menor(V0, V1) | ~zorro(V1)', '~lobo(V0) | menor(V1, V0) | ~zorro(V1)', '~come(V0, V1) | ~lobo(V0) | ~zorro(V1)', '~come(V0, V1) | ~grano(V1) | ~lobo(V0)', '~ave(V0) | come(V0, V1) | ~oruga(V1)', '~ave(V0) | ~caracol(V1) | ~come(V0, V1)', '~oruga(V0) | planta(sk59(V0))', 'come(V0, sk59(V0)) | ~oruga(V0)', '~caracol(V0) | planta(sk59(V0))', '~caracol(V0) | come(V0, sk59(V0))'],
    negadas: ['~animal(V0) | ~animal(V1) | ~come(V0, V1) | ~come(V1, V2) | ~grano(V2)'],
  },
  orden: {
    axiomas: ['~r(V0, V0)', '~r(V0, V1) | r(V0, V2) | ~r(V1, V2)', 'r(V0, sk68(V0))'],
    negadas: ['r(sk70(V0), V0)'],
  },
};
