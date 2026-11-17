import {useState} from 'react';
import {Widget,Slider,Toggle,Readout,LineChart} from '@/widgets/kit';

/** Perfil exacto de un producto ab y de una medición adicional de a. */
export default function ProfileLikelihood(){
 const [withA,setWithA]=useState(false),[a,setA]=useState(1),[sigma,setSigma]=useState(.1);
 const aObs=1.2, product=1.5, limit=3.841458820694124;
 const curve=Array.from({length:121},(_,i)=>{const x=.2+i*2.6/120;return [x,withA?Math.min(12,(x-aObs)**2/sigma**2):0] as [number,number];});
 const q=withA?(a-aObs)**2/sigma**2:0;
 return <Widget layout="bottom" hint="Sin la medición adicional, cualquier a positivo se compensa con b=1.5/a. Actívala y observa cómo se cierra el perfil." onReset={()=>{setWithA(false);setA(1);setSigma(.1);}} controls={<><Toggle label="Añadir medición directa de a" checked={withA} onChange={setWithA}/><Slider label="Parámetro a" value={a} min={.2} max={2.8} step={.05} onChange={setA}/><Slider label="Desviación de medición de a" value={sigma} min={.05} max={.3} step={.01} onChange={setSigma}/></>} readouts={<><Readout label="b perfilado" value={(product/a).toFixed(3)}/><Readout label="Incremento de -2 log verosimilitud" value={q.toFixed(3)}/><Readout label="Intervalo aproximado al 95 %" value={withA?(Math.max(.2,aObs-Math.sqrt(limit)*sigma).toFixed(3)+' a '+Math.min(2.8,aObs+Math.sqrt(limit)*sigma).toFixed(3)):'abierto en el rango mostrado'}/></>}>
 <LineChart height={280} x={{label:'parámetro a',domain:[.2,2.8]}} y={{label:'perfil relativo',domain:[0,12]}} marker={a} series={[{name:'Perfil',points:curve,color:'var(--viz-1)'},{name:'Umbral 3.841',points:[[.2,limit],[2.8,limit]],color:'var(--ink-2)',dashed:true}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Modelo: una medición gaussiana fija el producto en 1.5; el perfil minimiza sobre b. Con medición adicional, a se observa en 1.2 con desviación conocida. La curva se recorta en 12 y el intervalo mostrado al rango de la figura.</p>
 </Widget>;
}
