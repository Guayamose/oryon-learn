import { useState } from 'react';
import { Widget,LineChart,Segmented,Readout } from '@/widgets/kit';
import timings from './timings.json';
import posterior from './posteriors.json';

/** Mediciones reproducibles, no extrapolaciones temporales. */
export default function MaternScaling(){
 const [mode,setMode]=useState<'times'|'means'>('times');
 const series=mode==='times'?[{name:'Cholesky denso (media)',color:'var(--viz-1)',points:timings.map(r=>[r.n,r.dense*1000] as [number,number])},{name:'Kalman y RTS (media y varianza)',color:'var(--viz-2)',points:timings.map(r=>[r.n,r.ssm*1000] as [number,number])}]:[{name:'Media densa',color:'var(--viz-1)',points:posterior.x.map((x,i)=>[x,posterior.exact[i]] as [number,number])},{name:'Media Kalman y RTS',color:'var(--viz-2)',points:posterior.x.map((x,i)=>[x,posterior.ssm[i]] as [number,number])}];
 const err=Math.max(...timings.map(r=>r.err));
 return <Widget layout="bottom" hint="Las mediciones son la mediana de tres ejecuciones en una máquina y no predicen tiempos en la tuya. Las curvas de posterior coinciden hasta redondeo." onReset={()=>setMode('times')} controls={<Segmented label="Vista" value={mode} onChange={setMode} options={[{value:'times',label:'Tiempos medidos'},{value:'means',label:'Medias posteriores'}]}/>} readouts={<Readout label="Error máximo de las medias" value={err.toExponential(2)}/> }>
 <LineChart series={series} x={{label:mode==='times'?'Número de datos':'Tiempo'}} y={{label:mode==='times'?'Milisegundos':'Media posterior'}} height={260}/>
 </Widget>;
}
