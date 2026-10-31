// Utilidades de los interactivos de m08-l12 (tries, KMP, Rabin-Karp, Aho-Corasick y motores de expresiones regulares).
// Todo es determinista (servidor y navegador coinciden). Solo depende de React para el campo de texto.
import { createElement, type CSSProperties } from 'react';

/** Coordenada redondeada a centésimas. */
export const px = (v: number) => Math.round(v * 100) / 100;

const fieldStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  minWidth: 0,
  font: '0.84rem var(--font-mono)',
  padding: '0.38rem 0.5rem',
  border: '1px solid var(--line-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--ink)',
};

/** Campo de texto con etiqueta, con el aspecto de los controles del kit. */
export function Field(props: { label: string; value: string; onChange: (v: string) => void; maxLength?: number }) {
  return createElement(
    'label',
    { style: { display: 'grid', gap: 3, minWidth: 0 } },
    createElement('span', { style: { font: '600 0.68rem var(--font-sans)', color: 'var(--ink-3)', letterSpacing: '0.05em', textTransform: 'uppercase' } }, props.label),
    createElement('input', {
      type: 'text',
      value: props.value,
      maxLength: props.maxLength,
      spellCheck: false,
      autoComplete: 'off',
      style: fieldStyle,
      onChange: (e: { target: { value: string } }) => props.onChange(e.target.value),
    }),
  );
}

/* ------------------------------------------------------------------ */
/* Disposición de árboles (común al trie, al radix y a Aho-Corasick)    */
/* ------------------------------------------------------------------ */

export interface Layout {
  /** abscisa en [0, 1] */
  x: number[];
  /** nivel (profundidad) de cada nodo */
  y: number[];
  maxDepth: number;
  leaves: number;
}

/** Las hojas se reparten por igual; cada nodo interno queda en el punto medio de sus hijos extremos. */
export function layoutTree(kids: number[][], root = 0): Layout {
  const n = kids.length;
  const x = new Array<number>(n).fill(0);
  const y = new Array<number>(n).fill(0);
  let leaf = 0;
  let maxDepth = 0;
  const visit = (v: number, d: number) => {
    y[v] = d;
    if (d > maxDepth) maxDepth = d;
    if (kids[v].length === 0) {
      x[v] = leaf++;
      return;
    }
    for (const c of kids[v]) visit(c, d + 1);
    x[v] = (x[kids[v][0]] + x[kids[v][kids[v].length - 1]]) / 2;
  };
  visit(root, 0);
  const L = Math.max(1, leaf);
  for (let v = 0; v < n; v++) x[v] = (x[v] + 0.5) / L;
  return { x, y, maxDepth, leaves: leaf };
}

/* ------------------------------------------------------------------ */
/* Trie y árbol radix                                                   */
/* ------------------------------------------------------------------ */

export interface TNode {
  id: number;
  /** etiqueta de la arista que llega al nodo (un símbolo en el trie, una subcadena en el radix) */
  label: string;
  parent: number;
  kids: number[];
  end: boolean;
  /** nivel en el árbol que se dibuja */
  depth: number;
  /** cadena completa desde la raíz */
  str: string;
}

export function cleanWords(src: string, maxWords = 12, maxLen = 12): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of src.split(/[\s,;]+/)) {
    const w = raw.toLowerCase().slice(0, maxLen);
    if (w && !seen.has(w)) {
      seen.add(w);
      out.push(w);
    }
    if (out.length >= maxWords) break;
  }
  return out.sort();
}

export function buildTrie(words: string[]): TNode[] {
  const nodes: TNode[] = [{ id: 0, label: '', parent: -1, kids: [], end: false, depth: 0, str: '' }];
  for (const w of [...words].sort()) {
    let cur = 0;
    for (const ch of w) {
      let nxt = nodes[cur].kids.find((k) => nodes[k].label === ch);
      if (nxt === undefined) {
        nxt = nodes.length;
        nodes.push({ id: nxt, label: ch, parent: cur, kids: [], end: false, depth: nodes[cur].depth + 1, str: nodes[cur].str + ch });
        nodes[cur].kids.push(nxt);
        nodes[cur].kids.sort((a, b) => (nodes[a].label < nodes[b].label ? -1 : 1));
      }
      cur = nxt;
    }
    nodes[cur].end = true;
  }
  return nodes;
}

