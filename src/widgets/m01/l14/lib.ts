// Utilidades de m01-l14 (grafos): algoritmos con instantáneas para animar y geometría de dibujo en SVG.
// Convenio: en el código los vértices van de 0 a n - 1; en las figuras se rotulan de 1 a n (o con letras).
import { useCallback, useEffect, useRef, useState } from 'react';

export type Edge = [number, number];
export type Pt = [number, number];

export interface Graph {
  n: number;
  edges: Edge[];
  directed: boolean;
}

/** Coordenada redondeada a centésimas (servidor y navegador coinciden al hidratar). */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** Colores categóricos para componentes (orden fijo). */
export const COMP_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)'];

/** Listas de incidencia: para cada vértice, pares (vecino, id de arista), ordenados por vecino y luego por id. */
export function incidence(g: Graph): { to: number; id: number }[][] {
  const inc = Array.from({ length: g.n }, () => [] as { to: number; id: number }[]);
  g.edges.forEach(([u, v], id) => {
    inc[u].push({ to: v, id });
    if (!g.directed && u !== v) inc[v].push({ to: u, id });
  });
  inc.forEach((a) => a.sort((p, q) => p.to - q.to || p.id - q.id));
  return inc;
}

export function adjMatrix(g: Graph): number[][] {
  const A = Array.from({ length: g.n }, () => Array(g.n).fill(0) as number[]);
  for (const [u, v] of g.edges) {
    A[u][v] += 1;
    if (!g.directed && u !== v) A[v][u] += 1;
  }
  return A;
}

export function matMul(A: number[][], B: number[][]): number[][] {
  const n = A.length;
  const C = Array.from({ length: n }, () => Array(n).fill(0) as number[]);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++) {
      const a = A[i][k];
      if (!a) continue;
      for (let j = 0; j < n; j++) C[i][j] += a * B[k][j];
    }
  return C;
}

/** Potencias A^0, A^1, ..., A^K. */
export function matPowers(A: number[][], K: number): number[][][] {
  const n = A.length;
  const I: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  const out: number[][][] = [I];
  for (let k = 1; k <= K; k++) out.push(matMul(out[k - 1], A));
  return out;
}

/**
 * Los primeros `limit` paseos de longitud k de i a j, en orden lexicográfico. Poda con las potencias de A:
 * solo se baja a w si quedan paseos de w a j con los pasos restantes, así que el coste es proporcional a la salida.
 */
export function enumerateWalks(A: number[][], P: number[][][], i: number, j: number, k: number, limit: number): number[][] {
  const out: number[][] = [];
  const n = A.length;
  const path = [i];
  const rec = (v: number, rem: number) => {
    if (out.length >= limit) return;
    if (rem === 0) {
      if (v === j) out.push([...path]);
      return;
    }
    for (let w = 0; w < n; w++) {
      if (!A[v][w] || !P[rem - 1][w][j]) continue;
      // con aristas múltiples cada copia es un paseo distinto; aquí el grafo es simple
      path.push(w);
      rec(w, rem - 1);
      path.pop();
      if (out.length >= limit) return;
    }
  };
  if (P[k][i][j]) rec(i, k);
  return out;
}

/** Componentes conexas (débiles si es dirigido): id de componente por vértice, en orden de menor vértice. */
export function components(g: Graph): number[] {
  const und: Graph = { ...g, directed: false };
  const inc = incidence(und);
  const comp = Array(g.n).fill(-1) as number[];
  let c = 0;
  for (let s = 0; s < g.n; s++) {
    if (comp[s] >= 0) continue;
    const q = [s];
    comp[s] = c;
    while (q.length) {
      const u = q.shift()!;
      for (const { to } of inc[u])
        if (comp[to] < 0) {
          comp[to] = c;
          q.push(to);
        }
    }
    c++;
  }
  return comp;
}

