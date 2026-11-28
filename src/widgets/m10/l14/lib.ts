/*
  Utilidades de m10-l14 (Z3 en profundidad).
  - DepSolver: DPLL con suposiciones; si la respuesta es unsat, `core` contiene las suposiciones que usó la refutación.
    Es la misma construcción que la celda «Un solver con suposiciones y núcleos» de la lección.
  - Reglas de dependencias de paquetes (explorador de núcleos), con MUS y reparaciones mínimas por fuerza bruta.
  - Problema de turnos y Fu-Malik paso a paso sobre DepSolver, con el óptimo por fuerza bruta.
  - Simulación explícita de E-matching y MBQI sobre el axioma de la longitud de una lista.
  - Evaluación en 32 bits de los programas de los sketches de CEGIS.
*/

export type Clause = number[];

/* ---------- DPLL con suposiciones y núcleos ---------- */

export class DepSolver {
  clauses: Clause[] = [];
  nvars = 0;
  calls = 0;
  core: Set<number> = new Set();
  model: Map<number, boolean> | null = null;

  newVar(): number {
    this.nvars += 1;
    return this.nvars;
  }
  add(c: Clause) {
    this.clauses.push([...c]);
    for (const l of c) this.nvars = Math.max(this.nvars, Math.abs(l));
  }
  private propagate(val: Map<number, boolean>, dep: Map<number, Set<number>>): Set<number> | null {
    let changed = true;
    while (changed) {
      changed = false;
      for (const c of this.clauses) {
        const free: number[] = [];
        const d = new Set<number>();
        let sat = false;
        for (const l of c) {
          const v = val.get(Math.abs(l));
          if (v === undefined) free.push(l);
          else if (v === l > 0) {
            sat = true;
            break;
          } else dep.get(Math.abs(l))!.forEach((x) => d.add(x));
        }
        if (sat) continue;
        if (free.length === 0) return d;
        if (free.length === 1) {
          const l = free[0];
          val.set(Math.abs(l), l > 0);
          dep.set(Math.abs(l), d);
          changed = true;
        }
      }
    }
    return null;
  }
  private dpll(val: Map<number, boolean>, dep: Map<number, Set<number>>): Set<number> | null {
    const conf = this.propagate(val, dep);
    if (conf) return conf;
    let v = 0;
    for (let i = 1; i <= this.nvars; i++)
      if (!val.has(i)) {
        v = i;
        break;
      }
    if (v === 0) {
      this.model = new Map(val);
      return null;
    }
    const all = new Set<number>();
    for (const b of [true, false]) {
      const v2 = new Map(val);
      const d2 = new Map(dep);
      v2.set(v, b);
      d2.set(v, new Set());
      const r = this.dpll(v2, d2);
      if (r === null) return null;
      r.forEach((x) => all.add(x));
    }
    return all;
  }
  check(assumptions: number[] = []): 'sat' | 'unsat' {
    this.calls += 1;
    const val = new Map<number, boolean>();
    const dep = new Map<number, Set<number>>();
    for (const a of assumptions) {
      const cur = val.get(Math.abs(a));
      if (cur !== undefined && cur !== a > 0) {
        this.core = new Set([...dep.get(Math.abs(a))!, a]);
        return 'unsat';
      }
      val.set(Math.abs(a), a > 0);
      dep.set(Math.abs(a), new Set([a]));
    }
    const r = this.dpll(val, dep);
    if (r === null) return 'sat';
    this.core = r;
    return 'unsat';
  }
}

/* ---------- Explorador de núcleos: dependencias de paquetes ---------- */

