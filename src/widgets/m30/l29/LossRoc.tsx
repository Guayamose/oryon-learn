import LossRocEnglish from './LossRoc.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Select,Slider,Readout,num,pct,r2} from '@/widgets/kit';
import data from './variants-data.json';
/** Pérdidas realmente medidas para cuatro modelos sintéticos. */
function LossRocSpanish(){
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
 return <Widget layout="bottom" hint="Dos falsos positivos entre 2000 corresponden a 0,1 % empírico; la incertidumbre sigue siendo grande." onReset={()=>{setStep('150');setReg('0');setThreshold(.2);}}
  controls={<><Select label="Pasos de entrenamiento" value={step} onChange={setStep} options={[{value:'20',label:'20'},{value:'150',label:'150'}]}/><Select label="Regularización L2" value={reg} onChange={setReg} options={[{value:'0',label:'0'},{value:'0.05',label:'0,05'}]}/><Slider label="Umbral de pérdida" value={threshold} min={0} max={2} step={.05} onChange={setThreshold}/></>}
  readouts={<><Readout label="FPR empírica" value={pct(fp/negatives.length)}/><Readout label="TPR empírica" value={pct(tp/positives.length)}/><Readout label="TPR con FPR empírica ≤0,1 %" value={pct(tprAtTarget)}/><Readout label="Pérdida media miembro/no" value={`${num(positives.reduce((a,b)=>a+b,0)/positives.length,3)} / ${num(negatives.reduce((a,b)=>a+b,0)/negatives.length,3)}`}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.6rem'}}><div>2200 ejemplos artificiales, 200 miembros y 2000 no miembros. Azul: histograma de pérdida de miembros; naranja: no miembros. Las barras son proporciones por grupo; los intervalos abarcan pérdidas de 0 a {num(maxLoss,2)}. Se predice miembro cuando la pérdida no supera el umbral.</div>
   <svg viewBox="0 0 300 110" role="img" aria-label="Histogramas de pérdida por pertenencia" style={{width:'100%',maxWidth:'36rem'}}>{pc.map((v,i)=><g key={i}><rect x={10+i*17.5} y={r2(100-90*v/top)} width="7" height={r2(90*v/top)} fill="var(--viz-1)"/><rect x={17+i*17.5} y={r2(100-90*nc[i]/top)} width="7" height={r2(90*nc[i]/top)} fill="var(--viz-2)"/></g>)}</svg>
   <div>ROC empírica: FPR horizontal logarítmica, TPR vertical. Los puntos de FPR cero se dibujan en 1/2000 para permitir la escala; no equivalen a esa FPR. Se elige el umbral en esta misma muestra, por lo que el resultado es exploratorio.</div>
   <svg viewBox="0 0 300 145" role="img" aria-label="ROC empírica en escala logarítmica" style={{width:'100%',maxWidth:'36rem'}}><line x1="10" y1="130" x2="290" y2="130" stroke="var(--ink-2)"/><line x1="10" y1="10" x2="10" y2="130" stroke="var(--ink-2)"/><path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><circle cx={r2(x(fp/negatives.length))} cy={r2(130-120*tp/positives.length)} r="4" fill="var(--viz-4)"/></svg>
   <div>Con solo dos falsos positivos en la región de 0,1 %, las estimaciones de cola son muy inciertas. La ausencia de falsos positivos observados no demuestra ausencia poblacional.</div></div>
 </Widget>;
}


export default function LossRoc({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <LossRocEnglish /> : <LossRocSpanish />;
}
