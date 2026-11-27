import { useState } from 'react';
import { Widget, Slider, Toggle, BarChart, Readout, num } from '@/widgets/kit';

/** Un flujo de juguete suma escrituras deterministas y muestra la lectura de salida. */
export default function ResidualBus() {
  const [depth,setDepth]=useState(3);const [attention,setAttention]=useState(true);const [mlp,setMlp]=useState(true);
  let x=[0.6,-0.4,0.2,0.1];
  for(let i=0;i<depth;i++){
    const a=[x[1],x[2],x[3],x[0]].map(v=>0.25*v);
    if(attention)x=x.map((v,j)=>v+a[j]);
    if(mlp)x=x.map((v,j)=>v+0.2*Math.tanh(v+(j-1.5)*0.2));
  }
  const logit=x[0]-x[1]+0.5*x[2];
  return <Widget hint="Avanza por los bloques y desactiva una rama; la lectura usa un modelo explícito de juguete." onReset={()=>{setDepth(3);setAttention(true);setMlp(true);}}
    controls={<><Slider label="Bloques aplicados" min={0} max={6} step={1} value={depth} onChange={setDepth}/><Toggle label="Escritura de atención" checked={attention} onChange={setAttention}/><Toggle label="Escritura del MLP" checked={mlp} onChange={setMlp}/></>}
    readouts={<><Readout label="Logit de lectura" value={num(logit,3)}/><Readout label="Predicción de dos clases" value={logit>=0?'A':'B'}/></>}>
    <BarChart data={x.map((value,i)=>({label:`x${i+1}`,value}))} y={{label:'Componente'}} height={260}/>
  </Widget>;
}