/** Componentes fuertemente conexas por Kosaraju (dos DFS iterativos). Ids en orden de menor vértice. */
export function scc(g: Graph): number[] {
  const n = g.n;
  const out = Array.from({ length: n }, () => [] as number[]);
  const inn = Array.from({ length: n }, () => [] as number[]);
  for (const [u, v] of g.edges) {
    out[u].push(v);
    inn[v].push(u);
  }
  const seen = Array(n).fill(false);
  const order: number[] = [];
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const st: [number, number][] = [[s, 0]];
    seen[s] = true;
    while (st.length) {
      const top = st[st.length - 1];
      const [u, i] = top;
      if (i < out[u].length) {
        top[1]++;
        const w = out[u][i];
        if (!seen[w]) {
          seen[w] = true;
          st.push([w, 0]);
        }
      } else {
        order.push(u);
        st.pop();
      }
    }
  }
  const comp = Array(n).fill(-1) as number[];
  let c = 0;
  for (let k = n - 1; k >= 0; k--) {
    const s = order[k];
    if (comp[s] >= 0) continue;
    const st = [s];
    comp[s] = c;
    while (st.length) {
      const u = st.pop()!;
      for (const w of inn[u])
        if (comp[w] < 0) {
          comp[w] = c;
          st.push(w);
        }
    }
    c++;
  }
  // renumera por el menor vértice de cada componente
  const first = new Map<number, number>();
  for (let v = 0; v < n; v++) if (!first.has(comp[v])) first.set(comp[v], first.size);
  return comp.map((x) => first.get(x)!);
}

/* ------------------------------------------------------------------ */
/* BFS y DFS con instantáneas                                          */
/* ------------------------------------------------------------------ */

export type BfsClass = 'tree' | 'same' | 'next' | 'back';
export interface BfsSnap {
  level: number[];
  parent: number[];
  queue: number[];
  current: number;
  active: number; // id de la arista examinada o -1
  cls: Record<number, BfsClass>;
  note: string;
}

/** BFS desde s; una instantánea por acción (sacar de la cola o examinar una arista). */
export function bfsSnaps(g: Graph, s: number, name: (v: number) => string): BfsSnap[] {
  const inc = incidence(g);
  const level = Array(g.n).fill(-1) as number[];
  const parent = Array(g.n).fill(-1) as number[];
  const parentEdge = Array(g.n).fill(-1) as number[];
  const cls: Record<number, BfsClass> = {};
  const snaps: BfsSnap[] = [];
  const queue: number[] = [s];
  level[s] = 0;
  const push = (current: number, active: number, note: string) =>
    snaps.push({ level: [...level], parent: [...parent], queue: [...queue], current, active, cls: { ...cls }, note });
  push(-1, -1, `Se descubre ${name(s)} (capa 0) y entra en la cola.`);
  while (queue.length) {
    const u = queue.shift()!;
    push(u, -1, `Sale ${name(u)} de la cola (capa ${level[u]}): se examinan sus aristas.`);
    for (const { to: v, id } of inc[u]) {
      if (id === parentEdge[u] || cls[id] !== undefined) continue;
      if (level[v] < 0) {
        level[v] = level[u] + 1;
        parent[v] = u;
        parentEdge[v] = id;
        cls[id] = 'tree';
        queue.push(v);
        push(u, id, `${name(v)} es nuevo: capa ${level[v]}, padre ${name(u)}.`);
      } else {
        const d = level[v] - level[u];
        cls[id] = d === 0 ? 'same' : d === 1 ? 'next' : 'back';
        push(
          u,
          id,
          d === 0
            ? `${name(u)}-${name(v)}: ya descubierto, misma capa (${level[v]}).`
            : d === 1
              ? `${name(u)}${g.directed ? '→' : '-'}${name(v)}: ya descubierto, capa siguiente.`
              : `${name(u)}→${name(v)}: ya descubierto, a una capa anterior.`,
        );
      }
    }
  }
  push(-1, -1, 'Cola vacía: fin. Cada vértice alcanzado está en la capa de su distancia a la raíz.');
  return snaps;
}

export type DfsClass = 'tree' | 'back' | 'forward' | 'cross';
export interface DfsSnap {
  d: number[];
  f: number[];
  parent: number[];
  stack: number[];
  current: number;
  active: number;
  cls: Record<number, DfsClass>;
  note: string;
}

