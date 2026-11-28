import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
const a=[.8,.7,.9,.6,.8,.5,.9,.7],b=[1,.5,-1,.3,.8,-.7,.4,1],c=[.5,.8,.7,1,.3,.5,.9,.6],x=[1,-1,.5,.8,-.4,1,.2,-.5];
export default function Chunk({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

 const [size,setSize]=useState(4),[block,setBlock]=useState(0);const count=Math.ceil(8/size),k=Math.min(block,count-1),lo=k*size,hi=Math.min(8,lo+size);
 let h=0;const states=[0];for(let i=0;i<8;i++){h=a[i]*h+b[i]*x[i];states.push(h);}
 const n=hi-lo,pairs=Array.from({length:count},(_,i)=>Math.min(size,8-i*size)).reduce((s,v)=>s+v*(v+1)/2,0);
 return <Widget locale={locale} hint={tr("Se cuenta una contribución causal por par dentro de cada bloque: no son FLOPs totales. El estado de frontera propaga el efecto del pasado y se suma a la contribución interna.","One causal contribution is counted per pair within each block: these are not total FLOPs. The boundary state propagates the effect of the past and is added to the internal contribution.")} onReset={()=>{setSize(4);setBlock(0);}} controls={<><Slider label={tr("Tamaño de bloque","Block size")} min={1} max={8} step={1} value={size} onChange={v=>{setSize(v);setBlock(0);}}/><Slider label={tr("Bloque","Block")} min={0} max={count-1} step={1} value={k} onChange={setBlock}/></>} readouts={<><Readout label={tr("Intervalo","Interval")} value={`${lo+1}–${hi}`} emphasis/><Readout label={tr("Estado de entrada","Input state")} value={num(states[lo],4)}/><Readout label={tr("Estado de salida","Output state")} value={num(states[hi],4)}/><Readout label={tr("Pares dentro de bloques","Pairs within blocks")} value={String(pairs)}/><Readout label={tr("Entradas en este bloque","Inputs in this block")} value={String(n)}/></>}><div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:5,padding:12}}>{x.map((v,i)=><div key={i} style={{padding:8,border:'1px solid var(--line-strong)',borderRadius:6,background:i>=lo&&i<hi?'var(--accent-soft)':'transparent',fontSize:12}}>t={i+1}<br/>x={num(v,1)}<br/>y={num(c[i]*states[i+1],2)}</div>)}</div></Widget>;
}
