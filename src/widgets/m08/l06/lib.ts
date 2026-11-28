// Utilidades de los interactivos de m08-l06 (montículos). Sin dependencias: se puede probar con node.

/** Coordenada redondeada a centésimas (servidor y navegador coinciden). */
export const px = (v: number) => Math.round(v * 100) / 100;

export const log2floor = (n: number) => (n < 1 ? 0 : 31 - Math.clz32(n));
export const popcount = (n: number) => {
  let c = 0;
  for (let x = n; x > 0; x >>= 1) c += x & 1;
  return c;
};

/* ------------------------------------------------------------------ */
/* Montículo binario con fichas identificables (interactivo 1)         */
/* ------------------------------------------------------------------ */

export interface Item {
  id: number;
  v: number;
}

export interface HeapFrame {
  arr: Item[];
  /** posiciones comparadas en este paso */
  cmpSlots: number[];
  /** posiciones cuyo contenido acaba de moverse */
  moved: number[];
  cmp: number;
  swp: number;
  msg: string;
  msgEn?: string;
  out: Item | null;
}

export interface HeapOp {
  frames: HeapFrame[];
  kind: 'insert' | 'extract' | 'decrease';
}

const parent = (i: number) => (i - 1) >> 1;

function siftUpFrames(a: Item[], start: number, cmp0: number, swp0: number, frames: HeapFrame[], out: Item | null) {
  let i = start;
  let cmp = cmp0;
  let swp = swp0;
  if (i === 0) {
    frames.push({ arr: a.slice(), cmpSlots: [], moved: [0], cmp, swp, msg: `${a[0].v} ya está en la raíz: no hay padre con el que compararlo.`, msgEn: `${a[0].v} is already at the root: there is no parent to compare it with.`, out });
    return;
  }
  while (i > 0) {
    const p = parent(i);
    cmp++;
    if (a[i].v < a[p].v) {
      const x = a[i].v;
      const y = a[p].v;
      [a[i], a[p]] = [a[p], a[i]];
      swp++;
      frames.push({ arr: a.slice(), cmpSlots: [i, p], moved: [i, p], cmp, swp, msg: `${x} < ${y} (su padre): se intercambian y ${x} sube a la posición ${p}.`, msgEn: `${x} < ${y} (its parent): swap them and move ${x} up to position ${p}.`, out });
      i = p;
      if (i === 0) {
        frames.push({ arr: a.slice(), cmpSlots: [], moved: [0], cmp, swp, msg: `${x} llegó a la raíz: es el nuevo mínimo.`, msgEn: `${x} reached the root: it is the new minimum.`, out });
      }
    } else {
      frames.push({ arr: a.slice(), cmpSlots: [i, p], moved: [], cmp, swp, msg: `${a[i].v} ≥ ${a[p].v} (su padre): el orden de montículo se cumple y la subida termina.`, msgEn: `${a[i].v} ≥ ${a[p].v} (its parent): heap order holds and the upward traversal ends.`, out });
      return;
    }
  }
}

export function insertOp(arr: Item[], item: Item): HeapOp {
  const a = arr.slice();
  a.push(item);
  const i = a.length - 1;
  const frames: HeapFrame[] = [
    { arr: a.slice(), cmpSlots: [], moved: [i], cmp: 0, swp: 0, msg: `Se añade ${item.v} en la primera posición libre (${i}): así el árbol sigue siendo completo. Ahora puede violar el orden con su padre.`, msgEn: `Add ${item.v} at the first free position (${i}) so the tree remains complete. It may now violate the order with its parent.`, out: null },
  ];
  siftUpFrames(a, i, 0, 0, frames, null);
  return { frames, kind: 'insert' };
}

export function decreaseOp(arr: Item[], idx: number, newV: number): HeapOp {
  const a = arr.slice();
  const old = a[idx].v;
  a[idx] = { id: a[idx].id, v: newV };
  const frames: HeapFrame[] = [
    { arr: a.slice(), cmpSlots: [], moved: [idx], cmp: 0, swp: 0, msg: `decrease-key: la clave de la posición ${idx} baja de ${old} a ${newV}. Solo puede estar mal respecto a su padre.`, msgEn: `decrease-key: the key at position ${idx} drops from ${old} to ${newV}. Only its relationship to its parent can be wrong.`, out: null },
  ];
  siftUpFrames(a, idx, 0, 0, frames, null);
  return { frames, kind: 'decrease' };
}

