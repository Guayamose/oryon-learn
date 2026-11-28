import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, PointMark, Readout, Segment, Slider, Toggle, Widget, num, pct, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const N = 180;
const INITIAL_SEED = 2620;
const PHI = 0.4;
const SIGMA_LOW = 0.5;
const TRANSITION = [[0.97, 0.03], [0.10, 0.90]];
const PI = [10 / 13, 3 / 13];
const LOG_P = TRANSITION.map((row) => row.map(Math.log));

type Simulation = { states: number[]; observations: number[] };
type Inference = { predicted: number[][]; filtered: number[][]; smoothed: number[][]; logLikelihood: number };

/** Mantiene los mismos uniformes y normales al variar la desviación de cada régimen. */
function simulate(high: number, seed: number): Simulation {
  const random = rng(seed), states: number[] = [], observations: number[] = [];
  let state = random.uniform() < PI[1] ? 1 : 0;
  let previous = 0;
  for (let t = 0; t < N; t++) {
    if (t > 0) state = random.uniform() < TRANSITION[state][1] ? 1 : 0;
    const value = PHI * previous + (state ? high : SIGMA_LOW) * random.normal();
    states.push(state); observations.push(value); previous = value;
  }
  return { states, observations };
}

function logsum(values: number[]): number {
  const max = Math.max(...values);
  return max + Math.log(values.reduce((sum, value) => sum + Math.exp(value - max), 0));
}

/** Forward de Hamilton y paso inverso de Kim para un AR con retardo observado. */
export function inferRegimes(observations: number[], high: number): Inference {
  const predLog: number[][] = [], filtLog: number[][] = [];
  let logLikelihood = 0;
  for (let t = 0; t < observations.length; t++) {
    const predicted = t === 0 ? PI.map(Math.log) : [0, 1].map((j) => logsum([0, 1].map((i) => filtLog[t - 1][i] + LOG_P[i][j])));
    const residual = observations[t] - PHI * (t ? observations[t - 1] : 0);
    const weights = predicted.map((value, i) => {
      const sd = i === 0 ? SIGMA_LOW : high;
      return value - Math.log(sd) - 0.5 * Math.log(2 * Math.PI) - 0.5 * (residual / sd) ** 2;
    });
    const normalizer = logsum(weights);
    predLog.push(predicted); filtLog.push(weights.map((value) => value - normalizer));
    logLikelihood += normalizer;
  }
  const smoothLog = filtLog.map((row) => row.slice());
  for (let t = observations.length - 2; t >= 0; t--) {
    const values = [0, 1].map((i) => filtLog[t][i] + logsum([0, 1].map((j) => LOG_P[i][j] + smoothLog[t + 1][j] - predLog[t + 1][j])));
    const normalizer = logsum(values);
    smoothLog[t] = values.map((value) => value - normalizer);
  }
  return { predicted: predLog.map((row) => row.map(Math.exp)), filtered: filtLog.map((row) => row.map(Math.exp)), smoothed: smoothLog.map((row) => row.map(Math.exp)), logLikelihood };
}

function Labels({ low, high, bottom, probability }: { low: number; high: number; bottom: number; probability?: boolean }) {
  const { sx, sy } = usePlot();
  const values = probability ? [0, 0.5, 1] : [low, 0, high];
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {values.filter((v, i) => values.indexOf(v) === i).map((v) => <text key={v} x={r2(sx(-2))} y={r2(sy(v) + 3)} textAnchor="end">{num(v, probability ? 1 : 1)}</text>)}
    {[0, 50, 100, 150].map((v) => <text key={v} x={r2(sx(v))} y={r2(sy(bottom))} textAnchor="middle">{v}</text>)}
  </g>;
}

function RegimeBands({ states, low, high }: { states: number[]; low: number; high: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true">{states.map((state, i) => state === 1 && <rect key={i}
    x={r2(sx(i + 0.5))} y={r2(sy(high))} width={r2(sx(i + 1.5) - sx(i + 0.5) + 0.1)} height={r2(sy(low) - sy(high))}
    fill="var(--viz-3)" fillOpacity={0.14} />)}</g>;
}

