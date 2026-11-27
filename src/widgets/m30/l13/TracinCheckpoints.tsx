import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './logistic-data.json';
const sigmoid=(z:number)=>1/(1+Math.exp(-z));
const dot=(a:number[],b:number[])=>a.reduce((s,v,j)=>s+v*b[j],0);
const gradient=(t:number[],x:number[],y:number)=>x.map(v=>v*(sigmoid(dot(t,x))-y));
/** Suma productos de gradientes en checkpoints realmente guardados de una logística. */
export default function TracinCheckpoints(){
  const [i,setI]=useState(49),[step,setStep]=useState(10);
  const train=data.X[i],truth=data.y[i],probe=data.test,points:[number,number][]=[];let sum=0,self=0;
  data.checkpoints.slice(0,step+1).forEach((t,k)=>{const a=gradient(t,train,truth),b=gradient(t,probe,data.test_label);sum+=data.rate*dot(a,b);self+=data.rate*dot(a,a);points.push([k,sum])});
  return <Widget layout="bottom" hint="Elige un ejemplo y avanza por los checkpoints guardados. La autoinfluencia alta también puede corresponder a un punto legítimo raro."
    onReset={()=>{setI(49);setStep(10)}} controls={<><Slider label="Ejemplo de entrenamiento" value={i} min={0} max={79} step={1} onChange={setI}/><Slider label="Checkpoint" value={step} min={0} max={10} step={1} onChange={setStep}/></>}
    readouts={<><Readout label="Etiqueta volteada a propósito" value={data.flips.includes(i)?'Sí':'No'}/><Readout label="TracIn acumulado" value={num(sum,4)}/><Readout label="Autoinfluencia acumulada" value={num(self,4)}/></>}>
    <LineChart series={[{name:'Producto acumulado',points,color:'var(--viz-1)'}]} x={{label:'Checkpoint',domain:[0,10]}} y={{label:'TracIn'}} height={260}/>
  </Widget>;
}
