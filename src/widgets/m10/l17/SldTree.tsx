import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, Legend, Player, Button, useStepper, useWidth, VIZ, r2 } from '@/widgets/kit';
import { parseProgram, parseClauses, buildSld, ParseError, type SldNode, type Clause } from './lib';

/*
  Interactivo 2 de m10-l17: árboles SLD.
  Pregunta: ¿qué árbol recorre Prolog al responder una consulta, en qué orden, y qué le hacen el orden de las
  cláusulas, la recursión por la izquierda y el corte?
  Datos: buildSld (lib.ts) construye el árbol SLD con la regla de cómputo de Prolog (el átomo de más a la
  izquierda) y todas las cláusulas en orden, hasta profundidad 9; el recorrido en profundidad de Prolog numera
  los nodos que visita y el corte poda lo que Prolog ya no explorará. No hay datos externos: es el programa.
*/

type PKey = 'anc' | 'max' | 'member';
const FACTS = ['par(ana, bea).', 'par(bea, carlos).', 'par(carlos, dora).'];
const PROGRAMS: Record<PKey, { label: string; variants: Record<string, { label: string; clauses: string[] }>; queries: string[] }> = {
  anc: {
    label: 'Antepasados',
    variants: {
      der: { label: 'Recursión por la derecha', clauses: [...FACTS, 'anc(X, Y) :- par(X, Y).', 'anc(X, Y) :- par(X, Z), anc(Z, Y).'] },
      izq: { label: 'Por la izquierda', clauses: [...FACTS, 'anc(X, Y) :- anc(X, Z), par(Z, Y).', 'anc(X, Y) :- par(X, Y).'] },
      izqb: { label: 'Por la izquierda, caso base primero', clauses: [...FACTS, 'anc(X, Y) :- par(X, Y).', 'anc(X, Y) :- anc(X, Z), par(Z, Y).'] },
    },
    queries: ['anc(ana, Q).', 'anc(bea, dora).', 'anc(Q, dora).'],
  },
  max: {
    label: 'Máximo y corte',
    variants: {
      sin: { label: 'Sin corte', clauses: ['max(X, Y, X) :- X >= Y.', 'max(X, Y, Y) :- X < Y.'] },
      verde: { label: 'Corte verde', clauses: ['max(X, Y, X) :- X >= Y, !.', 'max(X, Y, Y) :- X < Y.'] },
      rojo: { label: 'Corte rojo', clauses: ['max(X, Y, X) :- X >= Y, !.', 'max(X, Y, Y).'] },
    },
    queries: ['max(5, 2, M).', 'max(5, 2, 2).', 'max(2, 5, M).'],
  },
  member: {
    label: 'Pertenencia',
    variants: {
      member: { label: 'member', clauses: ['member(X, [X|T]).', 'member(X, [H|T]) :- member(X, T).'] },
      chk: { label: 'Con corte (memberchk)', clauses: ['member(X, [X|T]) :- !.', 'member(X, [H|T]) :- member(X, T).'] },
    },
    queries: ['member(X, [a, b, c]).', 'member(b, [a, b, c]).', 'member(d, [a, b, c]).'],
  },
};

const OK = VIZ(3);
const BAD = VIZ(8);
const CUR = VIZ(1);

interface Laid {
  node: SldNode;
  x: number;
  y: number;
  parent: Laid | null;
}

function layout(root: SldNode): { laid: Laid[]; leaves: number; depth: number } {
  const laid: Laid[] = [];
  let leaf = 0;
  let depth = 0;
  const go = (n: SldNode, parent: Laid | null): Laid => {
    const me: Laid = { node: n, x: 0, y: n.depth, parent };
    laid.push(me);
    depth = Math.max(depth, n.depth);
    if (!n.children.length) {
      me.x = leaf++;
      return me;
    }
    const kids = n.children.map((c) => go(c, me));
    me.x = (kids[0].x + kids[kids.length - 1].x) / 2;
    return me;
  };
  go(root, null);
  return { laid, leaves: leaf, depth };
}