export function extractOp(arr: Item[]): HeapOp {
  const n = arr.length;
  const out = arr[0];
  if (n === 1) {
    return { kind: 'extract', frames: [{ arr: [], cmpSlots: [], moved: [], cmp: 0, swp: 0, msg: `Se extrae ${out.v}: el montículo queda vacío.`, msgEn: `Extract ${out.v}: the heap is now empty.`, out }] };
  }
  const a = arr.slice(0, n - 1);
  a[0] = arr[n - 1];
  const m = n - 1;
  const frames: HeapFrame[] = [
    { arr: a.slice(), cmpSlots: [], moved: [0], cmp: 0, swp: 0, msg: `Se extrae el mínimo ${out.v}. El último elemento, ${a[0].v}, pasa a la raíz para que el árbol siga siendo completo; ahora hay que hundirlo.`, msgEn: `Extract the minimum ${out.v}. The last element, ${a[0].v}, moves to the root to keep the tree complete; now it must sift down.`, out },
  ];
  let i = 0;
  let cmp = 0;
  let swp = 0;
  for (;;) {
    const l = 2 * i + 1;
    const r = l + 1;
    if (l >= m) {
      frames.push({ arr: a.slice(), cmpSlots: [], moved: [], cmp, swp, msg: `${a[i].v} está en una hoja: la bajada termina.`, msgEn: `${a[i].v} is at a leaf: the downward traversal ends.`, out });
      return { frames, kind: 'extract' };
    }
    let c = l;
    if (r < m) {
      cmp++;
      if (a[r].v < a[l].v) c = r;
    }
    cmp++;
    const slots = r < m ? [i, l, r] : [i, l];
    if (a[c].v < a[i].v) {
      const x = a[i].v;
      const y = a[c].v;
      [a[i], a[c]] = [a[c], a[i]];
      swp++;
      frames.push({
        arr: a.slice(),
        cmpSlots: slots,
        moved: [i, c],
        cmp,
        swp,
        msg: r < m ? `El menor de los hijos de ${x} es ${y}; como ${y} < ${x}, se intercambian (2 comparaciones en este nivel).` : `${x} solo tiene un hijo, ${y}; como ${y} < ${x}, se intercambian (1 comparación).`,
        msgEn: r < m ? `The smaller child of ${x} is ${y}; since ${y} < ${x}, swap them (2 comparisons at this level).` : `${x} has only one child, ${y}; since ${y} < ${x}, swap them (1 comparison).`,
        out,
      });
      i = c;
    } else {
      frames.push({ arr: a.slice(), cmpSlots: slots, moved: [], cmp, swp, msg: `${a[i].v} ≤ el menor de sus hijos (${a[c].v}): el orden se cumple y la bajada termina.`, msgEn: `${a[i].v} ≤ its smaller child (${a[c].v}): heap order holds and the downward traversal ends.`, out });
      return { frames, kind: 'extract' };
    }
  }
}

export function isHeap(a: { v: number }[]): boolean {
  for (let i = 1; i < a.length; i++) if (a[i].v < a[parent(i)].v) return false;
  return true;
}

/** Heapify de Floyd sobre valores sueltos (para el estado inicial). */
export function heapifyValues(vals: number[]): number[] {
  const a = vals.slice();
  const n = a.length;
  for (let s = (n >> 1) - 1; s >= 0; s--) {
    let i = s;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let c = i;
      if (l < n && a[l] < a[c]) c = l;
      if (r < n && a[r] < a[c]) c = r;
      if (c === i) break;
      [a[i], a[c]] = [a[c], a[i]];
      i = c;
    }
  }
  return a;
}

/* ------------------------------------------------------------------ */
/* Coste de construir un montículo (interactivo 2)                     */
/* ------------------------------------------------------------------ */

export const depthOf = (i: number) => log2floor(i + 1);

/** Altura del nodo i en un montículo de n nodos: longitud del descenso por el hijo izquierdo. */
export function heightOf(i: number, n: number) {
  let h = 0;
  let j = i;
  while (2 * j + 1 < n) {
    j = 2 * j + 1;
    h++;
  }
  return h;
}

export interface BuildCost {
  /** cost[i] = intercambios que provoca el nodo i (subida o hundimiento según el método) */
  cost: number[];
  swaps: number;
  cmps: number;
}

/** n inserciones sucesivas: el elemento i sube desde la posición i. */
export function buildByInsertion(vals: number[]): BuildCost {
  const a: number[] = [];
  const cost: number[] = [];
  let swaps = 0;
  let cmps = 0;
  for (const v of vals) {
    a.push(v);
    let i = a.length - 1;
    let c = 0;
    while (i > 0) {
      const p = parent(i);
      cmps++;
      if (a[i] < a[p]) {
        [a[i], a[p]] = [a[p], a[i]];
        i = p;
        c++;
      } else break;
    }
    cost.push(c);
    swaps += c;
  }
  return { cost, swaps, cmps };
}

