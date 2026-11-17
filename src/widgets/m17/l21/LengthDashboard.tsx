import {useState} from 'react';
import {Widget,Segmented,LineChart,Readout,num} from '@/widgets/kit';
import data from './dashboard-recorded.json';

const names=['fixed','additive','general','copy','coverage'] as const,labels=['Contexto fijo','Aditiva','General','Copia','Cobertura'],buckets=['2-5','6-9','10-13','14-18'];
export default function LengthDashboard(){
 const [seed,setSeed]=useState('21'),[metric,setMetric]=useState('bleu'),[variant,setVariant]=useState('additive');
 const run=data.runs.find(r=>String(r.seed)===seed)??data.runs[0],selected=run.variants[variant as keyof typeof run.variants];
 const series=names.map((name,i)=>({name:labels[i],color:`var(--viz-${i+1})`,points:buckets.map((bucket,j)=>[j+1,run.variants[name].scores[bucket as keyof typeof run.variants.additive.scores][metric as 'bleu'|'chrf']] as [number,number])}));
 return <Widget layout="bottom" hint="Ejecuciones reales de Tatoeba; intervalos bootstrap por frases dentro de una semilla. No miden variación entre entrenamientos." onReset={()=>{setSeed('21');setMetric('bleu');setVariant('additive')}}
  controls={<><Segmented label="Semilla" value={seed} onChange={setSeed} options={['21','22','23'].map(v=>({value:v,label:v}))}/><Segmented label="Métrica" value={metric} onChange={setMetric} options={[{value:'bleu',label:'BLEU'},{value:'chrf',label:'chrF'}]}/><Segmented label="Detalle" value={variant} onChange={setVariant} options={names.map((v,i)=>({value:v,label:labels[i]}))}/></>}
  readouts={<Readout label="Actualizaciones por variante" value={String(data.steps)}/> }>
  <div style={{padding:'1rem'}}><LineChart height={220} x={{label:'cubeta (ver tabla)'}} y={{label:metric==='bleu'?'BLEU':'chrF'}} series={series}/><p>Desplaza la tabla horizontalmente para ver todas las columnas.</p><div tabIndex={0} aria-label="Tabla de métricas desplazable" style={{overflowX:'auto'}}><table style={{minWidth:540}}><thead><tr><th>Longitud</th><th>n</th><th>Valor</th><th>IC 95 %</th><th>Δ frente a aditiva, IC</th></tr></thead><tbody>{buckets.map(bucket=>{const c=selected.scores[bucket as keyof typeof selected.scores],value=c[metric as 'bleu'|'chrf'],ci=c[metric==='bleu'?'bleu_ci':'chrf_ci'],diff=c[metric==='bleu'?'bleu_difference_ci':'chrf_difference_ci'];return <tr key={bucket}><td>{bucket}</td><td>{c.n}</td><td>{num(value,2)}</td><td>{num(ci[0],2)} a {num(ci[1],2)}</td><td>{num(diff[0],2)} a {num(diff[1],2)}</td></tr>})}</tbody></table></div><p>Las cubetas 1 a 4 son, respectivamente, 2-5, 6-9, 10-13 y 14-18 tokens. Intervalos percentiles con {data.bootstraps} remuestras emparejadas.</p></div>
 </Widget>;
}
