import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, Readout, Slider, Toggle, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const PERIOD = 12;
const N = 120;
const SPIKE = 60;
const INITIAL_SEED = 2610;

/** Recta local tricúbica con ventana de vecinos y pesos de robustez. */
function loess(x: number[], y: number[], target: number, span: number, robust: number[]): number {
  const order = x.map((value, index) => ({ index, distance: Math.abs(value - target) }))
    .sort((a, b) => a.distance - b.distance || a.index - b.index)
    .slice(0, Math.min(span, x.length));
  const radius = Math.max(order[order.length - 1].distance * (1 + 1e-12), 1e-12);
  let sw = 0; let sx = 0; let sy = 0; let sxx = 0; let sxy = 0;
  for (const { index, distance } of order) {
    const u = Math.min(1, distance / radius);
    const w = (1 - u ** 3) ** 3 * robust[index];
    const dx = x[index] - target;
    sw += w; sx += w * dx; sy += w * y[index]; sxx += w * dx * dx; sxy += w * dx * y[index];
  }
  if (sw < 1e-14) return y[order[0].index];
  const det = sw * sxx - sx * sx;
  return Math.abs(det) < 1e-12 ? sy / sw : (sy * sxx - sx * sxy) / det;
}

function movingAverage(values: number[], window: number): number[] {
  let sum = values.slice(0, window).reduce((a, b) => a + b, 0);
  const result = [sum / window];
  for (let i = window; i < values.length; i++) {
    sum += values[i] - values[i - window];
    result.push(sum / window);
  }
  return result;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** STL aditivo: dos vueltas interiores y seis actualizaciones exteriores de robustez. */
function decompose(y: number[], seasonalSpan: number, trendSpan: number, robust: boolean) {
  const time = y.map((_, i) => i);
  let trend = y.map(() => 0);
  let season = y.map(() => 0);
  let weights = y.map(() => 1);
  const outer = robust ? 7 : 1;
  for (let iteration = 0; iteration < outer; iteration++) {
    for (let inner = 0; inner < 2; inner++) {
      const detrended = y.map((value, i) => value - trend[i]);
      // Se prolonga una observación por cada extremo de cada subserie estacional.
      const cycle = Array(y.length + 2 * PERIOD).fill(0);
      for (let phase = 0; phase < PERIOD; phase++) {
        const indices = time.filter((t) => t % PERIOD === phase);
        const x = indices.map((_, j) => j);
        const values = indices.map((i) => detrended[i]);
        const phaseWeights = indices.map((i) => weights[i]);
        for (let j = -1; j <= indices.length; j++) {
          cycle[phase + (j + 1) * PERIOD] = loess(x, values, j, seasonalSpan, phaseWeights);
        }
      }
      // Las medias m, m y 3 conservan n puntos; LOESS elimina la tendencia del ciclo.
      const lowRaw = movingAverage(movingAverage(movingAverage(cycle, PERIOD), PERIOD), 3);
      const ones = time.map(() => 1);
      const low = time.map((t) => loess(time, lowRaw, t, 13, ones));
      season = time.map((t) => cycle[t + PERIOD] - low[t]);
      const adjusted = y.map((value, t) => value - season[t]);
      trend = time.map((t) => loess(time, adjusted, t, trendSpan, weights));
    }
    if (iteration < outer - 1) {
      const residuals = y.map((value, t) => Math.abs(value - trend[t] - season[t]));
      const scale = 6 * median(residuals);
      weights = scale < 1e-12 ? residuals.map((r) => r < 1e-12 ? 1 : 0)
        : residuals.map((r) => r >= scale ? 0 : (1 - (r / scale) ** 2) ** 2);
    }
  }
  return { trend, season, residual: y.map((value, t) => value - trend[t] - season[t]), weights };
}

function simulate(seed: number, spike: boolean): number[] {
  const random = rng(seed);
  return Array.from({ length: N }, (_, t) =>
    10 + 0.025 * t + 0.8 * Math.sin(2 * Math.PI * t / 84)
    + (2 + 0.004 * t) * Math.sin(2 * Math.PI * t / PERIOD)
    + 0.6 * Math.cos(4 * Math.PI * t / PERIOD) + 0.3 * random.normal()
    + (spike && t === SPIKE ? 10 : 0));
}

function PanelLabels({ low, high, labelY }: { low: number; high: number; labelY: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[1, 40, 80, 120].map((x) => <text key={x} x={r2(sx(x))} y={r2(sy(labelY))} textAnchor="middle">{x}</text>)}
    {[low, (low + high) / 2, high].map((y, i) => <text key={i} x={r2(sx(1) - 5)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, 1)}</text>)}
  </g>;
}

