import { useMemo, useState, type DragEvent, type KeyboardEvent } from 'react';
import { Widget, Select, Segmented, Toggle, Button, Tex, RichText, useStepper, Player } from '@/widgets/kit';
import s from './l04.module.css';
import { deductionError, localizedRule } from './deduction-en';
import {
  parse,
  toTex,
  toText,
  eq,
  entails,
  subformulas,
  not,
  BOT,
  RULES,
  analyze,
  closedBoxOf,
  tryStep,
  buildProof,
  toTree,
  treeSize,
  ruleLabel,
  size,
  type F,
  type Line,
  type Rule,
  type TreeNode,
} from './lib';

type R = Exclude<Rule, 'premisa'>;
type Step = [R, number[], string?];

interface Problem {
  id: string;
  label: string;
  premises: string[];
  goal: string;
  /** pasos ya dados al abrir el problema (para que el estado inicial enseñe algo) */
  initial?: Step[];
  solution?: Step[];
}

const PROBLEMS: Problem[] = [
  {
    id: 'contra',
    label: 'Contrarrecíproco',
    premises: [],
    goal: '(p -> q) -> (~q -> ~p)',
    initial: [
      ['sup', [], 'p -> q'],
      ['sup', [], '~q'],
      ['sup', [], 'p'],
      ['impE', [3, 1]],
    ],
    solution: [
      ['sup', [], 'p -> q'],
      ['sup', [], '~q'],
      ['sup', [], 'p'],
      ['impE', [3, 1]],
      ['notE', [4, 2]],
      ['notI', []],
      ['impI', []],
      ['impI', []],
    ],
  },
  { id: 'conm', label: 'Conmutar la conjunción', premises: ['p & q'], goal: 'q & p', solution: [['andE2', [1]], ['andE1', [1]], ['andI', [2, 3]]] },
  {
    id: 'silog',
    label: 'Silogismo hipotético',
    premises: ['p -> q', 'q -> r'],
    goal: 'p -> r',
    solution: [['sup', [], 'p'], ['impE', [3, 1]], ['impE', [4, 2]], ['impI', []]],
  },
  {
    id: 'disy',
    label: 'Silogismo disyuntivo',
    premises: ['p | q', '~p'],
    goal: 'q',
    solution: [['sup', [], 'p'], ['notE', [3, 2]], ['botE', [4], 'q'], ['impI', []], ['sup', [], 'q'], ['impI', []], ['orE', [1, 6, 8]]],
  },
  {
    id: 'dm1',
    label: 'De Morgan: ¬p ∧ ¬q ⊢ ¬(p ∨ q)',
    premises: ['~p & ~q'],
    goal: '~(p | q)',
    solution: [
      ['sup', [], 'p | q'],
      ['sup', [], 'p'],
      ['andE1', [1]],
      ['notE', [3, 4]],
      ['impI', []],
      ['sup', [], 'q'],
      ['andE2', [1]],
      ['notE', [7, 8]],
      ['impI', []],
      ['orE', [2, 6, 10]],
      ['notI', []],
    ],
  },
  {
    id: 'dm2',
    label: 'De Morgan: ¬(p ∨ q) ⊢ ¬p ∧ ¬q',
    premises: ['~(p | q)'],
    goal: '~p & ~q',
    solution: [['sup', [], 'p'], ['orI1', [2], 'q'], ['notE', [3, 1]], ['notI', []], ['sup', [], 'q'], ['orI2', [6], 'p'], ['notE', [7, 1]], ['notI', []], ['andI', [5, 9]]],
  },
  {
    id: 'lem',
    label: 'Tercero excluido (clásica)',
    premises: [],
    goal: 'p | ~p',
    solution: [['sup', [], '~(p | ~p)'], ['sup', [], 'p'], ['orI1', [2], '~p'], ['notE', [3, 1]], ['notI', []], ['orI2', [5], 'p'], ['notE', [6, 1]], ['notI', []], ['dne', [8]]],
  },
  { id: 'reciproco', label: 'El recíproco: p → q ⊢ q → p', premises: ['p -> q'], goal: 'q -> p' },
  { id: 'libre', label: 'Tu propio enunciado', premises: ['p -> q', 'q -> r'], goal: 'p -> r' },
];

