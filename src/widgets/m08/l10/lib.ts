// Utilidades de los interactivos de m08-l10 (consultas por rangos). Sin dependencias de React: se puede probar con node.
import { rng } from '@/widgets/kit';

/** Coordenada redondeada a centésimas (servidor y navegador coinciden). */
export const px = (v: number) => Math.round(v * 100) / 100;
export const lowbit = (i: number) => i & -i;
export const log2floor = (n: number) => (n < 1 ? 0 : 31 - Math.clz32(n));
export const bin = (i: number, bits: number) => (i >>> 0).toString(2).padStart(bits, '0').slice(-bits);
/** Signo menos tipográfico en lecturas. */
export const sgn = (v: number) => (v < 0 ? `−${Math.abs(v)}` : String(v));

/* ------------------------------------------------------------------ */
/* Árbol de Fenwick (interactivo 1)                                    */
/* ------------------------------------------------------------------ */

export const FEN_N = 16;
/** a[1..16] (a[0] no se usa): índices desde 1, como en el artículo de Fenwick. */
export const FEN_START = [0, 3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9, 3];

export function fenBuild(a: number[]): number[] {
  const n = a.length - 1;
  const t = a.slice();
  t[0] = 0;
  for (let i = 1; i <= n; i++) {
    const j = i + lowbit(i);
    if (j <= n) t[j] += t[i];
  }
  return t;
}

export interface FenStep {
  /** índice de t que se toca en este paso (0 si ninguno) */
  cur: number;
  /** índices tocados hasta ahora, en orden */
  visited: number[];
  /** acumulador (suma parcial, o resto en la búsqueda del k-ésimo) */
  acc: number;
  /** posición en el descenso del k-ésimo */
  pos: number;
  t: number[];
  msg: string;
  /** en el k-ésimo: si el bloque probado se ha tomado */
  taken?: boolean;
  /** índice desde el que se llega (para dibujar el salto) */
  from?: number;
}

export function fenQuerySteps(t: number[], r: number): FenStep[] {
  const steps: FenStep[] = [{ cur: 0, visited: [], acc: 0, pos: 0, t, msg: `Suma prefija hasta ${r}: se empieza en $i = ${r}$ con acumulador 0.` }];
  let acc = 0;
  const visited: number[] = [];
  for (let i = r; i > 0; i -= lowbit(i)) {
    acc += t[i];
    visited.push(i);
    const nxt = i - lowbit(i);
    steps.push({
      cur: i,
      visited: visited.slice(),
      acc,
      pos: 0,
      t,
      from: i,
      msg: `$t[${i}]$ cubre $(${nxt}, ${i}]$ y suma ${t[i]}. Se quita el bit más bajo: $${i} - ${lowbit(i)} = ${nxt}$${nxt === 0 ? ', fin.' : '.'}`,
    });
  }
  return steps;
}

export function fenUpdateSteps(t0: number[], p: number, d: number, n = FEN_N): FenStep[] {
  const t = t0.slice();
  const steps: FenStep[] = [{ cur: 0, visited: [], acc: 0, pos: 0, t: t.slice(), msg: `Sumar ${sgn(d)} en la posición ${p}: hay que corregir todos los $t[i]$ cuyo bloque contiene ${p}.` }];
  const visited: number[] = [];
  for (let i = p; i <= n; i += lowbit(i)) {
    t[i] += d;
    visited.push(i);
    const nxt = i + lowbit(i);
    steps.push({
      cur: i,
      visited: visited.slice(),
      acc: 0,
      pos: 0,
      t: t.slice(),
      from: i,
      msg: `$t[${i}]$ cubre $(${i - lowbit(i)}, ${i}]$, que contiene ${p}: pasa a ${t[i]}. Se suma el bit más bajo: $${i} + ${lowbit(i)} = ${nxt}$${nxt > n ? ` > ${n}, fin.` : '.'}`,
    });
  }
  return steps;
}

