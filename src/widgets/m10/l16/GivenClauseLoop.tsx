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

export default function GivenClauseLoop() {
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
      <span style={{ color: 'var(--ink-3)' }}> · peso {run.store[id].w}</span>
    </div>
  );

  // pendientes en el orden en que se elegirían por peso (o por edad)
  const pendingSorted = snap ? [...snap.pending].sort((a, b) => (pick === 'edad' ? a - b : run.store[a].w - run.store[b].w || a - b)) : [];
  const verdict =
    run.result === 'refutación'
      ? `Cláusula vacía tras ${run.stats.dadas} cláusulas dadas: la prueba usa ${run.proof.length} cláusulas.`
      : run.result === 'presupuesto agotado'
        ? `Presupuesto agotado (${fmtCount(BUDGET)} cláusulas generadas) sin cláusula vacía. Eso no demuestra nada: podría faltar poco o no existir prueba.`
        : 'Saturado: no queda nada que elegir y no ha aparecido la cláusula vacía. Si la estrategia es completa, la conjetura no es consecuencia; si no lo es, no sabemos nada.';

  const chart = run.snaps.map((s, i) => [i + 1, s.processed.length, s.pending.length, s.stats.generadas] as const);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Reproduce el bucle vuelta a vuelta. Cambia la elección (peso, edad o mixta 4:1) y los refinamientos, y compara los totales de abajo."
      controls={
        <>
          <Player stepper={stepper} label={(s) => `dada ${Math.min(s, run.snaps.length - 1) + 1} / ${run.snaps.length}`} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'center' }}>
            <Select label="Problema" value={key} options={(Object.keys(PROBLEMS) as Key[]).map((k) => ({ value: k, label: PROBLEMS[k] }))} onChange={setKey} />
            <Segmented
              label="Elige por"
              value={pick}
              options={[
                { value: 'peso', label: 'peso' },
                { value: 'mixta', label: 'mixta 4:1' },
                { value: 'edad', label: 'edad' },
              ]}
              onChange={setPick}
            />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'center' }}>
            <Toggle label="Selección negativa" checked={selection} onChange={setSelection} />
            <Toggle label="Conjunto de soporte" checked={sos} onChange={setSos} />
            <Toggle label="Subsunción" checked={subsumption} onChange={setSubsumption} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Dadas · generadas" value={snap ? `${snap.stats.dadas} · ${fmtCount(snap.stats.generadas)}` : '0'} emphasis />
          <Readout label="Retenidas · subsumidas" value={snap ? `${fmtCount(snap.stats.retenidas)} · ${fmtCount(snap.stats.subsumidas)}` : '0'} />
          <Readout label="Procesadas · pendientes" value={snap ? `${snap.processed.length} · ${snap.pending.length}` : '0'} />
        </>
      }
    >
      <div style={{ minWidth: 0, display: 'grid', gap: 10 }}>
        <Callout tone={run.result === 'refutación' ? 'good' : 'warn'}>{verdict}</Callout>
        {snap && (
          <div style={{ display: 'grid', gap: 8, font: `${fs}px var(--font-mono)` }}>
            <div style={{ padding: '6px 8px', borderRadius: 6, border: `2px solid ${VIZ(5)}`, background: 'color-mix(in srgb, var(--viz-5) 8%, var(--viz-surface))' }}>
              <div style={{ font: '600 12px var(--font-sans)', color: VIZ(5), marginBottom: 2 }}>
                Cláusula dada (vuelta {run.snaps.indexOf(snap) + 1}){snap.skipped.length ? `; antes se descartaron ${snap.skipped.length} pendientes ya subsumidas` : ''}
              </div>
              {line(snap.given, 'var(--ink)', true)}
              {snap.backward.length > 0 && <div style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>Subsume y retira {snap.backward.length} procesadas: {snap.backward.map(label).join(' ')}</div>}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>Nuevas en esta vuelta ({snap.fresh.length})</div>
                <div style={{ display: 'grid', gap: 1, maxHeight: 150, overflowY: 'auto' }}>
                  {snap.fresh.length === 0 && <div style={{ color: 'var(--ink-3)', font: '11.5px var(--font-sans)' }}>ninguna inferencia posible con las procesadas</div>}
                  {snap.fresh.map((f, i) => (
                    <div key={i} style={{ overflowWrap: 'anywhere', color: f.status === 'retenida' || f.status === 'vacía' ? 'var(--ink)' : 'var(--ink-3)', textDecoration: f.status === 'subsumida' || f.status === 'tautología' ? 'line-through' : undefined }}>
                      <span style={{ color: statusColor[f.status], fontWeight: 700, textDecoration: 'none' }}>{f.status === 'retenida' ? '+ ' : f.status === 'vacía' ? 'cláusula vacía: ' : '− '}</span>
                      {showClause(run.store[f.id].C)}
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ font: '600 12px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>Siguientes pendientes, en orden de elección por {pick === 'edad' ? 'edad' : 'peso'}</div>
                <div style={{ display: 'grid', gap: 1, maxHeight: 150, overflowY: 'auto' }}>
                  {pendingSorted.length === 0 && <div style={{ color: 'var(--ink-3)', font: '11.5px var(--font-sans)' }}>vacía</div>}
                  {pendingSorted.slice(0, 8).map((id) => line(id))}
                  {pendingSorted.length > 8 && <div style={{ color: 'var(--ink-3)', font: '11.5px var(--font-sans)' }}>… y {pendingSorted.length - 8} más</div>}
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
              x={{ label: 'cláusula dada' }}
              y={{ label: 'cláusulas' }}
              series={[
                { name: 'procesadas', points: chart.map(([i, p]) => [i, p]), color: VIZ(1) },
                { name: 'pendientes', points: chart.map(([i, , u]) => [i, u]), color: VIZ(2) },
                { name: 'generadas', points: chart.map(([i, , , g]) => [i, g]), color: 'var(--ink-3)', dashed: true },
              ]}
            />
          </div>
        )}
        <div style={{ font: `${narrow ? 11.5 : 12.5}px var(--font-sans)`, color: 'var(--ink-2)' }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>Con estos refinamientos, las tres elecciones (presupuesto {fmtCount(BUDGET)} generadas):</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto auto auto auto', gap: '1px 14px', fontVariantNumeric: 'tabular-nums', justifyContent: 'start' }}>
            <span style={{ color: 'var(--ink-3)' }}>elección</span>
            <span style={{ color: 'var(--ink-3)' }}>resultado</span>
            <span style={{ color: 'var(--ink-3)' }}>dadas</span>
            <span style={{ color: 'var(--ink-3)' }}>generadas</span>
            {others.map(({ p, r }) => (
              <Fragment key={p}>
                <span key={`${p}a`} style={{ fontWeight: p === pick ? 700 : 400 }}>{p === 'mixta' ? 'mixta 4:1' : p}</span>
                <span key={`${p}b`} style={{ color: r.result === 'refutación' ? VIZ(3) : VIZ(8) }}>{r.result === 'refutación' ? 'prueba' : r.result === 'presupuesto agotado' ? 'sin prueba (presupuesto)' : 'saturado'}</span>
                <span key={`${p}c`}>{r.stats.dadas}</span>
                <span key={`${p}d`}>{fmtCount(r.stats.generadas)}</span>
              </Fragment>
            ))}
          </div>
        </div>
        <Legend
          items={[
            { label: 'retenida', color: VIZ(3), kind: 'dot' },
            { label: 'descartada (subsumida o tautología)', color: 'var(--ink-3)', kind: 'dot' },
            { label: 'cláusula dada', color: VIZ(5), kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