// Variables: 1 web 2 (si no, web 1), 2 orm 2 (si no, orm 1), 3 Python 3.12 (si no, 3.8), 4 ssl 3 (si no, ssl 1), 5 módulo de pagos instalado.
export const PKG_VARS = ['web', 'orm', 'python', 'ssl', 'pagos'] as const;
export function pkgValue(v: number, on: boolean): string {
  return [
    on ? 'web 2' : 'web 1',
    on ? 'orm 2' : 'orm 1',
    on ? 'Python 3.12' : 'Python 3.8',
    on ? 'ssl 3' : 'ssl 1',
    on ? 'con pagos' : 'sin pagos',
  ][v - 1];
}
export interface Rule {
  id: string;
  text: string;
  formula: string;
  clauses: Clause[];
}
export const RULES: Rule[] = [
  { id: 'R1', text: 'La aplicación necesita web 2', formula: 'web2', clauses: [[1]] },
  { id: 'R2', text: 'requirements.txt fija orm 1', formula: '¬orm2', clauses: [[-2]] },
  { id: 'R3', text: 'web 2 depende de orm 2', formula: 'web2 → orm2', clauses: [[-1, 2]] },
  { id: 'R4', text: 'web 2 exige Python 3.12', formula: 'web2 → py312', clauses: [[-1, 3]] },
  { id: 'R5', text: 'El servidor solo tiene Python 3.8', formula: '¬py312', clauses: [[-3]] },
  { id: 'R6', text: 'Hay que instalar el módulo de pagos', formula: 'pagos', clauses: [[5]] },
  { id: 'R7', text: 'El módulo de pagos solo funciona con ssl 1', formula: 'pagos → ¬ssl3', clauses: [[-5, -4]] },
  { id: 'R8', text: 'Python 3.12 se compila con ssl 3', formula: 'py312 → ssl3', clauses: [[-3, 4]] },
  { id: 'R9', text: 'Seguridad exige ssl 3', formula: 'ssl3', clauses: [[4]] },
  { id: 'R10', text: 'orm 2 exige Python 3.12', formula: 'orm2 → py312', clauses: [[-2, 3]] },
];
const NPKG = 5;

/** ¿Es satisfacible la conjunción de las reglas de índices `idx`? Fuerza bruta sobre las 32 asignaciones. */
export function rulesModel(idx: number[]): boolean[] | null {
  for (let m = 0; m < 1 << NPKG; m++) {
    const val = (v: number) => ((m >> (v - 1)) & 1) === 1;
    const ok = idx.every((i) => RULES[i].clauses.every((c) => c.some((l) => val(Math.abs(l)) === l > 0)));
    if (ok) return Array.from({ length: NPKG }, (_, k) => val(k + 1));
  }
  return null;
}
export const rulesSat = (idx: number[]) => rulesModel(idx) !== null;

export interface DelStep {
  test: number; // regla que se intenta quitar
  withoutSat: boolean; // ¿el resto es satisfacible sin ella?
  core: number[]; // núcleo tras el paso
}
/** Minimización por eliminación: recorre `core` en orden; quita cada regla si el resto sigue siendo insatisfacible. */
export function deletionTrace(core: number[]): DelStep[] {
  let cur = [...core];
  const steps: DelStep[] = [];
  for (const r of core) {
    const without = cur.filter((x) => x !== r);
    const withoutSat = rulesSat(without);
    if (!withoutSat) cur = without;
    steps.push({ test: r, withoutSat, core: [...cur] });
  }
  return steps;
}

/** Todos los subconjuntos mínimos insatisfacibles de las reglas activas. */
export function allMUS(active: number[]): number[][] {
  const n = active.length;
  const subsets: number[][] = [];
  for (let m = 1; m < 1 << n; m++) subsets.push(active.filter((_, i) => (m >> i) & 1));
  subsets.sort((a, b) => a.length - b.length);
  const mus: number[][] = [];
  for (const S of subsets) {
    if (mus.some((M) => M.every((x) => S.includes(x)))) continue;
    if (!rulesSat(S)) mus.push(S);
  }
  return mus;
}
/** Conjuntos de corrección de tamaño mínimo: las menos reglas que hay que quitar para que el resto sea satisfacible. */
export function minRepairs(active: number[]): number[][] {
  if (rulesSat(active)) return [[]];
  const n = active.length;
  for (let k = 1; k <= n; k++) {
    const out: number[][] = [];
    const rec = (start: number, chosen: number[]) => {
      if (chosen.length === k) {
        if (rulesSat(active.filter((x) => !chosen.includes(x)))) out.push([...chosen]);
        return;
      }
      for (let i = start; i < n; i++) rec(i + 1, [...chosen, active[i]]);
    };
    rec(0, []);
    if (out.length) return out;
  }
  return [];
}

