import {useState} from 'react';
import {Widget,Segmented,Readout,Legend} from '@/widgets/kit';
import experiment from './assets/lora-evaluation.json';
type Goal='azul'|'naranja';
export default function VlaEvaluation({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [goal,setGoal]=useState<Goal>('azul');const rows=experiment.results.filter(r=>r.goal===goal);
 return <Widget hint={english ? "The 50 scenes were paired before evaluation. The L condition changes shape and text; the model has one fine-tuning seed." : "Las 50 escenas se emparejaron antes de evaluar. La condición L cambia forma y texto; el modelo tiene una sola semilla de ajuste."} onReset={()=>setGoal('azul')}
 controls={<Segmented label={english ? "Requested goal" : "Meta solicitada"} value={goal} onChange={setGoal} options={[{value:'azul',label:(english ? 'Blue' : 'Azul')},{value:'naranja',label:(english ? 'Orange' : 'Naranja')}]}/>}
 readouts={<>{rows.map(r=><Readout key={r.condition} label={r.condition==='id'?(english ? 'T piece' : 'Pieza T'):(english ? 'L piece' : 'Pieza L')} value={`${r.successes}/${r.episodes}`}/>)}</>}>
 <Legend items={[{label:(english ? 'Simulation success' : 'Éxito en simulación'),color:'var(--viz-1)',kind:'area'}]}/>
 <svg viewBox="0 0 480 240" role="img" aria-label={english ? "Policy successes on T and L pieces" : "Éxitos de la política en piezas T y L"} style={{display:'block',width:'100%',height:'auto'}}>
 {[0,25,50,75,100].map(v=><g key={v}><line x1="72" y1={190-v*1.5} x2="460" y2={190-v*1.5} stroke="var(--viz-grid)"/><text x="65" y={194-v*1.5} textAnchor="end" fill="var(--ink-2)" fontSize="14">{v}%</text></g>)}
 {rows.map((r,i)=>{const h=r.successes/r.episodes*150,x=150+i*140;return <g key={r.condition}><rect x={x} y={190-h} width="70" height={h} fill="var(--viz-1)"/><text x={x+35} y={Math.max(20,183-h)} textAnchor="middle" fill="var(--ink)" fontSize="14">{r.successes}/{r.episodes}</text><text x={x+35} y="212" textAnchor="middle" fill="var(--ink-2)" fontSize="14">{r.condition==='id'?'T':'L'}</text></g>})}
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{english ? "Full 16-action windows; eight execute before observing again. Seeds were selected for compatible resets, not outcome." : "Ventanas completas de 16 acciones; se ejecutan ocho y se vuelve a observar. Las semillas se seleccionaron por reinicios compatibles, no por resultado."}</p>
 <div style={{padding:'0 1rem 1rem',color:'var(--ink-2)'}}>{rows.map(r=><div key={r.condition}>{r.condition==='id'?'T':'L'}: Wilson 95 % [{(100*r.wilson95[0]).toFixed(1)}, {(100*r.wilson95[1]).toFixed(1)}] % · {english ? "clipped components" : "componentes recortadas"} {r.clipped_components}/{r.total_components}</div>)}</div>
 </Widget>;
}
