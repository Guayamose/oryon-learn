import { useMemo, useState, type ReactNode, type CSSProperties } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Button, Readout, Callout, RichText, Tex, useStepper, Player, useThemeTokens } from '@/widgets/kit';
import s from './l09.module.css';
import {
  parseProgram,
  ParseError,
  substB,
  markVarsB,
  simpB,
  texB,
  texE,
  codeB,
  codeE,
  imp,
  and,
  not,
  cmp,
  vr,
  num,
  check,
  stateTex,
  sameB,
  varTex,
  type Program,
  type Stmt,
  type BExpr,
  type Expr,
  type Check,
} from './lib';

/*
  Interactivo 1 de m01-l09: la postcondición viaja hacia atrás.
  Pregunta: ¿cómo se convierte un programa anotado en fórmulas que basta comprobar?
  El lector elige o escribe un programa con su precondición, su postcondición y los invariantes de sus bucles.
  La animación calcula wp de abajo arriba: cada asignación sustituye (en naranja, el hueco y lo que entra en él),
  cada condicional parte Q en dos ramas y las vuelve a juntar, y cada bucle se cambia por su invariante a cambio de
  dos o tres condiciones de verificación. Al final queda P ⇒ wp. Cada condición se comprueba con un resolvedor acotado
  (búsqueda exhaustiva en una caja de enteros) y, si falla, se muestra el contraejemplo.
*/

const PRESETS = [
  {
    id: 'div',
    label: 'División entera',
    src: `{ x ≥ 0 ∧ y > 0 }
q := 0;
r := x;
while r ≥ y
  inv x = q·y + r ∧ r ≥ 0
do
  r := r − y;
  q := q + 1
end
{ x = q·y + r ∧ 0 ≤ r < y }`,
  },
  {
    id: 'abs',
    label: 'Valor absoluto (condicional)',
    src: `{ true }
if x < 0 then
  y := −x
else
  y := x
end
{ y ≥ 0 ∧ (y = x ∨ y = −x) }`,
  },
  {
    id: 'swapbad',
    label: 'Intercambio con error',
    src: `{ x = a ∧ y = b }
x := y;
y := x
{ x = b ∧ y = a }`,
  },
  {
    id: 'swap',
    label: 'Intercambio simultáneo',
    src: `{ x = a ∧ y = b }
x, y := y, x
{ x = b ∧ y = a }`,
  },
  {
    id: 'sum',
    label: 'Suma 1 + 2 + … + n',
    src: `{ n ≥ 0 }
i := 0;
s := 0;
while i < n
  inv 2·s = i·(i + 1) ∧ i ≤ n
do
  i := i + 1;
  s := s + i
end
{ 2·s = n·(n + 1) }`,
  },
  {
    id: 'pow',
    label: 'Exponenciación rápida',
    src: `{ b ≥ 0 }
x := a;
y := b;
r := 1;
while y > 0
  inv y ≥ 0 ∧ r·x^y = a^b
do
  if y mod 2 = 1 then r := r·x end;
  x := x·x;
  y := y div 2
end
{ r = a^b }`,
  },
  {
    id: 'divtotal',
    label: 'División con variante (falla)',
    src: `{ x ≥ 0 ∧ y > 0 }
q := 0;
r := x;
while r ≥ y
  inv x = q·y + r ∧ r ≥ 0
  var r
do
  r := r − y;
  q := q + 1
end
{ x = q·y + r ∧ 0 ≤ r < y }`,
  },
] as const;

type PresetId = (typeof PRESETS)[number]['id'];

/* ------------------------------------------------------------------ */
/* Análisis: listado, huecos y fotogramas                              */
/* ------------------------------------------------------------------ */

type Part = { t: string; kw?: boolean };
type Row =
  | { kind: 'code'; parts: Part[]; ind: number; stmt: number }
  | { kind: 'ann'; label: string; tex: string; ind: number; stmt: number }
  | { kind: 'slot'; slot: number; ind: number; tag?: string };

interface Slot {
  f: BExpr;
  at: number;
  role?: 'post' | 'wp';
}

type VCKind = 'init' | 'exit' | 'pres' | 'bound';
interface VCItem {
  kind: VCKind;
  label: string;
  f: BExpr;
  at: number;
  res: Check;
}

