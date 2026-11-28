import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Curve, Polygon, Segment, PointMark, Draggable, usePlot, rng, num, r2, type Vec2 } from '@/widgets/kit';

const SIZE = 240;
const CHANGE = 120;
const PHI = 0.55;
const MAX_LAG = 10;

/** Trayectoria AR(1) estacionaria, media 0 y varianza 1, desde su distribución invariante. */
function basePath(seed: number): number[] {
  const random = rng(260900 + seed);
  const values = [random.normal()];
  const innovationScale = Math.sqrt(1 - PHI * PHI);
  for (let i = 1; i < SIZE; i++) values.push(PHI * values[i - 1] + innovationScale * random.normal());
  return values;
}

/** Media y varianza empíricas con divisor n; la ACF usa el mismo divisor para todos los retardos. */
function stats(values: number[]) {
  const n = values.length;
  const mean = values.reduce((sum, x) => sum + x, 0) / n;
  const centered = values.map((x) => x - mean);
  const sumSquares = centered.reduce((sum, x) => sum + x * x, 0);
  const variance = sumSquares / n;
  const acf = Array.from({ length: MAX_LAG + 1 }, (_, lag) => {
    if (sumSquares <= 1e-14) return null;
    let product = 0;
    for (let i = 0; i + lag < n; i++) product += centered[i] * centered[i + lag];
    return product / sumSquares;
  });
  return { mean, variance, acf };
}

/** Sitúa los rótulos en los márgenes interiores, fuera del área de datos. */
function AxisLabels({ xTicks, yTicks }: { xTicks: number[]; yTicks: number[] }) {
  const { sx, sy, xDomain, yDomain } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="11">
    {xTicks.map((x) => <text key={`x${x}`} x={sx(x)} y={sy(yDomain[0]) - 5} textAnchor="middle">{x}</text>)}
    {yTicks.map((y) => <text key={`y${y}`} x={sx(xDomain[0]) + 3} y={sy(y) + 4} textAnchor="start">{num(y, y % 1 ? 1 : 0)}</text>)}
  </g>;
}