/** Menor índice con suma prefija ≥ k (frecuencias no negativas), por descenso de potencias de dos. */
export function fenKthSteps(t: number[], k: number, n = FEN_N): FenStep[] {
  const steps: FenStep[] = [{ cur: 0, visited: [], acc: k, pos: 0, t, msg: `Buscar el menor índice con suma prefija $\\ge ${k}$: se baja por potencias de dos desde $16$, con posición 0 y resto ${k}.` }];
  let pos = 0;
  let rem = k;
  const visited: number[] = [];
  for (let pw = 1 << log2floor(n); pw > 0; pw >>= 1) {
    const nxt = pos + pw;
    if (nxt > n) continue;
    visited.push(nxt);
    if (t[nxt] < rem) {
      rem -= t[nxt];
      const from = pos;
      pos = nxt;
      steps.push({ cur: nxt, visited: visited.slice(), acc: rem, pos, t, taken: true, from, msg: `$t[${nxt}] = ${t[nxt]} < ${rem + t[nxt]}$: el k-ésimo está más a la derecha. Avanza a ${pos} y el resto baja a ${rem}.` });
    } else {
      steps.push({ cur: nxt, visited: visited.slice(), acc: rem, pos, t, taken: false, from: pos, msg: `$t[${nxt}] = ${t[nxt]} \\ge ${rem}$: el k-ésimo está dentro de $(${pos}, ${nxt}]$. No se avanza; se prueba un bloque la mitad de largo.` });
    }
  }
  const ans = pos + 1;
  steps.push({ cur: 0, visited: visited.slice(), acc: rem, pos, t, msg: ans > n ? `El total es menor que ${k}: no existe.` : `Respuesta: índice ${ans}. Es la búsqueda binaria de la lección 2 hecha con los bloques del árbol: ${visited.length} accesos.` });
  return steps;
}

/* ------------------------------------------------------------------ */
/* Árbol de segmentos con propagación perezosa (interactivo 2)        */
/* ------------------------------------------------------------------ */

export const SEG_N = 16;
export interface Tag {
  set: number | null;
  add: number;
}
export const ID_TAG: Tag = { set: null, add: 0 };
export const isId = (t: Tag) => t.set === null && t.add === 0;
export const applyTag = (t: Tag, m: number) => (t.set !== null ? t.set + t.add : m + t.add);
/** new ∘ old: primero old, después new. */
export const composeOk = (nw: Tag, old: Tag): Tag => (nw.set !== null ? { set: nw.set, add: nw.add } : { set: old.set, add: old.add + nw.add });
/** El error típico: al llegar una asignación se conserva la suma anterior, que se aplicaría después de ella. */
export const composeBug = (nw: Tag, old: Tag): Tag => (nw.set !== null ? { set: nw.set, add: old.add + nw.add } : { set: old.set, add: old.add + nw.add });
export const tagText = (t: Tag) => {
  const parts: string[] = [];
  if (t.set !== null) parts.push(`=${sgn(t.set)}`);
  if (t.add !== 0 || t.set === null) parts.push(t.add >= 0 ? `+${t.add}` : `−${-t.add}`);
  return parts.join(' ');
};

export interface SegState {
  val: number[];
  tag: Tag[];
}
export type SegKind = 'full' | 'partial' | 'out' | 'push' | 'pull' | 'start' | 'end';
export interface SegFrame {
  s: SegState;
  cur: number;
  kind: SegKind;
  visited: number[];
  msg: string;
  /** nodos cuya etiqueta acaba de cambiar */
  touched: number[];
  result?: number;
}

export const segRange = (node: number): [number, number] => {
  const d = log2floor(node);
  const len = SEG_N >> d;
  const lo = (node - (1 << d)) * len;
  return [lo, lo + len - 1];
};

export function segBuild(a: number[]): SegState {
  const val = Array(2 * SEG_N).fill(0);
  for (let i = 0; i < SEG_N; i++) val[SEG_N + i] = a[i];
  for (let i = SEG_N - 1; i >= 1; i--) val[i] = Math.min(val[2 * i], val[2 * i + 1]);
  return { val, tag: Array.from({ length: 2 * SEG_N }, () => ({ ...ID_TAG })) };
}

const cloneState = (s: SegState): SegState => ({ val: s.val.slice(), tag: s.tag.map((t) => ({ ...t })) });
const rangeTex = (node: number) => {
  const [lo, hi] = segRange(node);
  return lo === hi ? `[${lo}]` : `[${lo}, ${hi}]`;
};