export default function SldTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const programEn: Record<PKey, string> = { anc: 'Ancestors', max: 'Maximum and cut', member: 'Membership' };
  const variantEn: Record<string, string> = { der: 'Right recursion', izq: 'Left recursion', izqb: 'Left recursion, base case first', sin: 'No cut', verde: 'Green cut', rojo: 'Red cut', member: 'member', chk: 'With cut (memberchk)' };
  const noteText = (note?: string) => {
    if (!note || !en) return note;
    const repeat = note.match(/\((\d+) veces\)/);
    const depth = note.match(/\((\d+)\)/);
    if (repeat) return `the selected atom repeats an ancestor with more goals behind it (${repeat[1]} times): the branch is infinite`;
    if (note.startsWith('profundidad máxima')) return `maximum drawing depth (${depth?.[1] ?? ''})`;
    return ({ 'demasiados nodos para el dibujo': 'too many nodes to draw', 'is con variables sin valor': 'is with unbound variables', 'comparación con variables sin valor': 'comparison with unbound variables', 'objetivo que no es un átomo': 'goal is not an atom', 'ninguna cabeza unifica': 'no head unifies', corte: 'cut' } as Record<string, string>)[note] ?? note;
  };
  const [pk, setPk] = useState<PKey>('anc');
  const [variant, setVariant] = useState('der');
  const [query, setQuery] = useState('anc(ana, Q).');
  const [sel, setSel] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(660, 280);
  const prog = PROGRAMS[pk];
  const clausesText = prog.variants[variant]?.clauses ?? Object.values(prog.variants)[0].clauses;

  const built = useMemo(() => {
    try {
      const program: Clause[] = parseProgram(clausesText);
      const q = query.trim().endsWith('.') ? query.trim() : query.trim() + '.';
      const parsed = parseClauses(q);
      if (parsed.length !== 1) throw new ParseError('escribe una sola consulta');
      return { res: buildSld(program, parsed[0].term, parsed[0].vars, 16, 160), error: null as string | null };
    } catch (e) {
      return { res: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [clausesText, query]);

  const res = built.res;
  const visitedTotal = res ? res.nodes.filter((n) => n.visit !== null).length : 0;
  const stepper = useStepper(visitedTotal + 1, { interval: 700, startAtEnd: true });
  const step = Math.min(stepper.step, visitedTotal);
  const { setStep, setPlaying } = stepper;
  // al cambiar de programa o de consulta se muestra el recorrido completo
  useEffect(() => {
    setPlaying(false);
    setStep(visitedTotal);
  }, [res, visitedTotal, setStep, setPlaying]);

  const reset = () => {
    setPk('anc');
    setVariant('der');
    setQuery('anc(ana, Q).');
    setSel(null);
    stepper.setStep(visitedTotal);
  };

  const L = useMemo(() => (res ? layout(res.root) : null), [res]);
  const narrow = width < 560;
  const rowH = narrow ? 40 : 46;
  const padX = 16;
  const H = L ? (L.depth + 1) * rowH + 16 : 60;
  const slot = L ? Math.max(1, (width - 2 * padX) / Math.max(1, L.leaves)) : 1;
  const R = Math.max(5, Math.min(11, slot * 0.38));
  const X = (x: number) => r2(padX + (x + 0.5) * slot);
  const Y = (d: number) => r2(14 + d * rowH);

  const current = res?.nodes.find((n) => n.visit === step) ?? null;
  const selected = res?.nodes.find((n) => n.id === sel) ?? current ?? res?.root ?? null;
  const answersSoFar = res ? res.nodes.filter((n) => n.status === 'success' && n.visit !== null && n.visit <= step).sort((a, b) => a.visit! - b.visit!) : [];
  const pruned = res ? res.nodes.filter((n) => n.status === 'pruned').length : 0;
  const unreached = res ? res.treeAnswers.length - res.prologAnswers.length : 0;
  const fullyShown = step >= visitedTotal;

  let msg: { tone: 'info' | 'good' | 'warn'; text: string } = { tone: 'info', text: 'Pulsa en un nodo para ver su lista de objetivos.' };
  if (res && fullyShown) {
    if (res.stuck)
      msg = {
        tone: 'warn',
        text:
          `Prolog ${res.prologAnswers.length ? `da ${res.prologAnswers.length} respuesta${res.prologAnswers.length > 1 ? 's' : ''} y después ` : ''}entra en una rama infinita (⋯): el átomo seleccionado se repite con cada vez más objetivos detrás. ` +
          (unreached > 0 ? `En el árbol hay ${unreached} respuesta${unreached > 1 ? 's' : ''} más a la derecha que nunca alcanza.` : 'La consulta nunca termina, aunque no haya más respuestas.'),
      };
    else if (res.cutOff) msg = { tone: 'warn', text: 'El recorrido de Prolog sigue más allá de lo que cabe en el dibujo.' };
    else if (pruned)
      msg = { tone: 'info', text: `El corte ha podado ${pruned} rama${pruned > 1 ? 's' : ''} (en gris discontinuo): Prolog no las explora. ${res.prologAnswers.length} respuesta${res.prologAnswers.length === 1 ? '' : 's'}.` };
    else msg = { tone: 'good', text: `Árbol finito: Prolog lo recorre entero y da ${res.prologAnswers.length} respuesta${res.prologAnswers.length === 1 ? '' : 's'}.` };
  }
  if (en) {
    msg = { tone: 'info', text: 'Select a node to see its goal list.' };
    if (res && fullyShown) {
      if (res.stuck) msg = { tone: 'warn', text: `Prolog ${res.prologAnswers.length ? `gives ${res.prologAnswers.length} answer${res.prologAnswers.length === 1 ? '' : 's'} and then ` : ''}enters an infinite branch (⋯): the selected atom repeats with increasingly many goals behind it. ${unreached > 0 ? `The tree has ${unreached} more answer${unreached === 1 ? '' : 's'} to the right that it never reaches.` : 'The query never terminates, even if no more answers exist.'}` };
      else if (res.cutOff) msg = { tone: 'warn', text: 'The Prolog traversal continues beyond what fits in the drawing.' };
      else if (pruned) msg = { tone: 'info', text: `The cut pruned ${pruned} branch${pruned === 1 ? '' : 'es'} (dashed gray): Prolog does not explore them. ${res.prologAnswers.length} answer${res.prologAnswers.length === 1 ? '' : 's'}.` };
      else msg = { tone: 'good', text: `Finite tree: Prolog traverses it completely and gives ${res.prologAnswers.length} answer${res.prologAnswers.length === 1 ? '' : 's'}.` };
    }
  }

  const clauseColor = (i: number) => (selected && selected.via === i ? CUR : 'var(--ink-2)');

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Choose a program and variant, enter a query, and play the Prolog traversal. Select a node to see its goals.' : 'Elige programa y variante, escribe una consulta y reproduce el recorrido de Prolog. Pulsa un nodo para ver sus objetivos.'}
      controls={
        <>
          <Segmented
            label={en ? 'Program' : 'Programa'}
            value={pk}
            options={(Object.keys(PROGRAMS) as PKey[]).map((k) => ({ value: k, label: en ? programEn[k] : PROGRAMS[k].label }))}
            onChange={(k) => {
              setPk(k);
              setVariant(Object.keys(PROGRAMS[k].variants)[0]);
              setQuery(PROGRAMS[k].queries[0]);
              setSel(null);
            }}
          />
          <Segmented
            label={en ? 'Variant' : 'Variante'}
            value={variant}
            options={Object.entries(prog.variants).map(([k, v]) => ({ value: k, label: en ? variantEn[k] : v.label }))}
            onChange={(v) => {
              setVariant(v);
              setSel(null);
            }}
          />
          <label style={{ display: 'grid', gap: 3, font: '12px var(--font-sans)', color: 'var(--ink-2)', minWidth: 0, alignSelf: 'start' }}>
            {en ? 'Query' : 'Consulta'}
            <input
              value={query}
              spellCheck={false}
              onChange={(e) => {
                setQuery(e.target.value);
                setSel(null);
              }}
              aria-invalid={!!built.error}
              style={{ fontFamily: 'var(--font-mono)', fontSize: 13, padding: '4px 8px', borderRadius: 6, borderWidth: 0, borderStyle: 'none', boxShadow: `inset 0 0 0 1px ${built.error ? BAD : 'var(--viz-grid)'}`, backgroundColor: 'var(--viz-surface)', color: 'var(--ink)', minWidth: 0, width: '100%', boxSizing: 'border-box' }}
            />
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {prog.queries.map((q) => (
              <Button
                key={q}
                onClick={() => {
                  setQuery(q);
                  setSel(null);
                }}
              >
                {q}
              </Button>
            ))}
          </div>
          {res && <Player locale={locale} stepper={stepper} label={(k) => (k === 0 ? (en ? 'before starting' : 'antes de empezar') : (en ? `node ${Math.min(k, visitedTotal)} of ${visitedTotal} visited` : `nodo ${Math.min(k, visitedTotal)} de ${visitedTotal} visitados`))} />}
        </>
      }
      readouts={
        res ? (
          <>
            <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
              <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'Prolog answers so far' : 'Respuestas de Prolog hasta aquí'}</div>
              <div style={{ font: '600 13px var(--font-mono)', color: 'var(--ink)', overflowWrap: 'anywhere' }}>{answersSoFar.length ? answersSoFar.map((n) => n.answer).join(';  ') : (en ? 'none' : 'ninguna')}</div>
            </div>
            <Readout label={en ? 'Nodes visited by Prolog · drawn' : 'Nodos visitados por Prolog · dibujados'} value={`${visitedTotal} · ${res.nodes.length}`} />
            <Callout tone={msg.tone}>{msg.text}</Callout>
          </>
        ) : (
          <Callout tone="warn">{en ? 'Could not parse the query; enter one valid query.' : built.error}</Callout>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: 10, marginBottom: 8 }}>
          <div style={{ font: '12px/1.55 var(--font-mono)', background: 'var(--viz-grid)', borderRadius: 6, padding: '6px 9px', minWidth: 0, overflowWrap: 'anywhere' }}>
            {clausesText.map((c, i) => (
              <div key={i} style={{ color: clauseColor(i), fontWeight: selected && selected.via === i ? 700 : 400 }}>
                <span style={{ color: 'var(--ink-3)' }}>c{i + 1} </span>
                {c}
              </div>
            ))}
          </div>
          {selected && (
            <div style={{ font: '12.5px/1.5 var(--font-sans)', color: 'var(--ink-2)', minWidth: 0, overflowWrap: 'anywhere' }}>
              <div>
                <b style={{ color: 'var(--ink)' }}>{selected.visit ? (en ? `Prolog node ${selected.visit}` : `Nodo ${selected.visit} de Prolog`) : selected.status === 'pruned' ? (en ? 'Branch pruned by cut' : 'Rama podada por el corte') : (en ? 'Node not visited by Prolog' : 'Nodo que Prolog no visita')}</b>
                {selected.via !== null && ` · ${en ? 'reached via' : 'llega por'} c${selected.via + 1}`}
                {selected.note === 'corte' && (en ? ' · after executing cut' : ' · tras ejecutar el corte')}
              </div>
              <div style={{ font: '12.5px var(--font-mono)', color: 'var(--ink)', margin: '2px 0' }}>← {selected.goals}</div>
              <div>
                {selected.status === 'success' && <span style={{ color: OK, fontWeight: 600 }}>{en ? 'Success' : 'Éxito'}: {selected.answer}</span>}
                {selected.status === 'fail' && <span style={{ color: BAD, fontWeight: 600 }}>{en ? 'Failure' : 'Fallo'}{selected.note ? `: ${noteText(selected.note)}` : ''}</span>}
                {selected.status === 'limit' && <span style={{ color: BAD }}>{en ? 'Unbounded branch' : 'Rama sin fin'}{selected.note ? `: ${noteText(selected.note)}` : ''}</span>}
                {selected.status === 'error' && <span style={{ color: BAD }}>Error: {noteText(selected.note)}</span>}
                {selected.status === 'open' && selected.selected && <span>{en ? 'Selected atom' : 'Átomo seleccionado'}: {selected.selected}</span>}
              </div>
            </div>
          )}
        </div>
        {res && L && (
          <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={en ? 'SLD tree of the query' : 'Árbol SLD de la consulta'} style={{ display: 'block' }}>
            {L.laid.map((l) =>
              l.parent ? (
                <g key={`e${l.node.id}`}>
                  <line
                    x1={X(l.parent.x)}
                    y1={r2(Y(l.parent.y) + R)}
                    x2={X(l.x)}
                    y2={r2(Y(l.y) - R)}
                    style={{
                      stroke: l.node.status === 'pruned' ? 'var(--ink-3)' : 'var(--ink-2)',
                      strokeWidth: 1.2,
                      strokeDasharray: l.node.status === 'pruned' || l.node.visit === null ? '4 3' : undefined,
                      opacity: l.node.visit !== null && l.node.visit <= step ? 0.9 : 0.35,
                    }}
                  />
                  {l.node.via !== null && slot > 26 && (
                    <text x={r2((X(l.parent.x) + X(l.x)) / 2 + 4)} y={r2((Y(l.parent.y) + Y(l.y)) / 2 + 3)} style={{ font: '9.5px var(--font-mono)', fill: 'var(--viz-text)' }}>
                      c{l.node.via + 1}
                    </text>
                  )}
                </g>
              ) : null,
            )}
            {L.laid.map((l) => {
              const n = l.node;
              const seen = n.visit !== null && n.visit <= step;
              const isCur = n.visit === step;
              const x = X(l.x);
              const y = Y(l.y);
              const fill = n.status === 'success' ? OK : n.status === 'fail' || n.status === 'error' ? BAD : 'var(--viz-surface)';
              return (
                <g
                  key={n.id}
                  onClick={() => setSel(n.id)}
                  role="button"
                  tabIndex={0}
                  aria-label={en ? `Select node ${n.visit ?? n.id}` : `Seleccionar nodo ${n.visit ?? n.id}`}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(n.id); } }}
                  style={{ cursor: 'pointer', opacity: seen ? 1 : n.status === 'pruned' ? 0.45 : 0.4 }}
                >
                  <title>{`${n.goals}${n.answer ? `  → ${n.answer}` : ''}`}</title>
                  {isCur && <circle cx={x} cy={y} r={R + 4} style={{ fill: 'none', stroke: CUR, strokeWidth: 2.5 }} />}
                  {n.status === 'limit' ? (
                    <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: `700 ${Math.max(10, R + 3)}px var(--font-sans)`, fill: BAD }}>
                      ⋯
                    </text>
                  ) : (
                    <circle
                      cx={x}
                      cy={y}
                      r={R}
                      style={{
                        fill: n.status === 'pruned' ? 'none' : fill,
                        fillOpacity: n.status === 'success' || n.status === 'fail' || n.status === 'error' ? 0.85 : 1,
                        stroke: sel === n.id ? CUR : 'var(--ink-2)',
                        strokeWidth: sel === n.id ? 2.4 : 1.3,
                        strokeDasharray: n.status === 'pruned' ? '3 2' : undefined,
                      }}
                    />
                  )}
                  {n.visit !== null && R >= 8 && n.status !== 'limit' && (
                    <text x={x} y={r2(y + 3.5)} textAnchor="middle" style={{ font: `600 ${R >= 10 ? 10 : 8.5}px var(--font-sans)`, fill: n.status === 'success' || n.status === 'fail' ? 'var(--viz-surface)' : 'var(--ink)', pointerEvents: 'none' }}>
                      {n.visit}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
        <div style={{ marginTop: 4 }}>
          <Legend
            items={[
              { label: en ? 'success (empty clause □)' : 'éxito (cláusula vacía □)', color: OK, kind: 'dot' },
              { label: en ? 'failure' : 'fallo', color: BAD, kind: 'dot' },
              { label: en ? 'pruned by cut or not reached' : 'podado por el corte o no alcanzado', color: 'var(--ink-3)', kind: 'dash' },
              { label: en ? 'current Prolog node (number: visit order)' : 'nodo actual de Prolog (número: orden de visita)', color: CUR, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
