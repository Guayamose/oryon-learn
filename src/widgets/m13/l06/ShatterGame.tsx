import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, r2 } from '@/widgets/kit';
import { halfspace, rectangle, disk, convex, type Point } from './geometry';
type Kind='half'|'rect'|'disk'|'convex';
const initial:Point[]=[{x:.2,y:.2},{x:.8,y:.2},{x:.8,y:.8},{x:.2,y:.8},{x:.5,y:.35},{x:.4,y:.7}];
const X=(a:number)=>r2(20+360*a),Y=(a:number)=>r2(380-360*a);
export default function ShatterGame(){
  const [pts,setPts]=useState(initial),[n,setN]=useState(4),[kind,setKind]=useState<Kind>('half'),[mask,setMask]=useState(5);
  const points=pts.slice(0,n), m=mask%(1<<n), results=useMemo(()=>Array.from({length:1<<n},(_,i)=>kind==='half'?halfspace(points,i):kind==='rect'?rectangle(points,i):kind==='disk'?disk(points,i):convex(points,i)),[pts,n,kind]);
  const good=results.filter(Boolean).length, witness=results[m] as any;
  const drag=(e:React.PointerEvent<SVGCircleElement>,i:number)=>{if(!e.buttons)return;const r=e.currentTarget.ownerSVGElement!.getBoundingClientRect();const x=Math.max(.02,Math.min(.98,Math.round(((e.clientX-r.left)/r.width*400-20)/360*50)/50)),y=Math.max(.02,Math.min(.98,Math.round((380-(e.clientY-r.top)/r.height*400)/360*50)/50));setPts(old=>old.map((p,j)=>i===j?{x,y}:p));};
  const key=(e:React.KeyboardEvent<SVGCircleElement>,i:number)=>{const d:Record<string,[number,number]>={ArrowLeft:[-.02,0],ArrowRight:[.02,0],ArrowUp:[0,.02],ArrowDown:[0,-.02]};if(!d[e.key])return;e.preventDefault();const [dx,dy]=d[e.key];setPts(old=>old.map((p,j)=>i===j?{x:Math.max(.02,Math.min(.98,r2(p.x+dx))),y:Math.max(.02,Math.min(.98,r2(p.y+dy)))}:p));};
  return <Widget onReset={()=>{setPts(initial);setN(4);setKind('half');setMask(5);}} hint="Arrastra puntos o selecciónalos y usa las flechas; elige la clase y un etiquetado. El disco se decide numéricamente en una cuadrícula."
    controls={<><Segmented label="Clase" value={kind} onChange={setKind} options={[{value:'half',label:'Semiplano'},{value:'rect',label:'Rectángulo'},{value:'disk',label:'Disco'},{value:'convex',label:'Convexo'}]}/><Slider label="Puntos" min={3} max={6} step={1} value={n} onChange={v=>{setN(v);setMask(0);}}/><div style={{fontSize:13,margin:'8px 0'}}>Etiquetados: pulsa una celda</div><div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',gap:3}}>{results.map((r,i)=><button key={i} type="button" aria-label={`Etiquetado ${i}, ${r?'posible':kind==='disk'?'no encontrado':'imposible'}`} onClick={()=>setMask(i)} style={{padding:'5px 0',fontSize:11,border:i===m?'2px solid var(--ink)':'1px solid var(--viz-axis)',borderRadius:3,color:'var(--ink)',background:r?'var(--viz-surface)':'var(--viz-grid)'}}>{i}</button>)}</div></>}
    readouts={<><Readout label="Etiquetados realizados" value={`${good} / ${1<<n}`} emphasis/><Readout label="¿Fragmenta estos puntos?" value={good===(1<<n)?'sí':kind==='disk'?'sin confirmar':'no'}/><Readout label="Etiqueta elegida" value={witness?'posible':kind==='disk'?'no encontrado':'imposible'}/></>}>
    <svg viewBox="0 0 400 400" style={{width:'100%',maxWidth:480,touchAction:'none'}} role="img" aria-label="Puntos y testigo de la clase elegida">
      <rect x="20" y="20" width="360" height="360" fill="var(--viz-surface)" stroke="var(--viz-axis)"/>
      {witness&&kind==='half'&&witness.nx!==undefined&&<line x1={X(witness.t*witness.nx-2*witness.ny)} y1={Y(witness.t*witness.ny+2*witness.nx)} x2={X(witness.t*witness.nx+2*witness.ny)} y2={Y(witness.t*witness.ny-2*witness.nx)} stroke="var(--viz-1)" strokeWidth="2"/>}
      {witness&&kind==='rect'&&witness.l!==undefined&&<rect x={X(witness.l)} y={Y(witness.t)} width={r2(360*(witness.r-witness.l))} height={r2(360*(witness.t-witness.b))} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>}
      {witness&&kind==='disk'&&witness.cx!==undefined&&<circle cx={X(witness.cx)} cy={Y(witness.cy)} r={r2(360*witness.r)} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>}
      {witness&&kind==='convex'&&witness.H?.length>1&&<polygon points={witness.H.map((p:Point)=>`${X(p.x)},${Y(p.y)}`).join(' ')} fill="var(--viz-1)" fillOpacity="0.1" stroke="var(--viz-1)" strokeWidth="2"/>}
      {points.map((p,i)=><g key={i}><circle cx={X(p.x)} cy={Y(p.y)} r="10" fill={m&(1<<i)?'var(--viz-1)':'var(--viz-2)'} stroke="var(--viz-surface)" strokeWidth="2" tabIndex={0} role="button" aria-label={`Punto ${i+1}, mover con flechas`} onKeyDown={e=>key(e,i)} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag(e,i);}} onPointerMove={e=>drag(e,i)}/><text x={X(p.x)+12} y={Y(p.y)-8} fill="var(--ink-2)" fontSize="13">{i+1}</text></g>)}
    </svg><div style={{fontSize:13,color:'var(--ink-2)'}}>Azul: etiqueta 1; naranja: 0. Los testigos vacíos o constantes no necesitan frontera. Para una envolvente degenerada se entiende un entorno convexo pequeño.</div>
  </Widget>;
}
