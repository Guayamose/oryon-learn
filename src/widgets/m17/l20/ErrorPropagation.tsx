import {useState} from 'react';
import {Widget,Slider,Segmented,LineChart,Readout,num} from '@/widgets/kit';
import recorded from './hmm-recorded.json';

export default function ErrorPropagation(){
  const [model,setModel]=useState('teacher'),[position,setPosition]=useState(4);
  const i=model==='teacher'?0:1, x=(a:number[])=>a.map((v,j)=>[j+1,v] as [number,number]);
  const a=recorded.curves[i][position-1], b=recorded.ordinary[i],c=recorded.real[i];
  return <Widget layout="bottom" hint="Datos medidos en 128 trayectorias de un HMM conocido y dos GRU entrenadas 1 200 pasos; se compara cada prefijo con la condicional exacta de ese mismo prefijo." onReset={()=>{setModel('teacher');setPosition(4)}}
    controls={<><Segmented label="Entrenamiento" value={model} onChange={setModel} options={[{value:'teacher',label:'Teacher forcing'},{value:'scheduled',label:'Scheduled sampling'}]}/><Slider label="Inyectar tras la posición" min={1} max={11} step={1} value={position} onChange={setPosition}/></>}
    readouts={<Readout label="KL final con intervención" value={num(a[a.length-1],4)}/> }>
    <div style={{padding:'1rem'}}><LineChart height={220} x={{label:'posición a predecir'}} y={{label:'KL en nats'}} series={[{name:'error inyectado',color:'var(--viz-1)',points:x(a)},{name:'libre sin inyección',color:'var(--viz-2)',points:x(b)},{name:'prefijo real',color:'var(--viz-3)',points:x(c)}]}/><p>El símbolo generado se sustituye por el siguiente del alfabeto circular; el efecto aparece desde la predicción siguiente. Las curvas usan las mismas semillas, aunque los caminos pueden divergir. Una KL pequeña indica recuperación en esta tarea, no garantiza recuperación en texto.</p></div>
  </Widget>;
}
