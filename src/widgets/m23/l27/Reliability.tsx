import {useState} from 'react';
import {Widget,Segmented,Readout,LineChart,num} from '@/widgets/kit';
import {reliabilityData} from './reliabilityData';

type Agent='react'|'una_llamada';
const choose=(n:number,k:number)=>{
 if(k<0||k>n)return 0;
 let v=1;for(let i=1;i<=k;i++)v=v*(n-i+1)/i;return v;
};
/** Estimadores con cinco intentos reales, más un modelo teórico separado. */
export default function Reliability({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [mode,setMode]=useState<'real'|'teoria'>('real'),[agent,setAgent]=useState<Agent>('react'),[k,setK]=useState('4');
 const n=Number(k),counts=reliabilityData[agent].map(r=>r.successes),ps=[.9,.9,.5,.5];
 const mean=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;
 const at=(j:number)=>mode==='real'?mean(counts.map(c=>1-choose(5-c,j)/choose(5,j))):mean(ps.map(p=>1-(1-p)**j));
 const all=(j:number)=>mode==='real'?mean(counts.map(c=>choose(c,j)/choose(5,j))):mean(ps.map(p=>p**j));
 const ks=mode==='real'?[1,2,3,4,5]:[1,2,3,4,5,6,7,8];
 return <Widget locale={locale} layout="bottom" hint={en ? "Choose agent and number of attempts; real curves use five repetitions for each of 40 tasks." : "Elige agente y número de intentos; las curvas reales usan cinco repeticiones por cada una de 40 tareas."} onReset={()=>{setMode('real');setAgent('react');setK('4');}}
 controls={<><Segmented label={en ? "Data" : "Datos"} value={mode} onChange={v=>{setMode(v as 'real'|'teoria');setK('4');}} options={[{value:'real',label:(en ? 'Measured' : 'Medidos')},{value:'teoria',label:(en ? 'Theoretical model' : 'Modelo teórico')}]}/>{mode==='real'&&<Segmented label={en ? "Agent" : "Agente"} value={agent} onChange={v=>setAgent(v as Agent)} options={[{value:'react',label:'ReAct'},{value:'una_llamada',label:(en ? 'One call' : 'Una llamada')}]}/>}<Segmented label={en ? "Attempts k" : "Intentos k"} value={k} onChange={setK} options={(mode==='real'?['1','2','3','4','5']:['1','2','4','8']).map(v=>({value:v,label:v}))}/></>}
 readouts={<><Readout label="pass@k" value={`${num(100*at(n),2)} %`}/><Readout label="pass^k" value={`${num(100*all(n),2)} %`}/><Readout label="pass@1" value={`${num(100*at(1),2)} %`}/></>}>
 <LineChart series={[{name:(en ? 'At least one success' : 'Al menos un acierto'),points:ks.map(j=>[j,at(j)])},{name:(en ? 'All attempts' : 'Todos los intentos'),points:ks.map(j=>[j,all(j)])}]} x={{label:'Intentos k',domain:[1,mode==='real'?5:8]}} y={{label:(en ? 'Proportion per task' : 'Proporción por tarea'),domain:[0,mode==='real'?.3:1]}} height={240}/>
 <div style={{padding:'0 1rem 1rem',color:'var(--ink)'}}>{mode==='real'?<p>{en ? "Qwen2.5-0.5B GGUF on CPU, 40 tasks and five attempts per adapter. For each task with c successes out of five, curves average 1 − C(5 − c, k)/C(5, k) and C(c, k)/C(5, k). We do not extrapolate k beyond five. These are similar toy tasks; infrastructure errors are recorded separately." : "Qwen2.5-0.5B GGUF en CPU, 40 tareas y cinco intentos por adaptador. Para cada tarea con c aciertos de cinco, las curvas promedian 1 − C(5 − c, k)/C(5, k) y C(c, k)/C(5, k). No extrapolamos k mayor que cinco. Son tareas de juguete parecidas entre sí y los errores de infraestructura se registran por separado."}</p>:<p>{en ? "Hypothetical model with per-task rates 0.9, 0.9, 0.5, and 0.5 and independent attempts. It permits k = 8 exploration but is not a benchmark measurement." : "Modelo hipotético con tasas por tarea 0.9, 0.9, 0.5 y 0.5 e intentos independientes. Permite explorar k = 8, pero no es una medición del banco."}</p>}</div>
 </Widget>;
}
