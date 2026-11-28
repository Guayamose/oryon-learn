import { Fragment, useEffect, useMemo, useState } from 'react';
import { Widget, Player, useStepper, Readout, Callout, Toggle, Select, Segmented, LineChart, Legend, useNarrow, VIZ, fmtCount } from '@/widgets/kit';
import { parseClause, prove, showClause, PROBLEM_CLAUSES, type Pick, type ProverRun, type Stored } from './lib';

/*
  Interactivo 5 de m10-l16: el bucle de la cláusula dada.
  Pregunta: ¿qué hace un demostrador de saturación en cada vuelta y cuánto importa la heurística de elección?
  prove() (lib.ts) es el port del demostrar() de la lección: mismas reglas (resolución binaria, factorización,
  selección negativa opcional, conjunto de soporte opcional, subsunción hacia delante y hacia atrás) y mismos
  desempates, así que los totales coinciden con la tabla de la celda. Se guarda una foto tras cada cláusula dada.
*/

type Key = 'acceso' | 'curiosidad' | 'apisonadora' | 'orden';
const PROBLEMS: Record<Key, string> = {
  acceso: 'Control de accesos',
  curiosidad: 'La curiosidad y el gato (AIMA)',
  apisonadora: 'Apisonadora de Schubert',
  orden: 'Conjetura falsa: orden sin mínimo',
};
const BUDGET = 1500;

const statusColor = { retenida: VIZ(3), subsumida: 'var(--ink-3)', tautología: 'var(--ink-3)', vacía: VIZ(8) } as const;

