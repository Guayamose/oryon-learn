import {useState} from 'react';
import type { Locale } from '@/lib/i18n';
import {Widget,Slider,Toggle,BarChart,Readout,fmt} from '@/widgets/kit';
const x0=[-.8,.3,1.2,-.4,.7,-1.1];
function output(x:number[],t:number,causal:boolean,leak:boolean){
 const mean=x.reduce((a,b)=>a+b,0)/x.length;const z=x.map(v=>leak?v-mean:v);
 const logits=z.map((v,j)=>causal&&j>t?-Infinity:z[t]*v), max=Math.max(...logits);
 const e=logits.map(v=>Math.exp(v-max)),sum=e.reduce((a,b)=>a+b,0);return e.reduce((s,p,j)=>s+p*z[j],0)/sum;
}
/** Diferencias centrales de una atención escalar, con fuga opcional por media global. */
export default function GradientProbe({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const [t,setT]=useState(2),[causal,setCausal]=useState(true),[leak,setLeak]=useState(false);const eps=1e-5;
 const raw=x0.map((_,j)=>{const a=[...x0],b=[...x0];a[j]+=eps;b[j]-=eps;return Math.abs((output(a,t,causal,leak)-output(b,t,causal,leak))/(2*eps));});
 const g=raw.map(v=>Math.round(v*1000)/1000); const future=raw.slice(t+1).reduce((s,v)=>s+v,0);
 return <Widget
   hint={en ? 'Select an output and toggle the mask. Subtract the global mean to introduce leakage.' : 'Selecciona la salida, alterna la máscara y activa una media global que introduce fuga.'}
   onReset={()=>{setT(2);setCausal(true);setLeak(false);}}
   controls={<>
     <Slider label={en ? 'Output position t' : 'Posición de salida t'} value={t+1} min={1} max={6} step={1} onChange={v=>setT(v-1)} />
     <Toggle label={en ? 'Causal mask' : 'Máscara causal'} checked={causal} onChange={setCausal} />
     <Toggle label={en ? 'Subtract the full sequence mean' : 'Restar media de toda la secuencia'} checked={leak} onChange={setLeak} />
   </>}
   readouts={<Readout label={en ? 'Sum of sensitivities to future inputs' : 'Suma de sensibilidades futuras'} value={fmt(future,5)} emphasis />}>
 <BarChart data={g.map((v,i)=>({label:`x${i+1}`,value:v}))}/>
 </Widget>;
}
