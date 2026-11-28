/*
  Utilidades de m10-l12 (CDCL).
  - El ejemplo fijo del grafo de implicaciones (el mismo que construye la primera celda de la lección).
  - Un CDCL pequeño y legible que registra cada paso, para la reproducción animada.
  Literales DIMACS: v > 0 es x_v verdadero, −v es x_v falso.
*/

export type Clause = number[];

export const SUB = (n: number) =>
  String(n)
    .split('')
    .map((d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)])
    .join('');
export const litName = (l: number) => `${l < 0 ? '¬' : ''}x${SUB(Math.abs(l))}`;
export const clauseText = (c: Clause) => (c.length ? c.map(litName).join(' ∨ ') : '□ (vacía)');

/* ------------------------------------------------------------------ */
/* El ejemplo del grafo de implicaciones                               */
/* ------------------------------------------------------------------ */

/** Las once cláusulas del ejemplo. C11 es la que entra en conflicto. */
export const EXAMPLE: Clause[] = [
  [-1, 2], // C1
  [-3, 4], // C2
  [-5, 6], // C3
  [-7, 8], // C4
  [-8, -2, 9], // C5
  [-8, -4, 10], // C6
  [-8, 14], // C7
  [-9, -10, 11], // C8
  [-11, -5, -6, 12], // C9
  [-11, 13], // C10
  [-12, -13, -4], // C11
];
export const EXAMPLE_DECISIONS = [1, 3, 5, 7];

export interface TrailEntry {
  lit: number;
  level: number;
  reason: number; // índice de cláusula, −1 si es decisión
  pos: number;
}

export interface Propagated {
  trail: TrailEntry[];
  conflict: number; // índice de la cláusula en conflicto o −1
  byVar: Map<number, TrailEntry>;
}

/**
 * Propagación unitaria «de libro» con cola: al hacerse falso un literal, se recorren las cláusulas en orden de índice
 * buscando unitarias y conflictos. Es la misma regla que usa la primera celda de la lección, así que el trail
 * (y por tanto el grafo) es idéntico.
 */
export function runDecisions(F: Clause[], decisions: number[]): Propagated {
  const val = new Map<number, number>();
  const trail: TrailEntry[] = [];
  const byVar = new Map<number, TrailEntry>();
  const value = (l: number) => {
    const v = val.get(Math.abs(l));
    return v === undefined ? 0 : l > 0 ? v : -v;
  };
  const assign = (l: number, level: number, reason: number) => {
    val.set(Math.abs(l), l > 0 ? 1 : -1);
    const e = { lit: l, level, reason, pos: trail.length };
    trail.push(e);
    byVar.set(Math.abs(l), e);
  };
  let qhead = 0;
  const propagate = (level: number): number => {
    while (qhead < trail.length) {
      const p = -trail[qhead].lit;
      qhead++;
      for (let ci = 0; ci < F.length; ci++) {
        const c = F[ci];
        if (!c.includes(p)) continue;
        if (c.some((l) => value(l) === 1)) continue;
        const free = c.filter((l) => value(l) === 0);
        if (free.length === 0) return ci;
        if (free.length === 1) assign(free[0], level, ci);
      }
    }
    return -1;
  };
  let conflict = -1;
  decisions.forEach((d, i) => {
    if (conflict >= 0) return;
    assign(d, i + 1, -1);
    conflict = propagate(i + 1);
  });
  return { trail, conflict, byVar };
}

/* ------------------------------------------------------------------ */
/* Un CDCL que registra su vida paso a paso                            */
/* ------------------------------------------------------------------ */

export function luby(i: number): number {
  // término i (desde 1) de 1, 1, 2, 1, 1, 2, 4, ...
  let k = 1;
  while ((1 << k) - 1 < i) k++;
  for (;;) {
    if (i === (1 << k) - 1) return 1 << (k - 1);
    if (i >= 1 << (k - 1)) {
      i -= (1 << (k - 1)) - 1;
      k--;
    } else k--;
  }
}

export type EventKind = 'decide' | 'propagate' | 'conflict' | 'learn' | 'restart' | 'sat' | 'unsat';

export interface ReplayEvent {
  kind: EventKind;
  /** literales del trail tras el paso, con su nivel y si son decisiones */
  trail: { lit: number; level: number; decision: boolean; reason: number }[];
  activity: number[]; // por variable (índice 1..n)
  nextVar: number; // variable que elegiría la heurística ahora (0 si ninguna)
  text: string;
  conflicts: number;
  decisions: number;
  props: number;
  restarts: number;
  learnt: { clause: Clause; lbd: number; jump: number; from: number }[];
  /** cláusula destacada (conflicto o aprendida) */
  focus: Clause | null;
  focusKind: 'conflict' | 'learnt' | null;
}

