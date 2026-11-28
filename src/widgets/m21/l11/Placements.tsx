import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Select, Readout, Legend } from '@/widgets/kit';
type Placement='R'|'S0'|'S1'|'P';
const options=[{value:'R',label:'Replicate'},{value:'S0',label:'Shard(0)'},{value:'S1',label:'Shard(1)'},{value:'P',label:'Partial'}] as const;
function result(x:Placement,w:Placement):string {
  if(x==='R'&&w==='R')return 'Replicate';
  if(x==='S0'&&w==='R')return 'Shard(0)';
  if(x==='R'&&w==='S1')return 'Shard(1)';
  if(x==='S1'&&w==='S0')return 'Partial';
  if((x==='P'&&w==='R')||(x==='R'&&w==='P'))return 'Partial';
  return 'Redistribuir';
}
function visible(a:Placement,b:Placement,rank:number,row:number,col:number):boolean {
  let r0=0,r1=4,c0=0,c1=4;
  for(const [p,index] of [[a,Math.floor(rank/2)],[b,rank%2]] as [Placement,number][]) {
    if(p==='S0'){const mid=(r0+r1)/2;if(index===0)r1=mid;else r0=mid;}
    if(p==='S1'){const mid=(c0+c1)/2;if(index===0)c1=mid;else c0=mid;}
  }
  return row>=r0&&row<r1&&col>=c0&&col<c1;
}
function tiles(a:Placement,b:Placement,rank:number,color:string,label:string) {
  return <div aria-label={label} style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:2,width:'4rem',height:'4rem'}}>{Array.from({length:16},(_,j)=><div key={j} style={{background:visible(a,b,rank,Math.floor(j/4),j%4)?color:'var(--surface-3)'}}/>)}</div>;
}
/** Matmul X[M,K]W[K,N] por eje de una malla 2x2, con reglas locales conservadoras. */
export default function Placements({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [xa,setXa]=useState<Placement>('S1'),[wa,setWa]=useState<Placement>('S0'),[xb,setXb]=useState<Placement>('S0'),[wb,setWb]=useState<Placement>('R');
  return <Widget locale={locale} hint={tr("Cambia los placements por eje. Se admiten directamente los casos locales mostrados; para el resto primero hay que redistribuir.")} onReset={()=>{setXa('S1');setWa('S0');setXb('S0');setWb('R');}}
    controls={<><Select label={tr("X, eje 0")} options={[...options]} value={xa} onChange={setXa}/><Select label={tr("W, eje 0")} options={[...options]} value={wa} onChange={setWa}/><Select label={tr("X, eje 1")} options={[...options]} value={xb} onChange={setXb}/><Select label={tr("W, eje 1")} options={[...options]} value={wb} onChange={setWb}/></>}
    readouts={<><Readout label={tr("Salida, eje 0")} value={en && result(xa,wa) === "Redistribuir" ? "Redistribute" : result(xa,wa)}/><Readout label={tr("Salida, eje 1")} value={en && result(xb,wb) === "Redistribuir" ? "Redistribute" : result(xb,wb)}/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("Malla 2 × 2; X es M × K y W es K × N. Cada cuadrícula representa la región local de una matriz divisible en cuatro.")}{""}</p><Legend items={[{label:'X local',color:'var(--viz-1)',kind:'area'},{label:'W local',color:'var(--viz-2)',kind:'area'}]}/><div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'0.5rem',marginTop:'0.75rem'}}>{[0,1,2,3].map(i=><div key={i} style={{padding:'0.6rem',border:'1px solid var(--line)',minWidth:0}}><strong>{en ? "Rank" : "Rango"} ({Math.floor(i/2)}, {i%2})</strong><div style={{display:'flex',gap:'0.5rem',marginTop:'0.4rem'}}>{tiles(xa,xb,i,'var(--viz-1)',tr("Región local de X"))}{tiles(wa,wb,i,'var(--viz-2)',tr("Región local de W"))}</div></div>)}</div><p>{""}{tr("Eje 0:")}{" "}{en && result(xa,wa) === "Redistribuir" ? "Redistribute" : result(xa,wa)}{""}{tr(". Eje 1:")}{" "}{en && result(xb,wb) === "Redistribuir" ? "Redistribute" : result(xb,wb)}.</p><p>{""}{tr("Partial representa contribuciones que deben sumarse; para obtener una réplica, usa all-reduce. Para repartir la salida, reduce-scatter. Si pone Redistribuir, cambia primero los layouts de entrada.")}{""}</p></div>
  </Widget>;
}