export type SegOp = { kind: 'add' | 'set'; l: number; r: number; v: number } | { kind: 'min'; l: number; r: number };

export function segRun(s0: SegState, op: SegOp, buggy: boolean): { frames: SegFrame[]; final: SegState; result?: number } {
  const s = cloneState(s0);
  const compose = buggy ? composeBug : composeOk;
  const frames: SegFrame[] = [];
  const visited: number[] = [];
  const snap = (cur: number, kind: SegKind, msg: string, touched: number[] = [], result?: number) =>
    frames.push({ s: cloneState(s), cur, kind, visited: visited.slice(), msg, touched, result });
  const { l, r } = op;
  const T: Tag | null = op.kind === 'add' ? { set: null, add: op.v } : op.kind === 'set' ? { set: op.v, add: 0 } : null;
  const opText = op.kind === 'add' ? `sumar ${sgn(op.v)} en [${l}, ${r}]` : op.kind === 'set' ? `asignar ${sgn(op.v)} en [${l}, ${r}]` : `mínimo en [${l}, ${r}]`;
  snap(0, 'start', `Operación: ${opText}. Se baja desde la raíz.`);

  const applyTo = (node: number, t: Tag) => {
    s.val[node] = applyTag(t, s.val[node]);
    if (node < SEG_N) s.tag[node] = compose(t, s.tag[node]);
  };
  const push = (node: number) => {
    const t = s.tag[node];
    if (isId(t)) return;
    applyTo(2 * node, t);
    applyTo(2 * node + 1, t);
    s.tag[node] = { ...ID_TAG };
    snap(node, 'push', `Nodo ${rangeTex(node)} cubierto solo en parte: antes de bajar, su etiqueta ${tagText(t)} se empuja a los dos hijos (se compone con lo que ya tenían).`, [2 * node, 2 * node + 1]);
  };

  const rec = (node: number): number => {
    const [lo, hi] = segRange(node);
    visited.push(node);
    if (r < lo || hi < l) {
      snap(node, 'out', `Nodo ${rangeTex(node)}: disjunto de [${l}, ${r}], se descarta.`);
      return Infinity;
    }
    if (l <= lo && hi <= r) {
      if (T) {
        applyTo(node, T);
        snap(node, 'full', `Nodo ${rangeTex(node)}: cubierto entero. Se actualiza su mínimo a ${s.val[node]}${node < SEG_N ? ` y se apunta la etiqueta ${tagText(s.tag[node])} para sus descendientes, sin visitarlos` : ''}.`, [node]);
      } else {
        snap(node, 'full', `Nodo ${rangeTex(node)}: cubierto entero. Su mínimo, ${s.val[node]}, ya es correcto: se usa sin bajar.`);
      }
      return s.val[node];
    }
    push(node);
    const a = rec(2 * node);
    const b = rec(2 * node + 1);
    if (T) {
      s.val[node] = Math.min(s.val[2 * node], s.val[2 * node + 1]);
      snap(node, 'pull', `Nodo ${rangeTex(node)}: se recalcula con los hijos, $\\min(${s.val[2 * node]}, ${s.val[2 * node + 1]}) = ${s.val[node]}$.`);
    }
    return Math.min(a, b);
  };
  const res = rec(1);
  const result = op.kind === 'min' ? res : undefined;
  snap(0, 'end', op.kind === 'min' ? `Resultado: mínimo en [${l}, ${r}] = ${res}. Nodos visitados: ${visited.length}.` : `Hecho: ${visited.length} nodos visitados de 31.`, [], result);
  return { frames, final: cloneState(s), result };
}

/* ------------------------------------------------------------------ */
/* Recorrido de Euler y LCA (interactivo 3)                            */
/* ------------------------------------------------------------------ */

