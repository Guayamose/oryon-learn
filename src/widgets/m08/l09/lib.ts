/*
  Utilidades de m08-l09 (treaps, skip lists, splay trees y persistencia).
  Sin dependencias: todo es puro y determinista, y la aleatoriedad entra como una función uniform() en [0, 1).
  Así se puede probar con node directamente y el servidor y el navegador calculan lo mismo.
*/

export const px = (v: number) => Math.round(v * 100) / 100;
export const rotWord = (k: number) => `${k} ${k === 1 ? 'rotación' : 'rotaciones'}`;
export type Uniform = () => number;

/* ------------------------------------------------------------------ */
/* Árboles binarios como instantáneas inmutables (para animar)         */
/* ------------------------------------------------------------------ */

export type Nd = { id: number; key: number; pri: number; l: number; r: number };
export type Tree = { root: number; nodes: Record<number, Nd> };
export const NIL = -1;

export const emptyTree = (): Tree => ({ root: NIL, nodes: {} });
export const cloneTree = (t: Tree): Tree => {
  const nodes: Record<number, Nd> = {};
  for (const k in t.nodes) nodes[k] = { ...t.nodes[k] };
  return { root: t.root, nodes };
};
export const size = (t: Tree) => Object.keys(t.nodes).length;

export function parents(t: Tree): Map<number, number> {
  const par = new Map<number, number>();
  const st = t.root === NIL ? [] : [t.root];
  par.set(t.root, NIL);
  while (st.length) {
    const u = st.pop()!;
    const n = t.nodes[u];
    if (n.l !== NIL) {
      par.set(n.l, u);
      st.push(n.l);
    }
    if (n.r !== NIL) {
      par.set(n.r, u);
      st.push(n.r);
    }
  }
  return par;
}

export function depths(t: Tree): Map<number, number> {
  const d = new Map<number, number>();
  if (t.root === NIL) return d;
  const st: [number, number][] = [[t.root, 0]];
  while (st.length) {
    const [u, k] = st.pop()!;
    d.set(u, k);
    const n = t.nodes[u];
    if (n.l !== NIL) st.push([n.l, k + 1]);
    if (n.r !== NIL) st.push([n.r, k + 1]);
  }
  return d;
}

export function inorder(t: Tree): number[] {
  const out: number[] = [];
  const st: number[] = [];
  let u = t.root;
  while (u !== NIL || st.length) {
    while (u !== NIL) {
      st.push(u);
      u = t.nodes[u].l;
    }
    u = st.pop()!;
    out.push(u);
    u = t.nodes[u].r;
  }
  return out;
}

export function height(t: Tree): number {
  let h = -1;
  depths(t).forEach((v) => (h = Math.max(h, v)));
  return h;
}

export function avgDepth(t: Tree): number {
  const d = depths(t);
  if (!d.size) return 0;
  let s = 0;
  d.forEach((v) => (s += v));
  return s / d.size;
}

/** Comprueba orden simétrico (claves) y de montículo de mínimo (prioridades). */
export function heapViolations(t: Tree): number {
  let bad = 0;
  for (const k in t.nodes) {
    const n = t.nodes[k];
    if (n.l !== NIL && t.nodes[n.l].pri < n.pri) bad++;
    if (n.r !== NIL && t.nodes[n.r].pri < n.pri) bad++;
  }
  return bad;
}

/** Rota x por encima de su padre (rotación simple). Modifica t. Devuelve el id del antiguo padre. */
export function rotateUp(t: Tree, x: number, par?: Map<number, number>): number {
  const P = par ?? parents(t);
  const p = P.get(x)!;
  const g = P.get(p)!;
  const nx = t.nodes[x];
  const np = t.nodes[p];
  if (np.l === x) {
    np.l = nx.r;
    nx.r = p;
  } else {
    np.r = nx.l;
    nx.l = p;
  }
  if (g === NIL) t.root = x;
  else if (t.nodes[g].l === p) t.nodes[g].l = x;
  else t.nodes[g].r = x;
  return p;
}

