/*
  Utilidades de m10-l15 (verificación y ejecución simbólica). Sin dependencias del kit para poder probarlas con node.

  1. Un minilenguaje (el mismo del laboratorio 1), su ejecución concreta en enteros de 32 bits sin signo y una ejecución
     concólica cuya parte simbólica son expresiones afines de una variable, (x + c) mod 2^32. Para ellas basta un solver
     exacto propio: cada restricción define una unión de intervalos de la variable, y la conjunción es su intersección.
  2. IC3/PDR explícito sobre el algoritmo de Peterson (7 bits): el oráculo SAT es la enumeración de los 128 estados.
     Registra cada paso (cubo malo, consulta relativa, generalización, propagación) para el reproductor.
  3. El modelo de la explosión de caminos: árbol de b^n caminos, estrategias de búsqueda y tamaño de las fórmulas fusionadas.
*/

/* ================================================================== */
/* 1. Minilenguaje, ejecución concreta y concólica                     */
/* ================================================================== */

export const M32 = 2 ** 32 - 1;
export type Cmp = '==' | '!=' | 'u<' | 'u<=' | 'u>' | 'u>=';
export type Ins =
  | { op: 'in'; x: string; line: number }
  | { op: 'set'; x: string; a: string; o?: '+'; b?: string; line: number }
  | { op: 'if'; c: Cmp; a: string; b: string; to: string; line: number }
  | { op: 'goto'; to: string; line: number }
  | { op: 'assert'; c: Cmp; a: string; b: string; line: number }
  | { op: 'halt'; line: number };

/** El analizador de cabeceras del laboratorio 1 (mismo texto). */
export const PARSER_SRC = `in magic
in ver
in len
if magic != 0x4F52594E goto rechaza
if ver u< 3 goto antigua
if ver u> 9 goto rechaza
if ver == 1 goto depuracion
t = len + 8
if t u> 64 goto rechaza
assert len u<= 56
goto fin
antigua:
if len u> 64 goto rechaza
assert len u<= 64
goto fin
depuracion:
r = 2
goto fin
rechaza:
r = 1
fin:
halt`;

/** Comentario que el widget muestra junto a cada línea. */
export const PARSER_NOTES: Record<number, string> = {
  3: '«ORYN»',
  6: 'código muerto: aquí ver ≥ 3',
  7: 'cabecera de 8 bytes',
  8: 'comprobación de longitud',
  9: 'copia len bytes en buf + 8; buf tiene 64',
  13: 'copia len bytes en buf',
};

export function compile(src: string): { prog: Ins[]; labels: Record<string, number>; lines: string[] } {
  const prog: Ins[] = [];
  const labels: Record<string, number> = {};
  const lines = src.split('\n');
  lines.forEach((raw, line) => {
    const l = raw.split('#')[0].trim();
    if (!l) return;
    if (l.endsWith(':')) {
      labels[l.slice(0, -1)] = prog.length;
      return;
    }
    const t = l.split(/\s+/);
    if (t[0] === 'in') prog.push({ op: 'in', x: t[1], line });
    else if (t[0] === 'if') prog.push({ op: 'if', a: t[1], c: t[2] as Cmp, b: t[3], to: t[5], line });
    else if (t[0] === 'goto') prog.push({ op: 'goto', to: t[1], line });
    else if (t[0] === 'assert') prog.push({ op: 'assert', a: t[1], c: t[2] as Cmp, b: t[3], line });
    else if (t[0] === 'halt') prog.push({ op: 'halt', line });
    else if (t[1] === '=') prog.push(t.length === 3 ? { op: 'set', x: t[0], a: t[2], line } : { op: 'set', x: t[0], a: t[2], o: '+', b: t[4], line });
    else throw new Error(`línea no reconocida: ${l}`);
  });
  return { prog, labels, lines };
}

