/*
  Utilidades de m10-l19 (representación del conocimiento).
  - Conceptos ALC: lector, impresión, forma normal de negación.
  - Un tableaux global para ALC con TBox (despliegue perezoso, absorción e internalización), bloqueo por inclusión
    y ABox, que puede grabar cada aplicación de regla para animarla (TableauBuilder) o solo decidir (OpenClosedWorld).
  - Lógica por defecto proposicional por fuerza bruta (DefaultInheritance).
  - Mundo de bloques en cálculo de situaciones (FrameProblem).
  Todo es el mismo algoritmo que las celdas de Python de la lección; no hay datos externos.
*/

/* ------------------------------------------------------------------ */
/* Conceptos ALC                                                       */
/* ------------------------------------------------------------------ */

export type Concept =
  | { k: 'top' }
  | { k: 'bot' }
  | { k: 'atom'; n: string }
  | { k: 'not'; c: Concept }
  | { k: 'and'; a: Concept; b: Concept }
  | { k: 'or'; a: Concept; b: Concept }
  | { k: 'some'; r: string; c: Concept }
  | { k: 'all'; r: string; c: Concept };

export const TOP: Concept = { k: 'top' };
export const BOT: Concept = { k: 'bot' };
export const atom = (n: string): Concept => ({ k: 'atom', n });
export const not = (c: Concept): Concept => ({ k: 'not', c });
export const and = (a: Concept, b: Concept): Concept => ({ k: 'and', a, b });
export const or = (a: Concept, b: Concept): Concept => ({ k: 'or', a, b });

export class ParseError extends Error {}

const WORDS: Record<string, string> = { and: '⊓', or: '⊔', not: '¬', some: '∃', all: '∀', top: '⊤', bot: '⊥', '&': '⊓', '|': '⊔', '~': '¬' };

function tokenize(text: string): string[] {
  const re = /[⊓⊔¬∃∀⊤⊥().&|~]|[A-Za-zÁÉÍÓÚÑáéíóúñ_][A-Za-z0-9ÁÉÍÓÚÑáéíóúñ_]*|\S/g;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push(WORDS[m[0]] ?? m[0]);
  return out;
}

/** Lee ⊓ ⊔ ¬ ∃R.C ∀R.C ⊤ ⊥ (o and, or, not, some R.C, all R.C, top, bot). ¬, ∃ y ∀ ligan más que ⊓, y ⊓ más que ⊔. */
export function parseConcept(text: string): Concept {
  const toks = tokenize(text);
  let pos = 0;
  const peek = () => toks[pos];
  const take = (want?: string) => {
    const t = toks[pos];
    if (t === undefined) throw new ParseError(want ? `falta «${want}»` : 'el concepto está incompleto');
    if (want && t !== want) throw new ParseError(`esperaba «${want}» y hay «${t}»`);
    pos++;
    return t;
  };
  const isName = (t: string | undefined) => !!t && /^[A-Za-zÁÉÍÓÚÑáéíóúñ_]/.test(t);
  const disj = (): Concept => {
    let c = conj();
    while (peek() === '⊔') {
      take();
      c = or(c, conj());
    }
    return c;
  };
  const conj = (): Concept => {
    let c = unary();
    while (peek() === '⊓') {
      take();
      c = and(c, unary());
    }
    return c;
  };
  const unary = (): Concept => {
    const t = take();
    if (t === '¬') return not(unary());
    if (t === '∃' || t === '∀') {
      const r = take();
      if (!isName(r)) throw new ParseError(`después de ${t} va el nombre de un rol`);
      take('.');
      const c = unary();
      return t === '∃' ? { k: 'some', r, c } : { k: 'all', r, c };
    }
    if (t === '⊤') return TOP;
    if (t === '⊥') return BOT;
    if (t === '(') {
      const c = disj();
      take(')');
      return c;
    }
    if (isName(t)) return atom(t);
    throw new ParseError(`símbolo inesperado «${t}»`);
  };
  if (!toks.length) throw new ParseError('escribe un concepto');
  const c = disj();
  if (pos !== toks.length) throw new ParseError(`sobra «${toks.slice(pos).join(' ')}»`);
  return c;
}

