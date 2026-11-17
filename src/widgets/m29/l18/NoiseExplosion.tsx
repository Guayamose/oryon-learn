import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {model,points,tsvd,norm,N} from './lib';
/** La inversión truncada recupera modos de baja frecuencia y amplifica los de alta frecuencia. */
export default function NoiseExplosion(){
 const [cut,setCut]=useState(5),[noise,setNoise]=useState(.02);
 const m=useMemo(()=>model(noise),[noise]),x=useMemo(()=>tsvd(m.b,cut),[m,cut]);
 return <Widget layout="bottom" hint="Aumenta el último índice de frecuencia retenido: la resolución mejora hasta que el ruido dividido por valores singulares pequeños domina." onReset={()=>{setCut(5);setNoise(.02);}} controls={<><Slider label="Frecuencia máxima retenida" value={cut} min={0} max={16} step={1} onChange={setCut}/><Slider label="Desviación típica del ruido" value={noise} min={.002} max={.08} step={.002} onChange={setNoise}/></>} readouts={<><Readout label="Error frente a señal conocida" value={(norm(x.map((v,i)=>v-m.truth[i]))/Math.sqrt(N)).toFixed(3)}/><Readout label="Modos de Fourier retenidos" value={String(cut===16?32:2*cut+1)}/></>}>
 <LineChart height={300} x={{label:'posición periódica'}} y={{label:'señal'}} series={[{name:'Señal de referencia',points:points(m.truth),color:'var(--ink-2)',dashed:true},{name:'Datos desenfocados',points:points(m.b),color:'var(--viz-1)'},{name:'Reconstrucción TSVD',points:points(x),color:'var(--viz-5)'}]}/>
 </Widget>;
}