const isConst = (a: string) => /^(0x[0-9a-fA-F]+|\d+)$/.test(a);
const u32 = (x: number) => ((x % 2 ** 32) + 2 ** 32) % 2 ** 32;
function cmpVal(c: Cmp, x: number, y: number) {
  switch (c) {
    case '==': return x === y;
    case '!=': return x !== y;
    case 'u<': return x < y;
    case 'u<=': return x <= y;
    case 'u>': return x > y;
    default: return x >= y;
  }
}
export const negCmp: Record<Cmp, Cmp> = { '==': '!=', '!=': '==', 'u<': 'u>=', 'u<=': 'u>', 'u>': 'u<=', 'u>=': 'u<' };

/** Valor simbólico afín de una variable de entrada: (v + c) mod 2^32, o la constante c si v es null. */
export interface Aff {
  v: string | null;
  c: number;
}
/** Restricción atómica sobre una entrada: (v + c) ⋈ k, ya orientada (como se tomó o negada). */
export interface Atom {
  v: string;
  c: number;
  cmp: Cmp;
  k: number;
  /** índice de la instrucción y línea del código que la generó */
  pc: number;
  line: number;
  kind: 'if' | 'assert';
  /** sentido tomado en la ejecución concreta (para if) o si la aserción se cumplió */
  taken: boolean;
}

export interface Run {
  /** líneas ejecutadas, en orden */
  trace: number[];
  /** condición de camino: una restricción por rama o aserción con entrada simbólica */
  pathCond: Atom[];
  /** aserción violada (línea), si la hubo */
  fail: number | null;
  /** valor final de r (1 rechaza, 2 depuración) o 0 */
  result: number;
}

export type Inputs = Record<string, number>;

/** Ejecución concólica: concreta con u32 y, a la sombra, simbólica afín. */
export function concolicRun(P: ReturnType<typeof compile>, inp: Inputs): Run {
  const { prog, labels } = P;
  const conc: Record<string, number> = {};
  const sym: Record<string, Aff> = {};
  const trace: number[] = [];
  const pathCond: Atom[] = [];
  const valC = (a: string) => (isConst(a) ? u32(parseInt(a)) : conc[a]);
  const valS = (a: string): Aff => (isConst(a) ? { v: null, c: u32(parseInt(a)) } : sym[a]);
  let pc = 0;
  let steps = 0;
  while (pc < prog.length && steps++ < 1000) {
    const ins = prog[pc];
    trace.push(ins.line);
    if (ins.op === 'in') {
      conc[ins.x] = u32(inp[ins.x] ?? 0);
      sym[ins.x] = { v: ins.x, c: 0 };
      pc++;
    } else if (ins.op === 'set') {
      if (!ins.o) {
        conc[ins.x] = valC(ins.a);
        sym[ins.x] = valS(ins.a);
      } else {
        conc[ins.x] = u32(valC(ins.a) + valC(ins.b!));
        const sa = valS(ins.a);
        const sb = valS(ins.b!);
        if (sa.v && sb.v) throw new Error('solo sumas con una constante');
        sym[ins.x] = { v: sa.v ?? sb.v, c: u32(sa.c + sb.c) };
      }
      pc++;
    } else if (ins.op === 'goto') pc = labels[ins.to];
    else if (ins.op === 'if' || ins.op === 'assert') {
      const r = cmpVal(ins.c, valC(ins.a), valC(ins.b));
      const sa = valS(ins.a);
      const sb = valS(ins.b);
      if (sa.v && !sb.v) {
        pathCond.push({ v: sa.v, c: sa.c, cmp: r ? ins.c : negCmp[ins.c], k: sb.c, pc, line: ins.line, kind: ins.op, taken: r });
      } else if (sa.v || sb.v) throw new Error('la variable va a la izquierda');
      if (ins.op === 'assert') {
        if (!r) return { trace, pathCond, fail: ins.line, result: 0 };
        pc++;
      } else pc = r ? labels[ins.to] : pc + 1;
    } else break;
  }
  return { trace, pathCond, fail: null, result: conc.r ?? 0 };
}

/* ---- solver exacto de restricciones unarias afines: uniones de intervalos ---- */

export type IntervalSet = [number, number][];
const FULL: IntervalSet = [[0, M32]];

