import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart,num} from '@/widgets/kit';
const q=[1,0,-1,-1,-1];
function softmax(logits:number[]){const m=Math.max(...logits),e=logits.map(v=>Math.exp(v-m)),z=e.reduce((a,b)=>a+b,0);return e.map(v=>v/z)}
function simulate(sims:number,capacity:number){let logits=[-2,0,1,0,0].map(x=>Math.max(-capacity,Math.min(capacity,x)));const rows=[];
 for(let iteration=0;iteration<=30;iteration++){
  const p=softmax(logits),n=Array(5).fill(0),w=Array(5).fill(0);
  for(let i=0;i<sims;i++){let best=0,score=-Infinity;for(let a=0;a<5;a++){const value=n[a]?w[a]/n[a]:0;const u=1.5*p[a]*Math.sqrt(1+i)/(1+n[a]);if(value+u>score){score=value+u;best=a}}n[best]++;w[best]+=q[best]}
  const expert=n.map(x=>x/sims),dot=(x:number[])=>x.reduce((s,v,i)=>s+v*q[i],0);
  rows.push({iteration,apprentice:dot(p),expert:dot(expert),optimal:p[0]});
  logits=logits.map((x,i)=>Math.max(-capacity,Math.min(capacity,x+.6*(expert[i]-p[i]))));
 }
 return rows;
}
export default function ExpertLoop(){const [sims,setSims]=useState(30),[capacity,setCapacity]=useState(3);const rows=useMemo(()=>simulate(sims,capacity),[sims,capacity]);const last=rows[rows.length-1];
 return <Widget hint="Modelo de una sola posición: la capacidad limita la magnitud de los logits; la fuerza es valor minimax esperado."
 onReset={()=>{setSims(30);setCapacity(3)}} controls={<><Slider label="Simulaciones del experto" value={sims} min={2} max={200} step={2} onChange={setSims}/><Slider label="Límite de logits" value={capacity} min={.5} max={5} step={.5} onChange={setCapacity}/></>}
 readouts={<><Readout label="Aprendiz al final" value={num(last.apprentice,3)}/><Readout label="Experto al final" value={num(last.expert,3)}/><Readout label="Óptimo exacto" value="1"/></>}>
 <LineChart series={[{name:'Aprendiz',points:rows.map(r=>[r.iteration,r.apprentice] as [number,number]),color:'var(--viz-1)'},{name:'Experto con búsqueda',points:rows.map(r=>[r.iteration,r.expert] as [number,number]),color:'var(--viz-2)'}]} x={{label:'iteración',domain:[0,30]}} y={{label:'valor esperado',domain:[-1,1]}} height={280}/></Widget>;
}
