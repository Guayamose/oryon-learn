import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {model,points,tsvd,norm,N} from './lib';
/** La inversión truncada recupera modos de baja frecuencia y amplifica los de alta frecuencia. */
export default function NoiseExplosion({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [cut,setCut]=useState(5),[noise,setNoise]=useState(.02);
 const m=useMemo(()=>model(noise),[noise]),x=useMemo(()=>tsvd(m.b,cut),[m,cut]);
 return <Widget layout="bottom" hint={en?'Increase the last retained frequency index: resolution improves until noise divided by small singular values dominates.':'Aumenta el último índice de frecuencia retenido: la resolución mejora hasta que el ruido dividido por valores singulares pequeños domina.'} onReset={()=>{setCut(5);setNoise(.02);}} controls={<><Slider label={en?'Maximum retained frequency':'Frecuencia máxima retenida'} value={cut} min={0} max={16} step={1} onChange={setCut}/><Slider label={en?'Noise standard deviation':'Desviación típica del ruido'} value={noise} min={.002} max={.08} step={.002} onChange={setNoise}/></>} readouts={<><Readout label={en?'Error against known signal':'Error frente a señal conocida'} value={(norm(x.map((v,i)=>v-m.truth[i]))/Math.sqrt(N)).toFixed(3)}/><Readout label={en?'Fourier modes retained':'Modos de Fourier retenidos'} value={String(cut===16?32:2*cut+1)}/></>}>
 <LineChart height={300} x={{label:en?'periodic position':'posición periódica'}} y={{label:en?'signal':'señal'}} series={[{name:en?'Reference signal':'Señal de referencia',points:points(m.truth),color:'var(--ink-2)',dashed:true},{name:en?'Blurred data':'Datos desenfocados',points:points(m.b),color:'var(--viz-1)'},{name:en?'TSVD reconstruction':'Reconstrucción TSVD',points:points(x),color:'var(--viz-5)'}]}/>
 </Widget>;
}