/* ---------- Turnos y Fu-Malik ---------- */

export const PEOPLE = ['Ana', 'Bea', 'Ciro'] as const;
export const SHIFTS = ['LM', 'LT', 'MM', 'MT'] as const; // lunes/martes, mañana/tarde
export const SHIFT_NAME: Record<string, string> = { LM: 'lunes mañana', LT: 'lunes tarde', MM: 'martes mañana', MT: 'martes tarde' };
export const xv = (p: number, t: number) => 1 + p * SHIFTS.length + t;
export const NX = PEOPLE.length * SHIFTS.length;

export function shiftHard(): Clause[] {
  const H: Clause[] = [];
  for (let t = 0; t < SHIFTS.length; t++) {
    H.push(PEOPLE.map((_, p) => xv(p, t)));
    for (let p = 0; p < PEOPLE.length; p++) for (let q = p + 1; q < PEOPLE.length; q++) H.push([-xv(p, t), -xv(q, t)]);
  }
  for (let p = 0; p < PEOPLE.length; p++) {
    H.push([-xv(p, 0), -xv(p, 1)]);
    H.push([-xv(p, 2), -xv(p, 3)]);
    H.push(SHIFTS.map((_, t) => xv(p, t)));
  }
  return H;
}
export interface Pref {
  p: number;
  t: number;
  want: boolean;
}
export const PREFS: Pref[] = [
  { p: 0, t: 2, want: true },
  { p: 0, t: 3, want: true },
  { p: 1, t: 2, want: true },
  { p: 1, t: 1, want: true },
  { p: 1, t: 3, want: false },
  { p: 2, t: 2, want: true },
  { p: 2, t: 1, want: true },
  { p: 2, t: 0, want: false },
];
export const prefText = (s: Pref) => `${PEOPLE[s.p]} ${s.want ? 'quiere' : 'no quiere'} ${SHIFT_NAME[SHIFTS[s.t]]}`;
export const prefLit = (s: Pref) => (s.want ? xv(s.p, s.t) : -xv(s.p, s.t));

export function bruteOpt(active: number[]): number | null {
  const H = shiftHard();
  let best: number | null = null;
  for (let m = 0; m < 1 << NX; m++) {
    const val = (v: number) => ((m >> (v - 1)) & 1) === 1;
    if (!H.every((c) => c.some((l) => val(Math.abs(l)) === l > 0))) continue;
    let k = 0;
    for (const i of active) {
      const l = prefLit(PREFS[i]);
      if (val(Math.abs(l)) !== l > 0) k++;
    }
    if (best === null || k < best) best = k;
  }
  return best;
}

export interface FmStep {
  kind: 'unsat' | 'sat' | 'infeasible';
  core: number[]; // índices de preferencias en el núcleo
  rawCore: number[]; // núcleo antes de minimizar
  relax: number[][]; // variables de relajación de cada preferencia (nombres b1, b2, ... por orden de creación)
  eo: number[][]; // restricciones exactamente-una añadidas hasta ahora
  lb: number; // cota inferior = núcleos encontrados
  calls: number; // llamadas al solver acumuladas
  model: boolean[] | null; // x_{p,t} del modelo final
}