/** Inserción como hoja en un BST. Modifica t. Devuelve el camino de ids desde la raíz hasta el padre. */
export function bstInsertLeaf(t: Tree, id: number, key: number, pri: number): number[] {
  t.nodes[id] = { id, key, pri, l: NIL, r: NIL };
  if (t.root === NIL) {
    t.root = id;
    return [];
  }
  const path: number[] = [];
  let u = t.root;
  for (;;) {
    path.push(u);
    const n = t.nodes[u];
    if (key < n.key) {
      if (n.l === NIL) {
        n.l = id;
        break;
      }
      u = n.l;
    } else {
      if (n.r === NIL) {
        n.r = id;
        break;
      }
      u = n.r;
    }
  }
  return path;
}

export function findKey(t: Tree, key: number): number {
  let u = t.root;
  while (u !== NIL) {
    const n = t.nodes[u];
    if (key === n.key) return u;
    u = key < n.key ? n.l : n.r;
  }
  return NIL;
}

/** Construye un BST insertando (clave, prioridad) como en un treap (con rotaciones), sin fotogramas. */
export function treapFrom(items: { key: number; pri: number }[], firstId = 1): Tree {
  let t = emptyTree();
  items.forEach((it, i) => {
    t = treapInsertFrames(t, firstId + i, it.key, it.pri).final;
  });
  return t;
}

export type Frame = { tree: Tree; msg: string; focus: number[]; edge?: [number, number]; rot: number };

/** Inserción en un treap con un fotograma por rotación. */
export function treapInsertFrames(t0: Tree, id: number, key: number, pri: number): { frames: Frame[]; final: Tree; rotations: number } {
  const t = cloneTree(t0);
  const path = bstInsertLeaf(t, id, key, pri);
  const frames: Frame[] = [];
  const parentKey = path.length ? t.nodes[path[path.length - 1]].key : null;
  frames.push({
    tree: cloneTree(t),
    msg:
      parentKey === null
        ? `El árbol estaba vacío: ${key} (prioridad ${pri}) es la raíz.`
        : `Se inserta ${key} como hoja, siguiendo el orden de las claves (${path.length} comparaciones). Su prioridad es ${pri}.`,
    focus: [id],
    rot: 0,
  });
  let rot = 0;
  for (;;) {
    const P = parents(t);
    const p = P.get(id)!;
    if (p === NIL) {
      if (rot > 0) frames.push({ tree: cloneTree(t), msg: `${key} tiene la menor prioridad de todas: ha subido hasta la raíz con ${rotWord(rot)}.`, focus: [id], rot });
      break;
    }
    const np = t.nodes[p];
    if (np.pri <= pri) {
      frames.push({
        tree: cloneTree(t),
        msg: `Prioridad ${pri} ≥ ${np.pri} (la del padre ${np.key}): el orden de montículo se cumple y la inserción termina con ${rotWord(rot)}.`,
        focus: [id],
        edge: [p, id],
        rot,
      });
      break;
    }
    const dir = np.l === id ? 'a la derecha' : 'a la izquierda';
    rotateUp(t, id, P);
    rot++;
    frames.push({
      tree: cloneTree(t),
      msg: `Prioridad ${pri} < ${np.pri} (la del padre ${np.key}): rotación ${dir}. ${key} sube un nivel y ${np.key} baja.`,
      focus: [id, p],
      rot,
    });
  }
  return { frames, final: t, rotations: rot };
}

/** Borrado en un treap: el nodo baja rotando con el hijo de menor prioridad hasta ser hoja, y se quita. */
export function treapDeleteFrames(t0: Tree, id: number): { frames: Frame[]; final: Tree; rotations: number } {
  const t = cloneTree(t0);
  const frames: Frame[] = [];
  const key = t.nodes[id].key;
  frames.push({ tree: cloneTree(t), msg: `Borrar ${key}: lo bajamos rotando con su hijo de menor prioridad hasta que sea una hoja.`, focus: [id], rot: 0 });
  let rot = 0;
  for (;;) {
    const n = t.nodes[id];
    if (n.l === NIL && n.r === NIL) break;
    let c: number;
    if (n.l === NIL) c = n.r;
    else if (n.r === NIL) c = n.l;
    else c = t.nodes[n.l].pri < t.nodes[n.r].pri ? n.l : n.r;
    const cn = t.nodes[c];
    rotateUp(t, c);
    rot++;
    frames.push({ tree: cloneTree(t), msg: `Sube ${cn.key} (prioridad ${cn.pri}, la menor de los hijos) y ${key} baja un nivel.`, focus: [id, c], rot });
  }
  const P = parents(t);
  const p = P.get(id)!;
  if (p === NIL) t.root = NIL;
  else if (t.nodes[p].l === id) t.nodes[p].l = NIL;
  else t.nodes[p].r = NIL;
  delete t.nodes[id];
  frames.push({ tree: cloneTree(t), msg: `${key} ya es una hoja: se quita. Total: ${rotWord(rot)}.`, focus: [], rot });
  return { frames, final: t, rotations: rot };
}

