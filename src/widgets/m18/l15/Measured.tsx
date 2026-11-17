import { useState } from 'react';
import { Widget, Segmented, LineChart, Readout, num } from '@/widgets/kit';

// Ejecución local real del laboratorio, RTX 3060, PyTorch 2.11.0+cu128 en WSL.
// Una media de cinco pasos con carga concurrente; no es una referencia estable.
const lengths = [128,512,1024,2048];
const values = {
  noncausal: {math:[5.428,3.096,9.067,16.716],flash:[1.181,2.236,1.724,3.295]},
  causal: {math:[2.901,3.923,8.539,17.810],flash:[0.791,1.003,0.854,3.895]},
};
const memory = {math:[0.75,9,34,132],flash:[0.28,1.13,2.29,4.53]};

/** Traza una ejecución local identificada, no una predicción de rendimiento. */
export default function Measured() {
  const [mask,setMask] = useState<'causal'|'noncausal'>('causal');
  const [metric,setMetric] = useState<'time'|'memory'>('time');
  const rows = metric === 'time' ? values[mask] : memory;
  const points = (a:number[]): [number,number][] => lengths.map((n,i) => [n,a[i]]);
  return <Widget hint="Cambia máscara o métrica. Los tiempos son una ejecución corta bajo carga compartida, no un benchmark estable." onReset={() => {setMask('causal');setMetric('time');}}
    controls={<><Segmented label="Máscara" value={mask} onChange={setMask} options={[{value:'causal',label:'Causal'},{value:'noncausal',label:'Sin máscara'}]} /><Segmented label="Métrica" value={metric} onChange={setMetric} options={[{value:'time',label:'Tiempo'},{value:'memory',label:'Memoria'}]} /></>}
    readouts={<Readout label="Flash / math en T=2048" value={num(rows.flash[3]/rows.math[3],2)} />}>
    <LineChart series={[{name:'Math',points:points(rows.math),color:'var(--viz-1)'},{name:'Flash',points:points(rows.flash),color:'var(--viz-2)'}]} x={{label:'Longitud T'}} y={{label:metric === 'time' ? 'ms por paso' : 'MiB adicionales'}} height={260} />
  </Widget>;
}