/** Fu-Malik con selectores sobre DepSolver; `minimize` minimiza cada núcleo por eliminación antes de relajarlo. */
export function fuMalikTrace(active: number[], minimize: boolean): FmStep[] {
  const s = new DepSolver();
  shiftHard().forEach((c) => s.add(c));
  s.nvars = NX;
  const soft: Record<number, Clause> = {};
  const sel: Record<number, number> = {};
  const relax: number[][] = PREFS.map(() => []);
  const eo: number[][] = [];
  let bcount = 0;
  for (const i of active) {
    soft[i] = [prefLit(PREFS[i])];
    sel[i] = s.newVar();
    s.add([...soft[i], -sel[i]]);
  }
  const steps: FmStep[] = [];
  for (let it = 0; it < 40; it++) {
    const assum = active.map((i) => sel[i]);
    if (s.check(assum) === 'sat') {
      const model = Array.from({ length: NX }, (_, k) => s.model!.get(k + 1) === true);
      steps.push({ kind: 'sat', core: [], rawCore: [], relax: relax.map((r) => [...r]), eo: eo.map((e) => [...e]), lb: eo.length, calls: s.calls, model });
      return steps;
    }
    const rawSel = assum.filter((a) => s.core.has(a));
    let coreSel = rawSel;
    if (minimize) {
      let cur = [...rawSel];
      let i = 0;
      while (i < cur.length) {
        const trial = [...cur.slice(0, i), ...cur.slice(i + 1)];
        if (s.check(trial) === 'unsat') cur = trial;
        else i++;
      }
      coreSel = cur;
    }
    const toIdx = (sels: number[]) => active.filter((i) => sels.includes(sel[i]));
    const K = toIdx(coreSel);
    const rawIdx = toIdx(rawSel);
    if (K.length === 0) {
      steps.push({ kind: 'infeasible', core: [], rawCore: [], relax: relax.map((r) => [...r]), eo: eo.map((e) => [...e]), lb: eo.length, calls: s.calls, model: null });
      return steps;
    }
    const bs: number[] = [];
    for (const i of K) {
      s.add([-sel[i]]);
      const b = s.newVar();
      bcount += 1;
      relax[i].push(bcount);
      soft[i] = [...soft[i], b];
      sel[i] = s.newVar();
      s.add([...soft[i], -sel[i]]);
      bs.push(b);
    }
    s.add(bs);
    for (let a = 0; a < bs.length; a++) for (let c = a + 1; c < bs.length; c++) s.add([-bs[a], -bs[c]]);
    eo.push(K.map((i) => relax[i][relax[i].length - 1]));
    steps.push({ kind: 'unsat', core: K, rawCore: rawIdx, relax: relax.map((r) => [...r]), eo: eo.map((e) => [...e]), lb: eo.length, calls: s.calls, model: null });
  }
  return steps;
}

/* ---------- E-matching y MBQI sobre ∀x. x ≠ nil → len(x) = 1 + len(next(x)) ---------- */

export type Scenario = 'cerrada' | 'abierta';
export type PatternKey = 'len' | 'next' | 'multi' | 'lennext';
export const PATTERN_TEX: Record<PatternKey, string> = {
  len: String.raw`\{\mathrm{len}(x)\}`,
  next: String.raw`\{\mathrm{next}(x)\}`,
  multi: String.raw`\{\mathrm{len}(x),\, \mathrm{next}(x)\}`,
  lennext: String.raw`\{\mathrm{len}(\mathrm{next}(x))\}`,
};
export interface QClass {
  label: string; // nombre de la clase (un representante)
  isNil: boolean;
  next: number | null; // clase de next(c) si ese término existe
  lenGen: number | null; // generación del término len(c), null si no existe
  nextGen: number | null; // generación del término next(c)
  inst: number | null; // ronda en que se instanció x := c
  depth: number; // número de next aplicados a la raíz (no se usa en nil)
}
export interface QState {
  round: number;
  classes: QClass[];
  newInst: number[]; // clases instanciadas en esta ronda
  skipped: number[]; // coincidencias descartadas (x = nil)
  verdict: 'sigue' | 'unsat' | 'unknown' | 'bucle' | 'sat';
  text: string;
  model?: { label: string; next: string; len: number | null }[];
  failing?: number | null;
}

function initClasses(sc: Scenario): QClass[] {
  if (sc === 'cerrada')
    return [
      { label: 'a', isNil: false, next: 1, lenGen: 0, nextGen: 0, inst: null, depth: 0 },
      { label: 'next(a)', isNil: false, next: 2, lenGen: null, nextGen: 0, inst: null, depth: 1 },
      { label: 'nil', isNil: true, next: null, lenGen: 0, nextGen: null, inst: null, depth: 0 },
    ];
  return [
    { label: 'b', isNil: false, next: null, lenGen: 0, nextGen: null, inst: null, depth: 0 },
    { label: 'nil', isNil: true, next: null, lenGen: 0, nextGen: null, inst: null, depth: 0 },
  ];
}
const nextLabel = (l: string, depth: number) => (depth === 1 ? `next(${l})` : `next${['', '', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'][depth] ?? '^' + depth}(${l})`);