/** Profundidad media esperada de un treap de n claves: 2(1 + 1/n)H_n − 4. */
export function expectedAvgDepth(n: number): number {
  if (n <= 0) return 0;
  let h = 0;
  for (let i = 1; i <= n; i++) h += 1 / i;
  return (2 * (n + 1) * h) / n - 4;
}

/** Suma de log2 de los tamaños de subárbol (potencial de Sleator y Tarjan con pesos unitarios). */
export function potential(t: Tree): number {
  let phi = 0;
  const sz = (u: number): number => {
    if (u === NIL) return 0;
    const n = t.nodes[u];
    const s = 1 + sz(n.l) + sz(n.r);
    phi += Math.log2(s);
    return s;
  };
  sz(t.root);
  return phi;
}

export type SplayKind = 'splay' | 'mtr';

/** Lleva x a la raíz. 'splay': zig, zig-zig y zig-zag; 'mtr': rotaciones simples de x con su padre. Un fotograma por rotación. */
export function splayFrames(t0: Tree, x: number, kind: SplayKind): { frames: Frame[]; final: Tree; depth: number } {
  const t = cloneTree(t0);
  const depth = depths(t).get(x) ?? 0;
  const key = t.nodes[x].key;
  const frames: Frame[] = [{ tree: cloneTree(t), msg: `Acceso a ${key}, a profundidad ${depth}: se recorren ${depth + 1} nodos.`, focus: [x], rot: 0 }];
  let rot = 0;
  for (;;) {
    const P = parents(t);
    const p = P.get(x)!;
    if (p === NIL) break;
    const g = P.get(p)!;
    const kp = t.nodes[p].key;
    if (kind === 'mtr' || g === NIL) {
      rotateUp(t, x, P);
      rot++;
      frames.push({ tree: cloneTree(t), msg: kind === 'mtr' ? `Rotación simple de ${key} con su padre ${kp}.` : `zig: ${key} es hijo de la raíz ${kp}; una rotación lo convierte en raíz.`, focus: [x, p], rot });
      continue;
    }
    const kg = t.nodes[g].key;
    const xLeft = t.nodes[p].l === x;
    const pLeft = t.nodes[g].l === p;
    if (xLeft === pLeft) {
      rotateUp(t, p, P);
      rot++;
      frames.push({ tree: cloneTree(t), msg: `zig-zig (1/2): ${key}, su padre ${kp} y su abuelo ${kg} están en línea. Primero se rota el PADRE ${kp} con el abuelo.`, focus: [x, p, g], rot });
      rotateUp(t, x);
      rot++;
      frames.push({ tree: cloneTree(t), msg: `zig-zig (2/2): después se rota ${key} con ${kp}. El abuelo ${kg} queda dos niveles por debajo.`, focus: [x, p, g], rot });
    } else {
      rotateUp(t, x, P);
      rot++;
      frames.push({ tree: cloneTree(t), msg: `zig-zag (1/2): ${key} está en zigzag con ${kp} y ${kg}. Se rota ${key} con su padre ${kp}.`, focus: [x, p, g], rot });
      rotateUp(t, x);
      rot++;
      frames.push({ tree: cloneTree(t), msg: `zig-zag (2/2): y otra vez ${key}, ahora con ${kg}. ${kp} y ${kg} quedan como sus dos hijos.`, focus: [x, p, g], rot });
    }
  }
  return { frames, final: t, depth };
}