function normalize(s: IntervalSet): IntervalSet {
  const a = s.filter(([lo, hi]) => lo <= hi).sort((p, q) => p[0] - q[0]);
  const out: IntervalSet = [];
  for (const [lo, hi] of a) {
    if (out.length && lo <= out[out.length - 1][1] + 1) out[out.length - 1][1] = Math.max(out[out.length - 1][1], hi);
    else out.push([lo, hi]);
  }
  return out;
}
export function intersect(a: IntervalSet, b: IntervalSet): IntervalSet {
  const out: IntervalSet = [];
  for (const [l1, h1] of a) for (const [l2, h2] of b) if (Math.max(l1, l2) <= Math.min(h1, h2)) out.push([Math.max(l1, l2), Math.min(h1, h2)]);
  return normalize(out);
}
function cmpSet(cmp: Cmp, k: number): IntervalSet {
  switch (cmp) {
    case '==': return [[k, k]];
    case '!=': return normalize([[0, k - 1], [k + 1, M32]]);
    case 'u<': return normalize([[0, k - 1]]);
    case 'u<=': return [[0, k]];
    case 'u>': return normalize([[k + 1, M32]]);
    default: return [[k, M32]];
  }
}
/**
 * Conjunto de x ∈ [0, 2^32) con (x + c) ⋈ k. Con wrap (bit-vectores), y = (x + c) mod 2^32 y x = y − c mod 2^32, lo que
 * puede partir un intervalo en dos. Con aritmética ideal (Int), y = x + c sin reducir: y recorre [c, c + 2^32 − 1].
 */
export function atomSet(a: { c: number; cmp: Cmp; k: number }, wrap: boolean): IntervalSet {
  const Y = cmpSet(a.cmp, a.k);
  const out: IntervalSet = [];
  if (wrap) {
    for (const [lo, hi] of Y) {
      const l = u32(lo - a.c);
      const h = u32(hi - a.c);
      if (l <= h) out.push([l, h]);
      else out.push([l, M32], [0, h]);
    }
  } else {
    // y = x + c con x ∈ [0, M32]; en enteros ideales y nunca da la vuelta (y puede superar M32).
    const Yi: IntervalSet = Y.map(([lo, hi]) => [lo, hi === M32 && (a.cmp === 'u>' || a.cmp === 'u>=' || a.cmp === '!=') ? Number.MAX_SAFE_INTEGER : hi]);
    for (const [lo, hi] of Yi) out.push([Math.max(0, lo - a.c), Math.min(M32, hi - a.c)]);
  }
  return normalize(out);
}

export interface SolveResult {
  sat: boolean;
  model: Inputs;
  /** conjunto factible de cada variable restringida */
  sets: Record<string, IntervalSet>;
}
/** Resuelve una conjunción de átomos. Conserva el valor actual de cada variable si es factible; si no, toma el menor. */
export function solve(atoms: { v: string; c: number; cmp: Cmp; k: number }[], current: Inputs, wrap: boolean): SolveResult {
  const sets: Record<string, IntervalSet> = {};
  for (const a of atoms) sets[a.v] = intersect(sets[a.v] ?? FULL, atomSet(a, wrap));
  const model: Inputs = { ...current };
  for (const v of Object.keys(sets)) {
    const s = sets[v];
    if (!s.length) return { sat: false, model: current, sets };
    const cur = u32(current[v] ?? 0);
    if (!s.some(([lo, hi]) => cur >= lo && cur <= hi)) model[v] = s[0][0];
  }
  return { sat: true, model, sets };
}

export const hex = (x: number) => `0x${u32(x).toString(16).toUpperCase()}`;
export function atomText(a: { v: string; c: number; cmp: Cmp; k: number }): string {
  const lhs = a.c === 0 ? a.v : `${a.v} + ${a.c}`;
  const k = a.k > 0xffff ? hex(a.k) : String(a.k);
  const sym: Record<Cmp, string> = { '==': '=', '!=': '≠', 'u<': '<', 'u<=': '≤', 'u>': '>', 'u>=': '≥' };
  return `${lhs} ${sym[a.cmp]} ${k}`;
}
export function setText(s: IntervalSet): string {
  if (!s.length) return '∅';
  const f = (x: number) => (x > 0xffff ? hex(x) : String(x));
  return s.map(([lo, hi]) => (lo === hi ? `{${f(lo)}}` : `[${f(lo)}, ${f(hi)}]`)).join(' ∪ ');
}

