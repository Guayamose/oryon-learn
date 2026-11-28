import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Select, Segmented, Slider, Readout, Callout, Legend, Player, useStepper, useNarrow, VIZ } from '@/widgets/kit';
import { buildSchedule, lazyLoop, type DAtom, type SchedInstance, type Task } from './lib';

/*
  Interactivo 1 de m10-l13: diálogo entre el solver SAT y el de teoría.
  Pregunta: ¿cuánto importa que la teoría explique sus conflictos con un subconjunto pequeño?
  Tareas en una sola máquina: cada par de tareas da dos átomos de diferencias («A < B»: A termina antes de que
  empiece B) y la abstracción booleana exige uno de los dos. El SAT propone una asignación completa; la teoría la
  comprueba con Bellman-Ford y, si es inconsistente, devuelve el ciclo negativo (explicación mínima) o todos los
  literales asignados. La cláusula de bloqueo es la negación de la explicación. El lector compara cuántas vueltas
  da el diálogo con cada tipo de explicación y con cada horizonte H.
  Datos: lazyLoop y theoryCheck (lib.ts), calculados en vivo; la celda «El bucle perezoso más simple» de la lección
  reproduce las mismas cuentas en Python.
*/

type InstKey = 'three' | 'four';
const INSTANCES: Record<InstKey, { label: string; tasks: Task[]; prec: [string, string][]; H: [number, number, number] }> = {
  three: {
    label: 'Tres tareas, A antes que C',
    tasks: [
      { name: 'A', d: 2 },
      { name: 'B', d: 3 },
      { name: 'C', d: 1 },
    ],
    prec: [['A', 'C']],
    H: [4, 8, 5],
  },
  four: {
    label: 'Cuatro tareas, sin precedencias',
    tasks: [
      { name: 'A', d: 2 },
      { name: 'B', d: 3 },
      { name: 'C', d: 1 },
      { name: 'D', d: 2 },
    ],
    prec: [],
    H: [6, 10, 7],
  },
};
const TASK_COLOR: Record<string, string> = { A: VIZ(1), B: VIZ(2), C: VIZ(3), D: VIZ(7) };

const litText = (atoms: DAtom[], l: number) => {
  const a = atoms[Math.abs(l) - 1];
  return l > 0 ? a.label : `¬(${a.label})`;
};

