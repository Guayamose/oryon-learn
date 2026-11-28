import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Curve, Segment, PointMark, usePlot, rng, num, r2 } from '@/widgets/kit';

const N = 20;
const LEFT = -2.5;
const RIGHT = 2.5;

function observations(seed: number): number[] {
  const random = rng(262200 + seed);
  return Array.from({ length: N }, () => 4 * random.uniform() - 2).sort((a, b) => a - b);
}

function pinball(y: number, q: number, tau: number): number {
  const residual = y - q;
  return residual >= 0 ? tau * residual : (tau - 1) * residual;
}

function meanLoss(values: number[], q: number, tau: number): number {
  return values.reduce((sum, y) => sum + pinball(y, q, tau), 0) / values.length;
}

/** Para τ entero en centésimas, evita decidir la meseta con comparaciones flotantes. */
function minimizingInterval(values: number[], percent: number): [number, number] {
  const scaled = values.length * percent;
  const k = Math.floor(scaled / 100);
  return scaled % 100 === 0 ? [values[k - 1], values[k]] : [values[k], values[k]];
}

function empiricalCrps(values: number[], y: number): number {
  const m = values.length;
  const deviation = values.reduce((sum, x) => sum + Math.abs(x - y), 0) / m;
  const pairTerm = values.reduce((sum, x, i) => sum + (2 * (i + 1) - m - 1) * x, 0) / (m * m);
  return deviation - pairTerm;
}

function quadrature(values: number[], y: number, bins: number): number[] {
  return Array.from({ length: bins }, (_, i) => {
    const tau = (i + 0.5) / bins;
    const q = values[Math.ceil(values.length * tau) - 1];
    return 2 * pinball(y, q, tau);
  });
}

function AxisLabels({ max }: { max: number }) {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    <line x1={r2(sx(LEFT))} x2={r2(sx(RIGHT))} y1={r2(sy(0))} y2={r2(sy(0))} stroke="var(--viz-axis)" />
    {[-2, -1, 0, 1, 2].map((x) => <text key={x} x={r2(sx(x))} y={r2(sy(-0.065 * max))} textAnchor="middle">{x}</text>)}
    <text x={r2(sx(LEFT))} y={r2(sy(max) + 10)}>{num(max, 1)}</text>
  </g>;
}