export const LCA_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
/** hijos de cada nodo, en orden */
export const LCA_CHILDREN: number[][] = [[1, 2, 3], [4, 5], [6], [7, 8], [], [9, 10], [], [], [], [], []];
export const LCA_PARENT: number[] = (() => {
  const p = Array(LCA_LABELS.length).fill(-1);
  LCA_CHILDREN.forEach((cs, u) => cs.forEach((c) => (p[c] = u)));
  return p;
})();
export const LCA_DEPTH: number[] = (() => {
  const d = Array(LCA_LABELS.length).fill(0);
  const go = (u: number, k: number) => {
    d[u] = k;
    LCA_CHILDREN[u].forEach((c) => go(c, k + 1));
  };
  go(0, 0);
  return d;
})();
/** Recorrido de Euler: se anota el nodo al entrar y al volver de cada hijo. Longitud 2n − 1. */
export const EULER: number[] = (() => {
  const e: number[] = [];
  const go = (u: number) => {
    e.push(u);
    for (const c of LCA_CHILDREN[u]) {
      go(c);
      e.push(u);
    }
  };
  go(0);
  return e;
})();
export const FIRST: number[] = LCA_LABELS.map((_, u) => EULER.indexOf(u));
/** posición (x en [0, 1]) de cada nodo: hojas equiespaciadas, padres en el centro de sus hijos */
export const LCA_X: number[] = (() => {
  const x = Array(LCA_LABELS.length).fill(0);
  let leaf = 0;
  const nLeaves = LCA_CHILDREN.filter((c) => c.length === 0).length;
  const go = (u: number) => {
    if (!LCA_CHILDREN[u].length) {
      x[u] = (leaf + 0.5) / nLeaves;
      leaf++;
      return;
    }
    LCA_CHILDREN[u].forEach(go);
    const cs = LCA_CHILDREN[u];
    x[u] = (x[cs[0]] + x[cs[cs.length - 1]]) / 2;
  };
  go(0);
  return x;
})();
export function lcaNaive(u: number, v: number) {
  const anc = new Set<number>();
  for (let a = u; a >= 0; a = LCA_PARENT[a]) anc.add(a);
  for (let b = v; b >= 0; b = LCA_PARENT[b]) if (anc.has(b)) return b;
  return 0;
}

/* ------------------------------------------------------------------ */
/* Árbol cuaternario (interactivo 4)                                   */
/* ------------------------------------------------------------------ */

export interface QPoint {
  x: number;
  y: number;
}
export interface QNode {
  x0: number;
  y0: number;
  s: number;
  depth: number;
  idx: number[];
  kids: QNode[] | null;
  count: number;
  cx: number;
  cy: number;
}

export function makePoints(n = 180, seed = 7): QPoint[] {
  const R = rng(seed);
  const pts: QPoint[] = [];
  const clusters = [
    { x: 0.27, y: 0.7, s: 0.07, w: 0.38 },
    { x: 0.7, y: 0.3, s: 0.05, w: 0.3 },
    { x: 0.75, y: 0.78, s: 0.1, w: 0.17 },
  ];
  const r3 = (v: number) => Math.round(Math.min(0.995, Math.max(0.005, v)) * 1000) / 1000;
  for (let i = 0; i < n; i++) {
    const u = R.uniform();
    let acc = 0;
    let c = null as null | (typeof clusters)[number];
    for (const k of clusters) {
      acc += k.w;
      if (u < acc) {
        c = k;
        break;
      }
    }
    if (c) pts.push({ x: r3(c.x + c.s * R.normal()), y: r3(c.y + c.s * R.normal()) });
    else pts.push({ x: r3(R.uniform()), y: r3(R.uniform()) });
  }
  return pts;
}

export function buildQuad(pts: QPoint[], cap: number, maxDepth = 9): QNode {
  const mk = (x0: number, y0: number, s: number, depth: number, idx: number[]): QNode => {
    let cx = 0;
    let cy = 0;
    for (const i of idx) {
      cx += pts[i].x;
      cy += pts[i].y;
    }
    const node: QNode = { x0, y0, s, depth, idx, kids: null, count: idx.length, cx: idx.length ? cx / idx.length : x0 + s / 2, cy: idx.length ? cy / idx.length : y0 + s / 2 };
    if (idx.length > cap && depth < maxDepth) {
      const h = s / 2;
      const q: number[][] = [[], [], [], []];
      for (const i of idx) {
        const p = pts[i];
        const k = (p.x >= x0 + h ? 1 : 0) + (p.y >= y0 + h ? 2 : 0);
        q[k].push(i);
      }
      node.kids = [mk(x0, y0, h, depth + 1, q[0]), mk(x0 + h, y0, h, depth + 1, q[1]), mk(x0, y0 + h, h, depth + 1, q[2]), mk(x0 + h, y0 + h, h, depth + 1, q[3])];
    }
    return node;
  };
  return mk(0, 0, 1, 0, pts.map((_, i) => i));
}

