// Utilidades de los interactivos de m08-l08 (árboles de búsqueda equilibrados y B-trees).
// Sin dependencias: se puede probar con node.

/** Coordenada redondeada a centésimas (servidor y navegador coinciden). */
export const px = (v: number) => Math.round(v * 100) / 100;

export const log2floor = (n: number) => (n < 1 ? 0 : 31 - Math.clz32(n));

/* ------------------------------------------------------------------ */
/* Árboles binarios inmutables con identidad (rotaciones, AVL)         */
/* ------------------------------------------------------------------ */

/** Nodo de un árbol binario de búsqueda. La clave y el id coinciden en los árboles de los interactivos. */
export interface BNode {
  id: number;
  key: number;
  l: BNode | null;
  r: BNode | null;
}

export function bstInsert(t: BNode | null, key: number): BNode {
  if (!t) return { id: key, key, l: null, r: null };
  if (key < t.key) return { ...t, l: bstInsert(t.l, key) };
  return { ...t, r: bstInsert(t.r, key) };
}

export const heightOf = (t: BNode | null): number => (t ? 1 + Math.max(heightOf(t.l), heightOf(t.r)) : -1);
export const sizeOf = (t: BNode | null): number => (t ? 1 + sizeOf(t.l) + sizeOf(t.r) : 0);

export function inorderNodes(t: BNode | null, out: BNode[] = []): BNode[] {
  if (!t) return out;
  inorderNodes(t.l, out);
  out.push(t);
  inorderNodes(t.r, out);
  return out;
}

export function findNode(t: BNode | null, id: number): BNode | null {
  if (!t) return null;
  if (t.id === id) return t;
  return findNode(t.l, id) ?? findNode(t.r, id);
}

export function parentOf(t: BNode | null, id: number): BNode | null {
  if (!t) return null;
  if ((t.l && t.l.id === id) || (t.r && t.r.id === id)) return t;
  return parentOf(t.l, id) ?? parentOf(t.r, id);
}

/** Rota la arista entre el nodo `id` y su padre de modo que `id` sube. Si es la raíz, no hace nada. */
export function rotateUp(t: BNode, id: number): BNode {
  if (t.id === id) return t;
  const go = (n: BNode | null): BNode | null => {
    if (!n) return null;
    if (n.l && n.l.id === id) {
      const x = n.l;
      return { id: x.id, key: x.key, l: x.l, r: { id: n.id, key: n.key, l: x.r, r: n.r } };
    }
    if (n.r && n.r.id === id) {
      const x = n.r;
      return { id: x.id, key: x.key, l: { id: n.id, key: n.key, l: n.l, r: x.l }, r: x.r };
    }
    const l = go(n.l);
    if (l !== n.l) return { ...n, l };
    const r = go(n.r);
    if (r !== n.r) return { ...n, r };
    return n;
  };
  return go(t) as BNode;
}

export interface RotationInfo {
  parentId: number;
  /** subárbol que cambia de padre (el «interior» de la arista): su raíz, o null si está vacío */
  middleId: number | null;
  /** 'right' si el nodo es hijo izquierdo (rotación a la derecha del padre) */
  dir: 'right' | 'left';
}

export function rotationInfo(t: BNode, id: number): RotationInfo | null {
  const p = parentOf(t, id);
  if (!p) return null;
  if (p.l && p.l.id === id) return { parentId: p.id, middleId: p.l.r ? p.l.r.id : null, dir: 'right' };
  const x = p.r as BNode;
  return { parentId: p.id, middleId: x.l ? x.l.id : null, dir: 'left' };
}

/** Árbol construido insertando 1..n en ese orden: una cadena. */
export function chainTree(n: number): BNode | null {
  let t: BNode | null = null;
  for (let k = 1; k <= n; k++) t = bstInsert(t, k);
  return t;
}

/** Árbol de claves 1..n con la forma más baja posible (mediana en la raíz, recursivamente). */
export function perfectTree(lo: number, hi: number): BNode | null {
  if (lo > hi) return null;
  const mid = (lo + hi + 1) >> 1;
  return { id: mid, key: mid, l: perfectTree(lo, mid - 1), r: perfectTree(mid + 1, hi) };
}