type Detail =
  | { k: 'post'; q: BExpr }
  | { k: 'assign'; xs: string[]; es: Expr[]; q: BExpr; r: BExpr }
  | { k: 'skip'; q: BExpr }
  | { k: 'split'; b: BExpr; q: BExpr }
  | { k: 'join'; b: BExpr; r1: BExpr; r2: BExpr; r: BExpr }
  | { k: 'vc'; vc: number }
  | { k: 'bodypost'; I: BExpr; post: BExpr; vari: Expr | null; ghost?: string }
  | { k: 'looppre'; I: BExpr };

interface Frame {
  title: string;
  stmt?: number;
  slot?: number;
  d: Detail;
}

interface Analysis {
  pre: BExpr;
  rows: Row[];
  slots: Slot[];
  frames: Frame[];
  vcs: VCItem[];
}

class AnalysisError extends Error {}

const items = (c: Stmt): Stmt[] => (c.k === 'seq' ? c.ss : [c]);

function analyze(p: Program): Analysis {
  const rows: Row[] = [];
  const slots: Slot[] = [];
  const preOf = new Map<number, number>();
  const blocks = new Map<string, { pre: number; post: number }>();
  const newSlot = () => {
    slots.push({ f: { k: 'bool', v: true }, at: Infinity });
    return slots.length - 1;
  };

  function layoutBlock(c: Stmt, ind: number) {
    const first = newSlot();
    rows.push({ kind: 'slot', slot: first, ind });
    let cur = first;
    for (const st of items(c)) {
      preOf.set(st.id, cur);
      layoutStmt(st, ind);
      const nx = newSlot();
      rows.push({ kind: 'slot', slot: nx, ind });
      cur = nx;
    }
    return { pre: first, post: cur };
  }

  function layoutStmt(st: Stmt, ind: number) {
    switch (st.k) {
      case 'skip':
        rows.push({ kind: 'code', parts: [{ t: 'skip', kw: true }], ind, stmt: st.id });
        break;
      case 'assign':
        rows.push({ kind: 'code', parts: [{ t: `${st.xs.join(', ')} := ${st.es.map((e) => codeE(e)).join(', ')}` }], ind, stmt: st.id });
        break;
      case 'if':
        rows.push({ kind: 'code', parts: [{ t: 'if', kw: true }, { t: ` ${codeB(st.b)} ` }, { t: 'then', kw: true }], ind, stmt: st.id });
        blocks.set(`${st.id}t`, layoutBlock(st.t, ind + 1));
        rows.push({ kind: 'code', parts: [{ t: 'else', kw: true }], ind, stmt: st.id });
        blocks.set(`${st.id}e`, layoutBlock(st.e, ind + 1));
        rows.push({ kind: 'code', parts: [{ t: 'end', kw: true }], ind, stmt: st.id });
        break;
      case 'while':
        rows.push({ kind: 'code', parts: [{ t: 'while', kw: true }, { t: ` ${codeB(st.b)} ` }, { t: 'do', kw: true }], ind, stmt: st.id });
        if (st.inv) rows.push({ kind: 'ann', label: 'inv', tex: texB(st.inv), ind: ind + 1, stmt: st.id });
        if (st.vari) rows.push({ kind: 'ann', label: 'var', tex: texE(st.vari), ind: ind + 1, stmt: st.id });
        blocks.set(`${st.id}b`, layoutBlock(st.body, ind + 1));
        rows.push({ kind: 'code', parts: [{ t: 'end', kw: true }], ind, stmt: st.id });
        break;
      case 'seq':
        for (const d of st.ss) layoutStmt(d, ind);
        break;
    }
  }

  rows.push({ kind: 'slot', slot: -1, ind: 0, tag: 'P' });
  const top = layoutBlock(p.body, 0);
  slots[top.pre].role = 'wp';
  slots[top.post].role = 'post';
  // etiquetas de los huecos extremos
  for (const r of rows) if (r.kind === 'slot' && r.slot === top.pre) r.tag = 'wp';
  for (const r of rows) if (r.kind === 'slot' && r.slot === top.post) r.tag = 'Q';

  const frames: Frame[] = [];
  const vcs: VCItem[] = [];
  let ghosts = 0;
  const set = (slot: number, f: BExpr) => {
    slots[slot].f = f;
    slots[slot].at = frames.length - 1;
  };
  const addVC = (kind: VCKind, label: string, f: BExpr) => {
    vcs.push({ kind, label, f, at: frames.length, res: check(f) });
    return vcs.length - 1;
  };

  const blockPost = new Map<Stmt, number>();
  function computeBlock(c: Stmt) {
    const ss = items(c);
    for (let i = ss.length - 1; i >= 0; i--) {
      const st = ss[i];
      // el hueco posterior de st es el anterior de ss[i+1], o el final del bloque
      const post = i + 1 < ss.length ? preOf.get(ss[i + 1].id)! : blockPost.get(c)!;
      computeStmt(st, slots[post].f);
    }
  }

  function computeStmt(st: Stmt, q: BExpr) {
    const pre = preOf.get(st.id)!;
    switch (st.k) {
      case 'skip':
        frames.push({ title: 'skip: no cambia nada', stmt: st.id, slot: pre, d: { k: 'skip', q } });
        set(pre, q);
        return;
      case 'assign': {
        const m = Object.fromEntries(st.xs.map((x, i) => [x, st.es[i]]));
        const r = simpB(substB(q, m));
        frames.push({ title: `Asignación ${st.xs.join(', ')} := ${st.es.map((e) => codeE(e)).join(', ')}`, stmt: st.id, slot: pre, d: { k: 'assign', xs: st.xs, es: st.es, q, r } });
        set(pre, r);
        return;
      }
      case 'if': {
        const bt = blocks.get(`${st.id}t`)!;
        const be = blocks.get(`${st.id}e`)!;
        blockPost.set(st.t, bt.post);
        blockPost.set(st.e, be.post);
        frames.push({ title: 'Condicional: Q baja por las dos ramas', stmt: st.id, d: { k: 'split', b: st.b, q } });
        set(bt.post, q);
        set(be.post, q);
        computeBlock(st.e);
        computeBlock(st.t);
        const r1 = slots[bt.pre].f;
        const r2 = slots[be.pre].f;
        const r = simpB(and(imp(st.b, r1), imp(not(st.b), r2)));
        frames.push({ title: 'Condicional: se juntan las dos ramas', stmt: st.id, slot: pre, d: { k: 'join', b: st.b, r1, r2, r } });
        set(pre, r);
        return;
      }
      case 'while': {
        if (!st.inv) throw new AnalysisError('Cada while necesita su invariante: escribe «while b inv I do … end». La wp de un bucle no se obtiene por sustitución.');
        const I = st.inv;
        const body = blocks.get(`${st.id}b`)!;
        blockPost.set(st.body, body.post);
        frames.push({ title: 'Bucle: condición de salida', stmt: st.id, d: { k: 'vc', vc: addVC('exit', 'Salida del bucle', imp(and(I, not(st.b)), q)) } });
        const ghost = st.vari ? `v${ghosts++}` : undefined;
        const post = st.vari && ghost ? and(I, cmp('<', st.vari, vr(ghost))) : I;
        frames.push({ title: st.vari ? 'Bucle: el cuerpo restablece I y hace bajar la variante' : 'Bucle: el cuerpo debe restablecer el invariante', stmt: st.id, slot: body.post, d: { k: 'bodypost', I, post, vari: st.vari, ghost } });
        set(body.post, post);
        computeBlock(st.body);
        const rb = slots[body.pre].f;
        if (st.vari && ghost) {
          frames.push({ title: 'Bucle: la variante está acotada', stmt: st.id, d: { k: 'vc', vc: addVC('bound', 'Variante acotada', imp(and(I, st.b), cmp('≥', st.vari, num(0)))) } });
          frames.push({ title: 'Bucle: conservación y decrecimiento', stmt: st.id, d: { k: 'vc', vc: addVC('pres', 'Conservación y decrecimiento', imp(and(and(I, st.b), cmp('=', vr(ghost), st.vari)), rb)) } });
        } else {
          frames.push({ title: 'Bucle: conservación del invariante', stmt: st.id, d: { k: 'vc', vc: addVC('pres', 'Conservación', imp(and(I, st.b), rb)) } });
        }
        frames.push({ title: 'Bucle: su precondición es el invariante', stmt: st.id, slot: pre, d: { k: 'looppre', I } });
        set(pre, I);
        return;
      }
      case 'seq':
        return; // el analizador nunca anida secuencias
    }
  }

  frames.push({ title: 'Se parte de la postcondición Q', slot: top.post, d: { k: 'post', q: p.post } });
  set(top.post, p.post);
  blockPost.set(p.body, top.post);
  computeBlock(p.body);
  frames.push({ title: 'Condición inicial: P ⇒ wp', d: { k: 'vc', vc: addVC('init', 'Inicial: P ⇒ wp', imp(p.pre, slots[top.pre].f)) } });
  return { pre: p.pre, rows, slots, frames, vcs };
}

