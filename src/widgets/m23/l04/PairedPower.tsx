import {useState} from 'react';
import {Widget, Slider, LineChart, Readout, num, rng} from '@/widgets/kit';

export default function PairedPower(){
  const [delta,setDelta]=useState(.05),[rho,setRho]=useState(.6),[tasks,setTasks]=useState(200),[reps,setReps]=useState(3);
  const taskSd=.22, runSd=.25;
  const paired=Math.sqrt((2*taskSd**2*(1-rho)+2*runSd**2/reps)/tasks);
  const unpaired=Math.sqrt((2*taskSd**2+2*runSd**2/reps)/tasks);
  const pdf=(x:number,s:number)=>Math.exp(-.5*((x-delta)/s)**2)/(s*Math.sqrt(2*Math.PI));
  const xs=Array.from({length:121},(_,i)=>-.3+i*.005);
  const series=[{name:'Pareado',points:xs.map(x=>[x,pdf(x,paired)] as [number,number]),color:'var(--viz-1)'},{name:'No pareado',points:xs.map(x=>[x,pdf(x,unpaired)] as [number,number]),color:'var(--viz-2)'}];
  const rand=rng(123456789).uniform;
  let pairWins=0, independentWins=0;
  for(let i=0;i<5000;i++){const z=Math.sqrt(-2*Math.log(Math.max(rand(),1e-12)))*Math.cos(2*Math.PI*rand());pairWins+=Math.abs(delta+paired*z)>1.96*paired?1:0;independentWins+=Math.abs(delta+unpaired*z)>1.96*unpaired?1:0;}
  return <Widget layout="bottom" hint="Modelo normal sintético con desviaciones fijadas y varianzas conocidas. Potencia simulada en 5000 pruebas bilaterales; no supone datos Bernoulli." onReset={()=>{setDelta(.05);setRho(.6);setTasks(200);setReps(3);}}
    controls={<><Slider label="Diferencia real" min={0} max={.15} step={.01} value={delta} onChange={setDelta}/><Slider label="Correlación por tarea" min={0} max={.9} step={.05} value={rho} onChange={setRho}/><Slider label="Tareas por sistema" min={25} max={1000} step={25} value={tasks} onChange={setTasks}/><Slider label="Repeticiones" min={1} max={10} step={1} value={reps} onChange={setReps}/></>}
    readouts={<><Readout label="Potencia pareada" value={num(pairWins/5000,3)}/><Readout label="Potencia no pareada" value={num(independentWins/5000,3)}/><Readout label="Error estándar pareado / no pareado" value={`${num(paired,3)} / ${num(unpaired,3)}`}/></>}>
    <LineChart series={series} x={{label:'Diferencia estimada',domain:[-.3,.3]}} y={{label:'Densidad',domain:[0,Math.max(pdf(delta,paired),pdf(delta,unpaired))*1.1]}} marker={delta}/>
  </Widget>;
}