export function quadStats(root: QNode) {
  let nodes = 0;
  let leaves = 0;
  let depth = 0;
  const go = (q: QNode) => {
    nodes++;
    depth = Math.max(depth, q.depth);
    if (!q.kids) leaves++;
    else q.kids.forEach(go);
  };
  go(root);
  return { nodes, leaves, depth };
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export type CellUse = 'inside' | 'scan' | 'pruned' | 'open';
export function rangeQuery(root: QNode, pts: QPoint[], q: Rect) {
  const cells: { n: QNode; use: CellUse }[] = [];
  let tested = 0;
  let count = 0;
  const hits: number[] = [];
  const collect = (nd: QNode, acc: number[]) => {
    if (!nd.kids) acc.push(...nd.idx);
    else nd.kids.forEach((k) => collect(k, acc));
  };
  const go = (nd: QNode) => {
    const x1 = nd.x0 + nd.s;
    const y1 = nd.y0 + nd.s;
    if (x1 <= q.x0 || nd.x0 >= q.x1 || y1 <= q.y0 || nd.y0 >= q.y1 || nd.count === 0) {
      cells.push({ n: nd, use: 'pruned' });
      return;
    }
    if (q.x0 <= nd.x0 && x1 <= q.x1 && q.y0 <= nd.y0 && y1 <= q.y1) {
      cells.push({ n: nd, use: 'inside' });
      count += nd.count;
      collect(nd, hits);
      return;
    }
    if (!nd.kids) {
      cells.push({ n: nd, use: 'scan' });
      for (const i of nd.idx) {
        tested++;
        const p = pts[i];
        if (p.x >= q.x0 && p.x < q.x1 && p.y >= q.y0 && p.y < q.y1) {
          count++;
          hits.push(i);
        }
      }
      return;
    }
    cells.push({ n: nd, use: 'open' });
    nd.kids.forEach(go);
  };
  go(root);
  return { cells, tested, count, hits };
}

const SOFT2 = 0.02 * 0.02;
export function exactForce(pts: QPoint[], t: number): [number, number] {
  let fx = 0;
  let fy = 0;
  const p = pts[t];
  pts.forEach((q, j) => {
    if (j === t) return;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const d3 = Math.pow(dx * dx + dy * dy + SOFT2, 1.5);
    fx += dx / d3;
    fy += dy / d3;
  });
  return [fx, fy];
}

export function barnesHut(root: QNode, pts: QPoint[], t: number, theta: number) {
  const used: QNode[] = [];
  const direct: number[] = [];
  let fx = 0;
  let fy = 0;
  const p = pts[t];
  const add = (x: number, y: number, m: number) => {
    const dx = x - p.x;
    const dy = y - p.y;
    const d3 = Math.pow(dx * dx + dy * dy + SOFT2, 1.5);
    fx += (m * dx) / d3;
    fy += (m * dy) / d3;
  };
  const contains = (nd: QNode) => p.x >= nd.x0 && p.x < nd.x0 + nd.s && p.y >= nd.y0 && p.y < nd.y0 + nd.s;
  const go = (nd: QNode) => {
    if (nd.count === 0) return;
    if (!nd.kids) {
      for (const j of nd.idx) {
        if (j === t) continue;
        direct.push(j);
        add(pts[j].x, pts[j].y, 1);
      }
      return;
    }
    const d = Math.hypot(nd.cx - p.x, nd.cy - p.y);
    if (!contains(nd) && nd.s < theta * d) {
      used.push(nd);
      add(nd.cx, nd.cy, nd.count);
      return;
    }
    nd.kids.forEach(go);
  };
  go(root);
  return { used, direct, f: [fx, fy] as [number, number] };
}
