/*
  Utilidades de m10-l18 (sistemas de producción, Rete y sistemas expertos). Lo que dibujan los interactivos
  sale de estos algoritmos, que son los mismos que las celdas de la lección:
  - Rete: memorias alfa, memorias beta y nodos join sin índices, con la misma cuenta de comparaciones que la
    celda «Un motor Rete desde cero» (una por prueba alfa y una por cada par token-hecho examinado en un join),
    y el coste del emparejador ingenuo de bucles anidados (W por el primer patrón y W por cada parcial).
  - Sistema de producción con agenda: emparejamiento completo, estrategias textual, prioridad, recencia,
    especificidad, LEX y MEA, refracción y modify como retirar más insertar (celda «Un sistema de producción mínimo»).
  - Encadenamiento hacia atrás con preguntas, memoria de respuestas, por qué y cómo (celda del sistema experto).
*/

export type Val = string | number;
export type Fact = Val[];
export type Pattern = Val[];
export type Bind = Record<string, Val>;

export const isVar = (x: Val): x is string => typeof x === 'string' && x.startsWith('?');

export function bindPattern(p: Pattern, f: Fact, b: Bind): Bind | null {
  if (p.length !== f.length) return null;
  const out: Bind = { ...b };
  for (let i = 0; i < p.length; i++) {
    const x = p[i];
    if (isVar(x)) {
      if (x === '?_') continue;
      if (x in out && out[x] !== f[i]) return null;
      out[x] = f[i];
    } else if (x !== f[i]) return null;
  }
  return out;
}

export const fmtFact = (f: Fact) => `(${f.join(' ')})`;

/* ================================================================== */
/* 1. Rete                                                             */
/* ================================================================== */

export interface ReteTest {
  text: string;
  vars: string[];
  f: (...v: Val[]) => boolean;
}
export interface ReteRule {
  name: string;
  lhs: Pattern[];
  tests: ReteTest[];
}

interface Token {
  tags: number[];
  b: Bind;
}

export interface AlphaMem {
  id: string;
  type: string;
  arity: number;
  consts: [number, Val][];
  facts: Map<number, Fact>;
  succ: { kind: 'first' | 'join'; node: string }[];
}
export interface BetaMem {
  id: string;
  tokens: Map<string, Token>;
  children: string[];
  prods: string[];
}
export interface JoinNode {
  id: string;
  left: string; // id de la memoria beta de la izquierda
  alpha: string;
  pattern: Pattern;
  tests: ReteTest[];
  out: string; // id de la memoria beta de salida
  right: Map<number, Fact>;
}

/** Lo que pasó en cada nodo al insertar un hecho: comparaciones y tokens nuevos. */
export interface NodeHit {
  comps: number;
  added: number;
}
export interface InsertLog {
  fact: Fact;
  tag: number;
  alphaTested: string[];
  alphaPassed: string[];
  hits: Record<string, NodeHit>; // por id de join o de memoria beta de primer nivel
  comps: number;
  naive: number;
  newActs: { rule: string; tags: number[] }[];
  agenda: { rule: string; tags: number[] }[];
  memSizes: Record<string, number>;
}

export interface ReteNet {
  alphas: AlphaMem[];
  betas: Record<string, BetaMem>;
  joins: Record<string, JoinNode>;
  chains: Record<string, string[]>; // regla -> memorias beta de sus niveles
  prodOf: Record<string, string>; // regla -> memoria beta final
}