/** Comprime las cadenas de nodos con un solo hijo que no son final de clave. */
export function compressTrie(trie: TNode[]): TNode[] {
  const out: TNode[] = [{ id: 0, label: '', parent: -1, kids: [], end: trie[0].end, depth: 0, str: '' }];
  const walk = (t: number, o: number) => {
    for (const k of trie[t].kids) {
      let cur = k;
      let label = trie[k].label;
      while (!trie[cur].end && trie[cur].kids.length === 1) {
        cur = trie[cur].kids[0];
        label += trie[cur].label;
      }
      const id = out.length;
      out.push({ id, label, parent: o, kids: [], end: trie[cur].end, depth: out[o].depth + 1, str: trie[cur].str });
      out[o].kids.push(id);
      walk(cur, id);
    }
  };
  walk(0, 0);
  return out;
}

export interface PathInfo {
  /** nodos recorridos por completo (incluida la raíz) */
  nodes: number[];
  /** arista recorrida solo en parte: nodo de llegada y caracteres consumidos de su etiqueta */
  partial: { node: number; used: number } | null;
  /** true si todo el prefijo está en el árbol */
  ok: boolean;
  /** caracteres del prefijo consumidos */
  consumed: number;
}

/** Recorre el prefijo q por el árbol (trie o radix). */
export function walkPrefix(nodes: TNode[], q: string): PathInfo {
  const path = [0];
  let cur = 0;
  let i = 0;
  while (i < q.length) {
    const rest = q.slice(i);
    const kid = nodes[cur].kids.find((k) => nodes[k].label[0] === rest[0]);
    if (kid === undefined) return { nodes: path, partial: null, ok: false, consumed: i };
    const lab = nodes[kid].label;
    let j = 0;
    while (j < lab.length && j < rest.length && lab[j] === rest[j]) j++;
    if (j === lab.length) {
      path.push(kid);
      cur = kid;
      i += j;
    } else if (j === rest.length) {
      return { nodes: path, partial: { node: kid, used: j }, ok: true, consumed: q.length };
    } else {
      return { nodes: path, partial: { node: kid, used: j }, ok: false, consumed: i + j };
    }
  }
  return { nodes: path, partial: null, ok: true, consumed: q.length };
}

/* ------------------------------------------------------------------ */
/* KMP: función de prefijos y animación de la búsqueda                  */
/* ------------------------------------------------------------------ */

export function prefixFunction(p: string): number[] {
  const pi = new Array<number>(p.length).fill(0);
  let k = 0;
  for (let i = 1; i < p.length; i++) {
    while (k > 0 && p[i] !== p[k]) k = pi[k - 1];
    if (p[i] === p[k]) k++;
    pi[i] = k;
  }
  return pi;
}

export interface KmpFrame {
  /** posición del texto comparada */
  i: number;
  /** caracteres del patrón ya emparejados antes de esta comparación */
  k: number;
  /** resultado de la comparación T[i] contra P[k] (null en el fotograma final) */
  eq: boolean | null;
  /** ocurrencia completa detectada en este fotograma */
  found: boolean;
  /** valor de k tras este fotograma (la nueva longitud de borde, o k + 1) */
  next: number;
  /** comparaciones acumuladas incluida esta */
  cmp: number;
  /** inicios de las ocurrencias halladas hasta ahora */
  occ: number[];
  /** en el modo π: valores de π ya conocidos */
  pi: number[];
}

