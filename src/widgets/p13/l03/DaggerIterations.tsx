import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

/** Esquema explícito de estados visitados y cobertura tras agregar observaciones. */
export default function DaggerIterations({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [round, setRound] = useState(0);
  const [bias, setBias] = useState(0.12);
  const visited: [number, number][] = [[0, 0]];
  let y = 0;
  for (let t = 1; t <= 50; t++) {
    y = 0.94 * y + bias / (1 + round);
    visited.push([t, y]);
  }
  const total = bias / (1 + round) * (1 - Math.pow(0.94, 50)) / 0.06;
  return <Widget layout="bottom" hint={en ? 'Advance the iterations or change the initial error. This illustrative model is not a measurement of DAgger.' : 'Avanza iteraciones o cambia el error inicial. Es un modelo ilustrativo, no una medida de DAgger.'}
    onReset={() => { setRound(0); setBias(0.12); }}
    controls={<><Slider label={en ? 'Iteration' : 'Iteración'} min={0} max={5} step={1} value={round} onChange={setRound} />
      <Slider label={en ? 'Initial bias per step' : 'Sesgo inicial por paso'} min={0} max={0.2} step={0.01} value={bias} onChange={setBias} /></>}
    readouts={<><Readout label={en ? 'Deviation at step 50' : 'Desviación en el paso 50'} value={num(total, 2)} /><Readout label={en ? 'Correction rounds' : 'Rondas de corrección'} value={String(round)} /></>}>
    <LineChart series={[
      { name: en ? 'Visited states' : 'Estados visitados', points: visited, color: 'var(--viz-1)' },
      { name: en ? 'Expert trajectory' : 'Trayectoria experta', points: [[0, 0], [50, 0]], color: 'var(--viz-8)', dashed: true },
    ]} x={{ label: en ? 'Step' : 'Paso', domain: [0, 50] }} y={{ label: en ? 'Lateral deviation' : 'Desviación lateral', domain: [-0.2, 3.5] }} height={260} />
  </Widget>;
}
