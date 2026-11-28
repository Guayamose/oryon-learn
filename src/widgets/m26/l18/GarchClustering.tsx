import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Callout, Legend, LineChart, Plot, PointMark, Readout, Segment, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const N = 600;
const LAGS = 20;
const INITIAL_VARIANCE = 1;
const VARIANCE_LIMIT = 1e12;
const INITIAL_SEED = 2618;

type Path = { returns: number[]; sigma: number[]; truncated: boolean };

/** Modelo con inicialización fija; la semilla conserva las innovaciones al variar los parámetros. */
function simulate(omega: number, alpha: number, beta: number, seed: number): Path {
  const random = rng(seed);
  const returns: number[] = [];
  const sigma: number[] = [];
  let variance = INITIAL_VARIANCE;
  for (let t = 0; t < N; t++) {
    if (!Number.isFinite(variance) || variance > VARIANCE_LIMIT) return { returns, sigma, truncated: true };
    const volatility = Math.sqrt(variance);
    const value = volatility * random.normal();
    sigma.push(volatility);
    returns.push(value);
    variance = omega + alpha * value * value + beta * variance;
  }
  return { returns, sigma, truncated: false };
}

/** ACF centrada, con igual denominador en todos los retardos. */
function sampleAcf(values: number[]): number[] | null {
  if (values.length <= LAGS) return null;
  const average = values.reduce((sum, v) => sum + v, 0) / values.length;
  const centered = values.map((v) => v - average);
  const denominator = centered.reduce((sum, v) => sum + v * v, 0);
  if (denominator === 0) return null;
  return Array.from({ length: LAGS }, (_, i) => {
    const lag = i + 1;
    let covariance = 0;
    for (let t = lag; t < centered.length; t++) covariance += centered[t] * centered[t - lag];
    return covariance / denominator;
  });
}

function AcfLabels() {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[-1, 0, 1].map((v) => <text key={`y${v}`} x={r2(sx(-0.6))} y={r2(sy(v) + 3)} textAnchor="end">{v}</text>)}
    {[5, 10, 15, 20].map((v) => <text key={`x${v}`} x={r2(sx(v))} y={r2(sy(-1.18))} textAnchor="middle">{v}</text>)}
  </g>;
}

function AcfPlot({ values, color, title, locale }: { values: number[] | null; color: string; title: string; locale: Locale }) {
  if (!values) return <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', minHeight: 160 }}>{locale === 'en' ? 'The ACF cannot be calculated: too few observations or zero sample variance.' : 'La ACF no se calcula: hay muy pocas observaciones o varianza muestral nula.'}</div>;
  return <>
    <Plot x={[-3, LAGS + 1]} y={[-1.32, 1.12]} equal={false} height={190} axes={false} grid="major" margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ariaLabel={title}>
      <AcfLabels />
      <Segment from={[0, 0]} to={[LAGS + 1, 0]} color="var(--ink-2)" width={1} />
      {values.map((value, i) => <g key={i}>
        <Segment from={[i + 1, 0]} to={[i + 1, value]} color={color} width={2} />
        <PointMark at={[i + 1, value]} color={color} r={2.8} />
      </g>)}
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{locale === 'en' ? 'Lag' : 'Retardo'}</div>
  </>;
}

