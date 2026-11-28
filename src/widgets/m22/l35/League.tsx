import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
type Mode='actual'|'historia'|'psro';
const names=['Piedra','Papel','Tijera'];
function experiment(mode:Mode,rounds:number,bias:number){
 const A=[[0,-bias,1],[bias,0,-1],[-1,1,0]],pay=(p:number[])=>A.map(row=>row.reduce((sum,x,i)=>sum+x*p[i],0));
 let current=0,history=[1,0,0],population=[0],mixture=[1,0,0];const trace=[0];
 for(let t=1;t<=rounds;t++){
  const opponent=mode==='actual'?[0,1,2].map(i=>Number(i===current)):mode==='historia'?history.map(n=>n/history.reduce((a,b)=>a+b,0)):mixture;
  const v=pay(opponent);current=v.indexOf(Math.max(...v));trace.push(current);history[current]++;
  if(mode==='psro'){
   if(!population.includes(current))population.push(current);
   if(population.length===1)mixture=[0,1,2].map(i=>Number(i===population[0]));
   else if(population.length===2){const [a,b]=population;const winner=A[a][b]>0?a:b;mixture=[0,1,2].map(i=>Number(i===winner));}
   else mixture=[1/(2+bias),1/(2+bias),bias/(2+bias)];
  }
 }
 const distribution=mode==='actual'?[0,1,2].map(i=>Number(i===current)):mode==='historia'?history.map(n=>n/history.reduce((a,b)=>a+b,0)):mixture;
 return {distribution,gap:2*Math.max(...pay(distribution)),trace,population:mode==='psro'?population:[0,1,2].filter(i=>history[i]>0)};
}
export default function League({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
 const labels = en ? ['Rock','Paper','Scissors'] : names;
 const [mode,setMode]=useState<Mode>('actual'),[rounds,setRounds]=useState(8),[bias,setBias]=useState(1);const result=useMemo(()=>experiment(mode,rounds,bias),[mode,rounds,bias]);
 return <Widget hint={en ? "Each best response is exact in this small game. PSRO solves the restricted population before adding a response." : "Cada respuesta óptima es exacta en este pequeño juego. PSRO resuelve la población restringida antes de añadir una respuesta."} onReset={()=>{setMode('actual');setRounds(8);setBias(1)}} controls={<><Segmented label={en ? "Matchmaking" : "Emparejamiento"} value={mode} onChange={setMode} options={[{value:'actual',label:(en ? "Current" : 'Actual')},{value:'historia',label:(en ? "Historical" : 'Históricos')},{value:'psro',label:'PSRO'}]} /><Slider label={en ? "Rounds" : "Rondas"} value={rounds} min={1} max={100} step={1} onChange={setRounds} /><Slider label={en ? "Rock-paper payoff" : "Pago piedra-papel"} value={bias} min={.2} max={2} step={.1} onChange={setBias} /></>} readouts={<><Readout label={en ? "Rock / paper / scissors mixture" : "Mezcla piedra / papel / tijera"} value={result.distribution.map(x=>num(x,2)).join(' / ')} /><Readout label={en ? "NashConv against all actions" : "NashConv frente a todas las acciones"} value={num(result.gap,3)} /><Readout label={en ? "Actions in population" : "Acciones en la población"} value={`${result.population.length} / 3`} /></>}>
 <div style={{display:'flex',flexWrap:'wrap',gap:'.35rem',padding:'1rem'}}>{result.trace.slice(-18).map((a,i)=><span key={i} style={{border:'1px solid var(--line)',background:'var(--surface-3)',padding:'.25rem .45rem',borderRadius:'var(--r-sm)',fontSize:'var(--text-xs)'}}>{labels[a]}</span>)}</div>
 <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? 'Population: ' : 'Población: '}{result.population.map(i=>labels[i]).join(', ')}. {en ? 'The last 18 responses are shown. In this symmetric zero-sum game, NashConv of the symmetric mixture is twice its best-response gain.' : 'Se muestran las últimas 18 respuestas. En este juego simétrico de suma cero, NashConv de la mezcla simétrica es el doble de la ganancia de su mejor respuesta.'}</p>
 </Widget>;
}
