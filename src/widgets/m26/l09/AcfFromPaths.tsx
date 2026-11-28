import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, Readout, Segment, Segmented, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

type Model = 'iid' | 'ar' | 'trend' | 'walk' | 'garch';
const N = 400;
const LAGS = 20;
const INITIAL_SEED = 2609;

/** Una sola trayectoria, generada con las ecuaciones indicadas en el propio gráfico. */
function simulate(model: Model, phi: number, seed: number): number[] {
  const random = rng(seed);
  if (model === 'garch') {
    // Varianza incondicional 1; el descarte inicial aproxima el régimen estacionario.
    let variance = 1;
    let last = 0;
    const values: number[] = [];
    for (let t = 0; t < N + 1000; t++) {
      variance = 0.05 + 0.15 * last * last + 0.8 * variance;
      last = Math.sqrt(variance) * random.normal();
      if (t >= 1000) values.push(last);
    }
    return values;
  }
  let previous = model === 'ar' ? random.normal() : 0;
  return Array.from({ length: N }, (_, t) => {
    const z = random.normal();
    if (model === 'iid') return z;
    if (model === 'trend') return 0.025 * t + z;
    if (model === 'walk') { previous += z; return previous; }
    previous = phi * previous + Math.sqrt(1 - phi * phi) * z;
    return previous;
  });
}

/** ACF centrada con divisor n para todas las autocovarianzas. */
function acf(values: number[]): number[] {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const centered = values.map((value) => value - mean);
  const sumSquares = centered.reduce((sum, value) => sum + value * value, 0);
  if (sumSquares === 0) return Array(LAGS + 1).fill(0);
  return Array.from({ length: LAGS + 1 }, (_, lag) => {
    let sum = 0;
    for (let t = lag; t < values.length; t++) sum += centered[t] * centered[t - lag];
    return sum / sumSquares;
  });
}

const details: Record<Model, string> = {
  iid: 'Xₜ = Zₜ, con Zₜ normales independientes de media cero y varianza uno.',
  ar: 'Xₜ = φXₜ₋₁ + √(1−φ²)Zₜ, con inicio normal de varianza uno. La varianza marginal es uno para |φ| < 1.',
  trend: 'Xₜ = 0.025t + Zₜ: una tendencia determinista más ruido independiente. La media cambia con el tiempo.',
  walk: 'Xₜ = Xₜ₋₁ + Zₜ, con X₀ = 0: los incrementos son independientes, pero la varianza del nivel crece.',
  garch: 'Xₜ = √hₜ Zₜ; hₜ = 0.05 + 0.15Xₜ₋₁² + 0.80hₜ₋₁. Se descartan 1000 pasos iniciales para aproximar el régimen estacionario.',
};

function GraphLabels({ xTicks, yTicks, xMin, labelY }: { xTicks: number[]; yTicks: number[]; xMin: number; labelY: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {xTicks.map((tick) => <text key={`x${tick}`} x={r2(sx(tick))} y={r2(sy(labelY))} textAnchor="middle">{tick}</text>)}
    {yTicks.map((tick) => <text key={`y${tick}`} x={r2(sx(xMin) - 6)} y={r2(sy(tick) + 3)} textAnchor="end">{num(tick, 1)}</text>)}
  </g>;
}

function Correlogram({ values, band, title, color, locale = 'es' }: { values: number[]; band: number; title: string; color: string; locale?: Locale }) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  return <div style={{ minWidth: 0 }}>
    <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{title}</p>
    <Plot x={[-3, LAGS + 1]} y={[-1.45, 1.15]} height={190} equal={false} grid="major" axes={false} xStep={5} yStep={0.5} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={title}>
      <GraphLabels xTicks={[0, 5, 10, 15, 20]} yTicks={[-1, 0, 1]} xMin={0} labelY={-1.32} />
      <Segment from={[0, 0]} to={[LAGS, 0]} color="var(--ink-2)" width={1} />
      <Segment from={[0, band]} to={[LAGS, band]} color="var(--ink-2)" width={1.2} dashed />
      <Segment from={[0, -band]} to={[LAGS, -band]} color="var(--ink-2)" width={1.2} dashed />
      {values.slice(1).map((value, i) => <Segment key={i} from={[i + 1, 0]} to={[i + 1, value]} color={color} width={3} />)}
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Retardo")}{""}</div>
  </div>;
}

