import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Toggle, Readout, Callout, Legend, Player, useStepper, useWidth, VIZ, r2 } from '@/widgets/kit';
import { parseConcept, parseTBox, conceptTableau, ParseError, type Frame, type Branch, type TState } from './lib';

/*
  Interactivo 1 de m10-l19: constructor de tableaux para ALC.
  Pregunta: ¿cómo decide el algoritmo de tableaux si un concepto es satisfacible respecto a una TBox?
  El lector elige o escribe un concepto y una TBox y reproduce, paso a paso, el árbol de completado: reglas ⊓, TBox,
  ∀, ⊔ (con bifurcación y vuelta atrás) y ∃, hasta un choque o un modelo abierto. Con una TBox cíclica aparece el
  bloqueo; si se desactiva, el árbol crece sin parar. Datos: conceptTableau (lib.ts), el mismo algoritmo que la celda
  del razonador de la lección. No hay datos externos.
*/

type PKey = 'clashSucc' | 'branch' | 'bothClosed' | 'cyclic' | 'cyclicClash' | 'security';
const PRESETS: Record<PKey, { label: string; concept: string; tbox: string[] }> = {
  branch: { label: 'Una disyunción, una rama cerrada', concept: '∃R.A ⊓ ∃R.B ⊓ ∀R.(¬A ⊔ ¬B)', tbox: [] },
  clashSucc: { label: 'Choque en un sucesor', concept: '∃R.A ⊓ ∀R.¬A', tbox: [] },
  bothClosed: { label: 'Las dos ramas se cierran', concept: '(A ⊔ B) ⊓ ¬A ⊓ ¬B', tbox: [] },
  cyclic: { label: 'TBox cíclica: bloqueo', concept: 'A', tbox: ['A ⊑ ∃R.A ⊓ B'] },
  cyclicClash: { label: 'TBox cíclica con choque', concept: 'A', tbox: ['A ⊑ ∃R.A ⊓ B', 'B ⊑ ∀R.¬B'] },
  security: {
    label: 'Seguridad: ¿servidor web aislado?',
    concept: 'ServidorWeb ⊓ ServidorAislado',
    tbox: ['ServidorWeb ⊑ Servidor ⊓ ∃ejecuta.ServicioWeb', 'ServicioWeb ⊑ ServicioPublico', 'ServidorAislado ≡ Servidor ⊓ ∀ejecuta.¬ServicioPublico'],
  },
};
const ORDER: PKey[] = ['branch', 'clashSucc', 'bothClosed', 'cyclic', 'cyclicClash', 'security'];

const NEW = VIZ(1);
const BAD = VIZ(8);
const OK = VIZ(3);
const BLK = VIZ(7);

const RULE_NAME: Record<Frame['rule'], string> = {
  init: 'inicio',
  and: 'regla ⊓',
  tbox: 'regla TBox',
  forall: 'regla ∀',
  or: 'regla ⊔ (bifurcación)',
  exists: 'regla ∃',
  block: 'bloqueo',
  clash: 'choque',
  open: 'árbol completo',
  backtrack: 'vuelta atrás',
  limit: 'corte',
};

const CH = 6.7; // ancho aproximado de un carácter a 11.5 px en la fuente monoespaciada
const LINE = 15;

