/*
  Utilidades de m01-l20 (autómatas finitos y lenguajes regulares).
  - Geometría de diagramas de estados en SVG (aristas rectas o curvas, bucles, puntas de flecha).
  - Autómatas sobre {0, 1} con transiciones ε: clausura, simulación por conjuntos, determinismo.
  - Lenguajes objetivo como DFA y búsqueda de la cadena más corta en la que dos autómatas discrepan.
  - Construcción de subconjuntos paso a paso.
  - Algoritmo de llenado de tabla (pares distinguibles) por rondas.
  - Un motor de expresiones regulares con dos ejecutores: retroceso (como re de Python) y simulación del NFA de
    Thompson, ambos contando operaciones.
*/

export type Pt = [number, number];
export const r2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Geometría                                                           */
/* ------------------------------------------------------------------ */

/** Arista de p a q que empieza y acaba a distancias r0 y r1 de los centros; bend > 0 la curva a la izquierda. */
export function edgeGeom(p: Pt, q: Pt, r0: number, r1: number, bend = 0): { d: string; tip: Pt; dir: Pt; mid: Pt; normal: Pt } {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L;
  const uy = dy / L;
  const normal: Pt = [uy, -ux];
  if (!bend) {
    const s: Pt = [p[0] + ux * r0, p[1] + uy * r0];
    const e: Pt = [q[0] - ux * r1, q[1] - uy * r1];
    return { d: `M${r2(s[0])},${r2(s[1])} L${r2(e[0])},${r2(e[1])}`, tip: [r2(e[0]), r2(e[1])], dir: [ux, uy], mid: [r2((s[0] + e[0]) / 2), r2((s[1] + e[1]) / 2)], normal };
  }
  const mx = (p[0] + q[0]) / 2 + uy * bend;
  const my = (p[1] + q[1]) / 2 - ux * bend;
  const a = [mx - p[0], my - p[1]];
  const an = Math.hypot(a[0], a[1]) || 1;
  const b = [q[0] - mx, q[1] - my];
  const bn = Math.hypot(b[0], b[1]) || 1;
  const s: Pt = [p[0] + (a[0] / an) * r0, p[1] + (a[1] / an) * r0];
  const e: Pt = [q[0] - (b[0] / bn) * r1, q[1] - (b[1] / bn) * r1];
  const mid: Pt = [r2(0.25 * s[0] + 0.5 * mx + 0.25 * e[0]), r2(0.25 * s[1] + 0.5 * my + 0.25 * e[1])];
  return { d: `M${r2(s[0])},${r2(s[1])} Q${r2(mx)},${r2(my)} ${r2(e[0])},${r2(e[1])}`, tip: [r2(e[0]), r2(e[1])], dir: [b[0] / bn, b[1] / bn], mid, normal };
}

/** Bucle sobre el estado en p, orientado hacia el ángulo ang (radianes, 0 = derecha, −π/2 = arriba). */
export function loopGeom(p: Pt, r: number, ang = -Math.PI / 2): { d: string; tip: Pt; dir: Pt; label: Pt } {
  const spread = 0.55;
  const a0 = ang - spread;
  const a1 = ang + spread;
  const s: Pt = [p[0] + r * Math.cos(a0), p[1] + r * Math.sin(a0)];
  const e: Pt = [p[0] + r * Math.cos(a1), p[1] + r * Math.sin(a1)];
  const k = r * 2.6;
  const c1: Pt = [p[0] + k * Math.cos(a0 - 0.25), p[1] + k * Math.sin(a0 - 0.25)];
  const c2: Pt = [p[0] + k * Math.cos(a1 + 0.25), p[1] + k * Math.sin(a1 + 0.25)];
  const dx = e[0] - c2[0];
  const dy = e[1] - c2[1];
  const L = Math.hypot(dx, dy) || 1;
  const label: Pt = [r2(p[0] + r * 2.35 * Math.cos(ang)), r2(p[1] + r * 2.35 * Math.sin(ang))];
  return {
    d: `M${r2(s[0])},${r2(s[1])} C${r2(c1[0])},${r2(c1[1])} ${r2(c2[0])},${r2(c2[1])} ${r2(e[0])},${r2(e[1])}`,
    tip: [r2(e[0]), r2(e[1])],
    dir: [dx / L, dy / L],
    label,
  };
}

