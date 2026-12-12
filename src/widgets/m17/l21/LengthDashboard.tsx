import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,LineChart,Readout,num} from '@/widgets/kit';
import data from './dashboard-recorded.json';

const names=['fixed','additive','general','copy','coverage'] as const,labels=['Contexto fijo','Aditiva','General','Copia','Cobertura'],buckets=['2-5','6-9','10-13','14-18'];
export default function LengthDashboard({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const displayLabels = en ? ['Fixed context','Additive','General','Copy','Coverage'] : labels;
 const [seed,setSeed]=useState('21'),[metric,setMetric]=useState('bleu'),[variant,setVariant]=useState('additive');
 const run=data.runs.find(r=>String(r.seed)===seed)??data.runs[0],selected=run.variants[variant as keyof typeof run.variants];
 const series=names.map((name,i)=>({name:displayLabels[i],color:`var(--viz-${i+1})`,points:buckets.map((bucket,j)=>[j+1,run.variants[name].scores[bucket as keyof typeof run.variants.additive.scores][metric as 'bleu'|'chrf']] as [number,number])}));
 const values=series.flatMap(item=>item.points.map(point=>point[1]));
 const minimum=Math.min(...values),maximum=Math.max(...values);
 const sharedDomain: [number,number]=minimum===maximum?[minimum-1,maximum+1]:[minimum,maximum];
 return <Widget locale={locale} layout="bottom" hint={en ? "Measured Tatoeba runs with sentence bootstrap intervals within each seed. They do not measure variation across training runs." : "Ejecuciones reales de Tatoeba; intervalos bootstrap por frases dentro de una semilla. No miden variación entre entrenamientos."} onReset={()=>{setSeed('21');setMetric('bleu');setVariant('additive')}}
  controls={<><Segmented label={en ? "Seed" : "Semilla"} value={seed} onChange={setSeed} options={['21','22','23'].map(v=>({value:v,label:v}))}/><Segmented label={en ? "Metric" : "Métrica"} value={metric} onChange={setMetric} options={[{value:'bleu',label:'BLEU'},{value:'chrf',label:'chrF'}]}/><Segmented label={en ? "Detail" : "Detalle"} value={variant} onChange={setVariant} options={names.map((v,i)=>({value:v,label:displayLabels[i]}))}/></>}
  readouts={<Readout label={en ? "Updates per variant" : "Actualizaciones por variante"} value={String(data.steps)}/> }>
  <div style={{padding:'1rem'}}><p>{en ? 'Each labeled panel uses the same vertical scale for this seed and metric.' : 'Cada panel identificado usa la misma escala vertical para esta semilla y métrica.'}</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))',gap:'1rem'}}>{series.map(item=><section key={item.name} aria-label={item.name}><strong>{item.name}</strong><LineChart height={200} x={{label:(en ? "bucket (see table)" : 'cubeta (ver tabla)'),domain:[1,4]}} y={{label:metric==='bleu'?'BLEU':'chrF',domain:sharedDomain}} series={[item]}/></section>)}</div><p>{en ? 'Scroll the table horizontally to see every column.' : 'Desplaza la tabla horizontalmente para ver todas las columnas.'}</p><div tabIndex={0} aria-label={en ? "Scrollable metrics table" : "Tabla de métricas desplazable"} style={{overflowX:'auto'}}><table style={{minWidth:540}}><thead><tr><th>{en ? 'Length' : 'Longitud'}</th><th>n</th><th>{en ? 'Value' : 'Valor'}</th><th>{en ? '95% CI' : 'IC 95 %'}</th><th>{en ? 'Δ vs additive, CI' : 'Δ frente a aditiva, IC'}</th></tr></thead><tbody>{buckets.map(bucket=>{const c=selected.scores[bucket as keyof typeof selected.scores],value=c[metric as 'bleu'|'chrf'],ci=c[metric==='bleu'?'bleu_ci':'chrf_ci'],diff=c[metric==='bleu'?'bleu_difference_ci':'chrf_difference_ci'];return <tr key={bucket}><td>{bucket}</td><td>{c.n}</td><td>{num(value,2)}</td><td>{num(ci[0],2)} {en ? 'to' : 'a'} {num(ci[1],2)}</td><td>{num(diff[0],2)} {en ? 'to' : 'a'} {num(diff[1],2)}</td></tr>})}</tbody></table></div><p>{en ? `Buckets 1 to 4 are 2-5, 6-9, 10-13 and 14-18 tokens, respectively. Percentile intervals use ${data.bootstraps} paired resamples.` : `Las cubetas 1 a 4 son, respectivamente, 2-5, 6-9, 10-13 y 14-18 tokens. Intervalos percentiles con ${data.bootstraps} remuestras emparejadas.`}</p></div>
 </Widget>;
}