export function show(c: Concept, prec = 0): string {
  switch (c.k) {
    case 'top':
      return '⊤';
    case 'bot':
      return '⊥';
    case 'atom':
      return c.n;
    case 'not':
      return '¬' + show(c.c, 3);
    case 'some':
      return `∃${c.r}.${show(c.c, 3)}`;
    case 'all':
      return `∀${c.r}.${show(c.c, 3)}`;
    case 'and':
    case 'or': {
      const p = c.k === 'and' ? 2 : 1;
      const s = show(c.a, p) + (c.k === 'and' ? ' ⊓ ' : ' ⊔ ') + show(c.b, p);
      return p < prec ? `(${s})` : s;
    }
  }
}

export function nnf(c: Concept): Concept {
  switch (c.k) {
    case 'top':
    case 'bot':
    case 'atom':
      return c;
    case 'and':
    case 'or':
      return { k: c.k, a: nnf(c.a), b: nnf(c.b) };
    case 'some':
    case 'all':
      return { k: c.k, r: c.r, c: nnf(c.c) };
    case 'not': {
      const d = c.c;
      switch (d.k) {
        case 'top':
          return BOT;
        case 'bot':
          return TOP;
        case 'atom':
          return c;
        case 'not':
          return nnf(d.c);
        case 'and':
          return or(nnf(not(d.a)), nnf(not(d.b)));
        case 'or':
          return and(nnf(not(d.a)), nnf(not(d.b)));
        case 'some':
          return { k: 'all', r: d.r, c: nnf(not(d.c)) };
        case 'all':
          return { k: 'some', r: d.r, c: nnf(not(d.c)) };
      }
    }
  }
}

function flattenAnd(c: Concept): Concept[] {
  return c.k === 'and' ? [...flattenAnd(c.a), ...flattenAnd(c.b)] : [c];
}

/* ------------------------------------------------------------------ */
/* TBox                                                                */
/* ------------------------------------------------------------------ */

export interface TBox {
  /** A ↦ conceptos (NNF) que se añaden cuando A aparece en una etiqueta */
  lazy: Map<string, Concept[]>;
  /** ¬C ⊔ D (NNF) que se añade a todos los nodos */
  general: Concept[];
  /** texto de cada axioma tal como se interpretó, para mostrarlo */
  described: string[];
}

/** Lee axiomas «C ⊑ D» o «A ≡ C» (también <= y ==), uno por línea. Las líneas vacías o con # se ignoran. */
export function parseTBox(lines: string[], absorb = true): TBox {
  const T: TBox = { lazy: new Map(), general: [], described: [] };
  const include = (C: Concept, D: Concept) => {
    if (C.k === 'atom') {
      const l = T.lazy.get(C.n) ?? [];
      l.push(nnf(D));
      T.lazy.set(C.n, l);
      T.described.push(`${C.n} ⊑ ${show(nnf(D))}  (despliegue perezoso)`);
      return;
    }
    if (absorb && C.k === 'and') {
      const parts = flattenAnd(C);
      const i = parts.findIndex((p) => p.k === 'atom');
      if (i >= 0) {
        const B = parts[i] as { k: 'atom'; n: string };
        const rest = parts.filter((_, j) => j !== i).reduce((x, y) => and(x, y));
        const rhs = nnf(or(not(rest), D));
        const l = T.lazy.get(B.n) ?? [];
        l.push(rhs);
        T.lazy.set(B.n, l);
        T.described.push(`${B.n} ⊑ ${show(rhs)}  (absorbido)`);
        return;
      }
    }
    const g = nnf(or(not(C), D));
    T.general.push(g);
    T.described.push(`⊤ ⊑ ${show(g)}  (internalizado)`);
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.split(/≡|==/);
    if (eq.length === 2) {
      const L = parseConcept(eq[0]);
      const R = parseConcept(eq[1]);
      include(L, R);
      include(R, L);
      continue;
    }
    const sub = line.split(/⊑|<=/);
    if (sub.length !== 2) throw new ParseError(`«${line}» no es un axioma C ⊑ D ni A ≡ C`);
    include(parseConcept(sub[0]), parseConcept(sub[1]));
  }
  return T;
}

/* ------------------------------------------------------------------ */
/* Tableaux global con traza                                           */
/* ------------------------------------------------------------------ */