/** Compila las reglas en una red. Sin compartir, cada regla tiene sus propios nodos beta (las alfa se comparten siempre). */
export function compileRete(rules: ReteRule[], share: boolean): ReteNet {
  const alphas: AlphaMem[] = [];
  const betas: Record<string, BetaMem> = {};
  const joins: Record<string, JoinNode> = {};
  const keyToNode = new Map<string, string>();
  const chains: Record<string, string[]> = {};
  const prodOf: Record<string, string> = {};
  let nj = 0;
  let nb = 0;
  const alphaFor = (p: Pattern): AlphaMem => {
    const consts: [number, Val][] = [];
    p.forEach((x, i) => {
      if (i > 0 && !isVar(x)) consts.push([i, x]);
    });
    const type = String(p[0]);
    const found = alphas.find((a) => a.type === type && a.arity === p.length && JSON.stringify(a.consts) === JSON.stringify(consts));
    if (found) return found;
    const a: AlphaMem = { id: `a:${type}${consts.map(([, v]) => '/' + v).join('')}`, type, arity: p.length, consts, facts: new Map(), succ: [] };
    alphas.push(a);
    return a;
  };
  for (const r of rules) {
    const own = share ? '' : r.name;
    const k0 = JSON.stringify(['first', r.lhs[0], own]);
    if (!keyToNode.has(k0)) {
      const id = `p${++nb}`;
      betas[id] = { id, tokens: new Map(), children: [], prods: [] };
      keyToNode.set(k0, id);
      alphaFor(r.lhs[0]).succ.push({ kind: 'first', node: id });
    }
    let mem = keyToNode.get(k0)!;
    const chain = [mem];
    const bound = new Set(r.lhs[0].filter(isVar) as string[]);
    let pending = [...r.tests];
    for (const p of r.lhs.slice(1)) {
      (p.filter(isVar) as string[]).forEach((v) => bound.add(v));
      const now = pending.filter((t) => t.vars.every((v) => bound.has(v)));
      pending = pending.filter((t) => !now.includes(t));
      const k = JSON.stringify(['join', mem, p, now.map((t) => t.text), own]);
      if (!keyToNode.has(k)) {
        const id = `j${++nj}`;
        const out = `m${nj}`;
        betas[out] = { id: out, tokens: new Map(), children: [], prods: [] };
        const a = alphaFor(p);
        joins[id] = { id, left: mem, alpha: a.id, pattern: p, tests: now, out, right: new Map() };
        betas[mem].children.push(id);
        a.succ.push({ kind: 'join', node: id });
        keyToNode.set(k, id);
      }
      mem = joins[keyToNode.get(k)!].out;
      chain.push(mem);
    }
    betas[mem].prods.push(r.name);
    chains[r.name] = chain;
    prodOf[r.name] = mem;
  }
  return { alphas, betas, joins, chains, prodOf };
}

/** Inserta los hechos uno a uno en una red recién compilada y devuelve lo que pasó en cada inserción. */
export function runRete(rules: ReteRule[], facts: Fact[], share: boolean): { net: ReteNet; logs: InsertLog[] } {
  const net = compileRete(rules, share);
  const wm = new Map<number, Fact>();
  const agenda = new Map<string, { rule: string; tags: number[] }>();
  const joinOfOut: Record<string, string> = {};
  Object.values(net.joins).forEach((j) => (joinOfOut[j.out] = j.id));
  const logs: InsertLog[] = [];
  let tag = 0;
  for (const fact of facts) {
    tag += 1;
    wm.set(tag, fact);
    const hits: Record<string, NodeHit> = {};
    const hit = (id: string) => (hits[id] ??= { comps: 0, added: 0 });
    let comps = 0;
    const newActs: { rule: string; tags: number[] }[] = [];
    const addToken = (memId: string, tags: number[], b: Bind) => {
      const m = net.betas[memId];
      const key = tags.join(',');
      if (m.tokens.has(key)) return;
      m.tokens.set(key, { tags, b });
      hit(joinOfOut[memId] ?? memId).added += 1;
      for (const r of m.prods) {
        const act = { rule: r, tags };
        agenda.set(`${r}|${key}`, act);
        newActs.push(act);
      }
      for (const jid of m.children) leftActivate(jid, tags, b);
    };
    const join = (j: JoinNode, tags: number[], b: Bind, et: number, f: Fact) => {
      comps += 1;
      hit(j.id).comps += 1;
      const b2 = bindPattern(j.pattern, f, b); // las constantes ya las comprobó la memoria alfa
      if (b2 && j.tests.every((t) => t.f(...t.vars.map((v) => b2[v])))) addToken(j.out, [...tags, et], b2);
    };
    const leftActivate = (jid: string, tags: number[], b: Bind) => {
      const j = net.joins[jid];
      for (const [et, f] of [...j.right]) join(j, tags, b, et, f);
    };
    const alphaTested: string[] = [];
    const alphaPassed: string[] = [];
    for (const a of net.alphas) {
      if (a.type !== String(fact[0]) || a.arity !== fact.length) continue;
      comps += 1;
      alphaTested.push(a.id);
      if (!a.consts.every(([i, v]) => fact[i] === v)) continue;
      alphaPassed.push(a.id);
      a.facts.set(tag, fact);
      for (const s of a.succ) {
        if (s.kind === 'join') {
          const j = net.joins[s.node];
          j.right.set(tag, fact);
          for (const t of [...net.betas[j.left].tokens.values()]) join(j, t.tags, t.b, tag, fact);
        } else {
          const r = rules.find((rr) => net.chains[rr.name][0] === s.node)!;
          const b = bindPattern(r.lhs[0], fact, {});
          if (b) addToken(s.node, [tag], b);
        }
      }
    }
    const W = wm.size;
    let naive = 0;
    for (const r of rules) {
      const ch = net.chains[r.name];
      naive += W * (1 + ch.slice(0, -1).reduce((s, m) => s + net.betas[m].tokens.size, 0));
    }
    const memSizes: Record<string, number> = {};
    Object.values(net.betas).forEach((m) => (memSizes[m.id] = m.tokens.size));
    net.alphas.forEach((a) => (memSizes[a.id] = a.facts.size));
    logs.push({ fact, tag, alphaTested, alphaPassed, hits, comps, naive, newActs, agenda: [...agenda.values()], memSizes });
  }
  return { net, logs };
}