/** Firma de un camino: la secuencia de (línea, sentido) de sus condiciones. */
export const pathKey = (r: Run) => r.pathCond.map((a) => `${a.line}${a.taken ? 'T' : 'F'}`).join(' ');

/* ================================================================== */
/* 2. IC3/PDR explícito sobre Peterson                                 */
/* ================================================================== */

/** Bits del estado: pc_i = 2 a_i + b_i (L0 libre, L1 bandera puesta, L2 espera, L3 crítica), banderas f_i y turno t. */
export const PVARS = ['a0', 'b0', 'a1', 'b1', 'f0', 'f1', 't'] as const;
export const NSTATES = 128;
export interface PState {
  pc0: number;
  pc1: number;
  f0: number;
  f1: number;
  t: number;
}
export function decode(s: number): PState {
  const b = (i: number) => (s >> i) & 1;
  return { pc0: 2 * b(0) + b(1), pc1: 2 * b(2) + b(3), f0: b(4), f1: b(5), t: b(6) };
}
export function encode(d: PState): number {
  return (d.pc0 >> 1) | ((d.pc0 & 1) << 1) | ((d.pc1 >> 1) << 2) | ((d.pc1 & 1) << 3) | (d.f0 << 4) | (d.f1 << 5) | (d.t << 6);
}
export const INIT = 0;
export const isBad = (s: number) => {
  const d = decode(s);
  return d.pc0 === 3 && d.pc1 === 3;
};
/** Sucesores por entrelazado. Con el fallo, cada proceso escribe el turno antes que su bandera. */
export function successors(s: number, buggy: boolean): number[] {
  const d = decode(s);
  const out: number[] = [];
  for (const i of [0, 1]) {
    const j = 1 - i;
    const pc = i === 0 ? d.pc0 : d.pc1;
    const fj = j === 0 ? d.f0 : d.f1;
    const e: PState = { ...d };
    const setPc = (v: number) => (i === 0 ? (e.pc0 = v) : (e.pc1 = v));
    const setF = (v: number) => (i === 0 ? (e.f0 = v) : (e.f1 = v));
    if (pc === 0) {
      if (buggy) e.t = j;
      else setF(1);
      setPc(1);
    } else if (pc === 1) {
      if (buggy) setF(1);
      else e.t = j;
      setPc(2);
    } else if (pc === 2) {
      if (fj === 0 || d.t === i) setPc(3);
      else continue;
    } else {
      setF(0);
      setPc(0);
    }
    out.push(encode(e));
  }
  return out;
}
export function reachable(buggy: boolean): Map<number, number> {
  const dist = new Map<number, number>([[INIT, 0]]);
  const q = [INIT];
  while (q.length) {
    const s = q.shift()!;
    for (const y of successors(s, buggy)) if (!dist.has(y)) {
      dist.set(y, dist.get(s)! + 1);
      q.push(y);
    }
  }
  return dist;
}

/** Cubo: conjunción de literales (bit, valor). La cláusula aprendida es su negación. */
export type Cube = [number, number][];
export const inCube = (s: number, c: Cube) => c.every(([v, val]) => ((s >> v) & 1) === val);
export const fullCube = (s: number): Cube => PVARS.map((_, v) => [v, (s >> v) & 1]);
const LIT_NAMES = ['a₀', 'b₀', 'a₁', 'b₁', 'f₀', 'f₁', 't'];
export function cubeText(c: Cube): string {
  return c.map(([v, val]) => (val ? '' : '¬') + LIT_NAMES[v]).join(' ∧ ');
}
export function stateText(s: number): string {
  const d = decode(s);
  return `pc₀ = L${d.pc0}, pc₁ = L${d.pc1}, f₀ = ${d.f0}, f₁ = ${d.f1}, t = ${d.t}`;
}