/** Construcción ascendente de Floyd: se hunde cada nodo interno, del último al primero. */
export function buildByFloyd(vals: number[]): BuildCost {
  const a = vals.slice();
  const n = a.length;
  const cost = new Array(n).fill(0);
  let swaps = 0;
  let cmps = 0;
  for (let s = (n >> 1) - 1; s >= 0; s--) {
    let i = s;
    let c = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      if (l >= n) break;
      let m = l;
      if (r < n) {
        cmps++;
        if (a[r] < a[l]) m = r;
      }
      cmps++;
      if (a[m] < a[i]) {
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
        c++;
      } else break;
    }
    cost[s] = c;
    swaps += c;
  }
  return { cost, swaps, cmps };
}

export const sumHeights = (n: number) => {
  let s = 0;
  for (let i = 0; i < n; i++) s += heightOf(i, n);
  return s;
};
export const sumDepths = (n: number) => {
  let s = 0;
  for (let i = 0; i < n; i++) s += depthOf(i);
  return s;
};

/* ------------------------------------------------------------------ */
/* Montículos d-arios (interactivo 4)                                  */
/* ------------------------------------------------------------------ */

/** Altura (nº de aristas de la ruta raíz-hoja más larga) de un montículo d-ario con n nodos. */
export function daryHeight(n: number, d: number) {
  if (n <= 1) return 0;
  let h = 0;
  let cap = 1; // nodos en los niveles 0..h
  let level = 1;
  while (cap < n) {
    level *= d;
    cap += level;
    h++;
  }
  return h;
}

/* ------------------------------------------------------------------ */
/* Montículo de Fibonacci (interactivo 3)                              */
/* ------------------------------------------------------------------ */

export interface FNode {
  id: number;
  key: number;
  parent: number | null;
  children: number[];
  mark: boolean;
}
export interface FHeap {
  nodes: Record<number, FNode>;
  roots: number[];
  min: number | null;
  next: number;
}
export interface FFrame {
  heap: FHeap;
  msg: string;
  hl: number[];
}
export interface FOp {
  heap: FHeap;
  frames: FFrame[];
  name: string;
  actual: number;
  dPhi: number;
  amortized: number;
  summary: string;
}

export const fibEmpty = (): FHeap => ({ nodes: {}, roots: [], min: null, next: 1 });

export function fibClone(h: FHeap): FHeap {
  const nodes: Record<number, FNode> = {};
  for (const k of Object.keys(h.nodes)) {
    const n = h.nodes[Number(k)];
    nodes[Number(k)] = { id: n.id, key: n.key, parent: n.parent, children: n.children.slice(), mark: n.mark };
  }
  return { nodes, roots: h.roots.slice(), min: h.min, next: h.next };
}

export const fibSize = (h: FHeap) => Object.keys(h.nodes).length;
export const fibT = (h: FHeap) => h.roots.length;
export const fibM = (h: FHeap) => Object.values(h.nodes).filter((n) => n.mark).length;
export const fibPhi = (h: FHeap) => fibT(h) + 2 * fibM(h);

const PHI = (1 + Math.sqrt(5)) / 2;
/** Cota del grado máximo: ⌊log_φ n⌋. */
export const fibMaxDegreeBound = (n: number) => (n < 1 ? 0 : Math.floor(Math.log(n) / Math.log(PHI) + 1e-9));

const less = (a: FNode, b: FNode) => a.key < b.key || (a.key === b.key && a.id < b.id);

function recomputeMin(h: FHeap) {
  let best: number | null = null;
  for (const r of h.roots) if (best === null || less(h.nodes[r], h.nodes[best])) best = r;
  h.min = best;
}

function snap(h: FHeap, msg: string, hl: number[]): FFrame {
  return { heap: fibClone(h), msg, hl };
}

function finish(h0: FHeap, w: FHeap, frames: FFrame[], actual: number, name: string, summary: string): FOp {
  const dPhi = fibPhi(w) - fibPhi(h0);
  return { heap: w, frames, name, actual, dPhi, amortized: actual + dPhi, summary };
}

export function fibInsert(h: FHeap, key: number, en = false): FOp {
  const w = fibClone(h);
  const id = w.next++;
  w.nodes[id] = { id, key, parent: null, children: [], mark: false };
  w.roots.push(id);
  if (w.min === null || less(w.nodes[id], w.nodes[w.min])) w.min = id;
  const frames = [snap(w, en ? `Insert ${key}: a new one-node tree in the root list. Nothing is linked: work is deferred until the next extract-min.` : `Insertar ${key}: un árbol nuevo de un solo nodo en la lista de raíces. No se enlaza nada: el trabajo se aplaza hasta el próximo extract-min.`, [id])];
  return finish(h, w, frames, 1, `insert(${key})`, en ? 'one more tree (t increases by 1)' : 'un árbol más (t sube en 1)');
}

