import { useState } from 'react';
import { Widget, Segmented, Readout, Legend, r2 } from '@/widgets/kit';

type Point={t:number;r:number;c:number};
const T=4,H=4,W=4,N=H*W;
const nodes:Point[]=Array.from({length:T*H*W},(_,i)=>({t:Math.floor(i/N),r:Math.floor(i%N/W),c:i%W}));
const xy=(p:Point):[number,number]=>[r2(100+(p.c-p.r)*24+p.t*68),r2(184+(p.c+p.r)*9-p.t*38)];
const same=(a:Point,b:Point)=>a.t===b.t&&a.r===b.r&&a.c===b.c;

/** Parches en proyección isométrica y vecinos de tres esquemas de atención. */
export default function AttentionCube(){
 const [mode,setMode]=useState<'joint'|'divided'|'local'>('joint');
 const [phase,setPhase]=useState<'time'|'space'>('time');const [selected,setSelected]=useState<Point>({t:1,r:1,c:1});
 const visible=(p:Point)=>mode==='joint'?true:mode==='local'?Math.abs(p.t-selected.t)<=1&&Math.abs(p.r-selected.r)<=1&&Math.abs(p.c-selected.c)<=1:
   phase==='time'?p.r===selected.r&&p.c===selected.c:p.t===selected.t;
 const neighbors=nodes.filter(visible).length;
 const total=mode==='joint'?(T*N)**2:mode==='divided'?N*T*T+T*N*N:1000;
 const edges=nodes.flatMap(p=>[[0,1,0],[0,0,1],[1,0,0]].map(([dt,dr,dc])=>({a:p,b:{t:p.t+dt,r:p.r+dr,c:p.c+dc}})).filter(e=>e.b.t<T&&e.b.r<H&&e.b.c<W));
 return <Widget hint="Selecciona un parche. En atención dividida alterna el salto temporal y el espacial; local no envuelve los bordes."
  onReset={()=>{setMode('joint');setPhase('time');setSelected({t:1,r:1,c:1});}}
  controls={<><Segmented label="Patrón" value={mode} onChange={setMode} options={[{value:'joint',label:'Conjunta'},{value:'divided',label:'Dividida'},{value:'local',label:'Local'}]} />
   {mode==='divided'&&<Segmented label="Etapa" value={phase} onChange={setPhase} options={[{value:'time',label:'Tiempo'},{value:'space',label:'Espacio'}]} />}</>}
  readouts={<><Readout label="Parche t/f/c" value={`${selected.t+1}, ${selected.r+1}, ${selected.c+1}`} />
   <Readout label="Claves de esta consulta" value={String(neighbors)} />
   <Readout label="Puntuaciones totales" value={String(total)} /></>}>
  <Legend items={[{label:'seleccionado',color:'var(--viz-5)',kind:'dot'},{label:'claves visibles',color:'var(--viz-1)',kind:'dot'}]} />
  <svg viewBox="0 0 420 260" role="img" aria-label="Cubo de cuatro instantes y parches de cuatro por cuatro" style={{width:'100%',height:'auto',display:'block'}}>
   {edges.map((e,i)=>{const [x1,y1]=xy(e.a),[x2,y2]=xy(e.b);return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--viz-grid)" strokeWidth="1" />;})}
   {nodes.map((p,i)=>{const [x,y]=xy(p),on=visible(p),sel=same(p,selected);return <circle key={i} cx={x} cy={y} r={sel?6:4.5}
    fill={sel?'var(--viz-5)':on?'var(--viz-1)':'var(--ink-3)'} stroke="var(--viz-surface)" strokeWidth="1.5"
    tabIndex={0} role="button" aria-label={`Tiempo ${p.t+1}, fila ${p.r+1}, columna ${p.c+1}`} onClick={()=>setSelected(p)}
    onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(p);}}} />;})}
  </svg>
  <p style={{padding:'0 1rem',color:'var(--ink-2)',fontSize:'.85rem'}}>La cuenta suma productos consulta-clave de una cabeza. No incluye proyecciones ni tokens especiales; la dividida incluye ambas etapas.</p>
 </Widget>;
}
