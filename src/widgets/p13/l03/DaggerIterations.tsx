import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

/** Esquema explícito de estados visitados y cobertura tras agregar observaciones. */
export default function DaggerIterations() {
  const [round, setRound] = useState(0);
  const [bias, setBias] = useState(0.12);
  const visited: [number, number][] = [[0, 0]];
  let y = 0;
  for (let t = 1; t <= 50; t++) {
    y = 0.94 * y + bias / (1 + round);
    visited.push([t, y]);
  }
  const total = bias / (1 + round) * (1 - Math.pow(0.94, 50)) / 0.06;
  return <Widget layout="bottom" hint="Avanza iteraciones o cambia el error inicial. Es un modelo ilustrativo, no una medida de DAgger."
    onReset={() => { setRound(0); setBias(0.12); }}
    controls={<><Slider label="Iteración" min={0} max={5} step={1} value={round} onChange={setRound} />
      <Slider label="Sesgo inicial por paso" min={0} max={0.2} step={0.01} value={bias} onChange={setBias} /></>}
    readouts={<><Readout label="Desviación en el paso 50" value={num(total, 2)} /><Readout label="Rondas de corrección" value={String(round)} /></>}>
    <LineChart series={[
      { name: 'Estados visitados', points: visited, color: 'var(--viz-1)' },
      { name: 'Trayectoria experta', points: [[0, 0], [50, 0]], color: 'var(--viz-8)', dashed: true },
    ]} x={{ label: 'Paso', domain: [0, 50] }} y={{ label: 'Desviación lateral', domain: [-0.2, 3.5] }} height={260} />
  </Widget>;
}