function cutNode(w: FHeap, x: number, p: number, frames: FFrame[], note: string) {
  const px_ = w.nodes[p];
  px_.children = px_.children.filter((c) => c !== x);
  w.nodes[x].parent = null;
  w.nodes[x].mark = false;
  w.roots.push(x);
  frames.push(snap(w, note, [x, p]));
}

export function fibDecrease(h: FHeap, id: number, newKey: number, en = false): FOp {
  const w = fibClone(h);
  const x = w.nodes[id];
  const old = x.key;
  x.key = newKey;
  const frames: FFrame[] = [snap(w, en ? `decrease-key: node key ${old} decreases to ${newKey}.` : `decrease-key: la clave del nodo ${old} baja a ${newKey}.`, [id])];
  let cuts = 0;
  const p = x.parent;
  if (p !== null && less(x, w.nodes[p])) {
    cuts++;
    cutNode(w, id, p, frames, en ? `${newKey} is less than its parent ${w.nodes[p].key}: cut it from its parent and make it a root (one more tree).` : `${newKey} es menor que su padre ${w.nodes[p].key}: se corta del padre y pasa a ser raíz (un árbol más).`);
    let y = p;
    for (;;) {
      const z = w.nodes[y].parent;
      if (z === null) {
        frames.push(snap(w, en ? `${w.nodes[y].key} is a root: roots are never marked and the cascade ends.` : `${w.nodes[y].key} es una raíz: las raíces nunca se marcan y la cascada termina.`, [y]));
        break;
      }
      if (!w.nodes[y].mark) {
        w.nodes[y].mark = true;
        frames.push(snap(w, en ? `${w.nodes[y].key} just lost a child and was unmarked: mark it to record the loss. The cascade ends.` : `${w.nodes[y].key} acaba de perder un hijo y no estaba marcado: se marca (aviso de que ya ha perdido uno). La cascada termina.`, [y]));
        break;
      }
      cuts++;
      cutNode(w, y, z, frames, en ? `${w.nodes[y].key} was already marked and lost another child: cut it from its parent ${w.nodes[z].key} too (cascading cut).` : `${w.nodes[y].key} ya estaba marcado y pierde otro hijo: se corta también de su padre ${w.nodes[z].key} (corte en cascada).`);
      y = z;
    }
  } else {
    frames.push(snap(w, p === null ? (en ? 'The node is a root: simply update its key.' : 'El nodo es una raíz: basta actualizar su clave.') : (en ? `${newKey} ≥ ${w.nodes[p].key} (its parent): heap order holds and no cut is needed.` : `${newKey} ≥ ${w.nodes[p].key} (su padre): el orden de montículo se cumple y no hace falta cortar nada.`), [id]));
  }
  if (w.min !== null && less(w.nodes[id], w.nodes[w.min])) {
    w.min = id;
    if (w.nodes[id].parent === null) frames.push(snap(w, en ? `${newKey} is now the minimum: the minimum pointer moves to this root.` : `${newKey} es ahora el mínimo: el puntero de mínimo salta a esta raíz.`, [id]));
  }
  return finish(h, w, frames, 1 + cuts, `decrease-key(${old} → ${newKey})`, cuts === 0 ? (en ? 'no cuts' : 'sin cortes') : `${cuts} ${en ? 'cut' : 'corte'}${cuts === 1 ? '' : 's'}`);
}