/** Búsqueda de p en t con KMP, un fotograma por comparación de caracteres. */
export function kmpFrames(t: string, p: string): KmpFrame[] {
  const m = p.length;
  const n = t.length;
  const pi = prefixFunction(p);
  const frames: KmpFrame[] = [];
  const occ: number[] = [];
  let k = 0;
  let cmp = 0;
  let i = 0;
  while (i < n && m > 0) {
    cmp++;
    const eq = t[i] === p[k];
    if (eq) {
      const found = k + 1 === m;
      if (found) occ.push(i - m + 1);
      const next = found ? pi[m - 1] : k + 1;
      frames.push({ i, k, eq, found, next, cmp, occ: [...occ], pi });
      k = next;
      i++;
    } else {
      const next = k > 0 ? pi[k - 1] : 0;
      frames.push({ i, k, eq, found: false, next, cmp, occ: [...occ], pi });
      if (k > 0) k = next;
      else i++;
    }
  }
  frames.push({ i: n, k, eq: null, found: false, next: k, cmp, occ: [...occ], pi });
  return frames;
}

/** Cálculo de π como KMP del patrón sobre sí mismo (texto = p[1..]); un fotograma por comparación. */
export function piFrames(p: string): KmpFrame[] {
  const m = p.length;
  const pi = new Array<number>(m).fill(0);
  const frames: KmpFrame[] = [];
  let k = 0;
  let cmp = 0;
  let i = 1;
  const known = (upTo: number) => pi.slice(0, upTo);
  while (i < m) {
    cmp++;
    const eq = p[i] === p[k];
    if (eq) {
      const nextK = k + 1;
      pi[i] = nextK;
      frames.push({ i, k, eq, found: false, next: nextK, cmp, occ: [], pi: known(i + 1) });
      k = nextK;
      i++;
    } else if (k > 0) {
      const nextK = pi[k - 1];
      frames.push({ i, k, eq, found: false, next: nextK, cmp, occ: [], pi: known(i) });
      k = nextK;
    } else {
      pi[i] = 0;
      frames.push({ i, k, eq, found: false, next: 0, cmp, occ: [], pi: known(i + 1) });
      i++;
    }
  }
  frames.push({ i: m, k, eq: null, found: false, next: k, cmp, occ: [], pi: known(m) });
  return frames;
}

