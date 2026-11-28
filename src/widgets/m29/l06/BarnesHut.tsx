import {useMemo,useState} from 'react';
import {Widget,Plot,Polygon,PointMark,Slider,Readout,Legend,num} from '@/widgets/kit';
import {evaluate} from './tree';
export default function BarnesHut({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [theta,setTheta]=useState(.6),[index,setIndex]=useState(0),d=useMemo(()=>evaluate(index,theta),[index,theta]);
 const box=(n:{cx:number,cy:number,size:number})=>[[n.cx-n.size/2,n.cy-n.size/2],[n.cx+n.size/2,n.cy-n.size/2],[n.cx+n.size/2,n.cy+n.size/2],[n.cx-n.size/2,n.cy+n.size/2]] as [number,number][];
 return <Widget layout="bottom" hint={en?'Move the pointer near a particle or select its index with the slider. Accepted nodes are colored.':'Mueve el puntero cerca de una partícula o selecciona su índice con el deslizador. Los nodos aceptados se colorean.'} onReset={()=>{setTheta(.6);setIndex(0)}} controls={<><Slider label={en?'Opening angle θ':'Ángulo de apertura θ'} value={theta} min={0} max={1.5} step={.1} onChange={setTheta}/><Slider label={en?'Target particle':'Partícula objetivo'} value={index} min={0} max={79} step={1} onChange={setIndex}/></>} readouts={<><Readout label={en?'Accepted interactions':'Interacciones aceptadas'} value={`${d.count} / 79`}/><Readout label={en?'Opened nodes':'Nodos abiertos'} value={String(d.opened.length)}/><Readout label={en?'Relative acceleration error':'Error relativo de aceleración'} value={num(d.error,5)}/></>}>
 <Legend items={[{label:en?'Accepted node':'Nodo aceptado',color:'var(--viz-2)',kind:'area'},{label:en?'Target':'Objetivo',color:'var(--viz-7)',kind:'dot'},{label:en?'Other particles':'Otras partículas',color:'var(--viz-1)',kind:'dot'}]}/>
 <Plot x={[0,1]} y={[0,1]} equal height={350} axes={false} grid={false} ariaLabel={en?'Barnes–Hut tree and accepted nodes':'Árbol de Barnes-Hut y nodos aceptados'} onHover={p=>{if(!p)return;let best=-1,dist=.025;d.points.forEach((q,i)=>{const z=Math.hypot(q[0]-p[0],q[1]-p[1]);if(z<dist){dist=z;best=i;}});if(best>=0&&best!==index)setIndex(best);}}>
  <g style={{pointerEvents:'none'}}>{d.opened.map((n,i)=><Polygon key={`o${i}`} points={box(n)} fill="var(--viz-surface)" fillOpacity={0} stroke="var(--line)" width={1}/>)}
  {d.accepted.map((n,i)=><Polygon key={`a${i}`} points={box(n)} fill="var(--viz-2)" fillOpacity={.16} stroke="var(--viz-2)" width={1}/>)}
  {d.points.map((p,i)=><PointMark key={i} at={p} r={i===index?6:3} color={i===index?'var(--viz-7)':'var(--viz-1)'}/>)}</g>
 </Plot>
 <p>{en?'Eighty equal masses, synthetic positions with a fixed seed and softening 0.03. A node containing the target is never approximated; θ=0 opens all branches. Gravitational acceleration, force per unit mass, is compared with this particle’s direct sum.':'Ochenta masas iguales, posiciones sintéticas con semilla fija y suavizado 0.03. Un nodo que contiene el objetivo nunca se aproxima; θ=0 abre todas las ramas. Se compara la aceleración gravitatoria, fuerza por unidad de masa, con la suma directa de esta partícula.'}</p>
 </Widget>;
}