/** Longitudes deducidas de len(nil) = 0 y de las instancias: recorre la cadena desde la raíz. */
function chainOf(cl: QClass[]): number[] {
  const out = [0];
  while (true) {
    const c = cl[out[out.length - 1]];
    if (c.next === null || out.includes(c.next)) break;
    out.push(c.next);
  }
  return out;
}

const MAX_ROUNDS = 8;

export function ematchTrace(sc: Scenario, pat: PatternKey, locale: 'es' | 'en' = 'es'): QState[] {
  const en = locale === 'en';
  const cl = initClasses(sc);
  const states: QState[] = [];
  const snapshot = (round: number, newInst: number[], skipped: number[], verdict: QState['verdict'], text: string): QState => ({
    round,
    classes: cl.map((c) => ({ ...c })),
    newInst,
    skipped,
    verdict,
    text,
  });
  states.push(snapshot(0, [], [], 'sigue', sc === 'cerrada' ? (en ? 'Query terms: a, next(a), next(next(a)) = nil, len(a) and len(nil). Press ▶ for the first E-matching round.' : 'Términos de la consulta: a, next(a), next(next(a)) = nil, len(a) y len(nil). Pulsa ▶ para la primera ronda de E-matching.') : (en ? 'Query terms: b, nil, len(b) and len(nil). No next(·) term exists. Press ▶ for the first round.' : 'Términos de la consulta: b, nil, len(b) y len(nil). No hay ningún término next(·). Pulsa ▶ para la primera ronda.')));
  const skippedNil = new Set<number>();
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    // coincidencias del patrón sobre los términos actuales (módulo las igualdades de las clases)
    const matches: number[] = [];
    cl.forEach((c, i) => {
      let ok = false;
      if (pat === 'len') ok = c.lenGen !== null;
      if (pat === 'next') ok = c.nextGen !== null;
      if (pat === 'multi') ok = c.lenGen !== null && c.nextGen !== null;
      if (pat === 'lennext') ok = c.next !== null && cl[c.next].lenGen !== null;
      if (ok && c.inst === null && !skippedNil.has(i)) matches.push(i);
    });
    const newInst: number[] = [];
    const skipped: number[] = [];
    for (const i of matches) {
      const c = cl[i];
      if (c.isNil) {
        skippedNil.add(i);
        skipped.push(i);
        continue;
      }
      c.inst = round;
      newInst.push(i);
      if (c.lenGen === null) c.lenGen = round;
      if (c.next === null) {
        // término nuevo next(c): una clase nueva
        const depth = c.depth + 1;
        const root = cl[0].label;
        cl.push({ label: nextLabel(root, depth), isNil: false, next: null, lenGen: null, nextGen: null, inst: null, depth });
        c.next = cl.length - 1;
      }
      if (c.nextGen === null) c.nextGen = round;
      const d = cl[c.next!];
      if (d.lenGen === null) d.lenGen = round;
    }
    // ¿contradicción? Solo en la lista cerrada: len(a) queda determinado si la cadena instanciada llega a nil.
    let verdict: QState['verdict'] = 'sigue';
    let text = '';
    const chain = chainOf(cl);
    const instPrefix = chain.findIndex((i) => cl[i].inst === null);
    const reachedNil = instPrefix >= 0 && cl[chain[instPrefix]].isNil;
    const names = (xs: number[]) => xs.map((i) => cl[i].label).join(', ');
    const desc = en ?
      (newInst.length ? `Round ${round}: ${newInst.length === 1 ? 'one new instance' : `${newInst.length} new instances`} (x := ${names(newInst)}).` : `Round ${round}: no new match.`) +
      (skipped.length ? ' Match x := nil is skipped: guard nil ≠ nil is false and the instance adds nothing.' : '') :
      (newInst.length ? `Ronda ${round}: ${newInst.length === 1 ? 'una instancia nueva' : `${newInst.length} instancias nuevas`} (x := ${names(newInst)}).` : `Ronda ${round}: ninguna coincidencia nueva.`) +
      (skipped.length ? ' La coincidencia x := nil se descarta: su guarda nil ≠ nil es falsa y la instancia no aporta nada.' : '');
    if (sc === 'cerrada' && reachedNil) {
      verdict = 'unsat';
      text = en ? `${desc} With len(nil) = 0 and both instances, len(next(a)) = 1 and len(a) = 2, contradicting len(a) ≠ 2: unsat.` : `${desc} Con len(nil) = 0 y las dos instancias, len(next(a)) = 1 y len(a) = 2, que contradice len(a) ≠ 2: unsat.`;
    } else if (newInst.length === 0) {
      verdict = 'unknown';
      text = en ? `${desc} E-matching saturated without contradiction, but this does not prove the axiom for every x: Z3 returns unknown (incomplete quantifiers).` : `${desc} E-matching se ha saturado sin contradicción, pero eso no demuestra que el axioma se cumpla para todo x: Z3 responde unknown (cuantificadores incompletos).`;
    } else if (round === MAX_ROUNDS) {
      verdict = 'bucle';
      text = en ? `${desc} Each instance creates a len(next(·)) term matching the pattern again: the chain never closes. Z3 stops at its generation threshold and returns unknown.` : `${desc} Cada instancia crea un término len(next(·)) que vuelve a encajar con el patrón: la cadena no se cierra nunca. Z3 la corta por su umbral de generación y responde unknown.`;
    } else {
      const created = newInst.map((i) => cl[cl[i].next!].label);
      text = `${desc} ${en ? 'New terms' : 'Términos nuevos'}: len(${created.join('), len(')}).`;
    }
    states.push(snapshot(round, newInst, skipped, verdict, text));
    if (verdict !== 'sigue') break;
  }
  return states;
}