export function naiveComparisons(t: string, p: string): number {
  const n = t.length;
  const m = p.length;
  let c = 0;
  for (let s = 0; s + m <= n; s++) {
    for (let j = 0; j < m; j++) {
      c++;
      if (t[s + j] !== p[j]) break;
    }
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* Rabin-Karp con módulo pequeño (para que las colisiones se vean)      */
/* ------------------------------------------------------------------ */

export const PRIMES_RK = [13, 101, 1009, 10007];

export interface RkWindow {
  start: number;
  hash: number;
  /** el hash de la ventana coincide con el del patrón */
  hit: boolean;
  /** la ventana es realmente igual al patrón */
  real: boolean;
}

export function powMod(b: number, e: number, p: number): number {
  let r = 1 % p;
  let x = b % p;
  let k = e;
  while (k > 0) {
    if (k & 1) r = (r * x) % p;
    x = (x * x) % p;
    k >>= 1;
  }
  return r;
}

/** Códigos 1..σ' de los símbolos distintos de la entrada (inyectivos mientras σ' < p). */
export function symbolCodes(t: string, pat: string): Record<string, number> {
  const out: Record<string, number> = {};
  [...new Set((t + pat).split(''))].sort().forEach((c, i) => {
    out[c] = i + 1;
  });
  return out;
}

export function rkHashes(t: string, pat: string, base: number, p: number): { hp: number; wins: RkWindow[]; top: number; codes: Record<string, number>; injective: boolean } {
  const m = pat.length;
  const n = t.length;
  const codes = symbolCodes(t, pat);
  const injective = Object.keys(codes).length < p;
  const code = (c: string) => codes[c] % p;
  let hp = 0;
  for (let i = 0; i < m; i++) hp = (hp * base + code(pat[i])) % p;
  const top = powMod(base, Math.max(0, m - 1), p);
  const wins: RkWindow[] = [];
  if (m === 0 || m > n) return { hp, wins, top, codes, injective };
  let h = 0;
  for (let i = 0; i < m; i++) h = (h * base + code(t[i])) % p;
  for (let s = 0; s + m <= n; s++) {
    wins.push({ start: s, hash: h, hit: h === hp, real: t.startsWith(pat, s) });
    if (s + m < n) h = (((h - code(t[s]) * top) % p + p) * base + code(t[s + m])) % p;
  }
  return { hp, wins, top, codes, injective };
}

/**
 * Media exacta de falsos positivos con la base uniforme en {0, ..., p - 1}: se recorren todas las bases.
 * Es la esperanza del teorema, no una estimación por muestreo (enteros pequeños: servidor y navegador coinciden).
 */
export function rkMeanFalse(t: string, pat: string, p: number): number {
  const m = pat.length;
  const n = t.length;
  if (m === 0 || m > n) return 0;
  const codes = symbolCodes(t, pat);
  const ct = [...t].map((c) => codes[c] % p);
  const cp = [...pat].map((c) => codes[c] % p);
  const real: boolean[] = [];
  for (let s = 0; s + m <= n; s++) real.push(t.startsWith(pat, s));
  let tot = 0;
  for (let b = 0; b < p; b++) {
    let hp = 0;
    let h = 0;
    for (let i = 0; i < m; i++) {
      hp = (hp * b + cp[i]) % p;
      h = (h * b + ct[i]) % p;
    }
    const top = powMod(b, m - 1, p);
    for (let s = 0; s + m <= n; s++) {
      if (h === hp && !real[s]) tot++;
      if (s + m < n) h = (((h - ct[s] * top) % p + p) * b + ct[s + m]) % p;
    }
  }
  return tot / p;
}

/* ------------------------------------------------------------------ */
/* Aho-Corasick                                                         */
/* ------------------------------------------------------------------ */

export interface ACNode {
  id: number;
  parent: number;
  ch: string;
  depth: number;
  kids: Record<string, number>;
  fail: number;
  /** enlace de salida: primer nodo terminal en la cadena de fallos (o -1) */
  out: number;
  /** índices de los patrones que terminan exactamente aquí */
  pats: number[];
  str: string;
}

export interface ACBuild {
  nodes: ACNode[];
  patterns: string[];
  /** orden BFS en el que se calculan los enlaces */
  order: number[];
  /** para cada nodo, los nodos visitados al buscar su enlace de fallo */
  chains: number[][];
}

export function cleanPatterns(src: string, maxPats = 8, maxLen = 14): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of src.split(/[\s,;]+/)) {
    const w = raw.slice(0, maxLen);
    if (w && !seen.has(w)) {
      seen.add(w);
      out.push(w);
    }
    if (out.length >= maxPats) break;
  }
  return out;
}

export function buildAC(patterns: string[]): ACBuild {
  const nodes: ACNode[] = [{ id: 0, parent: -1, ch: '', depth: 0, kids: {}, fail: 0, out: -1, pats: [], str: '' }];
  patterns.forEach((pat, pi) => {
    let cur = 0;
    for (const c of pat) {
      let nx = nodes[cur].kids[c];
      if (nx === undefined) {
        nx = nodes.length;
        nodes.push({ id: nx, parent: cur, ch: c, depth: nodes[cur].depth + 1, kids: {}, fail: 0, out: -1, pats: [], str: nodes[cur].str + c });
        nodes[cur].kids[c] = nx;
      }
      cur = nx;
    }
    nodes[cur].pats.push(pi);
  });
  const order: number[] = [];
  const chains: number[][] = nodes.map(() => []);
  const queue: number[] = [];
  for (const c of Object.keys(nodes[0].kids).sort()) {
    const v = nodes[0].kids[c];
    nodes[v].fail = 0;
    queue.push(v);
  }
  let head = 0;
  while (head < queue.length) {
    const u = queue[head++];
    order.push(u);
    for (const c of Object.keys(nodes[u].kids).sort()) {
      const v = nodes[u].kids[c];
      let f = nodes[u].fail;
      if (u === 0) f = 0;
      const chain: number[] = [];
      if (u !== 0) {
        chain.push(f);
        while (f !== 0 && nodes[f].kids[c] === undefined) {
          f = nodes[f].fail;
          chain.push(f);
        }
        nodes[v].fail = nodes[f].kids[c] !== undefined && nodes[f].kids[c] !== v ? nodes[f].kids[c] : 0;
      } else {
        nodes[v].fail = 0;
      }
      chains[v] = chain;
      queue.push(v);
    }
    // el enlace de salida del propio u se calcula cuando u sale de la cola (su fallo es menos profundo y ya está listo)
    const fu = nodes[u].fail;
    nodes[u].out = nodes[fu].pats.length > 0 ? fu : nodes[fu].out;
  }
  return { nodes, patterns, order, chains };
}

