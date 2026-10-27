// Utilidades de m01-l04: fórmulas proposicionales, semántica y un sistema de deducción natural al estilo Fitch.
// El sistema es el mismo que el del laboratorio de la lección (celdas de Python): las cajas se abren con una
// suposición y solo las cierran →I y ¬I, que descargan la suposición; ∨E usa los condicionales φ → χ y ψ → χ.

export type F =
  | { k: 'var'; n: string }
  | { k: 'bot' }
  | { k: 'not'; a: F }
  | { k: 'and' | 'or' | 'imp'; a: F; b: F };

export const v = (n: string): F => ({ k: 'var', n });
export const BOT: F = { k: 'bot' };
export const not = (a: F): F => ({ k: 'not', a });
export const and = (a: F, b: F): F => ({ k: 'and', a, b });
export const or = (a: F, b: F): F => ({ k: 'or', a, b });
export const imp = (a: F, b: F): F => ({ k: 'imp', a, b });

export function eq(x: F, y: F): boolean {
  if (x.k !== y.k) return false;
  if (x.k === 'var') return x.n === (y as typeof x).n;
  if (x.k === 'bot') return true;
  if (x.k === 'not') return eq(x.a, (y as typeof x).a);
  const yy = y as { a: F; b: F };
  return eq(x.a, yy.a) && eq(x.b, yy.b);
}

/* ------------------------------------------------------------------ */
/* Análisis sintáctico                                                 */
/* ------------------------------------------------------------------ */

const ALIAS: Record<string, string> = { '->': '→', '=>': '→', '~': '¬', '!': '¬', '-': '¬', '&': '∧', '^': '∧', '|': '∨', '_|_': '⊥' };

/** Lee una fórmula: acepta ¬ ~ ! -, ∧ &, ∨ |, → ->, ⊥, paréntesis y variables p, q, r, s, t. Lanza Error con un mensaje en español. */
export function parse(src: string): F {
  const toks: string[] = [];
  const re = /\s*(->|=>|_\|_|→|¬|~|!|∧|&|\^|∨|\||⊥|\(|\)|-|[a-z][a-z0-9]*)/y;
  let pos = 0;
  const s = src.trim();
  while (pos < s.length) {
    re.lastIndex = pos;
    const m = re.exec(s);
    if (!m) throw new Error(`No entiendo «${s.slice(pos, pos + 6)}»`);
    const t = m[1];
    // «v» suelta entre dos fórmulas es una disyunción; como nombre de variable no se admite
    toks.push(ALIAS[t] ?? t);
    pos = re.lastIndex;
  }
  let i = 0;
  const peek = () => toks[i];
  const eat = (t?: string) => {
    const tok = toks[i];
    if (t !== undefined && tok !== t) throw new Error(tok === undefined ? `Falta «${t}»` : `Esperaba «${t}» y hay «${tok}»`);
    i++;
    return tok;
  };
  const pImp = (): F => {
    const a = pOr();
    if (peek() === '→') {
      eat();
      return imp(a, pImp());
    }
    return a;
  };
  const pOr = (): F => {
    let a = pAnd();
    while (peek() === '∨') {
      eat();
      a = or(a, pAnd());
    }
    return a;
  };
  const pAnd = (): F => {
    let a = pUn();
    while (peek() === '∧') {
      eat();
      a = and(a, pUn());
    }
    return a;
  };
  const pUn = (): F => {
    const t = eat();
    if (t === undefined) throw new Error('La fórmula está incompleta');
    if (t === '¬') return not(pUn());
    if (t === '⊥') return BOT;
    if (t === '(') {
      const a = pImp();
      eat(')');
      return a;
    }
    if (/^[a-z]/.test(t)) {
      if (t.length > 2) throw new Error(`Usa variables cortas (p, q, r...), no «${t}»`);
      return v(t);
    }
    throw new Error(`«${t}» no puede ir ahí`);
  };
  if (!toks.length) throw new Error('Escribe una fórmula');
  const f = pImp();
  if (i < toks.length) throw new Error(`Sobra «${toks[i]}»`);
  return f;
}