function analyzeSource(src: string): { a?: Analysis; error?: string } {
  try {
    return { a: analyze(parseProgram(src)) };
  } catch (e) {
    if (e instanceof ParseError) {
      const before = src.slice(0, e.pos);
      const line = before.split('\n').length;
      return { error: `Línea ${line}: ${e.message}.` };
    }
    if (e instanceof AnalysisError) return { error: e.message };
    throw e;
  }
}

/* ------------------------------------------------------------------ */
/* Presentación                                                        */
/* ------------------------------------------------------------------ */

const translateLabel = (s: string, en: boolean) => !en ? s : s
  .replace('skip: no cambia nada', 'skip: nothing changes')
  .replace('Asignación ', 'Assignment ').replace('Condicional: Q baja por las dos ramas', 'Conditional: Q flows down both branches')
  .replace('Condicional: se juntan las dos ramas', 'Conditional: the two branches join')
  .replace('Bucle: condición de salida', 'Loop: exit condition').replace('Bucle: el cuerpo restablece I y hace bajar la variante', 'Loop: the body restores I and decreases the variant')
  .replace('Bucle: el cuerpo debe restablecer el invariante', 'Loop: the body must restore the invariant')
  .replace('Bucle: la variante está acotada', 'Loop: the variant is bounded').replace('Bucle: conservación y decrecimiento', 'Loop: preservation and decrease')
  .replace('Bucle: conservación del invariante', 'Loop: invariant preservation').replace('Bucle: su precondición es el invariante', 'Loop: its precondition is the invariant')
  .replace('Se parte de la postcondición Q', 'Start from postcondition Q').replace('Condición inicial: P ⇒ wp', 'Initial condition: P ⇒ wp')
  .replace('Salida del bucle', 'Loop exit').replace('Variante acotada', 'Bounded variant').replace('Conservación y decrecimiento', 'Preservation and decrease').replace('Conservación', 'Preservation').replace('Inicial:', 'Initial:');
