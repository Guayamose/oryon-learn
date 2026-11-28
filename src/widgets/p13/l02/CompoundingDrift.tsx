import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

/** Desplazamiento inducido por un sesgo fijo en un sistema estable de primer orden. */
export default function CompoundingDrift({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [bias, setBias] = useState(0.08);
  const [gain, setGain] = useState(0.05);
  const series = useMemo(() => {
    let y = 0;
    const policy: [number, number][] = [[0, y]];
    for (let t = 1; t <= 100; t++) {
      y = (1 - gain) * y + bias;
      policy.push([t, y]);
    }
    return [
      { name: en ? 'Biased policy' : 'Política con sesgo', points: policy, color: 'var(--viz-1)' },
      { name: en ? 'Expert cloud boundary' : 'Borde de la nube experta', points: [[0, 1], [100, 1]] as [number, number][], color: 'var(--viz-8)', dashed: true },
    ];
  }, [bias, gain, en]);
  const final = bias * (1 - Math.pow(1 - gain, 100)) / gain;
  const firstExit = series[0].points.find(p => p[1] > 1)?.[0];
  return <Widget layout="bottom" hint={en ? 'Change bias and correction: the boundary represents a demonstration region, not a safety guarantee.' : 'Cambia el sesgo y la corrección: el borde representa una región de demostraciones, no una garantía de seguridad.'}
    onReset={() => { setBias(0.08); setGain(0.05); }}
    controls={<><Slider label={en ? 'Bias per step' : 'Sesgo por paso'} min={0} max={0.15} step={0.005} value={bias} onChange={setBias} />
      <Slider label={en ? 'Proportional correction' : 'Corrección proporcional'} min={0.01} max={0.2} step={0.01} value={gain} onChange={setGain} /></>}
    readouts={<><Readout label={en ? 'Deviation at step 100' : 'Desviación al paso 100'} value={num(final, 2)} /><Readout label={en ? 'First step outside cloud' : 'Primer paso fuera de la nube'} value={firstExit === undefined ? (en ? 'Stays inside' : 'No sale') : String(firstExit)} /></>}>
    <LineChart series={series} x={{ label: en ? 'Step' : 'Paso', domain: [0, 100] }} y={{ label: en ? 'Deviation' : 'Desviación', domain: [0, Math.max(2, final * 1.1)] }} height={260} />
  </Widget>;
}
