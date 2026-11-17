import {useMemo,useState} from 'react';
import {Widget, Segmented, Player, useStepper, Readout, LineChart, num} from '@/widgets/kit';
type Mode='naive'|'ladder';
function experiment(mode:Mode){let state=1310;const bit=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state&0x80000000?1:-1;};const n=80,m=1000,y=Array.from({length:n+m},bit),votes=Array(n+m).fill(0),out: {public:number,private:number,accepted:number}[]=[];let best=.5,accepted=0;
 for(let t=0;t<600;t++){const proposal=Array.from({length:n+m},bit),score=proposal.slice(0,n).reduce((s,v,i)=>s+(v===y[i]?1:0),0)/n;let keep=score>.5;if(mode==='ladder'){keep=score>best+.05;if(keep)best=Math.round(score/.05)*.05;}
 if(keep){accepted++;for(let i=0;i<votes.length;i++)votes[i]+=proposal[i];}
 if((t+1)%10===0){const evals=(start:number,end:number)=>votes.slice(start,end).reduce((s,v,i)=>s+((v>=0?1:-1)===y[start+i]?1:0),0)/(end-start);out.push({public:evals(0,n),private:evals(n,n+m),accepted});}}
 return out;}
export default function Leaderboard(){const [mode,setMode]=useState<Mode>('naive'),data=useMemo(()=>experiment(mode),[mode]),stepper=useStepper(data.length,{interval:450}),r=data[stepper.step],subset=data.slice(0,stepper.step+1);
 return <Widget onReset={()=>{setMode('naive');stepper.reset();}} hint="Los envíos y etiquetas son signos seudoaleatorios reproducibles. La selección usa solo el conjunto público; el privado se calcula para evaluar el experimento. Ladder devuelve únicamente mejoras suficientemente grandes."
 controls={<><Segmented label="Mecanismo" value={mode} onChange={v=>{setMode(v);stepper.reset();}} options={[{value:'naive',label:'Puntuación directa'},{value:'ladder',label:'Ladder simplificado'}]}/><Player stepper={stepper} label={s=>`${10*(s+1)} envíos`}/></>}
 readouts={<><Readout label="Envíos retenidos" value={String(r.accepted)}/><Readout label="Precisión pública del voto" value={num(r.public,3)} emphasis/><Readout label="Precisión privada del voto" value={num(r.private,3)}/></>}>
 <LineChart height={250} series={[{name:'voto en público',color:'var(--viz-1)',points:subset.map((v,i)=>[(i+1)*10,v.public])},{name:'voto en privado',color:'var(--viz-2)',points:subset.map((v,i)=>[(i+1)*10,v.private])},{name:'azar esperado',color:'var(--viz-3)',dashed:true,points:[[10,.5],[600,.5]]}]} x={{label:'envíos',domain:[10,600]}} y={{label:'precisión',domain:[0,1]}}/>
 </Widget>;
}
