import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Plot, FunctionGraph, Legend, Readout, rng, num } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';

/** Una medida de |x| produce dos modos; el EKF linealiza en la media previa. */
export default function BimodalTracking({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [y, setY] = useState(2);
  const [side, setSide] = useState<'positive' | 'negative'>('positive');
  const priorMean = side === 'positive' ? 0.1 : -0.1;
  const calc = useMemo(() => {
    const random = rng(31);
    const xs = Array.from({ length: 1200 }, () => random.normal(priorMean, 2));
    const raw = xs.map(x => Math.exp(-0.5 * ((y - Math.abs(x)) / 0.3) ** 2));
    const sum = raw.reduce((a, b) => a + b, 0);
    const weights = raw.map(w => w / sum);
    const bandwidth = 0.18;
    const density = (x: number) => xs.reduce((s, v, i) => s + weights[i] * Math.exp(-0.5 * ((x - v) / bandwidth) ** 2), 0) / (bandwidth * Math.sqrt(2 * Math.PI));
    const h = Math.sign(priorMean);
    const gain = 4 * h / (4 + 0.3 ** 2);
    const mean = priorMean + gain * (y - Math.abs(priorMean));
    const variance = 4 - gain * h * 4;
    const ekf = (x: number) => Math.exp(-0.5 * ((x - mean) ** 2) / variance) / Math.sqrt(2 * Math.PI * variance);
    return { density, ekf, mean, massPositive: xs.reduce((s, x, i) => s + (x > 0 ? weights[i] : 0), 0) };
  }, [y, priorMean]);
  return (
    <Widget locale={localeOverride} hint={en?'Change the measurement and prior mean sign. Compare both peaks with the single EKF Gaussian.':'Cambia la medida y el signo de la media previa. Compara los dos picos con la única gaussiana del EKF.'} onReset={() => { setY(2); setSide('positive'); }}
      controls={<><Slider label={en?'Distance measurement from origin':'Medida de distancia al origen'} min={0.5} max={3} step={0.1} value={y} onChange={setY} /><Segmented label={en?'Sign of prior mean':'Signo de la media previa'} value={side} onChange={setSide} options={[{ value: 'positive', label: en?'Positive':'Positivo' }, { value: 'negative', label: en?'Negative':'Negativo' }]} /></>}
      readouts={<><Readout label={en?'EKF mean':'Media del EKF'} value={num(calc.mean, 2)} /><Readout label={en?'Positive particle mass':'Masa positiva de partículas'} value={num(calc.massPositive, 2)} /></>}>
      <Legend items={[{ label: en?'Weighted particles, smoothed density':'Partículas ponderadas, densidad suavizada', color: 'var(--viz-1)', kind: 'line' }, { label: 'EKF', color: 'var(--viz-5)', kind: 'dash' }]} />
      <Plot x={[-4.5, 4.5]} y={[0, 1.5]} equal={false} height={260} xLabel={en?'State x':'Estado x'} yLabel={en?'Density':'Densidad'} ariaLabel={en?'Particle posterior and EKF approximation':'Posterior de partículas y aproximación del EKF'}>
        <FunctionGraph f={calc.density} color="var(--viz-1)" samples={150} />
        <FunctionGraph f={calc.ekf} color="var(--viz-5)" samples={150} dashed />
      </Plot>
    </Widget>
  );
}