export interface ReplayOptions {
  vsids: boolean;
  restarts: boolean;
  lubyUnit: number;
  maxEvents?: number;
  locale?: 'es' | 'en';
}

export function cdclReplay(n: number, F: Clause[], opt: ReplayOptions): ReplayEvent[] {
  const en = opt.locale === 'en';
  const clauses: Clause[] = F.map((c) => [...c]);
  const nOrig = clauses.length;
  const val = new Array(n + 1).fill(0);
  const level = new Array(n + 1).fill(0);
  const reason = new Array(n + 1).fill(-1);
  const act = new Array(n + 1).fill(0);
  const phase = new Array(n + 1).fill(0); // 0: sin fase guardada (se decide en negativo, como MiniSat)
  let inc = 1;
  const decay = 0.95;
  const trail: number[] = [];
  const lim: number[] = [];
  let qhead = 0;
  let conflicts = 0;
  let decisions = 0;
  let props = 0;
  let restarts = 0;
  const learnt: ReplayEvent['learnt'] = [];
  const events: ReplayEvent[] = [];
  const maxEvents = opt.maxEvents ?? 1500;

  const value = (l: number) => (l > 0 ? val[l] : -val[-l]);
  const assign = (l: number, r: number) => {
    const v = Math.abs(l);
    val[v] = l > 0 ? 1 : -1;
    level[v] = lim.length;
    reason[v] = r;
    trail.push(l);
  };
  const pickVar = () => {
    let best = 0;
    for (let v = 1; v <= n; v++) {
      if (val[v] !== 0) continue;
      if (!opt.vsids) return v;
      if (best === 0 || act[v] > act[best]) best = v;
    }
    return best;
  };
  const snap = (kind: EventKind, text: string, focus: Clause | null = null, focusKind: ReplayEvent['focusKind'] = null) => {
    events.push({
      kind,
      trail: trail.map((l) => ({ lit: l, level: level[Math.abs(l)], decision: reason[Math.abs(l)] === -1, reason: reason[Math.abs(l)] })),
      activity: [...act],
      nextVar: pickVar(),
      text,
      conflicts,
      decisions,
      props,
      restarts,
      learnt: learnt.map((x) => ({ ...x, clause: [...x.clause] })),
      focus: focus ? [...focus] : null,
      focusKind,
    });
  };
  const cname = (ci: number) => (ci < nOrig ? `C${ci + 1}` : `A${ci - nOrig + 1}`);

  // propagación: un evento por literal deducido
  const propagate = (): number => {
    while (qhead < trail.length) {
      const p = -trail[qhead];
      qhead++;
      for (let ci = 0; ci < clauses.length; ci++) {
        const c = clauses[ci];
        if (!c.includes(p)) continue;
        if (c.some((l) => value(l) === 1)) continue;
        const free = c.filter((l) => value(l) === 0);
        if (free.length === 0) return ci;
        if (free.length === 1) {
          assign(free[0], ci);
          props++;
          snap('propagate', en ? `${cname(ci)} = (${clauseText(c)}) is unit: it forces ${litName(free[0])} at level ${lim.length}.` : `${cname(ci)} = (${clauseText(c)}) es unitaria: fuerza ${litName(free[0])} en el nivel ${lim.length}.`);
        }
      }
    }
    return -1;
  };

  const backtrack = (lvl: number) => {
    if (lim.length <= lvl) return;
    const start = lim[lvl];
    for (let i = start; i < trail.length; i++) {
      const v = Math.abs(trail[i]);
      phase[v] = val[v];
      val[v] = 0;
      reason[v] = -1;
    }
    trail.length = start;
    lim.length = lvl;
    qhead = trail.length;
  };

  // unitarias de la fórmula, en el nivel 0
  for (let ci = 0; ci < clauses.length; ci++) {
    const c = clauses[ci];
    if (c.length === 1 && value(c[0]) === 0) assign(c[0], ci);
  }
  snap('decide', en ? 'Search begins: nothing assigned.' : 'Empieza la búsqueda: nada asignado.');
  let run = 1;
  let budget = opt.lubyUnit * luby(1);
  let since = 0;

  for (;;) {
    if (events.length > maxEvents) break;
    const confl = propagate();
    if (confl >= 0) {
      conflicts++;
      since++;
      const cc = clauses[confl];
      if (lim.length === 0) {
        snap('unsat', en ? `Conflict in ${cname(confl)} at level 0: the formula is unsatisfiable.` : `Conflicto en ${cname(confl)} en el nivel 0: la fórmula es insatisfacible.`, cc, 'conflict');
        break;
      }
      snap('conflict', en ? `Conflict: every literal in ${cname(confl)} = (${clauseText(cc)}) is false.` : `Conflicto: ${cname(confl)} = (${clauseText(cc)}) tiene todos sus literales falsos.`, cc, 'conflict');
      // análisis 1-UIP (como en la celda de la lección, sin minimizar)
      const seen = new Array(n + 1).fill(false);
      const out: number[] = [0];
      let counter = 0;
      let p = 0;
      let idx = trail.length - 1;
      let cl = cc;
      const dl = lim.length;
      for (;;) {
        for (const q of p === 0 ? cl : cl.filter((l) => l !== p)) {
          const v = Math.abs(q);
          if (!seen[v] && level[v] > 0) {
            seen[v] = true;
            if (opt.vsids) act[v] += inc;
            if (level[v] >= dl) counter++;
            else out.push(q);
          }
        }
        while (!seen[Math.abs(trail[idx])]) idx--;
        p = trail[idx];
        idx--;
        seen[Math.abs(p)] = false;
        counter--;
        if (counter === 0) break;
        cl = clauses[reason[Math.abs(p)]];
      }
      out[0] = -p;
      let jump = 0;
      if (out.length > 1) {
        let k = 1;
        for (let j = 2; j < out.length; j++) if (level[Math.abs(out[j])] > level[Math.abs(out[k])]) k = j;
        [out[1], out[k]] = [out[k], out[1]];
        jump = level[Math.abs(out[1])];
      }
      const lbd = new Set(out.map((l) => level[Math.abs(l)])).size;
      const from = dl;
      inc /= decay;
      if (inc > 1e100) {
        for (let v = 1; v <= n; v++) act[v] *= 1e-100;
        inc *= 1e-100;
      }
      backtrack(jump);
      clauses.push(out);
      learnt.push({ clause: [...out], lbd, jump, from });
      const ci = clauses.length - 1;
      assign(out[0], ci);
      snap(
        'learn',
        en ? `Learn ${cname(ci)} = (${clauseText(out)}), LBD ${lbd}. Jump from level ${from} to ${jump}${from - jump > 1 ? ` (skipping ${from - jump - 1} level${from - jump - 1 > 1 ? 's' : ''})` : ''}; the now-unit clause forces ${litName(out[0])}.` : `Aprende ${cname(ci)} = (${clauseText(out)}), LBD ${lbd}. Salta del nivel ${from} al ${jump}${from - jump > 1 ? ` (se salta ${from - jump - 1} nivel${from - jump - 1 > 1 ? 'es' : ''})` : ''} y la cláusula, ahora unitaria, fuerza ${litName(out[0])}.`,
        out,
        'learnt',
      );
      continue;
    }
    if (opt.restarts && since >= budget && lim.length > 0) {
      backtrack(0);
      restarts++;
      run++;
      budget = opt.lubyUnit * luby(run);
      since = 0;
      snap('restart', en ? `Restart ${restarts}: undo everything except level 0. Learned clauses, activities and phases are retained. The next restart is after ${budget} conflict${budget > 1 ? 's' : ''}.` : `Reinicio ${restarts}: se deshace todo salvo el nivel 0. Se conservan las cláusulas aprendidas, las actividades y las fases. El próximo, tras ${budget} conflicto${budget > 1 ? 's' : ''}.`);
      continue;
    }
    const v = pickVar();
    if (v === 0) {
      snap('sat', en ? 'All variables are assigned without conflict: this is a model.' : 'Todas las variables asignadas sin conflicto: es un modelo.');
      break;
    }
    const l = phase[v] === 1 ? v : -v;
    lim.push(trail.length);
    decisions++;
    assign(l, -1);
    snap('decide', en ? `Decide ${litName(l)} at level ${lim.length}${opt.vsids ? ` (activity ${act[v].toFixed(2)}, the highest${phase[v] !== 0 ? ', with saved phase' : ''})` : ' (first unassigned in fixed order)'}.` : `Decide ${litName(l)} en el nivel ${lim.length}${opt.vsids ? ` (actividad ${act[v].toFixed(2)}, la mayor${phase[v] !== 0 ? ', con su fase guardada' : ''})` : ' (primera libre en orden fijo)'}.`);
  }
  return events;
}

/** Principio del palomar: p palomas y h huecos; x(i, j) es la variable i·h + j + 1. */
export function php(p: number, h: number): { n: number; F: Clause[] } {
  const v = (i: number, j: number) => i * h + j + 1;
  const F: Clause[] = [];
  for (let i = 0; i < p; i++) F.push(Array.from({ length: h }, (_, j) => v(i, j)));
  for (let j = 0; j < h; j++) for (let i = 0; i < p; i++) for (let k = i + 1; k < p; k++) F.push([-v(i, j), -v(k, j)]);
  return { n: p * h, F };
}