/* ------------------------------------------------------------------ */
/* Escritura (TeX y texto)                                             */
/* ------------------------------------------------------------------ */

const PREC = { imp: 1, or: 2, and: 3 } as const;

function write(f: F, need: number, sym: { not: string; and: string; or: string; imp: string; bot: string; v: (n: string) => string }): string {
  if (f.k === 'var') return sym.v(f.n);
  if (f.k === 'bot') return sym.bot;
  if (f.k === 'not') return sym.not + write(f.a, 4, sym);
  const p = PREC[f.k];
  // un condicional anidado a la derecha también lleva paréntesis: (p → q) → (¬q → ¬p), como en el texto
  const s = `${write(f.a, p + 1, sym)} ${sym[f.k]} ${write(f.b, p + 1, sym)}`;
  return p < need ? `(${s})` : s;
}

const TEX = { not: '\\lnot ', and: '\\land', or: '\\lor', imp: '\\to', bot: '\\bot', v: (n: string) => n };
const TXT = { not: '¬', and: '∧', or: '∨', imp: '→', bot: '⊥', v: (n: string) => n };

/** TeX con los paréntesis mínimos (¬ > ∧ > ∨ > →), salvo en los condicionales anidados, que siempre se agrupan. */
export const toTex = (f: F) => write(f, 0, TEX).replace(/\\lnot \(/g, '\\lnot(');
/** Texto Unicode, para etiquetas accesibles y mensajes. */
export const toText = (f: F) => write(f, 0, TXT);

export function size(f: F): number {
  if (f.k === 'var' || f.k === 'bot') return 1;
  if (f.k === 'not') return 1 + size(f.a);
  return 1 + size(f.a) + size(f.b);
}

/** Subfórmulas sin repetir, de menor a mayor tamaño. */
export function subformulas(fs: F[]): F[] {
  const out: F[] = [];
  const add = (f: F) => {
    if (!out.some((g) => eq(g, f))) out.push(f);
    if (f.k === 'not') add(f.a);
    if (f.k === 'and' || f.k === 'or' || f.k === 'imp') {
      add(f.a);
      add(f.b);
    }
  };
  fs.forEach(add);
  return out.sort((a, b) => size(a) - size(b));
}

/* ------------------------------------------------------------------ */
/* Semántica                                                           */
/* ------------------------------------------------------------------ */

export function vars(f: F, acc: Set<string> = new Set()): Set<string> {
  if (f.k === 'var') acc.add(f.n);
  else if (f.k === 'not') vars(f.a, acc);
  else if (f.k !== 'bot') {
    vars(f.a, acc);
    vars(f.b, acc);
  }
  return acc;
}

export function evalF(f: F, val: Record<string, boolean>): boolean {
  switch (f.k) {
    case 'var':
      return !!val[f.n];
    case 'bot':
      return false;
    case 'not':
      return !evalF(f.a, val);
    case 'and':
      return evalF(f.a, val) && evalF(f.b, val);
    case 'or':
      return evalF(f.a, val) || evalF(f.b, val);
    case 'imp':
      return !evalF(f.a, val) || evalF(f.b, val);
  }
}

/** Γ ⊨ φ por tabla de verdad; si no se cumple, devuelve una valoración que lo refuta. */
export function entails(gamma: F[], phi: F): { ok: true } | { ok: false; counter: Record<string, boolean> } {
  const names = [...[phi, ...gamma].reduce((s, f) => vars(f, s), new Set<string>())].sort();
  for (let m = 0; m < 1 << names.length; m++) {
    const val: Record<string, boolean> = {};
    names.forEach((n, i) => (val[n] = !!(m & (1 << (names.length - 1 - i)))));
    if (gamma.every((g) => evalF(g, val)) && !evalF(phi, val)) return { ok: false, counter: val };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Deducción natural al estilo Fitch                                   */
/* ------------------------------------------------------------------ */

export type Rule = 'premisa' | 'sup' | 'copia' | 'andI' | 'andE1' | 'andE2' | 'orI1' | 'orI2' | 'orE' | 'impI' | 'impE' | 'notI' | 'notE' | 'botE' | 'dne';

/** Una línea: fórmula, regla y líneas citadas (números desde 1; para →I y ¬I, el rango [i, j] de la caja). */
export interface Line {
  f: F;
  rule: Rule;
  refs: number[];
}

export interface RuleInfo {
  /** nombre corto que se muestra en la justificación */
  label: string;
  /** TeX de la etiqueta */
  tex: string;
  /** cuántas líneas cita (las reglas de caja citan la caja más interna, no líneas) */
  slots: string[];
  /** necesita que el usuario dé una fórmula */
  needsFormula?: string;
  /** cierra la caja más interna (descarga su suposición) */
  closes?: boolean;
  /** esquema de la regla, en TeX: premisas y conclusión */
  schema: { prem: string[]; concl: string; box?: string };
  group: 'intro' | 'elim' | 'otra';
  /** frase breve: qué hace */
  what: string;
}

export const RULES: Record<Exclude<Rule, 'premisa'>, RuleInfo> = {
  sup: { label: 'sup', tex: '\\text{sup}', slots: [], needsFormula: 'Fórmula que supones', schema: { prem: [], concl: '\\varphi', box: '\\varphi' }, group: 'otra', what: 'Abre una caja con una suposición. Lo que derives dentro depende de ella.' },
  copia: { label: 'copia', tex: '\\text{copia}', slots: ['$\\varphi$'], schema: { prem: ['\\varphi'], concl: '\\varphi' }, group: 'otra', what: 'Repite una línea accesible (por ejemplo, de una caja exterior).' },
  andI: { label: '∧I', tex: '\\land\\mathrm{I}', slots: ['$\\varphi$', '$\\psi$'], schema: { prem: ['\\varphi', '\\psi'], concl: '\\varphi \\land \\psi' }, group: 'intro', what: 'De dos líneas, su conjunción.' },
  andE1: { label: '∧E₁', tex: '\\land\\mathrm{E}_1', slots: ['$\\varphi \\land \\psi$'], schema: { prem: ['\\varphi \\land \\psi'], concl: '\\varphi' }, group: 'elim', what: 'De una conjunción, su miembro izquierdo.' },
  andE2: { label: '∧E₂', tex: '\\land\\mathrm{E}_2', slots: ['$\\varphi \\land \\psi$'], schema: { prem: ['\\varphi \\land \\psi'], concl: '\\psi' }, group: 'elim', what: 'De una conjunción, su miembro derecho.' },
  orI1: { label: '∨I₁', tex: '\\lor\\mathrm{I}_1', slots: ['$\\varphi$'], needsFormula: 'Miembro derecho $\\psi$', schema: { prem: ['\\varphi'], concl: '\\varphi \\lor \\psi' }, group: 'intro', what: 'De $\\varphi$, la disyunción $\\varphi \\lor \\psi$ con cualquier $\\psi$.' },
  orI2: { label: '∨I₂', tex: '\\lor\\mathrm{I}_2', slots: ['$\\psi$'], needsFormula: 'Miembro izquierdo $\\varphi$', schema: { prem: ['\\psi'], concl: '\\varphi \\lor \\psi' }, group: 'intro', what: 'De $\\psi$, la disyunción $\\varphi \\lor \\psi$ con cualquier $\\varphi$.' },
  orE: { label: '∨E', tex: '\\lor\\mathrm{E}', slots: ['$\\varphi \\lor \\psi$', '$\\varphi \\to \\chi$', '$\\psi \\to \\chi$'], schema: { prem: ['\\varphi \\lor \\psi', '\\varphi \\to \\chi', '\\psi \\to \\chi'], concl: '\\chi' }, group: 'elim', what: 'Por casos: si cada miembro de la disyunción lleva a $\\chi$, entonces $\\chi$.' },
  impI: { label: '→I', tex: '{\\to}\\mathrm{I}', slots: [], closes: true, schema: { prem: ['\\vdots'], concl: '\\varphi \\to \\psi', box: '\\varphi \\;\\cdots\\; \\psi' }, group: 'intro', what: 'Cierra la caja más interna: de la suposición $\\varphi$ y su última línea $\\psi$, obtienes $\\varphi \\to \\psi$.' },
  impE: { label: '→E', tex: '{\\to}\\mathrm{E}', slots: ['$\\varphi$', '$\\varphi \\to \\psi$'], schema: { prem: ['\\varphi', '\\varphi \\to \\psi'], concl: '\\psi' }, group: 'elim', what: 'Modus ponens: de $\\varphi$ y $\\varphi \\to \\psi$, obtienes $\\psi$.' },
  notI: { label: '¬I', tex: '\\lnot\\mathrm{I}', slots: [], closes: true, schema: { prem: ['\\vdots'], concl: '\\lnot\\varphi', box: '\\varphi \\;\\cdots\\; \\bot' }, group: 'intro', what: 'Cierra la caja más interna si termina en $\\bot$: obtienes la negación de su suposición.' },
  notE: { label: '¬E', tex: '\\lnot\\mathrm{E}', slots: ['$\\varphi$', '$\\lnot\\varphi$'], schema: { prem: ['\\varphi', '\\lnot\\varphi'], concl: '\\bot' }, group: 'elim', what: 'Una fórmula y su negación dan una contradicción, $\\bot$.' },
  botE: { label: '⊥E', tex: '\\bot\\mathrm{E}', slots: ['$\\bot$'], needsFormula: 'Fórmula que concluyes', schema: { prem: ['\\bot'], concl: '\\varphi' }, group: 'elim', what: 'De una contradicción se sigue cualquier fórmula (ex falso).' },
  dne: { label: '¬¬E', tex: '\\lnot\\lnot\\mathrm{E}', slots: ['$\\lnot\\lnot\\varphi$'], schema: { prem: ['\\lnot\\lnot\\varphi'], concl: '\\varphi' }, group: 'elim', what: 'La regla clásica: de $\\lnot\\lnot\\varphi$, $\\varphi$. Sin ella no se demuestra $p \\lor \\lnot p$.' },
};

export const ruleLabel = (r: Rule) => (r === 'premisa' ? 'premisa' : RULES[r].label);

export interface Box {
  start: number;
  /** última línea de la caja (si ya está cerrada) */
  end: number | null;
  /** línea que la cierra y descarga la suposición */
  by: number | null;
}

export interface Analysis {
  depth: number[];
  boxes: Box[];
  /** cajas abiertas, de la exterior a la interior: índice en boxes */
  open: number[];
}

/** Profundidad de cada línea y estructura de cajas de una demostración ya validada. */
export function analyze(lines: Line[]): Analysis {
  const depth: number[] = [];
  const boxes: Box[] = [];
  const open: number[] = [];
  lines.forEach((l, idx) => {
    const n = idx + 1;
    if (l.rule === 'sup') {
      boxes.push({ start: n, end: null, by: null });
      open.push(boxes.length - 1);
    } else if (l.rule === 'impI' || l.rule === 'notI') {
      const b = open.pop();
      if (b !== undefined) {
        boxes[b].end = n - 1;
        boxes[b].by = n;
      }
    }
    depth.push(open.length);
  });
  return { depth, boxes, open };
}

/** ¿Está la línea k dentro de una caja ya cerrada? Devuelve esa caja (la más exterior) o null. */
export function closedBoxOf(an: Analysis, k: number): Box | null {
  let found: Box | null = null;
  for (const b of an.boxes) if (b.end !== null && b.start <= k && k <= b.end && (!found || b.start < found.start)) found = b;
  return found;
}

export type StepResult = { ok: true; line: Line; note?: string } | { ok: false; msg: string };

const T = (f: F) => `$${toTex(f)}$`;

/**
 * Comprueba si aplicar `rule` citando `refs` (y con la fórmula `extra` si la regla la necesita) es un paso válido
 * en la posición siguiente de la demostración. Si no lo es, explica por qué.
 */
export function tryStep(lines: Line[], rule: Exclude<Rule, 'premisa'>, refs: number[], extra: F | null): StepResult {
  const an = analyze(lines);
  const n = lines.length + 1;
  const info = RULES[rule];
  for (const k of refs) {
    if (k < 1 || k >= n) return { ok: false, msg: `La línea ${k} no existe.` };
    const cb = closedBoxOf(an, k);
    if (cb)
      return {
        ok: false,
        msg: `La línea ${k} está dentro de la caja de las líneas ${cb.start} a ${cb.end}, que se cerró en la línea ${cb.by}: su suposición ya está descargada y nada de lo que hay dentro se puede usar fuera.`,
      };
  }
  if (refs.length < info.slots.length) return { ok: false, msg: `Faltan líneas: ${info.label} cita ${info.slots.length}.` };
  if (info.needsFormula && !extra) return { ok: false, msg: 'Falta la fórmula.' };
  const f = (k: number) => lines[k - 1].f;
  const ok = (concl: F, note?: string): StepResult => ({ ok: true, line: { f: concl, rule, refs }, note });

  switch (rule) {
    case 'sup':
      return ok(extra!);
    case 'copia':
      return ok(f(refs[0]));
    case 'andI':
      return ok(and(f(refs[0]), f(refs[1])));
    case 'andE1':
    case 'andE2': {
      const g = f(refs[0]);
      if (g.k !== 'and') return { ok: false, msg: `La línea ${refs[0]} no es una conjunción: es ${T(g)}. ∧E solo separa fórmulas de la forma $\\varphi \\land \\psi$.` };
      return ok(rule === 'andE1' ? g.a : g.b);
    }
    case 'orI1':
      return ok(or(f(refs[0]), extra!));
    case 'orI2':
      return ok(or(extra!, f(refs[0])));
    case 'orE': {
      const d = f(refs[0]);
      if (d.k !== 'or') return { ok: false, msg: `La primera línea debe ser una disyunción $\\varphi \\lor \\psi$, y la ${refs[0]} es ${T(d)}.` };
      let g = f(refs[1]);
      let h = f(refs[2]);
      if (g.k === 'imp' && h.k === 'imp' && eq(g.a, d.b) && eq(h.a, d.a)) [g, h] = [h, g];
      if (g.k !== 'imp' || h.k !== 'imp') return { ok: false, msg: 'Las otras dos líneas deben ser condicionales, uno para cada miembro de la disyunción: $\\varphi \\to \\chi$ y $\\psi \\to \\chi$.' };
      if (!eq(g.a, d.a) || !eq(h.a, d.b))
        return { ok: false, msg: `Los antecedentes deben ser los dos miembros de ${T(d)}: ${T(d.a)} y ${T(d.b)}. Has citado ${T(g)} y ${T(h)}.` };
      if (!eq(g.b, h.b)) return { ok: false, msg: `Los dos casos deben llegar a la misma conclusión, y llegan a ${T(g.b)} y a ${T(h.b)}.` };
      return ok(g.b);
    }
    case 'impE': {
      let a = f(refs[0]);
      let b = f(refs[1]);
      if (a.k === 'imp' && !(b.k === 'imp' && eq(b.a, a))) [a, b] = [b, a];
      if (b.k !== 'imp') return { ok: false, msg: `Ninguna de las dos líneas es un condicional: →E necesita $\\varphi$ y $\\varphi \\to \\psi$.` };
      if (!eq(b.a, a)) {
        if (eq(b.b, a))
          return { ok: false, msg: `Eso es afirmar el consecuente: de ${T(b)} y ${T(a)} no se sigue ${T(b.a)}. →E necesita el antecedente, ${T(b.a)}, no el consecuente.` };
        return { ok: false, msg: `El antecedente de ${T(b)} es ${T(b.a)}, pero la otra línea es ${T(a)}.` };
      }
      return ok(b.b);
    }
    case 'notE': {
      const a = f(refs[0]);
      const b = f(refs[1]);
      if ((b.k === 'not' && eq(b.a, a)) || (a.k === 'not' && eq(a.a, b))) return ok(BOT);
      return { ok: false, msg: `${T(a)} y ${T(b)} no son una fórmula y su negación.` };
    }
    case 'botE': {
      const a = f(refs[0]);
      if (a.k !== 'bot') return { ok: false, msg: `⊥E parte de una contradicción, $\\bot$, y la línea ${refs[0]} es ${T(a)}.` };
      return ok(extra!);
    }
    case 'dne': {
      const a = f(refs[0]);
      if (a.k !== 'not' || a.a.k !== 'not') return { ok: false, msg: `¬¬E necesita una doble negación $\\lnot\\lnot\\varphi$, y la línea ${refs[0]} es ${T(a)}.` };
      return ok(a.a.a);
    }
    case 'impI':
    case 'notI': {
      const bi = an.open[an.open.length - 1];
      if (bi === undefined) return { ok: false, msg: `No hay ninguna caja abierta: ${info.label} cierra una caja descargando su suposición, así que antes hay que suponer algo.` };
      const box = an.boxes[bi];
      const phi = f(box.start);
      const last = f(n - 1);
      const r = [box.start, n - 1];
      if (rule === 'impI') return { ok: true, line: { f: imp(phi, last), rule, refs: r } };
      if (last.k !== 'bot')
        return { ok: false, msg: `¬I solo cierra una caja que termina en $\\bot$, y la caja de la línea ${box.start} termina en ${T(last)}. Busca primero una contradicción (¬E) dentro de ella.` };
      return { ok: true, line: { f: not(phi), rule, refs: r } };
    }
  }
}

/** Aplica una demostración modelo, comprobándola paso a paso (lanza si algún paso no es válido). */
export function buildProof(premises: F[], steps: [Exclude<Rule, 'premisa'>, number[], string?][]): Line[] {
  const lines: Line[] = premises.map((f) => ({ f, rule: 'premisa', refs: [] }));
  for (const [rule, refs, extra] of steps) {
    const r = tryStep(lines, rule, refs, extra ? parse(extra) : null);
    if (!r.ok) throw new Error(`Paso ${lines.length + 1} de la solución: ${r.msg}`);
    lines.push(r.line);
  }
  return lines;
}

/* ------------------------------------------------------------------ */
/* Árbol de una línea (vista en árbol de la derivación)                */
/* ------------------------------------------------------------------ */

export interface TreeNode {
  f: F;
  /** etiqueta de la regla; vacía en las hojas */
  rule: string;
  kids: TreeNode[];
  /** hoja: premisa, suposición descargada (con su marca) o suposición abierta */
  leaf?: 'premisa' | 'descargada' | 'abierta';
  mark?: number;
}

/**
 * Convierte la línea k de una demostración Fitch en un árbol. Las líneas citadas varias veces se repiten (en un árbol
 * no se comparten), las suposiciones son hojas y llevan la marca de la regla que las descarga.
 */
export function toTree(lines: Line[], k: number): TreeNode {
  const an = analyze(lines);
  const marks = new Map<number, number>();
  let next = 1;
  an.boxes.forEach((b) => {
    if (b.by !== null) marks.set(b.start, 0);
  });
  // la marca de una descarga se numera en el orden de las líneas que descargan
  [...an.boxes].sort((a, b) => (a.by ?? 1e9) - (b.by ?? 1e9)).forEach((b) => {
    if (b.by !== null) marks.set(b.start, next++);
  });
  const rec = (n: number, depth: number): TreeNode => {
    const l = lines[n - 1];
    if (depth > 60) return { f: l.f, rule: '', kids: [] };
    if (l.rule === 'premisa') return { f: l.f, rule: '', kids: [], leaf: 'premisa' };
    if (l.rule === 'sup') return { f: l.f, rule: '', kids: [], leaf: marks.has(n) ? 'descargada' : 'abierta', mark: marks.get(n) };
    if (l.rule === 'copia') return rec(l.refs[0], depth + 1);
    if (l.rule === 'impI' || l.rule === 'notI') {
      const kid = rec(l.refs[1], depth + 1);
      return { f: l.f, rule: `${RULES[l.rule].tex}^{${marks.get(l.refs[0]) ?? ''}}`, kids: [kid] };
    }
    return { f: l.f, rule: RULES[l.rule].tex, kids: l.refs.map((r) => rec(r, depth + 1)) };
  };
  return rec(k, 0);
}

export function treeSize(t: TreeNode): number {
  return 1 + t.kids.reduce((s, c) => s + treeSize(c), 0);
}
