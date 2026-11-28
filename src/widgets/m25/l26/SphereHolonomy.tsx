import { useState } from 'react';
import { Widget, Slider, Readout, r2, num } from '@/widgets/kit';
import type { Vec3 } from '@/widgets/kit';

const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const rotate=(v:Vec3,k:Vec3,t:number):Vec3=>{
  const c=Math.cos(t),s=Math.sin(t),w=cross(k,v),d=dot(k,v);
  return v.map((x,i)=>x*c+w[i]*s+k[i]*d*(1-c)) as Vec3;
};
/** Transporte paralelo sobre un triángulo geodésico de área angular elegida. */
export default function SphereHolonomy({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [angle,setAngle]=useState(1.2),[progress,setProgress]=useState(3);
  const p:Vec3=[0,0,1],q:Vec3=[1,0,0],r:Vec3=[Math.cos(angle),Math.sin(angle),0];
  const axes:Vec3[]=[[0,1,0],[0,0,1],[Math.sin(angle),-Math.cos(angle),0]];
  const lengths=[Math.PI/2,angle,Math.PI/2];
  let position=p,vector:Vec3=[1,0,0];
  const path:Vec3[]=[p];
  for(let i=0;i<3;i++){
    const from=i===0?p:i===1?q:r;
    for(let j=1;j<=40;j++)path.push(rotate(from,axes[i],lengths[i]*j/40));
    const portion=Math.max(0,Math.min(1,progress-i));
    position=rotate(position,axes[i],lengths[i]*portion);
    vector=rotate(vector,axes[i],lengths[i]*portion);
  }
  const project=([x,y,z]:Vec3)=>[r2(200+100*(0.8*x+0.6*y)),r2(150-100*(0.36*x-0.48*y+0.8*z))];
  const pts=path.map(project).map(p=>p.join(',')).join(' '), here=project(position),tip=project(position.map((x,i)=>x+0.6*vector[i]) as Vec3);
  const origin=project(p),initialTip=project([0.6,0,1]);
  return <Widget locale={locale} hint={en?"Change area and traverse the triangle; the arrow is transported without intrinsic rotation.":"Cambia el área y recorre el triángulo; la flecha se transporta sin giro intrínseco."} onReset={()=>{setAngle(1.2);setProgress(3);}}
    controls={<><Slider label={en?"Angle between meridians":"Ángulo entre meridianos"} min={0.1} max={2.8} step={0.05} value={angle} onChange={setAngle}/><Slider label={en?"Path, three sides":"Recorrido, tres lados"} min={0} max={3} step={0.05} value={progress} onChange={setProgress}/></>}
    readouts={<><Readout label={en?"Triangle area":"Área del triángulo"} value={`${num(angle,2)} sr`}/><Readout label={en?"Rotation on closing":"Giro al cerrar"} value={progress===3?`${num(angle,2)} rad`:(en?'close the path':'cierra el recorrido')}/></>}>
    <svg viewBox="0 0 400 300" style={{display:'block',width:'100%'}} role="img" aria-label={en?"Parallel transport around a spherical geodesic triangle":"Transporte paralelo en triángulo geodésico esférico"}>
      <circle cx="200" cy="150" r="100" fill="var(--brand-soft)" stroke="var(--ink-2)"/><polyline points={pts} fill="none" stroke="var(--ink-2)" strokeWidth="2"/>
      <line x1={origin[0]} y1={origin[1]} x2={initialTip[0]} y2={initialTip[1]} stroke="var(--ink-2)" strokeWidth="2" strokeDasharray="4 3"/>
      <line x1={here[0]} y1={here[1]} x2={tip[0]} y2={tip[1]} stroke="var(--viz-5)" strokeWidth="3"/><circle cx={here[0]} cy={here[1]} r="5" fill="var(--viz-5)"/>
    </svg>
  </Widget>;
}
