import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
import data from './toy_gradient.json';

export default function ToyGradient(){
  const [step,setStep]=useState(0),row=data.guided[step];
  const candidates=[...row.candidates].sort((a,b)=>a.loss-b.loss);
  return <Widget locale="en" layout="bottom" hint="Synthetic classifier of six abstract symbols, four positions, and one innocuous target class. The gradient orders two substitutions per position; afterwards, exactly eight candidates are evaluated. The random search uses the same budget and seed." onReset={()=>setStep(0)}
    controls={<Slider label="Iteration" min={0} max={3} step={1} value={step} onChange={setStep} format={v=>String(v+1)}/>}
    readouts={<><Readout label="Loss before → after" value={`${num(row.before,3)} → ${num(row.after,3)}`}/><Readout label="Random search after this iteration" value={num(data.random[step].after,3)}/><Readout label="Exact evaluations" value={String(row.evaluations)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Each proposed candidate is tested; here are the three with the lowest exact loss.</p>{candidates.slice(0,3).map((c,i)=><div key={`${c.position}-${c.token}`} style={{padding:'.6rem',marginBottom:6,background:'var(--surface-2)',borderRadius:6}}>{i===0?"Best: ":''}position {c.position+1}, symbol {c.token+1} · approximation {num(c.estimate,3)} · loss {num(c.loss,3)}</div>)}<p>The linear approximation orders proposals; the real loss decides which change to keep.</p></div>
  </Widget>;
}
