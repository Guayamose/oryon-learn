import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import weights from '@/widgets/m21/l23/weights.json';
import {int4,nearest} from './formats';
function hadamard(input:number[]){const x=[...input];for(let h=1;h<x.length;h*=2)for(let i=0;i<x.length;i+=2*h)for(let j=0;j<h;j++){const a=x[i+j],b=x[i+j+h];x[i+j]=a+b;x[i+j+h]=a-b;}return x.map(v=>v/Math.sqrt(x.length));}
const signs=Array.from({length:128},(_,i)=>((i*73+19)%17<8?-1:1));
const incoherence=(v:number[])=>Math.sqrt(v.length)*Math.max(...v.map(Math.abs))/Math.hypot(...v);
const error=(v:number[])=>{const s=Math.max(...v.map(Math.abs));return v.reduce((sum,x)=>sum+(x-nearest(x/s,int4)*s)**2,0)/v.length;};
export default function Rotation({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [outlier,setOutlier]=useState(8),v=Array.from({length:128},(_,i)=>0.3*Math.sin(i*1.7)+(i===5?outlier:0)),rot=hadamard(v.map((x,i)=>x*signs[i]));
  const row=weights[0].slice(0,128),rowRot=hadamard(row.map((x,i)=>x*signs[i]));
  const max=Math.max(...v.map(Math.abs),...rot.map(Math.abs));
  return <Widget locale={locale} hint={tr("Cambia el atípico del vector de ejemplo. Los signos son deterministas; la fila de pesos es real.")} onReset={()=>setOutlier(8)} controls={<Slider label={tr("Magnitud del atípico")} min={1} max={12} step={0.5} value={outlier} onChange={setOutlier}/>}
    readouts={<><Readout label={tr("Máximo antes / después")} value={`${num(Math.max(...v.map(Math.abs)),2)} / ${num(Math.max(...rot.map(Math.abs)),2)}`}/><Readout label={tr("MSE INT4 antes / después")} value={`${num(error(v),5)} / ${num(error(rot),5)}`}/><Readout label={tr("Incoherencia fila real antes / después")} value={`${num(incoherence(row),2)} / ${num(incoherence(rowRot),2)}`}/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("Magnitud por coordenada: vector original y vector rotado.")}{""}</p>{[[tr("Antes"),v],[tr("Después"),rot]].map(([label,arr])=><div key={String(label)}><p>{label}</p><div style={{display:'flex',alignItems:'end',height:80,gap:1}}>{(arr as number[]).map((x,i)=><div key={i} style={{flex:'1 1 0',height:`${r2(Math.abs(x)/max*100)}%`,background:'var(--viz-1)'}}/>)}</div></div>)}<p style={{color:'var(--ink-2)',marginTop:'1rem'}}>{""}{tr("La energía se conserva; el error se calcula en cada base con una escala por vector. La fila real procede de la proyección q de SmolLM2-135M y no representa todas sus capas.")}{""}</p></div>
  </Widget>;
}