function Chip({ children, tone = 'plain', title }: { children: ReactNode; tone?: 'plain' | 'bad' | 'good' | 'muted'; title?: string }) {
  const bg: Record<string, string> = {
    plain: 'var(--viz-surface)',
    bad: `color-mix(in srgb, ${VIZ(8)} 16%, var(--viz-surface))`,
    good: `color-mix(in srgb, ${VIZ(3)} 18%, var(--viz-surface))`,
    muted: 'var(--viz-surface)',
  };
  const border: Record<string, string> = { plain: 'var(--ink-3)', bad: VIZ(8), good: VIZ(3), muted: 'var(--viz-grid)' };
  return (
    <span
      title={title}
      style={{
        display: 'inline-block',
        padding: '1px 7px',
        borderRadius: 6,
        border: `1px solid ${border[tone]}`,
        background: bg[tone],
        color: tone === 'muted' ? 'var(--ink-3)' : 'var(--ink)',
        font: '600 12.5px var(--font-sans)',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
}

function Bubble({ who, color, children, align }: { who: string; color: string; children: ReactNode; align: 'left' | 'right' }) {
  const st: CSSProperties = {
    border: `1.5px solid ${color}`,
    borderRadius: 10,
    padding: '6px 10px',
    background: `color-mix(in srgb, ${color} 7%, var(--viz-surface))`,
    minWidth: 0,
    maxWidth: '100%',
    alignSelf: align === 'left' ? 'flex-start' : 'flex-end',
  };
  return (
    <div style={st}>
      <div style={{ font: '700 11.5px var(--font-sans)', color, marginBottom: 4, letterSpacing: 0.2 }}>{who}</div>
      {children}
    </div>
  );
}

function Gantt({ inst, model, locale }: { inst: SchedInstance; model: Record<string, number>; locale: 'es' | 'en' }) {
  const W = 300;
  const rowH = 18;
  const H = inst.H;
  const sx = (t: number) => 28 + (t / H) * (W - 40);
  const h = inst.tasks.length * rowH + 22;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${h}`} style={{ display: 'block', maxWidth: 380 }} role="img" aria-label={locale === 'en' ? 'Schedule given by the theory model' : 'Calendario que da el modelo de la teoría'}>
      {Array.from({ length: H + 1 }, (_, t) => (
        <g key={t}>
          <line x1={sx(t)} x2={sx(t)} y1={2} y2={h - 16} stroke="var(--viz-grid)" strokeWidth={1} />
          <text x={sx(t)} y={h - 4} textAnchor="middle" style={{ font: '10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
            {t}
          </text>
        </g>
      ))}
      {inst.tasks.map((t, i) => (
        <g key={t.name}>
          <text x={4} y={6 + i * rowH + 11} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {t.name}
          </text>
          <rect x={sx(model[t.name])} y={4 + i * rowH} width={sx(model[t.name] + t.d) - sx(model[t.name])} height={rowH - 6} rx={3} fill={TASK_COLOR[t.name]} opacity={0.85} />
        </g>
      ))}
    </svg>
  );
}

export default function DpllTDialogue({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<InstKey>('three');
  const [H, setH] = useState(INSTANCES.three.H[2]);
  const [mode, setMode] = useState<'min' | 'full'>('min');
  const narrow = useNarrow();
  const spec = INSTANCES[key];

  const inst = useMemo(() => buildSchedule(spec.tasks, H, spec.prec), [spec, H]);
  const runs = useMemo(() => ({ min: lazyLoop(inst, 'min'), full: lazyLoop(inst, 'full') }), [inst]);
  const run = runs[mode];
  const stepper = useStepper(run.steps.length, { interval: mode === 'full' ? 260 : 900 });
  const k = Math.min(stepper.step, run.steps.length - 1);
  const cur = run.steps[k];
  const isLast = k === run.steps.length - 1;

  const reset = () => {
    setKey('three');
    setH(INSTANCES.three.H[2]);
    setMode('min');
    stepper.reset();
  };

  const avgLen = (m: 'min' | 'full') => {
    const ls = runs[m].steps.filter((s) => s.expl).map((s) => s.expl!.length);
    return ls.length ? (ls.reduce((a, b) => a + b, 0) / ls.length).toFixed(1) : '·';
  };

  // qué orden elige el SAT en cada par
  const pairView = inst.pairs.map(([p, q]) => {
    const tp = cur.lits.includes(p + 1);
    const tq = cur.lits.includes(q + 1);
    return { p, q, tp, tq };
  });
  const learned = run.steps.slice(0, k + 1).filter((s) => s.expl);
  const shownLearned = learned.slice(-4);

  const conflictInfo = cur.verdict.ok ? null : cur.expl!;
  const final =
    isLast && run.result === 'unsat'
      ? (en ? `With the last clause the Boolean abstraction has no models: unsatisfiable modulo theory after ${run.steps.length} rounds.` : `Con la última cláusula, la abstracción booleana ya no tiene modelos: insatisfacible módulo la teoría tras ${run.steps.length} vueltas.`)
      : isLast && run.result === 'sat'
        ? (en ? `The theory accepts the assignment: satisfiable after ${run.steps.length} rounds.` : `La teoría acepta la asignación: satisfacible tras ${run.steps.length} vueltas.`)
        : null;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Advance the dialogue with the player. Change the explanation and horizon H, and compare the number of rounds.' : 'Avanza el diálogo con el reproductor. Cambia el tipo de explicación y el horizonte H y compara cuántas vueltas hacen falta.'}
      controls={
        <>
          <Select
            label={en ? 'Instance' : 'Instancia'}
            value={key}
            options={(Object.keys(INSTANCES) as InstKey[]).map((x) => ({ value: x, label: en ? ({ three: 'Three tasks, A before C', four: 'Four tasks, no precedence constraints' } as const)[x] : INSTANCES[x].label }))}
            onChange={(x) => {
              setKey(x);
              setH(INSTANCES[x].H[2]);
              stepper.reset();
            }}
          />
          <Slider
            label={en ? 'Horizon H (all finish by H)' : 'Horizonte H (todas acaban antes de H)'}
            value={H}
            min={spec.H[0]}
            max={spec.H[1]}
            step={1}
            onChange={(v) => {
              setH(Math.round(v));
              stepper.reset();
            }}
            format={(v) => `${Math.round(v)}`}
          />
          <Segmented
            label={en ? 'Theory explains using' : 'La teoría explica con'}
            value={mode}
            options={[
              { value: 'min', label: en ? 'the negative cycle' : 'el ciclo negativo' },
              { value: 'full', label: en ? 'the full assignment' : 'toda la asignación' },
            ]}
            onChange={(m) => {
              setMode(m);
              stepper.reset();
            }}
          />
          <Player locale={locale} stepper={stepper} label={(s) => en ? `round ${s + 1} of ${run.steps.length}` : `vuelta ${s + 1} de ${run.steps.length}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Rounds with negative cycle' : 'Vueltas con el ciclo negativo'} value={`${runs.min.steps.length} (${runs.min.result === 'sat' ? 'sat' : 'unsat'})`} color={VIZ(1)} emphasis={mode === 'min'} />
          <Readout label={en ? 'Rounds with full assignment' : 'Vueltas con toda la asignación'} value={`${runs.full.steps.length} (${runs.full.result === 'sat' ? 'sat' : 'unsat'})`} color={VIZ(8)} emphasis={mode === 'full'} />
          <Readout label={en ? 'Mean clause length: cycle · assignment' : 'Longitud media de la cláusula: ciclo · asignación'} value={`${avgLen('min')} · ${avgLen('full')}`} />
          <Readout label={en ? 'Total duration (one machine: H must be at least the sum)' : 'Suma de duraciones (una máquina: hace falta H ≥ suma)'} value={String(spec.tasks.reduce((a, t) => a + t.d, 0))} />
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <div style={{ font: '12.5px var(--font-sans)', color: 'var(--ink-2)' }}>
          {en ? 'Durations:' : 'Duraciones:'}{' '}
          {spec.tasks.map((t, i) => (
            <span key={t.name}>
              <b style={{ color: TASK_COLOR[t.name] }}>{t.name}</b> = {t.d}
              {i < spec.tasks.length - 1 ? ', ' : ''}
            </span>
          ))}
          {spec.prec.length ? (en ? `. Also, ${spec.prec.map(([a, b]) => `${a} finishes before ${b} starts`).join('; ')}.` : `. Además, ${spec.prec.map(([a, b]) => `${a} termina antes de que empiece ${b}`).join('; ')}.`) : '.'} {en ? '“X < Y” means X finishes before Y starts.' : '«X < Y» significa que X termina antes de que empiece Y.'}
        </div>
        <div style={{ font: '700 12.5px var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'Round' : 'Vuelta'} {k + 1}</div>
        <Bubble who={en ? 'SAT: I propose this assignment of the Boolean abstraction' : 'SAT: propongo esta asignación de la abstracción booleana'} color={VIZ(1)} align="left">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {pairView.map(({ p, q, tp, tq }) => (
              <span key={p} style={{ display: 'inline-flex', gap: 3 }}>
                <Chip tone={tp && tq ? 'bad' : tp ? 'plain' : 'muted'}>{tp ? inst.atoms[p].label : `¬(${inst.atoms[p].label})`}</Chip>
                <Chip tone={tp && tq ? 'bad' : tq ? 'plain' : 'muted'}>{tq ? inst.atoms[q].label : `¬(${inst.atoms[q].label})`}</Chip>
              </span>
            ))}
          </div>
          <div style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-3)', marginTop: 4 }}>{en ? `plus unit constraints: start and end bounds${spec.prec.length ? ' and precedence' : ''}` : `más las unidades: cotas de inicio y fin${spec.prec.length ? ' y la precedencia' : ''}`}</div>
        </Bubble>
        <Bubble who={cur.verdict.ok ? (en ? 'Theory: consistent; here is a model' : 'Teoría: consistente; este es un modelo') : (en ? 'Theory: inconsistent; the explanation is' : 'Teoría: inconsistente; la explicación es')} color={cur.verdict.ok ? VIZ(3) : VIZ(8)} align="right">
          {cur.verdict.ok ? (
            <Gantt inst={inst} model={cur.verdict.model} locale={locale} />
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {conflictInfo!.map((l) => (
                  <Chip key={l} tone="bad">
                    {litText(inst.atoms, l)}
                  </Chip>
                ))}
              </div>
              <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-2)', marginTop: 6, overflowWrap: 'anywhere' }}>
                {en ? 'Blocking clause' : 'Cláusula de bloqueo'} ({conflictInfo!.length} {en ? 'literals' : 'literales'}): {conflictInfo!.map((l) => litText(inst.atoms, -l)).join(' ∨ ')}
              </div>
            </>
          )}
        </Bubble>
        {final && <Callout tone={run.result === 'sat' ? 'good' : 'warn'}>{final}</Callout>}
        {shownLearned.length > 0 && (
          <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-2)', minWidth: 0 }}>
            <div style={{ fontWeight: 600, marginBottom: 2 }}>
              {en ? 'Learned clauses' : 'Cláusulas aprendidas'}: {learned.length}
              {learned.length > shownLearned.length ? (en ? ' (latest)' : ' (las últimas)') : ''}
            </div>
            {shownLearned.map((s, i) => (
              <div key={i} style={{ overflowWrap: 'anywhere', color: i === shownLearned.length - 1 && !cur.verdict.ok ? 'var(--ink)' : 'var(--ink-3)' }}>
                {s.expl!.length > 8 && narrow ? `${s.expl!.length} ${en ? 'literals' : 'literales'}: ${s.expl!.slice(0, 3).map((l) => litText(inst.atoms, -l)).join(' ∨ ')} ∨ …` : s.expl!.map((l) => litText(inst.atoms, -l)).join(' ∨ ')}
              </div>
            ))}
          </div>
        )}
        <Legend
          items={[
            { label: en ? 'true atom' : 'átomo cierto', color: 'var(--ink-3)', kind: 'line' },
            { label: en ? 'false atom' : 'átomo falso', color: 'var(--viz-grid)', kind: 'line' },
            { label: en ? 'both orders at once (or explanation)' : 'las dos órdenes a la vez (o la explicación)', color: VIZ(8), kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
