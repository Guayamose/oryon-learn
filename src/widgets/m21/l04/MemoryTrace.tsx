import { useState } from 'react';
import { Widget, Select, Readout, LineChart, num } from '@/widgets/kit';
import measurements from './memory-trace.json';

type Mode = keyof typeof measurements;
const labels: Record<Mode, string> = {
  base: 'Sin checkpoint', checkpoint: 'Checkpoint por bloque', selective: 'Checkpoint del MLP',
  accum: 'Acumulación, micro-lote 2', offload: 'Activaciones en CPU',
};

/** Instantáneas CUDA reales de cinco pasos del GPT, sincronizadas en cada bloque. */
export default function MemoryTrace() {
  const [mode, setMode] = useState<Mode>('base');
  const samples = measurements[mode];
  const peak = Math.max(...samples.map(s => s.gib));
  const points: [number, number][] = samples.map(s => [s.seconds,s.gib]);
  return (
    <Widget layout="bottom" hint="Elige una estrategia; cada punto es una instantánea en una frontera de bloque." onReset={() => setMode('base')}
      controls={<Select label="Estrategia" value={mode} onChange={setMode} options={(Object.keys(labels) as Mode[]).map(value => ({value,label:labels[value]}))} />}
      readouts={<><Readout label="Mayor instantánea" value={`${num(peak,3)} GiB`} emphasis /><Readout label="Muestras" value={String(samples.length)} /></>}>
      <LineChart series={[{name:labels[mode],points,color:'var(--viz-1)'}]} x={{label:'Tiempo con sincronizaciones (s)'}} y={{label:'Memoria asignada (GiB)',domain:[0,6]}} height={250} />
    </Widget>
  );
}
