import {useState} from 'react';
import {Widget,Slider,Readout,num,Plot,Curve,PointMark,Legend} from '@/widgets/kit';
/** Grafo sintético, no grafo de un modelo entrenado. */
export default function ToyGraph({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [source,setSource]=useState(.25);const pre=2*source-1, target=Math.max(0,pre), error=.25, output=.5*source+target+error;
 return <Widget layout="bottom" hint={en?"The direct weight to preactivation is 2; ReLU can change the total effect.":"El peso directo a la preactivación es 2; la ReLU puede cambiar el efecto total."} onReset={()=>setSource(.25)}
  controls={<Slider label={en?"Source activation":"Activación de origen"} value={source} min={0} max={2} step={.05} onChange={setSource}/>}
  readouts={<><Readout label={en?"Target preactivation":"Preactivación de destino"} value={num(pre,2)}/><Readout label={en?"Target activation":"Activación de destino"} value={num(target,2)}/><Readout label={en?"Output":"Salida"} value={num(output,2)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}>
   <Plot x={[0,2]} y={[0,4.5]} equal={false} height={260} xLabel={en?"source":"origen"} yLabel={en?"output":"salida"}>
    <Curve points={[[0,.25],[.5,.5],[2,4.25]]} color="var(--viz-1)" />
    <Curve points={[[0,.25],[2,1.25]]} color="var(--viz-2)" dashed />
    <PointMark at={[source,output]} color="var(--viz-1)" />
   </Plot>
   <Legend items={[{label:(en?"Exact output":"Salida exacta"),color:'var(--viz-1)'},{label:(en?"Initial local slope":"Pendiente local inicial"),color:'var(--viz-2)',kind:'line'}]}/>
   <div>{en?"Source → target preactivation: weight 2 and bias −1. Target = ReLU(preactivation).":"Origen → preactivación de destino: peso 2 y sesgo −1. Destino = ReLU(preactivación)."}</div>
   <div>{en?"Output = 0.5 × source + target + 0.25. The 0.25 term represents a fixed error node in this example.":"Salida = 0,5 × origen + destino + 0,25. El término 0,25 representa un nodo de error fijo en este ejemplo."}</div>
   <div>{en?"The direct edge is linear in the source; the full path changes slope when the target crosses the threshold.":"La arista directa es lineal en el origen; la ruta completa cambia de pendiente cuando el destino cruza el umbral."}</div>
  </div>
 </Widget>;
}
