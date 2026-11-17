import { useState } from 'react';
import { Widget, Select, BarChart, Readout, num } from '@/widgets/kit';
import { sampleData } from './sampleData';

/** Muestras reales agrupadas por respuesta extraída, con trazas y logprob base inspeccionables. */
export default function RealPaths() {
  const [chosen,setChosen] = useState('greedy');
  const path = chosen === 'greedy' ? sampleData.greedy : sampleData.paths[Number(chosen)];
  const counts = new Map<string,number>();
  for (const p of sampleData.paths) {
    const key = p.answer === null ? 'Sin extracción' : p.answer.replace(/^-/, '−');
    counts.set(key,(counts.get(key) ?? 0)+1);
  }
  const sorted = Array.from(counts,([label,count]) => ({label,count})).sort((a,b) => b.count-a.count);
  const shown = sorted.slice(0,3);
  if (sorted.length > 3) shown.push({label:'Otras',count:sorted.slice(3).reduce((s,x)=>s+x.count,0)});
  return <Widget layout="bottom" hint="Elige la trayectoria voraz o una de las 40 muestras. La barra de respuesta no extraída también permanece en el denominador." onReset={() => setChosen('greedy')}
    controls={<Select label="Trayectoria" value={chosen} onChange={setChosen} options={[{value:'greedy',label:'Voraz'}, ...sampleData.paths.map((p,i) => ({value:String(i),label:`Semilla ${p.seed}`}))]} />}
    readouts={<><Readout label="Respuesta extraída" value={path.answer === null ? 'Sin extracción' : path.answer.replace(/^-/, '−')} /><Readout label="Logprob del modelo base" value={num(path.raw_model_logprob,2)} /><Readout label="Referencia" value={sampleData.reference} /></>}>
    <div style={{padding:'0.5rem 1rem',color:'var(--ink-2)'}}>{sampleData.question}</div>
    <BarChart data={shown.map(x => ({label:x.label,value:x.count/sampleData.paths.length}))} y={{domain:[0,1]}} format={v => num(v,2)} />
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Texto de la trayectoria: desplázate para leerlo completo.</p>
    <div tabIndex={0} role="region" aria-label="Texto completo de la trayectoria" style={{padding:'0.75rem 1rem',background:'var(--surface-2)',borderRadius:'var(--r-md)',maxHeight:300,overflowY:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{path.text}</div>
  </Widget>;
}
