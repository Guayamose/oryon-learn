import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,Plot,Curve,PointMark,Legend} from '@/widgets/kit';
import {twin} from './twin';
export default function TwinCycle(){
 const [stride,setStride]=useState(4),[frequency,setFrequency]=useState(2),[noise,setNoise]=useState(1),[cycle,setCycle]=useState(8);
 const rows=useMemo(()=>twin(stride,frequency,noise),[stride,frequency,noise]),row=rows[cycle-1],last=row.observations[row.observations.length-1];
 const points=(a:number[])=>a.map((v,i)=>[i,v] as [number,number]);
 const all=[...row.truth,...row.a3,...row.a4,...last.y],lo=Math.min(...all)-1,hi=Math.max(...all)+1;
 return <Widget layout="bottom" hint="Cambia sensores y frecuencia; recorre ocho ventanas y compara el error en todo el estado." onReset={()=>{setStride(4);setFrequency(2);setNoise(1);setCycle(8);}} controls={<><Slider label="Separación de sensores" min={2} max={5} step={1} value={stride} onChange={setStride}/><Slider label="Pasos entre observaciones" min={2} max={4} step={2} value={frequency} onChange={setFrequency}/><Slider label="Desviación del ruido" min={.2} max={2} step={.2} value={noise} onChange={setNoise}/><Slider label="Ventana" min={1} max={8} step={1} value={cycle} onChange={setCycle}/></>} readouts={<><Readout label="RMSE 3D-Var" value={row.e3.toFixed(3)}/><Readout label="RMSE 4D-Var" value={row.e4.toFixed(3)}/><Readout label="Coste 4D inicial → final" value={row.first.toFixed(2)+' → '+row.last.toFixed(2)}/><Readout label="Iteraciones 4D" value={String(row.iterations)}/></>}>
 <Plot x={[-.5,19.5]} y={[lo,hi]} equal={false} height={260} margin={{left:35,right:14}} grid="major" axes xLabel="índice" yLabel="estado" ariaLabel="Verdad, observaciones y análisis de Lorenz-96"><Curve points={points(row.truth)} color="var(--ink-2)" dashed/><Curve points={points(row.a3)} color="var(--viz-2)"/><Curve points={points(row.a4)} color="var(--viz-1)" width={3}/>{last.indices.map((i,j)=><PointMark key={i} at={[i,last.y[j]]} color="var(--viz-5)" r={5}/>)}</Plot>
 <Legend items={[{label:'verdad',color:'var(--ink-2)',kind:'dash'},{label:'3D-Var',color:'var(--viz-2)',kind:'line'},{label:'4D-Var',color:'var(--viz-1)',kind:'line'},{label:'observaciones finales',color:'var(--viz-5)',kind:'dot'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Experimento sintético Lorenz-96 de 20 variables, RK4 con paso 0.05 y semilla 47. Los métodos ven los mismos datos, con fondo B=4I y R=σ²I. 3D-Var actualiza en cada observación; 4D-Var ajusta el inicio de cada ventana de cuatro pasos mediante su adjunto discreto y hasta 35 pasos de descenso. El error usa también posiciones no observadas y depende de esta realización.</p>
 </Widget>;
}
