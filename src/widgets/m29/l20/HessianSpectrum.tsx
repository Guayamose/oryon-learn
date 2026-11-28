import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {C,eigSym,positions,points} from './lib';
/** Autovalores del hessiano de datos preacondicionado y direcciones en espacio de campos. */
export default function HessianSpectrum({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [count,setCount]=useState(4),[noise,setNoise]=useState(.3);
 const r=useMemo(()=>{const ids=[4,12,20,28,36,44,52,60].slice(0,count),K=ids.map(i=>ids.map(j=>C[i][j]));const eig=eigSym(K);
  const modes=eig.slice(0,2).map(e=>{const v=positions.map((_,i)=>ids.reduce((s,j,k)=>s+C[i][j]*e.vector[k],0));const scale=Math.max(...v.map(Math.abs),1e-12);return v.map(x=>x/scale);});
  return {eig,values:eig.map(e=>e.value/noise**2),modes};
 },[count,noise]);
 const gain=.5*r.values.reduce((s,v)=>s+Math.log1p(v),0);
 return <Widget layout="bottom" hint={en?'Add sensors or reduce noise. Eigenvalues represent information relative to the prior; lower curves show spatial directions normalized by their maximum.':'Añade sensores o reduce ruido. Los autovalores representan información relativa al prior; las curvas inferiores muestran direcciones espaciales, normalizadas por su máximo.'} onReset={()=>{setCount(4);setNoise(.3);}} controls={<><Slider label={en?'Number of sensors':'Número de sensores'} value={count} min={1} max={8} step={1} onChange={setCount}/><Slider label={en?'Noise deviation':'Desviación del ruido'} value={noise} min={.1} max={1} step={.05} onChange={setNoise}/></>} readouts={<><Readout label={en?'Eigenvalues greater than 1':'Autovalores mayores que 1'} value={String(r.values.filter(v=>v>1).length)}/><Readout label={en?'Gaussian mutual information':'Información mutua gaussiana'} value={gain.toFixed(3)+' nats'}/></>}>
 <LineChart height={220} x={{label:en?'index':'índice',domain:[1,8]}} y={{label:en?'eigenvalue':'autovalor',log:true,domain:[1e-4,1e3]}} series={[{name:en?'Spectrum':'Espectro',points:Array.from({length:8},(_,i)=>[i+1,Math.max(1e-4,r.values[i]||0)]),color:'var(--viz-1)'},{name:en?'Threshold 1':'Umbral 1',points:[[1,1],[8,1]],color:'var(--ink-2)',dashed:true}]}/>
 <LineChart height={200} x={{label:en?'position':'posición'}} series={r.modes.map((v,i)=>({name:(en?'Direction ':'Dirección ')+(i+1),points:points(v),color:i?'var(--viz-2)':'var(--viz-5)'}))}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Independent point observations of the Matérn 3/2 field in the previous figure; the spectrum comes from the inter-sensor matrix divided by noise variance. Zeros are drawn at the logarithmic lower limit.':'Observaciones puntuales independientes del campo Matérn 3/2 de la figura anterior; el espectro procede de la matriz entre sensores dividida por la varianza del ruido. Los ceros se dibujan en el límite inferior logarítmico.'}</p>
 </Widget>;
}
