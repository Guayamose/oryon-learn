import {useState} from 'react';
import {Widget,Slider,Readout,Plot,Curve,PointMark,Legend} from '@/widgets/kit';
import {assets} from './assets';
export default function DEIMSelection(){
 const [k,setK]=useState(3),d=assets.deim;
 return <Widget layout="bottom" hint="Añade índices voraces y observa el interpolante y su error para este perfil." onReset={()=>setK(3)} controls={<Slider label="Puntos DEIM" min={1} max={12} step={1} value={k} onChange={setK}/>} readouts={<><Readout label="Error relativo de interpolación" value={d.errors[k-1].toFixed(4)}/><Readout label="Último índice de malla" value={String(d.indices[k-1])}/></>}>
 <Plot x={[0,1]} y={[-.4,1.1]} equal={false} height={260} margin={{left:35,right:14}} grid="major" axes xLabel="posición" ariaLabel="Interpolación y puntos DEIM"><Curve points={assets.x.map((x,i)=>[x,d.target[i]])} color="var(--ink-2)" dashed/><Curve points={assets.x.map((x,i)=>[x,d.approx[k-1][i]])} color="var(--viz-1)" width={3}/>{d.indices.slice(0,k).map(i=><PointMark key={i} at={[assets.x[i],d.target[i]]} color="var(--viz-2)" r={5}/>)}</Plot>
 <Legend items={[{label:'no linealidad',color:'var(--ink-2)',kind:'dash'},{label:'interpolante DEIM',color:'var(--viz-1)',kind:'line'},{label:'puntos evaluados',color:'var(--viz-2)',kind:'dot'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>La base procede de cuadrados de los perfiles móviles de la figura anterior. Los índices son voraces y la curva se calcula resolviendo el sistema interpolante. El error de un perfil no tiene por qué disminuir en cada paso: la interpolación oblicua no es una proyección ortogonal.</p>
 </Widget>;
}
