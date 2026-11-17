import { useState } from 'react';
import { Widget,Plot,PointMark,Segmented,Readout,Legend } from '@/widgets/kit';
import data from './funnel.json';
type Key='0.1'|'0.2'|'0.4';
export default function FunnelDivergence(){
 const [eps,setEps]=useState<Key>('0.2'),all=data[eps],visible=all.filter(p=>p.v>=-6&&p.v<=10&&Math.abs(p.x)<=8),div=all.filter(p=>p.div).length;
 return <Widget layout="bottom" hint="HMC de paso fijo, 15 pasos y semilla 2323; se marcan las transiciones con |ΔH| > 1000 o energía no finita. La figura omite puntos fuera de la ventana y no afirma convergencia." onReset={()=>setEps('0.2')} controls={<Segmented label="Paso ε" value={eps} onChange={setEps} options={[{value:'0.1',label:'0.1'},{value:'0.2',label:'0.2'},{value:'0.4',label:'0.4'}]}/>} readouts={<><Readout label="Divergencias" value={String(div)}/><Readout label="Transiciones guardadas" value={String(all.length)}/><Readout label="Fuera de ventana" value={String(all.length-visible.length)}/></>}>
 <Legend items={[{label:'Estado tras transición',color:'var(--viz-1)',kind:'dot'},{label:'Transición divergente',color:'var(--viz-8)',kind:'dot'}]}/>
 <Plot x={[-6,10]} y={[-8,8]} equal={false} height={280} xLabel="v" yLabel="x₁" ariaLabel="Muestras y divergencias del embudo"><g opacity={.7}>{visible.filter(p=>!p.div).map((p,i)=><PointMark key={`a${i}`} at={[p.v,p.x]} color="var(--viz-1)" r={2.2}/>)}</g>{visible.filter(p=>p.div).map((p,i)=><PointMark key={`d${i}`} at={[p.v,p.x]} color="var(--viz-8)" r={5}/>)}</Plot>
 </Widget>;
}
