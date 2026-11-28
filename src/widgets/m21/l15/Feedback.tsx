import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,LineChart} from '@/widgets/kit';
type Point=[number,number];
function run(steps:number,rate:number,feedback:boolean){
 let w:Point=[-1.5,1.5],memory:Point=[0,0];const path:Point[]=[[...w]],norm:[number,number][]=[[0,0]];
 for(let t=0;t<steps;t++){
  const grad:Point=[w[0]-.5,5*(w[1]+.3)],v:Point=[grad[0]+(feedback?memory[0]:0),grad[1]+(feedback?memory[1]:0)];
  const q:Point=Math.abs(v[0])>=Math.abs(v[1])?[v[0],0]:[0,v[1]];
  if(feedback)memory=[v[0]-q[0],v[1]-q[1]];
  w=[w[0]-rate*q[0],w[1]-rate*q[1]];path.push([...w]);norm.push([t+1,Math.hypot(...memory)]);
 }
 return {path,norm,loss:.5*((w[0]-.5)**2+5*(w[1]+.3)**2)};
}
export default function Feedback({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [steps,S]=useState(25),[rate,R]=useState(.12),a=run(steps,rate,false),b=run(steps,rate,true);
 const sx=(x:number)=>260+x*100,sy=(y:number)=>150-y*70;
 return <Widget locale={locale} hint={tr("Ambas curvas comprimen a una de dos coordenadas por paso. La realimentación conserva el residuo; no garantiza que cada paso ni cada problema mejore.")} onReset={()=>{S(25);R(.12);}}
 controls={<><Slider label={tr("Pasos")} value={steps} min={1} max={60} step={1} onChange={S}/><Slider label={tr("Tasa")} value={rate} min={.02} max={.18} step={.02} onChange={R}/></>}
 readouts={<><Readout label={tr("Pérdida sin residuo")} value={num(a.loss,4)}/><Readout label={tr("Pérdida con residuo")} value={num(b.loss,4)}/><Readout label={tr("Norma del residuo")} value={num(b.norm[b.norm.length-1][1],3)}/></>}>
 <div style={{padding:'0.5rem'}}><svg viewBox="0 0 520 300" role="img" aria-label={tr("Trayectorias con y sin realimentación de error")} style={{width:'100%',maxHeight:280}}><rect width="520" height="300" fill="var(--surface-2)"/>{[.5,1,1.5,2].map(v=><ellipse key={v} cx={sx(.5)} cy={sy(-.3)} rx={v*100} ry={v*70/Math.sqrt(5)} fill="none" stroke="var(--viz-axis)"/>)}{[a,b].map((z,i)=><g key={i}><polyline points={z.path.map(([x,y])=>`${sx(x)},${sy(y)}`).join(' ')} fill="none" stroke={`var(--viz-${i+1})`} strokeWidth="3"/><circle cx={sx(z.path[z.path.length-1][0])} cy={sy(z.path[z.path.length-1][1])} r="5" fill={`var(--viz-${i+1})`}/></g>)}</svg><p>{""}{tr("Azul: sin residuo. Naranja: con residuo. El objetivo es ½[(x−0.5)² + 5(y+0.3)²].")}{""}</p><LineChart height={180} series={[{name:tr("Norma del residuo"),color:'var(--viz-2)',points:b.norm}]} x={{label:tr("Paso"),domain:[0,60]}} y={{label:tr("Norma"),domain:[0,Math.max(1,...b.norm.map(x=>x[1]))*1.1]}}/></div>
 </Widget>;
}
