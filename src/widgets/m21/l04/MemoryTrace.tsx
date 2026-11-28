import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Select, Readout, LineChart, num } from '@/widgets/kit';
import measurements from './memory-trace.json';

type Mode = keyof typeof measurements;
const labelsEn: Record<Mode, string> = {
  base: 'No checkpointing', checkpoint: 'Checkpoint each block', selective: 'Checkpoint the MLP',
  accum: 'Accumulation, microbatch of 2', offload: 'Activations on CPU',
};
const labelsEs: Record<Mode, string> = {
  base: 'Sin checkpoint', checkpoint: 'Checkpoint por bloque', selective: 'Checkpoint del MLP',
  accum: 'Acumulación, micro-lote 2', offload: 'Activaciones en CPU',
};

/** Instantáneas CUDA reales de cinco pasos del GPT, sincronizadas en cada bloque. */
export default function MemoryTrace({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const labels = en ? labelsEn : labelsEs;
  const [mode, setMode] = useState<Mode>('base');
  const samples = measurements[mode];
  const peak = Math.max(...samples.map(s => s.gib));
  const points: [number, number][] = samples.map(s => [s.seconds,s.gib]);
  return (
    <Widget layout="bottom" hint={en ? "Choose a strategy. Each point is a snapshot taken at a block boundary." : "Elige una estrategia; cada punto es una instantánea en una frontera de bloque."} onReset={() => setMode('base')}
      controls={<Select label={en ? "Strategy" : "Estrategia"} value={mode} onChange={setMode} options={(Object.keys(labels) as Mode[]).map(value => ({value,label:labels[value]}))} />}
      readouts={<><Readout label={en ? "Largest snapshot" : "Mayor instantánea"} value={`${num(peak,3)} GiB`} emphasis /><Readout label={en ? "Samples" : "Muestras"} value={String(samples.length)} /></>}>
      <LineChart series={[{name:labels[mode],points,color:'var(--viz-1)'}]} x={{label:en ? "Time including synchronization (s)" : "Tiempo con sincronizaciones (s)"}} y={{label:en ? "Allocated memory (GiB)" : "Memoria asignada (GiB)",domain:[0,6]}} height={250} />
    </Widget>
  );
}
