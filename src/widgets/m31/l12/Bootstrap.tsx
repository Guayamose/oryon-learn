import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, rng } from '@/widgets/kit';

/** Remuestreo cruzado de diferencias sintéticas con factores de semilla e ítem. */
export default function Bootstrap(){
 const [seedScale,setSeedScale]=useState(.02),[itemScale,setItemScale]=useState(.04),[draws,setDraws]=useState(200);
 const results=useMemo(()=>{
  const gen=rng(1729);const seeds=Array.from({length:10},()=>gen.normal(0,seedScale));const items=Array.from({length:80},()=>gen.normal(0,itemScale));
  const avg=(v:number[])=>v.reduce((a,b)=>a+b,0)/v.length;const baseSeed=avg(seeds),baseItem=avg(items);const onlySeed:number[]=[],onlyItem:number[]=[],both:number[]=[];
  for(let k=0;k<draws;k++){const s=avg(Array.from({length:10},()=>seeds[gen.int(0,9)]));const q=avg(Array.from({length:80},()=>items[gen.int(0,79)]));onlySeed.push(.02+s+baseItem);onlyItem.push(.02+baseSeed+q);both.push(.02+s+q)}
  const interval=(v:number[])=>{const a=[...v].sort((x,y)=>x-y);return `${a[Math.floor(.025*(a.length-1))].toFixed(3)} a ${a[Math.floor(.975*(a.length-1))].toFixed(3)}`};
  const low=Math.min(...both),high=Math.max(...both),range=high-low||1;
  const bins=Array.from({length:20},()=>0);
  both.forEach(v=>bins[Math.min(19,Math.floor((v-low)/range*20))]++);
  return {onlySeed,onlyItem,both,interval,bins,low,high};
 },[seedScale,itemScale,draws]);
 return <Widget layout="bottom" controls={<><Slider label="Desviación entre semillas" value={seedScale} min={0} max={.06} step={.005} onChange={setSeedScale}/><Slider label="Desviación entre ítems" value={itemScale} min={0} max={.1} step={.01} onChange={setItemScale}/><Slider label="Remuestras construidas" value={draws} min={50} max={500} step={50} onChange={setDraws}/></>} readouts={<><Readout label="Solo semillas, IC" value={results.interval(results.onlySeed)}/><Readout label="Solo ítems, IC" value={results.interval(results.onlyItem)}/><Readout label="Ambos niveles, IC" value={results.interval(results.both)}/></>} onReset={()=>{setSeedScale(.02);setItemScale(.04);setDraws(200)}} hint="Modelo aditivo sintético: diferencia = 0.02 + efecto de semilla + efecto de ítem; observa cómo se construye la distribución al aumentar remuestras.">
 <div role="img" aria-label="Histograma de la diferencia al remuestrear ambos niveles" style={{height:180,display:'flex',alignItems:'end',gap:2,borderBottom:'1px solid var(--line-strong)'}}>{results.bins.map((v,i)=><div key={i} style={{flex:'1 1 0',minWidth:0,height:`${100*v/Math.max(1,...results.bins)}%`,background:'var(--viz-1)'}}/>)}</div><div style={{display:'flex',justifyContent:'space-between',fontSize:12,color:'var(--ink-2)'}}><span>{results.low.toFixed(3)}</span><span>Diferencia B−A</span><span>{results.high.toFixed(3)}</span></div><p>Se remuestrean semillas emparejadas y después los mismos ítems para todas las semillas; el test es compartido. Los intervalos de un solo nivel fijan el otro.</p></Widget>;
}