/** MBQI esquemático: modelo candidato (valores libres por defecto: len el menor entero válido, next → nil), comprobación del axioma e instancia donde falla. */
export function mbqiTrace(sc: Scenario, locale: 'es' | 'en' = 'es'): QState[] {
  const en = locale === 'en';
  const cl = initClasses(sc);
  const states: QState[] = [];
  for (let round = 1; round <= 10; round++) {
    const chain = chainOf(cl);
    // prefijo instanciado de la cadena; la primera clase sin instanciar tiene len libre (o 0 si es nil)
    let k = 0;
    while (k < chain.length && cl[chain[k]].inst !== null) k++;
    const tail = chain[k];
    const tailNil = cl[tail].isNil;
    // len(raíz) = k + v, con v = len(cola)
    const okRoot = (v: number) => (sc === 'cerrada' ? k + v !== 2 : k + v > 5);
    let v: number | null = null;
    if (tailNil) v = okRoot(0) ? 0 : null;
    else for (let t = 0; t < 100 && v === null; t++) if (okRoot(t)) v = t;
    const lenOf = new Map<number, number>();
    if (v !== null) chain.forEach((c, j) => j <= k && lenOf.set(c, k - j + v!));
    const nilIdx = cl.findIndex((c) => c.isNil);
    lenOf.set(nilIdx, 0);
    if (v !== null) cl.forEach((_, i) => !lenOf.has(i) && lenOf.set(i, 0)); // valor por defecto de len
    const model = cl.map((c, i) => ({ label: c.label, next: c.isNil ? (en ? 'nil (default)' : 'nil (por defecto)') : c.next !== null ? cl[c.next].label : (en ? 'nil (default)' : 'nil (por defecto)'), len: lenOf.has(i) ? lenOf.get(i)! : null }));
    if (v === null) {
      states.push({ round, classes: cl.map((c) => ({ ...c })), newInst: [], skipped: [], verdict: 'unsat', text: en ? `Round ${round}: existing instances imply len(next(a)) = 1 and len(a) = 2, but the query requires len(a) ≠ 2. No candidate model: unsat.` : `Ronda ${round}: con las instancias ya añadidas, len(next(a)) = 1 y len(a) = 2, y la consulta exige len(a) ≠ 2. No hay modelo candidato: unsat.`, model, failing: null });
      return states;
    }
    // comprobación del axioma en el modelo: primer elemento de la cadena donde falla
    let failing: number | null = null;
    for (const c of chain) {
      if (cl[c].isNil) continue;
      const nx = cl[c].next !== null ? cl[c].next! : nilIdx;
      const lc = lenOf.get(c) ?? 0;
      const ln = lenOf.get(nx) ?? 0;
      if (lc !== 1 + ln) {
        failing = c;
        break;
      }
    }
    if (failing === null) {
      states.push({ round, classes: cl.map((c) => ({ ...c })), newInst: [], skipped: [], verdict: 'sat', text: en ? `Round ${round}: the axiom holds for every element of the candidate model (at nil because the guard is false). MBQI accepts the model: sat.` : `Ronda ${round}: el axioma se cumple en todos los elementos del modelo candidato (en nil, porque la guarda es falsa). MBQI acepta el modelo: sat.`, model, failing: null });
      return states;
    }
    const f = cl[failing];
    const nxVal = 1 + (lenOf.get(f.next ?? nilIdx) ?? 0);
    const msg = en ? `Round ${round}: in the candidate model, x = ${f.label} violates the axiom: len(${f.label}) = ${lenOf.get(failing)}, but 1 + len(next(${f.label})) = ${nxVal}` + (f.next === null ? ` (next(${f.label}) appears in no term and defaults to nil).` : '.') + ` Add instance x := ${f.label}.` : `Ronda ${round}: en el modelo candidato, x = ${f.label} incumple el axioma: len(${f.label}) = ${lenOf.get(failing)}, pero 1 + len(next(${f.label})) = ${nxVal}` + (f.next === null ? ` (next(${f.label}) no aparece en ningún término y el modelo lo manda a nil por defecto).` : '.') + ` Se añade la instancia x := ${f.label}.`;
    states.push({ round, classes: cl.map((c) => ({ ...c })), newInst: [failing], skipped: [], verdict: 'sigue', text: msg, model, failing });
    f.inst = round;
    if (f.lenGen === null) f.lenGen = round;
    if (f.next === null) {
      const depth = f.depth + 1;
      cl.push({ label: nextLabel(cl[0].label, depth), isNil: false, next: null, lenGen: round, nextGen: null, inst: null, depth });
      f.next = cl.length - 1;
      f.nextGen = round;
    }
    if (cl[f.next!].lenGen === null) cl[f.next!].lenGen = round;
  }
  return states;
}

