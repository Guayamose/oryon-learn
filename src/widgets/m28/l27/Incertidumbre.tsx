import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import {cdf} from './math';
export default function Incertidumbre(){
 const [sr,setSr]=useState(1),[T,setT]=useState(756),[skew,setSkew]=useState(-1),[kurt,setKurt]=useState(5);
 const s=sr/Math.sqrt(252),v=1-skew*s+(kurt-1)*s*s/4,se=Math.sqrt(v/T)*Math.sqrt(252),p=cdf(sr/se),lim=Math.max(3,Math.abs(sr)+3*se);
 const X=(x:number)=>r2(55+390*(x+lim)/(2*lim)),Y=(z:number)=>r2(220-160*Math.exp(-z*z/2));
 return <Widget layout="bottom" hint="Compara la anchura aproximada al variar historial y momentos." onReset={()=>{setSr(1);setT(756);setSkew(-1);setKurt(5)}} controls={<><Slider label="Sharpe anual supuesto" min={-1} max={3} step={.1} value={sr} onChange={setSr} format={v=>num(v,1)}/><Slider label="Días de observación" min={126} max={2520} step={126} value={T} onChange={setT}/><Slider label="Asimetría" min={-2} max={1} step={.1} value={skew} onChange={setSkew} format={v=>num(v,1)}/><Slider label="Curtosis ordinaria" min={5} max={15} step={1} value={kurt} onChange={setKurt}/></>} readouts={<><Readout label="Error estándar anual aproximado" value={num(se,3)}/><Readout label="Intervalo normal 95 %" value={num(sr-1.96*se,2)+' a '+num(sr+1.96*se,2)}/><Readout label="P(SR estimado > 0), aproximada" value={num(p,3)}/></>}>
 <p>Distribución normal asintótica hipotética del estimador alrededor del Sharpe verdadero indicado. Los momentos fijados describen el proceso; no se generan retornos. Supone observaciones independientes y no captura dependencia temporal.</p>
 <svg viewBox="0 0 500 270" style={{width:'100%',maxWidth:600}} role="img" aria-label="Distribución normal aproximada del Sharpe estimado"><line x1="55" x2="445" y1="220" y2="220" stroke="var(--ink-2)"/><line x1={X(0)} x2={X(0)} y1="40" y2="220" stroke="var(--viz-2)" strokeDasharray="4 4"/><polyline points={Array.from({length:101},(_,i)=>{const x=-lim+2*lim*i/100;return X(x)+','+Y((x-sr)/se)}).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><text x="250" y="255" textAnchor="middle" fill="var(--ink-2)" fontSize="14">Sharpe anual: {num(-lim,1)} a {num(lim,1)}</text></svg>
 <p>La probabilidad indicada es frecuentista bajo el proceso fijado, no la probabilidad posterior de que el Sharpe verdadero sea positivo. Una cola extrema puede invalidar la aproximación normal.</p></Widget>
}