function Panel({ title, values, color, overlay }: { title: string; values: number[]; color: string; overlay?: number[] }) {
  const all = overlay ? values.concat(overlay) : values;
  const low = Math.min(...all); const high = Math.max(...all);
  const pad = Math.max(0.1, (high - low) * 0.15);
  const points = (data: number[]): Vec2[] => data.map((value, i) => [i + 1, value]);
  return <div style={{ minWidth: 0 }}>
    <p style={{ margin: '0.4rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{title}</p>
    <Plot x={[-20, N + 6]} y={[low - 2 * pad, high + pad]} height={150} equal={false} grid="major" axes={false} margin={{ left: 4, right: 10, top: 8, bottom: 8 }} ariaLabel={title}>
      <PanelLabels low={low} high={high} labelY={low - 1.2 * pad} />
      <Curve points={points(values)} color={color} width={1.7} />
      {overlay && <Curve points={points(overlay)} color="var(--viz-3)" width={2.1} />}
    </Plot>
  </div>;
}

/** Explora cómo STL distribuye un atípico entre componentes al activar la robustez. */
export default function STLLive({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [trendSpan, setTrendSpan] = useState(25);
  const [seasonalSpan, setSeasonalSpan] = useState(7);
  const [robust, setRobust] = useState(false);
  const [spike, setSpike] = useState(true);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const values = useMemo(() => simulate(seed, spike), [seed, spike]);
  const result = useMemo(() => decompose(values, seasonalSpan, trendSpan, robust), [values, seasonalSpan, trendSpan, robust]);
  const remainderRms = Math.sqrt(result.residual.reduce((sum, value) => sum + value * value, 0) / N);
  return <Widget locale={locale} layout="bottom" hint={tr("Activa la robustez con el atípico presente y compara la componente estacional y el resto.")} onReset={() => { setTrendSpan(25); setSeasonalSpan(7); setRobust(false); setSpike(true); setSeed(INITIAL_SEED); }} controls={<>
    <Slider label={tr("Ventana de tendencia, observaciones")} value={trendSpan} min={13} max={61} step={2} onChange={setTrendSpan} />
    <Slider label={tr("Ventana estacional, ciclos")} value={seasonalSpan} min={5} max={11} step={2} onChange={setSeasonalSpan} />
    <Toggle label={tr("Robustez bisquare")} checked={robust} onChange={setRobust} />
    <Toggle label={tr("Insertar atípico")} checked={spike} onChange={setSpike} />
    <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nueva serie")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Peso de robustez en observación 61")} value={num(result.weights[SPIKE], 3)} />
    <Readout label={tr("Resto en observación 61")} value={num(result.residual[SPIKE], 3)} />
    <Readout label={tr("Raíz del promedio del resto²")} value={num(remainderRms, 3)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.5rem 1rem' }}>
      <Panel title={tr("Serie observada y tendencia")} values={values} overlay={result.trend} color="var(--viz-1)" />
      <Panel title={tr("Tendencia estimada")} values={result.trend} color="var(--viz-3)" />
      <Panel title={tr("Estacionalidad estimada")} values={result.season} color="var(--viz-4)" />
      <Panel title={tr("Resto: observado menos tendencia y estacionalidad")} values={result.residual} color="var(--viz-5)" />
    </div>
    <Legend items={[{ label: tr("Observado"), color: 'var(--viz-1)' }, { label: 'Tendencia', color: 'var(--viz-3)' }, { label: tr("Estacional"), color: 'var(--viz-4)' }, { label: tr("Resto"), color: 'var(--viz-5)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("Serie simulada de consumo: 120 meses, periodo 12, tendencia 10 + 0.025t + 0.8 sen(2πt/84), estacionalidad (2 + 0.004t) sen(2πt/12) + 0.6 cos(4πt/12) y ruido normal independiente de desviación 0.3. Aquí t empieza en 0. El atípico añade 10 en t = 60, observación 61.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Esta implementación propia de STL aditivo usa LOESS lineal tricúbico en cada subserie mensual y en la tendencia, dos iteraciones interiores, paso bajo de medias 12, 12 y 3 seguido de LOESS de ventana 13, y seis actualizaciones exteriores bisquare al activar robustez. Los extremos se extrapolan con la recta local. El peso mostrado es el usado en la última iteración; con robustez desactivada es 1. Las opciones y resultados pueden diferir de statsmodels. Es una descomposición retrospectiva: utiliza observaciones futuras, no un pronóstico en tiempo real.")}{"\n    "}</p>
  </Widget>;
}
