import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';
import {evidenceDegrees} from './lib';
const values=evidenceDegrees();
export default function EvidenceDegree({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [degree,setDegree]=useState(3),best=values.reduce((a,v,i)=>v.value>values[a].value?i:a,0),v=values[degree];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Change degree and compare almost unpenalized least-squares error with fixed-prior Bayesian evidence.':'Cambia el grado y compara el error de mínimos cuadrados casi sin penalizar con la evidencia bayesiana de prior fijo.'} onReset={()=>setDegree(3)} controls={<Slider label={en?'Polynomial degree':'Grado polinómico'} value={degree} min={0} max={7} step={1} onChange={setDegree}/>} readouts={<><Readout label={en?'Almost unpenalized training MSE':'MSE de entrenamiento casi sin penalizar'} value={v.mse.toFixed(4)}/><Readout label={en?'Log evidence':'Log-evidencia'} value={v.value.toFixed(2)}/><Readout label={en?'Fit term':'Término de ajuste'} value={v.fit.toFixed(2)}/><Readout label={en?'Normalization and determinant':'Normalización y determinante'} value={v.complexity.toFixed(2)}/><Readout label={en?'Degree with highest evidence':'Mayor evidencia entre grados'} value={String(best)}/></>}>
 <LineChart height={250} x={{label:en?'degree':'grado',domain:[0,7]}} y={{label:en?'log evidence':'log-evidencia'}} marker={degree} series={[{name:en?'Log evidence':'Log-evidencia',points:values.map((x,i)=>[i,x.value] as [number,number]),color:'var(--viz-1)'}]}/>
 <p>{en?'Detail for degrees 1 to 7':'Detalle de grados 1 a 7'}</p>
 <LineChart height={180} x={{label:en?'degree':'grado',domain:[1,7]}} y={{label:en?'log evidence':'log-evidencia'}} marker={degree>0?degree:undefined} series={[{name:en?'Detail':'Detalle',points:values.slice(1).map((x,i)=>[i+1,x.value] as [number,number]),color:'var(--viz-1)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Twenty-four synthetic cubic observations with noise standard deviation 0.3. Evidence uses α=1 and β=1/0.3²; MSE comes from almost unregularized least squares and is a different measure. The decomposition sums exactly the two displayed terms.':'Veinticuatro datos sintéticos cúbicos con ruido de desviación 0.3. La evidencia usa α=1 y β=1/0.3²; el MSE se obtiene con mínimos cuadrados casi sin regularización y es otra medida. La descomposición suma exactamente los dos términos mostrados.'}</p>
 </Widget>;
}
