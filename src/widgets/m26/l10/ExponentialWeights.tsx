import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, PointMark, Readout, Segment, Slider, Widget, num, pct, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const N = 40;
const CHANGE = 21;
const INITIAL_LEVEL = 3;
const INITIAL_SEED = 2610;

/** Modelo explícito: dos niveles constantes y ruido normal independiente. */
function observations(seed: number): number[] {
  const random = rng(seed);
  return Array.from({ length: N }, (_, index) => (index + 1 < CHANGE ? 3 : 7) + random.normal(0, 0.8));
}

/** ℓ₀ es un valor inicial fijado; cada ℓₜ pronostica la siguiente observación. */
function levels(series: number[], alpha: number): number[] {
  const result = [INITIAL_LEVEL];
  for (const value of series) result.push(alpha * value + (1 - alpha) * result[result.length - 1]);
  return result;
}

function PlotLabels({ xTicks, yTicks, xAt, labelY }: { xTicks: number[]; yTicks: number[]; xAt: number; labelY: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {xTicks.map((tick) => <text key={`x${tick}`} x={r2(sx(tick))} y={r2(sy(labelY))} textAnchor="middle">{tick}</text>)}
    {yTicks.map((tick) => <text key={`y${tick}`} x={r2(sx(xAt) - 6)} y={r2(sy(tick) + 3)} textAnchor="end">{num(tick, 1)}</text>)}
  </g>;
}

function InitialLabel({ at, y, locale = 'es' }: { at: number; y: number; locale?: Locale }) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const { sx, sy } = usePlot();
  return <text aria-hidden="true" fill="var(--ink-2)" fontSize="10" x={r2(sx(at))} y={r2(sy(y))} textAnchor="middle">{""}{tr("inicio")}{""}</text>;
}

/** Pesos de todas las observaciones disponibles y del estado inicial. */
export default function ExponentialWeights({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [alpha, setAlpha] = useState(0.2);
  const [time, setTime] = useState(30);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const series = useMemo(() => observations(seed), [seed]);
  const history = useMemo(() => levels(series, alpha), [series, alpha]);
  const weights = Array.from({ length: time }, (_, k) => alpha * (1 - alpha) ** k);
  const initialWeight = (1 - alpha) ** time;
  const forecast = history[time];
  const observed = series.slice(0, time);
  const minimum = Math.min(INITIAL_LEVEL, ...observed);
  const maximum = Math.max(INITIAL_LEVEL, ...observed);
  const padding = Math.max(1, (maximum - minimum) * 0.17);
  const bottom = minimum - padding * 2;
  const top = maximum + padding;
  const predictions: Vec2[] = Array.from({ length: time + 1 }, (_, i) => [i + 1, history[i]]);
  const baseline: Vec2[] = time < CHANGE
    ? [[1, 3], [time, 3]]
    : [[1, 3], [CHANGE, 3], [CHANGE, 7], [time, 7]];
  const ticks = [0, 5, 10, 15, 20, 25, 30, 35].filter((k) => k < time);
  const initialX = time + 2;
  return <Widget locale={locale} layout="bottom" onReset={() => { setAlpha(0.2); setTime(30); setSeed(INITIAL_SEED); }}
    hint={tr("Varía α y el instante observado. Compara cuánto pesan los datos recientes con la capacidad de seguir el cambio de nivel.")}
    controls={<>
      <Slider label={tr("Suavizado α")} value={alpha} min={0} max={1} step={0.05} onChange={setAlpha} />
      <Slider label={tr("Observaciones disponibles t")} value={time} min={1} max={N} step={1} onChange={setTime} />
      <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nuevo ruido")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Predicción para t+1")} value={num(forecast, 3)} color="var(--viz-2)" />
      <Readout label={tr("Peso de la última observación")} value={pct(weights[0], 1)} />
      <Readout label={tr("Peso del nivel inicial")} value={pct(initialWeight, 2)} />
      <Readout label={tr("Suma de todos los pesos")} value={num(weights.reduce((sum, w) => sum + w, initialWeight), 6)} />
      <Readout label={tr("Semilla del ruido")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("El modelo de muestra tiene nivel 3 hasta t=20 y nivel 7 desde t=21; a cada valor se suma ruido normal independiente con desviación típica 0.8. El nivel inicial fijado es ℓ₀=3. Solo se muestran las observaciones disponibles hasta t.")}{"\n    "}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: '0.8rem' }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem 0' }}>{""}{tr("Observaciones y predicción de un paso")}{""}</p>
        <Plot x={[-6, N + 4]} y={[bottom, top]} height={230} equal={false} axes={false} grid="major" xStep={10} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={tr("Observaciones disponibles y predicciones a un paso")}>
          <PlotLabels xTicks={[0, 10, 20, 30, 40]} yTicks={[minimum, (minimum + maximum) / 2, maximum]} xAt={0} labelY={minimum - padding * 1.2} />
          <Curve points={baseline} color="var(--ink-2)" width={1.5} dashed />
          <Curve points={predictions} color="var(--viz-2)" width={2.2} />
          {observed.map((value, i) => <PointMark key={i} at={[i + 1, value]} color="var(--viz-1)" r={2.5} />)}
          <PointMark at={[time + 1, forecast]} color="var(--viz-2)" r={5} hollow />
        </Plot>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Tiempo t")}{""}</div>
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem 0' }}>{""}{tr("Pesos de la predicción para t+1")}{""}</p>
        <Plot x={[-5, time + 5]} y={[-0.22, 1.08]} height={230} equal={false} axes={false} grid="major" xStep={5} yStep={0.25} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={tr("Pesos por antigüedad y peso del nivel inicial")}>
          <PlotLabels xTicks={ticks} yTicks={[0, 0.5, 1]} xAt={0} labelY={-0.13} />
          <InitialLabel locale={locale} at={initialX} y={-0.13} />
          <Segment from={[0, 0]} to={[initialX, 0]} color="var(--ink-2)" width={1} />
          {weights.map((weight, lag) => <Segment key={lag} from={[lag, 0]} to={[lag, weight]} width={4} color="var(--viz-1)" />)}
          <Segment from={[initialX, 0]} to={[initialX, initialWeight]} width={5} color="var(--viz-3)" />
        </Plot>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Antigüedad: 0 es la observación más reciente")}{""}</div>
      </div>
    </div>
    <Legend items={[
      { label: tr("Observaciones"), color: 'var(--viz-1)', kind: 'dot' },
      { label: tr("Predicción de un paso"), color: 'var(--viz-2)', kind: 'line' },
      { label: tr("Nivel del modelo"), color: 'var(--ink-2)', kind: 'dash' },
      { label: tr("Peso del nivel inicial"), color: 'var(--viz-3)', kind: 'line' },
    ]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("La recursión ℓₜ=αyₜ+(1−α)ℓₜ₋₁ produce la predicción ℓₜ para t+1. El peso de yₜ₋ₖ es α(1−α)ᵏ para k=0,…,t−1, y el de ℓ₀ es (1−α)ᵗ. Se incluyen todos los pesos, que suman uno. El círculo hueco indica la próxima predicción; cada punto anterior de la curva utiliza solo los datos disponibles antes de ese instante.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Un α alto da más peso a lo reciente: suele seguir antes un salto de nivel, pero también traslada más ruido a la predicción. Con α=1 la predicción siguiente es la última observación; con α=0 siempre permanece en el valor inicial. Una sola trayectoria no determina cuál es el mejor α: compáralos en datos posteriores que no se hayan usado para ajustarlo.")}{"\n    "}</p>
  </Widget>;
}