export interface ScanFrame {
  /** índice del carácter procesado (-1 en el fotograma inicial) */
  pos: number;
  ch: string;
  /** estados recorridos: el anterior, los saltos de fallo y el nuevo */
  trail: number[];
  state: number;
  hits: { p: number; start: number }[];
  /** saltos de fallo acumulados */
  hops: number;
}

export function scanAC(b: ACBuild, text: string): ScanFrame[] {
  const { nodes, patterns } = b;
  const frames: ScanFrame[] = [{ pos: -1, ch: '', trail: [0], state: 0, hits: [], hops: 0 }];
  let s = 0;
  let hops = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const trail = [s];
    while (s !== 0 && nodes[s].kids[c] === undefined) {
      s = nodes[s].fail;
      trail.push(s);
      hops++;
    }
    if (nodes[s].kids[c] !== undefined) {
      s = nodes[s].kids[c];
      trail.push(s);
    }
    const hits: { p: number; start: number }[] = [];
    let v = nodes[s].pats.length > 0 ? s : nodes[s].out;
    while (v > 0) {
      for (const p of nodes[v].pats) hits.push({ p, start: i - patterns[p].length + 1 });
      v = nodes[v].out;
    }
    frames.push({ pos: i, ch: c, trail, state: s, hits, hops });
  }
  return frames;
}

/* ------------------------------------------------------------------ */
/* Expresiones regulares: sintaxis, NFA de Thompson, retroceso y simulación */
/* ------------------------------------------------------------------ */

export type Re =
  | { t: 'empty' }
  | { t: 'lit'; c: string }
  | { t: 'any' }
  | { t: 'cls'; set: string; neg: boolean }
  | { t: 'cat'; a: Re; b: Re }
  | { t: 'alt'; a: Re; b: Re }
  | { t: 'star' | 'plus' | 'opt'; a: Re };

const DIGITS = '0123456789';
const WORD = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_';