/* ---------- CEGIS: sketches del máximo en 32 bits ---------- */

export const OPS = ['+', '−', '^', '&', '|'] as const;
export const opApply = (o: number, a: number, b: number): number => [(a + b) | 0, (a - b) | 0, a ^ b, a & b, a | b][o];
export type Holes = Record<string, number>;
export type SketchKey = 'corto' | 'completo';
export const SKETCH_HOLES: Record<SketchKey, string[]> = { corto: ['a', 'b', 'k'], completo: ['a', 'b', 'c', 'd', 'k'] };

export function runSketch(sk: SketchKey, h: Holes, x: number, y: number): number {
  if (sk === 'corto') return y ^ (opApply(h.a, x, y) & ~(opApply(h.b, x, y) >> h.k));
  const t = opApply(h.a, x, y) ^ (opApply(h.b, x, y) & opApply(h.d, opApply(h.c, x, y), x));
  return y ^ ((x ^ y) & ~(t >> h.k));
}
export const max32 = (x: number, y: number) => (x >= y ? x : y);

/** Número de candidatos del sketch que aciertan en todos los ejemplos (enumeración completa del espacio). */
export function countConsistent(sk: SketchKey, examples: [number, number][]): { consistent: number; total: number } {
  const ops = sk === 'corto' ? 2 : 4;
  let consistent = 0;
  let total = 0;
  const h: Holes = {};
  const names = ['a', 'b', 'c', 'd'].slice(0, ops);
  const rec = (i: number) => {
    if (i === ops) {
      for (let k = 0; k < 32; k++) {
        h.k = k;
        total++;
        if (examples.every(([x, y]) => runSketch(sk, h, x, y) === max32(x, y))) consistent++;
      }
      return;
    }
    for (let o = 0; o < 5; o++) {
      h[names[i]] = o;
      rec(i + 1);
    }
  };
  rec(0);
  return { consistent, total };
}
