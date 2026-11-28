import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num} from '@/widgets/kit';
type Point=[number,number];
const K=4,targets:Point[]=[[-1,-.5],[.8,.7],[-.7,.8],[.9,-1]];
export default function Drift({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [H,U]=useState(5),[hetero,V]=useState(1),[step,S]=useState(29),[outer,O]=useState('mean');
 let global:Point=[-2,1.6], velocity:Point=[0,0],workers:Point[]=Array.from({length:K},()=>[...global] as Point),paths:Point[][]=workers.map(x=>[[...x] as Point]);
 for(let t=0;t<step;t++){
  workers=workers.map(([x,y],r)=>{const [a,b]=targets[r];return [x-.08*(x-hetero*a+.15*Math.sin(3*t+r)),y-.08*(3*(y-hetero*b)+.15*Math.cos(2*t+r))] as Point;});
  if((t+1)%H===0){const avg:Point=[workers.reduce((a,x)=>a+x[0],0)/K,workers.reduce((a,x)=>a+x[1],0)/K];if(outer==='mean')global=avg;else{const g:Point=[global[0]-avg[0],global[1]-avg[1]];velocity=[.9*velocity[0]+g[0],.9*velocity[1]+g[1]];global=[global[0]-.7*(g[0]+.9*velocity[0]),global[1]-.7*(g[1]+.9*velocity[1])];}workers=workers.map(()=>[...global] as Point);}
  workers.forEach((x,r)=>paths[r].push([...x] as Point));
 }
 const avg:Point=[workers.reduce((a,x)=>a+x[0],0)/K,workers.reduce((a,x)=>a+x[1],0)/K],drift=Math.max(...workers.map(x=>Math.hypot(x[0]-avg[0],x[1]-avg[1])));
 const loss=workers.reduce((s,w,r)=>s+.5*((w[0]-hetero*targets[r][0])**2+3*(w[1]-hetero*targets[r][1])**2),0)/K;
 const sx=(x:number)=>260+x*95,sy=(y:number)=>150-y*60,colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];
 return <Widget locale={locale} hint={tr("Cada réplica optimiza una cuadrática distinta con ruido determinista. En la sincronización se promedia o se aplica Nesterov externo al pseudo-gradiente.")} onReset={()=>{U(5);V(1);S(29);O('mean');}}
 controls={<><Slider label={tr("Pasos locales H")} value={H} min={1} max={12} step={1} onChange={U}/><Slider label={tr("Heterogeneidad")} value={hetero} min={0} max={2} step={0.2} onChange={V}/><Slider label={tr("Pasos transcurridos")} value={step} min={0} max={60} step={1} onChange={S}/><Segmented label={tr("Actualización externa")} value={outer} onChange={O} options={[{value:'mean',label:tr("Promedio")},{value:'nesterov',label:'Nesterov'}]}/></>}
 readouts={<><Readout label={tr("Distancia máxima al promedio")} value={num(drift,3)}/><Readout label={tr("Pérdida local media")} value={num(loss,3)}/></>}>
 <div style={{padding:'0.5rem'}}><svg viewBox="0 0 520 300" role="img" aria-label={tr("Trayectorias de cuatro réplicas en el plano de parámetros")} style={{width:'100%',maxHeight:320}}><rect x="0" y="0" width="520" height="300" fill="var(--surface-2)"/>{[.5,1,1.5,2].map(a=><ellipse key={a} cx={sx(0)} cy={sy(0)} rx={a*95} ry={a*60/Math.sqrt(3)} fill="none" stroke="var(--viz-axis)"/>)}<line x1="20" x2="500" y1={sy(0)} y2={sy(0)} stroke="var(--viz-axis)"/><line x1={sx(0)} x2={sx(0)} y1="10" y2="290" stroke="var(--viz-axis)"/>{paths.map((path,r)=><g key={r}><polyline points={path.map(([x,y])=>`${sx(x)},${sy(y)}`).join(' ')} fill="none" stroke={colors[r]} strokeWidth="2"/><circle cx={sx(workers[r][0])} cy={sy(workers[r][1])} r="5" fill={colors[r]}/></g>)}</svg><p>{""}{tr("Colores: cuatro réplicas; círculos: posición actual. Las elipses son una referencia centrada en cero, no la pérdida exacta de cada réplica. Tras cada H pasos todas reciben el mismo estado externo.")}{""}</p></div>
 </Widget>;
}
