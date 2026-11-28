import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Readout, r2 } from '@/widgets/kit';
import { radon, type Point } from './geometry';
const initial:Point[]=[{x:.15,y:.2},{x:.85,y:.25},{x:.75,y:.8},{x:.25,y:.75}];
const X=(v:number)=>r2(20+360*v),Y=(v:number)=>r2(380-360*v);
export default function RadonPartition({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [points,setPoints]=useState(initial), partition=radon(points);
  const drag=(e:React.PointerEvent<SVGCircleElement>,i:number)=>{if(!e.buttons)return;const r=e.currentTarget.ownerSVGElement!.getBoundingClientRect();const x=Math.max(.02,Math.min(.98,Math.round(((e.clientX-r.left)/r.width*400-20)/360*50)/50)),y=Math.max(.02,Math.min(.98,Math.round((380-(e.clientY-r.top)/r.height*400)/360*50)/50));setPoints(old=>old.map((p,j)=>i===j?{x,y}:p));};
  const key=(e:React.KeyboardEvent<SVGCircleElement>,i:number)=>{const d:Record<string,[number,number]>={ArrowLeft:[-.02,0],ArrowRight:[.02,0],ArrowUp:[0,.02],ArrowDown:[0,-.02]};if(!d[e.key])return;e.preventDefault();const [dx,dy]=d[e.key];setPoints(old=>old.map((p,j)=>i===j?{x:Math.max(.02,Math.min(.98,r2(p.x+dx))),y:Math.max(.02,Math.min(.98,r2(p.y+dy)))}:p));};
  return <Widget locale={locale} onReset={()=>setPoints(initial)} hint={tr("Arrastra un punto o selecciónalo y usa las flechas. La intersección certifica que no hay separación estricta.", "Drag a point or select it and use the arrow keys. The intersection certifies that there is no strict separation.")}
    readouts={<><Readout label={tr("Grupo azul", "Blue group")} value={partition?points.map((_,i)=>partition.mask&(1<<i)?i+1:null).filter(Boolean).join(', '):tr("no encontrado", "not found")}/><Readout label={tr("Grupo naranja", "Orange group")} value={partition?points.map((_,i)=>partition.mask&(1<<i)?null:i+1).filter(Boolean).join(', '):tr("no encontrado", "not found")}/><Readout label={tr("Envolventes", "Hulls")} value={partition?tr("se cortan", "intersect"):tr("sin certificado", "no certificate")} emphasis/></>}>
    <svg viewBox="0 0 400 400" style={{width:'100%',maxWidth:480,touchAction:'none'}} role="img" aria-label={tr("Dos envolventes convexas y su punto de intersección", "Two convex hulls and their intersection")}>
      <rect x="20" y="20" width="360" height="360" fill="var(--viz-surface)" stroke="var(--viz-axis)"/>
      {partition&&[partition.A,partition.B].map((H,i)=>H.length>1?<polygon key={i} points={H.map(p=>`${X(p.x)},${Y(p.y)}`).join(' ')} fill={`var(--viz-${i+1})`} fillOpacity="0.15" stroke={`var(--viz-${i+1})`} strokeWidth="3"/>:null)}
      {partition&&<circle cx={X(partition.hit.x)} cy={Y(partition.hit.y)} r="7" fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth="2"/>}
      {points.map((p,i)=><g key={i}><circle cx={X(p.x)} cy={Y(p.y)} r="10" fill={partition&&(partition.mask&(1<<i))?'var(--viz-1)':'var(--viz-2)'} tabIndex={0} role="button" aria-label={`${tr("Punto", "Point")} ${i+1}, ${tr("mover con flechas", "move with arrow keys")}`} onKeyDown={e=>key(e,i)} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag(e,i);}} onPointerMove={e=>drag(e,i)}/><text x={X(p.x)+12} y={Y(p.y)-8} fill="var(--ink-2)" fontSize="13">{i+1}</text></g>)}
    </svg><div style={{fontSize:13,color:'var(--ink-2)'}}>{tr("Azul y naranja: grupos de Radon; verde: punto común a sus envolventes.", "Blue and orange: Radon groups; green: common point of their hulls.")}</div>
  </Widget>;
}
