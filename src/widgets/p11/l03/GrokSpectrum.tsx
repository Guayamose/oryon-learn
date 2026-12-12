import { useState } from 'react';
import { LineChart, Readout, Slider, Widget, pct } from '@/widgets/kit';
import data from './grok-data.json';

/** Espectros y exactitudes medidas en 41 checkpoints de la ejecución propia. */
export default function GrokSpectrum({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [index, setIndex] = useState(0);
  const row = data.rows[index];
  const spectrum = row.spectrum.map((value, k) => [k, value] as [number, number]);
  const train = data.rows.map(r => [r.step, r.train_acc] as [number, number]);
  const test = data.rows.map(r => [r.step, r.test_acc] as [number, number]);
  return <Widget hint={en ? 'Move through the checkpoints and compare the spectrum with the accuracies. Lines connect discrete measurements.' : 'Avanza por los checkpoints y compara el espectro con las exactitudes. Las líneas conectan mediciones discretas.'} onReset={() => setIndex(0)}
    controls={<Slider label="Checkpoint" min={0} max={data.rows.length-1} step={1} value={index} onChange={setIndex} format={v => `${v*1000}`} />}
    readouts={<><Readout label={en ? 'Step' : 'Paso'} value={String(row.step)} /><Readout label={en ? 'Training' : 'Entrenamiento'} value={pct(row.train_acc)} /><Readout label={en ? 'Test' : 'Prueba'} value={pct(row.test_acc)} /></>}>
    <div style={{padding:'0.5rem', minWidth:0}}>
      <LineChart series={[{name:en ? 'Embedding norm' : 'Norma en embeddings',color:'var(--viz-1)',points:spectrum}]} x={{label:en ? 'Frequency k' : 'Frecuencia k',domain:[0,56]}} y={{label:en ? 'DFT norm' : 'Norma DFT'}} height={210} />
      <LineChart series={[{name:en ? 'Training' : 'Entrenamiento',color:'var(--viz-1)',points:train},{name:en ? 'Test' : 'Prueba',color:'var(--viz-2)',points:test,dashed:true}]} x={{label:en ? 'Step' : 'Paso',domain:[0,40000],format:v => `${v/1000}k`}} y={{label:en ? 'Accuracy' : 'Exactitud',domain:[0,1]}} marker={row.step} height={210} />
      <p>{en ? 'One seed. Frequencies ' : 'Una sola semilla. Las frecuencias '}{data.keys.join(', ')}{en ? ' were selected using the final neuron-logit map, not this spectrum; they are used in the ablation.' : ' se eligieron por el mapa neurona-logit final, no por este espectro; se usan en la ablación.'}</p>
    </div>
  </Widget>;
}
