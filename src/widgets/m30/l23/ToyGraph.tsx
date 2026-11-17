import {useState} from 'react';
import {Widget,Slider,Readout,num,Plot,Curve,PointMark,Legend} from '@/widgets/kit';
/** Grafo sintético, no grafo de un modelo entrenado. */
export default function ToyGraph(){
 const [source,setSource]=useState(.25);const pre=2*source-1, target=Math.max(0,pre), error=.25, output=.5*source+target+error;
 return <Widget layout="bottom" hint="El peso directo a la preactivación es 2; la ReLU puede cambiar el efecto total." onReset={()=>setSource(.25)}
  controls={<Slider label="Activación de origen" value={source} min={0} max={2} step={.05} onChange={setSource}/>}
  readouts={<><Readout label="Preactivación de destino" value={num(pre,2)}/><Readout label="Activación de destino" value={num(target,2)}/><Readout label="Salida" value={num(output,2)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}>
   <Plot x={[0,2]} y={[0,4.5]} equal={false} height={260} xLabel="origen" yLabel="salida">
    <Curve points={[[0,.25],[.5,.5],[2,4.25]]} color="var(--viz-1)" />
    <Curve points={[[0,.25],[2,1.25]]} color="var(--viz-2)" dashed />
    <PointMark at={[source,output]} color="var(--viz-1)" />
   </Plot>
   <Legend items={[{label:'Salida exacta',color:'var(--viz-1)'},{label:'Pendiente local inicial',color:'var(--viz-2)',kind:'line'}]}/>
   <div>Origen → preactivación de destino: peso 2 y sesgo −1. Destino = ReLU(preactivación).</div>
   <div>Salida = 0,5 × origen + destino + 0,25. El término 0,25 representa un nodo de error fijo en este ejemplo.</div>
   <div>La arista directa es lineal en el origen; la ruta completa cambia de pendiente cuando el destino cruza el umbral.</div>
  </div>
 </Widget>;
}