function QuantileBars({ values, ymax }: { values: number[]; ymax: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true">
    {values.map((v, i) => <rect key={i} x={r2(sx(i / values.length))} y={r2(sy(v))} width={r2(Math.max(0, sx((i + 1) / values.length) - sx(i / values.length) - 0.3))} height={r2(sy(0) - sy(v))} fill="var(--viz-1)" fillOpacity={0.8} />)}
    <line x1={r2(sx(0))} x2={r2(sx(1))} y1={r2(sy(0))} y2={r2(sy(0))} stroke="var(--viz-axis)" />
    {[0, 0.5, 1].map((t) => <text key={t} x={r2(sx(t))} y={r2(sy(-0.075 * ymax))} textAnchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'} fill="var(--ink-2)" fontSize="10">{num(t, 1)}</text>)}
    <text x={r2(sx(0) + 4)} y={r2(sy(ymax) + 10)} fill="var(--ink-2)" fontSize="10">{num(ymax, 1)}</text>
  </g>;
}

/** Enseña los cuantiles como mínimos empíricos de pinball y su conexión con CRPS. */
export default function PinballGeometry({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [percent, setPercent] = useState(50);
  const [prediction, setPrediction] = useState(0);
  const [outcome, setOutcome] = useState(0.65);
  const [bins, setBins] = useState(10);
  const [seed, setSeed] = useState(1);
  const values = useMemo(() => observations(seed), [seed]);
  const tau = percent / 100;
  const [lo, hi] = minimizingInterval(values, percent);
  const minimum = meanLoss(values, lo, tau);
  const loss = meanLoss(values, prediction, tau);
  const curve = [LEFT, ...values, RIGHT].map((q): [number, number] => [q, meanLoss(values, q, tau)]);
  const maxLoss = Math.max(...curve.map((p) => p[1])) * 1.1;
  const heights = quadrature(values, outcome, bins);
  const approximate = heights.reduce((a, b) => a + b, 0) / bins;
  const exact = empiricalCrps(values, outcome);
  const barMax = Math.max(0.1, ...heights) * 1.1;
  const interval = lo === hi ? num(lo, 3) : `[${num(lo, 3)}, ${num(hi, 3)}]`;
  return <Widget locale={locale} layout="bottom" hint={tr("Elige τ y mueve q: observa dónde alcanza el mínimo. Después cambia y o el número de cuantiles para aproximar el CRPS.")}
    onReset={() => { setPercent(50); setPrediction(0); setOutcome(0.65); setBins(10); setSeed(1); }}
    controls={<>
      <Slider label={tr("Nivel τ (%)")} value={percent} min={1} max={99} step={1} onChange={setPercent} />
      <Slider label={tr("Predicción q")} value={prediction} min={LEFT} max={RIGHT} step={0.05} onChange={setPrediction} format={(x) => num(x, 2)} />
      <Slider label={tr("Observación y para CRPS")} value={outcome} min={LEFT} max={RIGHT} step={0.05} onChange={setOutcome} format={(x) => num(x, 2)} />
      <Slider label={tr("Cuantiles para la cuadratura")} value={bins} min={5} max={100} step={5} onChange={setBins} />
      <Slider label={tr("Semilla de la muestra")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("Pérdida media de q")} value={num(loss, 4)} />
      <Readout label={tr("Mínimo de pérdida media")} value={num(minimum, 4)} />
      <Readout label={tr("Cuantil o intervalo óptimo")} value={interval} emphasis />
      <Readout label={tr("CRPS exacto empírico")} value={num(exact, 4)} />
      <Readout label={tr("CRPS por cuadratura")} value={num(approximate, 4)} />
      <Readout label={tr("Diferencia absoluta")} value={num(Math.abs(exact - approximate), 4)} />
    </>}>
    <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Pérdida media frente a q en una muestra fija de")}{" "}{N} {""}{tr("observaciones uniformes en [−2, 2]. Los puntos indican las observaciones ordenadas; en el tramo destacado cualquier q minimiza la pérdida.")}{""}</p>
    <Legend items={[{ label: tr("Pérdida media"), color: 'var(--viz-1)', kind: 'line' }, { label: tr("Mínimos"), color: 'var(--viz-2)', kind: 'line' }, { label: tr("q elegido"), color: 'var(--viz-3)', kind: 'dot' }]} />
    <Plot x={[LEFT - 0.15, RIGHT + 0.15]} y={[-0.15 * maxLoss, maxLoss]} height={220} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Pérdida pinball media frente a la predicción")}>
      <Curve points={curve} color="var(--viz-1)" width={2} />
      {values.map((q, i) => <PointMark key={i} at={[q, meanLoss(values, q, tau)]} color="var(--viz-1)" r={2} />)}
      <Segment from={[lo, minimum]} to={[hi, minimum]} color="var(--viz-2)" width={5} />
      <PointMark at={[lo, minimum]} color="var(--viz-2)" r={4} />
      <PointMark at={[prediction, loss]} color="var(--viz-3)" r={4} />
      <AxisLabels max={maxLoss} />
    </Plot>
    <p style={{ margin: '0.45rem 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Cada barra representa 2ρτ(y−qτ), en el punto medio de su intervalo de τ. Su área total aproxima el CRPS de la distribución empírica para el valor observado y.")}{""}</p>
    <Legend items={[{ label: tr("2 × pérdida por cuantil"), color: 'var(--viz-1)', kind: 'area' }]} />
    <Plot x={[0, 1]} y={[-0.16 * barMax, barMax]} height={170} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Integración de pérdida pinball sobre niveles de cuantiles")}>
      <QuantileBars values={heights} ymax={barMax} />
    </Plot>
    <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La pérdida es ρτ(y−q)=τ(y−q) si y≥q y (τ−1)(y−q) si y<q. Cuando 20τ es entero, todos los valores entre las dos observaciones vecinas minimizan la pérdida; si no, el mínimo es un único dato de la muestra.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Para una distribución F con primer momento finito, CRPS(F,y)=2∫₀¹ρτ(y−F⁻¹(τ)) dτ. El valor exacto usa la identidad con distancias entre observaciones; las barras usan una cuadratura de puntos medios, por lo que pueden diferir. Aquí F es la distribución empírica de la muestra, no la ley uniforme generadora.")}{""}</p>
  </Widget>;
}