const GROUPS: { label: string; rules: R[] }[] = [
  { label: 'Introducir', rules: ['andI', 'orI1', 'orI2', 'impI', 'notI'] },
  { label: 'Eliminar', rules: ['andE1', 'andE2', 'orE', 'impE', 'notE', 'botE'] },
  { label: 'Otras', rules: ['sup', 'copia', 'dne'] },
];

const INITIAL_PROBLEM = 'contra';
const INITIAL_RULE: R = 'notE';

function startLines(p: Problem, premises: F[]): Line[] {
  try {
    return buildProof(premises, p.initial ?? []);
  } catch {
    return premises.map((f) => ({ f, rule: 'premisa' as const, refs: [] }));
  }
}

function parseCustom(src: string): { premises: F[]; goal: F } {
  const parts = src.split(/\|-|⊢/);
  if (parts.length !== 2) throw new Error('Escribe «premisas ⊢ objetivo» (con ⊢ o |-), por ejemplo: p -> q, q -> r |- p -> r');
  const left = parts[0].trim();
  const premises = left ? left.split(',').map((x) => parse(x)) : [];
  return { premises, goal: parse(parts[1]) };
}

const justTex = (l: Line, en = false) => {
  if (l.rule === 'premisa') return en ? 'premise' : 'premisa';
  if (l.rule === 'sup') return en ? 'assumption' : 'suposición';
  const lab = en && l.rule === 'copia' ? 'copy' : ruleLabel(l.rule);
  if (l.rule === 'impI' || l.rule === 'notI') return `${lab} ${l.refs[0]}-${l.refs[1]}`;
  return `${lab} ${l.refs.join(', ')}`;
};

/** Esquema de una regla en TeX: premisas sobre la raya y conclusión debajo; las de caja dibujan la caja. */
function schemaTex(r: R, en: boolean): string {
  const info = localizedRule(r, en);
  if (r === 'sup') return String.raw`\begin{array}{|l} \varphi \\ \hline \;\vdots \end{array}`;
  if (info.closes) {
    const [a, b] = r === 'impI' ? ['\\varphi', '\\psi'] : ['\\varphi', '\\bot'];
    return String.raw`\dfrac{\begin{array}{|l} ${a} \\ \hline \;\vdots \\ ${b} \end{array}}{${info.schema.concl}}\;${info.tex}`;
  }
  return String.raw`\dfrac{${info.schema.prem.join(' \\qquad ')}}{${info.schema.concl}}\;${info.tex}`;
}

function TreeView({ t, en }: { t: TreeNode; en: boolean }) {
  if (!t.kids.length) {
    return (
      <span className={s.tleaf} data-kind={t.leaf}>
        <Tex>{t.leaf === 'descargada' ? `[${toTex(t.f)}]^{${t.mark}}` : toTex(t.f)}</Tex>
      </span>
    );
  }
  return (
    <div className={s.tnode}>
      <div className={s.tprem}>
        {t.kids.map((k, i) => (
          <TreeView key={i} t={k} en={en} />
        ))}
      </div>
      <div className={s.tbar}>
        <span className={s.tlabel}>
          <Tex>{en ? t.rule.replace('copia', 'copy') : t.rule}</Tex>
        </span>
      </div>
      <div className={s.tconcl}>
        <Tex>{toTex(t.f)}</Tex>
      </div>
    </div>
  );
}

/**
 * Interactivo 3 de m01-l04: constructor de demostraciones en deducción natural (estilo Fitch, con vista en árbol).
 * El lector elige una regla, rellena sus huecos tocando o arrastrando líneas y ve en vivo si el paso es válido y por
 * qué. Las suposiciones abiertas están en rojo hasta que →I o ¬I las descargan; las líneas de una caja cerrada quedan
 * atenuadas y citarlas se rechaza con una explicación. Para la línea seleccionada se muestra de qué suposiciones depende
 * y se comprueba con la tabla de verdad que es consecuencia de ellas: la corrección del sistema, línea a línea.
 */