interface Box {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function layoutTree(st: TState): { boxes: Map<number, Box>; W: number; H: number } {
  const kids = new Map<number, number[]>();
  for (const n of st.nodes) if (n.parent !== null) kids.set(n.parent, [...(kids.get(n.parent) ?? []), n.id]);
  const size = (id: number) => {
    const n = st.nodes[id];
    const header = n.name.length + (st.blocked[n.id] !== undefined ? 22 : 10);
    const longest = Math.max(header, ...n.label.map((k) => k.length));
    return { w: Math.max(70, Math.round(longest * CH + 18)), h: 20 + n.label.length * LINE + 6 };
  };
  const sizes = st.nodes.map((n) => size(n.id));
  const slot = Math.max(...sizes.map((s) => s.w)) + 18;
  const maxDepth = Math.max(...st.nodes.map((n) => n.depth));
  const rowH: number[] = [];
  for (let d = 0; d <= maxDepth; d++) rowH.push(Math.max(...st.nodes.filter((n) => n.depth === d).map((n) => sizes[n.id].h)));
  const rowY: number[] = [];
  let acc = 6;
  for (let d = 0; d <= maxDepth; d++) {
    rowY.push(acc);
    acc += rowH[d] + 34;
  }
  let leaf = 0;
  const xs = new Map<number, number>();
  const go = (id: number): number => {
    const ch = kids.get(id) ?? [];
    if (!ch.length) {
      const x = leaf++ * slot + slot / 2;
      xs.set(id, x);
      return x;
    }
    const cx = ch.map(go);
    const x = (cx[0] + cx[cx.length - 1]) / 2;
    xs.set(id, x);
    return x;
  };
  go(0);
  const boxes = new Map<number, Box>();
  for (const n of st.nodes) {
    const s = sizes[n.id];
    boxes.set(n.id, { id: n.id, x: r2(xs.get(n.id)! - s.w / 2), y: r2(rowY[n.depth]), w: s.w, h: s.h });
  }
  return { boxes, W: Math.max(1, leaf) * slot, H: acc - 28 };
}

function conceptColor(f: Frame, nodeId: number, k: string) {
  if (f.rule === 'clash' && f.node === nodeId && f.clash && (k === f.clash[0] || k === f.clash[1])) return BAD;
  if (f.node === nodeId && f.added.includes(k) && f.rule !== 'init') return NEW;
  return 'var(--ink)';
}

function BranchTree({ branches, frames, step, width, locale = 'es' }: { branches: Branch[]; frames: Frame[]; step: number; width: number; locale?: 'es' | 'en' }) {
  // momento en que aparece cada rama: el primer fotograma que la usa
  const born = new Map<number, number>();
  frames.forEach((f, i) => {
    if (!born.has(f.branch)) born.set(f.branch, i);
  });
  const visible = branches.filter((b) => (born.get(b.id) ?? Infinity) <= step);
  const kids = new Map<number, Branch[]>();
  for (const b of visible) if (b.parent !== null) kids.set(b.parent, [...(kids.get(b.parent) ?? []), b]);
  const pos = new Map<number, { x: number; d: number }>();
  let leaf = 0;
  let maxD = 0;
  const go = (b: Branch, d: number): number => {
    maxD = Math.max(maxD, d);
    const ch = kids.get(b.id) ?? [];
    let x: number;
    if (!ch.length) x = leaf++;
    else {
      const cx = ch.map((c) => go(c, d + 1));
      x = (cx[0] + cx[cx.length - 1]) / 2;
    }
    pos.set(b.id, { x, d });
    return x;
  };
  go(branches[0], 0);
  const slot = Math.min(96, Math.max(46, (width - 12) / Math.max(1, leaf)));
  const W = Math.max(width, leaf * slot + 90);
  const H = (maxD + 1) * 44 + 8;
  const X = (x: number) => r2(6 + (x + 0.5) * slot);
  const Y = (d: number) => r2(14 + d * 44);
  const cur = frames[step]?.branch ?? 0;
  const status = (b: Branch) => (b.closedAt !== null && b.closedAt <= step ? 'closed' : b.openAt !== null && b.openAt <= step ? 'open' : b.limitAt !== null && b.limitAt <= step ? 'limit' : 'run');
  return (
    <svg width="100%" viewBox={`0 0 ${r2(W)} ${H}`} role="img" aria-label={locale === 'en' ? 'Search branch tree' : 'Árbol de ramas de la búsqueda'} style={{ display: 'block', maxWidth: W }}>
      {visible.map((b) =>
        b.parent !== null && pos.has(b.parent) ? (
          <g key={`e${b.id}`}>
            <line x1={X(pos.get(b.parent)!.x)} y1={Y(pos.get(b.parent)!.d) + 7} x2={X(pos.get(b.id)!.x)} y2={Y(pos.get(b.id)!.d) - 7} style={{ stroke: 'var(--ink-3)', strokeWidth: 1.2 }} />
            <text x={X(pos.get(b.id)!.x) + 11} y={Y(pos.get(b.id)!.d) + 4} textAnchor="start" style={{ font: "10.5px var(--font-mono)", fill: "var(--viz-text)" }}>
              {b.choice.length > 12 ? b.choice.slice(0, 11) + '…' : b.choice}
            </text>
          </g>
        ) : null,
      )}
      {visible.map((b) => {
        const p = pos.get(b.id)!;
        const s = status(b);
        const fill = s === 'closed' ? BAD : s === 'open' ? OK : s === 'limit' ? BLK : 'var(--viz-surface)';
        return (
          <g key={b.id}>
            <circle cx={X(p.x)} cy={Y(p.d)} r={7} style={{ fill, stroke: b.id === cur ? NEW : 'var(--ink-2)', strokeWidth: b.id === cur ? 2.6 : 1.2 }} />
            {s === 'closed' && (
              <text x={X(p.x)} y={Y(p.d) + 3.5} textAnchor="middle" style={{ font: '700 9px var(--font-sans)', fill: 'var(--viz-surface)' }}>
                ✗
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function TableauBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetEn: Record<PKey, string> = { branch: 'A disjunction, one closed branch', clashSucc: 'Clash in a successor', bothClosed: 'Both branches close', cyclic: 'Cyclic TBox: blocking', cyclicClash: 'Cyclic TBox with clash', security: 'Security: isolated web server?' };
  const ruleEn: Record<Frame['rule'], string> = { init: 'start', and: '⊓ rule', tbox: 'TBox rule', forall: '∀ rule', or: '⊔ rule (branching)', exists: '∃ rule', block: 'blocking', clash: 'clash', open: 'complete tree', backtrack: 'backtrack', limit: 'limit' };
  const [preset, setPreset] = useState<PKey>('branch');
  const [concept, setConcept] = useState(PRESETS.branch.concept);
  const [tbox, setTbox] = useState(PRESETS.branch.tbox.join('\n'));
  const [blocking, setBlocking] = useState(true);
  const [ref, width] = useWidth<HTMLDivElement>(680, 280);

  const built = useMemo(() => {
    try {
      const C = parseConcept(concept);
      const T = parseTBox(tbox.split('\n'));
      return { res: conceptTableau(C, T, { blocking, maxNodes: blocking ? 12 : 6, locale }), T, error: null as string | null };
    } catch (e) {
      return { res: null, T: null, error: e instanceof ParseError || e instanceof Error ? e.message : String(e) };
    }
  }, [concept, tbox, blocking, locale]);

  const res = built.res;
  const total = res ? res.frames.length : 1;
  const stepper = useStepper(total, { interval: 950, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(Math.max(0, total - 1));
  }, [res, total, setStep, setPlaying]);
  const step = Math.min(stepper.step, total - 1);
  const frame = res?.frames[step] ?? null;

  const choose = (k: PKey) => {
    setPreset(k);
    setConcept(PRESETS[k].concept);
    setTbox(PRESETS[k].tbox.join('\n'));
    setBlocking(true);
  };

  const narrow = width < 560;
  const L = useMemo(() => (frame ? layoutTree(frame.state) : null), [frame]);
  const scale = L ? Math.min(1, (width - 4) / L.W) : 1;
  const useTree = !!L && scale >= 0.72 && !narrow;

  const closedSoFar = res ? res.branches.filter((b) => b.closedAt !== null && b.closedAt <= step && b.id !== 0 && !(res.branches.some((c) => c.parent === b.id))).length : 0;
  const finalMsg = !res
    ? null
    : res.result === 'sat'
      ? { tone: 'good' as const, text: en ? 'Satisfiable: an open, complete branch yields a model.' : 'Satisfacible: hay una rama abierta y completa, y de ella se lee un modelo.' }
      : res.result === 'unsat'
        ? { tone: 'warn' as const, text: en ? 'Unsatisfiable: all branches end in a clash.' : 'Insatisfacible: todas las ramas acaban en choque.' }
        : { tone: 'warn' as const, text: en ? (blocking ? 'The example stops due to its size.' : 'Without blocking, the ∃ rule creates successors forever: the procedure does not terminate.') : (blocking ? 'El ejemplo se corta por tamaño.' : 'Sin bloqueo, la regla ∃ crea sucesores para siempre: el procedimiento no termina.') };

  const state = frame?.state;

  const renderLabel = (id: number) => {
    const n = state!.nodes[id];
    return n.label.map((k) => {
      const col = conceptColor(frame!, id, k);
      return { k, col, bold: col !== 'var(--ink)' };
    });
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => choose('branch')}
      hint={en ? 'Choose an example or enter a concept and TBox. Play the construction: each step applies a rule; new concepts appear in blue and clashes in red.' : 'Elige un ejemplo o escribe tu concepto y tu TBox. Reproduce la construcción: cada paso aplica una regla; los conceptos nuevos salen en azul y los que chocan, en rojo.'}
      controls={
        <>
          <Select label={en ? 'Example' : 'Ejemplo'} value={preset} options={ORDER.map((k) => ({ value: k, label: en ? presetEn[k] : PRESETS[k].label }))} onChange={choose} />
          <label style={{ display: 'grid', gap: 3, font: '12px var(--font-sans)', color: 'var(--ink-2)', minWidth: 0 }}>
            {en ? 'Concept (⊓ ⊔ ¬ ∃R.C ∀R.C, or and, or, not, some, all)' : 'Concepto (⊓ ⊔ ¬ ∃R.C ∀R.C, o and, or, not, some, all)'}
            <input
              value={concept}
              spellCheck={false}
              onChange={(e) => setConcept(e.target.value)}
              aria-invalid={!!built.error}
              style={{ fontFamily: 'var(--font-mono)', fontSize: 13, padding: '4px 8px', borderRadius: 6, borderWidth: 0, borderStyle: 'none', boxShadow: `inset 0 0 0 1px ${built.error ? BAD : 'var(--viz-grid)'}`, backgroundColor: 'var(--viz-surface)', color: 'var(--ink)', minWidth: 0, width: '100%', boxSizing: 'border-box' }}
            />
          </label>
          <label style={{ display: 'grid', gap: 3, font: '12px var(--font-sans)', color: 'var(--ink-2)', minWidth: 0 }}>
            {en ? 'TBox: one axiom per line (C ⊑ D or A ≡ C; also <= and ==)' : 'TBox: un axioma por línea (C ⊑ D o A ≡ C; también <= y ==)'}
            <textarea
              value={tbox}
              rows={3}
              spellCheck={false}
              onChange={(e) => setTbox(e.target.value)}
              style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, padding: '4px 8px', borderRadius: 6, borderWidth: 0, borderStyle: 'none', boxShadow: 'inset 0 0 0 1px var(--viz-grid)', backgroundColor: 'var(--viz-surface)', color: 'var(--ink)', minWidth: 0, width: '100%', boxSizing: 'border-box', resize: 'vertical' }}
            />
          </label>
          <Toggle label={en ? 'Subset blocking' : 'Bloqueo por inclusión'} checked={blocking} onChange={setBlocking} />
          {res && <Player locale={locale} stepper={stepper} label={(k) => `${en ? 'step' : 'paso'} ${Math.min(k, total - 1) + 1} ${en ? 'of' : 'de'} ${total}`} />}
        </>
      }
      readouts={
        res && frame ? (
          <>
            <Readout label={en ? 'Rule at this step' : 'Regla de este paso'} value={en ? ruleEn[frame.rule] : RULE_NAME[frame.rule]} emphasis={frame.rule === 'clash' || frame.rule === 'block'} />
            <Readout label={en ? 'Nodes in tree' : 'Nodos en el árbol'} value={String(frame.state.nodes.length)} />
            <Readout label={en ? 'Branches closed so far' : 'Ramas cerradas hasta aquí'} value={String(closedSoFar)} />
            {finalMsg && step === total - 1 && <Callout tone={finalMsg.tone}>{finalMsg.text}</Callout>}
            {built.T && built.T.described.length > 0 && (
              <div style={{ font: '11.5px/1.5 var(--font-mono)', color: 'var(--ink-2)', minWidth: 0, overflowWrap: 'anywhere' }}>
                <div style={{ font: '600 12px var(--font-sans)', marginBottom: 2 }}>{en ? 'How the reasoner uses the TBox' : 'Cómo usa la TBox el razonador'}</div>
                {built.T.described.map((d, i) => (
                  <div key={i}>{en ? d.replace('(despliegue perezoso)', '(lazy unfolding)').replace('(absorbido)', '(absorbed)').replace('(internalizado)', '(internalized)') : d}</div>
                ))}
              </div>
            )}
          </>
        ) : (
          <Callout tone="warn">{en ? 'Could not parse the concept or TBox; check their syntax.' : built.error}</Callout>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        {frame && state && (
          <>
            <div style={{ font: '13px/1.45 var(--font-sans)', color: 'var(--ink)', background: 'var(--viz-grid)', borderRadius: 6, padding: '6px 10px', marginBottom: 8, minHeight: 40, overflowWrap: 'anywhere' }}>
              <b style={{ color: frame.rule === 'clash' ? BAD : frame.rule === 'open' ? OK : frame.rule === 'block' ? BLK : 'var(--ink)' }}>{en ? ruleEn[frame.rule] : RULE_NAME[frame.rule]}.</b> {frame.text}
            </div>
            {useTree && L ? (
              <svg width="100%" viewBox={`0 0 ${r2(L.W)} ${r2(L.H)}`} role="img" aria-label={en ? 'Tableau completion tree' : 'Árbol de completado del tableaux'} style={{ display: 'block', maxWidth: L.W, margin: '0 auto' }}>
                <defs>
                  <marker id="tb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0,0 L10,5 L0,10 z" style={{ fill: 'var(--ink-2)' }} />
                  </marker>
                  <marker id="tb-arrow-b" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0,0 L10,5 L0,10 z" style={{ fill: BLK }} />
                  </marker>
                </defs>
                {state.edges.map((e, i) => {
                  const a = L.boxes.get(e.from)!;
                  const b = L.boxes.get(e.to)!;
                  const x1 = r2(a.x + a.w / 2);
                  const y1 = r2(a.y + a.h);
                  const x2 = r2(b.x + b.w / 2);
                  const y2 = r2(b.y - 2);
                  return (
                    <g key={`e${i}`}>
                      <line x1={x1} y1={y1} x2={x2} y2={y2} markerEnd="url(#tb-arrow)" style={{ stroke: 'var(--ink-2)', strokeWidth: 1.3 }} />
                      <text x={r2((x1 + x2) / 2 + 6)} y={r2((y1 + y2) / 2 + 4)} style={{ font: 'italic 12px var(--font-serif, serif)', fill: 'var(--viz-text)' }}>
                        {e.role}
                      </text>
                    </g>
                  );
                })}
                {Object.entries(state.blocked).map(([x, y]) => {
                  const a = L.boxes.get(Number(x))!;
                  const b = L.boxes.get(y)!;
                  const x1 = r2(a.x + a.w);
                  const y1 = r2(a.y + a.h / 2);
                  const x2 = r2(b.x + b.w);
                  const y2 = r2(b.y + b.h / 2);
                  const bend = r2(Math.max(x1, x2) + 40);
                  return <path key={`b${x}`} d={`M${x1},${y1} C${bend},${y1} ${bend},${y2} ${x2 + 2},${y2}`} markerEnd="url(#tb-arrow-b)" style={{ fill: 'none', stroke: BLK, strokeWidth: 1.5, strokeDasharray: '5 3' }} />;
                })}
                {state.nodes.map((n) => {
                  const b = L.boxes.get(n.id)!;
                  const focus = frame.node === n.id;
                  const blocked = state.blocked[n.id] !== undefined;
                  const clash = frame.rule === 'clash' && focus;
                  return (
                    <g key={n.id}>
                      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} style={{ fill: 'var(--viz-surface)', stroke: clash ? BAD : blocked ? BLK : focus ? NEW : 'var(--ink-3)', strokeWidth: focus || clash ? 2.2 : 1.2, strokeDasharray: blocked ? '5 3' : undefined }} />
                      <text x={r2(b.x + 8)} y={r2(b.y + 14)} style={{ font: '600 11.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                        {n.name}
                        {blocked ? `  · ${en ? 'blocked by' : 'bloqueado por'} ${state.nodes[state.blocked[n.id]].name}` : ''}
                        {clash ? (en ? '  · clash' : '  · choque') : ''}
                      </text>
                      {renderLabel(n.id).map((c, i) => (
                        <text key={c.k} x={r2(b.x + 8)} y={r2(b.y + 30 + i * LINE)} style={{ font: `${c.bold ? 700 : 400} 11.5px var(--font-mono)`, fill: c.col }}>
                          {c.k}
                        </text>
                      ))}
                    </g>
                  );
                })}
              </svg>
            ) : (
              <div style={{ display: 'grid', gap: 6, minWidth: 0 }} role="list" aria-label={en ? 'Tableau completion tree' : 'Árbol de completado del tableaux'}>
                {state.nodes.map((n) => {
                  const focus = frame.node === n.id;
                  const blocked = state.blocked[n.id] !== undefined;
                  const clash = frame.rule === 'clash' && focus;
                  const inEdge = state.edges.find((e) => e.to === n.id);
                  return (
                    <div key={n.id} role="listitem" style={{ marginLeft: Math.min(n.depth, 6) * 16, minWidth: 0, borderRadius: 6, padding: '4px 8px', boxShadow: `inset 0 0 0 ${focus || clash ? 2 : 1}px ${clash ? BAD : blocked ? BLK : focus ? NEW : 'var(--viz-grid)'}`, borderStyle: 'none' }}>
                      <div style={{ font: '600 11.5px var(--font-sans)', color: 'var(--ink-2)' }}>
                        {n.name}
                        {inEdge ? ` (${inEdge.role}-${en ? 'successor of' : 'sucesor de'} ${state.nodes[inEdge.from].name})` : ''}
                        {blocked ? ` · ${en ? 'blocked by' : 'bloqueado por'} ${state.nodes[state.blocked[n.id]].name}` : ''}
                        {clash ? (en ? ' · clash' : ' · choque') : ''}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', font: '11.5px/1.45 var(--font-mono)', minWidth: 0 }}>
                        {renderLabel(n.id).map((c) => (
                          <span key={c.k} style={{ color: c.col, fontWeight: c.bold ? 700 : 400, overflowWrap: 'anywhere' }}>
                            {c.k}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {res && res.branches.length > 1 && (
              <div style={{ marginTop: 10 }}>
                <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{en ? 'Search branches: each ⊔ branches; ✗ is a branch closed by a clash' : 'Ramas de la búsqueda: cada ⊔ bifurca; ✗ es una rama cerrada por un choque'}</div>
                <BranchTree locale={locale} branches={res.branches} frames={res.frames} step={step} width={Math.min(width, 520)} />
              </div>
            )}
            <div style={{ marginTop: 6 }}>
              <Legend
                items={[
                  { label: en ? 'added in this step' : 'añadido en este paso', color: NEW, kind: 'dot' },
                  { label: en ? 'clash' : 'choque', color: BAD, kind: 'dot' },
                  { label: en ? 'open branch or tree' : 'rama o árbol abierto', color: OK, kind: 'dot' },
                  { label: en ? 'blocking' : 'bloqueo', color: BLK, kind: 'dash' },
                ]}
              />
            </div>
          </>
        )}
      </div>
    </Widget>
  );
}
