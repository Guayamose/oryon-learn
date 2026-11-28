import {useState} from 'react';
import {Widget,Segmented,Readout,Legend} from '@/widgets/kit';
import data from './assets/agent-evaluation.json';
type Order='first'|'second';
export default function AgentEvaluation({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [order,setOrder]=useState<Order>('first');const index=order==='first'?0:1;const row=data.instructions[index];
 const planCorrect=row.correct_plan===row.episodes;
 return <Widget hint={english ? "The plan was generated once per command. Scenes for both commands share seeds and the policy executed the same goal sequence." : "El plan se generó una sola vez por orden. Las escenas de ambas órdenes comparten semilla y la política ejecutó la misma secuencia de metas."} onReset={()=>setOrder('first')}
 controls={<Segmented label={english ? "Order" : "Orden"} value={order} onChange={setOrder} options={[{value:'first',label:(english ? 'Blue → orange' : 'Azul → naranja')},{value:'second',label:(english ? 'Orange → blue' : 'Naranja → azul')}]}/>}
 readouts={<><Readout label={english ? "Generated plan" : "Plan generado"} value={english ? "blue → orange" : "azul → naranja"}/><Readout label={english ? "Order respected" : "Orden respetado"} value={planCorrect?(english ? 'Yes' : 'Sí'):'No'}/><Readout label={english ? "Successes" : "Éxitos"} value={`${row.successes}/${row.episodes}`}/></>}>
 <Legend items={[{label:(english ? 'Advanced without sufficient coverage' : 'Avanzó sin cobertura suficiente'),color:'var(--viz-3)',kind:'area'},{label:(english ? 'Did not advance with insufficient coverage' : 'No avanzó y cobertura insuficiente'),color:'var(--viz-2)',kind:'area'}]}/>
 <svg viewBox="0 0 480 210" role="img" aria-label={english ? "Verifier queries across 100 episodes" : "Consultas del verificador en los 100 episodios"} style={{display:'block',width:'100%',height:'auto'}}>
 {[0,50,100,150,200].map(v=><g key={v}><line x1="72" y1={170-v*.65} x2="460" y2={170-v*.65} stroke="var(--viz-grid)"/><text x="65" y={174-v*.65} textAnchor="end" fill="var(--ink-2)" fontSize="14">{v}</text></g>)}
 {[{x:155,n:data.verifier_confusion.negative_yes,color:'var(--viz-3)',label:(english ? 'Advanced' : 'Avanzó')},{x:300,n:data.verifier_confusion.negative_no,color:'var(--viz-2)',label:(english ? 'Did not advance' : 'No avanzó')}].map(r=><g key={r.label}><rect x={r.x} y={170-r.n*.65} width="78" height={r.n*.65} fill={r.color}/><text x={r.x+39} y={163-r.n*.65} textAnchor="middle" fill="var(--ink)" fontSize="14">{r.n}</text><text x={r.x+39} y="192" textAnchor="middle" fill="var(--ink-2)" fontSize="14">{r.label}</text></g>)}
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{english ? "The 236 queries belong to 100 episodes and share scenes: they are not independent samples. Coverage was below 0.95 for all; there were no physical positives to estimate sensitivity." : "Las 236 consultas pertenecen a los 100 episodios y comparten escenas: no son muestras independientes. En todas ellas la cobertura estaba por debajo de 0.95; no hubo positivos físicos para estimar sensibilidad."}</p>
 <p style={{padding:'0 1rem 1rem',color:'var(--ink-2)'}}>{english ? "The 50 scene pairs produced identical verification traces. Wilson interval per command: 0% to 7.1%, conditioned on this policy and assuming independent scenes." : "Las 50 parejas de escenas produjeron trazas de verificación idénticas. Intervalo de Wilson por orden: 0 % a 7.1 %, condicionado a esta política y suponiendo escenas independientes."}</p>
 </Widget>;
}
