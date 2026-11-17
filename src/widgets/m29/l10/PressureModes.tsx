import {useState} from 'react';
import {Widget,Plot,Polygon,PointMark,Segmented,Readout,num} from '@/widgets/kit';
import raw from './data.json';
type Degree='1'|'2';
export default function PressureModes(){
 const [degree,setDegree]=useState<Degree>('1'),[view,setView]=useState<'mode'|'cavity'>('mode'),d=raw.inf_sup[degree];
 const values=view==='mode'?d.mode:d.pressure,scale=Math.max(...values.map(Math.abs))||1;
 return <Widget layout="bottom" hint="Compara los modos de presión y el cálculo de cavidad en dos pares de elementos." onReset={()=>{setDegree('1');setView('mode')}} controls={<><Segmented label="Par velocidad-presión" value={degree} onChange={setDegree} options={[{value:'1',label:'P1-P1'},{value:'2',label:'P2-P1'}]}/><Segmented label="Vista" value={view} onChange={setView} options={[{value:'mode',label:'Modo de presión'},{value:'cavity',label:'Cavidad Stokes'}]}/></>} readouts={<><Readout label="Modos nulos en esta malla" value={String(d.zeros)}/><Readout label="Primer autovalor positivo" value={num(d.first_positive,5)}/><Readout label="Residuo relativo de cavidad" value={(d.residual/d.rhs).toExponential(2)}/></>}>
 <Plot x={[-.05,1.05]} y={[-.05,1.05]} equal height={300} axes={false} grid={false} ariaLabel="Presión o modo calculado">{d.triangles.map((t,i)=><Polygon key={i} points={t.map(j=>d.points[j] as [number,number])} fill="var(--viz-surface)" fillOpacity={0} stroke="var(--line)"/>)}{d.points.map((p,i)=><PointMark key={i} at={p as [number,number]} r={3+5*Math.abs(values[i])/scale} color={values[i]>=0?'var(--viz-1)':'var(--viz-2)'}/>)}</Plot>
 <p>Azul y naranja indican signos opuestos y cada vista se normaliza por su propia amplitud. P1-P1 muestra un modo nulo no constante o el resultado de mínimos cuadrados para la cavidad singular, cuyo residuo no es cero. P2-P1 muestra el primer modo positivo o la presión de Stokes; ambas cavidades fijan un nodo de presión y usan tapa suave.</p>
 </Widget>;
}
