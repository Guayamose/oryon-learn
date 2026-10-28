/*
  Utilidades de m01-l19 (resolución y DPLL). Sin dependencias: se puede ejecutar con node para medir.
  Literales en convención DIMACS: la variable v es el entero v > 0 y su negación, −v.
  Una cláusula es un array de literales ordenado por variable y sin repeticiones.
*/

export type Lit = number;
export type Clause = Lit[];

export const r2 = (x: number) => Math.round(x * 100) / 100;
export const sub = (n: number | string) => String(n).replace(/[0-9]/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);

/** Nombres de variables: texto plano (SVG) y LaTeX. */
export interface Names {
  str: (v: number) => string;
  tex: (v: number) => string;
}
export const defaultNames: Names = { str: (v) => `x${sub(v)}`, tex: (v) => `x_{${v}}` };
/** p_{ij}: la paloma i está en el hueco j (i, j desde 1), con h huecos. */
export const pigeonNames = (h: number): Names => ({
  str: (v) => {
    const i = Math.floor((v - 1) / h) + 1;
    const j = ((v - 1) % h) + 1;
    return `p${sub(i)}${sub(j)}`;
  },
  tex: (v) => {
    const i = Math.floor((v - 1) / h) + 1;
    const j = ((v - 1) % h) + 1;
    return `p_{${i}${j}}`;
  },
});

export const litStr = (l: Lit, nm: Names = defaultNames) => `${l < 0 ? '¬' : ''}${nm.str(Math.abs(l))}`;
export const litTex = (l: Lit, nm: Names = defaultNames) => `${l < 0 ? '\\lnot ' : ''}${nm.tex(Math.abs(l))}`;
export const clauseStr = (c: Clause, nm: Names = defaultNames) => (c.length ? c.map((l) => litStr(l, nm)).join(' ∨ ') : '□');
export const clauseTex = (c: Clause, nm: Names = defaultNames) => (c.length ? c.map((l) => litTex(l, nm)).join(' \\lor ') : '\\square');
export const clauseKey = (c: Clause) => c.join(',');

/** Ordena por variable, elimina repeticiones. Conserva x y ¬x si aparecen los dos (tautología). */
export function norm(c: Clause): Clause {
  const s = Array.from(new Set(c));
  return s.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
}
export const isTaut = (c: Clause) => c.some((l) => c.includes(-l));

/** Variables con signos opuestos en a y b (candidatas a pivote). */
export function pivots(a: Clause, b: Clause): number[] {
  return a.filter((l) => b.includes(-l)).map((l) => Math.abs(l));
}
/** Resolvente de a y b sobre la variable v (que debe aparecer con signos opuestos). */
export function resolveOn(a: Clause, b: Clause, v: number): Clause {
  return norm([...a.filter((l) => Math.abs(l) !== v), ...b.filter((l) => Math.abs(l) !== v)]);
}
/** ¿La valoración (índice v → true/false) satisface la cláusula? */
export const satisfies = (c: Clause, val: (v: number) => boolean) => c.some((l) => (l > 0 ? val(l) : !val(-l)));

/* ------------------------------------------------------------------ */
/* Eliminación de Davis-Putnam y reconstrucción del modelo              */
/* ------------------------------------------------------------------ */

export interface DPStep {
  v: number;
  pos: number[]; // índices (en la lista global) de las cláusulas con v
  neg: number[]; // con ¬v
  added: { clause: Clause; parents: [number, number] }[];
  tautologies: number; // resolventes descartados por tautológicos
}

/**
 * Un paso de eliminación sobre la variable v: para cada par (C ∨ v, D ∨ ¬v) de cláusulas activas,
 * el resolvente C ∨ D, salvo las tautologías y los ya presentes.
 */
