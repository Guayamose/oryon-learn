import BallsEnglish from './Balls.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
function BallsSpanish(){
 const [kind,setKind]=useState(0),[eps,setEps]=useState(50),e=eps/100,w=[1.4,.8],x0=[-.25,-.2],norm=Math.hypot(...w),d=kind===0?[e,e]:kind===1?w.map(v=>e*v/norm):[e,0],name=['L∞','L2','L1'][kind],gain=w[0]*d[0]+w[1]*d[1],sx=(x:number)=>r2(250+110*x),sy=(y:number)=>r2(150-110*y),poly=(pts:number[][])=>pts.map(([x,y])=>`${sx(x)},${sy(y)}`).join(' ');
 return <Widget hint="Elige la norma y el radio. La flecha maximiza el cambio de logit para un modelo lineal sin restricciones de píxel." onReset={()=>{setKind(0);setEps(50)}} controls={<><Slider label="Norma: 0 L∞, 1 L2, 2 L1" min={0} max={2} step={1} value={kind} onChange={setKind}/><Slider label="Radio ε × 100" min={0} max={100} step={1} value={eps} onChange={setEps}/></>} readouts={<><Readout label="Norma" value={name} emphasis/><Readout label="Radio" value={num(e,2)}/><Readout label="Cambio óptimo" value={num(gain,3)}/><Readout label="Logit inicial" value={num(w[0]*x0[0]+w[1]*x0[1],3)}/><Readout label="Logit final" value={num(w[0]*(x0[0]+d[0])+w[1]*(x0[1]+d[1]),3)}/></>}>
 <div style={{padding:'1rem'}}><p>Punto azul: entrada; frontera gris: logit cero; flecha naranja: cambio que maximiza el logit.</p><svg viewBox="0 0 500 300" role="img" aria-label="Bola de perturbación y dirección óptima" style={{width:'100%',maxWidth:580}}><line x1={sx(-.68)} y1={sy(1.19)} x2={sx(.68)} y2={sy(-1.19)} stroke="var(--ink-2)" strokeWidth="2" strokeDasharray="4 4"/>{kind===1?<circle cx={sx(x0[0])} cy={sy(x0[1])} r={r2(e*110)} fill="var(--viz-1)" fillOpacity="0.1" stroke="var(--viz-1)"/>:<polygon points={poly((kind===0?[[-e,-e],[e,-e],[e,e],[-e,e]]:[[0,-e],[e,0],[0,e],[-e,0]]).map(([a,b])=>[a+x0[0],b+x0[1]]))} fill="var(--viz-1)" fillOpacity="0.1" stroke="var(--viz-1)"/>}<line x1={sx(x0[0])} y1={sy(x0[1])} x2={sx(x0[0]+d[0])} y2={sy(x0[1]+d[1])} stroke="var(--viz-2)" strokeWidth="4"/><circle cx={sx(x0[0])} cy={sy(x0[1])} r="5" fill="var(--viz-1)"/><circle cx={sx(x0[0]+d[0])} cy={sy(x0[1]+d[1])} r="5" fill="var(--viz-2)"/></svg><p style={{color:'var(--ink-2)'}}>w = (1.4, 0.8); la función objetivo es w·x. Si se exige x en [0,1], el óptimo puede cambiar.</p></div></Widget>
}


export default function Balls({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <BallsEnglish /> : <BallsSpanish />;
}