export interface TNode {
  id: number;
  name: string;
  named: boolean;
  parent: number | null;
  depth: number;
  label: string[]; // claves de conceptos, en orden de llegada
}
export interface TEdge {
  from: number;
  to: number;
  role: string;
}
export interface TState {
  nodes: TNode[];
  edges: TEdge[];
  blocked: Record<number, number>; // nodo bloqueado ↦ nodo que lo bloquea
}

export type RuleKind = 'init' | 'and' | 'tbox' | 'forall' | 'or' | 'exists' | 'block' | 'clash' | 'open' | 'backtrack' | 'limit';

export interface Frame {
  state: TState;
  rule: RuleKind;
  text: string;
  node: number | null;
  added: string[]; // conceptos añadidos en este paso (para resaltarlos)
  clash?: [string, string];
  branch: number;
}

export interface Branch {
  id: number;
  parent: number | null;
  choice: string; // disyunto elegido
  at: string; // nodo donde se eligió
  closedAt: number | null; // índice del fotograma en que se cerró
  openAt: number | null; // índice del fotograma en que dio un modelo
  limitAt: number | null;
}

export interface TableauResult {
  result: 'sat' | 'unsat' | 'limit';
  frames: Frame[];
  branches: Branch[];
  final: TState | null;
  stats: { nodes: number; branches: number; clashes: number; blocks: number };
}

export interface TableauOptions {
  blocking?: boolean;
  record?: boolean;
  maxNodes?: number;
  maxFrames?: number;
  locale?: 'es' | 'en';
}

const clone = (s: TState): TState => ({
  nodes: s.nodes.map((n) => ({ ...n, label: [...n.label] })),
  edges: s.edges.map((e) => ({ ...e })),
  blocked: { ...s.blocked },
});

/**
 * Tableaux para ALC con TBox y ABox. Reglas por prioridad global: choque, ⊓, TBox (despliegue), ∀, ⊔, ∃.
 * Los nodos se recorren en orden de creación; la regla ∃ va la última, así que cuando se comprueba el bloqueo
 * las etiquetas de los antepasados ya están completas.
 */
