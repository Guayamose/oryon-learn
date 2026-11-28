import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Legend, Plot, PointMark, Readout, Segment, Slider, Widget, num, r2, rng, usePlot } from '@/widgets/kit';

const REPLICATES = 2000;
const INITIAL_SEED = 2606;

type Observation = { typical: number; seen: number; age: number; remaining: number };

/**
 * En una renovación estacionaria con intervalos Gamma(k, 1/k), el intervalo
 * que contiene un instante independiente se pondera por su longitud y es
 * Gamma(k+1, 1/k). Condicionado a ese intervalo, la posición es uniforme.
 * Se generan por separado un intervalo típico y uno visto por un pasajero.
 */
function experiment(k: number, seed: number): Observation[] {
  const random = rng(seed);
  const exponential = () => -Math.log1p(-random.uniform()) / k;
  return Array.from({ length: REPLICATES }, () => {
    let typical = 0;
    let seen = 0;
    for (let i = 0; i < k; i++) typical += exponential();
    for (let i = 0; i < k + 1; i++) seen += exponential();
    const age = random.uniform() * seen;
    return { typical, seen, age, remaining: seen - age };
  });
}

function TimelineLabels({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const { sx, sy } = usePlot();
  return (
    <g fill="var(--ink-2)" fontSize="12" aria-hidden="true">
      <text x={r2(sx(0))} y={r2(sy(1.98))}>{""}{tr("Intervalo típico")}{""}</text>
      <text x={r2(sx(0))} y={r2(sy(0.92))}>{""}{tr("Intervalo visto por el pasajero")}{""}</text>
    </g>
  );
}

/** Enseña el sesgo de longitud y distingue el intervalo completo de la espera residual. */
export default function InspectionBus({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [shape, setShape] = useState(1);
  const [meanInterval, setMeanInterval] = useState(1);
  const [example, setExample] = useState(1);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const samples = useMemo(() => experiment(shape, seed), [shape, seed]);
  const current = samples[example - 1];
  const average = (field: 'typical' | 'seen' | 'remaining') =>
    meanInterval * samples.reduce((sum, observation) => sum + observation[field], 0) / REPLICATES;
  const theorySeen = meanInterval * (1 + 1 / shape);
  const rows = [
    { label: tr("Intervalo típico"), sample: average('typical'), theory: meanInterval, color: 'var(--viz-1)' },
    { label: tr("Intervalo observado"), sample: average('seen'), theory: theorySeen, color: 'var(--viz-2)' },
    { label: tr("Espera restante"), sample: average('remaining'), theory: theorySeen / 2, color: 'var(--viz-7)' },
  ];
  const scale = Math.max(...rows.map((row) => Math.max(row.sample, row.theory))) * 1.12;
  const typical = current.typical * meanInterval;
  const seen = current.seen * meanInterval;
  const age = current.age * meanInterval;
  const remaining = current.remaining * meanInterval;
  const xmax = Math.max(typical, seen, 0.2) * 1.08;

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Cambia la variabilidad con k y elige un pasajero. Compara el intervalo completo con su espera restante.")}
      onReset={() => { setShape(1); setMeanInterval(1); setExample(1); setSeed(INITIAL_SEED); }}
      controls={
        <>
          <Slider label={tr("Forma Erlang k")} value={shape} min={1} max={8} step={1} onChange={setShape} />
          <Slider label={tr("Intervalo medio entre autobuses (min)")} value={meanInterval} min={0.5} max={4} step={0.1} onChange={setMeanInterval} />
          <Slider label={tr("Ejemplo de pasajero")} value={example} min={1} max={100} step={1} onChange={setExample} />
          <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nueva muestra")}{""}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Intervalo típico del ejemplo")} value={`${num(typical, 2)} min`} />
          <Readout label={tr("Intervalo observado del ejemplo")} value={`${num(seen, 2)} min`} />
          <Readout label={tr("Espera restante del ejemplo")} value={`${num(remaining, 2)} min`} />
          <Readout label={tr("Coeficiente de variación entre autobuses")} value={num(1 / Math.sqrt(shape), 3)} />
          <Readout label={tr("Semilla")} value={String(seed)} />
        </>
      }
    >
      <Plot x={[-0.05 * xmax, xmax]} y={[-0.1, 2.3]} equal={false} height={190} axes={false} grid={false} margin={{ left: 16, right: 16, top: 10, bottom: 10 }} ariaLabel={tr("Intervalo típico y el intervalo observado por un pasajero con su tiempo restante")}>
        <TimelineLabels locale={locale} />
        <Segment from={[0, 1.62]} to={[typical, 1.62]} color="var(--viz-1)" width={4} />
        <PointMark at={[0, 1.62]} color="var(--viz-1)" r={4} />
        <PointMark at={[typical, 1.62]} color="var(--viz-1)" r={4} />
        <Segment from={[0, 0.55]} to={[seen, 0.55]} color="var(--viz-2)" width={4} />
        <Segment from={[age, 0.55]} to={[seen, 0.55]} color="var(--viz-7)" width={6} />
        <PointMark at={[0, 0.55]} color="var(--viz-2)" r={4} />
        <PointMark at={[seen, 0.55]} color="var(--viz-2)" r={4} />
        <PointMark at={[age, 0.55]} color="var(--viz-7)" r={5} />
      </Plot>
      <Legend items={[
        { label: tr("Entre autobuses"), color: 'var(--viz-1)', kind: 'line' },
        { label: tr("Intervalo que contiene al pasajero"), color: 'var(--viz-2)', kind: 'line' },
        { label: tr("Llegada del pasajero y espera"), color: 'var(--viz-7)', kind: 'line' },
      ]} />

      <div style={{ margin: '0.8rem 0.5rem 0', color: 'var(--ink)', fontWeight: 650 }}>{""}{tr("Medias en")}{" "}{REPLICATES} {" "}{tr("réplicas")}{""}</div>
      <div style={{ display: 'grid', gap: '0.65rem', margin: '0.5rem 0.5rem 0' }}>
        {rows.map((row) => (
          <div key={row.label} style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.3rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
              <span>{row.label}</span><span>{""}{tr("Muestra")}{" "}{num(row.sample, 2)} {" "}{tr("min · teoría")}{" "}{num(row.theory, 2)} min</span>
            </div>
            <div style={{ position: 'relative', height: '0.75rem', backgroundColor: 'var(--line)', borderRadius: '0.25rem', marginTop: '0.25rem' }}>
              <div style={{ width: `${r2(100 * row.sample / scale)}%`, height: '100%', backgroundColor: row.color, borderRadius: '0.25rem' }} />
              <div title={tr("Media teórica")} style={{ position: 'absolute', left: `${r2(100 * row.theory / scale)}%`, top: '-0.15rem', width: '2px', height: '1.05rem', backgroundColor: 'var(--ink)' }} />
            </div>
          </div>
        ))}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.7rem 0.5rem 0' }}>
        {"\n        "}{tr("Cada barra es una media simulada; la marca fina indica su valor teórico. El modelo es una renovación estacionaria con intervalos Erlang de media μ y forma k. Un instante independiente cae más a menudo en intervalos largos: el intervalo observado tiene media μ(1 + 1/k) y la espera restante, la mitad. Con k = 1 las llegadas son de Poisson; al aumentar k, los intervalos son más regulares.")}{"\n      "}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem 0.5rem 0' }}>
        {"\n        "}{tr("El intervalo típico y el observado del ejemplo son sorteos independientes de sus respectivas leyes; el pasajero se sitúa uniformemente dentro del observado. No se está simulando una única línea de autobuses con pasajeros reales.")}{"\n      "}</p>
    </Widget>
  );
}
