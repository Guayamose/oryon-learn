import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart,num} from '@/widgets/kit';
const eps=.001;
const h=(x:number)=>Math.sign(x)*(Math.sqrt(Math.abs(x)+1)-1)+eps*x;
const inverse=(y:number)=>Math.sign(y)*(((Math.sqrt(1+4*eps*(Math.abs(y)+1+eps))-1)/(2*eps))**2-1);
export default function ValueTransform(){const [x,setX]=useState(25),[prediction,setPrediction]=useState(0);
 const transformed=h(x),clipped=Math.max(-10,Math.min(10,transformed)),lo=Math.floor(clipped),hi=Math.min(10,lo+1),frac=clipped-lo;
 const weights=Array.from({length:21},(_,i)=>{const a=i-10;return (a===lo?1-frac:0)+(a===hi?frac:0)});
 const curve=useMemo(()=>Array.from({length:401},(_,i)=>{const z=-200+i;return {z,plain:z,scaled:h(z)}}),[]);
 return <Widget hint="Las regresiones muestran gradientes respecto a sus salidas en escalas distintas; el soporte se recorta a [−10, 10]."
 onReset={()=>{setX(25);setPrediction(0)}} controls={<><Slider label="Valor original" value={x} min={-200} max={200} step={1} onChange={setX}/><Slider label="Salida de red" value={prediction} min={-10} max={10} step={.5} onChange={setPrediction}/></>}
 readouts={<><Readout label="h(x) / inversa" value={num(transformed,3)+' / '+num(inverse(transformed),2)}/><Readout label="Gradiente sin / con h" value={num(prediction-x,2)+' / '+num(prediction-transformed,2)}/><Readout label="Valor transformado recortado" value={num(clipped,3)}/></>}>
 <LineChart series={[{name:'Identidad',points:curve.map(v=>[v.z,v.plain] as [number,number]),color:'var(--ink-2)'},{name:'h',points:curve.map(v=>[v.z,v.scaled] as [number,number]),color:'var(--viz-1)'}]} x={{label:'valor original'}} y={{label:'escala'}} height={200}/>
 <LineChart series={[{name:'Objetivo categórico',points:weights.map((v,i)=>[i-10,v] as [number,number]),color:'var(--viz-2)'}]} x={{label:'átomo transformado',domain:[-10,10]}} y={{label:'peso',domain:[0,1]}} height={190}/></Widget>;
}