export type Ic3EventKind = 'start' | 'bad' | 'pred' | 'blocked-already' | 'lemma' | 'frame' | 'push' | 'fixpoint' | 'cex';
export interface Ic3Event {
  kind: Ic3EventKind;
  k: number;
  /** pertenencia de cada estado a F_0..F_k (frames[i][s]) */
  frames: Uint8Array[];
  /** nivel del que habla el paso */
  level: number;
  /** cubo en foco (obligación) y cubo generalizado */
  cube?: Cube;
  gen?: Cube;
  /** estado predecesor encontrado */
  pred?: number;
  /** traza del contraejemplo */
  trace?: number[];
  /** invariante final (cubos bloqueados) */
  inv?: Cube[];
  text: string;
  queries: number;
  lemmas: number;
}

export function runIc3(buggy: boolean, locale: 'es' | 'en' = 'es'): Ic3Event[] {
  const en = locale === 'en';
  const TR: number[][] = Array.from({ length: NSTATES }, (_, s) => successors(s, buggy));
  const delta: Cube[][] = [[], []]; // delta[i]: cubos cuyo marco más alto es i (i ≥ 1)
  let k = 1;
  let queries = 0;
  let lemmas = 0;
  const events: Ic3Event[] = [];
  const inF = (s: number, i: number) => {
    if (i === 0) return s === INIT;
    for (let j = i; j < delta.length; j++) for (const c of delta[j]) if (inCube(s, c)) return false;
    return true;
  };
  const snap = (): Uint8Array[] => Array.from({ length: k + 1 }, (_, i) => Uint8Array.from({ length: NSTATES }, (_, s) => (inF(s, i) ? 1 : 0)));
  const emit = (e: Omit<Ic3Event, 'frames' | 'k' | 'queries' | 'lemmas'>) => events.push({ ...e, k, frames: snap(), queries, lemmas });
  /** ¿F_i ∧ ¬c ∧ T ∧ c'? Devuelve el menor predecesor o null. */
  const relInd = (c: Cube, i: number): number | null => {
    queries++;
    for (let x = 0; x < NSTATES; x++) {
      if (!inF(x, i) || inCube(x, c)) continue;
      for (const y of TR[x]) if (inCube(y, c)) return x;
    }
    return null;
  };
  const generalize = (c: Cube, i: number): Cube => {
    let g = c.slice();
    for (const lit of c) {
      const h = g.filter((l) => l !== lit);
      if (!h.length) continue;
      if (!inCube(INIT, h) && relInd(h, i - 1) === null) g = h;
    }
    return g;
  };
  const subsumes = (g: Cube, d: Cube) => g.every(([v, val]) => d.some(([w, x]) => w === v && x === val));

  emit({ kind: 'start', level: 1, text: en ? (buggy ? 'Peterson with the injected bug (turn before flag). F₀ = I is the initial state and F₁ starts without clauses: all states.' : 'Correct Peterson. F₀ = I is the initial state and F₁ starts without clauses: all states.') : (buggy ? 'Peterson con el fallo inyectado (turno antes que bandera). F₀ = I es el estado inicial y F₁ empieza sin cláusulas: todos los estados.' : 'Peterson correcto. F₀ = I es el estado inicial y F₁ empieza sin cláusulas: todos los estados.') });

  type Ob = { level: number; id: number; cube: Cube; parent: Ob | null; state: number };
  const block = (s: number): number[] | null => {
    let cnt = 0;
    const q: Ob[] = [{ level: k, id: 0, cube: fullCube(s), parent: null, state: s }];
    while (q.length) {
      q.sort((p, r) => p.level - r.level || p.id - r.id);
      const ob = q.shift()!;
      // nivel 0, o un predecesor que es el propio estado inicial: la cadena ya es un contraejemplo real
      if (ob.level === 0 || ob.state === INIT) {
        const trace: number[] = [];
        for (let p: Ob | null = ob; p; p = p.parent) trace.push(p.state);
        return trace;
      }
      let present = false;
      for (let x = 0; x < NSTATES && !present; x++) if (inF(x, ob.level) && inCube(x, ob.cube)) present = true;
      if (!present) {
        emit({ kind: 'blocked-already', level: ob.level, cube: ob.cube, text: en ? `Cube ${cubeText(ob.cube)} is already excluded from F${sub(ob.level)} by clauses learned later: nothing to do.` : `El cubo ${cubeText(ob.cube)} ya está excluido de F${sub(ob.level)} por cláusulas aprendidas después: nada que hacer.` });
        continue;
      }
      const x = relInd(ob.cube, ob.level - 1);
      if (x !== null) {
        const me: Ob = { ...ob, id: ++cnt };
        const child: Ob = { level: ob.level - 1, id: ++cnt, cube: fullCube(x), parent: me, state: x };
        q.push(child, me);
        emit({
          kind: 'pred',
          level: ob.level,
          cube: ob.cube,
          pred: x,
          text: en ? `Query F${sub(ob.level - 1)} ∧ ¬s ∧ T ∧ s′ with s = ${stateText(ob.state)}: satisfiable. Predecessor ${stateText(x)} is in F${sub(ob.level - 1)}, so it must first be blocked at level ${ob.level - 1}.` : `Consulta F${sub(ob.level - 1)} ∧ ¬s ∧ T ∧ s′ con s = ${stateText(ob.state)}: satisfacible. El predecesor ${stateText(x)} está en F${sub(ob.level - 1)}, así que hay que bloquearlo antes en el nivel ${ob.level - 1}.`,
        });
      } else {
        const g = generalize(ob.cube, ob.level);
        let j = ob.level;
        while (j < k && relInd(g, j) === null) j++;
        for (let jj = 1; jj <= j; jj++) delta[jj] = delta[jj].filter((d) => !subsumes(g, d));
        delta[j].push(g);
        lemmas++;
        emit({
          kind: 'lemma',
          level: ob.level,
          cube: ob.cube,
          gen: g,
          text: en ? `Query F${sub(ob.level - 1)} ∧ ¬s ∧ T ∧ s′ is unsatisfiable: s has no predecessors in F${sub(ob.level - 1)} outside itself. Generalize from ${ob.cube.length} to ${g.length} literals and add clause ¬(${cubeText(g)}) to ${j === 1 ? 'F₁' : `F₁ … F${sub(j)}`}: it excludes ${countCube(g)} states at once.` : `Consulta F${sub(ob.level - 1)} ∧ ¬s ∧ T ∧ s′ insatisfacible: s no tiene predecesores en F${sub(ob.level - 1)} fuera de sí mismo. Se generaliza de ${ob.cube.length} a ${g.length} literales y la cláusula ¬(${cubeText(g)}) se añade a ${j === 1 ? 'F₁' : `F₁ … F${sub(j)}`}: excluye ${countCube(g)} estados de golpe.`,
        });
        if (j < k) q.push({ ...ob, level: j + 1, id: ++cnt });
      }
    }
    return null;
  };

  for (;;) {
    for (;;) {
      let s = -1;
      for (let x = 0; x < NSTATES; x++) if (inF(x, k) && isBad(x)) {
        s = x;
        break;
      }
      queries++;
      if (s < 0) break;
      emit({ kind: 'bad', level: k, cube: fullCube(s), text: en ? `Query F${sub(k)} ∧ ¬P: satisfiable. Bad state ${stateText(s)} is in F${sub(k)} and must be blocked.` : `Consulta F${sub(k)} ∧ ¬P: satisfacible. El estado malo ${stateText(s)} está en F${sub(k)}: hay que bloquearlo.` });
      const trace = block(s);
      if (trace) {
        emit({ kind: 'cex', level: 0, trace, text: en ? `An obligation contains the initial state. The predecessor chain is a real counterexample of ${trace.length - 1} steps.` : `Una obligación contiene el estado inicial. La cadena de predecesores es un contraejemplo real de ${trace.length - 1} pasos.` });
        return events;
      }
    }
    k++;
    delta.push([]);
    emit({ kind: 'frame', level: k, text: en ? `F${sub(k - 1)} no longer contains bad states. Open frame F${sub(k)} (without clauses) and propagate the clauses forward.` : `F${sub(k - 1)} ya no contiene estados malos. Se abre el marco F${sub(k)} (sin cláusulas) y se propagan las cláusulas hacia delante.` });
    for (let i = 1; i < k; i++) {
      for (const c of delta[i].slice()) {
        if (relInd(c, i) === null) {
          delta[i] = delta[i].filter((d) => d !== c);
          delta[i + 1].push(c);
          emit({ kind: 'push', level: i + 1, gen: c, text: en ? `F${sub(i)} ∧ T ⇒ ¬(${cubeText(c)})′: the clause also holds in F${sub(i + 1)} and moves up one frame.` : `F${sub(i)} ∧ T ⇒ ¬(${cubeText(c)})′: la cláusula también vale en F${sub(i + 1)} y sube un marco.` });
        }
      }
      if (!delta[i].length) {
        const inv: Cube[] = [];
        for (let j = i + 1; j < delta.length; j++) inv.push(...delta[j]);
        emit({ kind: 'fixpoint', level: i, inv, text: en ? `All clauses of F${sub(i)} have moved up: F${sub(i)} = F${sub(i + 1)}. This inductive invariant implies P and consists of ${inv.length} clauses.` : `Todas las cláusulas de F${sub(i)} han subido: F${sub(i)} = F${sub(i + 1)}. Es un invariante inductivo que implica P, formado por ${inv.length} cláusulas.` });
        return events;
      }
    }
  }
}
export function countCube(c: Cube) {
  return 2 ** (PVARS.length - c.length);
}
const SUBS = '₀₁₂₃₄₅₆₇₈₉';
export const sub = (n: number) => String(n).split('').map((d) => SUBS[+d]).join('');

