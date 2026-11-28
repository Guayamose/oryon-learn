import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget,Plot,Curve,PointMark,Draggable,Slider,Legend,Readout,num,type Vec2 } from '@/widgets/kit';
import { grid,kernel,posterior,dot,chol } from '../l16/lib';
import { inverse,solve } from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
const X=grid(-2,2,15),Y=X.map(x=>Math.sin(1.5*x)+.12*Math.cos(4*x)),T=grid(-4,4,101),k=kernel('rbf',1,1),noise=.08;
const positions=(n:number)=>grid(-1.8,1.8,n);
/** Regresión variacional colapsada y cota de Titsias. */
export default function InducingPoints({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [z,setZ]=useState(positions(4)),[selected,setSelected]=useState(1);
 const result=useMemo(()=>{
  const m=z.length,Kmm=z.map((x,i)=>z.map((y,j)=>k(x,y)+(i===j?1e-7:0))),inv=inverse(Kmm),knm=X.map(x=>z.map(y=>k(x,y))),V=knm.map(row=>inv.map(r=>dot(r,row)));
  const Q=V.map(v=>knm.map(row=>dot(v,row))),B=Q.map((row,i)=>row.map((v,j)=>v+(i===j?noise:0))),alpha=solve(B,Y),L=chol(B);
  const trace=Q.reduce((sum,row,i)=>sum+1-row[i],0),bound=-.5*dot(Y,alpha)-L.reduce((s,row,i)=>s+Math.log(row[i]),0)-X.length/2*Math.log(2*Math.PI)-trace/(2*noise);
  const mean=T.map(x=>{const cross=z.map(y=>k(x,y)),u=inv.map(row=>dot(row,cross));return dot(knm.map(row=>dot(row,u)),alpha);});
  const exact=posterior(X,Y,T,k,noise);return {mean,bound,exact:exact.mean,evidence:exact.logEvidence};
 },[z]);
 const change=(i:number,x:number)=>setZ(prev=>prev.map((v,j)=>j===i?Math.max(-4,Math.min(4,x)):v));
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Drag inducing points or select one with the slider. The bound uses the same kernel and noise as the exact GP.':'Arrastra los inductores o selecciona uno con el deslizador. La cota se calcula para el mismo kernel y ruido que el GP exacto.'} onReset={()=>{setZ(positions(4));setSelected(1);}}
 controls={<><Slider label={en?'Number of inducing points':'Número de inductores'} min={2} max={6} step={1} value={z.length} onChange={n=>{setZ(positions(n));setSelected(1);}}/><Slider label={en?'Selected inducing point':'Inductor seleccionado'} min={1} max={z.length} step={1} value={Math.min(selected,z.length)} onChange={setSelected}/><Slider label={en?'Inducing point position':'Posición del inductor'} min={-4} max={4} step={.1} value={z[Math.min(selected,z.length)-1]} onChange={x=>change(Math.min(selected,z.length)-1,x)}/></>}
 readouts={<><Readout label={en?'Titsias bound':'Cota de Titsias'} value={num(result.bound,2)}/><Readout label={en?'Exact log evidence':'Log evidencia exacta'} value={num(result.evidence,2)}/><Readout label={en?'Gap':'Brecha'} value={num(result.evidence-result.bound,2)}/></>}>
 <Legend items={[{label:en?'Exact GP':'GP exacto',color:'var(--viz-1)',kind:'line'},{label:en?'Variational GP':'GP variacional',color:'var(--viz-2)',kind:'line'},{label:en?'Data':'Datos',color:'var(--ink-2)',kind:'dot'},{label:en?'Draggable inducing points':'Inductores arrastrables',color:'var(--viz-5)',kind:'dot'}]}/>
 <Plot x={[-4.3,4.3]} y={[-2,2]} equal={false} height={300} xLabel="x" yLabel={en?'Response':'Respuesta'} ariaLabel={en?'Comparison of exact GP and inducing points':'Comparación de GP exacto y puntos inductores'}><Curve points={T.map((x,i)=>[x,result.exact[i]])} color="var(--viz-1)"/><Curve points={T.map((x,i)=>[x,result.mean[i]])} color="var(--viz-2)"/>{X.map((x,i)=><PointMark key={i} at={[x,Y[i]]} color="var(--ink-2)" r={3}/>)}{z.map((v,i)=><Draggable key={i} name={`${en?'Inducing point':'Inductor'} ${i+1}`} value={[v,-1.7]} onChange={(p:Vec2)=>change(i,p[0])} constrain={p=>[p[0],-1.7]} color="var(--viz-5)" r={7}/>)}</Plot>
 </Widget>;
}
