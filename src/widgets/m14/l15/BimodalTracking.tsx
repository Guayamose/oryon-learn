import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Plot, FunctionGraph, Legend, Readout, rng, num } from '@/widgets/kit';

/** Una medida de |x| produce dos modos; el EKF linealiza en la media previa. */
export default function BimodalTracking() {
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
    <Widget hint="Cambia la medida y el signo de la media previa. Compara los dos picos con la única gaussiana del EKF." onReset={() => { setY(2); setSide('positive'); }}
      controls={<><Slider label="Medida de distancia al origen" min={0.5} max={3} step={0.1} value={y} onChange={setY} /><Segmented label="Signo de la media previa" value={side} onChange={setSide} options={[{ value: 'positive', label: 'Positivo' }, { value: 'negative', label: 'Negativo' }]} /></>}
      readouts={<><Readout label="Media del EKF" value={num(calc.mean, 2)} /><Readout label="Masa positiva de partículas" value={num(calc.massPositive, 2)} /></>}>
      <Legend items={[{ label: 'Partículas ponderadas, densidad suavizada', color: 'var(--viz-1)', kind: 'line' }, { label: 'EKF', color: 'var(--viz-5)', kind: 'line' }]} />
      <Plot x={[-4.5, 4.5]} y={[0, 1.5]} equal={false} height={260} xLabel="Estado x" yLabel="Densidad" ariaLabel="Posterior de partículas y aproximación del EKF">
        <FunctionGraph f={calc.density} color="var(--viz-1)" samples={150} />
        <FunctionGraph f={calc.ekf} color="var(--viz-5)" samples={150} />
      </Plot>
    </Widget>
  );
}
