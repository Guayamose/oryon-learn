import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Slider, Select, Button, Legend, Readout, num } from '@/widgets/kit';
import { grid, kernel, sample, type KernelName } from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';

const X = grid(-4, 4, 100);
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-5)'];
/** Muestras finitas del prior para estudiar el efecto de cada kernel. */
export default function GPPrior({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en=useWidgetLocale(localeOverride)==='en';
  const [kind, setKind] = useState<KernelName>('rbf');
  const [length, setLength] = useState(1);
  const [variance, setVariance] = useState(1);
  const [seed, setSeed] = useState(42);
  const paths = useMemo(() => {
    const k = kernel(kind, length, variance);
    return sample(X.map(() => 0), X.map(x => X.map(y => k(x, y))), seed, 3);
  }, [kind, length, variance, seed]);
  return <Widget locale={localeOverride} hint={en?'Change kernel and scale; use new samples to distinguish a typical pattern from one realization.':'Cambia el kernel y la escala; usa nuevas muestras para distinguir un patrón típico de una realización concreta.'} onReset={() => { setKind('rbf'); setLength(1); setVariance(1); setSeed(42); }}
    controls={<><Select label="Kernel" value={kind} onChange={setKind} options={[{ value: 'rbf', label: 'RBF' }, { value: 'm12', label: 'Matérn 1/2' }, { value: 'm32', label: 'Matérn 3/2' }, { value: 'm52', label: 'Matérn 5/2' }, { value: 'periodic', label: en?'Periodic':'Periódico' }, { value: 'linear', label: en?'Linear':'Lineal' }]} />
      <Slider label={en?'Length scale':'Longitud de escala'} min={0.3} max={2.5} step={0.1} value={length} onChange={setLength} />
      <Slider label={en?'Signal variance':'Varianza de señal'} min={0.2} max={2} step={0.1} value={variance} onChange={setVariance} />
      <Button onClick={() => setSeed(s => s + 1)}>{en?'New samples':'Nuevas muestras'}</Button></>}
    readouts={<Readout label={en?'Covariance at x = 0':'Covarianza en x = 0'} value={num(variance, 2)} />}>
    <Legend items={COLORS.map((color, i) => ({ label: `${en?'Sample':'Muestra'} ${i + 1}`, color, kind: 'line' as const }))} />
    <Plot x={[-4, 4]} y={[-4, 4]} equal={false} height={300} xLabel="x" yLabel="f(x)" ariaLabel={en?'Three samples from the Gaussian process prior':'Tres muestras del prior de proceso gaussiano'}>
      {paths.map((p, i) => <Curve key={i} points={X.map((x, j) => [x, p[j]])} color={COLORS[i]} width={2} />)}
    </Plot>
  </Widget>;
}