export function dpStep(all: Clause[], active: boolean[], v: number): DPStep {
  const pos: number[] = [];
  const neg: number[] = [];
  all.forEach((c, i) => {
    if (!active[i]) return;
    if (c.includes(v)) pos.push(i);
    else if (c.includes(-v)) neg.push(i);
  });
  const seen = new Set(all.filter((_, i) => active[i]).map(clauseKey));
  const added: DPStep['added'] = [];
  let tautologies = 0;
  for (const i of pos)
    for (const j of neg) {
      const r = resolveOn(all[i], all[j], v);
      if (isTaut(r)) {
        tautologies++;
        continue;
      }
      const k = clauseKey(r);
      if (seen.has(k)) continue;
      seen.add(k);
      added.push({ clause: r, parents: [i, j] });
    }
  return { v, pos, neg, added, tautologies };
}

/**
 * Reconstruye un modelo tras eliminar las variables en el orden de steps (sin cláusula vacía).
 * Hacia atrás: v es falsa salvo que alguna cláusula C ∨ v retirada en su paso tenga C falsa.
 */
export function dpModel(all: Clause[], steps: DPStep[], nVars: number): boolean[] {
  const val = Array(nVars + 1).fill(false) as boolean[];
  for (let s = steps.length - 1; s >= 0; s--) {
    const { v, pos } = steps[s];
    val[v] = pos.some((i) => !all[i].some((l) => Math.abs(l) !== v && (l > 0 ? val[l] : !val[-l])));
  }
  return val;
}

/* ------------------------------------------------------------------ */
/* DPLL con traza completa y extracción de la refutación en árbol        */
/* ------------------------------------------------------------------ */

export type Heuristic = 'orden' | 'frecuente' | 'jw';
export interface DpllOptions {
  unit: boolean;
  pure: boolean;
  heuristic: Heuristic;
}

export interface Imp {
  lit: Lit;
  reason: number | null; // índice de la cláusula razón (propagación unitaria) o null (literal puro)
}
export interface TNode {
  id: number;
  parent: number;
  depth: number;
  /** literal decidido para llegar aquí (0 en la raíz) */
  branch: Lit;
  /** asignaciones forzadas en este nodo, en orden */
  imps: Imp[];
  status: 'inner' | 'conflict' | 'sat';
  conflict: number | null; // índice de la cláusula falsificada
  children: number[];
  /** cláusula de la refutación asociada (falsificada por la asignación parcial del nodo) */
  label: Clause | null;
  /** asignación parcial al llegar al nodo, antes de sus implicaciones */
  path: Lit[];
}

export interface ProofLine {
  clause: Clause;
  /** null: axioma (cláusula de la fórmula, con su índice en ax) */
  from: [number, number] | null;
  pivot: number;
  ax: number;
}

export interface Trace {
  nodes: TNode[];
  sat: boolean | null; // null: se superó el límite de nodos
  model: Lit[] | null;
  props: number;
  pures: number;
  decisions: number;
  conflicts: number;
  proof: ProofLine[] | null;
}

function pickBranch(F: Clause[], val: Int8Array, nVars: number, h: Heuristic): Lit {
  const value = (l: Lit) => (l > 0 ? val[l] : -val[-l]);
  if (h === 'orden') {
    for (let v = 1; v <= nVars; v++) if (val[v] === 0) {
      // solo variables que aparecen en alguna cláusula sin satisfacer
      for (const c of F) if (!c.some((l) => value(l) === 1) && c.some((l) => Math.abs(l) === v)) return v;
    }
  }
  const score = new Float64Array(2 * nVars + 2);
  for (const c of F) {
    if (c.some((l) => value(l) === 1)) continue;
    const free = c.filter((l) => value(l) === 0);
    const w = h === 'jw' ? Math.pow(2, -free.length) : 1;
    for (const l of free) score[l > 0 ? 2 * l : 2 * -l + 1] += w;
  }
  let best = 0;
  let bs = -1;
  for (let v = 1; v <= nVars; v++) {
    if (val[v] !== 0) continue;
    const s = score[2 * v] + score[2 * v + 1];
    if (s > bs + 1e-12) {
      bs = s;
      best = score[2 * v] >= score[2 * v + 1] ? v : -v;
    }
  }
  if (h === 'orden' && best !== 0) return Math.abs(best);
  return best;
}

