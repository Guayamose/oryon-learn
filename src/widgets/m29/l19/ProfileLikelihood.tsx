import {useState} from 'react';
import {Widget,Slider,Toggle,Readout,LineChart} from '@/widgets/kit';

/** Perfil exacto de un producto ab y de una medición adicional de a. */
export default function ProfileLikelihood({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [withA,setWithA]=useState(false),[a,setA]=useState(1),[sigma,setSigma]=useState(.1);
 const aObs=1.2, product=1.5, limit=3.841458820694124;
 const curve=Array.from({length:121},(_,i)=>{const x=.2+i*2.6/120;return [x,withA?Math.min(12,(x-aObs)**2/sigma**2):0] as [number,number];});
 const q=withA?(a-aObs)**2/sigma**2:0;
 return <Widget layout="bottom" hint={en?'Without the additional measurement, any positive a is offset by b=1.5/a. Enable it and observe the profile close.':'Sin la medición adicional, cualquier a positivo se compensa con b=1.5/a. Actívala y observa cómo se cierra el perfil.'} onReset={()=>{setWithA(false);setA(1);setSigma(.1);}} controls={<><Toggle label={en?'Add direct measurement of a':'Añadir medición directa de a'} checked={withA} onChange={setWithA}/><Slider label={en?'Parameter a':'Parámetro a'} value={a} min={.2} max={2.8} step={.05} onChange={setA}/><Slider label={en?'Measurement deviation of a':'Desviación de medición de a'} value={sigma} min={.05} max={.3} step={.01} onChange={setSigma}/></>} readouts={<><Readout label={en?'Profiled b':'b perfilado'} value={(product/a).toFixed(3)}/><Readout label={en?'Increase in -2 log likelihood':'Incremento de -2 log verosimilitud'} value={q.toFixed(3)}/><Readout label={en?'Approximate 95% interval':'Intervalo aproximado al 95 %'} value={withA?(Math.max(.2,aObs-Math.sqrt(limit)*sigma).toFixed(3)+(en?' to ':' a ')+Math.min(2.8,aObs+Math.sqrt(limit)*sigma).toFixed(3)):(en?'open in displayed range':'abierto en el rango mostrado')}/></>}>
 <LineChart height={280} x={{label:en?'parameter a':'parámetro a',domain:[.2,2.8]}} y={{label:en?'relative profile':'perfil relativo',domain:[0,12]}} marker={a} series={[{name:en?'Profile':'Perfil',points:curve,color:'var(--viz-1)'},{name:en?'Threshold 3.841':'Umbral 3.841',points:[[.2,limit],[2.8,limit]],color:'var(--ink-2)',dashed:true}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Model: a Gaussian measurement fixes the product at 1.5; the profile minimizes over b. With the additional measurement, a is observed at 1.2 with known deviation. The curve is clipped at 12 and the displayed interval to the figure range.':'Modelo: una medición gaussiana fija el producto en 1.5; el perfil minimiza sobre b. Con medición adicional, a se observa en 1.2 con desviación conocida. La curva se recorta en 12 y el intervalo mostrado al rango de la figura.'}</p>
 </Widget>;
}