/* ================================================================== */
/* 3. Explosión de caminos                                             */
/* ================================================================== */

/** Generador determinista (mulberry32), igual que rng del kit, para poder usarlo fuera de React. */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Número de nodos internos (estados que ejecutan una iteración) de un árbol completo de profundidad d y ramificación b:
 * C(d) = (b^d − 1)/(b − 1).
 */
export const internal = (b: number, d: number) => (b ** d - 1) / (b - 1);
/**
 * Profundidad con orden aleatorio de los hijos: esperanza de iteraciones ejecutadas hasta crear la hoja del fallo.
 * E(d) = 1 + (b − 1)/2 · C(d − 1) + E(d − 1), E(0) = 0: antes del hijo bueno hay en media (b − 1)/2 subárboles completos.
 */
export function expectedDfs(b: number, n: number) {
  let e = 0;
  for (let d = 1; d <= n; d++) e = 1 + ((b - 1) / 2) * internal(b, d - 1) + e;
  return e;
}
/** Anchura: todos los nodos de los niveles 0..n−2 y, en media, la mitad del nivel n − 1 antes del bueno. */
export const expectedBfs = (b: number, n: number) => internal(b, n - 1) + (b ** (n - 1) + 1) / 2;

export type Strategy = 'dfs' | 'bfs' | 'cov';
export type Variant = 'loop' | 'fsm';
interface TNode {
  depth: number;
  etapa: number;
  id: number; // índice del nodo en su nivel (para el dibujo)
  nuevo: boolean;
  seq: number;
}
/**
 * Simula la búsqueda sobre el árbol de ejecución del programa. Cada iteración de un estado crea sus b hijos en orden
 * aleatorio (semilla) y cubre la línea de cada rama tomada: en el bucle, la línea es la misma en todas las iteraciones
 * (unidad j); en la máquina de estados, cada etapa tiene su código (unidad (etapa, j)). La rama j = b − 1 es la de
 * progreso; el fallo es el hijo de profundidad n con etapa n. Devuelve el número de iteraciones ejecutadas y los nodos
 * expandidos (para dibujarlos), o null si se supera el límite.
 */