export function runTableau(initial: { nodes: { name: string; named: boolean; concepts: Concept[] }[]; edges: TEdge[] }, T: TBox, opts: TableauOptions = {}): TableauResult {
  const { blocking = true, record = true, maxNodes = 26, maxFrames = 600, locale = 'es' } = opts;
  const en = locale === 'en';
  const dict = new Map<string, Concept>();
  const key = (c: Concept) => {
    const k = show(c);
    if (!dict.has(k)) dict.set(k, c);
    return k;
  };
  const generalKeys = T.general.map(key);
  const frames: Frame[] = [];
  const branches: Branch[] = [{ id: 0, parent: null, choice: '', at: '', closedAt: null, openAt: null, limitAt: null }];
  const stats = { nodes: 0, branches: 0, clashes: 0, blocks: 0 };
  let anon = 0;

  const s0: TState = { nodes: [], edges: initial.edges.map((e) => ({ ...e })), blocked: {} };
  initial.nodes.forEach((n, i) => {
    const label: string[] = [];
    for (const c of n.concepts) {
      const k = key(nnf(c));
      if (!label.includes(k)) label.push(k);
    }
    for (const g of generalKeys) if (!label.includes(g)) label.push(g);
    s0.nodes.push({ id: i, name: n.name, named: n.named, parent: null, depth: 0, label });
    if (!n.named) anon = Math.max(anon, 1);
  });

  const push = (st: TState, f: Omit<Frame, 'state'>) => {
    if (record) frames.push({ ...f, state: clone(st) });
  };
  push(s0, { rule: 'init', text: en ? (generalKeys.length ? 'Initial label: the concept in negation normal form and the internalized axioms.' : 'Initial label: the concept in negation normal form.') : (generalKeys.length ? 'Etiqueta inicial: el concepto en forma normal de negación y los axiomas internalizados.' : 'Etiqueta inicial: el concepto en forma normal de negación.'), node: 0, added: [...(s0.nodes[0]?.label ?? [])], branch: 0 });

  const has = (n: TNode, k: string) => n.label.includes(k);
  const isAncestor = (st: TState, n: TNode): TNode[] => {
    const out: TNode[] = [];
    let p = n.parent;
    while (p !== null) {
      const q = st.nodes[p];
      out.push(q);
      p = q.parent;
    }
    return out;
  };

  let framesUsed = 0;
  const search = (st: TState, branch: number): 'sat' | 'unsat' | 'limit' => {
    for (;;) {
      if (++framesUsed > maxFrames) {
        branches[branch].limitAt = frames.length;
        push(st, { rule: 'limit', text: en ? 'Too many steps: the example stops here.' : 'Demasiados pasos: el ejemplo se corta aquí.', node: null, added: [], branch });
        return 'limit';
      }
      // choque
      for (const n of st.nodes) {
        let pair: [string, string] | null = null;
        if (has(n, '⊥')) pair = ['⊥', '⊥'];
        else
          for (const k of n.label) {
            const c = dict.get(k)!;
            if (c.k === 'atom' && has(n, '¬' + c.n)) {
              pair = [k, '¬' + c.n];
              break;
            }
          }
        if (pair) {
          stats.clashes++;
          branches[branch].closedAt = frames.length;
          push(st, { rule: 'clash', text: en ? (pair[0] === '⊥' ? `Clash at ${n.name}: it contains ⊥.` : `Clash at ${n.name}: it contains ${pair[0]} and ${pair[1]}.`) : (pair[0] === '⊥' ? `Choque en ${n.name}: contiene ⊥.` : `Choque en ${n.name}: contiene ${pair[0]} y ${pair[1]}.`), node: n.id, added: [], clash: pair, branch });
          return 'unsat';
        }
      }
      // ⊓
      let done = false;
      for (const n of st.nodes) {
        for (const k of n.label) {
          const c = dict.get(k)!;
          if (c.k === 'and') {
            const add = [key(c.a), key(c.b)].filter((x) => !has(n, x));
            if (add.length) {
              n.label.push(...add);
              push(st, { rule: 'and', text: en ? `⊓ rule at ${n.name}: ${k} is decomposed into its two members.` : `Regla ⊓ en ${n.name}: ${k} se descompone en sus dos miembros.`, node: n.id, added: add, branch });
              done = true;
              break;
            }
          }
        }
        if (done) break;
      }
      if (done) continue;
      // TBox: despliegue perezoso
      for (const n of st.nodes) {
        for (const k of n.label) {
          const c = dict.get(k)!;
          if (c.k !== 'atom') continue;
          const rhs = T.lazy.get(c.n);
          if (!rhs) continue;
          const add = rhs.map(key).filter((x) => !has(n, x));
          if (add.length) {
            n.label.push(...add);
            push(st, { rule: 'tbox', text: en ? `TBox rule at ${n.name}: ${c.n} ⊑ ${add.join(' ⊓ ')}.` : `Regla TBox en ${n.name}: ${c.n} ⊑ ${add.join(' ⊓ ')}.`, node: n.id, added: add, branch });
            done = true;
            break;
          }
        }
        if (done) break;
      }
      if (done) continue;
      // ∀
      for (const e of st.edges) {
        const x = st.nodes[e.from];
        const y = st.nodes[e.to];
        for (const k of x.label) {
          const c = dict.get(k)!;
          if (c.k === 'all' && c.r === e.role) {
            const d = key(c.c);
            if (!has(y, d)) {
              y.label.push(d);
              push(st, { rule: 'forall', text: en ? `∀ rule: ${k} holds at ${x.name} and ${y.name} is an ${e.role}-successor, so ${y.name} receives ${d}.` : `Regla ∀: ${k} en ${x.name} y ${y.name} es un ${e.role}-sucesor, así que ${y.name} recibe ${d}.`, node: y.id, added: [d], branch });
              done = true;
              break;
            }
          }
        }
        if (done) break;
      }
      if (done) continue;
      // ⊔
      for (const n of st.nodes) {
        for (const k of n.label) {
          const c = dict.get(k)!;
          if (c.k !== 'or') continue;
          const ka = key(c.a);
          const kb = key(c.b);
          if (has(n, ka) || has(n, kb)) continue;
          for (const [i, d] of [ka, kb].entries()) {
            stats.branches++;
            const b: Branch = { id: branches.length, parent: branch, choice: d, at: n.name, closedAt: null, openAt: null, limitAt: null };
            branches.push(b);
            const st2 = clone(st);
            st2.nodes[n.id].label.push(d);
            push(st2, { rule: 'or', text: en ? `⊔ rule at ${n.name}: ${k}. ${i === 0 ? 'First try' : 'The first branch closed; try'} ${d}.` : `Regla ⊔ en ${n.name}: ${k}. ${i === 0 ? 'Se prueba primero' : 'La primera rama se cerró; se prueba'} ${d}.`, node: n.id, added: [d], branch: b.id });
            const r = search(st2, b.id);
            if (r !== 'unsat') return r;
          }
          branches[branch].closedAt = frames.length;
          push(st, { rule: 'backtrack', text: en ? `Both branches of ${k} at ${n.name} close: so does this branch.` : `Las dos ramas de ${k} en ${n.name} se cierran: esta rama también.`, node: n.id, added: [], branch });
          return 'unsat';
        }
      }
      // ∃ (con bloqueo)
      for (const n of st.nodes) {
        const pend = n.label.filter((k) => {
          const c = dict.get(k)!;
          return c.k === 'some' && !st.edges.some((e) => e.from === n.id && e.role === c.r && has(st.nodes[e.to], key(c.c)));
        });
        if (!pend.length) continue;
        if (blocking && !n.named) {
          const anc = isAncestor(st, n).find((a) => n.label.every((k) => a.label.includes(k)));
          if (anc) {
            if (st.blocked[n.id] === undefined) {
              st.blocked[n.id] = anc.id;
              stats.blocks++;
              push(st, { rule: 'block', text: en ? `${n.name} is blocked: its label is contained in that of its ancestor ${anc.name}. No successors are created; in the model, the edge to ${n.name} is redirected to ${anc.name}.` : `${n.name} está bloqueado: su etiqueta está contenida en la de su antepasado ${anc.name}. No se le crean sucesores; en el modelo, la arista que llega a ${n.name} se redirige a ${anc.name}.`, node: n.id, added: [], branch });
              done = true;
              break;
            }
            continue;
          }
        }
        if (st.nodes.length >= maxNodes) {
          branches[branch].limitAt = frames.length;
          push(st, { rule: 'limit', text: en ? `Without blocking the tree keeps growing: stop at ${st.nodes.length} nodes.` : `Sin bloqueo el árbol no deja de crecer: se para en ${st.nodes.length} nodos.`, node: n.id, added: [], branch });
          return 'limit';
        }
        const c = dict.get(pend[0]) as { k: 'some'; r: string; c: Concept };
        const id = st.nodes.length;
        const label = [key(c.c)];
        for (const g of generalKeys) if (!label.includes(g)) label.push(g);
        st.nodes.push({ id, name: `x${anon++}`, named: false, parent: n.id, depth: n.depth + 1, label });
        st.edges.push({ from: n.id, to: id, role: c.r });
        stats.nodes++;
        push(st, { rule: 'exists', text: en ? `∃ rule at ${n.name}: ${pend[0]} requires a new ${c.r}-successor, ${st.nodes[id].name}, with ${show(c.c)}.` : `Regla ∃ en ${n.name}: ${pend[0]} exige un ${c.r}-sucesor nuevo, ${st.nodes[id].name}, con ${show(c.c)}.`, node: id, added: label, branch });
        done = true;
        break;
      }
      if (done) continue;
      for (let b: number | null = branch; b !== null; b = branches[b].parent) if (branches[b].openAt === null) branches[b].openAt = frames.length;
      push(st, { rule: 'open', text: en ? 'No rule applies and there are no clashes: the tree is complete and defines a model.' : 'Ninguna regla es aplicable y no hay choques: el árbol está completo y define un modelo.', node: null, added: [], branch });
      finalState = st;
      return 'sat';
    }
  };
  let finalState: TState | null = null;
  // el nodo raíz anónimo de un concepto se llama x0
  if (s0.nodes.length === 1 && !s0.nodes[0].named) anon = 1;
  const result = search(clone(s0), 0);
  return { result, frames, branches, final: finalState, stats };
}

