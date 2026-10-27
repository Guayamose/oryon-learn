/*
  Utilidades compartidas por los interactivos de m01-l02 (lógica de predicados y especificación formal).
  - Fórmulas de primer orden sobre la firma de los grafos dirigidos: un símbolo de relación binario E y la igualdad.
  - Analizador sintáctico con las convenciones de la lección: ¬, ∀ y ∃ ligan más que ∧, que liga más que ∨,
    que liga más que →, que liga más que ↔; → asocia por la derecha.
  - Semántica de Tarski sobre estructuras finitas, variables libres, certificados (testigos y contraejemplos).
  - Dibujo SVG de un grafo dirigido pequeño (sin JSX: este fichero es .ts).
*/
import { createElement as h, type ReactNode } from 'react';
import { r2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Sintaxis                                                            */
/* ------------------------------------------------------------------ */

export type Term = { k: 'var'; name: string } | { k: 'const'; idx: number; name: string };

export type Formula =
  | { k: 'E'; a: Term; b: Term }
  | { k: 'eq'; a: Term; b: Term }
  | { k: 'top' }
  | { k: 'bot' }
  | { k: 'not'; f: Formula }
  | { k: 'and' | 'or' | 'imp' | 'iff'; l: Formula; r: Formula }
  | { k: 'all' | 'ex'; v: string; f: Formula };

export const NODE_NAMES = ['a', 'b', 'c', 'd', 'e', 'f'];
const VAR_RE = /^[xyzuvw][0-9]*'*$/;

type Tok = { t: string; pos: number };

function tokenize(src: string): Tok[] | { error: string; pos: number } {
  const out: Tok[] = [];
  let i = 0;
  const two: Record<string, string> = { '->': '→', '=>': '→', '!=': '≠', '/=': '≠', '<->': '↔', '<=>': '↔', '&&': '∧', '||': '∨' };
  const one: Record<string, string> = { '∀': '∀', '∃': '∃', '¬': '¬', '~': '¬', '!': '¬', '∧': '∧', '&': '∧', '∨': '∨', '|': '∨', '→': '→', '⇒': '→', '↔': '↔', '⇔': '↔', '=': '=', '≠': '≠', '(': '(', ')': ')', ',': ',', '⊤': '⊤', '⊥': '⊥' };
  const words: Record<string, string> = { forall: '∀', all: '∀', exists: '∃', ex: '∃', not: '¬', and: '∧', or: '∨', true: '⊤', false: '⊥' };
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const three = src.slice(i, i + 3);
    if (two[three]) {
      out.push({ t: two[three], pos: i });
      i += 3;
      continue;
    }
    const pair = src.slice(i, i + 2);
    if (two[pair]) {
      out.push({ t: two[pair], pos: i });
      i += 2;
      continue;
    }
    if (one[c]) {
      out.push({ t: one[c], pos: i });
      i++;
      continue;
    }
    const m = /^[A-Za-z][A-Za-z0-9_']*/.exec(src.slice(i));
    if (m) {
      let w = m[0];
      // tras un cuantificador, «∀xE(x, y)» se lee como «∀x E(x, y)»
      const prev = out[out.length - 1]?.t;
      if ((prev === '∀' || prev === '∃') && !VAR_RE.test(w)) {
        const v = /^[xyzuvw][0-9]*'*/.exec(w);
        if (v) w = v[0];
      }
      out.push({ t: words[w.toLowerCase()] ?? w, pos: i });
      i += w.length;
      continue;
    }
    return { error: `carácter inesperado «${c}»`, pos: i };
  }
  return out;
}

export type ParseResult = { ok: true; f: Formula } | { ok: false; error: string; pos: number };

/** Analiza una fórmula sobre la firma {E, =} con constantes de a a f y variables x, y, z, u, v, w (con dígitos o primas). */
export function parseFormula(src: string): ParseResult {
  const toks = tokenize(src);
  if (!Array.isArray(toks)) return { ok: false, ...toks };
  let p = 0;
  const end = src.length;
  const peek = () => toks[p]?.t;
  const posOf = () => toks[p]?.pos ?? end;
  class PErr extends Error {
    pos: number;
    constructor(msg: string, pos: number) {
      super(msg);
      this.pos = pos;
    }
  }
  const expect = (t: string) => {
    if (peek() !== t) throw new PErr(peek() === undefined ? `falta «${t}» al final` : `esperaba «${t}» y encuentro «${peek()}»`, posOf());
    p++;
  };
  const term = (): Term => {
    const t = peek();
    if (t === undefined) throw new PErr('falta un término al final', end);
    if (NODE_NAMES.includes(t)) {
      p++;
      return { k: 'const', idx: NODE_NAMES.indexOf(t), name: t };
    }
    if (VAR_RE.test(t)) {
      p++;
      return { k: 'var', name: t };
    }
    throw new PErr(`«${t}» no es un término: usa variables x, y, z, u, v, w o nodos de a a f`, posOf());
  };
  const atom = (): Formula => {
    const t = peek();
    if (t === '(') {
      p++;
      const f = iff();
      expect(')');
      return f;
    }
    if (t === '⊤') {
      p++;
      return { k: 'top' };
    }
    if (t === '⊥') {
      p++;
      return { k: 'bot' };
    }
    if (t === 'E') {
      p++;
      expect('(');
      const a = term();
      expect(',');
      const b = term();
      expect(')');
      return { k: 'E', a, b };
    }
    if (t === undefined) throw new PErr('la fórmula está incompleta', end);
    if (/^[A-Z]/.test(t)) throw new PErr(`la firma solo tiene el símbolo de relación E; «${t}» no está en ella`, posOf());
    const a = term();
    const op = peek();
    if (op === '=' || op === '≠') {
      p++;
      const b = term();
      return op === '=' ? { k: 'eq', a, b } : { k: 'not', f: { k: 'eq', a, b } };
    }
    throw new PErr('un término solo no es una fórmula: esperaba «=» o «≠» detrás', posOf());
  };
  const unary = (): Formula => {
    const t = peek();
    if (t === '¬') {
      p++;
      return { k: 'not', f: unary() };
    }
    if (t === '∀' || t === '∃') {
      p++;
      const v = peek();
      if (v === undefined || !VAR_RE.test(v)) throw new PErr(`detrás de ${t} va una variable (x, y, z, u, v, w)`, posOf());
      p++;
      return { k: t === '∀' ? 'all' : 'ex', v, f: unary() };
    }
    return atom();
  };
  const and = (): Formula => {
    let l = unary();
    while (peek() === '∧') {
      p++;
      l = { k: 'and', l, r: unary() };
    }
    return l;
  };
  const or = (): Formula => {
    let l = and();
    while (peek() === '∨') {
      p++;
      l = { k: 'or', l, r: and() };
    }
    return l;
  };
  const imp = (): Formula => {
    const l = or();
    if (peek() === '→') {
      p++;
      return { k: 'imp', l, r: imp() };
    }
    return l;
  };
  const iff = (): Formula => {
    let l = imp();
    while (peek() === '↔') {
      p++;
      l = { k: 'iff', l, r: imp() };
    }
    return l;
  };
  try {
    if (toks.length === 0) return { ok: false, error: 'escribe una fórmula', pos: 0 };
    const f = iff();
    if (p < toks.length) throw new PErr(`sobra «${peek()}»: ¿falta un conectivo o un paréntesis?`, posOf());
    return { ok: true, f };
  } catch (e) {
    if (e instanceof PErr) return { ok: false, error: e.message, pos: e.pos };
    throw e;
  }
}

/** Variables libres. */
export function freeVars(f: Formula, bound: Set<string> = new Set(), acc: Set<string> = new Set()): Set<string> {
  const term = (t: Term) => {
    if (t.k === 'var' && !bound.has(t.name)) acc.add(t.name);
  };
  switch (f.k) {
    case 'E':
    case 'eq':
      term(f.a);
      term(f.b);
      break;
    case 'top':
    case 'bot':
      break;
    case 'not':
      freeVars(f.f, bound, acc);
      break;
    case 'and':
    case 'or':
    case 'imp':
    case 'iff':
      freeVars(f.l, bound, acc);
      freeVars(f.r, bound, acc);
      break;
    case 'all':
    case 'ex': {
      const b2 = new Set(bound);
      b2.add(f.v);
      freeVars(f.f, b2, acc);
      break;
    }
  }
  return acc;
}

/** Profundidad de anidamiento de cuantificadores. */
export function quantDepth(f: Formula): number {
  switch (f.k) {
    case 'not':
      return quantDepth(f.f);
    case 'and':
    case 'or':
    case 'imp':
    case 'iff':
      return Math.max(quantDepth(f.l), quantDepth(f.r));
    case 'all':
    case 'ex':
      return 1 + quantDepth(f.f);
    default:
      return 0;
  }
}

/** Constante de mayor índice que aparece (para avisar si el nodo no existe). */
export function maxConst(f: Formula): number {
  const t = (x: Term) => (x.k === 'const' ? x.idx : -1);
  switch (f.k) {
    case 'E':
    case 'eq':
      return Math.max(t(f.a), t(f.b));
    case 'not':
    case 'all':
    case 'ex':
      return maxConst(f.f);
    case 'and':
    case 'or':
    case 'imp':
    case 'iff':
      return Math.max(maxConst(f.l), maxConst(f.r));
    default:
      return -1;
  }
}

const PREC: Record<Formula['k'], number> = { iff: 1, imp: 2, or: 3, and: 4, not: 5, all: 5, ex: 5, E: 6, eq: 6, top: 6, bot: 6 };
const OP_TEX = { and: '\\land', or: '\\lor', imp: '\\to', iff: '\\leftrightarrow' } as const;

/** LaTeX de la fórmula con los paréntesis mínimos según las convenciones. `env` sustituye variables por nodos (en negrita). */
export function toTex(f: Formula, env: Record<string, number> = {}, labels: string[] = NODE_NAMES): string {
  const term = (t: Term) => (t.k === 'const' ? `\\mathsf{${t.name}}` : env[t.name] !== undefined ? `\\mathbf{${labels[env[t.name]]}}` : t.name.replace(/'/g, "'"));
  const wrap = (g: Formula, need: boolean) => (need ? `(${go(g)})` : go(g));
  function go(g: Formula): string {
    switch (g.k) {
      case 'E':
        return `E(${term(g.a)}, ${term(g.b)})`;
      case 'eq':
        return `${term(g.a)} = ${term(g.b)}`;
      case 'top':
        return '\\top';
      case 'bot':
        return '\\bot';
      case 'not':
        if (g.f.k === 'eq') return `${term(g.f.a)} \\neq ${term(g.f.b)}`;
        return `\\neg ${wrap(g.f, PREC[g.f.k] < 5)}`;
      case 'all':
      case 'ex': {
        const q = g.k === 'all' ? '\\forall' : '\\exists';
        // la variable ligada no se sustituye en su ámbito
        const inner = { ...env };
        delete inner[g.v];
        const body = toTex(g.f, inner, labels);
        return `${q} ${g.v}\\, ${PREC[g.f.k] < 5 ? `(${body})` : body}`;
      }
      default: {
        const p = PREC[g.k];
        const l = g.k === 'imp' ? PREC[g.l.k] <= p : PREC[g.l.k] < p;
        const r = g.k === 'imp' ? PREC[g.r.k] < p : PREC[g.r.k] <= p && g.r.k !== g.k;
        return `${wrap(g.l, l)} ${OP_TEX[g.k]} ${wrap(g.r, r)}`;
      }
    }
  }
  return go(f);
}

/* ------------------------------------------------------------------ */
/* Semántica                                                           */
/* ------------------------------------------------------------------ */

export interface Struct {
  n: number;
  /** E[i][j]: hay arista de i a j */
  E: boolean[][];
}

export const edgeKey = (i: number, j: number) => `${i},${j}`;

export function emptyStruct(n: number): Struct {
  return { n, E: Array.from({ length: n }, () => Array(n).fill(false)) };
}

export function structFromEdges(n: number, edges: [number, number][]): Struct {
  const M = emptyStruct(n);
  for (const [i, j] of edges) M.E[i][j] = true;
  return M;
}

export class EvalError extends Error {}

function termVal(t: Term, M: Struct, env: Record<string, number>): number {
  if (t.k === 'const') {
    if (t.idx >= M.n) throw new EvalError(`el nodo ${t.name} no existe en el grafo`);
    return t.idx;
  }
  const v = env[t.name];
  if (v === undefined) throw new EvalError(`la variable ${t.name} está libre y no tiene valor`);
  return v;
}

/** Satisfacción de Tarski: M ⊨ f[env]. `counter.atoms` cuenta los átomos evaluados. */
export function evalF(f: Formula, M: Struct, env: Record<string, number>, counter?: { atoms: number }): boolean {
  switch (f.k) {
    case 'E':
      if (counter) counter.atoms++;
      return M.E[termVal(f.a, M, env)][termVal(f.b, M, env)];
    case 'eq':
      if (counter) counter.atoms++;
      return termVal(f.a, M, env) === termVal(f.b, M, env);
    case 'top':
      return true;
    case 'bot':
      return false;
    case 'not':
      return !evalF(f.f, M, env, counter);
    case 'and':
      return evalF(f.l, M, env, counter) && evalF(f.r, M, env, counter);
    case 'or':
      return evalF(f.l, M, env, counter) || evalF(f.r, M, env, counter);
    case 'imp':
      return !evalF(f.l, M, env, counter) || evalF(f.r, M, env, counter);
    case 'iff':
      return evalF(f.l, M, env, counter) === evalF(f.r, M, env, counter);
    case 'all':
    case 'ex': {
      for (let d = 0; d < M.n; d++) {
        const v = evalF(f.f, M, { ...env, [f.v]: d }, counter);
        if (f.k === 'all' && !v) return false;
        if (f.k === 'ex' && v) return true;
      }
      return f.k === 'all';
    }
  }
}

/* ------------------------------------------------------------------ */
/* Certificados: por qué una fórmula es verdadera o falsa              */
/* ------------------------------------------------------------------ */

export interface Certificate {
  value: boolean;
  /** líneas legibles (RichText) */
  lines: string[];
  /** aristas presentes que sostienen el veredicto */
  support: Set<string>;
  /** aristas ausentes cuya ausencia decide el veredicto */
  missing: Set<string>;
  /** etiquetas de variable sobre nodos (solo en la rama principal, sin ramificar) */
  tags: Map<number, string[]>;
}

const nodeTex = (d: number) => `\\mathsf{${NODE_NAMES[d]}}`;

/**
 * Sigue la estrategia ganadora del jugador que gana (verificador si es verdadera, refutador si es falsa).
 * Ramifica una vez: en ∀ verdadero (o ∃ falso) recorre cada elemento y da su respuesta, que es la tabla de testigos.
 */
export function certify(f: Formula, M: Struct, env0: Record<string, number>): Certificate {
  const cert: Certificate = { value: evalF(f, M, env0), lines: [], support: new Set(), missing: new Set(), tags: new Map() };
  const path: string[] = [];
  let didBranch = false;
  const tag = (d: number, s: string) => {
    const a = cert.tags.get(d) ?? [];
    if (!a.includes(s)) a.push(s);
    cert.tags.set(d, a);
  };
  /** Explica las dos ramas de un conectivo: las elecciones de la izquierda no forman parte del contexto de la derecha. */
  function pair(left: () => string, right: () => string): string {
    const n0 = path.length;
    const sl = left();
    path.length = n0;
    const sr = right();
    path.length = n0;
    return [sl, sr].filter(Boolean).join(',\\ ');
  }
  /** Explica por qué g tiene valor `want` bajo env; devuelve un resumen corto (TeX) y registra aristas. */
  function why(g: Formula, env: Record<string, number>, want: boolean, branched: boolean, main: boolean): string {
    switch (g.k) {
      case 'E': {
        const i = termVal(g.a, M, env);
        const j = termVal(g.b, M, env);
        (want ? cert.support : cert.missing).add(edgeKey(i, j));
        return want ? `E(${nodeTex(i)}, ${nodeTex(j)})` : `\\neg E(${nodeTex(i)}, ${nodeTex(j)})`;
      }
      case 'eq': {
        const i = termVal(g.a, M, env);
        const j = termVal(g.b, M, env);
        return want ? `${nodeTex(i)} = ${nodeTex(j)}` : `${nodeTex(i)} \\neq ${nodeTex(j)}`;
      }
      case 'top':
      case 'bot':
        return want ? '\\top' : '\\neg\\bot';
      case 'not':
        return why(g.f, env, !want, branched, main);
      case 'and':
      case 'or': {
        const l = evalF(g.l, M, env);
        // ∧ verdadera y ∨ falsa necesitan las dos ramas; en los otros casos basta una
        const both = (g.k === 'and') === want;
        if (both) return pair(() => why(g.l, env, want, branched, main), () => why(g.r, env, want, branched, main));
        return l === want ? why(g.l, env, want, branched, main) : why(g.r, env, want, branched, main);
      }
      case 'imp': {
        const l = evalF(g.l, M, env);
        if (!want) return pair(() => why(g.l, env, true, branched, main), () => why(g.r, env, false, branched, main));
        return !l ? why(g.l, env, false, branched, main) : why(g.r, env, true, branched, main);
      }
      case 'iff': {
        const l = evalF(g.l, M, env);
        const r = evalF(g.r, M, env);
        return pair(() => why(g.l, env, l, branched, main), () => why(g.r, env, r, branched, main));
      }
      case 'all':
      case 'ex': {
        const choose = (g.k === 'ex') === want; // el ganador elige un único elemento
        if (choose) {
          let d = 0;
          for (; d < M.n; d++) if (evalF(g.f, M, { ...env, [g.v]: d }) === want) break;
          if (main) {
            tag(d, g.v);
            path.push(`${g.v} = ${nodeTex(d)}`);
          }
          const rest = why(g.f, { ...env, [g.v]: d }, want, branched, main);
          return `${g.v} = ${nodeTex(d)}:\\ ${rest}`;
        }
        // el perdedor elige, y el ganador debe responder a todas sus elecciones
        if (branched) {
          for (let d = 0; d < M.n; d++) why(g.f, { ...env, [g.v]: d }, want, true, false);
          return want ? `\\text{todo } ${g.v} \\text{ cumple}` : `\\text{ningún } ${g.v} \\text{ sirve}`;
        }
        const head = g.k === 'all' ? `para cada valor de $${g.v}$` : `ningún valor de $${g.v}$ sirve`;
        cert.lines.push(`${want ? 'Verdadera' : 'Falsa'}: ${path.length ? `con $${path.join(',\\ ')}$, ` : ''}${head}.`);
        didBranch = true;
        for (let d = 0; d < M.n; d++) {
          const s = why(g.f, { ...env, [g.v]: d }, want, true, false);
          cert.lines.push(`$${g.v} = ${nodeTex(d)}$: $${s}$`);
        }
        return '';
      }
    }
  }
  try {
    const s = why(f, env0, cert.value, false, true);
    if (s && !didBranch) cert.lines.unshift(`${cert.value ? 'Verdadera' : 'Falsa'}: $${s}$`);
  } catch {
    /* evaluación imposible: el llamador ya lo detecta con evalF */
  }
  return cert;
}

/* ------------------------------------------------------------------ */
/* Dibujo de grafos dirigidos                                          */
/* ------------------------------------------------------------------ */

export interface GraphViewProps {
  M: Struct;
  width: number;
  height: number;
  support?: Set<string>;
  missing?: Set<string>;
  /** etiquetas sobre cada nodo: texto y color */
  tags?: Map<number, { text: string; color: string }[]>;
  /** nodo resaltado (por ejemplo, el primer clic de una arista) */
  selected?: number | null;
  /** nodos que se ofrecen como jugada */
  offered?: Set<number>;
  /** nodos atenuados */
  dimmed?: Set<number>;
  onNode?: (i: number) => void;
  nodeR?: number;
  ariaLabel?: string;
}

export function nodePositions(n: number, w: number, hgt: number, pad = 44): [number, number][] {
  const cx = w / 2;
  const cy = hgt / 2;
  if (n === 1) return [[r2(cx), r2(cy)]];
  const R = Math.max(30, Math.min(w, hgt) / 2 - pad);
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n + (n === 4 ? Math.PI / 4 : 0);
    return [r2(cx + R * Math.cos(a)), r2(cy + R * Math.sin(a))];
  });
}

const head = (tip: [number, number], dir: [number, number], color: string, key: string, size = 8) => {
  const [dx, dy] = dir;
  const nx = -dy;
  const ny = dx;
  const b = [tip[0] - dx * size, tip[1] - dy * size];
  const pts = [tip, [b[0] + nx * size * 0.48, b[1] + ny * size * 0.48], [b[0] - nx * size * 0.48, b[1] - ny * size * 0.48]]
    .map((p) => `${r2(p[0])},${r2(p[1])}`)
    .join(' ');
  return h('polygon', { key, points: pts, fill: color });
};

/** Grafo dirigido en SVG: aristas rectas, curvas si hay arista en los dos sentidos, bucles hacia fuera. */
export function GraphView(props: GraphViewProps): ReactNode {
  const { M, width: w, height: hgt, support, missing, tags, selected, offered, dimmed, onNode, nodeR = 17, ariaLabel } = props;
  const P = nodePositions(M.n, w, hgt);
  const cx = w / 2;
  const cy = hgt / 2;
  const edges: ReactNode[] = [];
  const drawEdge = (i: number, j: number, kind: 'normal' | 'support' | 'missing') => {
    const color = kind === 'support' ? 'var(--viz-3)' : kind === 'missing' ? 'var(--viz-8)' : 'var(--ink-3)';
    const sw = kind === 'normal' ? 1.6 : 2.8;
    const dash = kind === 'missing' ? '5 4' : undefined;
    const key = `${kind}-${i}-${j}`;
    if (i === j) {
      const [px, py] = P[i];
      let ux = px - cx;
      let uy = py - cy;
      const nn = Math.hypot(ux, uy);
      if (nn < 1e-6) {
        ux = 0;
        uy = -1;
      } else {
        ux /= nn;
        uy /= nn;
      }
      const ang = Math.atan2(uy, ux);
      const a0 = ang - 0.5;
      const a1 = ang + 0.5;
      const s: [number, number] = [px + nodeR * Math.cos(a0), py + nodeR * Math.sin(a0)];
      const e: [number, number] = [px + nodeR * Math.cos(a1), py + nodeR * Math.sin(a1)];
      const L = nodeR * 2.6;
      const c1: [number, number] = [px + L * Math.cos(a0 - 0.35), py + L * Math.sin(a0 - 0.35)];
      const c2: [number, number] = [px + L * Math.cos(a1 + 0.35), py + L * Math.sin(a1 + 0.35)];
      const td = [e[0] - c2[0], e[1] - c2[1]];
      const tn = Math.hypot(td[0], td[1]) || 1;
      edges.push(
        h('path', { key, d: `M${r2(s[0])},${r2(s[1])} C${r2(c1[0])},${r2(c1[1])} ${r2(c2[0])},${r2(c2[1])} ${r2(e[0])},${r2(e[1])}`, fill: 'none', stroke: color, strokeWidth: sw, strokeDasharray: dash }),
        head(e, [td[0] / tn, td[1] / tn], color, key + 'h', kind === 'normal' ? 7 : 9),
      );
      return;
    }
    const [x0, y0] = P[i];
    const [x1, y1] = P[j];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const bidir = M.E[j][i] || (missing?.has(edgeKey(j, i)) ?? false) || (kind === 'missing' && M.E[j][i]);
    const off = bidir ? Math.min(26, d * 0.18) : 0;
    // punto de control desplazado a la derecha del sentido de la arista
    const mx = (x0 + x1) / 2 - uy * off;
    const my = (y0 + y1) / 2 + ux * off;
    const sd = [mx - x0, my - y0];
    const sn = Math.hypot(sd[0], sd[1]) || 1;
    const ed = [x1 - mx, y1 - my];
    const en = Math.hypot(ed[0], ed[1]) || 1;
    const s: [number, number] = [x0 + (sd[0] / sn) * (nodeR + 2), y0 + (sd[1] / sn) * (nodeR + 2)];
    const e: [number, number] = [x1 - (ed[0] / en) * (nodeR + 3), y1 - (ed[1] / en) * (nodeR + 3)];
    const path = off ? `M${r2(s[0])},${r2(s[1])} Q${r2(mx)},${r2(my)} ${r2(e[0])},${r2(e[1])}` : `M${r2(s[0])},${r2(s[1])} L${r2(e[0])},${r2(e[1])}`;
    edges.push(h('path', { key, d: path, fill: 'none', stroke: color, strokeWidth: sw, strokeDasharray: dash }), head(e, [ed[0] / en, ed[1] / en], color, key + 'h', kind === 'normal' ? 8 : 10));
  };
  for (let i = 0; i < M.n; i++)
    for (let j = 0; j < M.n; j++) {
      const k = edgeKey(i, j);
      if (M.E[i][j] && !support?.has(k)) drawEdge(i, j, 'normal');
    }
  for (let i = 0; i < M.n; i++)
    for (let j = 0; j < M.n; j++) {
      const k = edgeKey(i, j);
      if (missing?.has(k) && !M.E[i][j]) drawEdge(i, j, 'missing');
      if (support?.has(k) && M.E[i][j]) drawEdge(i, j, 'support');
    }
  const nodes = P.map(([x, y], i) => {
    const isSel = selected === i;
    const isOff = offered?.has(i);
    const isDim = dimmed?.has(i);
    const t = tags?.get(i) ?? [];
    // las etiquetas van hacia fuera del círculo
    let ox = x - cx;
    let oy = y - cy;
    const on = Math.hypot(ox, oy);
    if (on < 1e-6) {
      ox = 0;
      oy = 1;
    } else {
      ox /= on;
      oy /= on;
    }
    return h(
      'g',
      {
        key: `n${i}`,
        style: { cursor: onNode ? 'pointer' : 'default', opacity: isDim ? 0.35 : 1 },
        onClick: onNode ? () => onNode(i) : undefined,
        onKeyDown: onNode
          ? (ev: { key: string; preventDefault: () => void }) => {
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                onNode(i);
              }
            }
          : undefined,
        tabIndex: onNode ? 0 : undefined,
        role: onNode ? 'button' : undefined,
        'aria-label': onNode ? `nodo ${NODE_NAMES[i]}` : undefined,
      },
      isOff ? h('circle', { cx: x, cy: y, r: nodeR + 6, fill: 'none', stroke: 'var(--accent)', strokeWidth: 2, strokeDasharray: '3 3' }) : null,
      h('circle', { cx: x, cy: y, r: nodeR, fill: isSel ? 'var(--accent-soft)' : 'var(--viz-surface)', stroke: isSel ? 'var(--accent)' : 'var(--ink-2)', strokeWidth: isSel ? 2.5 : 1.6 }),
      h('text', { x, y: r2(y + 5), textAnchor: 'middle', style: { font: '600 15px var(--font-sans)', fill: 'var(--ink)', pointerEvents: 'none' } }, NODE_NAMES[i]),
      ...t.map((tg, k) => {
        const tx = r2(x + ox * (nodeR + 15) + (k - (t.length - 1) / 2) * 22 * Math.abs(oy) );
        const ty = r2(y + oy * (nodeR + 15) + (k - (t.length - 1) / 2) * 22 * Math.abs(ox));
        return h(
          'g',
          { key: `t${k}`, style: { pointerEvents: 'none' } },
          h('rect', { x: r2(tx - 10), y: r2(ty - 10), width: 20, height: 20, rx: 6, fill: tg.color }),
          h('text', { x: tx, y: r2(ty + 4.5), textAnchor: 'middle', style: { font: 'italic 600 13px var(--font-serif)', fill: 'var(--on-accent)' } }, tg.text),
        );
      }),
    );
  });
  return h('svg', { width: w, height: hgt, viewBox: `0 0 ${w} ${hgt}`, role: 'img', 'aria-label': ariaLabel ?? 'grafo dirigido', style: { display: 'block', maxWidth: '100%', touchAction: 'manipulation' } }, ...edges, ...nodes);
}
