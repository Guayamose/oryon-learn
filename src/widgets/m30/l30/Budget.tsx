import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
/** Composición básica y dispersión de una media de Laplace independiente. */
export default function Budget(){
 const [eps,setEps]=useState(.5),[k,setK]=useState(10);
 const b=1/eps,std=Math.SQRT2*b/Math.sqrt(k);
 return <Widget layout="bottom" hint="Cada respuesta nueva consume presupuesto; la media usa k ruidos independientes con sensibilidad 1." onReset={()=>{setEps(.5);setK(10);}}
  controls={<><Slider label="ε por consulta" value={eps} min={.1} max={2} step={.1} onChange={setEps}/><Slider label="Consultas independientes" value={k} min={1} max={100} step={1} onChange={setK}/></>}
  readouts={<><Readout label="ε de composición básica" value={num(k*eps,2)}/><Readout label="Desviación de la media del ruido" value={num(std,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}><div>Para un conteo fijo de sensibilidad 1, cada consulta suma ruido Laplace de escala 1/ε. La media de k ruidos independientes tiene desviación √2/(ε√k).</div><div>La composición suma kε para las k liberaciones; publicar solo su media sigue siendo postprocesado de esa secuencia y hereda esta cota, que puede no ser ajustada.</div></div>
 </Widget>;
}
