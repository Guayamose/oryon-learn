import {useState} from 'react';
import {Widget, Slider, Segmented, Readout} from '@/widgets/kit';
type Kind='mlp'|'qformer'|'resampler';
type Question='left'|'right';
export default function ConnectorFlow(){
 const [kind,setKind]=useState<Kind>('mlp'),[question,setQuestion]=useState<Question>('left'),[step,setStep]=useState(0);
 const n=16,l=4,center=question==='left'?1:2;
 const weights=Array.from({length:n},(_,i)=>Math.exp(-((i%4-center)**2+((Math.floor(i/4)-1.5)**2))/1.4));
 return <Widget layout="bottom" hint="Avanza el flujo y cambia la consulta. El mapa es una ilustración calculada, no una atención medida de un modelo." onReset={()=>{setKind('mlp');setQuestion('left');setStep(0);}}
 controls={<><Segmented label="Conector" value={kind} onChange={setKind} options={[{value:'mlp',label:'MLP'},{value:'qformer',label:'Q-Former'},{value:'resampler',label:'Remuestreador'}]}/><Segmented label="Consulta ilustrativa" value={question} onChange={setQuestion} options={[{value:'left',label:'Izquierda'},{value:'right',label:'Derecha'}]}/><Slider label="Paso del flujo" value={step} min={0} max={2} step={1} onChange={setStep}/></>}
 readouts={<><Readout label="Parches de ejemplo" value="16"/><Readout label="Tokens al LLM" value={String(kind==='mlp'?n:l)}/><Readout label="Flujo" value={['Parches','Conector','LLM'][step]}/></>}>
 <svg viewBox="0 0 560 190" role="img" aria-label="Parches, conector y tokens de lenguaje" style={{width:'100%',maxWidth:700}}>
 {weights.map((w,i)=><rect key={i} x={20+(i%4)*28} y={20+Math.floor(i/4)*28} width="24" height="24" rx="2" fill={kind==='mlp'?'var(--accent)':`color-mix(in srgb, var(--viz-1) ${Math.round(15+85*w/Math.max(...weights))}%, var(--viz-surface))`}/>)}
 <text x="20" y="160" fill="var(--ink-2)" fontSize="14">16 parches</text><path d="M145 75 H210" stroke="var(--ink-2)" strokeWidth="2"/><rect x="215" y="40" width="150" height="70" rx="8" fill={step===1?'var(--accent-soft)':'var(--surface-2)'} stroke="var(--accent)"/><text x="290" y="80" textAnchor="middle" fill="var(--ink)" fontSize="14">{kind==='mlp'?'MLP por parche':kind==='qformer'?'consultas Q-Former':'latentes'}</text><path d="M370 75 H430" stroke="var(--ink-2)" strokeWidth="2"/><rect x="435" y="40" width="100" height="70" rx="8" fill={step===2?'var(--accent-soft)':'var(--surface-2)'} stroke="var(--accent)"/><text x="485" y="80" textAnchor="middle" fill="var(--ink)" fontSize="14">LLM</text>
 </svg>
 <p>{kind==='mlp'?'El MLP transforma cada parche y mantiene la longitud.':'Las consultas resumen los parches en una longitud fija; el mapa ilustra una consulta y escala la intensidad respecto a su máximo.'} Q-Former puede incorporar texto según su configuración; el remuestreador mostrado usa consultas latentes. Este mapa geométrico no es evidencia de atención aprendida ni predice calidad.</p>
 </Widget>;
}