/** Satisfacibilidad de un concepto respecto a una TBox, con la traza completa. */
export function conceptTableau(C: Concept, T: TBox, opts: TableauOptions = {}): TableauResult {
  return runTableau({ nodes: [{ name: 'x0', named: false, concepts: [C] }], edges: [] }, T, opts);
}

/* ------------------------------------------------------------------ */
/* ABox: consulta en mundo abierto y en mundo cerrado                  */
/* ------------------------------------------------------------------ */

export interface ABox {
  individuals: string[];
  concepts: [string, Concept][]; // (individuo, concepto)
  roles: [string, string, string][]; // (rol, a, b)
}

/** ¿Es consistente K = (T, A)? Si lo es, devuelve las etiquetas de los individuos en un modelo. */
export function aboxConsistent(T: TBox, A: ABox): { ok: boolean; model: Record<string, string[]> | null } {
  const idx = new Map(A.individuals.map((a, i) => [a, i]));
  const nodes = A.individuals.map((a) => ({ name: a, named: true, concepts: A.concepts.filter(([b]) => b === a).map(([, c]) => c) }));
  const edges = A.roles.map(([r, a, b]) => ({ from: idx.get(a)!, to: idx.get(b)!, role: r }));
  const res = runTableau({ nodes, edges }, T, { record: false, maxNodes: 80, maxFrames: 5000 });
  if (res.result !== 'sat' || !res.final) return { ok: false, model: null };
  const model: Record<string, string[]> = {};
  for (const n of res.final.nodes) if (n.named) model[n.name] = n.label;
  return { ok: true, model };
}

