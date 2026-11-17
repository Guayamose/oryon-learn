import {useState} from 'react';
import {Widget,Plot,PointMark,Draggable,Slider,Segmented,Readout,num,type Vec2} from '@/widgets/kit';
import data from './ray.json';
type Method='mlp'|'ensemble'|'sngp';type Angle='0'|'45'|'90'|'135';
export default function RayConfidence(){
 const [method,setMethod]=useState<Method>('mlp'),[angle,setAngle]=useState<Angle>('0'),[radius,setRadius]=useState(2);
 const rad=Number(angle)*Math.PI/180,point:Vec2=[radius*Math.cos(rad),radius*Math.sin(rad)],index=Math.round(radius*10),rs=data.rays[angle];
 const conf=(p:number)=>Math.max(p,1-p);const color=(p:number)=>p<.2?'var(--viz-1)':p<.5?'var(--viz-4)':p<.8?'var(--viz-5)':'var(--viz-2)';
 const change=(v:Vec2)=>setRadius(Math.round(Math.max(0,Math.min(7,v[0]*Math.cos(rad)+v[1]*Math.sin(rad)))*10)/10);
 return <Widget layout="bottom" hint="Modelos entrenados en dos lunas; la cabeza SNGP usa 64 características de Fourier y una aproximación de Laplace. Azul a naranja: probabilidad de clase 1. La distancia en características puede colapsar y no garantiza confianza uniforme." onReset={()=>{setMethod('mlp');setAngle('0');setRadius(2)}} controls={<><Segmented label="Mapa" value={method} onChange={setMethod} options={[{value:'mlp',label:'MLP'},{value:'ensemble',label:'Ensemble'},{value:'sngp',label:'SNGP'}]}/><Segmented label="Rayo" value={angle} onChange={setAngle} options={['0','45','90','135'].map(v=>({value:v as Angle,label:`${v}°`}))}/><Slider label="Distancia en el rayo" min={0} max={7} step={.1} value={radius} onChange={setRadius}/></>} readouts={<><Readout label="Confianza MLP" value={num(conf(rs.mlp[index]),3)}/><Readout label="Confianza ensemble" value={num(conf(rs.ensemble[index]),3)}/><Readout label="Confianza SNGP" value={num(conf(rs.sngp[index]),3)}/></>}>
 <Plot x={[-7.2,7.2]} y={[-7.2,7.2]} height={290} equal={false} grid={false} ticks={false} xLabel="x₁" yLabel="x₂" ariaLabel="Probabilidad y punto de prueba">{data.grid.map((p,i)=><PointMark key={i} at={[p[0],p[1]]} r={2.7} color={color(data.heat[method][i])}/>)}{data.x.map((p,i)=><PointMark key={`d${i}`} at={[p[0],p[1]]} r={2} color={data.y[i]?'var(--ink)':'var(--viz-surface)'}/>)}<Draggable name="Punto de prueba" value={point} onChange={change} constrain={v=>{const r=Math.max(0,Math.min(7,v[0]*Math.cos(rad)+v[1]*Math.sin(rad)));return [r*Math.cos(rad),r*Math.sin(rad)];}} r={7} color="var(--viz-3)"/></Plot>
 </Widget>
}