function statusOf(r: Check, en: boolean): { tone: 'ok' | 'bad'; text: string } {
  if (r.status === 'trivial') return { tone: 'ok', text: en ? 'simplifies to true' : 'se simplifica a V' };
  if (r.status === 'valid') return { tone: 'ok', text: `${en ? 'no counterexamples in' : 'sin contraejemplos en'} [−${r.D}, ${r.D}]^${r.vars.length}` };
  return { tone: 'bad', text: en ? 'fails' : 'falla' };
}

function VCCard({ vc, colors, locale }: { vc: VCItem; colors: string[]; locale: Locale }) {
  const en = locale === 'en';
  const st = statusOf(vc.res, en);
  const shown = simpB(vc.f);
  return (
    <div className={s.vc} data-status={st.tone}>
      <div className={s.vcHead}>
        <span>{translateLabel(vc.label, en)}</span>
        <span className={s.chip} data-tone={st.tone}>
          {st.text}
        </span>
      </div>
      <div className={s.vcBody}>
        <Tex>{shown.k === 'bool' ? texB(vc.f, { colors }) : texB(shown, { colors })}</Tex>
      </div>
      {vc.res.status === 'counter' && vc.res.cex && (
        <div className={s.cex}>
          {en ? 'Counterexample:' : 'Contraejemplo:'} <Tex>{stateTex(vc.res.cex, vc.res.vars)}</Tex>
        </div>
      )}
    </div>
  );
}

const DETAIL_TEXT: Record<VCKind, string> = {
  init: 'Lo que el programa necesita al empezar (la wp calculada) debe seguirse de lo que el contrato promete (P). Si esta implicación es válida, el programa anotado es correcto.',
  exit: 'Cuando la guarda es falsa el bucle termina: el invariante más la negación de la guarda tienen que implicar lo que viene después.',
  pres: 'Si el invariante y la guarda valen al empezar una vuelta, el invariante vuelve a valer al terminarla: es la wp del cuerpo respecto a I, calculada justo encima.',
  bound: 'Mientras el bucle sigue dando vueltas, la variante no puede ser negativa: así no puede bajar indefinidamente.',
};