/** DPLL recursivo con traza. maxNodes limita el tamaño del árbol registrado. */
export function dpllTrace(F: Clause[], nVars: number, opt: DpllOptions, maxNodes = 6000): Trace {
  const val = new Int8Array(nVars + 1);
  const nodes: TNode[] = [];
  const st = { props: 0, pures: 0, decisions: 0, conflicts: 0 };
  let model: Lit[] | null = null;
  let aborted = false;
  const value = (l: Lit) => (l > 0 ? val[l] : -val[-l]);
  const set = (l: Lit) => {
    val[Math.abs(l)] = l > 0 ? 1 : -1;
  };
  const path: Lit[] = [];

  const rec = (parent: number, branch: Lit, depth: number): boolean => {
    if (nodes.length >= maxNodes) {
      aborted = true;
      return false;
    }
    const node: TNode = { id: nodes.length, parent, depth, branch, imps: [], status: 'inner', conflict: null, children: [], label: null, path: [...path] };
    nodes.push(node);
    if (parent >= 0) nodes[parent].children.push(node.id);
    const assigned: Lit[] = [];
    const undo = () => {
      for (const l of assigned) val[Math.abs(l)] = 0;
      path.length -= assigned.length;
    };
    const force = (l: Lit, reason: number | null) => {
      set(l);
      assigned.push(l);
      path.push(l);
      node.imps.push({ lit: l, reason });
    };
    // bucle de simplificación: conflicto, propagación unitaria, literales puros
    for (;;) {
      let conflict = -1;
      let unit: [Lit, number] | null = null;
      let allSat = true;
      for (let i = 0; i < F.length; i++) {
        const c = F[i];
        let sat = false;
        let free = 0;
        let last = 0;
        for (const l of c) {
          const x = value(l);
          if (x === 1) {
            sat = true;
            break;
          }
          if (x === 0) {
            free++;
            last = l;
          }
        }
        if (sat) continue;
        allSat = false;
        if (free === 0) {
          conflict = i;
          break;
        }
        if (free === 1 && !unit) unit = [last, i];
      }
      if (conflict >= 0) {
        node.status = 'conflict';
        node.conflict = conflict;
        st.conflicts++;
        undo();
        return false;
      }
      if (allSat) {
        node.status = 'sat';
        model = [];
        for (let v = 1; v <= nVars; v++) model.push(val[v] === -1 ? -v : v);
        undo();
        return true;
      }
      if (opt.unit && unit) {
        force(unit[0], unit[1]);
        st.props++;
        continue;
      }
      if (opt.pure) {
        const seen = new Int8Array(nVars + 1); // bit 1: positivo, bit 2: negativo
        for (const c of F) {
          if (c.some((l) => value(l) === 1)) continue;
          for (const l of c) if (value(l) === 0) seen[Math.abs(l)] |= l > 0 ? 1 : 2;
        }
        let pl = 0;
        for (let v = 1; v <= nVars; v++)
          if (seen[v] === 1 || seen[v] === 2) {
            pl = seen[v] === 1 ? v : -v;
            break;
          }
        if (pl !== 0) {
          force(pl, null);
          st.pures++;
          continue;
        }
      }
      break;
    }
    const l = pickBranch(F, val, nVars, opt.heuristic);
    for (const b of [l, -l]) {
      st.decisions++;
      set(b);
      path.push(b);
      const ok = rec(node.id, b, depth + 1);
      val[Math.abs(b)] = 0;
      path.pop();
      if (ok || aborted) {
        undo();
        return ok;
      }
    }
    undo();
    return false;
  };

  const sat = rec(-1, 0, 0);
  let proof: ProofLine[] | null = null;
  if (!aborted && !sat) proof = extractProof(F, nodes);
  if (!aborted && sat) {
    // subárboles cerrados que cuelgan del camino hasta el modelo: también llevan su cláusula
    const onPath = new Set<number>();
    let k = nodes.findIndex((n) => n.status === 'sat');
    while (k >= 0) {
      onPath.add(k);
      k = nodes[k].parent;
    }
    for (const n of nodes) if (!onPath.has(n.id) && n.parent >= 0 && onPath.has(n.parent)) extractProof(F, nodes, n.id);
  }
  return { nodes, sat: aborted ? null : sat, model, ...st, proof };
}

