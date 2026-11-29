import {useState} from 'react';
import {Widget,Select,Readout,num,r2} from '@/widgets/kit';
import data from './shadow-data.json';

/** Ejemplos mediano y extremo seleccionados por la puntuación de 32 MLP sombra. */
export default function ShadowLikelihood(){
 const [example,setExample]=useState('0');const x=data.examples[Number(example)];
 const lo=Math.min(x.mu_in-3*x.sd_in,x.mu_out-3*x.sd_out,x.target),hi=Math.max(x.mu_in+3*x.sd_in,x.mu_out+3*x.sd_out,x.target);
 const density=(v:number,m:number,s:number)=>Math.exp(-.5*((v-m)/s)**2)/s;
 const ymax=Math.max(1/x.sd_in,1/x.sd_out),X=(t:number)=>10+280*(t-lo)/(hi-lo),Y=(v:number)=>130-115*v/ymax;
 const curve=(m:number,s:number)=>Array.from({length:81},(_,i)=>{const t=lo+(hi-lo)*i/80;return `${i?'L':'M'} ${r2(X(t))} ${r2(Y(density(t,m,s)))}`}).join(' ');
 const lr=Math.log(x.sd_out/x.sd_in)-.5*((x.target-x.mu_in)/x.sd_in)**2+.5*((x.target-x.mu_out)/x.sd_out)**2;
 return <Widget locale="en" layout="bottom" hint="Examples are selected by the magnitude of the offline score: they illustrate extremes, not populations." onReset={()=>setExample('0')}
  controls={<Select label="Synthetic example" value={example} onChange={setExample} options={[{value:'0',label:"Median offline |z|"},{value:'1',label:"Maximum offline |z|"}]}/>}
  readouts={<><Readout label="Target logit" value={num(x.target,3)}/><Readout label="Online log-likelihood ratio" value={num(lr,3)}/><Readout label="True membership" value={x.member?'member':"non-member"}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>Logit of the probability assigned to the correct label: blue for models that included the example and orange for those that did not. Each curve fits a Gaussian to the measurements of that example; dashed line: score of the target model.</div>
   <svg viewBox="0 0 300 145" role="img" aria-label="Fitted Gaussian distributions and target score" style={{width:'100%',maxWidth:'36rem'}}><line x1="10" y1="130" x2="290" y2="130" stroke="var(--ink-2)"/><path d={curve(x.mu_in,x.sd_in)} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><path d={curve(x.mu_out,x.sd_out)} fill="none" stroke="var(--viz-2)" strokeWidth="2"/><line x1={r2(X(x.target))} x2={r2(X(x.target))} y1="10" y2="130" stroke="var(--ink-2)" strokeDasharray="3 3"/></svg>
   <div>Example {x.example}: {x.in.length} shadows including it and {x.out.length} excluding it. The Gaussian fit and its standard deviation floor of 0.05 are approximations. The real membership is shown only for experiment evaluation.</div></div>
 </Widget>;
}
