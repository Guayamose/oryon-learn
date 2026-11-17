import { useState } from 'react';
import { Widget, Segmented, Readout, LineChart, num } from '@/widgets/kit';
import data from './inverse_training.json';

/** Trayectorias de cuatro entrenamientos inversos documentados, no una garantía estadística. */
export default function InverseTrajectory() {
  const [count, setCount] = useState('3');
  const [noise, setNoise] = useState('0');
  const run = data.runs.find(r => r.sensors === Number(count) && r.noise === Number(noise))!;
  return <Widget layout="bottom" hint="Cambia sensores y ruido para comparar estas cuatro ejecuciones. La variación de una sola semilla no mide incertidumbre."
    onReset={() => { setCount('3'); setNoise('0'); }}
    controls={<><Segmented label="Sensores" value={count} onChange={setCount} options={[{ value: '3', label: '3' }, { value: '10', label: '10' }]} />
      <Segmented label="Desviación típica del ruido" value={noise} onChange={setNoise} options={[{ value: '0', label: '0' }, { value: '0.03', label: '0.03' }]} /></>}
    readouts={<><Readout label="Viscosidad estimada al final" value={num(run.history[run.history.length - 1][1], 4)} /><Readout label="Viscosidad verdadera" value={num(data.nu_true, 2)} /></>}>
    <LineChart x={{ label: 'Paso' }} y={{ label: 'Viscosidad' }} height={240} series={[
      { name: 'Estimación', color: 'var(--viz-1)', points: run.history.map(p => [p[0], p[1]] as [number, number]) },
      { name: 'Valor verdadero', color: 'var(--ink-2)', dashed: true, points: [[0, data.nu_true], [1000, data.nu_true]] },
    ]} />
  </Widget>;
}
