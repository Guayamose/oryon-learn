import {useState} from 'react';
import {Widget,Select,Slider,Readout,num,pct,r2} from '@/widgets/kit';
import data from './variants-data.json';
/** Pérdidas realmente medidas para cuatro modelos sintéticos. */
export default function LossRoc(){
 const [step,setStep]=useState('150'),[reg,setReg]=useState('0'),[threshold,setThreshold]=useState(.2);
 const row=data.rows.find(x=>x.steps===Number(step)&&x.regularization===Number(reg))??data.rows[0];
 const positives=row.loss.filter((_,i)=>data.member[i]),negatives=row.loss.filter((_,i)=>!data.member[i]);
 const fp=negatives.filter(v=>v<=threshold).length,tp=positives.filter(v=>v<=threshold).length;
 const all=row.loss.map((v,i)=>({loss:v,member:data.member[i]})).sort((a,b)=>a.loss-b.loss);
 let nt=0,nf=0,tprAtTarget=0;const points=[[0,0]];
 for(let i=0;i<all.length;){let j=i;while(j<all.length&&all[j].loss===all[i].loss){if(all[j].member)nt++;else nf++;j++;}points.push([nf/negatives.length,nt/positives.length]);if(nf/negatives.length<=.001)tprAtTarget=nt/positives.length;i=j;}
 const x=(f:number)=>10+280*(Math.log10(Math.max(f,1/negatives.length))-Math.log10(1/negatives.length))/(-Math.log10(1/negatives.length));
 const path=points.map(([a,b],i)=>`${i?'L':'M'} ${r2(x(a))} ${r2(130-120*b)}`).join(' ');
 const maxLoss=Math.max(...row.loss),bins=16;
 const counts=(arr:number[])=>Array.from({length:bins},(_,j)=>arr.filter(v=>Math.min(bins-1,Math.floor(v/maxLoss*bins))===j).length/arr.length);
 const pc=counts(positives),nc=counts(negatives),top=Math.max(...pc,...nc);
 return <Widget locale="en" layout="bottom" hint="Two false positives out of 2000 correspond to 0.1% empirically; the uncertainty remains large." onReset={()=>{setStep('150');setReg('0');setThreshold(.2);}}
  controls={<><Select label="Training steps" value={step} onChange={setStep} options={[{value:'20',label:'20'},{value:'150',label:'150'}]}/><Select label="L2 Regularization" value={reg} onChange={setReg} options={[{value:'0',label:'0'},{value:'0.05',label:'0.05'}]}/><Slider label="Loss threshold" value={threshold} min={0} max={2} step={.05} onChange={setThreshold}/></>}
  readouts={<><Readout label="empirical FPR" value={pct(fp/negatives.length)}/><Readout label="empirical TPR" value={pct(tp/positives.length)}/><Readout label="TPR with empirical FPR ≤0.1 %" value={pct(tprAtTarget)}/><Readout label="Mean loss: member/non-member" value={`${num(positives.reduce((a,b)=>a+b,0)/positives.length,3)} / ${num(negatives.reduce((a,b)=>a+b,0)/negatives.length,3)}`}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.6rem'}}><div>2200 artificial examples, 200 members and 2000 non-members. Blue: histogram of member loss; orange: non-members. The bars are proportions by group; the intervals cover losses of 0 to {num(maxLoss,2)}. Membership is predicted when the loss does not exceed the threshold.</div>
   <svg viewBox="0 0 300 110" role="img" aria-label="Histograms of loss by membership" style={{width:'100%',maxWidth:'36rem'}}>{pc.map((v,i)=><g key={i}><rect x={10+i*17.5} y={r2(100-90*v/top)} width="7" height={r2(90*v/top)} fill="var(--viz-1)"/><rect x={17+i*17.5} y={r2(100-90*nc[i]/top)} width="7" height={r2(90*nc[i]/top)} fill="var(--viz-2)"/></g>)}</svg>
   <div>Empirical ROC: logarithmic FPR horizontally, TPR vertically. Points of FPR zero are drawn at 1/2000 to allow the scale; they do not equate to that FPR. The threshold is chosen in this same sample, so the result is exploratory.</div>
   <svg viewBox="0 0 300 145" role="img" aria-label="empirical ROC on logarithmic scale" style={{width:'100%',maxWidth:'36rem'}}><line x1="10" y1="130" x2="290" y2="130" stroke="var(--ink-2)"/><line x1="10" y1="10" x2="10" y2="130" stroke="var(--ink-2)"/><path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><circle cx={r2(x(fp/negatives.length))} cy={r2(130-120*tp/positives.length)} r="4" fill="var(--viz-4)"/></svg>
   <div>With only two false positives in the region of 0.1%, tail estimates are very uncertain. The absence of observed false positives does not demonstrate a zero population FPR.</div></div>
 </Widget>;
}