export function parseRegex(src: string): { ast: Re | null; error: string | null } {
  let i = 0;
  const fail = (msg: string): never => {
    throw new Error(msg);
  };
  const atom = (): Re => {
    const c = src[i];
    if (c === '(') {
      i++;
      if (src[i] === '?' && src[i + 1] === ':') i += 2;
      const r = alt();
      if (src[i] !== ')') fail('falta cerrar un paréntesis');
      i++;
      return r;
    }
    if (c === '.') {
      i++;
      return { t: 'any' };
    }
    if (c === '[') {
      i++;
      let neg = false;
      if (src[i] === '^') {
        neg = true;
        i++;
      }
      let set = '';
      while (i < src.length && src[i] !== ']') {
        if (src[i + 1] === '-' && src[i + 2] !== undefined && src[i + 2] !== ']') {
          for (let x = src.charCodeAt(i); x <= src.charCodeAt(i + 2); x++) set += String.fromCharCode(x);
          i += 3;
        } else {
          set += src[i++];
        }
      }
      if (src[i] !== ']') fail('falta cerrar un corchete');
      i++;
      return { t: 'cls', set, neg };
    }
    if (c === '\\') {
      const d = src[i + 1];
      if (d === undefined) fail('barra invertida al final');
      i += 2;
      if (d === 'd') return { t: 'cls', set: DIGITS, neg: false };
      if (d === 'w') return { t: 'cls', set: WORD, neg: false };
      return { t: 'lit', c: d };
    }
    if (c === '*' || c === '+' || c === '?') fail(`el cuantificador ${c} no tiene nada que repetir`);
    i++;
    return { t: 'lit', c };
  };
  const rep = (): Re => {
    let r = atom();
    while (src[i] === '*' || src[i] === '+' || src[i] === '?') {
      const q = src[i++];
      r = { t: q === '*' ? 'star' : q === '+' ? 'plus' : 'opt', a: r };
    }
    return r;
  };
  const cat = (): Re => {
    let r: Re = { t: 'empty' };
    let first = true;
    while (i < src.length && src[i] !== '|' && src[i] !== ')') {
      const x = rep();
      r = first ? x : { t: 'cat', a: r, b: x };
      first = false;
    }
    return r;
  };
  const alt = (): Re => {
    let r = cat();
    while (src[i] === '|') {
      i++;
      r = { t: 'alt', a: r, b: cat() };
    }
    return r;
  };
  try {
    const ast = alt();
    if (i < src.length) fail('paréntesis de cierre sin abrir');
    return { ast, error: null };
  } catch (e) {
    return { ast: null, error: (e as Error).message };
  }
}

export interface NState {
  id: number;
  kind: 'char' | 'split' | 'match';
  /** texto que se muestra: el símbolo o la clase */
  label: string;
  any: boolean;
  set: string;
  neg: boolean;
  out: number;
  out2: number;
  /** estado de bifurcación de un bucle (* o +): su rama `out` entra en el cuerpo */
  loop: boolean;
}

export interface NFA {
  states: NState[];
  start: number;
}

export function buildNFA(ast: Re): NFA {
  const states: NState[] = [];
  const mk = (kind: NState['kind'], label = '', any = false, set = '', neg = false, out = -1, out2 = -1, loop = false): number => {
    const id = states.length;
    states.push({ id, kind, label, any, set, neg, out, out2, loop });
    return id;
  };
  const matchId = mk('match', '✓');
  const build = (r: Re, next: number): number => {
    switch (r.t) {
      case 'empty':
        return next;
      case 'lit':
        return mk('char', r.c, false, r.c, false, next);
      case 'any':
        return mk('char', '.', true, '', false, next);
      case 'cls':
        return mk('char', `[${r.neg ? '^' : ''}${r.set.length > 6 ? r.set.slice(0, 3) + '…' : r.set}]`, false, r.set, r.neg, next);
      case 'cat':
        return build(r.a, build(r.b, next));
      case 'alt': {
        const a = build(r.a, next);
        const b = build(r.b, next);
        return mk('split', 'ε', false, '', false, a, b);
      }
      case 'opt': {
        const a = build(r.a, next);
        return mk('split', 'ε', false, '', false, a, next);
      }
      case 'star': {
        const s = mk('split', 'ε', false, '', false, -1, next, true);
        states[s].out = build(r.a, s);
        return s;
      }
      case 'plus': {
        const s = mk('split', 'ε', false, '', false, -1, next, true);
        const body = build(r.a, s);
        states[s].out = body;
        return body;
      }
    }
  };
  const start = build(ast, matchId);
  return { states, start };
}

export const stepMatches = (s: NState, c: string) => s.any || (s.set.includes(c) !== s.neg);

export interface BtTree {
  parent: number[];
  /** caracteres consumidos al llegar al nodo */
  pos: number[];
  kind: ('root' | 'ok' | 'fail' | 'match')[];
  truncated: boolean;
}

export interface BtResult {
  steps: number;
  matched: boolean;
  capped: boolean;
  tree: BtTree | null;
}

/**
 * Motor con retroceso sobre el NFA (coincidencia completa de la entrada). Un paso es una visita a un par (estado, posición).
 * Si treeCap > 0 se registra el árbol de intentos (solo los nodos que consumen carácter, los fallos y la aceptación).
 */
