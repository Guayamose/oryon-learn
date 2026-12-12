import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, LineChart, Readout, pct, num } from '@/widgets/kit';

/** Probabilidad exacta de un grupo Bernoulli no constante para una mezcla de dificultades. */
export default function ZeroVarianceGroups({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [g,setG]=useState(8),[skill,setSkill]=useState(0),[filter,setFilter]=useState(false);
  const data=useMemo(()=>{
    const problems=Array.from({length:99},(_,i)=>(i+1)/100).map(p=>1/(1+Math.exp(-(Math.log(p/(1-p))+skill))));
    const chosen=problems.filter(p=>!filter || (p>=.1 && p<=.9));
    const useful=(p:number)=>1-p**g-(1-p)**g;
    const rate=chosen.reduce((a,p)=>a+useful(p),0)/chosen.length;
    return {rate,retained:chosen.length/problems.length,curve:problems.map((p):[number,number]=>[p,useful(p)])};
  },[g,skill,filter]);
  return <Widget locale={locale} hint={en?'Change group size and skill. The filter retains only problems with rates between 0.1 and 0.9.':'Cambia el grupo y la habilidad. El filtro retiene solo problemas con tasa entre 0.1 y 0.9.'} onReset={()=>{setG(8);setSkill(0);setFilter(false);}}
    controls={<><Slider label={en?'Group size':'Tamaño de grupo'} value={g} min={2} max={16} step={1} onChange={setG}/><Slider label={en?'Skill change in logit':'Cambio de habilidad en logit'} value={skill} min={-3} max={3} step={.1} onChange={setSkill}/><Toggle label={en?'Filter by known difficulty':'Filtrar por dificultad conocida'} checked={filter} onChange={setFilter}/></>}
    readouts={<><Readout label={en?'Groups with signal':'Grupos con señal'} value={pct(data.rate)}/><Readout label={en?'Problems retained':'Problemas retenidos'} value={pct(data.retained)}/><Readout label={en?'Expected answers per useful group':'Respuestas esperadas por grupo útil'} value={num(g/data.rate,1)}/></>}>
    <LineChart series={[{name:en?'Probability of signal':'Probabilidad de señal',points:data.curve,color:'var(--viz-1)'}]} x={{label:en?'Success probability':'Probabilidad de acierto',domain:[0,1]}} y={{label:en?'Probability of useful group':'Probabilidad de grupo útil',domain:[0,1]}} height={240}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en?'Exact expectation with 99 hypothetical rates and independence within each group. The filter knows the true rate and is an oracle.':'Esperanza exacta con 99 tasas hipotéticas e independencia dentro del grupo. El filtro conoce la tasa verdadera y es un oráculo.'}</p>
  </Widget>;
}
