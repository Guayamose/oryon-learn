import {useState} from 'react';
import {Widget,Segmented,Readout,Legend} from '@/widgets/kit';
type Metric='gqa'|'real';
const rows=[
 {name:'VLM preentrenado',color:'var(--viz-3)',gqa:31.68,real:0.24},
 {name:'Solo robot',color:'var(--viz-1)',gqa:0.06,real:0.02},
 {name:'Robot + visión-lenguaje',color:'var(--viz-2)',gqa:57.69,real:0.39},
 {name:'Mezcla final',color:'var(--viz-4)',gqa:58.02,real:0.47},
];
export default function RetentionEvidence({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const displayName=(name:string)=>english ? ({'VLM preentrenado':'Pretrained VLM','Solo robot':'Robot only','Robot + visión-lenguaje':'Robot + vision-language','Mezcla final':'Final mixture'} as Record<string,string>)[name] : name;
 const [metric,setMetric]=useState<Metric>('gqa');const max=metric==='gqa'?100:1;
 return <Widget hint={english ? "Published evaluation of VLMs extracted from different policies; these are not in-house measurements or a mixture-ratio curve." : "Evaluación publicada del VLM extraído de políticas distintas; no son mediciones propias ni una curva de proporciones."} onReset={()=>setMetric('gqa')}
 controls={<Segmented label={english ? "Visual-question benchmark" : "Banco de preguntas visuales"} value={metric} onChange={setMetric} options={[{value:'gqa',label:'GQA'},{value:'real',label:'RealWorldQA'}]}/>}
 readouts={<>{rows.map(r=><Readout key={r.name} label={displayName(r.name)} value={r[metric].toFixed(2)}/>)}</>}>
 <Legend items={rows.map((r,i)=>({label:`${i+1}: ${displayName(r.name)}`,color:r.color,kind:'area' as const}))}/>
 <svg viewBox="0 0 480 225" role="img" aria-label={`${english ? "Original scores for" : "Puntuaciones originales de"} ${metric==='gqa'?'GQA':'RealWorldQA'}`} style={{display:'block',width:'100%',height:'auto'}}>
 {[0,.25,.5,.75,1].map(v=><g key={v}><line x1="60" y1={185-v*150} x2="465" y2={185-v*150} stroke="var(--viz-grid)"/><text x="53" y={190-v*150} textAnchor="end" fill="var(--ink-2)" fontSize="13">{(v*max).toFixed(metric==='gqa'?0:2)}</text></g>)}
 {rows.map((r,i)=>{const x=85+i*94,h=r[metric]/max*150;return <g key={r.name}><rect x={x} y={185-h} width="58" height={h} fill={r.color}/><text x={x+29} y={Math.max(20,178-h)} textAnchor="middle" fill="var(--ink)" fontSize="13">{r[metric].toFixed(2)}</text><text x={x+29} y="207" textAnchor="middle" fill="var(--ink)" fontSize="14">{i+1}</text></g>})}
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{english ? "Original table scales: GQA 0–100 and RealWorldQA 0–1. Recipes add modalities, not just change a proportion; the final mixture also includes other-robot data and annotations." : "Escalas originales de la tabla: GQA 0–100 y RealWorldQA 0–1. Las recetas añaden modalidades, no solo cambian una proporción; la mezcla final también incluye datos de otros robots y anotaciones."}</p>
 </Widget>;
}
