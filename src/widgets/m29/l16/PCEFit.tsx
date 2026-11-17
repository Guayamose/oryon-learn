import {useState} from 'react';
import {Widget,Plot,Curve,Slider,Segmented,Legend,Readout,num} from '@/widgets/kit';
import data from './data.json';
type Law='uniforme'|'normal';type Method='proyeccion'|'regresion';type Degree='1'|'2'|'3'|'4'|'5'|'6'|'7';
export default function PCEFit(){
 const [law,setLaw]=useState<Law>('uniforme'),[method,setMethod]=useState<Method>('proyeccion'),[degree,setDegree]=useState(2);
 const row=data.fit[law],entry=row.cases[String(degree) as Degree][method],points=(v:number[])=>v.map((y,i)=>[row.x[i],y] as [number,number]),hist=(v:number[])=>v.map((y,i)=>[(i+.5)/6,y] as [number,number]);
 const ymax=Math.max(...entry.hist_true,...entry.hist_fit)*1.1;
 return <Widget layout="bottom" hint="Respuesta exp(0,4x)+0,1x²; proyección gaussiana o regresión con 60 muestras, validación independiente de 100000." onReset={()=>{setLaw('uniforme');setMethod('proyeccion');setDegree(2)}} controls={<><Segmented label="Distribución" value={law} onChange={setLaw} options={[{value:'uniforme',label:'Uniforme'},{value:'normal',label:'Normal'}]}/><Segmented label="Ajuste" value={method} onChange={setMethod} options={[{value:'proyeccion',label:'Proyección'},{value:'regresion',label:'Regresión'}]}/><Slider label="Grado" value={degree} min={1} max={7} step={1} onChange={setDegree}/></>} readouts={<><Readout label="RMSE validación independiente" value={num(entry.rmse,5)}/><Readout label="Fuera del histograma, real / PCE" value={num(100*entry.tail_true,2)+' % / '+num(100*entry.tail_fit,2)+' %'}/></>}>
 <Legend items={[{label:'Respuesta',color:'var(--viz-1)',kind:'line'},{label:'PCE',color:'var(--viz-2)',kind:'dash'}]}/>
 <Plot x={law==='uniforme'?[-1,1]:[-3,3]} y={law==='uniforme'?[0,2]:[-.6,5]} height={190} equal={false} margin={{left:40,right:12,top:10,bottom:20}} ariaLabel="Respuesta y aproximación"><Curve points={points(row.truth)} color="var(--viz-1)"/><Curve points={points(entry.curve)} color="var(--viz-2)" dashed/></Plot>
 <p>Abajo: densidades de histogramas sobre [0,5] para la misma muestra independiente. No se renormalizan las colas omitidas.</p>
 <Plot x={[0,5]} y={[0,ymax]} height={170} equal={false} margin={{left:40,right:12,top:10,bottom:20}} ariaLabel="Histograma de salida y sustituto"><Curve points={hist(entry.hist_true)} color="var(--viz-1)"/><Curve points={hist(entry.hist_fit)} color="var(--viz-2)" dashed/></Plot>
 </Widget>;
}
