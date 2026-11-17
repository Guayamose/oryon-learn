import { useState } from 'react';
import { Widget, Readout, r2 } from '@/widgets/kit';
import { radon, type Point } from './geometry';
const initial:Point[]=[{x:.15,y:.2},{x:.85,y:.25},{x:.75,y:.8},{x:.25,y:.75}];
const X=(v:number)=>r2(20+360*v),Y=(v:number)=>r2(380-360*v);
export default function RadonPartition(){
  const [points,setPoints]=useState(initial), partition=radon(points);
  const drag=(e:React.PointerEvent<SVGCircleElement>,i:number)=>{if(!e.buttons)return;const r=e.currentTarget.ownerSVGElement!.getBoundingClientRect();const x=Math.max(.02,Math.min(.98,Math.round(((e.clientX-r.left)/r.width*400-20)/360*50)/50)),y=Math.max(.02,Math.min(.98,Math.round((380-(e.clientY-r.top)/r.height*400)/360*50)/50));setPoints(old=>old.map((p,j)=>i===j?{x,y}:p));};
  const key=(e:React.KeyboardEvent<SVGCircleElement>,i:number)=>{const d:Record<string,[number,number]>={ArrowLeft:[-.02,0],ArrowRight:[.02,0],ArrowUp:[0,.02],ArrowDown:[0,-.02]};if(!d[e.key])return;e.preventDefault();const [dx,dy]=d[e.key];setPoints(old=>old.map((p,j)=>i===j?{x:Math.max(.02,Math.min(.98,r2(p.x+dx))),y:Math.max(.02,Math.min(.98,r2(p.y+dy)))}:p));};
  return <Widget onReset={()=>setPoints(initial)} hint="Arrastra un punto o selecciónalo y usa las flechas. La intersección certifica que no hay separación estricta."
    readouts={<><Readout label="Grupo azul" value={partition?points.map((_,i)=>partition.mask&(1<<i)?i+1:null).filter(Boolean).join(', '):'no encontrado'}/><Readout label="Grupo naranja" value={partition?points.map((_,i)=>partition.mask&(1<<i)?null:i+1).filter(Boolean).join(', '):'no encontrado'}/><Readout label="Envolventes" value={partition?'se cortan':'sin certificado'} emphasis/></>}>
    <svg viewBox="0 0 400 400" style={{width:'100%',maxWidth:480,touchAction:'none'}} role="img" aria-label="Dos envolventes convexas y su punto de intersección">
      <rect x="20" y="20" width="360" height="360" fill="var(--viz-surface)" stroke="var(--viz-axis)"/>
      {partition&&[partition.A,partition.B].map((H,i)=>H.length>1?<polygon key={i} points={H.map(p=>`${X(p.x)},${Y(p.y)}`).join(' ')} fill={`var(--viz-${i+1})`} fillOpacity="0.15" stroke={`var(--viz-${i+1})`} strokeWidth="3"/>:null)}
      {partition&&<circle cx={X(partition.hit.x)} cy={Y(partition.hit.y)} r="7" fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth="2"/>}
      {points.map((p,i)=><g key={i}><circle cx={X(p.x)} cy={Y(p.y)} r="10" fill={partition&&(partition.mask&(1<<i))?'var(--viz-1)':'var(--viz-2)'} tabIndex={0} role="button" aria-label={`Punto ${i+1}, mover con flechas`} onKeyDown={e=>key(e,i)} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag(e,i);}} onPointerMove={e=>drag(e,i)}/><text x={X(p.x)+12} y={Y(p.y)-8} fill="var(--ink-2)" fontSize="13">{i+1}</text></g>)}
    </svg><div style={{fontSize:13,color:'var(--ink-2)'}}>Azul y naranja: grupos de Radon; verde: punto común a sus envolventes.</div>
  </Widget>;
}
