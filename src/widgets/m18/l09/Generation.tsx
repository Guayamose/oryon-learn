import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import {measured} from './measured';

const tokens=[...'0123456789/-x','PAD','BOS','EOS'];
export default function Generation({ locale = 'es' }: { locale?: Locale } = {}){
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

 const [step,setStep]=useState(0),[head,setHead]=useState(0);
 if(!measured)return <p>{tr("El resultado del experimento aún no está disponible.", "The experiment result is not yet available.")}</p>;
 const run=measured,snapshot=run.snapshots[run.snapshots.length-1],i=Math.min(step,snapshot.trace.length-1),row=snapshot.trace[i];
 const top=row.p.map((p,j)=>({p,token:tokens[j]})).sort((a,b)=>b.p-a.p).slice(0,5);
 const bar=(values:number[],labels:string[])=> <div style={{display:'flex',gap:3,flexWrap:'wrap'}}>{values.map((p,j)=><div key={j} title={`${tr("peso", "weight")} ${p.toFixed(3)}`} style={{background:`color-mix(in srgb, var(--viz-1) ${r2(100*p)}%, var(--surface))`,border:'1px solid var(--line)',padding:5,minWidth:28,textAlign:'center'}}>{labels[j] ?? j}</div>)}</div>;
 const prefix=['BOS',...snapshot.prediction.slice(0,i).map(t=>tokens[t])];
 return <Widget locale={locale} layout="bottom" hint={tr("Generación voraz real: cada nuevo símbolo se incorpora antes de la siguiente consulta; la selección de cabeza solo cambia las dos filas de atención.", "Actual greedy generation: each new symbol is appended before the next query; selecting a head changes only the two attention rows.")} onReset={()=>{setStep(0);setHead(0);}}
 controls={<><Slider label={tr("Paso generado", "Generated step")} min={1} max={snapshot.trace.length} step={1} value={i+1} onChange={v=>setStep(v-1)}/><Slider label={tr("Cabeza", "Head")} min={1} max={4} step={1} value={head+1} onChange={v=>setHead(v-1)}/></>}
 readouts={<><Readout label={tr("Prefijo disponible", "Available prefix")} value={prefix.join(' ')}/><Readout label={tr("Salida elegida", "Chosen output")} value={tokens[snapshot.prediction[i]]}/><Readout label={tr("Probabilidad", "Probability")} value={num(row.p[snapshot.prediction[i]],3)}/></>}>
 <p>{tr("Candidatos: ", "Candidates: ")}{top.map(x=>`${x.token}: ${num(x.p,3)}`).join(' · ')}</p><p>{tr("Autoatención del destino", "Target self-attention")}</p>{bar(row.self[head],prefix)}<p>{tr("Atención cruzada sobre la fuente", "Cross-attention over source")}</p>{bar(row.cross[head],[...run.source])}
 </Widget>;
}
