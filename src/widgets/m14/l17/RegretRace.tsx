import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, LineChart, Toggle, Readout, num } from '@/widgets/kit';
import data from './hartmann_results.json';
import {useWidgetLocale} from '@/widgets/kit/locale';

type Method = keyof typeof data.summary;
const labels: Record<Method,string> = { random: 'Aleatoria', grid: 'Rejilla', ei: 'EI', ucb: 'UCB', thompson: 'Thompson' };
const colors: Record<Method,string> = { random: 'var(--viz-1)', grid: 'var(--viz-2)', ei: 'var(--viz-3)', ucb: 'var(--viz-5)', thompson: 'var(--viz-7)' };
const METHODS = Object.keys(labels) as Method[];
/** Medias y percentiles de 20 ejecuciones medidas del experimento Hartmann 6D. */
export default function RegretRace({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en=useWidgetLocale(localeOverride)==='en';
  const title=(m:Method)=>en?({random:'Random',grid:'Grid',ei:'EI',ucb:'UCB',thompson:'Thompson'} as Record<Method,string>)[m]:labels[m];
  const [bands, setBands] = useState(false);
  const [visible, setVisible] = useState<Method[]>(METHODS);
  const series = visible.map(method => {
    const r = data.summary[method];
    return { name: title(method), color: colors[method], points: r.mean.map((y,i): [number,number] => [i+6,y]), ...(bands ? { band: r.q10.map((lo,i): [number,number,number] => [i+6,lo,r.q90[i]]) } : {}) };
  });
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Isolate methods and enable percentile bands. Curves summarize 20 seeds; results depend on budget and GP.':'Aísla métodos y activa bandas percentiles. Las curvas resumen 20 semillas; los resultados dependen del presupuesto y del GP.'} onReset={() => { setBands(false); setVisible(METHODS); }}
    controls={<><Toggle label={en?'10th to 90th percentile bands':'Bandas percentiles 10 a 90'} checked={bands} onChange={setBands} />{METHODS.map(method => <Toggle key={method} label={title(method)} checked={visible.includes(method)} onChange={on => setVisible(v => on ? [...v,method] : v.filter(k => k!==method))} />)}</>}
    readouts={<><Readout label={en?'Seeds':'Semillas'} value="20" /><Readout label={en?'Final evaluations':'Evaluaciones finales'} value="20" /><Readout label={en?'Best reference value':'Mejor valor de referencia'} value={num(data.metadata.reference_minimum, 4)} /></>}>
    {series.length ? <LineChart series={series} x={{ label: en?'Evaluations':'Evaluaciones', domain: [6,20] }} y={{ label: en?'Simple regret':'Arrepentimiento simple', domain: [0,3.5] }} height={300} /> : <p>{en?'Select at least one method.':'Selecciona al menos un método.'}</p>}
  </Widget>;
}
