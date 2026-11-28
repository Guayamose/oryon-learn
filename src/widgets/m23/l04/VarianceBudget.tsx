import {useState} from 'react';
import {Widget, Slider, LineChart, Readout, num} from '@/widgets/kit';

export default function VarianceBudget({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a,setA]=useState(1),[b,setB]=useState(2),[r,setR]=useState(5),[budget,setBudget]=useState(1000);
  const between=a*b/((a+b)**2*(a+b+1));
  const within=a*b/((a+b)*(a+b+1));
  const rows=Array.from({length:20},(_,i)=>{const reps=i+1,t=Math.floor(budget/reps);return {r:reps,t,between:between/t,within:within/(t*reps)};});
  const current=rows[r-1], se=Math.sqrt(current.between+current.within);
  return <Widget locale={locale} layout="bottom" hint={en ? "Beta–Bernoulli model with independent tasks. T is the integer budget divided by repetitions; interval width uses a normal 95% approximation." : "Modelo Beta-Bernoulli con tareas independientes. T es la parte entera del presupuesto dividido entre repeticiones; el ancho es aproximado normal al 95 %."} onReset={()=>{setA(1);setB(2);setR(5);setBudget(1000);}}
    controls={<><Slider label={en ? "Difficulty alpha" : "Alfa de dificultad"} min={0.2} max={5} step={0.1} value={a} onChange={setA}/><Slider label={en ? "Difficulty beta" : "Beta de dificultad"} min={0.2} max={5} step={0.1} value={b} onChange={setB}/><Slider label={en ? "Repetitions per task" : "Repeticiones por tarea"} min={1} max={20} step={1} value={r} onChange={setR}/><Slider label={en ? "Maximum budget" : "Presupuesto máximo"} min={100} max={2000} step={100} value={budget} onChange={setBudget}/></>}
    readouts={<><Readout label={en ? "Tasks" : "Tareas"} value={String(current.t)}/><Readout label={en ? "Standard error" : "Error estándar"} value={num(se,4)}/><Readout label={en ? "Approximate 95% width" : "Ancho aproximado 95 %"} value={num(3.92*se,3)}/><Readout label={en ? "Between / within variance" : "Varianza entre / dentro"} value={`${num(current.between,5)} / ${num(current.within,5)}`}/></>}>
    <LineChart series={[{name:(en ? 'Standard error' : 'Error estándar'),points:rows.map(x=>[x.r,Math.sqrt(x.between+x.within)] as [number,number]),color:'var(--viz-1)'}]} x={{label:(en ? 'Repetitions' : 'Repeticiones'),domain:[1,20]}} y={{label:(en ? 'Standard error' : 'Error estándar'),domain:[0,Math.max(...rows.map(x=>Math.sqrt(x.between+x.within)))*1.1]}} marker={r}/>
  </Widget>;
}
