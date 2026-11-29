import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
/** Punto fijo exacto de FedAvg en dos pérdidas cuadráticas escalares. */
export default function FedDrift(){
 const [steps,setSteps]=useState('5');const T=Number(steps),eta=.2;
 const a1=1-Math.pow(1-eta, T),a2=1-Math.pow(1-4*eta,T);
 const fixed=(-a1+a2)/(a1+a2), optimum=.6;
 return <Widget locale="en" layout="bottom" hint="Each client starts with the same value; after T steps both results are averaged with equal weights." onReset={()=>setSteps('5')}
  controls={<Segmented label="Local steps per round" value={steps} onChange={setSteps} options={['1','2','5','10'].map(x=>({value:x,label:x}))}/>}
  readouts={<><Readout label="Fixed point of FedAvg" value={num(fixed,3)}/><Readout label="Optimum of mean loss" value={num(optimum,3)}/><Readout label="Deviation" value={num(fixed-optimum,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}><div>Two clients: loss ½(w+1)² and 2(w−1)². Both weigh the same; local rate 0.2.</div><div>One step coincides with descent on the mean loss; several steps alter the effective weighting of curvatures in this example.</div></div>
 </Widget>;
}