/** DFS recursivo simulado con pila explícita; tiempos de descubrimiento y finalización con un reloj común. */
export function dfsSnaps(g: Graph, s: number, name: (v: number) => string): DfsSnap[] {
  const inc = incidence(g);
  const d = Array(g.n).fill(0) as number[];
  const f = Array(g.n).fill(0) as number[];
  const parent = Array(g.n).fill(-1) as number[];
  const parentEdge = Array(g.n).fill(-1) as number[];
  const cls: Record<number, DfsClass> = {};
  const snaps: DfsSnap[] = [];
  let clock = 0;
  const stack: { v: number; i: number }[] = [];
  const push = (current: number, active: number, note: string) =>
    snaps.push({ d: [...d], f: [...f], parent: [...parent], stack: stack.map((x) => x.v), current, active, cls: { ...cls }, note });
  d[s] = ++clock;
  stack.push({ v: s, i: 0 });
  push(s, -1, `Se descubre ${name(s)} en el instante 1 y se apila.`);
  while (stack.length) {
    const top = stack[stack.length - 1];
    const u = top.v;
    if (top.i < inc[u].length) {
      const { to: v, id } = inc[u][top.i++];
      if (id === parentEdge[u] || cls[id] !== undefined) continue;
      if (!d[v]) {
        d[v] = ++clock;
        parent[v] = u;
        parentEdge[v] = id;
        cls[id] = 'tree';
        stack.push({ v, i: 0 });
        push(v, id, `${name(v)} es nuevo: se descubre en el instante ${d[v]} y se baja a él.`);
      } else if (!f[v]) {
        cls[id] = 'back';
        push(u, id, `${name(u)}${g.directed ? '→' : '-'}${name(v)} llega a un antecesor que sigue en la pila: arista de retroceso, cierra un ciclo.`);
      } else if (d[u] < d[v]) {
        cls[id] = 'forward';
        push(u, id, `${name(u)}→${name(v)} llega a un descendiente ya terminado: arista de avance.`);
      } else {
        cls[id] = 'cross';
        push(u, id, `${name(u)}→${name(v)} llega a un vértice terminado de otra rama: arista transversal.`);
      }
    } else {
      f[u] = ++clock;
      stack.pop();
      push(stack.length ? stack[stack.length - 1].v : -1, -1, `${name(u)} no tiene más aristas: termina en el instante ${f[u]} y se desapila.`);
    }
  }
  push(-1, -1, 'Pila vacía: fin.');
  return snaps;
}

/* ------------------------------------------------------------------ */
/* Bipartición por capas con certificado                               */
/* ------------------------------------------------------------------ */

export interface BipSnap {
  color: number[]; // -1 sin colorear, 0 o 1
  level: number[];
  parent: number[];
  queue: number[];
  current: number;
  active: number;
  checked: Set<number>; // aristas comprobadas bicolores
  conflict: number; // arista en conflicto o -1
  cycle: number[]; // ciclo impar (vértices) cuando se ha reconstruido
  cycleEdges: number[];
  pathA: number[]; // rama de u hasta el antecesor común
  pathB: number[];
  phase: 'run' | 'conflict' | 'paths' | 'cycle' | 'bipartite';
  note: string;
}