export type Answer = 'sí' | 'no' | 'desconocido' | 'inconsistente';

export interface Query {
  /** pertenencia de un individuo a un concepto, o arista de un rol */
  kind: 'concept' | 'role';
  ind: string;
  concept?: Concept;
  role?: string;
  target?: string;
}

/** Mundo abierto: sí si K ⊨ q, no si K ⊨ ¬q, desconocido si ninguno de los dos. Devuelve también los modelos testigo. */
export function owaAnswer(T: TBox, A: ABox, q: Query): { answer: Answer; withQ: Record<string, string[]> | null; withoutQ: Record<string, string[]> | null } {
  const base = aboxConsistent(T, A);
  if (!base.ok) return { answer: 'inconsistente', withQ: null, withoutQ: null };
  let yes: ReturnType<typeof aboxConsistent>;
  let no: ReturnType<typeof aboxConsistent>;
  if (q.kind === 'concept') {
    yes = aboxConsistent(T, { ...A, concepts: [...A.concepts, [q.ind, q.concept!]] });
    no = aboxConsistent(T, { ...A, concepts: [...A.concepts, [q.ind, not(q.concept!)]] });
  } else {
    const asserted = A.roles.some(([r, a, b]) => r === q.role && a === q.ind && b === q.target);
    yes = aboxConsistent(T, asserted ? A : { ...A, roles: [...A.roles, [q.role!, q.ind, q.target!]] });
    // ALC no tiene aserciones de rol negadas: K ⊨ R(a, b) solo si está asertada (con K consistente)
    no = asserted ? { ok: false, model: null } : base;
  }
  const answer: Answer = !no.ok ? 'sí' : !yes.ok ? 'no' : 'desconocido';
  return { answer, withQ: yes.model, withoutQ: no.model };
}

/**
 * Mundo cerrado: la base de datos es una sola interpretación finita. Los hechos se cierran con las reglas Datalog
 * A(x) :- B(x) que salen de los axiomas B ⊑ A entre nombres; después la consulta se evalúa en esa interpretación.
 */
export function cwaModel(T: TBox, A: ABox): { types: Record<string, Set<string>>; roles: [string, string, string][] } {
  const types: Record<string, Set<string>> = {};
  for (const a of A.individuals) types[a] = new Set();
  for (const [a, c] of A.concepts) for (const p of flattenAnd(c)) if (p.k === 'atom') types[a].add(p.n);
  let changed = true;
  while (changed) {
    changed = false;
    for (const a of A.individuals)
      for (const B of [...types[a]])
        for (const rhs of T.lazy.get(B) ?? [])
          for (const p of flattenAnd(rhs))
            if (p.k === 'atom' && !types[a].has(p.n)) {
              types[a].add(p.n);
              changed = true;
            }
  }
  return { types, roles: A.roles };
}

