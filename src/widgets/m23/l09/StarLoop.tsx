import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, LineChart, Readout, pct, num } from '@/widgets/kit';

const rates=[[.9,.7,.4],[.6,.5,.2],[.05,.25,.45]];
const weights=[.5,.3,.2];
const teacher=[[.6,.3,.1],[.3,.4,.3],[.1,.3,.6]];
type Row={policy:number[];success:number[];entropy:number};
/** Dinámica determinista de mezcla de estrategias con filtrado y rescate hipotético. */
export default function StarLoop(){
  const [round,setRound]=useState(4),[rational,setRational]=useState(false),[balanced,setBalanced]=useState(false);
  const history=useMemo(()=>{
    let p=[1/3,1/3,1/3]; const rows:Row[]=[];
    for(let t=0;t<=10;t++){
      const success=rates.map(row=>row.reduce((a,v,i)=>a+v*p[i],0));
      rows.push({policy:[...p],success,entropy:-p.reduce((a,x)=>a+(x?x*Math.log(x):0),0)});
      const counts=[0,0,0];
      for(let task=0;task<3;task++){
        const good=p.map((v,j)=>8*v*rates[task][j]);
        const rescue=rational ? .6*(1-success[task])**8 : 0;
        const group=good.map((v,j)=>v+rescue*teacher[task][j]);
        const z=group.reduce((a,b)=>a+b,0);
        for(let j=0;j<3;j++) counts[j]+=weights[task]*(balanced&&z ? group[j]/z : group[j]);
      }
      const z=counts.reduce((a,b)=>a+b,0);p=counts.map(x=>x/z);
    }
    return rows;
  },[rational,balanced]);
  const current=history[round];
  return <Widget layout="bottom" hint="Recorre las iteraciones; activa racionalización y equilibrado para comparar la dinámica del modelo." onReset={()=>{setRound(4);setRational(false);setBalanced(false);}}
    controls={<><Slider label="Iteración" value={round} min={0} max={10} step={1} onChange={setRound}/><Toggle label="Racionalización hipotética" checked={rational} onChange={setRational}/><Toggle label="Equilibrar por dificultad" checked={balanced} onChange={setBalanced}/></>}
    readouts={<><Readout label="Acierto en fáciles" value={pct(current.success[0])}/><Readout label="Acierto en difíciles" value={pct(current.success[2])}/><Readout label="Entropía de la política" value={num(current.entropy,3)}/></>}>
    <LineChart series={['Fácil','Media','Difícil'].map((name,i)=>({name,points:history.map((v,t)=>[t,v.success[i]]),color:`var(--viz-${i+1})`}))} x={{label:'Iteración',domain:[0,10]}} y={{label:'Probabilidad de acierto',domain:[0,1]}} marker={round} height={260}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Modelo de expectativas, no entrenamiento real: ocho intentos por problema; el rescate hipotético añade una cadena en el 60 % de los casos no resueltos.</p>
  </Widget>;
}