export function simulate(b: number, n: number, strat: Strategy, variant: Variant, seed: number, cap = 200000) {
  const rnd = mulberry(seed);
  const covered = new Set<string>();
  const expanded: { depth: number; id: number }[] = [];
  let seq = 0;
  let pend: TNode[] = [{ depth: 0, etapa: 0, id: 0, nuevo: true, seq: seq++ }];
  let head = 0; // para la cola de anchura
  let iters = 0;
  while (iters < cap) {
    let node: TNode | undefined;
    if (strat === 'bfs') node = pend[head++];
    else if (strat === 'dfs') node = pend.pop();
    else {
      // cobertura nueva: el estado más reciente que cubrió código nuevo; si no hay, el más reciente (profundidad)
      let idx = -1;
      for (let i = pend.length - 1; i >= 0; i--) if (pend[i].nuevo) {
        idx = i;
        break;
      }
      if (idx < 0) idx = pend.length - 1;
      node = pend.splice(idx, 1)[0];
    }
    if (!node) return null;
    iters++;
    expanded.push({ depth: node.depth, id: node.id });
    const order = Array.from({ length: b }, (_, j) => j);
    for (let i = b - 1; i > 0; i--) {
      const r = Math.floor(rnd() * (i + 1));
      [order[i], order[r]] = [order[r], order[i]];
    }
    const kids: TNode[] = [];
    for (const j of order) {
      const progress = j === b - 1;
      const etapa = node.etapa + (progress ? 1 : 0);
      const unit = variant === 'loop' ? `${j}` : `${node.etapa}:${j}`;
      const nuevo = !covered.has(unit);
      covered.add(unit);
      const child: TNode = { depth: node.depth + 1, etapa, id: node.id * b + j, nuevo, seq: seq++ };
      if (child.depth === n) {
        if (etapa === n) return { iters, expanded, bugId: child.id };
        continue; // hoja sin fallo: el camino termina
      }
      kids.push(child);
    }
    // la pila saca primero al último: se apilan al revés para explorar en el orden creado
    if (strat === 'dfs') pend.push(...kids.reverse());
    else pend.push(...kids);
    if (strat === 'bfs' && head > 4096) {
      pend = pend.slice(head);
      head = 0;
    }
  }
  return null;
}