export function cwaHolds(M: ReturnType<typeof cwaModel>, ind: string, c: Concept): boolean {
  switch (c.k) {
    case 'top':
      return true;
    case 'bot':
      return false;
    case 'atom':
      return M.types[ind]?.has(c.n) ?? false;
    case 'not':
      return !cwaHolds(M, ind, c.c);
    case 'and':
      return cwaHolds(M, ind, c.a) && cwaHolds(M, ind, c.b);
    case 'or':
      return cwaHolds(M, ind, c.a) || cwaHolds(M, ind, c.b);
    case 'some':
      return M.roles.some(([r, a, b]) => r === c.r && a === ind && cwaHolds(M, b, c.c));
    case 'all':
      return M.roles.filter(([r, a]) => r === c.r && a === ind).every(([, , b]) => cwaHolds(M, b, c.c));
  }
}

/* ------------------------------------------------------------------ */
/* Lógica por defecto proposicional                                    */
/* ------------------------------------------------------------------ */

export const neg = (l: string) => (l.startsWith('-') ? l.slice(1) : '-' + l);
const atomOf = (l: string) => l.replace(/^-/, '');

export interface Default {
  id: string;
  pre: string[];
  just: string[];
  concl: string;
}

export class DefaultTheory {
  atoms: string[];
  worlds: Record<string, boolean>[];
  W: string[][];
  D: Default[];
  constructor(W: string[][], D: Default[]) {
    this.W = W;
    this.D = D;
    const s = new Set<string>();
    for (const c of W) for (const l of c) s.add(atomOf(l));
    for (const d of D) for (const l of [...d.pre, ...d.just, d.concl]) s.add(atomOf(l));
    this.atoms = [...s].sort();
    this.worlds = [];
    const n = this.atoms.length;
    for (let m = 0; m < 1 << n; m++) {
      const w: Record<string, boolean> = {};
      this.atoms.forEach((a, i) => (w[a] = ((m >> i) & 1) === 1));
      this.worlds.push(w);
    }
  }
  val(l: string, w: Record<string, boolean>) {
    return w[atomOf(l)] !== l.startsWith('-');
  }
  /** índices de los mundos que satisfacen W y los literales: representan Th(W ∪ lits) */
  models(lits: Iterable<string>): number[] {
    const L = [...lits];
    const out: number[] = [];
    this.worlds.forEach((w, i) => {
      if (this.W.every((c) => c.some((l) => this.val(l, w))) && L.every((l) => this.val(l, w))) out.push(i);
    });
    return out;
  }
  entails(M: number[], l: string) {
    return M.every((i) => this.val(l, this.worlds[i]));
  }
  gamma(E: number[]): number[] {
    const S = new Set<string>();
    let changed = true;
    while (changed) {
      changed = false;
      const M = this.models(S);
      for (const d of this.D)
        if (!S.has(d.concl) && d.pre.every((p) => this.entails(M, p)) && !d.just.some((j) => this.entails(E, neg(j)))) {
          S.add(d.concl);
          changed = true;
        }
    }
    return this.models(S);
  }
  /** Extensiones: E = Th(W ∪ conclusiones de un subconjunto de D) con Γ(E) = E. */
  extensions(): { models: number[]; generators: Default[] }[] {
    const out: { models: number[]; generators: Default[] }[] = [];
    const n = this.D.length;
    const seen = new Set<string>();
    for (let m = 0; m < 1 << n; m++) {
      const sub = this.D.filter((_, i) => (m >> i) & 1);
      const E = this.models(sub.map((d) => d.concl));
      if (!E.length) continue;
      const k = E.join(',');
      if (seen.has(k)) continue;
      const G = this.gamma(E);
      if (G.join(',') === k) {
        seen.add(k);
        out.push({ models: E, generators: sub });
      }
    }
    return out;
  }
}

/** Herencia ingenua: recorre las reglas en el orden dado y añade la conclusión si no contradice lo que ya hay. */
export function naiveInheritance(facts: string[], rules: { pre: string[]; concl: string }[]): string[] {
  const F = new Set(facts);
  let changed = true;
  while (changed) {
    changed = false;
    for (const r of rules)
      if (r.pre.every((p) => F.has(p)) && !F.has(r.concl) && !F.has(neg(r.concl))) {
        F.add(r.concl);
        changed = true;
      }
  }
  return [...F];
}

