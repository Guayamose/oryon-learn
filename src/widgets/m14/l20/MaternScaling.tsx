import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget,LineChart,Segmented,Readout } from '@/widgets/kit';
import timings from './timings.json';
import posterior from './posteriors.json';
import {useWidgetLocale} from '@/widgets/kit/locale';

/** Mediciones reproducibles, no extrapolaciones temporales. */
export default function MaternScaling({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [mode,setMode]=useState<'times'|'means'>('times');
 const series=mode==='times'?[{name:en?'Dense Cholesky (mean)':'Cholesky denso (media)',color:'var(--viz-1)',points:timings.map(r=>[r.n,r.dense*1000] as [number,number])},{name:en?'Kalman and RTS (mean and variance)':'Kalman y RTS (media y varianza)',color:'var(--viz-2)',points:timings.map(r=>[r.n,r.ssm*1000] as [number,number])}]:[{name:en?'Dense mean':'Media densa',color:'var(--viz-1)',points:posterior.x.map((x,i)=>[x,posterior.exact[i]] as [number,number])},{name:en?'Kalman and RTS mean':'Media Kalman y RTS',color:'var(--viz-2)',points:posterior.x.map((x,i)=>[x,posterior.ssm[i]] as [number,number])}];
 const err=Math.max(...timings.map(r=>r.err));
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Measurements are the median of three runs on one machine and do not predict times on yours. Posterior curves agree up to rounding.':'Las mediciones son la mediana de tres ejecuciones en una máquina y no predicen tiempos en la tuya. Las curvas de posterior coinciden hasta redondeo.'} onReset={()=>setMode('times')} controls={<Segmented label={en?'View':'Vista'} value={mode} onChange={setMode} options={[{value:'times',label:en?'Measured times':'Tiempos medidos'},{value:'means',label:en?'Posterior means':'Medias posteriores'}]}/>} readouts={<Readout label={en?'Maximum mean error':'Error máximo de las medias'} value={err.toExponential(2)}/> }>
 <LineChart series={series} x={{label:mode==='times'?(en?'Number of data points':'Número de datos'):(en?'Time':'Tiempo')}} y={{label:mode==='times'?(en?'Milliseconds':'Milisegundos'):(en?'Posterior mean':'Media posterior')}} height={260}/>
 </Widget>;
}
