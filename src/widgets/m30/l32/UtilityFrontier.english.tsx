import {useState} from 'react';
import {Widget,Select,Readout,num,pct,r2} from '@/widgets/kit';
import data from './utility-data.json';
/** Ejecuciones reales y pequeñas de MLP sintético; no son una frontera universal. */
export default function UtilityFrontier(){
 const [s,setS]=useState('1.2');const a=data.rows.find(x=>x.sigma===Number(s)&&!x.pretrained)!,b=data.rows.find(x=>x.sigma===Number(s)&&x.pretrained)!;
 const X=(v:number)=>15+270*v/16,Y=(v:number)=>130-120*(v-.8)/.1;
 const path=(pre:boolean)=>data.rows.filter(x=>x.pretrained===pre).sort((x,y)=>x.eps-y.eps).map((v,i)=>`${i?'L':'M'} ${r2(X(v.eps))} ${r2(Y(v.accuracy))}`).join(' ');
 return <Widget locale="en" layout="bottom" hint="The public synthetic pretraining does not improve this seed; a six-point comparison does not establish a general frontier." onReset={()=>setS('1.2')}
  controls={<Select label="Noise multiplier σ" value={s} onChange={setS} options={[{value:'0.8',label:'0.8'},{value:'1.2',label:'1.2'},{value:'2',label:'2.0'}]}/>}
  readouts={<><Readout label="ε standard bound" value={num(a.eps,3)}/><Readout label="Accuracy without pretraining" value={pct(a.accuracy)}/><Readout label="Accuracy with pretraining" value={pct(b.accuracy)}/><Readout label="Clipped fraction without/with pretraining" value={`${pct(a.clipped)} / ${pct(b.clipped)}`}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>An MLP built from scratch on artificial data: 600 training examples, 2000 test examples, and 1200 simulated public pretraining examples. Same seed used, 100 steps, q=0.1 and δ=10⁻⁵.</div>
   <svg viewBox="0 0 300 145" role="img" aria-label="Accuracy and epsilon of two initializations and three noise multipliers" style={{width:'100%',maxWidth:'36rem'}}><line x1="15" y1="130" x2="285" y2="130" stroke="var(--ink-2)"/><line x1="15" y1="10" x2="15" y2="130" stroke="var(--ink-2)"/><path d={path(false)} fill="none" stroke="var(--viz-1)" strokeWidth="2" strokeDasharray="5 3"/><path d={path(true)} fill="none" stroke="var(--viz-2)" strokeWidth="2"/>{data.rows.map((v,i)=><circle key={i} cx={r2(X(v.eps))} cy={r2(Y(v.accuracy))} r={v.sigma===Number(s)?4:2} fill={v.pretrained?'var(--viz-2)':'var(--surface)'} stroke={v.pretrained?'var(--viz-2)':'var(--viz-1)'} strokeWidth="1.5"/>)}</svg>
   <div>Horizontal: ε from 0 to 16. Vertical amplified: accuracy from 0.8 to 0.9. Dashed line with hollow circles: without pretraining; solid line with filled circles: with pretraining. The differences are less than one percentage point. The accounting uses RDP of integer orders and Poisson sampling.</div>
   <div>Reproducible NumPy noise for teaching: this is neither a cryptographic generator nor an implementation for releasing sensitive data.</div></div>
 </Widget>;
}