/* Las reglas y los eventos del interactivo de Rete (los mismos que la celda). */
const before: ReteTest = { text: '?t1 < ?t2', vars: ['?t1', '?t2'], f: (a, b) => (a as number) < (b as number) };
const after: ReteTest = { text: '?t2 < ?t3', vars: ['?t2', '?t3'], f: (a, b) => (a as number) < (b as number) };
export const DEMO_RULES: ReteRule[] = [
  { name: 'fuerza-bruta', lhs: [['fallo', '?ip', '?t1'], ['fallo', '?ip', '?t2'], ['exito', '?ip', '?u', '?t3']], tests: [before, after] },
  { name: 'fuerza-bruta-admin', lhs: [['fallo', '?ip', '?t1'], ['fallo', '?ip', '?t2'], ['exito', '?ip', 'admin', '?t3']], tests: [before, after] },
  { name: 'lista-negra', lhs: [['exito', '?ip', '?u', '?t'], ['negra', '?ip']], tests: [] },
];
export const DEMO_EVENTS: Fact[] = [
  ['negra', 'X'],
  ['fallo', 'A', 1],
  ['exito', 'C', 'luis', 2],
  ['fallo', 'A', 3],
  ['fallo', 'B', 4],
  ['exito', 'A', 'ana', 5],
  ['fallo', 'B', 6],
  ['fallo', 'A', 7],
  ['exito', 'B', 'admin', 8],
  ['exito', 'X', 'eva', 9],
  ['fallo', 'B', 10],
  ['exito', 'A', 'ana', 11],
];

/* ================================================================== */
/* 2. Sistema de producción con agenda                                 */
/* ================================================================== */

export type Strategy = 'textual' | 'prioridad' | 'recencia' | 'especificidad' | 'LEX' | 'MEA';
export type Action =
  | { kind: 'assert'; pattern: Pattern }
  | { kind: 'modify'; ce: number; pos: number; value: Val | { add: string; n: number } }
  | { kind: 'retract'; ce: number };

export interface PRule {
  name: string;
  lhs: Pattern[];
  rhs: Action[];
  salience?: number;
}

/** Como en CLIPS: una comparación por constante (sin contar el nombre de la relación) y por variable repetida. */
export function specificity(r: PRule): number {
  const seen = new Set<string>();
  let n = 0;
  for (const p of r.lhs)
    for (const x of p.slice(1)) {
      if (isVar(x)) {
        if (x !== '?_' && seen.has(x)) n += 1;
        seen.add(x);
      } else n += 1;
    }
  return n;
}

export interface Inst {
  rule: PRule;
  tags: number[];
  b: Bind;
  key: string;
}

function instances(rules: PRule[], wm: Map<number, Fact>): Inst[] {
  const out: Inst[] = [];
  for (const r of rules) {
    let partial: { tags: number[]; b: Bind }[] = [{ tags: [], b: {} }];
    for (const p of r.lhs) {
      const next: { tags: number[]; b: Bind }[] = [];
      for (const { tags, b } of partial)
        for (const [et, f] of wm) {
          const b2 = bindPattern(p, f, b);
          if (b2) next.push({ tags: [...tags, et], b: b2 });
        }
      partial = next;
    }
    for (const { tags, b } of partial) out.push({ rule: r, tags, b, key: `${r.name}|${tags.join(',')}` });
  }
  return out;
}

