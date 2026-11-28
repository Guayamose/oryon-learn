import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, PointMark, Toggle, Slider, Legend, Readout, num, type Vec2 } from '@/widgets/kit';
import { grid, kernel, posterior } from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';

const DATA_X = grid(0, 6, 16);
// Señal determinista de tendencia y estacionalidad, más perturbación especificada.
const DATA_Y = DATA_X.map(x => 0.25 * x + 0.8 * Math.sin(Math.PI*x) + 0.12 * Math.sin(13*x));
const TEST = grid(0, 10, 90);
/** Selecciona bloques de covarianza y observa extrapolación y evidencia. */
export default function KernelComposition({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en=useWidgetLocale(localeOverride)==='en';
  const [linear, setLinear] = useState(true);
  const [seasonal, setSeasonal] = useState(true);
  const [noise, setNoise] = useState(0.04);
  const p = useMemo(() => {
    const lin = kernel('linear', 1, 1);
    const per = kernel('periodic', 0.7, 1);
    const rbf = kernel('rbf', 2, 1);
    return posterior(DATA_X, DATA_Y, TEST, (x, y) => (linear ? lin(x, y) : 0) + (seasonal ? per(x, y)*rbf(x, y) : 0), noise);
  }, [linear, seasonal, noise]);
  const sd = p.cov.map((row, i) => Math.sqrt(Math.max(0, row[i])));
  const band: Vec2[] = [...TEST.map((x, i): Vec2 => [x, p.mean[i]+2*sd[i]]), ...TEST.map((x, i): Vec2 => [x, p.mean[i]-2*sd[i]]).reverse()];
  return <Widget locale={localeOverride} hint={en?'Enable components and compare extrapolation beyond the last datum at x = 6. Evidence concerns the data, not their future.':'Activa bloques y compara la extrapolación más allá del último dato, en x = 6. La evidencia corresponde a los datos, no a su futuro.'} onReset={() => { setLinear(true); setSeasonal(true); setNoise(0.04); }}
    controls={<><Toggle label={en?'Linear trend':'Tendencia lineal'} checked={linear} onChange={setLinear} /><Toggle label={en?'Periodic × RBF':'Periódico × RBF'} checked={seasonal} onChange={setSeasonal} /><Slider label={en?'Noise variance':'Varianza del ruido'} min={0.01} max={0.5} step={0.01} value={noise} onChange={setNoise} /></>}
    readouts={<Readout label={en?'Log evidence':'Log evidencia'} value={num(p.logEvidence, 2)} />}>
    <Legend items={[{ label: en?'Mean':'Media', color: 'var(--viz-1)', kind: 'line' }, { label: en?'±2 standard deviation band':'Banda ±2 desviaciones', color: 'var(--viz-1)', kind: 'area' }, { label: en?'Synthetic data':'Datos sintéticos', color: 'var(--ink-2)', kind: 'dot' }]} />
    <Plot x={[0, 10]} y={[-3, 4]} equal={false} height={300} xLabel="x" yLabel="f(x)" ariaLabel={en?'Composite kernel fit and extrapolation':'Ajuste y extrapolación de kernels compuestos'}>
      <Polygon points={band} fill="var(--viz-1)" fillOpacity={0.12} stroke="none" />
      <Curve points={TEST.map((x, i) => [x, p.mean[i]])} color="var(--viz-1)" width={2.5} />
      {DATA_X.map((x, i) => <PointMark key={i} at={[x, DATA_Y[i]]} color="var(--ink-2)" r={4} />)}
    </Plot>
  </Widget>;
}
