import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {model,path,metrics,points} from './lib';
/** Curva L y reconstrucción calculadas del mismo problema, con tres elecciones de lambda. */
export default function LCurve(){
 const [power,setPower]=useState(-2),[noise,setNoise]=useState(.02);
 const m=useMemo(()=>model(noise),[noise]),p=useMemo(()=>path(m.b,noise),[m,noise]),current=useMemo(()=>metrics(m.b,10**power,noise),[m,power,noise]);
 return <Widget layout="bottom" hint="Mueve log₁₀ λ. La esquina se estima con curvatura discreta; discrepancia usa el nivel conocido y GCV no." onReset={()=>{setPower(-2);setNoise(.02);}} controls={<><Slider label="log₁₀ λ" value={power} min={-4} max={0} step={.05} onChange={setPower}/><Slider label="Desviación típica del ruido" value={noise} min={.002} max={.08} step={.002} onChange={setNoise}/></>} readouts={<><Readout label="λ elegido" value={current.lambda.toExponential(2)}/><Readout label="Discrepancia" value={p.disc.lambda.toExponential(2)}/><Readout label="GCV" value={p.gcv.lambda.toExponential(2)}/><Readout label="Esquina discreta" value={p.corner.lambda.toExponential(2)}/></>}>
 <LineChart height={250} x={{label:'norma del residuo',log:true}} y={{label:'norma de solución',log:true}} series={[{name:'Curva L',points:p.all.map(q=>[q.residual,q.xn]),color:'var(--ink-2)'},{name:'Actual',points:[[current.residual,current.xn]],color:'var(--viz-5)'},{name:'Discrepancia',points:[[p.disc.residual,p.disc.xn]],color:'var(--viz-1)'},{name:'GCV',points:[[p.gcv.residual,p.gcv.xn]],color:'var(--viz-2)'},{name:'Esquina',points:[[p.corner.residual,p.corner.xn]],color:'var(--viz-3)'}]}/>
 <LineChart height={230} x={{label:'posición periódica'}} series={[{name:'Referencia',points:points(m.truth),color:'var(--ink-2)',dashed:true},{name:'Reconstrucción',points:points(current.x),color:'var(--viz-5)'}]}/>
 </Widget>;
}
