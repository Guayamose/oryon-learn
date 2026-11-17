import {useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {evidenceDegrees} from './lib';
const values=evidenceDegrees();
export default function EvidenceDegree(){
 const [degree,setDegree]=useState(3),best=values.reduce((a,v,i)=>v.value>values[a].value?i:a,0),v=values[degree];
 return <Widget layout="bottom" hint="Cambia el grado y compara el error de mínimos cuadrados casi sin penalizar con la evidencia bayesiana de prior fijo." onReset={()=>setDegree(3)} controls={<Slider label="Grado polinómico" value={degree} min={0} max={7} step={1} onChange={setDegree}/>} readouts={<><Readout label="MSE de entrenamiento casi sin penalizar" value={v.mse.toFixed(4)}/><Readout label="Log-evidencia" value={v.value.toFixed(2)}/><Readout label="Término de ajuste" value={v.fit.toFixed(2)}/><Readout label="Normalización y determinante" value={v.complexity.toFixed(2)}/><Readout label="Mayor evidencia entre grados" value={String(best)}/></>}>
 <LineChart height={250} x={{label:'grado',domain:[0,7]}} y={{label:'log-evidencia'}} marker={degree} series={[{name:'Log-evidencia',points:values.map((x,i)=>[i,x.value] as [number,number]),color:'var(--viz-1)'}]}/>
 <p>Detalle de grados 1 a 7</p>
 <LineChart height={180} x={{label:'grado',domain:[1,7]}} y={{label:'log-evidencia'}} marker={degree>0?degree:undefined} series={[{name:'Detalle',points:values.slice(1).map((x,i)=>[i+1,x.value] as [number,number]),color:'var(--viz-1)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Veinticuatro datos sintéticos cúbicos con ruido de desviación 0.3. La evidencia usa α=1 y β=1/0.3²; el MSE se obtiene con mínimos cuadrados casi sin regularización y es otra medida. La descomposición suma exactamente los dos términos mostrados.</p>
 </Widget>;
}