/** Diferencia lo conocido al observar cada fecha de la inferencia retrospectiva. */
export default function RegimeProbabilities({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [high, setHigh] = useState(1.5);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const [index, setIndex] = useState(90);
  const [showSmooth, setShowSmooth] = useState(true);
  const [showTruth, setShowTruth] = useState(true);
  const simulation = useMemo(() => simulate(high, seed), [high, seed]);
  const inference = useMemo(() => inferRegimes(simulation.observations, high), [simulation, high]);
  const values = simulation.observations, t = index - 1;
  const extent = Math.max(1, ...values.map(Math.abs)) * 1.1;
  const bottom = -extent * 1.32;
  const series = (values: number[]): Vec2[] => values.map((value, i) => [i + 1, value]);
  const filtered = series(inference.filtered.map((p) => p[1]));
  const smoothed = series(inference.smoothed.map((p) => p[1]));
  return <Widget locale={locale} layout="bottom" hint={tr("Reduce la separación de volatilidades y compara la probabilidad disponible en cada fecha con la revisión retrospectiva.")}
    onReset={() => { setHigh(1.5); setSeed(INITIAL_SEED); setIndex(90); setShowSmooth(true); setShowTruth(true); }}
    controls={<>
      <Slider label={tr("Desviación del régimen 1")} value={high} min={0.5} max={2.5} step={0.05} onChange={setHigh} />
      <Slider label={tr("Fecha seleccionada")} value={index} min={1} max={N} step={1} onChange={setIndex} />
      <Toggle label={tr("Mostrar suavizado retrospectivo")} checked={showSmooth} onChange={setShowSmooth} />
      <Toggle label={tr("Mostrar régimen simulado")} checked={showTruth} onChange={setShowTruth} />
      <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nueva muestra")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Predicción antes de observar")} value={pct(inference.predicted[t][1], 1)} />
      <Readout label={tr("Filtrada en la fecha")} value={pct(inference.filtered[t][1], 1)} />
      {showSmooth && <Readout label={tr("Suavizada con toda la muestra")} value={pct(inference.smoothed[t][1], 1)} />}
      {showTruth && <Readout label={tr("Régimen simulado")} value={String(simulation.states[t])} />}
      <Readout label={tr("Log-verosimilitud")} value={num(inference.logLikelihood, 2)} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La serie simulada sigue Yₜ=0,4Yₜ₋₁+σ(Sₜ)zₜ, con Y₀=0 y zₜ normales estándar independientes. σ(0)=0,5 y σ(1) es ajustable. La cadena usa P=[[0,97; 0,03], [0,10; 0,90]], filas de origen y columnas de destino, e inicia en su distribución estacionaria: P(S₁=1)=3/13.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Los parámetros son conocidos en este experimento. Al cambiar σ(1) se vuelve a simular la serie con los mismos regímenes y los mismos choques estandarizados; no se ajusta el modelo a una serie fija. El sombreado muestra un estado verdadero solo porque aquí se generó artificialmente.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Observaciones y régimen simulado")}{""}</p>
    <Plot x={[-18, N + 4]} y={[bottom, extent * 1.14]} equal={false} axes={false} grid="major" height={230} margin={{ left: 8, right: 10, top: 8, bottom: 8 }} ariaLabel={tr("Serie simulada y régimen de volatilidad")}>
      {showTruth && <RegimeBands states={simulation.states} low={-extent} high={extent} />}
      <Labels low={-extent} high={extent} bottom={-extent * 1.21} />
      <Segment from={[index, -extent]} to={[index, extent]} color="var(--ink-2)" width={1} dashed />
      <Curve points={series(values)} color="var(--viz-1)" width={1.5} />
      <PointMark at={[index, values[t]]} color="var(--viz-1)" r={4} />
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Fecha")}{""}</div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Probabilidad del régimen 1")}{""}</p>
    <Plot x={[-18, N + 4]} y={[-0.24, 1.1]} equal={false} axes={false} grid="major" height={210} margin={{ left: 8, right: 10, top: 8, bottom: 8 }} ariaLabel={tr("Probabilidad filtrada y suavizada del régimen 1")}>
      <Labels low={0} high={1} bottom={-0.16} probability />
      <Segment from={[index, 0]} to={[index, 1]} color="var(--ink-2)" width={1} dashed />
      <Curve points={filtered} color="var(--viz-1)" width={2} />
      {showSmooth && <Curve points={smoothed} color="var(--viz-2)" width={2} dashed />}
      <PointMark at={filtered[t]} color="var(--viz-1)" r={4} />
      {showSmooth && <PointMark at={smoothed[t]} color="var(--viz-2)" r={4} />}
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Fecha")}{""}</div>
    <Legend items={[
      { label: tr("Serie y probabilidad filtrada"), color: 'var(--viz-1)', kind: 'line' },
      ...(showSmooth ? [{ label: tr("Probabilidad suavizada"), color: 'var(--viz-2)', kind: 'dash' as const }] : []),
      ...(showTruth ? [{ label: tr("Régimen 1 simulado"), color: 'var(--viz-3)', kind: 'area' as const }] : []),
    ]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El filtro de Hamilton predice con la matriz de transición y actualiza con la densidad de Yₜ condicionada al valor observado Yₜ₋₁. El suavizador de Kim incorpora también observaciones posteriores. El cálculo usa logaritmos y normalización; aquí el retardo es observado, de modo que no hace falta conservar una historia de estados ocultos.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Si ambas desviaciones son 0,5, las dos densidades coinciden y las probabilidades permanecen en 3/13 con este prior estacionario. El suavizado no tiene por qué ser más extremo en cada fecha y no puede usarse como señal disponible en tiempo real.")}{""}</p>
  </Widget>;
}