export default function WpBackwards({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetId>('div');
  const [src, setSrc] = useState<string>(PRESETS[0].src);
  const [draft, setDraft] = useState<string>(PRESETS[0].src);
  const [editing, setEditing] = useState(false);
  const tokens = useThemeTokens();
  // naranja para la sustitución, azul para la guarda, magenta para lo recién calculado
  const colors = [tokens.viz[1], tokens.viz[0], tokens.viz[4]];

  const { a, error } = useMemo(() => analyzeSource(src), [src]);
  const draftError = useMemo(() => (editing && draft !== src ? analyzeSource(draft).error : undefined), [editing, draft, src]);
  const total = a?.frames.length ?? 1;
  const stepper = useStepper(total, { interval: 1700, startAtEnd: true });
  const k = Math.min(stepper.step, total - 1);

  const load = (text: string, play: boolean) => {
    setSrc(text);
    setDraft(text);
    const n = analyzeSource(text).a?.frames.length ?? 1;
    stepper.setPlaying(false);
    stepper.setStep(play ? 0 : n - 1);
    if (play) setTimeout(() => stepper.setPlaying(true), 50);
  };

  const reset = () => {
    setPreset('div');
    setEditing(false);
    load(PRESETS[0].src, false);
  };

  const frame = a?.frames[k];
  const visibleVCs = a ? a.vcs.filter((v) => v.at <= k) : [];
  const finished = a && k === total - 1;
  const failing = a ? a.vcs.filter((v) => v.res.status === 'counter') : [];

  const detail = (): ReactNode => {
    if (!a || !frame) return null;
    const d = frame.d;
    const tx = (f: BExpr) => <Tex>{texB(f, { colors })}</Tex>;
    switch (d.k) {
      case 'post':
        return (
          <>
            <div className={s.eq}>
              <span>Q</span>
              {tx(d.q)}
            </div>
            <p className={s.explain}>
              <RichText text={en ? 'The calculation starts at the end: what must hold before each command so that $Q$ holds on termination?' : 'El cálculo empieza por el final: la pregunta es qué tiene que ser cierto antes de cada orden para que, al terminar, valga $Q$.'} />
            </p>
          </>
        );
      case 'assign': {
        const m = Object.fromEntries(d.xs.map((x, i) => [x, d.es[i]]));
        const marked = substB(d.q, m, 0);
        const sim = d.xs.length > 1;
        return (
          <>
            <div className={s.eq}>
              <span>{en ? 'rule' : 'regla'}</span>
              <Tex>{String.raw`\operatorname{wp}(x := e,\ Q) = Q[e/x]`}</Tex>
              <span>Q</span>
              {tx(markVarsB(d.q, d.xs, 0))}
              <span>
                <Tex>{sim ? `Q[${d.es.map((e) => texE(e)).join(', ')}\\,/\\,${d.xs.map(varTex).join(', ')}]` : `Q[${texE(d.es[0])}/${varTex(d.xs[0])}]`}</Tex>
              </span>
              {tx(marked)}
              {!sameB(d.r, marked) && (
                <>
                  <span>{en ? 'simplified' : 'simplificada'}</span>
                  {tx(d.r)}
                </>
              )}
            </div>
            <p className={s.explain}>
              <RichText
                text={
                  en ? (sim
                    ? 'Simultaneous assignment: all variables are substituted **at once**, each by its expression evaluated in the previous state.'
                    : `Each occurrence of $${varTex(d.xs[0])}$ in $Q$ (orange) is replaced with $${texE(d.es[0])}$: what $Q$ says about $${varTex(d.xs[0])}$ afterwards must hold for $${texE(d.es[0])}$ beforehand.`) : sim
                    ? 'Asignación simultánea: todas las variables se sustituyen **a la vez**, cada una por su expresión, evaluadas en el estado anterior.'
                    : `Cada aparición de $${varTex(d.xs[0])}$ en $Q$ (en naranja) se cambia por $${texE(d.es[0])}$: lo que $Q$ dirá de $${varTex(d.xs[0])}$ después, lo tiene que decir antes de $${texE(d.es[0])}$.`
                }
              />
            </p>
          </>
        );
      }
      case 'skip':
        return (
          <div className={s.eq}>
            <span>{en ? 'rule' : 'regla'}</span>
            <Tex>{String.raw`\operatorname{wp}(\mathbf{skip},\ Q) = Q`}</Tex>
            <span>Q</span>
            {tx(d.q)}
          </div>
        );
      case 'split':
        return (
          <>
            <div className={s.eq}>
              <span>{en ? 'guard' : 'guarda'}</span>
              <Tex>{texB({ k: 'bmark', a: d.b, c: 1 }, { colors })}</Tex>
              <span>Q</span>
              {tx(d.q)}
            </div>
            <p className={s.explain}>
              <RichText text={en ? 'Both branches end at the same point, so both inherit $Q$ as their postcondition. Each is calculated separately, bottom up.' : 'Las dos ramas terminan en el mismo punto, así que las dos heredan $Q$ como postcondición. Cada una se calcula por separado, de abajo arriba.'} />
            </p>
          </>
        );
      case 'join': {
        const bm: BExpr = { k: 'bmark', a: d.b, c: 1 };
        return (
          <>
            <div className={s.eq}>
              <span>{en ? 'rule' : 'regla'}</span>
              <Tex>{String.raw`(b \Rightarrow \operatorname{wp}(C_1, Q)) \wedge (\neg b \Rightarrow \operatorname{wp}(C_2, Q))`}</Tex>
              <span>{en ? 'case b' : 'caso b'}</span>
              <Tex>{texB(imp(bm, d.r1), { colors })}</Tex>
              <span>{en ? 'case ¬b' : 'caso ¬b'}</span>
              <Tex>{texB(imp(not(bm), d.r2), { colors })}</Tex>
              <span>{en ? 'simplified' : 'simplificada'}</span>
              {tx(d.r)}
            </div>
            <p className={s.explain}>
              <RichText text={en ? 'The initial state selects the branch: if it satisfies the guard (blue), it needs the *then* branch’s wp; otherwise it needs the *else* branch’s.' : 'El estado inicial decide la rama: si cumple la guarda (en azul) necesita la wp de la rama *then*; si no, la de la rama *else*.'} />
            </p>
          </>
        );
      }
      case 'bodypost':
        return (
          <>
            <div className={s.eq}>
              <span>I</span>
              {tx(d.I)}
              {d.vari && d.ghost && (
                <>
                  <span>{en ? 'variant' : 'variante'}</span>
                  <Tex>{texE(d.vari)}</Tex>
                </>
              )}
              <span>{en ? 'body postcondition' : 'post. del cuerpo'}</span>
              {tx(d.post)}
            </div>
            <p className={s.explain}>
              <RichText
                text={
                  en ? (d.vari && d.ghost
                    ? `Total correctness: each iteration must restore $I$ and leave the variant below $${varTex(d.ghost)}$, its value at the start of the iteration (a ghost variable).`
                    : 'A loop’s wp is not obtained by substitution. It is replaced by a promise: the body, executed from a state satisfying $I$ and the guard, must restore $I$.') : d.vari && d.ghost
                    ? `Corrección total: cada vuelta debe restablecer $I$ y dejar la variante por debajo de $${varTex(d.ghost)}$, su valor al empezar la vuelta (una variable fantasma).`
                    : 'La wp de un bucle no se obtiene sustituyendo. Se cambia por una promesa: el cuerpo, ejecutado desde un estado con $I$ y la guarda, debe volver a $I$.'
                }
              />
            </p>
          </>
        );
      case 'looppre':
        return (
          <>
            <div className={s.eq}>
              <span>{en ? 'loop precondition' : 'pre del bucle'}</span>
              {tx(d.I)}
            </div>
            <p className={s.explain}>
              <RichText text={en ? 'With the loop conditions handled separately, the only requirement before the loop starts is its invariant. The calculation continues upward with $I$ as the preceding postcondition.' : 'Con las condiciones del bucle aparte, lo único que el bucle exige antes de empezar es su invariante. El cálculo sigue hacia arriba con $I$ como postcondición de lo anterior.'} />
            </p>
          </>
        );
      case 'vc': {
        const vc = a.vcs[d.vc];
        return (
          <>
            <VCCard vc={vc} colors={colors} locale={locale} />
            <p className={s.explain}>{en ? ({ init: 'The calculated wp required at program entry must follow from the contract’s promise P. If this implication is valid, the annotated program is correct.', exit: 'When the guard is false the loop terminates: the invariant and negated guard must imply what follows.', pres: 'If the invariant and guard hold at the start of an iteration, the invariant must hold again at its end: this is the body wp with respect to I, calculated just above.', bound: 'While the loop continues, the variant cannot be negative, so it cannot decrease indefinitely.' } as const)[vc.kind] : DETAIL_TEXT[vc.kind]}</p>
            {vc.res.status === 'counter' && vc.res.cex && (
              <p className={s.explain}>
                <RichText text={en ? `In $${stateTex(vc.res.cex, vc.res.vars)}$ the hypothesis is true and the conclusion false.` : `En $${stateTex(vc.res.cex, vc.res.vars)}$ la hipótesis es cierta y la conclusión es falsa.`} />
              </p>
            )}
          </>
        );
      }
    }
  };

  const slotFormula = (i: number) => {
    if (!a) return null;
    if (i === -1) return <Tex>{texB(a.pre, { colors })}</Tex>;
    const sl = a.slots[i];
    if (sl.at > k) return <span aria-hidden="true">?</span>;
    return <Tex>{texB(sl.f, { colors })}</Tex>;
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Play the calculation or advance step by step. Change or edit the program: break an invariant and see which condition fails.' : 'Reproduce el cálculo o avanza paso a paso. Cambia de programa o edítalo: rompe un invariante y mira qué condición falla.'}
      controls={
        <div className={s.bar} style={{ marginBottom: 0 }}>
          <div className={s.grow}>
            <Select
              label={en ? 'Program' : 'Programa'}
              value={preset}
              options={PRESETS.map((p) => ({ value: p.id, label: en ? ({ div: 'Integer division', abs: 'Absolute value (conditional)', swapbad: 'Swap with an error', swap: 'Simultaneous swap', sum: 'Sum 1 + 2 + … + n', pow: 'Fast exponentiation', divtotal: 'Division with variant (fails)' } as const)[p.id] : p.label }))}
              onChange={(id) => {
                setPreset(id);
                setEditing(false);
                load(PRESETS.find((p) => p.id === id)!.src, true);
              }}
            />
          </div>
          <Button
            onClick={() => {
              setDraft(src);
              setEditing(!editing);
            }}
          >
            {editing ? (en ? 'Close editor' : 'Cerrar el editor') : en ? 'Edit program' : 'Editar el programa'}
          </Button>
        </div>
      }
      readouts={
        a && (
          <>
            <Readout label={en ? 'Step' : 'Paso'} value={`${k + 1} ${en ? 'of' : 'de'} ${total}`} />
            <Readout label={en ? 'Verification conditions' : 'Condiciones de verificación'} value={`${a.vcs.length - failing.length} ${en ? 'of' : 'de'} ${a.vcs.length} ${en ? 'without counterexample' : 'sin contraejemplo'}`} emphasis={!!finished && failing.length === 0} />
            {finished && (
              <Callout tone={failing.length ? 'warn' : 'good'}>
                <RichText
                  text={
                    en ? (failing.length
                      ? `“${translateLabel(failing[0].label, true)}” fails. A concrete counterexample identifies the state that breaks the chain: correct the invariant, guard or program.`
                      : 'All conditions pass. Trivial ones close by simplification; the rest by exhaustive search in an integer box, which is not a proof: the Z3 lab proves them for all $\\Z$.') : failing.length
                      ? `Falla «${failing[0].label}». Un contraejemplo concreto dice qué estado rompe la cadena: corrige el invariante, la guarda o el programa.`
                      : 'Todas las condiciones pasan. Las triviales se cierran por simplificación; el resto, por búsqueda exhaustiva en una caja de enteros, que no es una demostración: en el laboratorio de Z3 se demuestran para todo $\\Z$.'
                  }
                />
              </Callout>
            )}
          </>
        )
      }
    >
      <div className={s.cq}>
        {editing && (
          <div style={{ marginBottom: 'var(--s-3)' }}>
            <textarea className={s.editor} value={draft} spellCheck={false} onChange={(e) => setDraft(e.target.value)} aria-label={en ? 'Annotated program' : 'Programa anotado'} />
            <div className={s.bar} style={{ marginTop: 'var(--s-2)', marginBottom: 0 }}>
              <Button variant="primary" onClick={() => load(draft, true)} disabled={!!draftError || draft === src}>
                {en ? 'Apply and animate' : 'Aplicar y animar'}
              </Button>
              <span className={s.muted}>
                {en ? 'Syntax:' : 'Sintaxis:'} <code>x := e</code>, <code>x, y := e, f</code>, <code>if b then … else … end</code>, <code>while b inv I var V do … end</code>; {en ? 'operators' : 'operadores'} <code>+ − * div mod ^</code>, <code>= ≠ &lt; ≤</code> ({en ? 'or' : 'o'} <code>!= &lt;=</code>), <code>∧ ∨ ¬ ⇒</code> ({en ? 'or' : 'o'} <code>&amp;&amp; || ! =&gt;</code>), <code>fact(n)</code>.
              </span>
            </div>
            {draftError && <div className={s.error}>{en ? draftError.replace('Línea', 'Line').replace('carácter inesperado', 'unexpected character').replace('se esperaba', 'expected').replace('y aparece', 'but found').replace('el final', 'end of input').replace('Cada while necesita su invariante: escribe «while b inv I do … end». La wp de un bucle no se obtiene por sustitución.', 'Every while needs an invariant: write «while b inv I do … end». A loop’s wp is not obtained by substitution.') : draftError}</div>}
          </div>
        )}
        {error && <Callout tone="warn">{error}</Callout>}
        {a && (
          <>
            <div style={{ marginBottom: 'var(--s-3)' }}>
              <Player locale={locale} stepper={stepper} label={(i) => translateLabel(a.frames[Math.min(i, total - 1)]?.title ?? '', en)} />
            </div>
            <div className={s.cols}>
              <div className={s.card}>
                <div className={s.cardTitle}>
                  <span>{en ? 'Annotated program' : 'Programa anotado'}</span>
                  <span>{en ? 'read bottom up' : 'se lee de abajo arriba'}</span>
                </div>
                <div className={s.listing}>
                  {a.rows.map((r, i) => {
                    if (r.kind === 'code')
                      return (
                        <div key={i} className={s.row} style={{ '--ind': r.ind } as CSSProperties}>
                          <span className={s.tag} />
                          <span className={s.code} data-active={frame?.stmt === r.stmt || undefined}>
                            {r.parts.map((p, j) =>
                              p.kw ? (
                                <span key={j} className={s.kw}>
                                  {p.t}
                                </span>
                              ) : (
                                <span key={j}>{p.t}</span>
                              ),
                            )}
                          </span>
                        </div>
                      );
                    if (r.kind === 'ann')
                      return (
                        <div key={i} className={s.row} style={{ '--ind': r.ind } as CSSProperties}>
                          <span className={s.tag} />
                          <span className={s.annot}>
                            <span className={s.kw}>{r.label}</span>
                            <Tex>{r.tex}</Tex>
                          </span>
                        </div>
                      );
                    const sl = r.slot >= 0 ? a.slots[r.slot] : null;
                    const filled = r.slot === -1 || (sl && sl.at <= k);
                    return (
                      <div key={i} className={s.row} style={{ '--ind': r.ind } as CSSProperties}>
                        <span className={s.tag}>{r.tag ?? ''}</span>
                        <span
                          className={s.slot}
                          data-filled={filled || undefined}
                          data-fresh={(sl && sl.at === k && sl.role !== 'post') || undefined}
                          data-given={(sl?.role === 'post' && filled) || undefined}
                          data-spec={r.slot === -1 || undefined}
                        >
                          {slotFormula(r.slot)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--s-3)', minWidth: 0 }}>
                <div className={s.card}>
                  <div className={s.cardTitle}>
                    <span>{en ? 'This step' : 'Este paso'}</span>
                    <span>{translateLabel(frame?.title ?? '', en)}</span>
                  </div>
                  {detail()}
                </div>
                <div className={s.card}>
                  <div className={s.cardTitle}>
                    <span>{en ? 'Verification conditions' : 'Condiciones de verificación'}</span>
                    <span>{visibleVCs.length ? `${visibleVCs.length} ${en ? 'of' : 'de'} ${a.vcs.length}` : en ? 'none yet' : 'aún ninguna'}</span>
                  </div>
                  <div className={s.vcList}>
                    {visibleVCs.length === 0 && <span className={s.muted}>{en ? 'They appear at each loop and, at the end, the initial condition.' : 'Aparecen al cruzar cada bucle y, al final, la condición inicial.'}</span>}
                    {visibleVCs.map((v, i) => (
                      <VCCard key={i} vc={v} colors={colors} locale={locale} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </Widget>
  );
}
