import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, LineChart, rng, num } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';

type State = { weights: number[]; ess: number; ancestors: number };
/** Modelo x_t = 0.95 x_(t-1) + N(0, 0.4²), y_t = x_t + N(0, 0.7²). */
function simulate(resample: boolean): State[] {
  const n = 150;
  const data = rng(10);
  const random = rng(20);
  let truth = 1;
  let xs = Array.from({ length: n }, () => random.normal(0, 2));
  let weights = Array(n).fill(1 / n) as number[];
  let ancestors = Array.from({ length: n }, (_, i) => i);
  const states: State[] = [{ weights: [...weights], ess: n, ancestors: n }];
  for (let t = 1; t <= 24; t++) {
    truth = 0.95 * truth + data.normal(0, 0.4);
    const y = truth + data.normal(0, 0.7);
    xs = xs.map(x => 0.95 * x + random.normal(0, 0.4));
    const logs = xs.map((x, i) => Math.log(weights[i]) - 0.5 * ((y - x) / 0.7) ** 2);
    const max = Math.max(...logs);
    const raw = logs.map(v => Math.exp(v - max));
    const z = raw.reduce((a, b) => a + b, 0);
    weights = raw.map(v => v / z);
    const ess = 1 / weights.reduce((s, w) => s + w * w, 0);
    if (resample && ess < n / 2) {
      const cdf: number[] = [];
      weights.reduce((s, w, i) => { cdf[i] = s + w; return cdf[i]; }, 0);
      const offset = random.uniform() / n;
      let j = 0;
      const indexes = Array.from({ length: n }, (_, i) => { while (j < n - 1 && offset + i / n > cdf[j]) j++; return j; });
      xs = indexes.map(i => xs[i]);
      ancestors = indexes.map(i => ancestors[i]);
      weights = Array(n).fill(1 / n);
    }
    states.push({ weights: [...weights], ess: 1 / weights.reduce((s, w) => s + w * w, 0), ancestors: new Set(ancestors).size });
  }
  return states;
}

/** Hace visibles el colapso de pesos y la pérdida de ancestros por remuestreo. */
export default function WeightDegeneracy({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [adaptive, setAdaptive] = useState(false);
  const [time, setTime] = useState(12);
  const states = useMemo(() => simulate(adaptive), [adaptive]);
  const state = states[time];
  const sorted = [...state.weights].sort((a, b) => b - a);
  return (
    <Widget locale={localeOverride} layout="bottom" hint={en?'Advance through time and enable ESS resampling. The vertical scale adapts to the largest weight; compare it with surviving ancestors.':'Avanza en el tiempo y activa el remuestreo por ESS. La escala vertical se adapta al mayor peso; compáralo con los ancestros supervivientes.'} onReset={() => { setAdaptive(false); setTime(12); }}
      controls={<><Slider label={en?'Time':'Tiempo'} min={0} max={24} step={1} value={time} onChange={setTime} /><Toggle label={en?'Adaptive resampling':'Remuestreo adaptativo'} checked={adaptive} onChange={setAdaptive} /></>}
      readouts={<><Readout label={en?'ESS after possible resampling':'ESS tras posible remuestreo'} value={num(state.ess, 1)} /><Readout label={en?'Maximum weight':'Peso máximo'} value={num(sorted[0], 3)} /><Readout label={en?'Distinct initial ancestors':'Ancestros iniciales distintos'} value={String(state.ancestors)} /></>}>
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0.3rem 0.5rem' }}>{en?'Normalized weight':'Peso normalizado'}</div>
      <LineChart series={[{ name: en?'Sorted weights':'Pesos ordenados', points: sorted.map((y, i): [number, number] => [i + 1, y]), color: 'var(--viz-1)' }]} x={{ label: en?'Particle rank':'Rango de la partícula' }} y={{ domain: [0, Math.max(0.01, sorted[0] * 1.1)] }} height={240} />
    </Widget>
  );
}
