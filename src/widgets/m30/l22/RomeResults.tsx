import {useState} from 'react';
import {Widget,Select,Readout,pct} from '@/widgets/kit';
import data from './rome-gpt2-data.json';

/** Comparación medida de una edición de rango uno de GPT-2. */
export default function RomeResults({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [index,setIndex]=useState('0'),i=Number(index),before=data.before[i],after=data.after[i];
 return <Widget layout="bottom" hint={en?"Change prompt to compare efficacy, paraphrases and unrelated associations.":"Cambia de prompt para contrastar eficacia, paráfrasis y asociaciones ajenas."} onReset={()=>setIndex('0')} controls={<Select label={en?"Evaluation prompt":"Prompt de evaluación"} value={index} onChange={setIndex} options={data.before.map((r,j)=>({value:String(j),label:r.prompt}))}/>} readouts={<><Readout label={en?"P(London) before":"P(London) antes"} value={pct(before.london_prob,2)}/><Readout label={en?"P(London) after":"P(London) después"} value={pct(after.london_prob,2)}/><Readout label={en?"Constraint error":"Error de restricción"} value={data.constraint_error.toExponential(2)}/></>}>
 <div style={{padding:'1rem'}}><p><code>{before.prompt}</code></p>{[[(en?"Before":"Antes"),before.london_prob],[(en?"After":"Después"),after.london_prob]].map(([label,v])=><div key={label as string} style={{display:'grid',gridTemplateColumns:'4rem minmax(0,1fr) 5rem',gap:'.5rem',alignItems:'center',marginBottom:'.6rem'}}><span>{label}</span><div style={{height:'.8rem',background:'var(--surface-2)'}}><div style={{width:`${100*(v as number)}%`,height:'100%',background:'var(--viz-1)'}}/></div><span>{pct(v as number,2)}</span></div>)}<p>{en?"Probability of the “ London” token; by itself it does not measure generation quality or all capabilities.":"Probabilidad del token « London»; no mide por sí sola la calidad de la generación ni todas las capacidades."}</p></div>
 </Widget>;
}