/**
 * Etiqueta cada nodo de un subárbol cerrado (todo conflictos) con una cláusula falsificada por su asignación
 * parcial, en postorden, y devuelve la refutación en forma de lista (axiomas y resolventes). Invariante:
 * - hoja de conflicto: la cláusula falsificada;
 * - decisión sobre v con hijos C₁ (rama l) y C₀ (rama ¬l): si C₁ contiene ¬l y C₀ contiene l, su resolvente;
 *   si no, la que no menciona v;
 * - implicaciones del nodo, de la última a la primera: una propagación de l con razón R resuelve con R si la
 *   etiqueta contiene ¬l; un literal puro no puede aparecer negado en la etiqueta y se salta.
 */
export function extractProof(F: Clause[], nodes: TNode[], rootId = 0): ProofLine[] {
  const lines: ProofLine[] = [];
  const axIdx = new Map<number, number>();
  const lineOf = new Map<TNode, number>();
  const ax = (i: number) => {
    if (!axIdx.has(i)) {
      axIdx.set(i, lines.length);
      lines.push({ clause: F[i], from: null, pivot: 0, ax: i });
    }
    return axIdx.get(i)!;
  };
  const res = (a: number, b: number, v: number) => {
    lines.push({ clause: resolveOn(lines[a].clause, lines[b].clause, v), from: [a, b], pivot: v, ax: -1 });
    return lines.length - 1;
  };
  const post = (n: TNode): number => {
    let cur: number;
    if (n.status === 'conflict') cur = ax(n.conflict!);
    else {
      const [c1, c0] = n.children.map((k) => nodes[k]);
      const a = post(c1);
      const b = post(c0);
      const l = c1.branch;
      const v = Math.abs(l);
      const A = lines[a].clause;
      const B = lines[b].clause;
      if (A.includes(-l) && B.includes(l)) cur = res(a, b, v);
      else cur = A.includes(-l) ? b : a;
    }
    for (let k = n.imps.length - 1; k >= 0; k--) {
      const { lit, reason } = n.imps[k];
      if (reason === null) continue;
      if (lines[cur].clause.includes(-lit)) cur = res(cur, ax(reason), Math.abs(lit));
    }
    n.label = lines[cur].clause;
    lineOf.set(n, cur);
    return cur;
  };
  const root = post(nodes[rootId]);
  // deja la cláusula final la última y conserva solo las líneas que la sostienen
  const keep = new Set<number>();
  const mark = (i: number) => {
    if (keep.has(i)) return;
    keep.add(i);
    const f = lines[i].from;
    if (f) {
      mark(f[0]);
      mark(f[1]);
    }
  };
  mark(root);
  const order = [...keep].sort((a, b) => a - b);
  const re = new Map(order.map((i, k) => [i, k]));
  return order.map((i) => {
    const L = lines[i];
    return { ...L, from: L.from ? [re.get(L.from[0])!, re.get(L.from[1])!] : null };
  });
}