export default function StationarityWindow({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [level, setLevel] = useState(2);
  const [varianceFactor, setVarianceFactor] = useState(3);
  const [length, setLength] = useState(60);
  const [start, setStart] = useState(0);
  const [seed, setSeed] = useState(1);
  const base = useMemo(() => basePath(seed), [seed]);
  const series = useMemo(() => base.map((x, t) => t < CHANGE ? x : level + Math.sqrt(varianceFactor) * x), [base, level, varianceFactor]);
  const global = useMemo(() => stats(series), [series]);
  const local = useMemo(() => stats(series.slice(start, start + length)), [series, start, length]);
  const trace: Vec2[] = series.map((x, i) => [i, x]);
  const low = Math.min(...series) - 2;
  const high = Math.max(...series) + 0.9;
  const tickStep = high - low > 16 ? 4 : 2;
  const yTicks = Array.from({ length: Math.floor(high / tickStep) - Math.ceil(low / tickStep) + 1 }, (_, i) => (Math.ceil(low / tickStep) + i) * tickStep);
  const handleY = high - (high - low) * 0.075;
  const left = start - 0.5;
  const right = start + length - 0.5;
  const center = start + length / 2;
  const moveWindow = (x: number) => setStart(Math.max(0, Math.min(SIZE - length, Math.round(x - length / 2))));
  const fmtAcf = (lag: number) => local.acf[lag] === null ? tr("No definida") : num(local.acf[lag]!, 3);

  return (
    <Widget locale={locale}
      hint={tr("Desplaza la ventana por la serie y compara sus medidas con las globales. Después elimina o introduce cambios.")}
      onReset={() => { setLevel(2); setVarianceFactor(3); setLength(60); setStart(0); setSeed(1); }}
      controls={
        <>
          <Slider label={tr("Cambio de nivel desde t = 120")} value={level} min={-3} max={3} step={0.1} onChange={setLevel} format={(v) => num(v, 1)} color="var(--viz-5)" />
          <Slider label={tr("Factor de varianza desde t = 120")} value={varianceFactor} min={0.25} max={4} step={0.25} onChange={setVarianceFactor} format={(v) => num(v, 2)} />
          <Slider label={tr("Longitud de ventana")} value={length} min={20} max={100} step={10} onChange={(n) => { setLength(n); setStart((previous) => Math.min(previous, SIZE - n)); }} />
          <Slider label={tr("Índice inicial de ventana")} value={start} min={0} max={SIZE - length} step={1} onChange={setStart} />
          <Slider label={tr("Muestra reproducible")} value={seed} min={1} max={10} step={1} onChange={setSeed} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Ventana, índices incluidos")} value={`${start}${en ? " to " : " a "}${start + length - 1}`} />
          <Readout label={tr("Media de la ventana")} value={num(local.mean, 3)} color="var(--viz-5)" emphasis />
          <Readout label={tr("Varianza de la ventana")} value={num(local.variance, 3)} />
          <Readout label={tr("ACF local, retardo 1")} value={fmtAcf(1)} />
          <Readout label={tr("ACF local, retardo 5")} value={fmtAcf(5)} />
          <Readout label={tr("Media global de la trayectoria")} value={num(global.mean, 3)} />
          <Readout label={tr("Varianza global de la trayectoria")} value={num(global.variance, 3)} />
        </>
      }
    >
      <div style={{ minWidth: 0, padding: '0.25rem' }}>
        <Legend items={[
          { label: tr("Trayectoria observada"), color: 'var(--viz-1)', kind: 'line' },
          { label: tr("Ventana"), color: 'var(--viz-2)', kind: 'area' },
          { label: tr("Media local"), color: 'var(--viz-5)', kind: 'dash' },
        ]} />
        <Plot x={[-25, 250]} y={[low, high]} equal={false} height={260} xStep={40} axes={false} ariaLabel={tr("Trayectoria de 240 observaciones con ventana móvil resaltada; eje horizontal, índice")}>
          <Polygon points={[[left, low], [right, low], [right, high], [left, high]]} fill="var(--viz-2)" fillOpacity={0.12} stroke="var(--viz-2)" width={1} />
          <Segment from={[CHANGE, low]} to={[CHANGE, high]} color="var(--ink-3)" width={1.3} dashed />
          <Curve points={trace} color="var(--viz-1)" width={1.8} />
          <Segment from={[left, local.mean]} to={[right, local.mean]} color="var(--viz-5)" width={2} dashed />
          <Draggable value={[center, r2(handleY)]} onChange={(v) => moveWindow(v[0])} constrain={(v) => [Math.max(length / 2, Math.min(SIZE - length / 2, v[0])), r2(handleY)]} snap={1} color="var(--viz-2)" r={5} name={tr("centro de la ventana")} />
          <AxisLabels xTicks={[0, 40, 80, 120, 160, 200, 240]} yTicks={yTicks} />
        </Plot>
        <p style={{ margin: '0.6rem 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("La región coloreada contiene exactamente los índices indicados. Arrastra su control superior o usa el deslizador. La línea vertical señala el instante 120, donde se aplican los cambios elegidos.")}{"\n        "}</p>
        <p style={{ margin: '0.7rem 0 0.3rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("ACF muestral dentro de la ventana, centrada por su propia media. El retardo cero, que vale 1 cuando hay varianza, se omite.")}{"\n        "}</p>
        <Plot x={[-1.6, 11]} y={[-1.35, 1.2]} equal={false} height={200} xStep={2} yStep={0.5} axes={false} ariaLabel={tr("Autocorrelaciones de la ventana para retardos uno a diez")}>
          <Segment from={[0, 0]} to={[10.5, 0]} color="var(--viz-axis)" width={1.4} />
          {Array.from({ length: MAX_LAG }, (_, i) => {
            const lag = i + 1;
            const value = local.acf[lag];
            return value === null ? null : <g key={lag}>
              <Segment from={[lag, 0]} to={[lag, value]} color="var(--viz-1)" width={2} />
              <PointMark at={[lag, value]} color="var(--viz-1)" r={3.5} />
            </g>;
          })}
          <AxisLabels xTicks={[2, 4, 6, 8, 10]} yTicks={[-1, -0.5, 0, 0.5, 1]} />
        </Plot>
        <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Se genera una sola trayectoria AR(1) estacionaria con coeficiente")}{" "}{num(PHI, 2)}{""}{tr(", media 0 y varianza 1. Desde el índice 120 se suma el cambio de nivel y se multiplica por la raíz del factor de varianza; cambiar estos controles conserva el mismo ruido de base. La varianza muestral divide entre la longitud de la ventana y la ACF divide los productos centrados por la suma total de cuadrados centrados. Con varianza nula la ACF no está definida.")}{"\n        "}</p>
        <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Diferencias entre ventanas pueden sugerir cambios, pero también aparecen por fluctuación muestral. La semejanza entre unas pocas ventanas tampoco demuestra estacionariedad: esta es una propiedad de la ley del proceso, no de una sola trayectoria.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
