import { useState } from 'react';
import {Widget,Toggle,Select,Slider,Readout} from '@/widgets/kit';
const lens=[6,4,2], docs=[0,0,0,1,1,1], n=6;
/** Compone reglas booleanas y representa sus pesos de atención seguros. */
export default function MaskComposer(){
 const [batch,setBatch]=useState('0');const [causal,setCausal]=useState(true);const [padding,setPadding]=useState(true);const [doc,setDoc]=useState(false);const [window,setWindow]=useState(false);const [w,setW]=useState(2);
 const length=lens[Number(batch)];
 const allowed=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>(!causal||j<=i)&&(!padding||(i<length&&j<length))&&(!doc||docs[i]===docs[j])&&(!window||Math.abs(i-j)<w)));
 const scores=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>Math.cos(i-j)));
 const weights=allowed.map((row,i)=>{const e=row.map((ok,j)=>ok?Math.exp(scores[i][j]):0),z=e.reduce((a,b)=>a+b,0);return e.map(x=>z?x/z:0)});
 const empty=allowed.filter(row=>!row.some(Boolean)).length;
 const cells=(data:number[][],title:string)=><div style={{minWidth:0}}><p style={{fontSize:'.8rem',color:'var(--ink-2)'}}>{title}</p><div style={{display:'grid',gridTemplateColumns:'repeat(6,minmax(0,1fr))',gap:2}}>{data.flatMap((row,i)=>row.map((v,j)=><div key={`${i}-${j}`} style={{textAlign:'center',padding:'.25rem 0',fontSize:'.7rem',color:'var(--ink)',background:`color-mix(in srgb, var(--viz-1) ${Math.round(v*65)}%, var(--viz-surface))`}}>{v.toFixed(2)}</div>))}</div></div>;
 return <Widget hint="Combina reglas; las filas vacías se muestran como ceros y deben excluirse de la pérdida." onReset={()=>{setBatch('0');setCausal(true);setPadding(true);setDoc(false);setWindow(false);setW(2);}}
 controls={<><Select label="Ejemplo del lote" value={batch} onChange={setBatch} options={lens.map((l,i)=>({value:String(i),label:`${i+1}: longitud ${l}`}))}/><Toggle label="Causal" checked={causal} onChange={setCausal}/><Toggle label="Relleno" checked={padding} onChange={setPadding}/><Toggle label="Documentos" checked={doc} onChange={setDoc}/><Toggle label="Ventana" checked={window} onChange={setWindow}/><Slider label="Ancho de ventana" value={w} min={1} max={6} step={1} onChange={setW}/></>}
 readouts={<><Readout label="Filas vacías" value={`${empty}`} emphasis/><Readout label="Documentos" value="1-3 / 4-6"/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,240px),1fr))',gap:'1rem',padding:'.5rem'}}>{cells(allowed.map(r=>r.map(x=>x?1:0)),'Permitido: 1 sí, 0 no')}{cells(weights,'Pesos normalizados')}</div>
 </Widget>;
}