export default function NaturalDeductionBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [pid, setPid] = useState(INITIAL_PROBLEM);
  const [customSrc, setCustomSrc] = useState('p -> q, q -> r |- p -> r');
  const problem = PROBLEMS.find((p) => p.id === pid)!;

  const custom = useMemo(() => {
    try {
      return { ...parseCustom(customSrc), error: null as string | null };
    } catch (e) {
      return { premises: [] as F[], goal: null as F | null, error: (e as Error).message };
    }
  }, [customSrc]);

  const premises: F[] = pid === 'libre' ? custom.premises : problem.premises.map(parse);
  const goal: F | null = pid === 'libre' ? custom.goal : parse(problem.goal);

  const [lines, setLines] = useState<Line[]>(() => startLines(PROBLEMS[0], []));
  const [rule, setRule] = useState<R | null>(INITIAL_RULE);
  const [slots, setSlots] = useState<(number | null)[]>([null, null]);
  const [text, setText] = useState('');
  const [view, setView] = useState<'fitch' | 'arbol'>('fitch');
  const [picked, setPicked] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'good' | 'bad'; msg: string } | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);
  const [showSol, setShowSol] = useState(false);
  const [over, setOver] = useState<number | null>(null);

  const solution = useMemo(() => {
    if (!problem.solution || pid === 'libre') return null;
    try {
      return buildProof(premises, problem.solution);
    } catch (e) {
      return null;
    }
  }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps
  const solSteps = solution ? solution.length - premises.length : 0;
  const stepper = useStepper(solSteps + 1, { interval: 950 });

  const shown: Line[] = showSol && solution ? solution.slice(0, premises.length + stepper.step) : lines;
  const an = analyze(shown);
  const n = shown.length + 1;

  const semantic = goal ? entails(premises, goal) : null;
  const done = !!goal && an.open.length === 0 && shown.some((l, i) => an.depth[i] === 0 && eq(l.f, goal));
  const openAssumptions = an.open.map((b) => an.boxes[b].start);
  const classical = shown.filter((l) => l.rule === 'dne').length;

  const loadProblem = (id: string) => {
    const p = PROBLEMS.find((q) => q.id === id)!;
    const prem = id === 'libre' ? custom.premises : p.premises.map(parse);
    setPid(id);
    setLines(startLines(p, prem));
    setRule(null);
    setSlots([]);
    setText('');
    setPicked(null);
    setFeedback(null);
    setFresh(null);
    setShowSol(false);
    stepper.reset();
  };

  const chooseRule = (r: R) => {
    if (showSol) return;
    if (rule === r) {
      setRule(null);
      setSlots([]);
      return;
    }
    setRule(r);
    // conserva las líneas ya elegidas si caben en los huecos de la nueva regla
    const k = RULES[r].slots.length;
    const keep = slots.filter((x): x is number => x !== null).slice(0, k);
    setSlots(Array.from({ length: k }, (_, i) => keep[i] ?? null));
    setFeedback(null);
  };

  const pickLine = (k: number) => {
    setPicked(k);
    if (showSol || !rule) return;
    const need = RULES[rule].slots.length;
    if (!need) return;
    const cur = slots.length === need ? [...slots] : Array.from({ length: need }, (_, i) => slots[i] ?? null);
    const at = cur.indexOf(k);
    if (at >= 0) cur[at] = null;
    else {
      const empty = cur.indexOf(null);
      cur[empty >= 0 ? empty : need - 1] = k;
    }
    setSlots(cur);
    setFeedback(null);
  };

  const dropOn = (slot: number, e: DragEvent) => {
    e.preventDefault();
    setOver(null);
    const k = Number(e.dataTransfer.getData('text/plain'));
    if (!rule || !Number.isFinite(k) || k < 1) return;
    const cur = Array.from({ length: RULES[rule].slots.length }, (_, i) => slots[i] ?? null);
    const prev = cur.indexOf(k);
    if (prev >= 0) cur[prev] = null;
    cur[slot] = k;
    setSlots(cur);
    setPicked(k);
  };

  let extra: F | null = null;
  let extraErr: string | null = null;
  if (rule && RULES[rule].needsFormula) {
    try {
      extra = text.trim() ? parse(text) : null;
    } catch (e) {
      extraErr = (e as Error).message;
    }
  }

  const info = rule ? localizedRule(rule, en) : null;
  const filled = slots.filter((x): x is number => x !== null);
  const ready = !!info && filled.length === info.slots.length && (!info.needsFormula || !!extra);
  const preview = ready && rule ? tryStep(shown, rule, filled, extra) : null;

  const apply = () => {
    if (!rule || !preview || showSol) return;
    if (!preview.ok) {
      setFeedback({ tone: 'bad', msg: deductionError(preview.msg, en) });
      return;
    }
    const next = [...lines, preview.line];
    setLines(next);
    setFresh(next.length);
    setPicked(next.length);
    const r = preview.line;
    const msg =
      r.rule === 'impI' || r.rule === 'notI'
        ? (en ? `Line ${next.length}: ${toTex(r.f)}$. The assumption on line ${r.refs[0]} is discharged and box ${r.refs[0]}-${r.refs[1]} is closed.` : `Línea ${next.length}: ${toTex(r.f)}$. La suposición de la línea ${r.refs[0]} queda descargada y la caja ${r.refs[0]}-${r.refs[1]}, cerrada.`)
        : r.rule === 'sup'
          ? (en ? `Line ${next.length}: assume ${toTex(r.f)}$ and open a box.` : `Línea ${next.length}: supones ${toTex(r.f)}$ y se abre una caja.`)
          : (en ? `Line ${next.length}: ${toTex(r.f)}$ by ${localizedRule(r.rule as R, en).label}.` : `Línea ${next.length}: ${toTex(r.f)}$ por ${RULES[r.rule as R].label}.`);
    setFeedback({ tone: 'good', msg });
    setRule(null);
    setSlots([]);
  };

  const undo = () => {
    if (showSol || lines.length <= premises.length) return;
    setLines(lines.slice(0, -1));
    setSlots([]);
    setFeedback(null);
    setFresh(null);
    setPicked(null);
  };

  const reset = () => {
    setCustomSrc('p -> q, q -> r |- p -> r');
    setPid(INITIAL_PROBLEM);
    setLines(startLines(PROBLEMS[0], []));
    setRule(INITIAL_RULE);
    setSlots([null, null]);
    setText('');
    setView('fitch');
    setPicked(null);
    setFeedback(null);
    setFresh(null);
    setShowSol(false);
    stepper.reset();
  };

  // sugerencias de fórmulas: subfórmulas del enunciado, algunas negaciones y ⊥
  const chips = useMemo(() => {
    const base = subformulas(goal ? [...premises, goal] : premises);
    const extraNeg = base.filter((f) => size(f) <= 4 && f.k !== 'not').map(not);
    const all: F[] = [];
    for (const f of [...base, ...extraNeg, BOT]) if (!all.some((g) => eq(g, f))) all.push(f);
    return all.sort((a, b) => size(a) - size(b)).slice(0, 12);
  }, [pid, customSrc]); // eslint-disable-line react-hooks/exhaustive-deps

  // dependencias de la línea seleccionada: suposiciones de las cajas que la contienen
  const sel = picked !== null && picked <= shown.length ? picked : null;
  const deps = sel
    ? an.boxes.filter((b) => b.start <= sel && sel <= (b.end ?? Infinity)).map((b) => b.start)
    : [];
  const depCheck = sel ? entails([...premises, ...deps.map((k) => shown[k - 1].f)], shown[sel - 1].f) : null;

  const treeLine = sel ?? shown.length;
  const tree = shown.length ? toTree(shown, treeLine) : null;
  const tooBig = tree ? treeSize(tree) > 70 : false;

  const gammaTex = premises.map(toTex).join(',\\; ');
  const goalTex = goal ? `${gammaTex}${gammaTex ? '\\;' : ''}\\vdash\\; ${toTex(goal)}` : '';

  const rowKey = (e: KeyboardEvent, k: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pickLine(k);
    }
  };

  const counterTxt =
    semantic && !semantic.ok
      ? Object.entries(semantic.counter)
          .map(([x, b]) => `$${x} = ${b ? 1 : 0}$`)
          .join(', ')
      : '';

  return (
    <Widget
      locale={locale}
      hint={en ? "Choose a rule, tap (or drag) the lines it cites, and press Apply. →I and ¬I close the innermost box." : "Elige una regla, toca (o arrastra) las líneas que cita y pulsa Aplicar. →I y ¬I cierran la caja más interna."}
      onReset={reset}
    >
      <div className={s.cq}>
      <div className={s.bar}>
        <div className={s.grow}>
          <Select label={en ? "Statement" : "Enunciado"} value={pid} onChange={loadProblem} options={PROBLEMS.map((p) => ({ value: p.id, label: en ? ({ contra: "Contrapositive", conm: "Commuting conjunction", silog: "Hypothetical syllogism", disy: "Disjunctive syllogism", dm1: "De Morgan: ¬p ∧ ¬q ⊢ ¬(p ∨ q)", dm2: "De Morgan: ¬(p ∨ q) ⊢ ¬p ∧ ¬q", lem: "Excluded middle (classical)", reciproco: "The converse: p → q ⊢ q → p", libre: "Your own statement" } as Record<string, string>)[p.id] : p.label }))} />
        </div>
        <Segmented
          label={en ? "View" : "Vista"}
          value={view}
          onChange={setView}
          options={[
            { value: 'fitch', label: en ? 'Fitch (boxes)' : 'Fitch (cajas)' },
            { value: 'arbol', label: en ? 'Tree' : 'Árbol' },
          ]}
        />
      </div>

      {pid === 'libre' && (
        <div style={{ marginBottom: 'var(--s-3)' }}>
          <input
            className={s.input}
            value={customSrc}
            onChange={(e) => {
              setCustomSrc(e.target.value);
              try {
                const c = parseCustom(e.target.value);
                setLines(c.premises.map((f) => ({ f, rule: 'premisa', refs: [] })));
                setFeedback(null);
                setPicked(null);
              } catch {
                /* el error se muestra debajo */
              }
            }}
            aria-label={en ? "Premises ⊢ goal" : "Premisas ⊢ objetivo"}
            spellCheck={false}
          />
          {custom.error && <div className={s.verdict} data-tone="bad">{deductionError(custom.error, en)}</div>}
        </div>
      )}

      <div className={s.statement}>
        <span className={s.statementLabel}>
          {goal ? (semantic?.ok ? (en ? 'Prove (the truth table confirms this is a logical consequence)' : 'Demuestra (es consecuencia lógica: la tabla de verdad lo confirma)') : (en ? 'Prove... if you can' : 'Demuestra... si puedes')) : (en ? 'Statement' : 'Enunciado')}
        </span>
        {goal && <Tex>{goalTex}</Tex>}
        {semantic && !semantic.ok && (
          <div className={s.verdict} data-tone="bad">
            <RichText
              text={en ? `This is not a logical consequence: with ${counterTxt} the premises are true and the goal false. By the **soundness** of the system, no derivation can reach it: there is nothing to search for.` : `No es consecuencia lógica: con ${counterTxt} las premisas son verdaderas y el objetivo falso. Por la **corrección** del sistema, ninguna derivación llegará a él: no hay nada que buscar.`}
            />
          </div>
        )}
      </div>

      <div className={s.cols}>
        <div className={s.card}>
          <div className={s.cardTitle}>
            <span>{view === 'fitch' ? (en ? 'Proof' : 'Demostración') : (en ? `Tree for line ${treeLine}` : `Árbol de la línea ${treeLine}`)}</span>
            <span>
              {openAssumptions.length ? (
                <span style={{ color: 'var(--danger-ink)' }}>
                  {openAssumptions.length === 1 ? (en ? '1 open assumption' : '1 suposición abierta') : (en ? `${openAssumptions.length} open assumptions` : `${openAssumptions.length} suposiciones abiertas`)}
                </span>
              ) : done ? (
                <span style={{ color: 'var(--success-ink)' }}>{en ? "Complete" : "Completa"}</span>
              ) : null}
            </span>
          </div>

          {view === 'fitch' ? (
            <div className={s.proof} role="list" aria-label={en ? "Proof lines" : "Líneas de la demostración"}>
              {shown.map((l, idx) => {
                const k = idx + 1;
                const containing = an.boxes.filter((b) => b.start <= k && k <= (b.end ?? Infinity));
                const dead = !!closedBoxOf(an, k);
                const box = l.rule === 'sup' ? an.boxes.find((b) => b.start === k) : undefined;
                const isOpen = !!box && box.end === null;
                const inSlot = filled.includes(k);
                return (
                  <div
                    key={k}
                    role="listitem"
                    tabIndex={0}
                    className={s.lineRow}
                    data-picked={inSlot || sel === k || undefined}
                    data-dead={dead || undefined}
                    data-fresh={fresh === k || undefined}
                    draggable={!showSol}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', String(k))}
                    onClick={() => pickLine(k)}
                    onKeyDown={(e) => rowKey(e, k)}
                    aria-label={`${en ? "Line" : "Línea"} ${k}: ${toText(l.f)}, ${justTex(l, en)}${dead ? (en ? ", in a closed box" : ", en una caja cerrada") : ""}`}
                  >
                    <span className={s.lineNo}>{k}</span>
                    <span className={s.bars} aria-hidden="true">
                      {containing.map((b) => (
                        <span key={b.start} className={s.vbar} data-open={b.end === null || undefined} />
                      ))}
                    </span>
                    <span className={s.lineF} data-sup={l.rule === 'sup' || undefined} data-open={isOpen || undefined}>
                      <Tex>{toTex(l.f)}</Tex>
                    </span>
                    <span className={s.just}>
                      {justTex(l, en)}
                      {box && (isOpen ? <span className={s.badge} data-tone="open">{en ? "open" : "abierta"}</span> : <span className={s.badge}>{en ? "discharged on" : "descargada en"} {box.by}</span>)}
                      {!box && done && goal && eq(l.f, goal) && an.depth[idx] === 0 && idx === shown.length - 1 && (
                        <span className={s.badge} data-tone="good">{en ? "goal" : "objetivo"}</span>
                      )}
                    </span>
                  </div>
                );
              })}
              {!showSol && !done && (
                <div className={s.nextRow}>
                  <span className={s.lineNo}>{n}</span>
                  <span className={s.bars} aria-hidden="true">
                    {an.open.map((b) => (
                      <span key={b} className={s.vbar} data-open />
                    ))}
                  </span>
                  <span style={{ paddingLeft: '0.3rem' }}>
                    {an.open.length ? (en ? `next line, inside ${an.open.length === 1 ? 'one box' : `${an.open.length} boxes`}` : `siguiente línea, dentro de ${an.open.length === 1 ? 'una caja' : `${an.open.length} cajas`}`) : (en ? 'next line' : 'siguiente línea')}
                  </span>
                </div>
              )}
            </div>
          ) : tree && !tooBig ? (
            <div className={s.treeWrap}>
              <div className={s.tree}>
                <TreeView t={tree} en={en} />
              </div>
              <div className={s.legendRow}>
                <span>
                  <Tex>{'[\\varphi]^k'}</Tex>
                  <span>
                    {en ? 'assumption discharged by the rule marked' : 'suposición descargada por la regla marcada con'} <Tex>{'k'}</Tex>
                  </span>
                </span>
                <span style={{ color: 'var(--danger-ink)' }}>{en ? 'in red: assumption still open' : 'en rojo: suposición aún abierta'}</span>
              </div>
            </div>
          ) : (
            <div className={s.empty}>{tree ? (en ? 'The tree for this line is too large to draw here.' : 'El árbol de esta línea es demasiado grande para dibujarlo aquí.') : (en ? 'There are no lines yet.' : 'Todavía no hay líneas.')}</div>
          )}

          <div className={s.stats}>
            <span>
              {en ? "Lines" : "Líneas"} <b>{shown.length}</b>
            </span>
            <span>
              {en ? 'Open assumptions' : 'Suposiciones abiertas'}{' '}
              <b style={{ color: openAssumptions.length ? 'var(--danger-ink)' : undefined }}>{openAssumptions.length ? openAssumptions.join(', ') : (en ? 'none' : 'ninguna')}</b>
            </span>
            {classical > 0 && (
              <span>
                {en ? "Classical rules (¬¬E)" : "Reglas clásicas (¬¬E)"} <b>{classical}</b>
              </span>
            )}
          </div>
          {sel && depCheck && (
            <div className={s.verdict} data-tone={depCheck.ok ? 'good' : 'bad'}>
              <RichText
                text={`${en ? "Line" : "Línea"} ${sel}: ${
                  deps.length
                    ? (en ? `depends on ${deps.length === 1 ? `assumption ${deps[0]}` : `assumptions ${deps.join(', ')}`}${premises.length ? ' and the premises' : ''}` : `depende de ${deps.length === 1 ? `la suposición ${deps[0]}` : `las suposiciones ${deps.join(', ')}`}${premises.length ? ' y de las premisas' : ''}`)
                    : premises.length
                      ? (en ? 'depends on no assumptions, only on the premises' : 'no depende de ninguna suposición, solo de las premisas')
                      : (en ? 'depends on no assumptions' : 'no depende de ninguna suposición')
                }. ${
                  depCheck.ok ? (en ? 'Truth table' : 'Tabla de verdad') : (en ? 'Warning' : 'Atención')
                }: $${[...premises.map(toTex), ...deps.map((d) => toTex(shown[d - 1].f))].join(',\\,') || '\\varnothing'} ${depCheck.ok ? '\\models' : '\\not\\models'} ${toTex(shown[sel - 1].f)}$.`}
              />
            </div>
          )}
          {done && (
            <div className={s.verdict} data-tone="good">
              <RichText
                text={en ? `Proof complete in ${shown.length} lines, with no open assumptions: ${goalTex}$.${classical ? ' It uses the classical rule ¬¬E: it is not valid in intuitionistic logic.' : ''}` : `Demostración completa en ${shown.length} líneas, sin suposiciones abiertas: ${goalTex}$.${classical ? ' Usa la regla clásica ¬¬E: no vale en lógica intuicionista.' : ''}`}
              />
            </div>
          )}
        </div>

        <div className={s.card}>
          {showSol && solution ? (
            <>
              <div className={s.cardTitle}>
                <span>{en ? "A solution" : "Una solución"}</span>
              </div>
              <Player locale={locale} stepper={stepper} label={(k) => (k === 0 ? (en ? 'start' : 'inicio') : (en ? `step ${k} of ${solSteps}` : `paso ${k} de ${solSteps}`))} />
              <div className={s.what} style={{ marginTop: 'var(--s-3)' }}>
                {stepper.step > 0 ? (
                  <RichText
                    text={`${en ? 'Line' : 'Línea'} ${premises.length + stepper.step}: ${justTex(solution[premises.length + stepper.step - 1], en)}. ${
                      localizedRule(solution[premises.length + stepper.step - 1].rule as R, en)?.what ?? ''
                    }`}
                  />
                ) : (
                  (en ? 'Play the proof step by step. Then turn off “See a solution” and construct it yourself.' : 'Reproduce la demostración paso a paso. Después desactiva «Ver una solución» y constrúyela tú.')
                )}
              </div>
            </>
          ) : (
            <>
              <div className={s.cardTitle}>
                <span>{en ? "Rules" : "Reglas"}</span>
              </div>
              <div className={s.rules}>
                {GROUPS.map((g) => (
                  <div key={g.label} className={s.ruleGroup}>
                    <span className={s.ruleGroupLabel}>{en ? ({ Introducir: "Introduce", Eliminar: "Eliminate", Otras: "Other" } as Record<string, string>)[g.label] : g.label}</span>
                    <div className={s.ruleBtns}>
                      {g.rules.map((r) => (
                        <button
                          key={r}
                          type="button"
                          className={s.ruleBtn}
                          data-active={rule === r || undefined}
                          onClick={() => chooseRule(r)}
                          aria-pressed={rule === r}
                          aria-label={`${en ? "Rule" : "Regla"} ${localizedRule(r, en).label}`}
                          title={localizedRule(r, en).label}
                        >
                          <Tex>{localizedRule(r, en).tex}</Tex>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {info && rule ? (
                <div style={{ marginTop: 'var(--s-3)', borderTop: '1px solid var(--line)', paddingTop: 'var(--s-2)' }}>
                  <div className={s.schema}>
                    <Tex display>{schemaTex(rule, en)}</Tex>
                  </div>
                  <div className={s.what}>
                    <RichText text={info.what} />
                  </div>
                  {info.slots.length > 0 && (
                    <div className={s.slots}>
                      {info.slots.map((shape, i) => {
                        const k = slots[i] ?? null;
                        return (
                          <button
                            key={i}
                            type="button"
                            className={s.slot}
                            data-filled={k !== null || undefined}
                            data-over={over === i || undefined}
                            onClick={() => {
                              const cur = [...slots];
                              cur[i] = null;
                              setSlots(cur);
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              setOver(i);
                            }}
                            onDragLeave={() => setOver(null)}
                            onDrop={(e) => dropOn(i, e)}
                            aria-label={k !== null ? (en ? `Slot ${i + 1}: line ${k}. Press to clear` : `Hueco ${i + 1}: línea ${k}. Pulsa para vaciarlo`) : (en ? `Slot ${i + 1}: tap a proof line` : `Hueco ${i + 1}: toca una línea de la demostración`)}
                          >
                            <span>
                              {k !== null && k <= shown.length ? (
                                <>
                                  <b>{k}</b>{' '}
                                  <Tex>{toTex(shown[k - 1].f)}</Tex>
                                </>
                              ) : (
                                <>
                                  {en ? "tap or drag a line" : "toca o arrastra una línea"} <RichText text={`(${shape})`} />
                                </>
                              )}
                            </span>
                            <span style={{ color: 'var(--ink-3)' }}>{k !== null ? '×' : ''}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {info.closes && (
                    <div className={s.slot} data-filled={an.open.length > 0 || undefined} style={{ cursor: 'default' }}>
                      <span>
                        {an.open.length ? (
                          <>
                            {en ? "current box: lines" : "caja actual: líneas"} <b>{an.boxes[an.open[an.open.length - 1]].start}</b> {en ? "to" : "a"} <b>{shown.length}</b>
                          </>
                        ) : (
                          (en ? 'no box is open' : 'no hay ninguna caja abierta')
                        )}
                      </span>
                      <span />
                    </div>
                  )}
                  {info.needsFormula && (
                    <div style={{ marginTop: 'var(--s-2)' }}>
                      <label className={s.statementLabel}>
                        <RichText text={info.needsFormula} />
                      </label>
                      <input
                        className={s.input}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') apply();
                        }}
                        placeholder="p -> q, ~p, p & q, p | q"
                        aria-label={info.needsFormula.replace(/\$[^$]*\$/g, '').trim() || (en ? 'Formula' : 'Fórmula')}
                        spellCheck={false}
                      />
                      <div className={s.chips}>
                        {chips.map((c) => (
                          <button
                            key={toText(c)}
                            type="button"
                            className={s.chip}
                            data-active={(extra && eq(extra, c)) || undefined}
                            onClick={() => setText(toText(c))}
                          >
                            <Tex>{toTex(c)}</Tex>
                          </button>
                        ))}
                      </div>
                      {extraErr && <div className={s.verdict} data-tone="bad">{deductionError(extraErr, en)}</div>}
                    </div>
                  )}
                  <div className={s.verdict} data-tone={preview ? (preview.ok ? 'good' : 'bad') : undefined}>
                    {preview ? (
                      preview.ok ? (
                        <RichText
                          text={`${en ? "Can apply: line" : "Se puede aplicar: la línea"} ${n} ${en ? "will be" : "será"} $${toTex(preview.line.f)}$${
                            info.closes ? (en ? `, and the assumption on line ${preview.line.refs[0]} will be discharged` : `, y se descargará la suposición de la línea ${preview.line.refs[0]}`) : ''
                          }.`}
                        />
                      ) : (
                        <RichText text={`${en ? "Rejected" : "Rechazado"}. ${deductionError(preview.msg, en)}`} />
                      )
                    ) : (
                      <span>{info.slots.length && filled.length < info.slots.length ? (en ? 'Fill the slots with proof lines.' : 'Rellena los huecos con líneas de la demostración.') : (en ? 'Enter or choose a formula.' : 'Escribe o elige la fórmula.')}</span>
                    )}
                  </div>
                  <div className={s.row}>
                    <Button variant="primary" onClick={apply} disabled={!ready || done}>
                      {en ? "Apply" : "Aplicar"}
                    </Button>
                    <Button onClick={() => setSlots(slots.map(() => null))} disabled={!filled.length}>
                      {en ? "Clear slots" : "Vaciar huecos"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className={s.what} style={{ marginTop: 'var(--s-3)' }}>
                  {done
                    ? (en ? 'Goal reached. Switch to tree view to see the same derivation with assumptions as leaves.' : 'Objetivo alcanzado. Cambia a la vista en árbol para ver la misma derivación con las suposiciones como hojas.')
                    : (en ? 'Choose a rule. For a conditional, assume its antecedent (sup) and then close with →I.' : 'Elige una regla. Para un condicional, la estrategia es suponer su antecedente (sup) y cerrar luego con →I.')}
                </div>
              )}
              {feedback && (
                <div className={s.verdict} data-tone={feedback.tone}>
                  <RichText text={feedback.msg} />
                </div>
              )}
            </>
          )}

          <div className={s.row} style={{ marginTop: 'var(--s-3)', borderTop: '1px solid var(--line)', paddingTop: 'var(--s-2)' }}>
            <Button onClick={undo} disabled={showSol || lines.length <= premises.length}>
              {en ? "Undo" : "Deshacer"}
            </Button>
            {solution && (
              <Toggle
                label={en ? "See a solution" : "Ver una solución"}
                checked={showSol}
                onChange={(on) => {
                  setShowSol(on);
                  setPicked(null);
                  stepper.reset();
                  if (on) stepper.setPlaying(true);
                }}
              />
            )}
          </div>
        </div>
      </div>
      </div>
    </Widget>
  );
}