/* ------------------------------------------------------------------ */
/* Mundo de bloques en cálculo de situaciones                          */
/* ------------------------------------------------------------------ */

export type Action = ['mover', string, string] | ['aMesa', string];
export type Fluent = ['Sobre', string, string] | ['EnMesa', string] | ['Libre', string];

export const BLOCKS = ['A', 'B', 'C'];
export const INITIAL: Fluent[] = [
  ['Sobre', 'C', 'A'],
  ['EnMesa', 'A'],
  ['EnMesa', 'B'],
  ['Libre', 'C'],
  ['Libre', 'B'],
];
export const fkey = (f: Fluent) => `${f[0]}(${f.slice(1).join(',')})`;
export const akey = (a: Action) => (a[0] === 'mover' ? `mover(${a[1]},${a[2]})` : `aMesa(${a[1]})`);

export function allFluents(bl = BLOCKS): Fluent[] {
  const out: Fluent[] = [];
  for (const x of bl) for (const y of bl) if (x !== y) out.push(['Sobre', x, y]);
  for (const x of bl) out.push(['EnMesa', x]);
  for (const x of bl) out.push(['Libre', x]);
  return out;
}
export function allActions(bl = BLOCKS): Action[] {
  const out: Action[] = [];
  for (const x of bl) for (const y of bl) if (x !== y) out.push(['mover', x, y]);
  for (const x of bl) out.push(['aMesa', x]);
  return out;
}

const initialSet = new Set(INITIAL.map(fkey));

/** Axiomas de estado sucesor, evaluados por regresión sobre la secuencia de acciones. */
export function holdsSSA(f: Fluent, s: Action[]): boolean {
  if (!s.length) return initialSet.has(fkey(f));
  const a = s[s.length - 1];
  const p = s.slice(0, -1);
  if (f[0] === 'Sobre') {
    const [, x, y] = f;
    return (a[0] === 'mover' && a[1] === x && a[2] === y) || (holdsSSA(f, p) && !(a[0] === 'aMesa' && a[1] === x) && !(a[0] === 'mover' && a[1] === x));
  }
  if (f[0] === 'EnMesa') {
    const x = f[1];
    return (a[0] === 'aMesa' && a[1] === x) || (holdsSSA(f, p) && !(a[0] === 'mover' && a[1] === x));
  }
  const x = f[1];
  const putOn = a[0] === 'mover' && a[2] === x;
  return (holdsSSA(['Sobre', a[1], x], p) && !putOn) || (holdsSSA(f, p) && !putOn);
}

/** Solo axiomas de efecto: true, false o null (la teoría no lo decide). */
export function holdsEffects(f: Fluent, s: Action[]): boolean | null {
  if (!s.length) return initialSet.has(fkey(f));
  const a = s[s.length - 1];
  const p = s.slice(0, -1);
  const x = a[1];
  if (f[0] === 'Sobre') {
    if (a[0] === 'mover' && a[1] === f[1] && a[2] === f[2]) return true;
    if (f[1] === x) return false;
  }
  if (f[0] === 'EnMesa') {
    if (a[0] === 'aMesa' && a[1] === f[1]) return true;
    if (a[0] === 'mover' && f[1] === x) return false;
  }
  if (f[0] === 'Libre') {
    if (a[0] === 'mover' && f[1] === a[2]) return false;
    if (holdsEffects(['Sobre', x, f[1]], p) === true) return true;
  }
  return null;
}

/** Precondiciones: con estado sucesor se deciden siempre; con solo efectos pueden quedar sin decidir (null). */
export function possWith(a: Action, holds: (f: Fluent) => boolean | null): boolean | null {
  const and3 = (vals: (boolean | null)[]) => (vals.some((v) => v === false) ? false : vals.some((v) => v === null) ? null : true);
  const negv = (v: boolean | null) => (v === null ? null : !v);
  if (a[0] === 'mover') {
    if (a[1] === a[2]) return false;
    return and3([holds(['Libre', a[1]]), holds(['Libre', a[2]]), negv(holds(['Sobre', a[1], a[2]]))]);
  }
  return and3([holds(['Libre', a[1]]), negv(holds(['EnMesa', a[1]]))]);
}
