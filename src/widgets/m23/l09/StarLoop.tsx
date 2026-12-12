import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Segmented, LineChart, Readout, pct, num } from '@/widgets/kit';

const rates=[[.9,.7,.4],[.6,.5,.2],[.05,.25,.45]];
const weights=[.5,.3,.2];
const teacher=[[.6,.3,.1],[.3,.4,.3],[.1,.3,.6]];
type Row={policy:number[];success:number[];entropy:number};
/** Dinámica determinista de mezcla de estrategias con filtrado y rescate hipotético. */
export default function StarLoop({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [round,setRound]=useState(4),[rational,setRational]=useState(false),[balanced,setBalanced]=useState(false),[shown,setShown]=useState('all');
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
  return <Widget locale={locale} layout="bottom" hint={en ? "Step through iterations; enable rationalization and balancing to compare model dynamics." : "Recorre las iteraciones; activa racionalización y equilibrado para comparar la dinámica del modelo."} onReset={()=>{setRound(4);setRational(false);setBalanced(false);setShown('all');}}
    controls={<><Slider label={en ? "Iteration" : "Iteración"} value={round} min={0} max={10} step={1} onChange={setRound}/><Toggle label={en ? "Hypothetical rationalization" : "Racionalización hipotética"} checked={rational} onChange={setRational}/><Toggle label={en ? "Balance by difficulty" : "Equilibrar por dificultad"} checked={balanced} onChange={setBalanced}/><Segmented label={en ? "Show difficulty" : "Mostrar dificultad"} value={shown} onChange={setShown} options={[{value:'all',label:en?'All':'Todas'},{value:'0',label:en?'Easy':'Fácil'},{value:'1',label:en?'Medium':'Media'},{value:'2',label:en?'Hard':'Difícil'}]}/></>}
    readouts={<><Readout label={en ? "Accuracy on easy problems" : "Acierto en fáciles"} value={pct(current.success[0])}/><Readout label={en ? "Accuracy on hard problems" : "Acierto en difíciles"} value={pct(current.success[2])}/><Readout label={en ? "Policy entropy" : "Entropía de la política"} value={num(current.entropy,3)}/></>}>
    <LineChart series={[(en ? 'Easy' : 'Fácil'),(en ? 'Medium' : 'Media'),(en ? 'Hard' : 'Difícil')].map((name,i)=>({name,points:history.map((v,t): [number, number]=>[t,v.success[i]]),color:`var(--viz-${i+1})`})).filter((_,i)=>shown==='all'||Number(shown)===i)} x={{label:(en ? 'Iteration' : 'Iteración'),domain:[0,10]}} y={{label:(en ? 'Success probability' : 'Probabilidad de acierto'),domain:[0,1]}} marker={round} height={260}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Expectation model, not real training: eight attempts per problem; hypothetical rescue adds a chain in 60% of unsolved cases." : "Modelo de expectativas, no entrenamiento real: ocho intentos por problema; el rescate hipotético añade una cadena en el 60 % de los casos no resueltos."}</p>
  </Widget>;
}