/** Comprobador independiente: cada línea es un axioma de F o el resolvente de dos anteriores, y la última es □. */
export function checkProof(F: Clause[], proof: ProofLine[]): { ok: boolean; error: string | null } {
  const keys = new Set(F.map((c) => clauseKey(norm(c))));
  for (let i = 0; i < proof.length; i++) {
    const L = proof[i];
    if (!L.from) {
      if (!keys.has(clauseKey(norm(L.clause)))) return { ok: false, error: `línea ${i + 1}: no es una cláusula de la fórmula` };
      continue;
    }
    const [a, b] = L.from;
    if (a >= i || b >= i) return { ok: false, error: `línea ${i + 1}: usa líneas posteriores` };
    const A = proof[a].clause;
    const B = proof[b].clause;
    const v = L.pivot;
    if (!((A.includes(v) && B.includes(-v)) || (A.includes(-v) && B.includes(v)))) return { ok: false, error: `línea ${i + 1}: el pivote no aparece con signos opuestos` };
    if (clauseKey(resolveOn(A, B, v)) !== clauseKey(norm(L.clause))) return { ok: false, error: `línea ${i + 1}: no es el resolvente` };
  }
  if (!proof.length || proof[proof.length - 1].clause.length) return { ok: false, error: 'la última línea no es la cláusula vacía' };
  return { ok: true, error: null };
}

/* ------------------------------------------------------------------ */
/* DPLL rápido (solo contadores) para las simulaciones                   */
/* ------------------------------------------------------------------ */

export interface FastResult {
  sat: boolean | null; // null: presupuesto agotado
  nodes: number; // nodos del árbol de búsqueda
  conflicts: number;
}

/**
 * DPLL iterativo con propagación unitaria por contadores y ramificación Jeroslow-Wang (dos caras)
 * sobre las cláusulas no satisfechas. Cuenta los nodos del árbol (la raíz más una por decisión).
 */
export function dpllFast(F: Clause[], nVars: number, budget = 2_000_000): FastResult {
  const g = dpllGen(F, nVars, budget, Infinity);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}

