import { useState } from 'react';
import { Widget, Slider, BarChart, LineChart, Readout, num } from '@/widgets/kit';
import { exactVote, simulateVote } from './voteMath';

export default function VoteLab({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [correct,setCorrect]=useState(0.4), [split,setSplit]=useState(0.5), [n,setN]=useState(5);
  const probs=[correct,(1-correct)*split,(1-correct)*(1-split)];
  const points=Array.from({length:31},(_,i)=>[i+1,exactVote(i+1,probs)] as [number,number]);
  const simulation=simulateVote(n,probs);
  return <Widget locale={locale} layout="bottom" hint={en ? "The remaining mass is split between two wrong answers. Ties are broken at random; the simulation uses 5,000 repetitions with a fixed seed." : "La masa restante se reparte entre dos respuestas incorrectas. El empate se resuelve al azar; la simulación usa 5000 repeticiones con semilla fija."} onReset={()=>{setCorrect(0.4);setSplit(0.5);setN(5);}}
    controls={<><Slider label={en ? "Correct probability" : "Probabilidad correcta"} value={correct} min={0.05} max={0.9} step={0.01} onChange={setCorrect} /><Slider label={en ? "Share of remainder for B" : "Parte del resto para B"} value={split} min={0} max={1} step={0.05} onChange={setSplit} /><Slider label={en ? "Number of samples" : "Número de muestras"} value={n} min={1} max={31} step={1} onChange={setN} /></>}
    readouts={<><Readout label={en ? "Exact" : "Exacta"} value={num(points[n-1][1],3)} /><Readout label={en ? "Simulation" : "Simulación"} value={num(simulation,3)} /><Readout label={en ? "Mode" : "Moda"} value={correct>Math.max(probs[1],probs[2])?(en ? 'Correct' : 'Correcta'):correct<Math.max(probs[1],probs[2])?(en ? 'Incorrect' : 'Incorrecta'):(en ? 'Tie' : 'Empate')} /></>}>
    <BarChart data={[{label:(en ? 'Correct' : 'Correcta'),value:probs[0]},{label:'B',value:probs[1]},{label:'C',value:probs[2]}]} y={{domain:[0,1]}} />
    <LineChart series={[{name:(en ? 'Exact probability' : 'Probabilidad exacta'),points,color:'var(--viz-1)'}]} x={{label:'N',domain:[1,31]}} y={{label:(en ? 'Success probability' : 'Probabilidad de acierto'),domain:[0,1]}} marker={n} />
  </Widget>;
}
