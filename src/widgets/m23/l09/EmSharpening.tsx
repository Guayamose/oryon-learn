import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, LineChart, Readout, num } from '@/widgets/kit';

const initial=[.5,.3,.2];
const rates={a:[.9,.5,.1],b:[.1,.5,.9]};
/** Paso E exacto sobre estrategias latentes, seguido de M sin restricciones. */
export default function EmSharpening({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [task,setTask]=useState<'a'|'b'>('a'),[rounds,setRounds]=useState(3);
  const weights=useMemo(()=>{
    let p=[...initial];
    for(let n=0;n<rounds;n++){
      const mass=p.map((x,i)=>x*rates[task][i]);const z=mass.reduce((a,b)=>a+b,0);
      p=mass.map(x=>x/z);
    }
    return p;
  },[task,rounds]);
  const entropy=-weights.reduce((sum,p)=>p?sum+p*Math.log(p):sum,0);
  const other=task==='a'?'b':'a';
  const expected=(t:'a'|'b')=>weights.reduce((v,p,i)=>v+p*rates[t][i],0);
  return <Widget locale={locale} hint={en ? "Iterate filtering and change tasks: a strategy useful in another distribution may lose mass." : "Itera el filtrado y cambia de tarea: observa que una estrategia útil en otra distribución puede perder masa."} onReset={()=>{setTask('a');setRounds(3);}}
    controls={<><Segmented label={en ? "Self-training task" : "Tarea de autoentrenamiento"} value={task} onChange={setTask} options={[{value:'a',label:'A'},{value:'b',label:'B'}]}/><Slider label={en ? "Ideal iterations" : "Iteraciones ideales"} value={rounds} min={0} max={20} step={1} onChange={setRounds}/></>}
    readouts={<><Readout label={en ? "Entropy in nats" : "Entropía en nats"} value={num(entropy,3)}/><Readout label={en ? "Expected accuracy on current task" : "Acierto esperado en tarea actual"} value={num(expected(task),3)}/><Readout label={en ? "Expected accuracy on the other task" : "Acierto esperado en la otra tarea"} value={num(expected(other),3)}/></>}>
    <LineChart series={[{name:(en ? 'Initial' : 'Inicial'),points:initial.map((p,i)=>[i+1,p]),color:'var(--viz-1)'},{name:(en ? 'After' : 'Después'),points:weights.map((p,i)=>[i+1,p]),color:'var(--viz-2)',dashed:true}]} x={{label:(en ? 'Strategy' : 'Estrategia'),domain:[1,3],ticks:3}} y={{label:(en ? 'Probability' : 'Probabilidad'),domain:[0,1]}} height={250}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Hypothetical model: success rates A=(0.9, 0.5, 0.1), B=(0.1, 0.5, 0.9). The M-step represents the posterior exactly." : "Modelo hipotético: eficacias A=(0.9, 0.5, 0.1), B=(0.1, 0.5, 0.9). El paso M representa exactamente la posterior."}</p>
  </Widget>;
}
