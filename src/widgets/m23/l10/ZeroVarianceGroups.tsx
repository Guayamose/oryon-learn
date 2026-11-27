import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, LineChart, Readout, pct, num } from '@/widgets/kit';

/** Probabilidad exacta de un grupo Bernoulli no constante para una mezcla de dificultades. */
export default function ZeroVarianceGroups(){
  const [g,setG]=useState(8),[skill,setSkill]=useState(0),[filter,setFilter]=useState(false);
  const data=useMemo(()=>{
    const problems=Array.from({length:99},(_,i)=>(i+1)/100).map(p=>1/(1+Math.exp(-(Math.log(p/(1-p))+skill))));
    const chosen=problems.filter(p=>!filter || (p>=.1 && p<=.9));
    const useful=(p:number)=>1-p**g-(1-p)**g;
    const rate=chosen.reduce((a,p)=>a+useful(p),0)/chosen.length;
    return {rate,retained:chosen.length/problems.length,curve:problems.map((p):[number,number]=>[p,useful(p)])};
  },[g,skill,filter]);
  return <Widget hint="Cambia el grupo y la habilidad. El filtro retiene solo problemas con tasa entre 0.1 y 0.9." onReset={()=>{setG(8);setSkill(0);setFilter(false);}}
    controls={<><Slider label="Tamaño de grupo" value={g} min={2} max={16} step={1} onChange={setG}/><Slider label="Cambio de habilidad en logit" value={skill} min={-3} max={3} step={.1} onChange={setSkill}/><Toggle label="Filtrar por dificultad conocida" checked={filter} onChange={setFilter}/></>}
    readouts={<><Readout label="Grupos con señal" value={pct(data.rate)}/><Readout label="Problemas retenidos" value={pct(data.retained)}/><Readout label="Respuestas esperadas por grupo útil" value={num(g/data.rate,1)}/></>}>
    <LineChart series={[{name:'Probabilidad de señal',points:data.curve,color:'var(--viz-1)'}]} x={{label:'Probabilidad de acierto',domain:[0,1]}} y={{label:'Probabilidad de grupo útil',domain:[0,1]}} height={240}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Esperanza exacta con 99 tasas hipotéticas e independencia dentro del grupo. El filtro conoce la tasa verdadera y es un oráculo.</p>
  </Widget>;
}
