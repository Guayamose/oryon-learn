import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import {measured} from './measured';

const tokens=[...'0123456789/-x','PAD','BOS','EOS'];
export default function Generation(){
 const [step,setStep]=useState(0),[head,setHead]=useState(0);
 if(!measured)return <p>El resultado del experimento aún no está disponible.</p>;
 const run=measured,snapshot=run.snapshots[run.snapshots.length-1],i=Math.min(step,snapshot.trace.length-1),row=snapshot.trace[i];
 const top=row.p.map((p,j)=>({p,token:tokens[j]})).sort((a,b)=>b.p-a.p).slice(0,5);
 const bar=(values:number[],labels:string[])=> <div style={{display:'flex',gap:3,flexWrap:'wrap'}}>{values.map((p,j)=><div key={j} title={`peso ${p.toFixed(3)}`} style={{background:`color-mix(in srgb, var(--viz-1) ${r2(100*p)}%, var(--surface))`,border:'1px solid var(--line)',padding:5,minWidth:28,textAlign:'center'}}>{labels[j] ?? j}</div>)}</div>;
 const prefix=['BOS',...snapshot.prediction.slice(0,i).map(t=>tokens[t])];
 return <Widget layout="bottom" hint="Generación voraz real: cada nuevo símbolo se incorpora antes de la siguiente consulta; la selección de cabeza solo cambia las dos filas de atención." onReset={()=>{setStep(0);setHead(0);}}
 controls={<><Slider label="Paso generado" min={1} max={snapshot.trace.length} step={1} value={i+1} onChange={v=>setStep(v-1)}/><Slider label="Cabeza" min={1} max={4} step={1} value={head+1} onChange={v=>setHead(v-1)}/></>}
 readouts={<><Readout label="Prefijo disponible" value={prefix.join(' ')}/><Readout label="Salida elegida" value={tokens[snapshot.prediction[i]]}/><Readout label="Probabilidad" value={num(row.p[snapshot.prediction[i]],3)}/></>}>
 <p>Candidatos: {top.map(x=>`${x.token}: ${num(x.p,3)}`).join(' · ')}</p><p>Autoatención del destino</p>{bar(row.self[head],prefix)}<p>Atención cruzada sobre la fuente</p>{bar(row.cross[head],[...run.source])}
 </Widget>;
}
