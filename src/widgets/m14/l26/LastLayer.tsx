import {useState} from 'react';
import {Widget,Plot,PointMark,Segmented,Readout,num} from '@/widgets/kit';
import data from './last_layer.json';
type Precision='0.1'|'1'|'10'; type Mode='map'|'laplace';
export default function LastLayer(){
 const [prior,setPrior]=useState<Precision>('1'),[mode,setMode]=useState<Mode>('laplace');
 const state=data.states[prior];const p=state[mode];
 const color=(v:number)=>v<.2?'var(--viz-1)':v<.5?'var(--viz-4)':v<.8?'var(--viz-5)':'var(--viz-2)';
 return <Widget layout="bottom" hint="MLP entrenada en dos lunas, características congeladas y GGN completa de la última capa. Para cada precisión se reoptimiza esa capa; azul a naranja indica probabilidad creciente." onReset={()=>{setPrior('1');setMode('laplace')}} controls={<><Segmented label="Predicción" value={mode} onChange={setMode} options={[{value:'map',label:'MAP'},{value:'laplace',label:'Laplace'}]}/><Segmented label="Precisión del prior" value={prior} onChange={setPrior} options={[{value:'0.1',label:'0.1'},{value:'1',label:'1'},{value:'10',label:'10'}]}/></>} readouts={<><Readout label="Puntos de entrenamiento" value={String(data.train.length)}/><Readout label="p(clase 1) en (3, 0)" value={num(p[945],3)}/></>}>
 <Plot x={[-3.3,3.3]} y={[-3.3,3.3]} height={290} xLabel="x₁" yLabel="x₂" equal={false} grid={false} ticks={false} ariaLabel="Probabilidad en dos lunas">{data.grid.map((v,i)=><PointMark key={i} at={[v[0],v[1]]} r={2.8} color={color(p[i])}/>)}{data.train.map((v,i)=><PointMark key={`t${i}`} at={[v[0],v[1]]} r={2.5} color={data.label[i]?'var(--ink)':'var(--viz-surface)'}/>)}</Plot>
 </Widget>
}