const desc = (tags: number[]) => [...tags].sort((a, b) => b - a);
function cmpLex(a: number[], b: number[]): number {
  // >0 si a es más reciente que b en el orden de LEX (comparación lexicográfica de etiquetas ordenadas)
  const x = desc(a);
  const y = desc(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
}

/** Comparador: >0 si a gana a b con la estrategia dada. order: posición textual de cada regla. */
export function compareInst(s: Strategy, a: Inst, b: Inst, order: Record<string, number>): number {
  const textual = order[b.rule.name] - order[a.rule.name];
  const chain = (...cs: number[]) => cs.find((c) => c !== 0) ?? 0;
  switch (s) {
    case 'textual':
      return textual;
    case 'prioridad':
      return chain((a.rule.salience ?? 0) - (b.rule.salience ?? 0), textual);
    case 'recencia':
      return chain(cmpLex(a.tags, b.tags), textual);
    case 'especificidad':
      return chain(specificity(a.rule) - specificity(b.rule), textual);
    case 'LEX':
      return chain(cmpLex(a.tags, b.tags), specificity(a.rule) - specificity(b.rule), textual);
    case 'MEA':
      return chain(a.tags[0] - b.tags[0], cmpLex(a.tags, b.tags), specificity(a.rule) - specificity(b.rule), textual);
  }
}

export interface Cycle {
  wm: [number, Fact][]; // memoria de trabajo ANTES de disparar
  agenda: Inst[]; // conjunto conflicto ordenado (el primero es el que se dispara)
  blocked: Inst[]; // instancias que la refracción quita de la agenda
  fired: Inst | null;
  added: number[]; // etiquetas creadas por el disparo
  removed: number[]; // etiquetas retiradas por el disparo
}

export function runProduction(
  rules: PRule[],
  facts: Fact[],
  strategy: Strategy,
  refraction: boolean,
  maxCycles = 12,
): { cycles: Cycle[]; final: [number, Fact][]; end: 'reposo' | 'límite' } {
  const wm = new Map<number, Fact>();
  let clock = 0;
  const insert = (f: Fact): number | null => {
    for (const g of wm.values()) if (JSON.stringify(g) === JSON.stringify(f)) return null; // sin duplicados
    clock += 1;
    wm.set(clock, f);
    return clock;
  };
  facts.forEach(insert);
  const order: Record<string, number> = {};
  rules.forEach((r, i) => (order[r.name] = i));
  const fired = new Set<string>();
  const cycles: Cycle[] = [];
  for (let c = 0; c < maxCycles; c++) {
    const all = instances(rules, wm);
    const agenda = all.filter((i) => !(refraction && fired.has(i.key)));
    const blocked = all.filter((i) => refraction && fired.has(i.key));
    agenda.sort((a, b) => compareInst(strategy, b, a, order));
    const snapshot: [number, Fact][] = [...wm.entries()];
    if (!agenda.length) {
      cycles.push({ wm: snapshot, agenda, blocked, fired: null, added: [], removed: [] });
      return { cycles, final: snapshot, end: 'reposo' };
    }
    const win = agenda[0];
    fired.add(win.key);
    const added: number[] = [];
    const removed: number[] = [];
    for (const act of win.rule.rhs) {
      if (act.kind === 'assert') {
        const t = insert(act.pattern.map((x) => (isVar(x) ? win.b[x] : x)));
        if (t !== null) added.push(t);
      } else if (act.kind === 'retract') {
        const et = win.tags[act.ce];
        if (wm.delete(et)) removed.push(et);
      } else {
        const et = win.tags[act.ce];
        const f = wm.get(et);
        if (!f) continue;
        const g = [...f];
        const v = act.value;
        g[act.pos] = typeof v === 'object' ? (win.b[v.add] as number) + v.n : v;
        wm.delete(et);
        removed.push(et);
        const t = insert(g);
        if (t !== null) added.push(t);
      }
    }
    cycles.push({ wm: snapshot, agenda, blocked, fired: win, added, removed });
  }
  return { cycles, final: [...wm.entries()], end: 'límite' };
}

/* El ejemplo de triaje y el del contador: los mismos que las celdas. */
export const TRIAGE_RULES: PRule[] = [
  { name: 'bloquear', lhs: [['alerta', '?ip', '?tipo', 'abierta']], rhs: [{ kind: 'assert', pattern: ['bloqueo', '?ip'] }, { kind: 'modify', ce: 0, pos: 3, value: 'bloqueada' }] },
  { name: 'descartar', lhs: [['alerta', '?ip', '?tipo', 'abierta'], ['lista-blanca', '?ip']], rhs: [{ kind: 'modify', ce: 0, pos: 3, value: 'descartada' }], salience: 10 },
  {
    name: 'escalar',
    lhs: [['fase', 'triaje'], ['alerta', '?ip', 'fuerza-bruta', 'abierta'], ['exito', '?ip', '?u']],
    rhs: [{ kind: 'assert', pattern: ['incidente', '?ip', '?u'] }, { kind: 'modify', ce: 1, pos: 3, value: 'escalada' }],
  },
  { name: 'avisar', lhs: [['incidente', '?ip', '?u']], rhs: [] },
];
export const TRIAGE_FACTS: Fact[] = [
  ['fase', 'triaje'],
  ['lista-blanca', '10.0.0.7'],
  ['alerta', '10.0.0.7', 'fuerza-bruta', 'abierta'],
  ['exito', '10.0.0.7', 'ana'],
];
export const COUNTER_FACTS: Fact[] = [
  ['intentos', '10.0.0.7', 0],
  ['fallo', '10.0.0.7', 1],
  ['fallo', '10.0.0.7', 2],
];
export const counterRules = (consume: boolean): PRule[] => [
  {
    name: 'contar',
    lhs: [['intentos', '?ip', '?n'], ['fallo', '?ip', '?t']],
    rhs: consume
      ? [{ kind: 'modify', ce: 0, pos: 2, value: { add: '?n', n: 1 } }, { kind: 'retract', ce: 1 }]
      : [{ kind: 'modify', ce: 0, pos: 2, value: { add: '?n', n: 1 } }],
  },
];

/** Texto de una regla en notación tipo CLIPS, para mostrarla. */
export function ruleText(r: PRule): string {
  const lhs = r.lhs.map((p) => fmtFact(p)).join(' ');
  const rhs = r.rhs
    .map((a) => {
      if (a.kind === 'assert') return `assert ${fmtFact(a.pattern)}`;
      if (a.kind === 'retract') return `retract CE${a.ce + 1}`;
      const v = typeof a.value === 'object' ? `${a.value.add}+${a.value.n}` : a.value;
      return `modify CE${a.ce + 1}: ${v}`;
    })
    .join('; ');
  return `${lhs} ⇒ ${rhs || '(avisa)'}`;
}

/* ================================================================== */
/* 3. Encadenamiento hacia atrás con explicaciones                     */
/* ================================================================== */

export interface BRule {
  name: string;
  concl: string;
  prem: string[]; // «no x» exige que la pregunta x se haya respondido «no»
  text: string;
}

export type Answer = 'si' | 'no' | 'nose';

export interface Proof {
  atom: string;
  rule?: BRule; // si se probó por una regla
  answer?: Answer; // si es una pregunta
  kids: Proof[];
}

export interface ChainState {
  /** pregunta pendiente (si la consulta está detenida esperando respuesta) */
  ask: string | null;
  /** pila de (regla, objetivo) abiertos cuando se hace la pregunta, de fuera adentro */
  stack: { rule: BRule; goal: string }[];
  /** conclusión, si la consulta ha terminado */
  result: string | null;
  proofs: Record<string, Proof>;
  /** orden en que el motor intentó cada regla y con qué resultado (para el árbol) */
  tried: { rule: string; goal: string; ok: boolean | null; depth: number }[];
  asked: string[];
}

class NeedAnswer {
  constructor(
    public atom: string,
    public stack: { rule: BRule; goal: string }[],
  ) {}
}

/**
 * Consulta por encadenamiento hacia atrás, recalculada desde cero con las respuestas dadas hasta ahora: o termina
 * con una conclusión, o se detiene en la primera pregunta sin respuesta. Es el mismo algoritmo que la celda,
 * con «no sé» tratado como «no» en las premisas positivas y como desconocido (falla) en las negadas.
 */
export function consult(rules: BRule[], askable: Set<string>, hypotheses: string[], answers: Record<string, Answer>): ChainState {
  const proofs: Record<string, Proof | null> = {};
  const stack: { rule: BRule; goal: string }[] = [];
  const tried: ChainState['tried'] = [];
  const asked: string[] = [];
  const ask = (q: string): Answer => {
    if (!(q in answers)) throw new NeedAnswer(q, [...stack]);
    if (!asked.includes(q)) asked.push(q);
    return answers[q];
  };
  const prove = (goal: string): Proof | null => {
    if (goal.startsWith('no ')) {
      const q = goal.slice(3);
      const a = ask(q);
      return a === 'no' ? { atom: goal, answer: a, kids: [] } : null;
    }
    if (askable.has(goal)) {
      const a = ask(goal);
      return a === 'si' ? { atom: goal, answer: a, kids: [] } : null;
    }
    if (goal in proofs) return proofs[goal];
    for (const r of rules) {
      if (r.concl !== goal) continue;
      stack.push({ rule: r, goal });
      const idx = tried.length;
      tried.push({ rule: r.name, goal, ok: null, depth: stack.length - 1 });
      const kids: Proof[] = [];
      let ok = true;
      for (const p of r.prem) {
        const k = prove(p);
        if (!k) {
          ok = false;
          break;
        }
        kids.push(k);
      }
      stack.pop();
      tried[idx].ok = ok;
      if (ok) {
        const pr: Proof = { atom: goal, rule: r, kids };
        proofs[goal] = pr;
        return pr;
      }
    }
    proofs[goal] = null;
    return null;
  };
  try {
    for (const h of hypotheses) {
      if (prove(h)) {
        const ps: Record<string, Proof> = {};
        Object.entries(proofs).forEach(([k, v]) => v && (ps[k] = v));
        return { ask: null, stack: [], result: h, proofs: ps, tried, asked };
      }
    }
    return { ask: null, stack: [], result: null, proofs: {}, tried, asked };
  } catch (e) {
    if (e instanceof NeedAnswer) {
      const ps: Record<string, Proof> = {};
      Object.entries(proofs).forEach(([k, v]) => v && (ps[k] = v));
      return { ask: e.atom, stack: e.stack, result: null, proofs: ps, tried, asked };
    }
    throw e;
  }
}

/* Base de conocimiento del interactivo: triaje de una alerta de inicio de sesión. */
export const TRIAGE_KB: BRule[] = [
  { name: 'T1', concl: 'incidente crítico', prem: ['cuenta comprometida', 'cuenta privilegiada'], text: 'una cuenta privilegiada comprometida es un incidente crítico' },
  { name: 'T2', concl: 'incidente', prem: ['cuenta comprometida'], text: 'una cuenta comprometida es un incidente' },
  { name: 'T3', concl: 'falso positivo', prem: ['el usuario confirma el acceso'], text: 'si el titular reconoce el acceso, es un falso positivo' },
  { name: 'T4', concl: 'vigilar', prem: [], text: 'si nada de lo anterior se cumple, se vigila la cuenta' },
  { name: 'T5', concl: 'cuenta comprometida', prem: ['fuerza bruta', 'acceso con éxito después'], text: 'fuerza bruta seguida de un acceso que entra' },
  { name: 'T6', concl: 'cuenta comprometida', prem: ['viaje imposible', 'no MFA superado'], text: 'viaje imposible sin un segundo factor que lo respalde' },
  { name: 'T7', concl: 'fuerza bruta', prem: ['muchos fallos seguidos', 'IP externa'], text: 'diez o más fallos en cinco minutos desde fuera' },
  { name: 'T8', concl: 'fuerza bruta', prem: ['IP en lista negra'], text: 'una IP conocida por atacar cuenta como fuerza bruta' },
];
export const TRIAGE_ASKABLE = new Set([
  'cuenta privilegiada',
  'el usuario confirma el acceso',
  'acceso con éxito después',
  'viaje imposible',
  'MFA superado',
  'muchos fallos seguidos',
  'IP externa',
  'IP en lista negra',
]);
export const TRIAGE_HYP = ['incidente crítico', 'incidente', 'falso positivo', 'vigilar'];
export const QUESTION_TEXT: Record<string, string> = {
  'cuenta privilegiada': '¿La cuenta es privilegiada (administración, servicio, dominio)?',
  'el usuario confirma el acceso': '¿El titular de la cuenta confirma que fue él?',
  'acceso con éxito después': '¿Hubo un inicio de sesión con éxito después de los fallos?',
  'viaje imposible': '¿Hay dos accesos desde lugares incompatibles en poco tiempo?',
  'MFA superado': '¿El acceso superó un segundo factor (MFA)?',
  'muchos fallos seguidos': '¿Hubo diez o más fallos en cinco minutos?',
  'IP externa': '¿La IP de origen es externa a la organización?',
  'IP en lista negra': '¿La IP está en una lista negra de inteligencia de amenazas?',
};