export function bipartiteSnaps(g: Graph, s: number, name: (v: number) => string): BipSnap[] {
  const inc = incidence(g);
  const n = g.n;
  const color = Array(n).fill(-1) as number[];
  const level = Array(n).fill(-1) as number[];
  const parent = Array(n).fill(-1) as number[];
  const parentEdge = Array(n).fill(-1) as number[];
  const checked = new Set<number>();
  const snaps: BipSnap[] = [];
  const queue: number[] = [];
  const base = (current: number, active: number, note: string, extra: Partial<BipSnap> = {}): BipSnap => ({
    color: [...color],
    level: [...level],
    parent: [...parent],
    queue: [...queue],
    current,
    active,
    checked: new Set(checked),
    conflict: -1,
    cycle: [],
    cycleEdges: [],
    pathA: [],
    pathB: [],
    phase: 'run',
    note,
    ...extra,
  });
  const starts = [s, ...Array.from({ length: n }, (_, i) => i).filter((i) => i !== s)];
  for (const r of starts) {
    if (color[r] >= 0) continue;
    color[r] = 0;
    level[r] = 0;
    queue.push(r);
    snaps.push(base(-1, -1, r === s ? `Raíz ${name(r)}: color A, capa 0.` : `Nueva componente: raíz ${name(r)}, color A.`));
    while (queue.length) {
      const u = queue.shift()!;
      snaps.push(base(u, -1, `Sale ${name(u)} (capa ${level[u]}, color ${color[u] ? 'B' : 'A'}).`));
      for (const { to: v, id } of inc[u]) {
        if (checked.has(id)) continue;
        if (color[v] < 0) {
          color[v] = 1 - color[u];
          level[v] = level[u] + 1;
          parent[v] = u;
          parentEdge[v] = id;
          checked.add(id);
          queue.push(v);
          snaps.push(base(u, id, `${name(v)} recibe el color contrario, ${color[v] ? 'B' : 'A'} (capa ${level[v]}).`));
        } else if (color[v] !== color[u]) {
          checked.add(id);
          snaps.push(base(u, id, `${name(u)}-${name(v)}: colores distintos, bien.`));
        } else {
          // conflicto: reconstruye el ciclo por el antecesor común más bajo
          snaps.push(base(u, id, `${name(u)}-${name(v)}: ¡mismo color! Las capas ${level[u]} y ${level[v]} tienen la misma paridad.`, { conflict: id, phase: 'conflict' }));
          const anc = new Set<number>();
          for (let x = u; x >= 0; x = parent[x]) anc.add(x);
          let z = v;
          while (!anc.has(z)) z = parent[z];
          const pathA: number[] = [];
          for (let x = u; x !== z; x = parent[x]) pathA.push(x);
          pathA.push(z);
          const pathB: number[] = [];
          for (let x = v; x !== z; x = parent[x]) pathB.push(x);
          pathB.push(z);
          snaps.push(
            base(u, id, `Se sube por el árbol desde ${name(u)} y desde ${name(v)} hasta el primer antecesor común, ${name(z)}: ramas de ${pathA.length - 1} y ${pathB.length - 1} aristas.`, {
              conflict: id,
              pathA,
              pathB,
              phase: 'paths',
            }),
          );
          // ciclo: z ... u (pathA invertido), luego v ... hasta antes de z (pathB)
          const cycle = [...pathA.slice().reverse(), ...pathB.slice(0, -1)];
          const cycleEdges: number[] = [];
          for (const x of pathA.slice(0, -1)) cycleEdges.push(parentEdge[x]);
          for (const x of pathB.slice(0, -1)) cycleEdges.push(parentEdge[x]);
          cycleEdges.push(id);
          snaps.push(
            base(-1, -1, `Ciclo impar de longitud ${cycle.length} = ${pathA.length - 1} + ${pathB.length - 1} + 1. Es el certificado de que no hay 2-coloración.`, {
              conflict: id,
              pathA,
              pathB,
              cycle,
              cycleEdges,
              phase: 'cycle',
            }),
          );
          return snaps;
        }
      }
    }
  }
  snaps.push(base(-1, -1, `Todas las aristas unen colores distintos: 2-coloración válida, certificado de bipartición.`, { phase: 'bipartite' }));
  return snaps;
}

/** Niveles BFS completos por componente (para la disposición por capas), con la raíz s primero. */
export function bfsLevelsAll(g: Graph, s: number): { level: number[]; comp: number[]; order: number[] } {
  const inc = incidence({ ...g, directed: false });
  const level = Array(g.n).fill(-1) as number[];
  const comp = Array(g.n).fill(-1) as number[];
  const order: number[] = [];
  let c = 0;
  for (const r of [s, ...Array.from({ length: g.n }, (_, i) => i).filter((i) => i !== s)]) {
    if (level[r] >= 0) continue;
    level[r] = 0;
    comp[r] = c;
    const q = [r];
    order.push(r);
    while (q.length) {
      const u = q.shift()!;
      for (const { to } of inc[u])
        if (level[to] < 0) {
          level[to] = level[u] + 1;
          comp[to] = c;
          order.push(to);
          q.push(to);
        }
    }
    c++;
  }
  return { level, comp, order };
}