/** Versión reanudable: cede el control cada `slice` nodos para no bloquear la página. */
export function* dpllGen(F: Clause[], nVars: number, budget = 2_000_000, slice = 20_000): Generator<number, FastResult, void> {
  const m = F.length;
  const occ: number[][] = Array.from({ length: 2 * nVars + 2 }, () => []);
  const idx = (l: Lit) => (l > 0 ? 2 * l : -2 * l + 1);
  F.forEach((c, i) => c.forEach((l) => occ[idx(l)].push(i)));
  const len = Int32Array.from(F.map((c) => c.length));
  const nFalse = new Int32Array(m);
  const nTrue = new Int32Array(m);
  const val = new Int8Array(nVars + 1);
  const trail: Lit[] = [];
  let unsatCount = m;
  let nodes = 0;
  let conflicts = 0;

  // asigna l; devuelve false si hay conflicto (deja la asignación hecha para deshacerla igual)
  const queue: Lit[] = [];
  const assign = (l: Lit): boolean => {
    val[Math.abs(l)] = l > 0 ? 1 : -1;
    trail.push(l);
    let ok = true;
    for (const i of occ[idx(l)]) {
      if (nTrue[i]++ === 0) unsatCount--;
    }
    for (const i of occ[idx(-l)]) {
      nFalse[i]++;
      if (nTrue[i] === 0) {
        if (nFalse[i] === len[i]) ok = false;
        else if (nFalse[i] === len[i] - 1) {
          for (const x of F[i]) {
            const v = val[Math.abs(x)];
            if (v === 0) {
              queue.push(x);
              break;
            }
          }
        }
      }
    }
    return ok;
  };
  const unassignTo = (h: number) => {
    while (trail.length > h) {
      const l = trail.pop()!;
      val[Math.abs(l)] = 0;
      for (const i of occ[idx(l)]) {
        if (--nTrue[i] === 0) unsatCount++;
      }
      for (const i of occ[idx(-l)]) nFalse[i]--;
    }
  };
  const tryLit = (l: Lit): boolean => {
    if (!assign(l)) {
      queue.length = 0;
      return false;
    }
    return propagate();
  };
  const propagate = (): boolean => {
    while (queue.length) {
      const l = queue.pop()!;
      const v = val[Math.abs(l)];
      if (v !== 0) {
        if ((v === 1) !== l > 0) {
          queue.length = 0;
          return false;
        }
        continue;
      }
      if (!assign(l)) {
        queue.length = 0;
        return false;
      }
    }
    return true;
  };
  const score = new Float64Array(2 * nVars + 2);
  const pick = (): Lit => {
    score.fill(0);
    for (let i = 0; i < m; i++) {
      if (nTrue[i] > 0) continue;
      const w = Math.pow(2, -(len[i] - nFalse[i]));
      for (const l of F[i]) if (val[Math.abs(l)] === 0) score[idx(l)] += w;
    }
    let best = 0;
    let bs = -1;
    for (let v = 1; v <= nVars; v++) {
      if (val[v] !== 0) continue;
      const s = score[2 * v] + score[2 * v + 1];
      if (s > bs) {
        bs = s;
        best = score[2 * v] >= score[2 * v + 1] ? v : -v;
      }
    }
    return best;
  };

  // pila de decisiones: [altura del rastro antes de decidir, literal, ¿ya se probó la otra rama?]
  const stack: [number, Lit, boolean][] = [];
  nodes = 1;
  // unitarias iniciales
  for (let i = 0; i < m; i++) if (len[i] === 1) queue.push(F[i][0]);
  if (F.some((c) => c.length === 0)) return { sat: false, nodes, conflicts: 1 };
  let ok = propagate();
  for (;;) {
    if (!ok) {
      conflicts++;
      // vuelta atrás: la última decisión con la otra rama por probar
      for (;;) {
        const top = stack.pop();
        if (!top) return { sat: false, nodes, conflicts };
        unassignTo(top[0]);
        if (!top[2]) {
          stack.push([top[0], -top[1], true]);
          nodes++;
          if (nodes > budget) return { sat: null, nodes, conflicts };
          if (nodes % slice === 0) yield nodes;
          ok = tryLit(-top[1]);
          break;
        }
      }
      continue;
    }
    if (unsatCount === 0) return { sat: true, nodes, conflicts };
    const l = pick();
    if (l === 0) return { sat: true, nodes, conflicts };
    stack.push([trail.length, l, false]);
    nodes++;
    if (nodes > budget) return { sat: null, nodes, conflicts };
    if (nodes % slice === 0) yield nodes;
    ok = tryLit(l);
  }
}

/* ------------------------------------------------------------------ */
/* Generadores                                                            */
/* ------------------------------------------------------------------ */

/** Generador pseudoaleatorio determinista (mulberry32). */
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

/** k-SAT aleatorio de longitud fija: m cláusulas con k variables distintas y signos al azar. */
export function randomKSat(n: number, m: number, k: number, rnd: () => number): Clause[] {
  const F: Clause[] = [];
  for (let i = 0; i < m; i++) {
    const vs = new Set<number>();
    while (vs.size < k) vs.add(1 + Math.floor(rnd() * n));
    F.push(norm([...vs].map((v) => (rnd() < 0.5 ? -v : v))));
  }
  return F;
}

/** PHP(p, h): p palomas, h huecos. Variable de (i, j) desde 0: i·h + j + 1. */
export function php(p: number, h: number): Clause[] {
  const v = (i: number, j: number) => i * h + j + 1;
  const F: Clause[] = [];
  for (let i = 0; i < p; i++) F.push(Array.from({ length: h }, (_, j) => v(i, j)));
  for (let j = 0; j < h; j++)
    for (let a = 0; a < p; a++) for (let b = a + 1; b < p; b++) F.push([-v(a, j), -v(b, j)]);
  return F;
}

export const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
};