/** Camino: claves 1..n con n en la raíz y cada una hija izquierda de la siguiente (insertar n, n − 1, ..., 1). */
export function leftPath(n: number): Tree {
  const t = emptyTree();
  for (let k = n; k >= 1; k--) bstInsertLeaf(t, k, k, 0);
  return t;
}

/** BST insertando las claves en el orden dado (sin equilibrar). */
export function bstFrom(keys: number[]): Tree {
  const t = emptyTree();
  for (const k of keys) bstInsertLeaf(t, k, k, 0);
  return t;
}

/* ------------------------------------------------------------------ */
/* Disposición geométrica de un árbol                                   */
/* ------------------------------------------------------------------ */

export type Pt = { x: number; y: number };

/** x por rango en orden simétrico, y por profundidad. */
export function layoutTree(t: Tree, x0: number, w: number, y0: number, dy: number): Map<number, Pt> {
  const ord = inorder(t);
  const d = depths(t);
  const pos = new Map<number, Pt>();
  const n = ord.length;
  ord.forEach((id, i) => pos.set(id, { x: px(x0 + ((i + 0.5) / Math.max(1, n)) * w), y: px(y0 + (d.get(id) ?? 0) * dy) }));
  return pos;
}

/* ------------------------------------------------------------------ */
/* Skip lists                                                           */
/* ------------------------------------------------------------------ */

/** Nivel geométrico por inversión: Pr[nivel ≥ j] = p^(j−1). Con u fija, el nivel crece de forma monótona con p. */
export function levelFromU(u: number, p: number, cap = 64): number {
  if (p <= 0) return 1;
  const uu = Math.max(1e-12, Math.min(1, u));
  return Math.min(cap, 1 + Math.floor(Math.log(uu) / Math.log(p)));
}

export type SkipStep = { pos: number; level: number; kind: 'start' | 'right' | 'down' | 'end'; cmp: number | null };

/**
  Búsqueda de target en una skip list. keys ordenadas, lv[i] = nivel del nodo i. La cabecera es pos = −1 y tiene nivel H.
  Pasos: avances a la derecha y bajadas de nivel. Devuelve también si la clave está.
*/
export function skipSearch(keys: number[], lv: number[], target: number): { steps: SkipStep[]; rights: number; downs: number; found: boolean; H: number } {
  const n = keys.length;
  const H = lv.reduce((a, b) => Math.max(a, b), 1);
  const nextAt = (pos: number, L: number) => {
    for (let j = pos + 1; j < n; j++) if (lv[j] >= L) return j;
    return n; // NIL (+∞)
  };
  const steps: SkipStep[] = [{ pos: -1, level: H, kind: 'start', cmp: null }];
  let pos = -1;
  let rights = 0;
  let downs = 0;
  for (let L = H; L >= 1; L--) {
    for (;;) {
      const j = nextAt(pos, L);
      if (j < n && keys[j] < target) {
        pos = j;
        rights++;
        steps.push({ pos, level: L, kind: 'right', cmp: keys[j] });
      } else {
        if (L > 1) {
          downs++;
          steps.push({ pos, level: L - 1, kind: 'down', cmp: j < n ? keys[j] : null });
        } else steps.push({ pos, level: 1, kind: 'end', cmp: j < n ? keys[j] : null });
        break;
      }
    }
  }
  const j = pos + 1;
  return { steps, rights, downs, found: j < n && keys[j] === target, H };
}

/** Coste medio de búsqueda (avances + bajadas) sobre todas las claves de una skip list de N nodos, y punteros por nodo. */
export function simulateSkip(N: number, p: number, uniform: Uniform, cap = 400): { steps: number; ptrPerKey: number; H: number } {
  const lv = new Int32Array(N);
  let H = 1;
  let ptr = 0;
  for (let i = 0; i < N; i++) {
    lv[i] = levelFromU(1 - uniform(), p, cap);
    H = Math.max(H, lv[i]);
    ptr += lv[i];
  }
  // next[L][i]: siguiente índice > i con nivel ≥ L (i = −1 es la cabecera, guardada en la posición 0)
  const next: Int32Array[] = [];
  for (let L = 1; L <= H; L++) {
    const a = new Int32Array(N + 1);
    let nx = N;
    for (let i = N - 1; i >= -1; i--) {
      a[i + 1] = nx;
      if (i >= 0 && lv[i] >= L) nx = i;
    }
    next.push(a);
  }
  let total = 0;
  for (let k = 0; k < N; k++) {
    let pos = -1;
    let s = 0;
    for (let L = H; L >= 1; L--) {
      const a = next[L - 1];
      let j = a[pos + 1];
      while (j < k) {
        pos = j;
        s++;
        j = a[pos + 1];
      }
      if (L > 1) s++;
    }
    total += s;
  }
  return { steps: total / N, ptrPerKey: ptr / N, H };
}

