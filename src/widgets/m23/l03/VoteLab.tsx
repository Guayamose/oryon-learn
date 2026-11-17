import { useState } from 'react';
import { Widget, Slider, BarChart, LineChart, Readout, num } from '@/widgets/kit';
import { exactVote, simulateVote } from './voteMath';

export default function VoteLab() {
  const [correct,setCorrect]=useState(0.4), [split,setSplit]=useState(0.5), [n,setN]=useState(5);
  const probs=[correct,(1-correct)*split,(1-correct)*(1-split)];
  const points=Array.from({length:31},(_,i)=>[i+1,exactVote(i+1,probs)] as [number,number]);
  const simulation=simulateVote(n,probs);
  return <Widget layout="bottom" hint="La masa restante se reparte entre dos respuestas incorrectas. El empate se resuelve al azar; la simulación usa 5000 repeticiones con semilla fija." onReset={()=>{setCorrect(0.4);setSplit(0.5);setN(5);}}
    controls={<><Slider label="Probabilidad correcta" value={correct} min={0.05} max={0.9} step={0.01} onChange={setCorrect} /><Slider label="Parte del resto para B" value={split} min={0} max={1} step={0.05} onChange={setSplit} /><Slider label="Número de muestras" value={n} min={1} max={31} step={1} onChange={setN} /></>}
    readouts={<><Readout label="Exacta" value={num(points[n-1][1],3)} /><Readout label="Simulación" value={num(simulation,3)} /><Readout label="Moda" value={correct>Math.max(probs[1],probs[2])?'Correcta':correct<Math.max(probs[1],probs[2])?'Incorrecta':'Empate'} /></>}>
    <BarChart data={[{label:'Correcta',value:probs[0]},{label:'B',value:probs[1]},{label:'C',value:probs[2]}]} y={{domain:[0,1]}} />
    <LineChart series={[{name:'Probabilidad exacta',points,color:'var(--viz-1)'}]} x={{label:'N',domain:[1,31]}} y={{label:'Probabilidad de acierto',domain:[0,1]}} marker={n} />
  </Widget>;
}