/* ------------------------------------------------------------------ */
/* Hierholzer por empalmes                                             */
/* ------------------------------------------------------------------ */

export interface EulerSnap {
  used: Map<number, number>; // arista -> índice del ciclo (subrecorrido) que la usó
  circuit: number[]; // vértices del recorrido empalmado hasta ahora
  circuitEdges: number[];
  sub: number[]; // subrecorrido en curso (vértices)
  subEdges: number[];
  tour: number; // índice del subrecorrido en curso
  current: number;
  phase: 'walk' | 'stuck' | 'splice' | 'done';
  note: string;
}

/**
 * Hierholzer tal como se demuestra: camina sin repetir aristas hasta atascarse; mientras queden aristas, busca en el
 * recorrido el primer vértice con aristas libres, camina desde él hasta volver y empalma. Cada paseo prefiere la arista
 * que lleva a su destino (el vértice de partida o, en un recorrido abierto, el otro vértice impar), y si no, la de menor
 * id: así se atasca pronto y el empalme se ve. Supone que el grafo cumple las condiciones de Euler (lo comprueba quien llama).
 */
export function hierholzerSnaps(n: number, edges: Edge[], start: number, name: (v: number) => string): EulerSnap[] {
  const inc = incidence({ n, edges, directed: false });
  const used = new Map<number, number>();
  const snaps: EulerSnap[] = [];
  let circuit: number[] = [start];
  let circuitEdges: number[] = [];
  const free = (v: number) => inc[v].filter(({ id }) => !used.has(id)).sort((a, b) => a.id - b.id);
  const snap = (sub: number[], subEdges: number[], tour: number, current: number, phase: EulerSnap['phase'], note: string) =>
    snaps.push({ used: new Map(used), circuit: [...circuit], circuitEdges: [...circuitEdges], sub: [...sub], subEdges: [...subEdges], tour, current, phase, note });

  const walk = (from: number, tour: number, target: number) => {
    const sub = [from];
    const subEdges: number[] = [];
    let v = from;
    for (;;) {
      const f = free(v);
      if (!f.length) break;
      const { to, id } = f.find((e) => e.to === target) ?? f[0];
      used.set(id, tour);
      sub.push(to);
      subEdges.push(id);
      v = to;
      snap(sub, subEdges, tour, v, 'walk', `Recorrido ${tour + 1}: cruza a ${name(to)}.`);
    }
    return { sub, subEdges, end: v };
  };

  snap([start], [], 0, start, 'walk', `Se sale de ${name(start)}.`);
  const deg = Array(n).fill(0) as number[];
  for (const [a, b] of edges) {
    deg[a]++;
    deg[b]++;
  }
  const otherOdd = deg.findIndex((d, v) => d % 2 === 1 && v !== start);
  const first = walk(start, 0, otherOdd >= 0 ? otherOdd : start);
  circuit = first.sub;
  circuitEdges = first.subEdges;
  snap([], [], 0, first.end, 'stuck', `Atascado en ${name(first.end)}: no le quedan puentes libres.${used.size < edges.length ? ' Pero quedan puentes sin cruzar.' : ''}`);
  let tour = 1;
  while (used.size < edges.length) {
    const i = circuit.findIndex((v) => free(v).length > 0);
    if (i < 0) break; // grafo no conexo: no debería ocurrir
    const u = circuit[i];
    snap([u], [], tour, u, 'walk', `${name(u)} está en el recorrido y aún tiene puentes libres: se sale de nuevo desde ahí.`);
    const w = walk(u, tour, u);
    circuit = [...circuit.slice(0, i), ...w.sub, ...circuit.slice(i + 1)];
    circuitEdges = [...circuitEdges.slice(0, i), ...w.subEdges, ...circuitEdges.slice(i)];
    snap([], [], tour, u, 'splice', `De vuelta en ${name(u)}: el ciclo nuevo se empalma en el recorrido, que ya usa ${circuitEdges.length} puentes.`);
    tour++;
  }
  snap([], [], tour - 1, circuit[circuit.length - 1], 'done', `Recorrido completo: ${circuit.map(name).join(' → ')}.`);
  return snaps;
}