/**
 * Fórmulas tras fusionar en la cabecera del bucle, en cada iteración, los b estados que llegan (versión «bucle»):
 *   etapa_i = ite(c_i = K_i, etapa_{i−1} + 1, etapa_{i−1})
 *   modo_i  = ite(c_i = K_i, modo_{i−1}, ite(c_i = 1, 1, ite(c_i = 2, 2, … 0)))   (b − 1 ramas de ruido)
 * Se construyen de verdad como DAG con hash-consing (cada subexpresión, un nodo) y se mide la consulta final
 * «etapa_n = n» junto con modo_n: nodos distintos del DAG y tamaño de la misma fórmula escrita como árbol.
 */
export function mergedFormula(b: number, n: number) {
  const ids = new Map<string, number>();
  const kids: number[][] = [];
  const mk = (key: string, ch: number[]) => {
    const k = `${key}(${ch.join(',')})`;
    let id = ids.get(k);
    if (id === undefined) {
      id = kids.length;
      ids.set(k, id);
      kids.push(ch);
    }
    return id;
  };
  const cst = (v: string) => mk(`#${v}`, []);
  let etapa = cst('0');
  let modo = cst('0');
  for (let i = 0; i < n; i++) {
    const c = mk(`c${i}`, []);
    const prog = mk('=', [c, cst(`K${i}`)]);
    etapa = mk('ite', [prog, mk('+', [etapa, cst('1')]), etapa]);
    let chain = cst('0');
    for (let v = b - 2; v >= 1; v--) chain = mk('ite', [mk('=', [c, cst(String(v))]), cst(String(v)), chain]);
    modo = mk('ite', [prog, modo, chain]);
  }
  // la consulta del fallo (etapa_n = n) y el resto del estado fusionado (modo_n), que también hay que guardar
  const root = mk('estado', [mk('=', [etapa, cst(`n${n}`)]), modo]);
  const seen = new Set<number>();
  const stack = [root];
  while (stack.length) {
    const x = stack.pop()!;
    if (seen.has(x)) continue;
    seen.add(x);
    stack.push(...kids[x]);
  }
  const tree: number[] = new Array(kids.length).fill(0);
  for (let x = 0; x < kids.length; x++) tree[x] = 1 + kids[x].reduce((acc, y) => acc + tree[y], 0); // los hijos tienen id menor
  return { dag: seen.size, tree: tree[root] };
}