/** Cota demostrada del coste esperado: L/p + 1/(1 − p) con L = ⌈log_{1/p} n⌉ (con tolerancia para no saltar por redondeo). */
export const skipBound = (n: number, p: number) => Math.ceil(Math.log(n) / Math.log(1 / p) - 1e-9) / p + 1 / (1 - p);

/* ------------------------------------------------------------------ */
/* Simulación de accesos: splay, rojinegro y BST estático óptimo        */
/* ------------------------------------------------------------------ */

/** Splay tree sobre las claves 1..n con arrays de punteros. access(k) devuelve el número de nodos recorridos. */
export class SplayArr {
  L: Int32Array;
  R: Int32Array;
  P: Int32Array;
  root = 0;
  rotations = 0;
  constructor(n: number) {
    this.L = new Int32Array(n + 1);
    this.R = new Int32Array(n + 1);
    this.P = new Int32Array(n + 1);
    // árbol perfectamente equilibrado de partida
    const build = (lo: number, hi: number, par: number): number => {
      if (lo > hi) return 0;
      const m = (lo + hi) >> 1;
      this.P[m] = par;
      this.L[m] = build(lo, m - 1, m);
      this.R[m] = build(m + 1, hi, m);
      return m;
    };
    this.root = build(1, n, 0);
  }
  private rot(x: number) {
    const { L, R, P } = this;
    const p = P[x];
    const g = P[p];
    if (L[p] === x) {
      L[p] = R[x];
      if (R[x]) P[R[x]] = p;
      R[x] = p;
    } else {
      R[p] = L[x];
      if (L[x]) P[L[x]] = p;
      L[x] = p;
    }
    P[p] = x;
    P[x] = g;
    if (!g) this.root = x;
    else if (L[g] === p) L[g] = x;
    else R[g] = x;
    this.rotations++;
  }
  access(k: number): number {
    // búsqueda desde la raíz (las claves son los ids)
    let u = this.root;
    let cost = 1;
    while (u !== k) {
      u = k < u ? this.L[u] : this.R[u];
      cost++;
    }
    const { P, L } = this;
    while (P[k]) {
      const p = P[k];
      const g = P[p];
      if (!g) this.rot(k);
      else if ((L[g] === p) === (L[p] === k)) {
        this.rot(p);
        this.rot(k);
      } else {
        this.rot(k);
        this.rot(k);
      }
    }
    return cost;
  }
}

/** Profundidades (raíz = 0) de un árbol rojinegro inclinado a la izquierda construido insertando keys en ese orden. */
export function rbDepths(n: number, order: number[]): Int32Array {
  type RB = { k: number; l: RB | null; r: RB | null; red: boolean };
  const isRed = (h: RB | null) => !!h && h.red;
  const rotL = (h: RB): RB => {
    const x = h.r!;
    h.r = x.l;
    x.l = h;
    x.red = h.red;
    h.red = true;
    return x;
  };
  const rotR = (h: RB): RB => {
    const x = h.l!;
    h.l = x.r;
    x.r = h;
    x.red = h.red;
    h.red = true;
    return x;
  };
  const flip = (h: RB) => {
    h.red = !h.red;
    h.l!.red = !h.l!.red;
    h.r!.red = !h.r!.red;
  };
  const ins = (h: RB | null, k: number): RB => {
    if (!h) return { k, l: null, r: null, red: true };
    if (k < h.k) h.l = ins(h.l, k);
    else if (k > h.k) h.r = ins(h.r, k);
    if (isRed(h.r) && !isRed(h.l)) h = rotL(h);
    if (isRed(h.l) && isRed(h.l!.l)) h = rotR(h);
    if (isRed(h.l) && isRed(h.r)) flip(h);
    return h;
  };
  let root: RB | null = null;
  for (const k of order) {
    root = ins(root, k);
    root.red = false;
  }
  const d = new Int32Array(n + 1);
  const walk = (h: RB | null, k: number) => {
    if (!h) return;
    d[h.k] = k;
    walk(h.l, k + 1);
    walk(h.r, k + 1);
  };
  walk(root, 0);
  return d;
}

