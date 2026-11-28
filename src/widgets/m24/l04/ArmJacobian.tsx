import { useState } from 'react';
import { Widget, Plot, Curve, Segment, Draggable, Slider, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import { arm, jac, eig } from './planar';

/** Elipse de velocidades de un brazo plano de tres articulaciones. */
export default function ArmJacobian({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const initial=[30,55,-40], [angles,setAngles]=useState(initial);
  const q=angles.map(v=>v*Math.PI/180), pts=arm(q), J=jac(q), {l1,l2,angle}=eig(J), tip=pts[3];
  const ellipse:Vec2[]=Array.from({length:97},(_,i)=>{
    const t=i*Math.PI/48, x=0.35*Math.sqrt(l1)*Math.cos(t), y=0.35*Math.sqrt(l2)*Math.sin(t);
    return [tip[0]+x*Math.cos(angle)-y*Math.sin(angle),tip[1]+x*Math.sin(angle)+y*Math.cos(angle)];
  });
  const update=(i:number,v:number)=>setAngles(old=>old.map((a,j)=>i===j?v:a));
  const drag=(i:number,p:Vec2)=>{
    const pivot=pts[i], absolute=Math.atan2(p[1]-pivot[1],p[0]-pivot[0]);
    const prior=q.slice(0,i).reduce((s,v)=>s+v,0);
    const degrees=((absolute-prior)*180/Math.PI+540)%360-180; update(i,degrees);
  };
  return <Widget hint={english ? 'Drag a joint or the gripper. Stretch the links and watch the ellipse collapse.' : 'Arrastra una articulación o la pinza. Estira los eslabones y observa colapsar la elipse.'} onReset={()=>setAngles(initial)}
    controls={<>{angles.map((a,i)=><Slider key={i} label={`${english ? 'Joint' : 'Articulación'} ${i+1} (${english ? 'degrees' : 'grados'})`} value={a} min={-180} max={180} step={1} onChange={v=>update(i,v)}/>)}</>}
    readouts={<><Readout label={english ? 'Smallest singular value' : 'Menor valor singular'} value={num(Math.sqrt(l2),3)}/><Readout label={english ? 'Condition number' : 'Número de condición'} value={l2<1e-9?'∞':num(Math.sqrt(l1/l2),2)}/></>}>
    <Legend items={[{label:(english ? 'Arm' : 'Brazo'),color:'var(--viz-1)',kind:'line'},{label:(english ? 'Velocity ellipse' : 'Elipse de velocidad'),color:'var(--viz-5)',kind:'line'}]}/>
    <div style={{maxWidth:420,margin:'auto'}}>
    <Plot x={[-3.4,3.4]} y={[-3.4,3.4]} height={390} ariaLabel={english ? 'Planar arm and velocity ellipse' : 'Brazo plano y elipse de velocidades'}><Curve points={ellipse} color="var(--viz-5)"/><>{pts.slice(0,3).map((p,i)=><Segment key={i} from={p} to={pts[i+1]} color="var(--viz-1)" width={3}/>)}</>{pts.slice(1).map((p,i)=><Draggable key={i} value={p} onChange={v=>drag(i,v)} color="var(--viz-1)" r={6} name={`${english ? 'link endpoint' : 'extremo del eslabón'} ${i+1}`}/>)}</Plot>
    </div>
  </Widget>;
}