/** Una realización no permite concluir independencia ni estacionariedad por sí sola. */
export default function AcfFromPaths({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [model, setModel] = useState<Model>('ar');
  const [phi, setPhi] = useState(0.8);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const path = useMemo(() => simulate(model, phi, seed), [model, phi, seed]);
  const correlations = useMemo(() => acf(path), [path]);
  const squared = useMemo(() => acf(path.map((x) => x * x)), [path]);
  const band = 1.96 / Math.sqrt(N);
  const points: Vec2[] = path.map((value, t) => [t + 1, value]);
  const low = Math.min(...path);
  const high = Math.max(...path);
  const pad = Math.max((high - low) * 0.12, 0.1);
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia de proceso y de semilla: compara la dependencia de los niveles con la de sus cuadrados.")} onReset={() => { setModel('ar'); setPhi(0.8); setSeed(INITIAL_SEED); }} controls={<>
    <Segmented label={tr("Proceso")} value={model} onChange={setModel} options={[
      { value: 'iid', label: tr("Ruido iid") }, { value: 'ar', label: 'AR(1)' }, { value: 'trend', label: tr("Tendencia") },
      { value: 'walk', label: tr("Paseo") }, { value: 'garch', label: 'GARCH' },
    ]} />
    {model === 'ar' && <Slider label={tr("Persistencia φ")} value={phi} min={-0.95} max={0.95} step={0.05} onChange={setPhi} />}
    <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nueva trayectoria")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Observaciones")} value={String(N)} />
    <Readout label={tr("ACF de niveles, retardo 1")} value={num(correlations[1], 3)} />
    <Readout label={tr("ACF de cuadrados, retardo 1")} value={num(squared[1], 3)} />
    <Readout label={tr("Banda de referencia iid")} value={`±${num(band, 3)}`} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>{tr(details[model])}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 285px), 1fr))', gap: '0.7rem' }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{""}{tr("Una trayectoria finita")}{""}</p>
        <Plot x={[-85, N + 15]} y={[low - 2.8 * pad, high + pad]} equal={false} height={190} axes={false} grid="major" xStep={100} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={tr("Trayectoria observada")}>
          <GraphLabels xTicks={[1, 100, 200, 300, 400]} yTicks={[low, (low + high) / 2, high]} xMin={1} labelY={low - 1.8 * pad} />
          <Curve points={points} color="var(--viz-1)" width={1.5} />
        </Plot>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Tiempo")}{""}</div>
      </div>
      <Correlogram locale={locale} values={correlations} band={band} title={tr("ACF muestral de niveles")} color="var(--viz-1)" />
      <Correlogram locale={locale} values={squared} band={band} title={tr("ACF muestral de cuadrados")} color="var(--viz-3)" />
    </div>
    <Legend items={[{ label: tr("Correlaciones muestrales"), color: 'var(--viz-1)' }, { label: tr("Cuadrados"), color: 'var(--viz-3)' }, { label: tr("Referencia iid puntual"), color: 'var(--ink-2)', kind: 'dash' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("Cada ACF usa la media de su propia serie y el mismo divisor n en todos los retardos. Las líneas ±1.96/√n son una referencia asintótica puntual para una serie iid con momentos adecuados, no una banda simultánea ni un criterio universal. En presencia de dependencia o heterocedasticidad, incluso si los niveles no están correlacionados, su varianza puede ser distinta y estas líneas no son un contraste válido sin ajustar. En tendencia y paseo, la ACF muestral describe la trayectoria, pero no una ACF estacionaria del proceso.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("La ausencia de barras visibles no prueba independencia. En GARCH los niveles tienen autocorrelación teórica nula, aunque sus cuadrados dependen del pasado; una muestra finita puede apartarse de ese patrón. Cambia la semilla para observar la variación muestral.")}{"\n    "}</p>
  </Widget>;
}
