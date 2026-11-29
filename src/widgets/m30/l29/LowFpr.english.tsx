import {useState} from 'react';
import {Widget,Slider,Readout} from '@/widgets/kit';
/** Puntuaciones sintéticas explícitas; no se consulta ningún modelo real. */
export default function LowFpr(){
 const [t,setT]=useState(.999);const negatives=Array.from({length:2000},(_,i)=>(i+.5)/2000);
 const positives=[...Array.from({length:1900},(_,i)=>(i+.5)/1900),...Array(100).fill(1.01)];
 const fp=negatives.filter(x=>x>=t).length,tp=positives.filter(x=>x>=t).length;
 return <Widget locale="en" layout="bottom" hint="Threshold chosen on an artificial example; in an audit it must be set using separate calibration data." onReset={()=>setT(.999)}
  controls={<Slider label="Score threshold" value={t} min={.95} max={1.05} step={.001} onChange={setT} format={v=>v.toFixed(3)}/>}
  readouts={<><Readout label="False positives" value={`${fp} / 2000 · ${(100*fp/2000).toFixed(2)} %`}/><Readout label="True positives" value={`${tp} / 2000 · ${(100*tp/2000).toFixed(2)} %`}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}>
   <div>Toy scores: 2000 non-members uniformly spaced between 0 and 1; 1900 members with the same pattern and 100 with score 1.01.</div>
   <div>Membership is predicted if the score is at least the threshold. Each false positive changes the FPR by 0.05 percentage points.</div>
   <div>These rates are exact counts of the toy, not results of an attack on a model nor confidence intervals.</div>
  </div>
 </Widget>;
}
