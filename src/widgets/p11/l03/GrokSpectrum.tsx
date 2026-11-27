import { useState } from 'react';
import { LineChart, Readout, Slider, Widget, pct } from '@/widgets/kit';
import data from './grok-data.json';

/** Espectros y exactitudes medidas en 41 checkpoints de la ejecución propia. */
export default function GrokSpectrum() {
  const [index, setIndex] = useState(0);
  const row = data.rows[index];
  const spectrum = row.spectrum.map((value, k) => [k, value] as [number, number]);
  const train = data.rows.map(r => [r.step, r.train_acc] as [number, number]);
  const test = data.rows.map(r => [r.step, r.test_acc] as [number, number]);
  return <Widget hint="Avanza por los checkpoints y compara el espectro con las exactitudes. Las líneas conectan mediciones discretas." onReset={() => setIndex(0)}
    controls={<Slider label="Checkpoint" min={0} max={data.rows.length-1} step={1} value={index} onChange={setIndex} format={v => `${v*1000}`} />}
    readouts={<><Readout label="Paso" value={String(row.step)} /><Readout label="Entrenamiento" value={pct(row.train_acc)} /><Readout label="Prueba" value={pct(row.test_acc)} /></>}>
    <div style={{padding:'0.5rem', minWidth:0}}>
      <LineChart series={[{name:'Norma en embeddings',color:'var(--viz-1)',points:spectrum}]} x={{label:'Frecuencia k',domain:[0,56]}} y={{label:'Norma DFT'}} height={210} />
      <LineChart series={[{name:'Entrenamiento',color:'var(--viz-1)',points:train},{name:'Prueba',color:'var(--viz-2)',points:test}]} x={{label:'Paso',domain:[0,40000],format:v => `${v/1000}k`}} y={{label:'Exactitud',domain:[0,1]}} marker={row.step} height={210} />
      <p>Una sola semilla. Las frecuencias {data.keys.join(', ')} se eligieron por el mapa neurona-logit final, no por este espectro; se usan en la ablación.</p>
    </div>
  </Widget>;
}