/** BST estático óptimo (solo búsquedas con éxito) para las frecuencias f[1..n], por el algoritmo de Knuth. Devuelve profundidades. */
export function optimalBstDepths(f: number[]): Int32Array {
  const n = f.length - 1;
  const W = new Float64Array(n + 2);
  for (let i = 1; i <= n; i++) W[i] = W[i - 1] + f[i];
  const idx = (i: number, j: number) => i * (n + 2) + j;
  const e = new Float64Array((n + 2) * (n + 2));
  const root = new Int32Array((n + 2) * (n + 2));
  for (let i = 1; i <= n; i++) {
    e[idx(i, i)] = f[i];
    root[idx(i, i)] = i;
  }
  for (let len = 2; len <= n; len++) {
    for (let i = 1; i + len - 1 <= n; i++) {
      const j = i + len - 1;
      let best = Infinity;
      let br = i;
      const lo = root[idx(i, j - 1)];
      const hi = root[idx(i + 1, j)];
      for (let r = lo; r <= hi; r++) {
        const c = (r > i ? e[idx(i, r - 1)] : 0) + (r < j ? e[idx(r + 1, j)] : 0);
        if (c < best) {
          best = c;
          br = r;
        }
      }
      e[idx(i, j)] = best + W[j] - W[i - 1];
      root[idx(i, j)] = br;
    }
  }
  const d = new Int32Array(n + 1);
  const st: [number, number, number][] = [[1, n, 0]];
  while (st.length) {
    const [i, j, k] = st.pop()!;
    if (i > j) continue;
    const r = root[idx(i, j)];
    d[r] = k;
    st.push([i, r - 1, k + 1], [r + 1, j, k + 1]);
  }
  return d;
}

export type Pattern = 'uniforme' | 'zipf' | 'secuencial' | 'trabajo';

/** Duración de cada fase del patrón de localidad: cada PHASE accesos cambia el conjunto de trabajo. */
export const PHASE = 300;

/** Genera m accesos sobre 1..n. param: exponente de Zipf o tamaño del conjunto de trabajo. */
export function makeSequence(kind: Pattern, n: number, m: number, param: number, uniform: Uniform): number[] {
  const perm = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(uniform() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const seq: number[] = [];
  if (kind === 'uniforme') for (let t = 0; t < m; t++) seq.push(1 + Math.floor(uniform() * n));
  else if (kind === 'secuencial') for (let t = 0; t < m; t++) seq.push((t % n) + 1);
  else if (kind === 'zipf') {
    const cdf: number[] = [];
    let s = 0;
    for (let r = 1; r <= n; r++) {
      s += Math.pow(r, -param);
      cdf.push(s);
    }
    for (let t = 0; t < m; t++) {
      const u = uniform() * s;
      let lo = 0;
      let hi = n - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cdf[mid] < u) lo = mid + 1;
        else hi = mid;
      }
      seq.push(perm[lo]);
    }
  } else {
    const w = Math.max(1, Math.min(n, Math.round(param)));
    let set: number[] = [];
    for (let t = 0; t < m; t++) {
      if (t % PHASE === 0) {
        // nuevo conjunto de trabajo: w claves al azar (no contiguas)
        const pool = perm.slice();
        for (let i = 0; i < w; i++) {
          const j = i + Math.floor(uniform() * (n - i));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        set = pool.slice(0, w);
      }
      seq.push(set[Math.floor(uniform() * w)]);
    }
  }
  return seq;
}

