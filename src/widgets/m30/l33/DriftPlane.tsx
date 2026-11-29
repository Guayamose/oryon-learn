import DriftPlaneEnglish from './DriftPlane.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Slider,Readout,num,r2} from '@/widgets/kit';
type V=[number,number];
const centers:V[]=[[-2,-1],[1,2],[2,-1],[-1,1]];
const curvature:V[]=[[1,4],[4,1],[2,3],[3,2]];
const point=(p:V)=>`(${num(p[0],3)}, ${num(p[1],3)})`;
function trajectories(K:number,h:number){
 const target:V=[0,1].map(d=>curvature.reduce((s,a,i)=>s+a[d]*centers[i][d]*h,0)/curvature.reduce((s,a)=>s+a[d],0)) as V;
 function run(scaffold:boolean){
  let w:V=[0,0],c:V=[0,0];let ci:V[]=centers.map(()=>[0,0]);const path:V[]=[w];
  for(let t=0;t<50;t++){
   const locals:V[]=centers.map((center,i)=>{let x:V=[...w];for(let k=0;k<K;k++)x=[0,1].map(d=>x[d]-.12*(curvature[i][d]*(x[d]-h*center[d])+(scaffold?c[d]-ci[i][d]:0))) as V;return x;});
   if(scaffold){ci=ci.map((old,i)=>[0,1].map(d=>old[d]-c[d]+(w[d]-locals[i][d])/(K*.12)) as V);c=[0,1].map(d=>ci.reduce((s,v)=>s+v[d],0)/4) as V;}
   w=[0,1].map(d=>locals.reduce((s,v)=>s+v[d],0)/4) as V;path.push(w);
  }return path;
 }return {target,avg:run(false),scaffold:run(true)};
}
function DriftPlaneSpanish(){
 const [steps,setSteps]=useState('5'),[h,setH]=useState(1);const {target,avg,scaffold}=trajectories(Number(steps),h);
 const X=(x:number)=>150+55*x,Y=(y:number)=>150-55*y,path=(v:V[])=>v.map((p,i)=>`${i?'L':'M'} ${r2(X(p[0]))} ${r2(Y(p[1]))}`).join(' ');
 return <Widget layout="bottom" hint="Ejemplo cuadrático de participación completa; no asegura que SCAFFOLD mejore cualquier problema." onReset={()=>{setSteps('5');setH(1);}}
  controls={<><Segmented label="Pasos locales" value={steps} onChange={setSteps} options={['1','2','5','10'].map(value=>({value,label:value}))}/><Slider label="Heterogeneidad" value={h} min={0} max={1} step={.1} onChange={setH}/></>}
  readouts={<><Readout label="Óptimo global" value={point(target)}/><Readout label="FedAvg, ronda 50" value={point(avg[50])}/><Readout label="SCAFFOLD, ronda 50" value={point(scaffold[50])}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>Cuatro pérdidas cuadráticas en dos dimensiones, con curvaturas distintas. Todos los clientes participan en 50 rondas y parten del modelo global; la tasa local es 0,12.</div>
   <svg viewBox="0 0 300 300" role="img" aria-label="Trayectorias de FedAvg y SCAFFOLD hacia el óptimo global" style={{width:'100%',maxWidth:'24rem'}}><line x1="20" y1="150" x2="280" y2="150" stroke="var(--line)"/><line x1="150" y1="20" x2="150" y2="280" stroke="var(--line)"/>{centers.map((p,i)=><circle key={i} cx={r2(X(h*p[0]))} cy={r2(Y(h*p[1]))} r="4" fill="var(--ink-2)"/>)}<path d={path(avg)} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><path d={path(scaffold)} fill="none" stroke="var(--viz-2)" strokeWidth="2"/><circle cx={r2(X(avg[50][0]))} cy={r2(Y(avg[50][1]))} r="3" fill="var(--viz-1)"/><circle cx={r2(X(scaffold[50][0]))} cy={r2(Y(scaffold[50][1]))} r="3" fill="var(--viz-2)"/><circle cx={r2(X(target[0]))} cy={r2(Y(target[1]))} r="6" fill="none" stroke="var(--ink)" strokeWidth="2"/></svg>
   <div><span style={{color:'var(--viz-1)',marginRight:'1rem'}}>━ FedAvg</span><span style={{color:'var(--viz-2)',marginRight:'1rem'}}>━ SCAFFOLD</span>◯ óptimo global; puntos grises: óptimos locales.</div></div>
 </Widget>;
}


export default function DriftPlane({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <DriftPlaneEnglish /> : <DriftPlaneSpanish />;
}