/** Puntos de una punta de flecha en tip con dirección dir. */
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

/** Ángulo del bucle de un estado: hacia fuera del centroide del diagrama (o hacia arriba si está en el centro). */
export function loopAngle(p: Pt, center: Pt): number {
  const dx = p[0] - center[0];
  const dy = p[1] - center[1];
  if (Math.hypot(dx, dy) < 25) return -Math.PI / 2;
  // se redondea a múltiplos de 45° para que los bucles queden ordenados
  const a = Math.atan2(dy, dx);
  return Math.round(a / (Math.PI / 4)) * (Math.PI / 4);
}

/* ------------------------------------------------------------------ */
/* Autómatas con ε sobre {0, 1}                                         */
/* ------------------------------------------------------------------ */

export type Sym = '0' | '1' | 'ε';
export interface Edge {
  from: number;
  to: number;
  sym: Sym;
}
export interface Auto {
  pos: Pt[];
  start: number;
  accept: boolean[];
  edges: Edge[];
  names?: string[];
}

export const qname = (a: { names?: string[] }, i: number) => a.names?.[i] ?? `q${i}`;

/** Conjuntos de estados como máscaras de bits (hasta 30 estados). */
export const bitsOf = (mask: number): number[] => {
  const out: number[] = [];
  for (let i = 0; mask >> i; i++) if ((mask >> i) & 1) out.push(i);
  return out;
};

export function eclose(a: Auto, mask: number): number {
  let m = mask;
  const stack = bitsOf(mask);
  while (stack.length) {
    const q = stack.pop()!;
    for (const e of a.edges)
      if (e.from === q && e.sym === 'ε' && !((m >> e.to) & 1)) {
        m |= 1 << e.to;
        stack.push(e.to);
      }
  }
  return m;
}

/** Estados alcanzables desde mask leyendo sym (sin clausura). */
export function move(a: Auto, mask: number, sym: '0' | '1'): number {
  let m = 0;
  for (const e of a.edges) if (e.sym === sym && (mask >> e.from) & 1) m |= 1 << e.to;
  return m;
}

/** Conjuntos activos tras cada prefijo de w (índice 0: antes de leer nada), con clausura ε. */
export function runAuto(a: Auto, w: string): number[] {
  if (a.start < 0 || a.start >= a.pos.length) return Array(w.length + 1).fill(0);
  const out = [eclose(a, 1 << a.start)];
  for (const c of w) out.push(eclose(a, move(a, out[out.length - 1], c as '0' | '1')));
  return out;
}

export const accepts = (a: Auto, mask: number) => a.accept.some((f, i) => f && (mask >> i) & 1);

/** ¿Es un DFA? Sin ε y como mucho una transición por (estado, símbolo). Devuelve también si es completo. */
export function determinism(a: Auto): { det: boolean; complete: boolean; issues: string[] } {
  const issues: string[] = [];
  let complete = true;
  if (a.edges.some((e) => e.sym === 'ε')) issues.push('tiene transiciones ε');
  for (let q = 0; q < a.pos.length; q++)
    for (const s of ['0', '1'] as const) {
      const k = a.edges.filter((e) => e.from === q && e.sym === s).length;
      if (k > 1) issues.push(`${qname(a, q)} tiene ${k} transiciones con ${s}`);
      if (k === 0) complete = false;
    }
  return { det: issues.length === 0, complete, issues };
}

/* ------------------------------------------------------------------ */
/* Lenguajes objetivo (DFA completos)                                  */
/* ------------------------------------------------------------------ */

export interface DFA {
  n: number;
  delta: number[][]; // delta[q][b], b ∈ {0, 1}
  start: number;
  accept: boolean[];
  names?: string[];
}

export function dfaAccepts(d: DFA, w: string): boolean {
  let q = d.start;
  for (const c of w) q = d.delta[q][c === '1' ? 1 : 0];
  return d.accept[q];
}

const modDFA = (m: number): DFA => ({
  n: m,
  delta: Array.from({ length: m }, (_, r) => [(2 * r) % m, (2 * r + 1) % m]),
  start: 0,
  accept: Array.from({ length: m }, (_, r) => r === 0),
});