export default function GivenClauseLoop({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const problemsEn: Record<Key, string> = { acceso: 'Access control', curiosidad: 'Curiosity and the cat (AIMA)', apisonadora: "Schubert's steamroller", orden: 'False conjecture: order without minimum' };
  const [key, setKey] = useState<Key>('apisonadora');
  const [pick, setPick] = useState<Pick>('peso');
  const [selection, setSelection] = useState(true);
  const [sos, setSos] = useState(false);
  const [subsumption, setSubsumption] = useState(true);
  const narrow = useNarrow();

  const clauses = useMemo(() => ({ ax: PROBLEM_CLAUSES[key].axiomas.map(parseClause), neg: PROBLEM_CLAUSES[key].negadas.map(parseClause) }), [key]);
  const run: ProverRun = useMemo(() => prove(clauses.ax, clauses.neg, { pick, selection, sos, subsumption, maxGenerated: BUDGET }), [clauses, pick, selection, sos, subsumption]);
  const others = useMemo(
    () => (['peso', 'mixta', 'edad'] as Pick[]).map((p) => ({ p, r: p === pick ? run : prove(clauses.ax, clauses.neg, { pick: p, selection, sos, subsumption, maxGenerated: BUDGET }) })),
    [clauses, pick, selection, sos, subsumption, run],
  );
  const total = Math.max(1, run.snaps.length);
  const stepper = useStepper(total, { interval: 500 });
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(Math.max(0, run.snaps.length - 1));
  }, [run, setStep, setPlaying]);
  const snap = run.snaps[Math.min(stepper.step, run.snaps.length - 1)];

  const reset = () => {
    setKey('apisonadora');
    setPick('peso');
    setSelection(true);
    setSos(false);
    setSubsumption(true);
  };

  const label = (id: number) => {
    const s: Stored = run.store[id];
    return s.num === null ? '·' : `[${s.num}]`;
  };
  const fs = narrow ? 11 : 12;
  const line = (id: number, color?: string, bold = false) => (
    <div key={id} style={{ overflowWrap: 'anywhere', color: color ?? 'var(--ink-2)', fontWeight: bold ? 600 : 400 }}>
      <span style={{ color: 'var(--ink-3)' }}>{label(id)} </span>
      {showClause(run.store[id].C)}
      <span style={{ color: 'var(--ink-3)' }}> · {en ? 'weight' : 'peso'} {run.store[id].w}</span>
    </div>
  );

  // pendientes en el orden en que se elegirían por peso (o por edad)
  const pendingSorted = snap ? [...snap.pending].sort((a, b) => (pick === 'edad' ? a - b : run.store[a].w - run.store[b].w || a - b)) : [];
  const verdict = en ? (run.result === 'refutación'
    ? `Empty clause after ${run.stats.dadas} given clauses: the proof uses ${run.proof.length} clauses.`
    : run.result === 'presupuesto agotado'
      ? `Budget exhausted (${fmtCount(BUDGET)} generated clauses) without an empty clause. This proves nothing: a proof may be close or may not exist.`
      : 'Saturated: nothing remains to choose and no empty clause appeared. If the strategy is complete, the conjecture is not entailed; otherwise, we do not know.') :
    run.result === 'refutación'
      ? `Cláusula vacía tras ${run.stats.dadas} cláusulas dadas: la prueba usa ${run.proof.length} cláusulas.`
      : run.result === 'presupuesto agotado'
        ? `Presupuesto agotado (${fmtCount(BUDGET)} cláusulas generadas) sin cláusula vacía. Eso no demuestra nada: podría faltar poco o no existir prueba.`
        : 'Saturado: no queda nada que elegir y no ha aparecido la cláusula vacía. Si la estrategia es completa, la conjetura no es consecuencia; si no lo es, no sabemos nada.';

  const chart = run.snaps.map((s, i) => [i + 1, s.processed.length, s.pending.length, s.stats.generadas] as const);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Play the loop one round at a time. Change the selection (weight, age, or mixed 4:1) and refinements, then compare the totals below.' : 'Reproduce el bucle vuelta a vuelta. Cambia la elección (peso, edad o mixta 4:1) y los refinamientos, y compara los totales de abajo.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'given' : 'dada'} ${Math.min(s, run.snaps.length - 1) + 1} / ${run.snaps.length}`} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'center' }}>
            <Select label={en ? 'Problem' : 'Problema'} value={key} options={(Object.keys(PROBLEMS) as Key[]).map((k) => ({ value: k, label: en ? problemsEn[k] : PROBLEMS[k] }))} onChange={setKey} />
            <Segmented
              label={en ? 'Choose by' : 'Elige por'}
              value={pick}
              options={[
                { value: 'peso', label: en ? 'weight' : 'peso' },
                { value: 'mixta', label: en ? 'mixed 4:1' : 'mixta 4:1' },
                { value: 'edad', label: en ? 'age' : 'edad' },
              ]}
              onChange={setPick}
            />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'center' }}>
            <Toggle label={en ? 'Negative selection' : 'Selección negativa'} checked={selection} onChange={setSelection} />
            <Toggle label={en ? 'Set of support' : 'Conjunto de soporte'} checked={sos} onChange={setSos} />
            <Toggle label={en ? 'Subsumption' : 'Subsunción'} checked={subsumption} onChange={setSubsumption} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Given · generated' : 'Dadas · generadas'} value={snap ? `${snap.stats.dadas} · ${fmtCount(snap.stats.generadas)}` : '0'} emphasis />
          <Readout label={en ? 'Kept · subsumed' : 'Retenidas · subsumidas'} value={snap ? `${fmtCount(snap.stats.retenidas)} · ${fmtCount(snap.stats.subsumidas)}` : '0'} />
          <Readout label={en ? 'Processed · pending' : 'Procesadas · pendientes'} value={snap ? `${snap.processed.length} · ${snap.pending.length}` : '0'} />
        </>
      }
    >
      <div style={{ minWidth: 0, display: 'grid', gap: 10 }}>
        <Callout tone={run.result === 'refutación' ? 'good' : 'warn'}>{verdict}</Callout>
        {snap && (
          <div style={{ display: 'grid', gap: 8, font: `${fs}px var(--font-mono)` }}>
            <div style={{ padding: '6px 8px', borderRadius: 6, border: `2px solid ${VIZ(5)}`, background: 'color-mix(in srgb, var(--viz-5) 8%, var(--viz-surface))' }}>
              <div style={{ font: '600 12px var(--font-sans)', color: VIZ(5), marginBottom: 2 }}>
                {en ? `Given clause (round ${run.snaps.indexOf(snap) + 1})${snap.skipped.length ? `; ${snap.skipped.length} already subsumed pending clauses were discarded first` : ''}` : `Cláusula dada (vuelta ${run.snaps.indexOf(snap) + 1})${snap.skipped.length ? `; antes se descartaron ${snap.skipped.length} pendientes ya subsumidas` : ''}`}
              </div>
              {line(snap.given, 'var(--ink)', true)}
              {snap.backward.length > 0 && <div style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>{en ? 'Subsumes and removes' : 'Subsume y retira'} {snap.backward.length} {en ? 'processed clauses' : 'procesadas'}: {snap.backward.map(label).join(' ')}</div>}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{en ? 'New this round' : 'Nuevas en esta vuelta'} ({snap.fresh.length})</div>
                <div style={{ display: 'grid', gap: 1, maxHeight: 150, overflowY: 'auto' }}>
                  {snap.fresh.length === 0 && <div style={{ color: 'var(--ink-3)', font: '11.5px var(--font-sans)' }}>{en ? 'no inference possible with the processed clauses' : 'ninguna inferencia posible con las procesadas'}</div>}
                  {snap.fresh.map((f, i) => (
                    <div key={i} style={{ overflowWrap: 'anywhere', color: f.status === 'retenida' || f.status === 'vacía' ? 'var(--ink)' : 'var(--ink-3)', textDecoration: f.status === 'subsumida' || f.status === 'tautología' ? 'line-through' : undefined }}>
                      <span style={{ color: statusColor[f.status], fontWeight: 700, textDecoration: 'none' }}>{f.status === 'retenida' ? '+ ' : f.status === 'vacía' ? (en ? 'empty clause: ' : 'cláusula vacía: ') : '− '}</span>
                      {showClause(run.store[f.id].C)}
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{en ? `Next pending, ordered by ${pick === 'edad' ? 'age' : 'weight'}` : `Siguientes pendientes, en orden de elección por ${pick === 'edad' ? 'edad' : 'peso'}`}</div>
                <div style={{ display: 'grid', gap: 1, maxHeight: 150, overflowY: 'auto' }}>
                  {pendingSorted.length === 0 && <div style={{ color: 'var(--ink-3)', font: '11.5px var(--font-sans)' }}>{en ? 'empty' : 'vacía'}</div>}
                  {pendingSorted.slice(0, 8).map((id) => line(id))}
                  {pendingSorted.length > 8 && <div style={{ color: 'var(--ink-3)', font: '11.5px var(--font-sans)' }}>… {en ? 'and' : 'y'} {pendingSorted.length - 8} {en ? 'more' : 'más'}</div>}
                </div>
              </div>
            </div>
          </div>
        )}
        {run.snaps.length > 1 && (
          <div>
            <LineChart
              height={narrow ? 170 : 190}
              marker={stepper.step + 1}
              x={{ label: en ? 'given clause' : 'cláusula dada' }}
              y={{ label: en ? 'clauses' : 'cláusulas' }}
              series={[
                { name: en ? 'processed' : 'procesadas', points: chart.map(([i, p]) => [i, p]), color: VIZ(1) },
                { name: en ? 'pending' : 'pendientes', points: chart.map(([i, , u]) => [i, u]), color: VIZ(2) },
                { name: en ? 'generated' : 'generadas', points: chart.map(([i, , , g]) => [i, g]), color: 'var(--ink-3)', dashed: true },
              ]}
            />
          </div>
        )}
        <div style={{ font: `${narrow ? 11.5 : 12.5}px var(--font-sans)`, color: 'var(--ink-2)' }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>{en ? `With these refinements, the three choices (budget: ${fmtCount(BUDGET)} generated):` : `Con estos refinamientos, las tres elecciones (presupuesto ${fmtCount(BUDGET)} generadas):`}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto auto auto auto', gap: '1px 14px', fontVariantNumeric: 'tabular-nums', justifyContent: 'start' }}>
            <span style={{ color: 'var(--ink-3)' }}>{en ? 'choice' : 'elección'}</span>
            <span style={{ color: 'var(--ink-3)' }}>{en ? 'result' : 'resultado'}</span>
            <span style={{ color: 'var(--ink-3)' }}>{en ? 'given' : 'dadas'}</span>
            <span style={{ color: 'var(--ink-3)' }}>{en ? 'generated' : 'generadas'}</span>
            {others.map(({ p, r }) => (
              <Fragment key={p}>
                <span key={`${p}a`} style={{ fontWeight: p === pick ? 700 : 400 }}>{en ? ({ mixta: 'mixed 4:1', peso: 'weight', edad: 'age' } as Record<Pick, string>)[p] : p === 'mixta' ? 'mixta 4:1' : p}</span>
                <span key={`${p}b`} style={{ color: r.result === 'refutación' ? VIZ(3) : VIZ(8) }}>{r.result === 'refutación' ? (en ? 'proof' : 'prueba') : r.result === 'presupuesto agotado' ? (en ? 'no proof (budget)' : 'sin prueba (presupuesto)') : (en ? 'saturated' : 'saturado')}</span>
                <span key={`${p}c`}>{r.stats.dadas}</span>
                <span key={`${p}d`}>{fmtCount(r.stats.generadas)}</span>
              </Fragment>
            ))}
          </div>
        </div>
        <Legend
          items={[
            { label: en ? 'kept' : 'retenida', color: VIZ(3), kind: 'dot' },
            { label: en ? 'discarded (subsumed or tautology)' : 'descartada (subsumida o tautología)', color: 'var(--ink-3)', kind: 'dot' },
            { label: en ? 'given clause' : 'cláusula dada', color: VIZ(5), kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