/* ------------------------------------------------------------------ */
/* Geometría de dibujo                                                 */
/* ------------------------------------------------------------------ */

/** Trazado de una arista de p a q, recortada por radios r0 y r1, curvada `bend` píxeles (a la derecha del sentido). */
export function edgeGeom(p: Pt, q: Pt, r0: number, r1: number, bend = 0): { d: string; tip: Pt; dir: Pt; mid: Pt } {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L;
  const uy = dy / L;
  if (!bend) {
    const s: Pt = [p[0] + ux * r0, p[1] + uy * r0];
    const e: Pt = [q[0] - ux * r1, q[1] - uy * r1];
    return { d: `M${r2(s[0])},${r2(s[1])} L${r2(e[0])},${r2(e[1])}`, tip: [r2(e[0]), r2(e[1])], dir: [ux, uy], mid: [r2((s[0] + e[0]) / 2), r2((s[1] + e[1]) / 2)] };
  }
  const mx = (p[0] + q[0]) / 2 - uy * bend;
  const my = (p[1] + q[1]) / 2 + ux * bend;
  const a = [mx - p[0], my - p[1]];
  const an = Math.hypot(a[0], a[1]) || 1;
  const b = [q[0] - mx, q[1] - my];
  const bn = Math.hypot(b[0], b[1]) || 1;
  const s: Pt = [p[0] + (a[0] / an) * r0, p[1] + (a[1] / an) * r0];
  const e: Pt = [q[0] - (b[0] / bn) * r1, q[1] - (b[1] / bn) * r1];
  // punto medio de la cuadrática
  const mid: Pt = [r2(0.25 * s[0] + 0.5 * mx + 0.25 * e[0]), r2(0.25 * s[1] + 0.5 * my + 0.25 * e[1])];
  return { d: `M${r2(s[0])},${r2(s[1])} Q${r2(mx)},${r2(my)} ${r2(e[0])},${r2(e[1])}`, tip: [r2(e[0]), r2(e[1])], dir: [b[0] / bn, b[1] / bn], mid };
}

/** Puntos de una punta de flecha en `tip` con dirección `dir`. */
export function arrowHead(tip: Pt, dir: Pt, size = 9): string {
  const [dx, dy] = dir;
  const nx = -dy;
  const ny = dx;
  const b = [tip[0] - dx * size, tip[1] - dy * size];
  return [tip, [b[0] + nx * size * 0.45, b[1] + ny * size * 0.45], [b[0] - nx * size * 0.45, b[1] - ny * size * 0.45]].map((p) => `${r2(p[0])},${r2(p[1])}`).join(' ');
}

/** Posición del puntero en coordenadas del viewBox de un SVG. */
export function svgPoint(svg: SVGSVGElement, clientX: number, clientY: number): Pt {
  const m = svg.getScreenCTM();
  if (!m) return [0, 0];
  const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
  return [p.x, p.y];
}

/** Interpolación suave 0 → 1 (o 1 → 0) cuando cambia `on`. */
export function useMix(on: boolean, duration = 550): number {
  const [v, setV] = useState(on ? 1 : 0);
  const from = useRef(v);
  useEffect(() => {
    const target = on ? 1 : 0;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      from.current = target;
      setV(target);
      return;
    }
    const start = performance.now();
    const v0 = from.current;
    let raf = 0;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const x = v0 + (target - v0) * ease(t);
      from.current = x;
      setV(x);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, duration]);
  return v;
}

/** true tras montar en el cliente (para lo que depende del tamaño de pantalla). */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Callback estable. */
export function useEvent<T extends (...a: never[]) => unknown>(fn: T): T {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback(((...a: never[]) => ref.current(...a)) as T, []);
}

/** Etiquetas de vértice: 1..n. */
export const vname = (v: number) => String(v + 1);
