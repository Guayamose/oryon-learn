import {useMemo,useState} from 'react';
import {Widget,Plot,Slider,Segmented,Readout,PointMark} from '@/widgets/kit';
import {usePlot} from '@/widgets/kit/Plot';
import {n,size,neighbors,pattern} from './sparsity';
function Grid({selected}:{selected:number}){const {sx,sy}=usePlot();const nearby=neighbors(selected);return <g>{Array.from({length:size},(_,i)=>{const x=i%n,y=Math.floor(i/n);return <rect key={i} x={sx(x)} y={sy(y+1)} width={sx(x+1)-sx(x)} height={sy(y)-sy(y+1)} stroke="var(--line)" fill={i===selected?'var(--viz-2)':nearby.includes(i)?'var(--viz-1)':'var(--viz-surface)'}/>;})}</g>;}
export default function Stencil(){
 const [kind,setKind]=useState<'lex'|'redblack'|'rcm'>('lex'),[node,setNode]=useState(1);const data=useMemo(()=>pattern(kind),[kind]);const old=data.order[node-1];
 return <Widget layout="bottom" hint="Cambia la numeración y selecciona una fila para ver sus vecinos y el patrón disperso." onReset={()=>{setKind('lex');setNode(1)}} controls={<><Segmented label="Orden" value={kind} onChange={setKind} options={[{value:'lex',label:'Lexicográfico'},{value:'redblack',label:'Rojo-negro'},{value:'rcm',label:'RCM'}]}/><Slider label="Fila de la matriz" value={node} min={1} max={size} step={1} onChange={setNode}/></>} readouts={<><Readout label="Semiancho de banda" value={String(data.bandwidth)}/><Readout label="No ceros de A" value={String(data.edges.length)}/><Readout label="No ceros de L" value={String(data.nnzL)}/><Readout label="Relleno en L" value={String(data.fill)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 15rem),1fr))',gap:'1rem'}}><div><strong>Esténcil de la fila {node}</strong><Plot x={[0,n]} y={[0,n]} height={240} equal axes={false} grid={false} ariaLabel="Nodo seleccionado y sus vecinos"><Grid selected={old}/></Plot></div><div><strong>Patrón de la matriz</strong><Plot x={[0,size]} y={[0,size]} height={240} equal axes={false} grid={false} ariaLabel="Patrón disperso"><>{data.edges.map(([i,j])=><PointMark key={`${i}-${j}`} at={[j+.5,size-i-.5]} r={2} color={i===node-1?'var(--viz-2)':'var(--viz-1)'}/>)}</></Plot></div></div>
 <p>RCM es Cuthill–McKee inverso. El relleno es simbólico para Cholesky sin pivoteo de la matriz definida positiva: cuenta nuevas posiciones bajo la diagonal, no tiempo ni memoria medidos.</p>
 </Widget>;
}
