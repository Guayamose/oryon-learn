import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, rng, r2, num } from '@/widgets/kit';
import type { Vec3 } from '@/widgets/kit';

/** Ruido gaussiano tridimensional con o sin proyección al centro cero. */
export default function CenterNoise({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [seed,setSeed]=useState(9),[center,setCenter]=useState(true),[angle,setAngle]=useState(0);
  const raw=useMemo(()=>{const gen=rng(seed);return Array.from({length:8},():Vec3=>[gen.normal(),gen.normal(),gen.normal()]);},[seed]);
  const mean=[0,1,2].map(k=>raw.reduce((sum,p)=>sum+p[k],0)/raw.length);
  const points=raw.map(p=>{
    const q=p.map((v,k)=>v-(center?mean[k]:0));
    return [Math.cos(angle)*q[0]-Math.sin(angle)*q[1],Math.sin(angle)*q[0]+Math.cos(angle)*q[1],q[2]] as Vec3;
  });
  const cm=[0,1,2].map(k=>points.reduce((s,p)=>s+p[k],0)/points.length);
  const project=([x,y,z]:Vec3)=>[r2(200+45*(0.8*x-0.6*y)),r2(150-45*(0.45*x+0.6*y+0.66*z))];
  const projected=points.map(project), centroid=project(cm as Vec3);
  return <Widget locale={locale} hint={en?"Project noise, rotate the sample and generate another seed.":"Proyecta el ruido, gira la muestra y genera otra semilla."} onReset={()=>{setSeed(9);setCenter(true);setAngle(0);}}
    controls={<><Toggle label={en?"Subtract center":"Restar centro"} checked={center} onChange={setCenter}/><Slider label={en?"Rotation":"Rotación"} min={-3.1} max={3.1} step={0.05} value={angle} onChange={setAngle}/><Button onClick={()=>setSeed(seed+1)}>{en?'New sample':'Nueva muestra'}</Button></>}
    readouts={<><Readout label={en?"Center norm":"Norma del centro"} value={num(Math.hypot(...cm),4)}/><Readout label={en?"Seed":"Semilla"} value={String(seed)}/></>}>
    <svg viewBox="0 0 400 300" style={{width:'100%',display:'block'}} role="img" aria-label={en?"Projection of noise points and their geometric center":"Proyección de puntos de ruido y su centro geométrico"}>
      <line x1="20" x2="380" y1="150" y2="150" stroke="var(--viz-grid)"/><line x1="200" x2="200" y1="15" y2="285" stroke="var(--viz-grid)"/>
      {projected.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="5" fill="var(--viz-1)"/>)}
      <circle cx={centroid[0]} cy={centroid[1]} r="7" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="2"/>
    </svg>
  </Widget>;
}