/** DFA que recuerda los últimos k símbolos (estado = esos bits); acepta si el k-ésimo desde el final es 1. */
const nthFromEndDFA = (k: number): DFA => {
  const n = 1 << k;
  return {
    n,
    delta: Array.from({ length: n }, (_, s) => [(s << 1) & (n - 1), ((s << 1) | 1) & (n - 1)]),
    start: 0,
    accept: Array.from({ length: n }, (_, s) => ((s >> (k - 1)) & 1) === 1),
  };
};

export type TargetKey = 'contiene101' | 'mod3' | 'termina01' | 'tercero' | 'par0oMod3' | 'igual0110' | 'ninguno';
export const TARGETS: Record<TargetKey, { label: string; tex: string; dfa: DFA | null }> = {
  contiene101: {
    label: 'Contiene 101',
    tex: String.raw`\{w : w \text{ contiene } 101\}`,
    dfa: { n: 4, delta: [[0, 1], [2, 1], [0, 3], [3, 3]], start: 0, accept: [false, false, false, true] },
  },
  mod3: { label: 'Múltiplos de 3 en binario', tex: String.raw`\{w : \operatorname{val}(w) \equiv 0 \pmod 3\}`, dfa: modDFA(3) },
  termina01: {
    label: 'Termina en 01',
    tex: String.raw`\{w : w \text{ termina en } 01\}`,
    dfa: { n: 3, delta: [[1, 0], [1, 2], [1, 0]], start: 0, accept: [false, false, true] },
  },
  tercero: { label: 'El 3.º desde el final es 1', tex: String.raw`\{w : w = u1v,\ \abs{v} = 2\}`, dfa: nthFromEndDFA(3) },
  par0oMod3: {
    label: 'Ceros pares o unos múltiplo de 3',
    tex: String.raw`\{w : \#_0(w) \text{ par o } \#_1(w) \equiv 0 \pmod 3\}`,
    // estado = (ceros mod 2) * 3 + (unos mod 3)
    dfa: {
      n: 6,
      delta: Array.from({ length: 6 }, (_, s) => {
        const z = Math.floor(s / 3);
        const o = s % 3;
        return [((z + 1) % 2) * 3 + o, z * 3 + ((o + 1) % 3)];
      }),
      start: 0,
      accept: Array.from({ length: 6 }, (_, s) => Math.floor(s / 3) === 0 || s % 3 === 0),
    },
  },
  igual0110: {
    label: 'Tantos 01 como 10',
    tex: String.raw`\{w : \#_{01}(w) = \#_{10}(w)\}`,
    // 0: ε; 1: empieza y acaba en 0; 2: empieza en 0 y acaba en 1; 3: empieza y acaba en 1; 4: empieza en 1 y acaba en 0
    dfa: { n: 5, delta: [[1, 3], [1, 2], [1, 2], [4, 3], [4, 3]], start: 0, accept: [true, true, false, true, false] },
  },
  ninguno: { label: 'Sin lenguaje objetivo', tex: '', dfa: null },
};

/**
 * Cadena más corta (y, entre las más cortas, la primera en orden lexicográfico) en la que el autómata a y el DFA t
 * discrepan, o null si reconocen el mismo lenguaje. BFS sobre el producto (conjunto activo de a, estado de t): el
 * producto es finito, así que la respuesta «equivalentes» es una demostración, no un muestreo.
 */
