import {useState} from 'react';
import {Widget,Plot,PointMark,Polygon,Slider,Segmented,Readout,num} from '@/widgets/kit';
import data from './data.json';
type Kind='random'|'sobol'|'halton';
export default function PointSets(){
 const [kind,setKind]=useState<Kind>('sobol'),[n,setN]=useState(64),[x,setX]=useState(.5),[y,setY]=useState(.5);
 const p=data.points[kind].slice(0,n),count=p.filter(q=>q[0]<x&&q[1]<y).length,local=count/n-x*y;
 return <Widget layout="bottom" hint="Ajusta la caja anclada en el origen y el número de puntos; la diferencia mostrada corresponde solo a esa caja." onReset={()=>{setKind('sobol');setN(64);setX(.5);setY(.5)}} controls={<><Segmented label="Secuencia" value={kind} onChange={setKind} options={[{value:'random',label:'Aleatoria'},{value:'halton',label:'Halton'},{value:'sobol',label:'Sobol'}]}/><Slider label="Número de puntos" value={n} min={1} max={256} step={1} onChange={setN}/><Slider label="Ancho de caja" value={x} min={0} max={1} step={.05} onChange={setX}/><Slider label="Alto de caja" value={y} min={0} max={1} step={.05} onChange={setY}/></>} readouts={<><Readout label="Puntos dentro" value={String(count)}/><Readout label="Proporción menos área" value={num(local,4)}/><Readout label="N potencia de dos" value={(n&(n-1))===0?'sí':'no'}/></>}>
 <Plot x={[-.03,1.03]} y={[-.03,1.03]} equal height={300} axes={false} grid={false} ariaLabel="Puntos y caja anclada"><Polygon points={[[0,0],[1,0],[1,1],[0,1]]} fill="var(--viz-surface)" fillOpacity={0} stroke="var(--ink-3)" width={1}/><Polygon points={[[0,0],[x,0],[x,y],[0,y]]} fill="var(--viz-2)" fillOpacity={.12} stroke="var(--viz-2)"/>{p.map((q,i)=><PointMark key={i} at={q as [number,number]} r={3} color="var(--viz-1)"/>)}</Plot>
 <p>La diferencia de una caja no es la discrepancia estrella completa: esta es el supremo sobre todas las cajas ancladas. En las dos primeras dimensiones usadas aquí, la red Sobol de 2ᵐ puntos tiene un punto en cada caja diádica elemental de área 2⁻ᵐ.</p>
 </Widget>;
}