export type AccessRun = {
  splay: number[]; // coste acumulado tras cada acceso
  rb: number[];
  opt: number[];
  entropy: number; // bits, de la distribución empírica
  wsBound: number; // media de log2(t + 1)
  rbHeight: number;
  optHeight: number;
};

export function runAccesses(seq: number[], n: number, uniform: Uniform): AccessRun {
  const m = seq.length;
  const sp = new SplayArr(n);
  const order = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(uniform() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const rbd = rbDepths(n, order);
  const f = new Array(n + 1).fill(0);
  for (const k of seq) f[k]++;
  const od = optimalBstDepths(f);
  const splay: number[] = [];
  const rb: number[] = [];
  const opt: number[] = [];
  let a = 0;
  let b = 0;
  let c = 0;
  const last = new Int32Array(n + 1).fill(-1);
  // t_j = claves distintas accedidas desde el último acceso a x_j (n si es el primero).
  // Árbol de Fenwick sobre los instantes: marca con 1 el último acceso vigente de cada clave.
  const fw = new Int32Array(m + 1);
  const fwAdd = (i: number, v: number) => {
    for (i++; i <= m; i += i & -i) fw[i] += v;
  };
  const fwSum = (i: number) => {
    let s = 0;
    for (i++; i > 0; i -= i & -i) s += fw[i];
    return s;
  };
  let ws = 0;
  for (let t = 0; t < m; t++) {
    const k = seq[t];
    a += sp.access(k);
    b += rbd[k] + 1;
    c += od[k] + 1;
    splay.push(a);
    rb.push(b);
    opt.push(c);
    let tj = n;
    if (last[k] >= 0) {
      tj = fwSum(t - 1) - fwSum(last[k]);
      fwAdd(last[k], -1);
    }
    fwAdd(t, 1);
    ws += Math.log2(tj + 1);
    last[k] = t;
  }
  let H = 0;
  for (let k = 1; k <= n; k++) if (f[k]) H -= (f[k] / m) * Math.log2(f[k] / m);
  let rh = 0;
  let oh = 0;
  for (let k = 1; k <= n; k++) {
    rh = Math.max(rh, rbd[k]);
    oh = Math.max(oh, od[k]);
  }
  return { splay, rb, opt, entropy: H, wsBound: ws / m, rbHeight: rh, optHeight: oh };
}

/* ------------------------------------------------------------------ */
/* Persistencia por copia de caminos                                    */
/* ------------------------------------------------------------------ */

export type PNode = { id: number; key: number; l: PNode | null; r: PNode | null; ver: number };

/** Inserta key en la versión root y devuelve la raíz de la versión nueva. Solo copia los nodos del camino. */
export function pInsert(root: PNode | null, key: number, ver: number, nextId: () => number): PNode {
  if (!root) return { id: nextId(), key, l: null, r: null, ver };
  if (key < root.key) return { ...root, id: nextId(), ver, l: pInsert(root.l, key, ver, nextId) };
  if (key > root.key) return { ...root, id: nextId(), ver, r: pInsert(root.r, key, ver, nextId) };
  return root;
}

export function pContains(root: PNode | null, key: number): boolean {
  let u = root;
  while (u) {
    if (key === u.key) return true;
    u = key < u.key ? u.l : u.r;
  }
  return false;
}

/** Convierte una versión en instantánea Tree (pri = versión de creación del nodo). */
export function pToTree(root: PNode | null): Tree {
  const t = emptyTree();
  const go = (u: PNode | null): number => {
    if (!u) return NIL;
    t.nodes[u.id] = { id: u.id, key: u.key, pri: u.ver, l: go(u.l), r: go(u.r) };
    return u.id;
  };
  t.root = go(root);
  return t;
}

/** Nodos distintos alcanzables desde un conjunto de raíces (memoria total compartida). */
export function distinctNodes(roots: (PNode | null)[]): number {
  const seen = new Set<number>();
  const go = (u: PNode | null) => {
    if (!u || seen.has(u.id)) return;
    seen.add(u.id);
    go(u.l);
    go(u.r);
  };
  roots.forEach(go);
  return seen.size;
}

export function pSize(u: PNode | null): number {
  return u ? 1 + pSize(u.l) + pSize(u.r) : 0;
}
