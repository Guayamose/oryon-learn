import {useState} from 'react';
import type { Locale } from '@/lib/i18n';
import {Widget,Slider,Readout,BarChart,fmt} from '@/widgets/kit';
/** Softmax, jacobiano y VJP para logits y gradiente entrante fijados. */
export default function SaturationGradient({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const [scale,setScale]=useState(1);
 const z=[2,1,-1].map(x=>x*scale),m=Math.max(...z),e=z.map(x=>Math.exp(x-m)),sum=e.reduce((a,b)=>a+b,0),p=e.map(x=>x/sum),u=[1,-.5,.7],dot=p.reduce((s,x,i)=>s+x*u[i],0),ds=p.map((x,i)=>x*(u[i]-dot));
 const J=p.map((x,i)=>p.map((y,j)=>x*((i===j?1:0)-y)));
 return <Widget
   hint={en ? 'Scale the logits and watch how the distribution and gradient change.' : 'Escala los logits y observa cómo cambian la distribución y el gradiente.'}
   onReset={()=>setScale(1)}
   controls={<Slider label={en ? 'Logit scale' : 'Escala de logits'} value={scale} min={0} max={10} step={.1} onChange={setScale} />}
   readouts={<Readout label={en ? 'Norm of dS' : 'Norma de dS'} value={fmt(Math.hypot(...ds),4)} emphasis />}>
 <BarChart data={p.map((x,i)=>({label:`p${i+1}`,value:Math.round(x*1000)/1000}))}/>
 <p style={{color:'var(--ink-2)',padding:'0 .5rem'}}>
   {en ? 'The Jacobian rows and columns correspond to the three logits.' : 'Jacobiano: filas y columnas corresponden a los tres logits'}
 </p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:2}}>{J.flat().map((x,i)=><span key={i} style={{textAlign:'center',padding:'.4rem',background:'var(--surface-2)',color:'var(--ink)'}}>{fmt(x,3)}</span>)}</div>
 </Widget>;
}
