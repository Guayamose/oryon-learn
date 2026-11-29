import TrajectoryEnglish from './Trajectory.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2,Player,useStepper} from '@/widgets/kit';
const starts=[[0,0],[-.8,-.8],[.8,-.8],[-.8,.8],[.8,.8]];
const f=(x:number,y:number)=>.5*Math.sin(3*x)+.4*Math.cos(4*y)+.3*x*y;
const sx=(x:number)=>r2(250+110*x),sy=(y:number)=>r2(140-110*y);
function TrajectorySpanish(){
 const [start,setStart]=useState(0),stepper=useStepper(13,{interval:500}),step=stepper.step,points=[starts[start]];
 for(let i=0;i<12;i++){let [x,y]=points[i];let gx=1.5*Math.cos(3*x)+.3*y,gy=-1.6*Math.sin(4*y)+.3*x;points.push([Math.max(-1,Math.min(1,x+.15*Math.sign(gx))),Math.max(-1,Math.min(1,y+.15*Math.sign(gy)))]);}
 const path=points.slice(0,step+1).map(([x,y])=>`${sx(x)},${sy(y)}`).join(' '),[x,y]=points[step];
 return <Widget hint="Elige un inicio y recorre los pasos. El mapa es una función sintética; cada paso se proyecta en la caja." onReset={()=>{setStart(0);stepper.reset()}} controls={<Slider label="Inicio (índice)" min={0} max={4} step={1} value={start} onChange={v=>{setStart(v);stepper.reset()}}/>} readouts={<><Readout label="Pérdida actual" value={num(f(x,y),3)} emphasis/><Readout label="Coordenadas" value={`${num(x,2)}, ${num(y,2)}`}/><Readout label="Pérdida final" value={num(f(points[12][0],points[12][1]),3)}/></>}>
 <div style={{padding:'1rem'}}><p>La intensidad indica la pérdida; naranja muestra la trayectoria proyectada.</p><svg viewBox="0 0 500 280" role="img" aria-label="Trayectoria de PGD sobre una pérdida sintética" style={{width:'100%',maxWidth:570}}>{Array.from({length:16},(_,j)=>Array.from({length:16},(_,i)=>{const xx=-1+(i+.5)/8,yy=-1+(j+.5)/8,alpha=r2(.12+.55*(f(xx,yy)+1.2)/2.4);return <rect key={`${i}-${j}`} x={sx(-1+i/8)} y={sy(-1+(j+1)/8)} width="13.75" height="13.75" fill={`rgba(40,110,220,${alpha})`}/>;}))}<rect x={sx(-1)} y={sy(1)} width="220" height="220" fill="none" stroke="var(--ink-2)"/><polyline points={path} fill="none" stroke="var(--viz-2)" strokeWidth="3"/><circle cx={sx(x)} cy={sy(y)} r="5" fill="var(--viz-2)"/></svg><Player stepper={stepper} label={n=>`Paso ${n} / 12`}/><p style={{color:'var(--ink-2)'}}>Cada paso suma 0.15 veces el signo del gradiente y recorta cada coordenada a [-1,1]. Los cinco inicios son deterministas; no representan una imagen real.</p></div></Widget>
}



export default function Trajectory({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <TrajectoryEnglish /> : <TrajectorySpanish />;
}