/** Agrupación de volatilidad y dependencia de los cuadrados en un GARCH(1,1). */
export default function GarchClustering({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [omega, setOmega] = useState(0.04);
  const [alpha, setAlpha] = useState(0.12);
  const [beta, setBeta] = useState(0.82);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const path = useMemo(() => simulate(omega, alpha, beta, seed), [omega, alpha, beta, seed]);
  const phi = alpha + beta;
  const finiteVariance = phi < 1 - 1e-10;
  const fourthCoefficient = 3 * alpha * alpha + 2 * alpha * beta + beta * beta;
  const finiteFourth = fourthCoefficient < 1 - 1e-10;
  const acfReturns = useMemo(() => sampleAcf(path.returns), [path]);
  const acfSquares = useMemo(() => sampleAcf(path.returns.map((v) => v * v)), [path]);
  const variance = finiteVariance ? omega / (1 - phi) : null;
  const asPoints = (values: number[]): Vec2[] => values.map((v, i) => [i + 1, v]);
  return <Widget locale={locale} layout="bottom" hint={tr("Ajusta α y β manteniendo las innovaciones; compara la ACF de rendimientos con la de sus cuadrados.")}
    onReset={() => { setOmega(0.04); setAlpha(0.12); setBeta(0.82); setSeed(INITIAL_SEED); }}
    controls={<>
      <Slider label={tr("Constante ω")} value={omega} min={0.01} max={0.4} step={0.01} onChange={setOmega} />
      <Slider label={tr("Respuesta al choque α")} value={alpha} min={0} max={0.4} step={0.01} onChange={setAlpha} />
      <Slider label={tr("Persistencia de h: β")} value={beta} min={0} max={1} step={0.01} onChange={setBeta} />
      <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nuevas innovaciones")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Persistencia α + β")} value={num(phi, 2)} />
      <Readout label={tr("Varianza estacionaria")} value={variance === null ? tr("Sin valor finito") : num(variance, 3)} />
      <Readout label={tr("Factor del cuarto momento")} value={num(fourthCoefficient, 3)} />
      <Readout label={tr("Cuarto momento estacionario")} value={finiteFourth ? tr("Finito") : tr("No finito")} />
      <Readout label={tr("Observaciones mostradas")} value={`${path.returns.length} / ${N}`} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El modelo es εₜ=√hₜ zₜ y hₜ₊₁=ω+αεₜ²+βhₜ, con zₜ normales estándar independientes. La primera varianza se fija en h₀=")}{""}{INITIAL_VARIANCE}{""}{tr("; no se descarta ningún periodo de calentamiento. Las curvas muestran una trayectoria, no promedios de muchas réplicas.")}{""}</p>
    {path.truncated && <Callout tone="warn">{""}{tr("La trayectoria se detuvo antes de")}{" "}{N} {""}{tr("observaciones: la siguiente varianza superó")}{" "}{VARIANCE_LIMIT.toExponential(0)}{""}{tr(". Las gráficas y ACF usan únicamente la secuencia mostrada, sin rellenar ni ocultar la truncación.")}{""}</Callout>}
    {!finiteVariance && <Callout tone="warn">{""}{tr("Con α+β≥1 no hay varianza incondicional estacionaria finita. La simulación inicializada sigue teniendo varianza finita en cada instante finito; su trayectoria no es una muestra de ese régimen de segundo momento.")}{""}</Callout>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 20rem), 1fr))', gap: '1rem' }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Rendimientos simulados εₜ")}{""}</p>
        <LineChart series={[{ name: tr("Rendimiento"), points: asPoints(path.returns), color: 'var(--viz-1)' }]} x={{ label: tr("Tiempo") }} height={210} hover={false} endDots={false} />
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Desviación condicional σₜ=√hₜ")}{""}</p>
        <LineChart series={[{ name: tr("σ condicional"), points: asPoints(path.sigma), color: 'var(--viz-2)' }]} x={{ label: tr("Tiempo") }} height={210} hover={false} endDots={false} />
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("ACF muestral de εₜ")}{""}</p>
        <AcfPlot locale={locale} values={acfReturns} color="var(--viz-1)" title={tr("Autocorrelación muestral de los rendimientos")} />
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("ACF muestral de εₜ²")}{""}</p>
        <AcfPlot locale={locale} values={acfSquares} color="var(--viz-3)" title={tr("Autocorrelación muestral de los rendimientos cuadrados")} />
      </div>
    </div>
    <Legend items={[{ label: tr("Rendimiento"), color: 'var(--viz-1)', kind: 'line' }, { label: tr("Volatilidad condicional"), color: 'var(--viz-2)', kind: 'line' }, { label: tr("ACF de cuadrados"), color: 'var(--viz-3)', kind: 'dot' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La ACF muestral usa las observaciones disponibles, su media y un denominador común en todos los retardos. Los rendimientos pueden carecer de autocorrelación lineal y tener cuadrados dependientes. No se presentan las bandas iid como si fueran válidas para los cuadrados heterocedásticos; la muestra finita fluctúa.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Si α+β<1, la solución estacionaria tiene E[ε²]=ω/(1−α−β). Su cuarto momento es finito cuando 3α²+2αβ+β²<1 con innovaciones normales. Sin cuarto momento finito, la ACF poblacional usual de ε² no está definida, aunque siempre pueda calcularse una correlación de una muestra no constante.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La estacionariedad estricta es distinta de tener varianza finita: bajo las hipótesis de este modelo requiere E log(αz²+β)<0. Por ejemplo, α+β puede ser igual o mayor que uno y cumplirse esa condición logarítmica. La trayectoria empieza con varianza fijada, así que incluso cuando existe un régimen estacionario su inicio es transitorio.")}{""}</p>
  </Widget>;
}