export function backtrack(nfa: NFA, input: string, cap: number, treeCap = 0): BtResult {
  const n = input.length;
  const st = nfa.states;
  let steps = 0;
  let capped = false;
  const onStack = new Int32Array(st.length).fill(-1);
  const tree: BtTree | null = treeCap > 0 ? { parent: [-1], pos: [0], kind: ['root'], truncated: false } : null;
  const add = (parent: number, pos: number, kind: 'ok' | 'fail' | 'match'): number => {
    if (!tree) return -1;
    if (tree.parent.length >= treeCap) {
      tree.truncated = true;
      return -1;
    }
    tree.parent.push(parent);
    tree.pos.push(pos);
    tree.kind.push(kind);
    return tree.parent.length - 1;
  };
  const dfs = (s: number, pos: number, par: number): boolean => {
    if (capped) return false;
    if (++steps > cap) {
      capped = true;
      return false;
    }
    const q = st[s];
    if (q.kind === 'match') {
      if (pos === n) {
        add(par, pos, 'match');
        return true;
      }
      add(par, pos, 'fail');
      return false;
    }
    if (q.kind === 'char') {
      if (pos < n && stepMatches(q, input[pos])) {
        const id = add(par, pos + 1, 'ok');
        return dfs(q.out, pos + 1, tree && id < 0 ? par : id);
      }
      add(par, pos, 'fail');
      return false;
    }
    if (!q.loop) return dfs(q.out, pos, par) || dfs(q.out2, pos, par);
    // bucle: una iteración que vuelve a la bifurcación sin consumir nada se rechaza (como hacen los motores reales)
    const prev = onStack[s];
    if (prev === pos) return false;
    onStack[s] = pos;
    const r = dfs(q.out, pos, par);
    onStack[s] = prev;
    return r || dfs(q.out2, pos, par);
  };
  const matched = dfs(nfa.start, 0, 0);
  return { steps: Math.min(steps, cap), matched, capped, tree };
}

export interface NfaRun {
  /** estados de carácter y de aceptación activos tras consumir i caracteres, para i = 0..n */
  sets: number[][];
  /** trabajo total: suma de los tamaños de los conjuntos que se examinan */
  ops: number;
  accepted: boolean;
}

export function simulateNFA(nfa: NFA, input: string): NfaRun {
  const st = nfa.states;
  const closure = (seeds: number[]): number[] => {
    const seen = new Uint8Array(st.length);
    const out: number[] = [];
    const stack = [...seeds].reverse();
    while (stack.length) {
      const s = stack.pop() as number;
      if (seen[s]) continue;
      seen[s] = 1;
      if (st[s].kind === 'split') stack.push(st[s].out2, st[s].out);
      else out.push(s);
    }
    return out.sort((a, b) => a - b);
  };
  let cur = closure([nfa.start]);
  const sets = [cur];
  let ops = 0;
  for (let i = 0; i < input.length; i++) {
    ops += cur.length;
    const nxt: number[] = [];
    for (const s of cur) if (st[s].kind === 'char' && stepMatches(st[s], input[i])) nxt.push(st[s].out);
    cur = closure(nxt);
    sets.push(cur);
  }
  ops += cur.length;
  const matchId = st.findIndex((s) => s.kind === 'match');
  return { sets, ops, accepted: cur.includes(matchId) };
}

/** Coste de ambos motores para n = 0..N con la entrada base repetida n veces más un sufijo. */
export function costCurve(nfa: NFA, unit: string, suffix: string, N: number, cap: number) {
  const bt: { n: number; steps: number; capped: boolean }[] = [];
  const sim: { n: number; ops: number }[] = [];
  for (let n = 1; n <= N; n++) {
    const inp = unit.repeat(n) + suffix;
    const r = backtrack(nfa, inp, cap);
    bt.push({ n, steps: r.steps, capped: r.capped });
    sim.push({ n, ops: simulateNFA(nfa, inp).ops });
  }
  return { bt, sim };
}
