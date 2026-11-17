import { useState } from 'react';
import { Widget, LineChart, Toggle, Readout, num } from '@/widgets/kit';
import data from './hartmann_results.json';

type Method = keyof typeof data.summary;
const labels: Record<Method,string> = { random: 'Aleatoria', grid: 'Rejilla', ei: 'EI', ucb: 'UCB', thompson: 'Thompson' };
const colors: Record<Method,string> = { random: 'var(--viz-1)', grid: 'var(--viz-2)', ei: 'var(--viz-3)', ucb: 'var(--viz-5)', thompson: 'var(--viz-7)' };
const METHODS = Object.keys(labels) as Method[];
/** Medias y percentiles de 20 ejecuciones medidas del experimento Hartmann 6D. */
export default function RegretRace() {
  const [bands, setBands] = useState(false);
  const [visible, setVisible] = useState<Method[]>(METHODS);
  const series = visible.map(method => {
    const r = data.summary[method];
    return { name: labels[method], color: colors[method], points: r.mean.map((y,i): [number,number] => [i+6,y]), ...(bands ? { band: r.q10.map((lo,i): [number,number,number] => [i+6,lo,r.q90[i]]) } : {}) };
  });
  return <Widget layout="bottom" hint="Aísla métodos y activa bandas percentiles. Las curvas resumen 20 semillas; los resultados dependen del presupuesto y del GP." onReset={() => { setBands(false); setVisible(METHODS); }}
    controls={<><Toggle label="Bandas percentiles 10 a 90" checked={bands} onChange={setBands} />{METHODS.map(method => <Toggle key={method} label={labels[method]} checked={visible.includes(method)} onChange={on => setVisible(v => on ? [...v,method] : v.filter(k => k!==method))} />)}</>}
    readouts={<><Readout label="Semillas" value="20" /><Readout label="Evaluaciones finales" value="20" /><Readout label="Mejor valor de referencia" value={num(data.metadata.reference_minimum, 4)} /></>}>
    {series.length ? <LineChart series={series} x={{ label: 'Evaluaciones', domain: [6,20] }} y={{ label: 'Arrepentimiento simple', domain: [0,3.5] }} height={300} /> : <p>Selecciona al menos un método.</p>}
  </Widget>;
}
