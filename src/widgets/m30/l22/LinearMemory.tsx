import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num,Plot,PointMark} from '@/widgets/kit';
type Mode='euclidean'|'weighted';
/** Edición de una memoria lineal sintética, sin modelo de lenguaje. */
export default function LinearMemory({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [value,setValue]=useState(1),[mode,setMode]=useState<Mode>('weighted');
 const keys=[[1,0],[1,.5],[0,1]], delta=mode==='weighted'?[value,-.4*value]:[value,0];
 const changes=keys.map(k=>k[0]*delta[0]+k[1]*delta[1]);
 const cost=changes.reduce((a,b)=>a+b*b,0);
 return <Widget layout="bottom" hint={en?"Compare changes to the three old keys for the same new value at k*.":"Compara los cambios en las tres claves antiguas con el mismo valor nuevo en k*."} onReset={()=>{setValue(1);setMode('weighted');}}
  controls={<><Slider label={en?"Desired value at k*=(1,0)":"Valor deseado en k*=(1,0)"} value={value} min={-2} max={2} step={0.1} onChange={setValue}/><Segmented label={en?"Update":"Actualización"} value={mode} onChange={setMode} options={[{value:'euclidean',label:(en?"Euclidean":"Euclídea")},{value:'weighted',label:(en?"Weighted":"Ponderada")}]}/></>}
  readouts={<><Readout label={en?"Value at k*":"Valor en k*"} value={num(delta[0],2)}/><Readout label={en?"Sum of squared old changes":"Suma de cambios antiguos²"} value={num(cost,2)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.7rem'}}><div>{en?"Initial memory W=(0,0); three old keys and one new value. The weighted update minimizes total change on old keys under this constraint.":"Memoria inicial W=(0,0); tres claves antiguas y un valor nuevo. La actualización ponderada minimiza el cambio total en las claves antiguas bajo esta restricción."}</div>
   <Plot x={[-.4,1.4]} y={[-.3,1.3]} equal={false} height={250} xLabel={en?"first coordinate":"primera coordenada"} yLabel={en?"second coordinate":"segunda coordenada"}>
    {keys.map((k,i)=><PointMark key={i} at={[k[0],k[1]]} r={4+3*Math.abs(changes[i])} color="var(--viz-1)" label={`k_${i+1}`} />)}
   </Plot><div>{en?"Point size represents change magnitude; the sign appears in each key’s readout.":"El tamaño del punto representa la magnitud del cambio; el signo aparece en la lectura de cada clave."}</div>
   {keys.map((k,i)=><div key={i} style={{display:'grid',gridTemplateColumns:'8rem 1fr',gap:'0.5rem'}}><span>{en ? "Key" : "Clave"} ({k.join(', ')})</span><strong>{en ? "Change " : "Cambio "}{num(changes[i],2)}</strong></div>)}
  </div>
 </Widget>;
}