/** Árbol de claves 1..n insertadas en un orden pseudoaleatorio. */
export function randomTree(n: number, uniform: () => number): BNode | null {
  const keys = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(uniform() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  let t: BNode | null = null;
  for (const k of keys) t = bstInsert(t, k);
  return t;
}

/** Posición de cada nodo: rango en el orden simétrico (columna) y profundidad (fila). */
export function layoutInorder(t: BNode | null): Map<number, { rank: number; depth: number }> {
  const m = new Map<number, { rank: number; depth: number }>();
  let r = 0;
  const go = (n: BNode | null, d: number) => {
    if (!n) return;
    go(n.l, d + 1);
    m.set(n.id, { rank: r++, depth: d });
    go(n.r, d + 1);
  };
  go(t, 0);
  return m;
}

/** Factor de equilibrio de cada nodo: altura del hijo izquierdo menos altura del derecho. */
export function balanceFactors(t: BNode | null): Map<number, number> {
  const m = new Map<number, number>();
  const go = (n: BNode | null): number => {
    if (!n) return -1;
    const hl = go(n.l);
    const hr = go(n.r);
    m.set(n.id, hl - hr);
    return 1 + Math.max(hl, hr);
  };
  go(t);
  return m;
}

export const isAvl = (t: BNode | null) => {
  for (const b of balanceFactors(t).values()) if (Math.abs(b) > 1) return false;
  return true;
};

/** Cota mínima de altura (en aristas) de un árbol binario con n nodos. */
export const minHeight = (n: number) => (n <= 0 ? -1 : Math.ceil(Math.log2(n + 1)) - 1);

/* ------------------------------------------------------------------ */
/* AVL: coste de construir insertando en orden                         */
/* ------------------------------------------------------------------ */

interface AN {
  key: number;
  l: AN | null;
  r: AN | null;
  h: number;
}
const ah = (n: AN | null) => (n ? n.h : -1);
const upd = (n: AN) => {
  n.h = 1 + Math.max(ah(n.l), ah(n.r));
  return n;
};

export function avlBuild(keys: number[]): { rotations: number; height: number } {
  let rot = 0;
  const rotR = (y: AN): AN => {
    const x = y.l as AN;
    y.l = x.r;
    x.r = y;
    upd(y);
    upd(x);
    rot++;
    return x;
  };
  const rotL = (x: AN): AN => {
    const y = x.r as AN;
    x.r = y.l;
    y.l = x;
    upd(x);
    upd(y);
    rot++;
    return y;
  };
  const ins = (n: AN | null, k: number): AN => {
    if (!n) return { key: k, l: null, r: null, h: 0 };
    if (k < n.key) n.l = ins(n.l, k);
    else n.r = ins(n.r, k);
    upd(n);
    const b = ah(n.l) - ah(n.r);
    if (b > 1) {
      if (ah((n.l as AN).l) < ah((n.l as AN).r)) n.l = rotL(n.l as AN);
      return rotR(n);
    }
    if (b < -1) {
      if (ah((n.r as AN).r) < ah((n.r as AN).l)) n.r = rotR(n.r as AN);
      return rotL(n);
    }
    return n;
  };
  let root: AN | null = null;
  for (const k of keys) root = ins(root, k);
  return { rotations: rot, height: ah(root) };
}

/* ------------------------------------------------------------------ */
/* Equilibrado global Day-Stout-Warren como secuencia de rotaciones    */
/* ------------------------------------------------------------------ */

/**
 * Lista de nodos que hay que subir (rotateUp) para convertir el árbol en uno de altura mínima:
 * primero se endereza en una espina derecha y luego se comprime en pasadas, con como mucho n rotaciones.
 */
export function dswSequence(t0: BNode | null): number[] {
  if (!t0) return [];
  let t: BNode = t0;
  const seq: number[] = [];
  const n = sizeOf(t);
  // fase 1: espina derecha
  let cur: BNode | null = t;
  while (cur) {
    if (cur.l) {
      const x: number = cur.l.id;
      seq.push(x);
      t = rotateUp(t, x);
      cur = findNode(t, x);
    } else cur = cur.r;
  }
  // fase 2: compresiones
  const compress = (count: number) => {
    let scanner: number | null = null;
    for (let i = 0; i < count; i++) {
      const child: BNode | null = scanner === null ? t : (findNode(t, scanner) as BNode).r;
      if (!child || !child.r) break;
      const top: number = child.r.id;
      seq.push(top);
      t = rotateUp(t, top);
      scanner = top;
    }
  };
  let m = (1 << log2floor(n + 1)) - 1;
  compress(n - m);
  while (m > 1) {
    m = m >> 1;
    compress(m);
  }
  return seq;
}

/* ------------------------------------------------------------------ */
/* Árbol rojinegro (CLRS) con fotogramas de inserción                  */
/* ------------------------------------------------------------------ */

export type Color = 'R' | 'B';
export interface RBNode {
  id: number;
  key: number;
  c: Color;
  l: number | null;
  r: number | null;
  p: number | null;
}
export interface RBTree {
  nodes: Record<number, RBNode>;
  root: number | null;
  next: number;
}
export interface RBFrame {
  tree: RBTree;
  hl: number[];
  kind: 'insert' | 'recolor' | 'rotate' | 'root' | 'done' | 'dup';
  /** lectura rojinegra del paso */
  msg: string;
  /** lectura 2-3-4 del paso */
  msg234: string;
  /** contadores acumulados de esta inserción */
  rot: number;
  split: number;
}

export const emptyRB = (): RBTree => ({ nodes: {}, root: null, next: 1 });

export function cloneRB(t: RBTree): RBTree {
  const nodes: Record<number, RBNode> = {};
  for (const k of Object.keys(t.nodes)) {
    const n = t.nodes[Number(k)];
    nodes[n.id] = { ...n };
  }
  return { nodes, root: t.root, next: t.next };
}

export const rbSize = (t: RBTree) => Object.keys(t.nodes).length;

function rbRotateLeft(t: RBTree, xid: number) {
  const x = t.nodes[xid];
  const y = t.nodes[x.r as number];
  x.r = y.l;
  if (y.l !== null) t.nodes[y.l].p = x.id;
  y.p = x.p;
  if (x.p === null) t.root = y.id;
  else if (t.nodes[x.p].l === x.id) t.nodes[x.p].l = y.id;
  else t.nodes[x.p].r = y.id;
  y.l = x.id;
  x.p = y.id;
}
function rbRotateRight(t: RBTree, xid: number) {
  const x = t.nodes[xid];
  const y = t.nodes[x.l as number];
  x.l = y.r;
  if (y.r !== null) t.nodes[y.r].p = x.id;
  y.p = x.p;
  if (x.p === null) t.root = y.id;
  else if (t.nodes[x.p].l === x.id) t.nodes[x.p].l = y.id;
  else t.nodes[x.p].r = y.id;
  y.r = x.id;
  x.p = y.id;
}

/** Cabeza del nodo 2-3-4 al que pertenece `id`: se sube mientras el nodo sea rojo y tenga padre. */
function headOf(t: RBTree, id: number): number {
  let x = id;
  while (t.nodes[x].c === 'R' && t.nodes[x].p !== null) x = t.nodes[x].p as number;
  return x;
}
/** Número de claves del nodo 2-3-4 con cabeza `head`. */
function groupCount(t: RBTree, head: number): number {
  let c = 0;
  const walk = (id: number) => {
    const n = t.nodes[id];
    c++;
    for (const ch of [n.l, n.r]) if (ch !== null && t.nodes[ch].c === 'R') walk(ch);
  };
  walk(head);
  return c;
}
const keysOf = (t: RBTree, head: number): number[] => {
  const out: number[] = [];
  const walk = (id: number) => {
    const n = t.nodes[id];
    if (n.l !== null && t.nodes[n.l].c === 'R') walk(n.l);
    out.push(n.key);
    if (n.r !== null && t.nodes[n.r].c === 'R') walk(n.r);
  };
  walk(head);
  return out;
};
const braces = (ks: number[]) => `{${ks.join(', ')}}`;

export interface RBInsertResult {
  tree: RBTree;
  frames: RBFrame[];
  rotations: number;
  splits: number;
  inserted: boolean;
}

export function insertRB(t0: RBTree, key: number): RBInsertResult {
  const t = cloneRB(t0);
  const frames: RBFrame[] = [];
  let rot = 0;
  let split = 0;
  const push = (kind: RBFrame['kind'], hl: number[], msg: string, msg234: string) =>
    frames.push({ tree: cloneRB(t), hl, kind, msg, msg234, rot, split });

  // búsqueda de la posición
  let parent: number | null = null;
  let cur = t.root;
  while (cur !== null) {
    parent = cur;
    if (key === t.nodes[cur].key) {
      push('dup', [cur], `La clave ${key} ya está en el árbol: un conjunto no admite duplicados.`, 'Nada cambia.');
      return { tree: t, frames, rotations: 0, splits: 0, inserted: false };
    }
    cur = key < t.nodes[cur].key ? t.nodes[cur].l : t.nodes[cur].r;
  }
  const id = t.next++;
  const z: RBNode = { id, key, c: 'R', l: null, r: null, p: parent };
  t.nodes[id] = z;
  if (parent === null) t.root = id;
  else if (key < t.nodes[parent].key) t.nodes[parent].l = id;
  else t.nodes[parent].r = id;

  if (parent === null) {
    z.c = 'B';
    push('insert', [id], `Primera clave: ${key} es la raíz y se pinta de negro.`, `Vista 2-3-4: un nodo con una sola clave, ${key}.`);
    push('done', [id], 'El árbol cumple las tres reglas.', 'Un 2-3-4 de un nodo.');
    return { tree: t, frames, rotations: 0, splits: 0, inserted: true };
  }

  const p0 = t.nodes[parent];
  if (p0.c === 'B') {
    const head = headOf(t, id);
    const cnt = groupCount(t, head);
    push(
      'insert',
      [id],
      `Se inserta ${key} como hoja roja. Su padre ${p0.key} es negro: no se rompe ninguna regla.`,
      `Vista 2-3-4: ${key} entra en el nodo ${braces(keysOf(t, head))}, que pasa a tener ${cnt} claves (como mucho 3): cabe y no hay nada más que hacer.`,
    );
    push('done', [id], 'El árbol cumple las tres reglas.', 'Todos los nodos 2-3-4 tienen entre 1 y 3 claves.');
    return { tree: t, frames, rotations: 0, splits: 0, inserted: true };
  }

  // el padre es rojo: dos rojos seguidos
  {
    const g0 = t.nodes[p0.p as number];
    const u0 = g0.l === p0.id ? g0.r : g0.l;
    const uRed = u0 !== null && t.nodes[u0].c === 'R';
    const head = headOf(t, id);
    push(
      'insert',
      [id, p0.id],
      `Se inserta ${key} como hoja roja, pero su padre ${p0.key} también es rojo: dos rojos seguidos (regla 2 rota).`,
      uRed
        ? `Vista 2-3-4: el nodo ${braces(keysOf(t, head))} tendría 4 claves: desborda.`
        : `Vista 2-3-4: el nodo ${braces(keysOf(t, head))} tiene 3 claves, caben, pero su forma binaria es incorrecta: hay que reorganizarla.`,
    );
  }

  let zid = id;
  while (t.nodes[zid].p !== null && t.nodes[t.nodes[zid].p as number].c === 'R') {
    const zz = t.nodes[zid];
    const p = t.nodes[zz.p as number];
    const g = t.nodes[p.p as number];
    const pIsLeft = g.l === p.id;
    const uid = pIsLeft ? g.r : g.l;
    const u = uid !== null ? t.nodes[uid] : null;
    if (u && u.c === 'R') {
      const before = keysOf(t, g.id);
      p.c = 'B';
      u.c = 'B';
      g.c = 'R';
      split++;
      push(
        'recolor',
        [p.id, u.id, g.id],
        `El tío ${u.key} es rojo: padre ${p.key} y tío pasan a negro, y el abuelo ${g.key} a rojo. Es un recoloreo: si el padre del abuelo también es rojo, la violación ha subido dos niveles y se repite.`,
        `División: el nodo ${braces(before)} desbordado se parte en dos y la clave ${g.key} sube al nodo de arriba.`,
      );
      zid = g.id;
    } else {
      if (pIsLeft && zz.id === p.r) {
        const x = p.id;
        rbRotateLeft(t, x);
        rot++;
        push(
          'rotate',
          [zz.id, p.id],
          `${zz.key} es hijo interior de ${p.key}: rotación a la izquierda sobre ${p.key} para ponerlo en línea con su abuelo.`,
          'Reorganización: las mismas tres claves cambian de forma binaria. El árbol 2-3-4 no se mueve.',
        );
        zid = p.id;
      } else if (!pIsLeft && zz.id === p.l) {
        const x = p.id;
        rbRotateRight(t, x);
        rot++;
        push(
          'rotate',
          [zz.id, p.id],
          `${zz.key} es hijo interior de ${p.key}: rotación a la derecha sobre ${p.key} para ponerlo en línea con su abuelo.`,
          'Reorganización: las mismas tres claves cambian de forma binaria. El árbol 2-3-4 no se mueve.',
        );
        zid = p.id;
      }
      const z2 = t.nodes[zid];
      const p2 = t.nodes[z2.p as number];
      const g2 = t.nodes[p2.p as number];
      p2.c = 'B';
      g2.c = 'R';
      if (g2.l === p2.id) rbRotateRight(t, g2.id);
      else rbRotateLeft(t, g2.id);
      rot++;
      push(
        'rotate',
        [p2.id, g2.id, z2.id],
        `Rotación sobre el abuelo ${g2.key} y cambio de colores: ${p2.key} queda negro, con ${z2.key} y ${g2.key} como hijos rojos. Se acabó.`,
        `Reorganización: las tres claves forman un nodo ${braces(keysOf(t, p2.id))} bien formado (el negro en el centro). El árbol 2-3-4 es el mismo.`,
      );
      break;
    }
  }
  const root = t.nodes[t.root as number];
  if (root.c === 'R') {
    root.c = 'B';
    push('root', [root.id], `La raíz ${root.key} quedó roja: se pinta de negro.`, 'La raíz se había dividido: el árbol 2-3-4 gana un nivel y todas las hojas siguen a la misma profundidad.');
  }
  push('done', [], 'El árbol cumple las tres reglas.', 'Todos los nodos 2-3-4 tienen entre 1 y 3 claves y todas las hojas están a la misma profundidad.');
  return { tree: t, frames, rotations: rot, splits: split, inserted: true };
}

export interface RBStats {
  height: number;
  blackHeight: number;
  valid: boolean;
  /** primera regla incumplida, si la hay */
  problem: string;
}

/** Comprueba las invariantes rojinegras y devuelve altura (aristas) y altura negra (nodos negros hasta una hoja nula). */
export function rbStats(t: RBTree): RBStats {
  if (t.root === null) return { height: -1, blackHeight: 0, valid: true, problem: '' };
  let problem = '';
  if (t.nodes[t.root].c === 'R') problem = 'la raíz es roja';
  let bh = -1;
  let maxDepth = 0;
  let last = -Infinity;
  const go = (id: number | null, d: number, blacks: number) => {
    if (id === null) {
      if (bh === -1) bh = blacks;
      else if (bh !== blacks && !problem) problem = 'las alturas negras difieren';
      return;
    }
    const n = t.nodes[id];
    maxDepth = Math.max(maxDepth, d);
    if (n.c === 'R') {
      for (const ch of [n.l, n.r]) if (ch !== null && t.nodes[ch].c === 'R' && !problem) problem = `dos rojos seguidos (${n.key})`;
    }
    go(n.l, d + 1, blacks + (n.c === 'B' ? 1 : 0));
    if (n.key <= last && !problem) problem = 'orden roto';
    last = n.key;
    go(n.r, d + 1, blacks + (n.c === 'B' ? 1 : 0));
  };
  go(t.root, 0, 0);
  return { height: maxDepth, blackHeight: Math.max(bh, 0), valid: problem === '', problem };
}

/** Disposición del árbol rojinegro: columna = rango en el orden simétrico, fila = profundidad. */
export function rbLayout(t: RBTree): { pos: Record<number, { rank: number; depth: number }>; n: number; depth: number } {
  const pos: Record<number, { rank: number; depth: number }> = {};
  let r = 0;
  let maxD = 0;
  const go = (id: number | null, d: number) => {
    if (id === null) return;
    const n = t.nodes[id];
    go(n.l, d + 1);
    pos[id] = { rank: r++, depth: d };
    maxD = Math.max(maxD, d);
    go(n.r, d + 1);
  };
  go(t.root, 0);
  return { pos, n: r, depth: maxD };
}

/* ---------- vista 2-3-4 ---------- */

export interface G234 {
  keys: { id: number; key: number; c: Color }[];
  kids: G234[];
}

export function build234(t: RBTree): G234 | null {
  if (t.root === null) return null;
  const group = (head: number): G234 => {
    const keys: G234['keys'] = [];
    const kids: G234[] = [];
    const side = (cid: number | null) => {
      if (cid === null) return;
      if (t.nodes[cid].c === 'R') walk(cid);
      else kids.push(group(cid));
    };
    const walk = (id: number) => {
      const n = t.nodes[id];
      side(n.l);
      keys.push({ id: n.id, key: n.key, c: n.c });
      side(n.r);
    };
    walk(head);
    return { keys, kids };
  };
  return group(t.root);
}

export interface Placed234 {
  g: G234;
  /** centro horizontal en «celdas» (una clave ocupa una celda) */
  x: number;
  depth: number;
  w: number;
  kids: Placed234[];
}

/** Disposición compacta: cada nodo es una caja de tantas celdas como claves; los hijos se reparten debajo. */
export function layout234(g: G234 | null, gap = 0.7): { root: Placed234 | null; width: number; depth: number } {
  if (!g) return { root: null, width: 0, depth: 0 };
  let maxD = 0;
  const place = (n: G234, x0: number, d: number): Placed234 => {
    maxD = Math.max(maxD, d);
    const boxW = n.keys.length;
    if (n.kids.length === 0) return { g: n, x: x0 + boxW / 2, depth: d, w: boxW, kids: [] };
    let cx = x0;
    const kids: Placed234[] = [];
    for (let i = 0; i < n.kids.length; i++) {
      const k = place(n.kids[i], cx, d + 1);
      kids.push(k);
      cx += k.w + (i < n.kids.length - 1 ? gap : 0);
    }
    const span = cx - x0;
    const w = Math.max(span, boxW);
    // se centra la caja sobre el tramo de los hijos; si la caja es más ancha, se reparten los hijos centrados bajo ella
    const shift = (w - span) / 2;
    if (shift > 0) {
      const mv = (p: Placed234, dx: number) => {
        p.x += dx;
        p.kids.forEach((q) => mv(q, dx));
      };
      kids.forEach((k) => mv(k, shift));
    }
    const first = kids[0].x;
    const last = kids[kids.length - 1].x;
    return { g: n, x: (first + last) / 2, depth: d, w, kids };
  };
  const root = place(g, 0, 0);
  return { root, width: root.w, depth: maxD };
}

/* ------------------------------------------------------------------ */
/* Modelo de memoria externa: simulación de transferencias             */
/* ------------------------------------------------------------------ */

/** Posición, en la disposición de van Emde Boas, del nodo de profundidad d e índice idx (dentro de su nivel) de un árbol perfecto de h niveles. */
export function vebPos(h: number, idx: number, d: number): number {
  if (h <= 1) return 0;
  const h1 = h >> 1;
  const h2 = h - h1;
  if (d < h1) return vebPos(h1, idx, d);
  const dd = d - h1;
  const top = 2 ** h1 - 1;
  const sub = 2 ** h2 - 1;
  const b = Math.floor(idx / 2 ** dd);
  const inner = idx % 2 ** dd;
  return top + b * sub + vebPos(h2, inner, dd);
}

export const bfsPos = (idx: number, d: number) => 2 ** d - 1 + idx;
/** Posición en el recorrido simétrico de un árbol perfecto de h niveles. */
export const inorderPos = (h: number, idx: number, d: number) => (2 * idx + 1) * 2 ** (h - 1 - d) - 1;

/** Caché LRU de bloques: devuelve el número de fallos al acceder a la secuencia. */
class Lru {
  private m = new Map<number, true>();
  private cap: number;
  constructor(cap: number) {
    this.cap = cap;
  }
  touch(b: number): boolean {
    if (this.m.has(b)) {
      this.m.delete(b);
      this.m.set(b, true);
      return false;
    }
    this.m.set(b, true);
    if (this.m.size > this.cap) this.m.delete(this.m.keys().next().value as number);
    return true;
  }
}

export interface IoParams {
  /** n = 2^logN − 1 claves en el árbol binario perfecto */
  logN: number;
  /** tamaño de bloque: B = 2^logB claves */
  logB: number;
  /** memoria: M = 2^logM claves (caché de M/B bloques) */
  logM: number;
  /** fracción de llenado de los nodos del B-tree */
  fill: number;
}

export interface IoResult {
  scattered: number;
  bfs: number;
  veb: number;
  btree: number;
  /** niveles de cada estructura (para las lecturas) */
  levelsBin: number;
  levelsB: number;
  cacheBlocks: number;
  fanout: number;
}

/** Niveles de un B-tree perfecto de grado f con n claves: menor L con f^L − 1 ≥ n. */
export function btreeLevels(n: number, f: number): number {
  let L = 1;
  let cap = f - 1;
  let pow = f;
  while (cap < n) {
    pow *= f;
    cap = pow - 1;
    L++;
  }
  return L;
}

export function simulateIO(p: IoParams, uniform: () => number, warm = 1500, measure = 1500): IoResult {
  const H = p.logN;
  const B = 2 ** p.logB;
  const n = 2 ** H - 1;
  const cacheBlocks = Math.max(1, Math.floor(2 ** p.logM / B));
  const f = Math.max(2, Math.round(B * p.fill));
  const L = btreeLevels(n, f);
  const leavesBin = 2 ** (H - 1);
  const leavesB = f ** (L - 1);
  const caches = { scattered: new Lru(cacheBlocks), bfs: new Lru(cacheBlocks), veb: new Lru(cacheBlocks), btree: new Lru(cacheBlocks) };
  const miss = { scattered: 0, bfs: 0, veb: 0, btree: 0 };
  const offsets: number[] = [];
  for (let l = 0; l < L; l++) offsets.push((f ** l - 1) / (f - 1));
  for (let q = 0; q < warm + measure; q++) {
    const count = q >= warm;
    const u = Math.floor(uniform() * leavesBin);
    for (let d = 0; d < H; d++) {
      const idx = Math.floor(u / 2 ** (H - 1 - d));
      const addr = bfsPos(idx, d);
      if (caches.scattered.touch(addr) && count) miss.scattered++;
      if (caches.bfs.touch(Math.floor(addr / B)) && count) miss.bfs++;
      if (caches.veb.touch(Math.floor(vebPos(H, idx, d) / B)) && count) miss.veb++;
    }
    const v = Math.floor(uniform() * leavesB);
    for (let l = 0; l < L; l++) {
      const idx = Math.floor(v / f ** (L - 1 - l));
      if (caches.btree.touch(offsets[l] + idx) && count) miss.btree++;
    }
  }
  return {
    scattered: miss.scattered / measure,
    bfs: miss.bfs / measure,
    veb: miss.veb / measure,
    btree: miss.btree / measure,
    levelsBin: H,
    levelsB: L,
    cacheBlocks,
    fanout: f,
  };
}

/** Tiempo de una búsqueda en frío en un B-tree de bloque B: niveles × (latencia + B), en unidades de lo que cuesta transferir una clave. */
export function btreeTime(n: number, B: number, lambda: number, fill = 1): number {
  const f = Math.max(2, Math.round(B * fill));
  return btreeLevels(n, f) * (lambda + B);
}

/** Número medio de bloques distintos que toca una búsqueda en frío sobre un árbol perfecto de h niveles con cada disposición. */
export function avgBlocks(h: number, B: number): { bfs: number; inorder: number; veb: number } {
  const leaves = 2 ** (h - 1);
  let sb = 0;
  let si = 0;
  let sv = 0;
  for (let u = 0; u < leaves; u++) {
    const b = new Set<number>();
    const i = new Set<number>();
    const v = new Set<number>();
    for (let d = 0; d < h; d++) {
      const idx = Math.floor(u / 2 ** (h - 1 - d));
      b.add(Math.floor(bfsPos(idx, d) / B));
      i.add(Math.floor(inorderPos(h, idx, d) / B));
      v.add(Math.floor(vebPos(h, idx, d) / B));
    }
    sb += b.size;
    si += i.size;
    sv += v.size;
  }
  return { bfs: sb / leaves, inorder: si / leaves, veb: sv / leaves };
}