export function disagreement(a: Auto, t: DFA): { w: string; autoAccepts: boolean; explored: number } | null | { error: string } {
  if (a.start < 0 || a.start >= a.pos.length) return { error: 'Marca un estado inicial.' };
  const start: [number, number] = [eclose(a, 1 << a.start), t.start];
  const key = (s: [number, number]) => s[0] * 64 + s[1];
  const seen = new Map<number, string>([[key(start), '']]);
  const queue: [number, number][] = [start];
  for (let h = 0; h < queue.length; h++) {
    const [m, q] = queue[h];
    const w = seen.get(key(queue[h]))!;
    const aa = accepts(a, m);
    if (aa !== t.accept[q]) return { w, autoAccepts: aa, explored: seen.size };
    for (const b of ['0', '1'] as const) {
      const nx: [number, number] = [eclose(a, move(a, m, b)), t.delta[q][b === '1' ? 1 : 0]];
      const k = key(nx);
      if (!seen.has(k)) {
        seen.set(k, w + b);
        queue.push(nx);
      }
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Construcción de subconjuntos                                         */
/* ------------------------------------------------------------------ */

export interface SubsetStep {
  /** subconjuntos descubiertos hasta este paso (en orden BFS) */
  found: number[];
  /** índice del subconjunto procesado en este paso (−1 en el paso inicial) */
  current: number;
  /** sucesores del procesado con 0 y con 1 */
  succ: [number, number] | null;
  /** cuáles de los sucesores son nuevos */
  fresh: [boolean, boolean];
  /** filas de la tabla del DFA completadas: [S, δ(S,0), δ(S,1)] */
  rows: [number, number, number][];
}

export function subsetSteps(a: Auto): SubsetStep[] {
  const s0 = eclose(a, 1 << a.start);
  const found = [s0];
  const rows: [number, number, number][] = [];
  const steps: SubsetStep[] = [{ found: [s0], current: -1, succ: null, fresh: [false, false], rows: [] }];
  for (let h = 0; h < found.length; h++) {
    const S = found[h];
    const t0 = eclose(a, move(a, S, '0'));
    const t1 = eclose(a, move(a, S, '1'));
    const f0 = !found.includes(t0);
    if (f0) found.push(t0);
    const f1 = !found.includes(t1);
    if (f1) found.push(t1);
    rows.push([S, t0, t1]);
    steps.push({ found: [...found], current: h, succ: [t0, t1], fresh: [f0, f1], rows: [...rows] });
  }
  return steps;
}

/** NFA de «el n-ésimo símbolo desde el final es 1»: q0 con bucle, q0 -1→ q1 -0,1→ … → qn. */
export function nthFromEndNFA(n: number, W: number, y: number): Auto {
  const pos: Pt[] = Array.from({ length: n + 1 }, (_, i) => [r2(78 + (i * (W - 118)) / n), y]);
  const edges: Edge[] = [
    { from: 0, to: 0, sym: '0' },
    { from: 0, to: 0, sym: '1' },
    { from: 0, to: 1, sym: '1' },
  ];
  for (let i = 1; i < n; i++) {
    edges.push({ from: i, to: i + 1, sym: '0' });
    edges.push({ from: i, to: i + 1, sym: '1' });
  }
  return { pos, start: 0, accept: Array.from({ length: n + 1 }, (_, i) => i === n), edges };
}

/* ------------------------------------------------------------------ */
/* Llenado de tabla                                                     */
/* ------------------------------------------------------------------ */

export interface FillResult {
  /** mark[i][j] (j < i): ronda en que se marca el par, o −1 si nunca */
  round: number[][];
  /** sufijo que distingue el par (o '' si no se marca) */
  suffix: string[][];
  rounds: number;
  /** clase de equivalencia de cada estado (representante = menor índice) */
  cls: number[];
}

export function tableFill(d: DFA): FillResult {
  const n = d.n;
  const round = Array.from({ length: n }, () => Array(n).fill(-1) as number[]);
  const suffix = Array.from({ length: n }, () => Array(n).fill('') as string[]);
  const get = (i: number, j: number) => (i > j ? round[i][j] : round[j][i]);
  const getS = (i: number, j: number) => (i > j ? suffix[i][j] : suffix[j][i]);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < i; j++)
      if (d.accept[i] !== d.accept[j]) {
        round[i][j] = 0;
        suffix[i][j] = 'ε';
      }
  let r = 0;
  for (;;) {
    r++;
    const marks: [number, number, string][] = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) {
        if (round[i][j] >= 0) continue;
        for (const b of [0, 1]) {
          const p = d.delta[i][b];
          const q = d.delta[j][b];
          if (p === q) continue;
          const rr = get(p, q);
          if (rr >= 0 && rr < r) {
            const s = getS(p, q);
            marks.push([i, j, String(b) + (s === 'ε' ? '' : s)]);
            break;
          }
        }
      }
    if (!marks.length) break;
    for (const [i, j, s] of marks) {
      round[i][j] = r;
      suffix[i][j] = s;
    }
  }
  const cls = Array.from({ length: n }, (_, i) => {
    for (let j = 0; j < i; j++) if (round[i][j] < 0) return j;
    return i;
  });
  // el representante debe ser el menor de la clase (la relación es de equivalencia, así que basta con el primero)
  return { round, suffix, rounds: r - 1, cls };
}

export function reachable(d: DFA): boolean[] {
  const seen = Array(d.n).fill(false) as boolean[];
  const st = [d.start];
  seen[d.start] = true;
  while (st.length) {
    const q = st.pop()!;
    for (const t of d.delta[q])
      if (!seen[t]) {
        seen[t] = true;
        st.push(t);
      }
  }
  return seen;
}

/* ------------------------------------------------------------------ */
/* Expresiones regulares: parser                                        */
/* ------------------------------------------------------------------ */

export type RNode =
  | { t: 'empty' }
  | { t: 'char'; test: (c: string) => boolean; label: string }
  | { t: 'cat'; a: RNode[] }
  | { t: 'alt'; a: RNode[] }
  | { t: 'rep'; x: RNode; min: number; max: number; poss: boolean }
  | { t: 'group'; x: RNode; idx: number }
  | { t: 'atomic'; x: RNode }
  | { t: 'bol' }
  | { t: 'eol' }
  | { t: 'backref'; k: number };

const isWord = (c: string) => /[A-Za-z0-9_]/.test(c);
const isDigit = (c: string) => c >= '0' && c <= '9';
const isSpace = (c: string) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f' || c === '\v';

export class RegexError extends Error {}

export function parseRegex(src: string): { ast: RNode; groups: number } {
  let i = 0;
  let groups = 0;
  const peek = () => src[i];
  const eat = (c?: string) => {
    if (c !== undefined && src[i] !== c) throw new RegexError(`se esperaba «${c}» en la posición ${i + 1}`);
    return src[i++];
  };

  const escapeClass = (c: string): { test: (x: string) => boolean; label: string } => {
    switch (c) {
      case 'd':
        return { test: isDigit, label: '\\d' };
      case 'D':
        return { test: (x) => !isDigit(x), label: '\\D' };
      case 'w':
        return { test: isWord, label: '\\w' };
      case 'W':
        return { test: (x) => !isWord(x), label: '\\W' };
      case 's':
        return { test: isSpace, label: '\\s' };
      case 'S':
        return { test: (x) => !isSpace(x), label: '\\S' };
      case 'n':
        return { test: (x) => x === '\n', label: '\\n' };
      case 't':
        return { test: (x) => x === '\t', label: '\\t' };
      default:
        return { test: (x) => x === c, label: c };
    }
  };

  const parseClass = (): RNode => {
    eat('[');
    let neg = false;
    if (peek() === '^') {
      neg = true;
      i++;
    }
    const parts: ((x: string) => boolean)[] = [];
    let first = true;
    while (i < src.length && (peek() !== ']' || first)) {
      first = false;
      const c = eat();
      if (c === '\\') {
        const e = eat();
        if (e === undefined) throw new RegexError('escape incompleto');
        parts.push(escapeClass(e).test);
        continue;
      }
      if (peek() === '-' && src[i + 1] !== undefined && src[i + 1] !== ']') {
        i++;
        let hi = eat();
        if (hi === '\\') hi = eat();
        const lo = c;
        if (hi < lo) throw new RegexError(`rango inválido ${lo}-${hi}`);
        parts.push((x) => x >= lo && x <= hi);
        continue;
      }
      parts.push((x) => x === c);
    }
    eat(']');
    return { t: 'char', test: (x) => parts.some((p) => p(x)) !== neg, label: '[…]' };
  };

  const parseAtom = (): RNode => {
    const c = peek();
    if (c === '(') {
      i++;
      if (src.startsWith('?:', i)) {
        i += 2;
        const x = parseAlt();
        eat(')');
        return x;
      }
      if (src.startsWith('?>', i)) {
        i += 2;
        const x = parseAlt();
        eat(')');
        return { t: 'atomic', x };
      }
      if (peek() === '?') throw new RegexError('solo se admiten los grupos (…), (?:…) y (?>…)');
      const idx = ++groups;
      const x = parseAlt();
      eat(')');
      return { t: 'group', x, idx };
    }
    if (c === '[') return parseClass();
    if (c === '.') {
      i++;
      return { t: 'char', test: (x) => x !== '\n', label: '.' };
    }
    if (c === '^') {
      i++;
      return { t: 'bol' };
    }
    if (c === '$') {
      i++;
      return { t: 'eol' };
    }
    if (c === '\\') {
      i++;
      const e = eat();
      if (e === undefined) throw new RegexError('escape incompleto al final');
      if (e >= '1' && e <= '9') return { t: 'backref', k: Number(e) };
      const cl = escapeClass(e);
      return { t: 'char', ...cl };
    }
    if (c === ')' ) throw new RegexError(`paréntesis «)» sin abrir en la posición ${i + 1}`);
    if (c === '*' || c === '+' || c === '?' || c === '{') throw new RegexError(`cuantificador «${c}» sin nada que repetir en la posición ${i + 1}`);
    i++;
    return { t: 'char', test: (x) => x === c, label: c };
  };

  const parseQuant = (): RNode => {
    let x = parseAtom();
    for (;;) {
      const c = peek();
      let min = -1;
      let max = -1;
      if (c === '*') [min, max] = [0, Infinity];
      else if (c === '+') [min, max] = [1, Infinity];
      else if (c === '?') [min, max] = [0, 1];
      else if (c === '{') {
        const m = /^\{(\d+)(,(\d*))?\}/.exec(src.slice(i));
        if (!m) throw new RegexError(`llave «{» mal formada en la posición ${i + 1}`);
        min = Number(m[1]);
        max = m[2] === undefined ? min : m[3] === '' ? Infinity : Number(m[3]);
        if (max < min) throw new RegexError('en {m,n} debe ser m ≤ n');
        if (min > 30 || (max !== Infinity && max > 30)) throw new RegexError('las repeticiones {m,n} admiten como mucho 30');
        i += m[0].length - 1;
      } else break;
      i++;
      let poss = false;
      if (peek() === '+') {
        poss = true;
        i++;
      } else if (peek() === '?') throw new RegexError('los cuantificadores perezosos (*?, +?) no están admitidos aquí');
      x = { t: 'rep', x, min, max, poss };
    }
    return x;
  };

  const parseCat = (): RNode => {
    const a: RNode[] = [];
    while (i < src.length && peek() !== '|' && peek() !== ')') a.push(parseQuant());
    if (a.length === 0) return { t: 'empty' };
    return a.length === 1 ? a[0] : { t: 'cat', a };
  };

  function parseAlt(): RNode {
    const a = [parseCat()];
    while (peek() === '|') {
      i++;
      a.push(parseCat());
    }
    return a.length === 1 ? a[0] : { t: 'alt', a };
  }

  const ast = parseAlt();
  if (i < src.length) throw new RegexError(`paréntesis «)» sin abrir en la posición ${i + 1}`);
  return { ast, groups };
}

/* ------------------------------------------------------------------ */
/* Motor de retroceso (semántica de re: alternativas en orden, cuantificadores voraces) */
/* ------------------------------------------------------------------ */

class Budget extends Error {}

export interface RunResult {
  matched: boolean | null; // null: presupuesto agotado
  steps: number;
}

export function backtrack(ast: RNode, groups: number, s: string, mode: 'full' | 'search', budget: number): RunResult {
  const n = s.length;
  let steps = 0;
  const caps: ([number, number] | null)[] = Array(groups + 1).fill(null);
  const tick = () => {
    if (++steps > budget) throw new Budget();
  };

  const m = (x: RNode, i: number, k: (j: number) => boolean): boolean => {
    tick();
    switch (x.t) {
      case 'empty':
        return k(i);
      case 'char':
        return i < n && x.test(s[i]) ? k(i + 1) : false;
      case 'bol':
        return i === 0 ? k(i) : false;
      case 'eol':
        return i === n ? k(i) : false;
      case 'cat': {
        const go = (idx: number, j: number): boolean => (idx === x.a.length ? k(j) : m(x.a[idx], j, (jj) => go(idx + 1, jj)));
        return go(0, i);
      }
      case 'alt':
        for (const y of x.a) if (m(y, i, k)) return true;
        return false;
      case 'group':
        return m(x.x, i, (j) => {
          const old = caps[x.idx];
          caps[x.idx] = [i, j];
          if (k(j)) return true;
          caps[x.idx] = old;
          return false;
        });
      case 'atomic': {
        let end = -1;
        m(x.x, i, (j) => {
          end = j;
          return true;
        });
        return end >= 0 ? k(end) : false;
      }
      case 'backref': {
        const c = caps[x.k];
        if (!c) return false;
        const sub = s.slice(c[0], c[1]);
        return s.startsWith(sub, i) ? k(i + sub.length) : false;
      }
      case 'rep': {
        if (x.poss) {
          // posesivo: la repetición voraz se fija y no se vuelve a abrir
          let end = -1;
          rep(x, i, 0, (j) => {
            end = j;
            return true;
          });
          return end >= 0 ? k(end) : false;
        }
        return rep(x, i, 0, k);
      }
    }
  };

  // voraz: intenta una copia más antes de conformarse; una copia vacía no cuenta (evita bucles infinitos)
  const rep = (x: Extract<RNode, { t: 'rep' }>, i: number, count: number, k: (j: number) => boolean): boolean => {
    tick();
    if (count < x.max && m(x.x, i, (j) => (j === i && count >= x.min ? false : rep(x, j, count + 1, k)))) return true;
    return count >= x.min ? k(i) : false;
  };

  try {
    if (mode === 'full') return { matched: m(ast, 0, (j) => j === n), steps };
    for (let st = 0; st <= n; st++) {
      caps.fill(null);
      if (m(ast, st, () => true)) return { matched: true, steps };
    }
    return { matched: false, steps };
  } catch (e) {
    if (e instanceof Budget) return { matched: null, steps };
    if (e instanceof RangeError) return { matched: null, steps };
    throw e;
  }
}

/* ------------------------------------------------------------------ */
/* NFA de Thompson y su simulación                                      */
/* ------------------------------------------------------------------ */

type NState = { k: 'char'; test: (c: string) => boolean; out: number } | { k: 'split'; out: number; out2: number } | { k: 'bol' | 'eol' | 'eps'; out: number } | { k: 'match' };

export interface Thompson {
  states: NState[];
  start: number;
}

/** Devuelve el NFA o el motivo por el que la expresión no se puede compilar a autómata. */
export function thompson(ast: RNode, maxStates = 4000): Thompson | { unsupported: string } {
  const states: NState[] = [];
  const add = (s: NState) => {
    states.push(s);
    if (states.length > maxStates) throw new RegexError('el autómata saldría demasiado grande');
    return states.length - 1;
  };
  // fragmento: estado de entrada y lista de «agujeros» (estado, campo) que hay que conectar a la salida
  type Hole = [number, 'out' | 'out2'];
  type Frag = { start: number; holes: Hole[] };
  const patch = (holes: Hole[], to: number) => {
    for (const [s, f] of holes) (states[s] as Record<string, unknown>)[f] = to;
  };
  let unsupported = '';
  const build = (x: RNode): Frag => {
    switch (x.t) {
      case 'empty': {
        const s = add({ k: 'eps', out: -1 });
        return { start: s, holes: [[s, 'out']] };
      }
      case 'char': {
        const s = add({ k: 'char', test: x.test, out: -1 });
        return { start: s, holes: [[s, 'out']] };
      }
      case 'bol':
      case 'eol': {
        const s = add({ k: x.t, out: -1 });
        return { start: s, holes: [[s, 'out']] };
      }
      case 'group':
        return build(x.x);
      case 'atomic':
        unsupported = 'los grupos atómicos y los cuantificadores posesivos cambian el resultado según el orden de exploración; un autómata no tiene orden';
        throw new RegexError(unsupported);
      case 'backref':
        unsupported = 'una retrorreferencia exige recordar una subcadena arbitrariamente larga: el lenguaje deja de ser regular';
        throw new RegexError(unsupported);
      case 'cat': {
        let f = build(x.a[0]);
        for (let j = 1; j < x.a.length; j++) {
          const g = build(x.a[j]);
          patch(f.holes, g.start);
          f = { start: f.start, holes: g.holes };
        }
        return f;
      }
      case 'alt': {
        let f = build(x.a[0]);
        for (let j = 1; j < x.a.length; j++) {
          const g = build(x.a[j]);
          const s = add({ k: 'split', out: f.start, out2: g.start });
          f = { start: s, holes: [...f.holes, ...g.holes] };
        }
        return f;
      }
      case 'rep': {
        if (x.poss) {
          unsupported = 'los grupos atómicos y los cuantificadores posesivos cambian el resultado según el orden de exploración; un autómata no tiene orden';
          throw new RegexError(unsupported);
        }
        // x{min,max}: min copias obligatorias y después opcionales (o una estrella si max = ∞)
        const parts: Frag[] = [];
        for (let c = 0; c < x.min; c++) parts.push(build(x.x));
        if (x.max === Infinity) {
          const body = build(x.x);
          const s = add({ k: 'split', out: body.start, out2: -1 });
          patch(body.holes, s);
          parts.push({ start: s, holes: [[s, 'out2']] });
        } else {
          for (let c = x.min; c < x.max; c++) {
            const body = build(x.x);
            const s = add({ k: 'split', out: body.start, out2: -1 });
            parts.push({ start: s, holes: [...body.holes, [s, 'out2']] });
          }
        }
        if (!parts.length) {
          const s = add({ k: 'eps', out: -1 });
          return { start: s, holes: [[s, 'out']] };
        }
        let f = parts[0];
        for (let j = 1; j < parts.length; j++) {
          patch(f.holes, parts[j].start);
          f = { start: f.start, holes: parts[j].holes };
        }
        return f;
      }
    }
  };
  try {
    const f = build(ast);
    const mt = add({ k: 'match' });
    patch(f.holes, mt);
    return { states, start: f.start };
  } catch (e) {
    if (e instanceof RegexError) return { unsupported: unsupported || e.message };
    throw e;
  }
}

/** Simulación del NFA con un conjunto de estados por posición. Coste O(|s| · |estados|). */
export function nfaRun(nfa: Thompson, s: string, mode: 'full' | 'search'): RunResult & { maxSet: number } {
  const N = nfa.states.length;
  const n = s.length;
  const mark = new Int32Array(N).fill(-1);
  let steps = 0;
  let maxSet = 0;
  let matched = false;
  const addState = (list: number[], st: number, i: number, gen: number) => {
    steps++;
    if (st < 0 || mark[st] === gen) return;
    mark[st] = gen;
    const x = nfa.states[st];
    switch (x.k) {
      case 'split':
        addState(list, x.out, i, gen);
        addState(list, x.out2, i, gen);
        return;
      case 'eps':
        addState(list, x.out, i, gen);
        return;
      case 'bol':
        if (i === 0) addState(list, x.out, i, gen);
        return;
      case 'eol':
        if (i === n) addState(list, x.out, i, gen);
        return;
      default:
        list.push(st);
    }
  };
  let clist: number[] = [];
  addState(clist, nfa.start, 0, 0);
  for (let i = 0; ; i++) {
    maxSet = Math.max(maxSet, clist.length);
    const hasMatch = clist.some((st) => nfa.states[st].k === 'match');
    if (i === n || (mode === 'search' && hasMatch)) {
      matched = hasMatch;
      break;
    }
    const nlist: number[] = [];
    const gen = i + 1;
    for (const st of clist) {
      const x = nfa.states[st];
      steps++;
      if (x.k === 'char' && x.test(s[i])) addState(nlist, x.out, i + 1, gen);
    }
    if (mode === 'search') addState(nlist, nfa.start, i + 1, gen);
    clist = nlist;
  }
  return { matched, steps, maxSet };
}

/** Ajuste de crecimiento: compara un modelo exponencial (log y lineal en n) con uno potencial (log y lineal en log n). */
export function growth(points: [number, number][]): { kind: 'exp' | 'poly'; base: number; degree: number } | null {
  const pts = points.filter((p) => p[1] > 0).slice(-8);
  if (pts.length < 4) return null;
  const fit = (xs: number[], ys: number[]) => {
    const k = xs.length;
    const mx = xs.reduce((a, b) => a + b, 0) / k;
    const my = ys.reduce((a, b) => a + b, 0) / k;
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < k; i++) {
      sxy += (xs[i] - mx) * (ys[i] - my);
      sxx += (xs[i] - mx) ** 2;
    }
    const slope = sxx ? sxy / sxx : 0;
    let res = 0;
    for (let i = 0; i < k; i++) res += (ys[i] - my - slope * (xs[i] - mx)) ** 2;
    return { slope, res };
  };
  const ly = pts.map((p) => Math.log(p[1]));
  const e = fit(
    pts.map((p) => p[0]),
    ly,
  );
  const p = fit(
    pts.map((q) => Math.log(q[0])),
    ly,
  );
  const base = Math.exp(e.slope);
  if (e.res < p.res && base > 1.12) return { kind: 'exp', base, degree: p.slope };
  return { kind: 'poly', base, degree: p.slope };
}