export function fibExtract(h: FHeap, en = false): FOp | null {
  if (h.min === null) return null;
  const w = fibClone(h);
  const zid = w.min as number;
  const z = w.nodes[zid];
  const kids = z.children.slice();
  const pos = w.roots.indexOf(zid);
  w.roots.splice(pos, 1, ...kids);
  for (const k of kids) {
    w.nodes[k].parent = null;
    w.nodes[k].mark = false;
  }
  delete w.nodes[zid];
  w.min = null;
  const frames: FFrame[] = [snap(w, en ? `Remove minimum ${z.key}. Its ${kids.length} children move to the root list and are unmarked. There are now ${w.roots.length} trees: time to consolidate.` : `Se retira el mínimo ${z.key}. Sus ${kids.length} hijo${kids.length === 1 ? '' : 's'} pasa${kids.length === 1 ? '' : 'n'} a la lista de raíces (y se desmarcan). Ahora hay ${w.roots.length} árbol${w.roots.length === 1 ? '' : 'es'}: toca consolidar.`, kids)];
  const order = w.roots.slice();
  const table: (number | undefined)[] = [];
  let processed = 0;
  let links = 0;
  for (const id of order) {
    let x = id;
    processed++;
    let d = w.nodes[x].children.length;
    while (table[d] !== undefined) {
      let y = table[d] as number;
      if (less(w.nodes[y], w.nodes[x])) [x, y] = [y, x];
      w.roots = w.roots.filter((r) => r !== y);
      w.nodes[x].children.push(y);
      w.nodes[y].parent = x;
      w.nodes[y].mark = false;
      links++;
      frames.push(snap(w, en ? `Two roots of degree ${d}: ${w.nodes[y].key} becomes a child of ${w.nodes[x].key} (the smaller key stays above), and that root now has degree ${d + 1}.` : `Dos raíces de grado ${d}: ${w.nodes[y].key} cuelga de ${w.nodes[x].key} (la menor clave queda arriba) y esa raíz pasa a tener grado ${d + 1}.`, [x, y]));
      table[d] = undefined;
      d++;
    }
    table[d] = x;
  }
  w.roots = table.filter((t): t is number => t !== undefined);
  recomputeMin(w);
  frames.push(snap(w, en ? `Consolidation complete: one root remains per degree (${w.roots.length} trees), and the minimum is ${w.min === null ? '-' : w.nodes[w.min].key}.` : `Consolidación terminada: queda una raíz por grado (${w.roots.length} árbol${w.roots.length === 1 ? '' : 'es'}) y el mínimo es ${w.min === null ? '-' : w.nodes[w.min].key}.`, w.min === null ? [] : [w.min]));
  return finish(h, w, frames, 1 + processed, `extract-min() = ${z.key}`, en ? `${processed} roots processed, ${links} link${links === 1 ? '' : 's'}` : `${processed} raíces procesadas, ${links} enlace${links === 1 ? '' : 's'}`);
}

/** Construye el montículo de partida: inserta las claves y extrae el mínimo (queda un bosque binomial). */
export function fibInitial(keys: number[]): FHeap {
  let h = fibEmpty();
  for (const k of keys) h = fibInsert(h, k).heap;
  const r = fibExtract(h);
  return r ? r.heap : h;
}

/** Número de cortes que provocaría bajar la clave del nodo x por debajo de su padre. */
export function cascadeLength(h: FHeap, x: number): number {
  const n = h.nodes[x];
  if (n.parent === null) return 0;
  let c = 1;
  let y = n.parent;
  while (h.nodes[y].parent !== null && h.nodes[y].mark) {
    c++;
    y = h.nodes[y].parent as number;
  }
  return c;
}

export function depthInForest(h: FHeap, x: number) {
  let d = 0;
  let y = h.nodes[x].parent;
  while (y !== null) {
    d++;
    y = h.nodes[y].parent;
  }
  return d;
}

/** Nodo sugerido: el de mayor cascada y, a igualdad, el más profundo. */
export function suggestNode(h: FHeap): number | null {
  let best: number | null = null;
  let bc = -1;
  let bd = -1;
  for (const k of Object.keys(h.nodes)) {
    const id = Number(k);
    const c = cascadeLength(h, id);
    if (c === 0) continue;
    const d = depthInForest(h, id);
    if (c > bc || (c === bc && d > bd) || (c === bc && d === bd && best !== null && id > best)) {
      best = id;
      bc = c;
      bd = d;
    }
  }
  return best;
}

export interface FLayout {
  pos: Record<number, { x: number; y: number }>;
  /** anchura total en unidades de hoja */
  width: number;
  depth: number;
}

/** Disposición del bosque: cada subárbol ocupa tantas columnas como hojas; los árboles se separan 0.7 columnas. */
export function fibLayout(h: FHeap): FLayout {
  const pos: Record<number, { x: number; y: number }> = {};
  let maxDepth = 0;
  const place = (id: number, x0: number, depth: number): number => {
    maxDepth = Math.max(maxDepth, depth);
    const kids = h.nodes[id].children;
    if (kids.length === 0) {
      pos[id] = { x: x0 + 0.5, y: depth };
      return 1;
    }
    let cx = x0;
    for (const k of kids) cx += place(k, cx, depth + 1);
    pos[id] = { x: (pos[kids[0]].x + pos[kids[kids.length - 1]].x) / 2, y: depth };
    return cx - x0;
  };
  let x = 0;
  for (const r of h.roots) {
    x += place(r, x, 0) + 0.7;
  }
  return { pos, width: Math.max(1, x - 0.7), depth: maxDepth };
}
