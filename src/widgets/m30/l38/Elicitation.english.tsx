import {useState} from 'react';
import {Widget,Slider,LineChart,Readout,num} from '@/widgets/kit';

export default function Elicitation(){
  const [effort,setEffort]=useState(2),[threshold,setThreshold]=useState(.7);
  const score=(x:number)=>.9*(1-Math.exp(-x/3));
  const points=Array.from({length:101},(_,i)=>[i/10,score(i/10)] as [number,number]);
  return <Widget locale="en" layout="bottom" hint="Hypothetical curve to illustrate an elicitation gap, not a measurement of capability or a forecast about a model." onReset={()=>{setEffort(2);setThreshold(.7);}}
    controls={<><Slider label="Evaluation effort" min={0} max={10} step={.1} value={effort} onChange={setEffort}/><Slider label="Review threshold" min={.1} max={.9} step={.05} value={threshold} onChange={setThreshold}/></>}
    readouts={<><Readout label="Observed score" value={num(score(effort),2)}/><Readout label="At maximum displayed effort" value={num(score(10),2)}/><Readout label="Threshold exceeded" value={score(effort)>=threshold?"Yes":"No"}/></>}>
    <LineChart series={[{name:"Hypothetical observed capability",points,color:'var(--viz-1)'},{name:"Threshold",points:[[0,threshold],[10,threshold]],color:'var(--viz-2)',dashed:true}]} x={{label:"Effort (hypothetical units)",domain:[0,10]}} y={{label:"Score",domain:[0,1]}} marker={effort}/>
  </Widget>;
}
