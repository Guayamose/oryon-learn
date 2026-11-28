import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {model,path,metrics,points} from './lib';
/** Curva L y reconstrucción calculadas del mismo problema, con tres elecciones de lambda. */
export default function LCurve({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [power,setPower]=useState(-2),[noise,setNoise]=useState(.02);
 const m=useMemo(()=>model(noise),[noise]),p=useMemo(()=>path(m.b,noise),[m,noise]),current=useMemo(()=>metrics(m.b,10**power,noise),[m,power,noise]);
 return <Widget layout="bottom" hint={en?'Move log₁₀ λ. The corner is estimated by discrete curvature; discrepancy uses the known level and GCV does not.':'Mueve log₁₀ λ. La esquina se estima con curvatura discreta; discrepancia usa el nivel conocido y GCV no.'} onReset={()=>{setPower(-2);setNoise(.02);}} controls={<><Slider label="log₁₀ λ" value={power} min={-4} max={0} step={.05} onChange={setPower}/><Slider label={en?'Noise standard deviation':'Desviación típica del ruido'} value={noise} min={.002} max={.08} step={.002} onChange={setNoise}/></>} readouts={<><Readout label={en?'Selected λ':'λ elegido'} value={current.lambda.toExponential(2)}/><Readout label={en?'Discrepancy':'Discrepancia'} value={p.disc.lambda.toExponential(2)}/><Readout label="GCV" value={p.gcv.lambda.toExponential(2)}/><Readout label={en?'Discrete corner':'Esquina discreta'} value={p.corner.lambda.toExponential(2)}/></>}>
 <LineChart height={250} x={{label:en?'residual norm':'norma del residuo',log:true}} y={{label:en?'solution norm':'norma de solución',log:true}} series={[{name:en?'L-curve':'Curva L',points:p.all.map(q=>[q.residual,q.xn]),color:'var(--ink-2)'},{name:en?'Current':'Actual',points:[[current.residual,current.xn]],color:'var(--viz-5)'},{name:en?'Discrepancy':'Discrepancia',points:[[p.disc.residual,p.disc.xn]],color:'var(--viz-1)'},{name:'GCV',points:[[p.gcv.residual,p.gcv.xn]],color:'var(--viz-2)'},{name:en?'Corner':'Esquina',points:[[p.corner.residual,p.corner.xn]],color:'var(--viz-3)'}]}/>
 <LineChart height={230} x={{label:en?'periodic position':'posición periódica'}} series={[{name:en?'Reference':'Referencia',points:points(m.truth),color:'var(--ink-2)',dashed:true},{name:en?'Reconstruction':'Reconstrucción',points:points(current.x),color:'var(--viz-5)'}]}/>
 </Widget>;
}
