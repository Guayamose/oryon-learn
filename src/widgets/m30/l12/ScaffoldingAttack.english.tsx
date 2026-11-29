import { useState } from 'react';
import { Widget, Slider, Segmented, BarChart, Readout, num } from '@/widgets/kit';

type Row=[number,number,number];
const observed:Row[]=[[0,0,0],[0,0,1],[1,1,0],[1,1,1]];
const bit=(m:number,j:number)=>(m&(1<<j))!==0;
const weight=(n:number)=>n===1?1/6:1/3;
/** Juego finito exacto con un detector probabilístico y distribución explícita. */
export default function ScaffoldingAttack(){
  const [q,setQ]=useState(.9),[mode,setMode]=useState<'marginal'|'condicional'>('marginal'),[model,setModel]=useState<'oculto'|'sesgado'>('oculto');
  const x:Row=[1,1,0];
  const f=(r:Row)=>{if(model==='sesgado')return r[0];const p=r[0]===r[1]?q:1-q;return p*r[0]+(1-p)*r[2]};
  const value=(mask:number)=>{
    const pool=mode==='condicional'?observed.filter(r=>r.every((v,j)=>!bit(mask,j)||v===x[j])):observed;
    return pool.reduce((s,r)=>{const z=r.map((v,j)=>bit(mask,j)?x[j]:v) as Row;return s+f(z)},0)/pool.length;
  };
  const phi=[0,1,2].map(j=>{let s=0;for(let mask=0;mask<8;mask++){if(bit(mask,j))continue;let n=0;for(let k=0;k<3;k++)if(bit(mask,k))n++;s+=weight(n)*(value(mask|(1<<j))-value(mask))}return s});
  const coupled=f([1,1,0])-f([0,0,0]);
  return <Widget locale="en" layout="bottom" hint="The detector is an explicit model: it returns q for coherent pairs and 1-q otherwise. Compare the games without assuming that either always reveals the sensitive variable."
    onReset={()=>{setQ(.9);setMode('marginal');setModel('oculto')}}
    controls={<><Slider label="Detector separation q" value={q} min={.5} max={1} step={.05} onChange={setQ}/><Segmented label="Game" value={mode} onChange={setMode} options={[{value:'marginal',label:"Marginal"},{value:'condicional',label:"Conditional"}]}/><Segmented label="Model" value={model} onChange={setModel} options={[{value:'oculto',label:"Scaffolding"},{value:'sesgado',label:"Sensitive"}]}/></>}
    readouts={<><Readout label="Factual prediction" value={num(f(x),3)}/><Readout label="Joint group/proxy change" value={num(coupled,3)}/><Readout label="Sum of attributions" value={num(phi.reduce((a,b)=>a+b,0),3)}/></>}>
    <BarChart data={[{label:"Group",value:phi[0]},{label:"Proxy",value:phi[1]},{label:"Neutral",value:phi[2]}]}/>
  </Widget>;
}
