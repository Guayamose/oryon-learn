import { useState } from 'react';
import { Readout, Slider, Widget, num, pct, r2, useWidth } from '@/widgets/kit';
import { rdData } from './rd-model';

export default function RDBandwidthTradeoff({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [index,setIndex]=useState(4),[ref,width]=useWidth<HTMLDivElement>(640,260);
  const rows=rdData.bandwidths,selected=rows[index],left=48,right=width-14,x=(h:number)=>left+(h-.2)/.8*(right-left);
  const top=18,bottom=166,top2=219,bottom2=362,max=Math.max(...rows.map(r=>Math.max(r.variance,r.bias*r.bias,r.mse)))*1.1;
  const y=(v:number)=>bottom-v/max*(bottom-top),yc=(v:number)=>bottom2-v*(bottom2-top2);
  const line=(f:(r:typeof selected)=>number,map:(v:number)=>number)=>rows.map(r=>r2(x(r.h))+','+r2(map(f(r)))).join(' ');
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget locale={locale} layout="bottom" hint={en ? "Choose a bandwidth and compare mean squared error with coverage of both intervals." : "Elige un ancho y compara el error cuadrático con la cobertura de ambos intervalos."} onReset={()=>setIndex(4)}
    controls={<Slider label={en ? "Bandwidth index" : "Índice del ancho de banda"} min={0} max={rows.length-1} step={1} value={index} onChange={setIndex}/>}
    readouts={<><Readout label={en ? "Bandwidth h" : "Ancho h"} value={num(selected.h,2)}/><Readout label={en ? "Empirical bias" : "Sesgo empírico"} value={num(selected.bias,3)}/><Readout label={en ? "Empirical MSE" : "ECM empírico"} value={num(selected.mse,3)}/><Readout label={en ? "Conventional coverage" : "Cobertura convencional"} value={pct(selected.coverage,2)}/><Readout label={en ? "Corrected coverage" : "Cobertura corregida"} value={pct(selected.coverage_bc,2)} emphasis/></>}>
    <p style={paragraph}>{en ? "Top: variance, squared bias and mean squared error of the linear jump. Bottom: fraction of intervals containing the true jump. The vertical line marks the selected bandwidth." : "Arriba: varianza, sesgo al cuadrado y error cuadrático medio del salto lineal. Abajo: fracción de intervalos que contienen el salto verdadero. La línea vertical señala el ancho seleccionado."}</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="400" viewBox={'0 0 '+width+' 400'} role="img" aria-label={en ? "Mean squared error and coverage versus bandwidth" : "Error cuadrático y cobertura frente al ancho de banda"}>
      <line x1={x(selected.h)} x2={x(selected.h)} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="3 4"/><line x1={x(selected.h)} x2={x(selected.h)} y1={top2} y2={bottom2} stroke="var(--ink-2)" strokeDasharray="3 4"/>
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--line)"/>
      <text x={left-6} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(max,2)}</text><text x={left-6} y={bottom+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">0</text>
      <polyline points={line(r=>r.variance,y)} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><polyline points={line(r=>r.bias*r.bias,y)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="8 4"/><polyline points={line(r=>r.mse,y)} fill="none" stroke="var(--viz-3)" strokeWidth="2.5" strokeDasharray="2 4"/>
      <text x={left} y="202" fill="var(--ink)" fontSize="12">{en ? 'Pointwise interval coverage' : 'Cobertura de intervalos puntuales'}</text>
      <text x={left-6} y={top2+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">100%</text><text x={left-6} y={bottom2+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">0%</text>
      <polyline points={line(r=>r.coverage,yc)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" strokeDasharray="8 4"/><polyline points={line(r=>r.coverage_bc,yc)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5"/>
      <line x1={left} x2={right} y1={yc(.95)} y2={yc(.95)} stroke="var(--ink-2)" strokeDasharray="2 4"/><text x={right-3} y={yc(.95)+14} textAnchor="end" fill="var(--ink-2)" fontSize="10">95%</text>
      {[.2,.4,.6,.8,1].map(v=><text key={v} x={x(v)} y="381" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{num(v,1)}</text>)}<text x={(left+right)/2} y="399" textAnchor="middle" fill="var(--ink)" fontSize="12">{en ? 'Bandwidth h' : 'Ancho h'}</text>
    </svg></div>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.4rem 1rem',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>
      {[
        {label:en ? 'Variance' : 'Varianza',color:'var(--viz-1)',dash:undefined},
        {label:en ? 'Bias²' : 'Sesgo²',color:'var(--viz-2)',dash:'8 4'},
        {label:en ? 'MSE' : 'ECM',color:'var(--viz-3)',dash:'2 4'},
        {label:en ? 'Conventional coverage' : 'Cobertura convencional',color:'var(--viz-2)',dash:'8 4'},
        {label:en ? 'Corrected coverage' : 'Cobertura corregida',color:'var(--viz-1)',dash:undefined},
        {label:'95 % nominal',color:'var(--ink-2)',dash:'2 4'},
      ].map(item=><span key={item.label} style={{display:'inline-flex',alignItems:'center',gap:'.35rem'}}><svg width="28" height="8" aria-hidden="true"><line x1="0" x2="28" y1="4" y2="4" stroke={item.color} strokeWidth="2.5" strokeDasharray={item.dash}/></svg>{item.label}</span>)}
    </div>
    <p style={paragraph}>{en ? "These are 2,000 independent simulated Gaussian-error samples, using the same fixed design of 240 points and quadratic conditional expectation as the previous chart: jump 1, right curvature 6 and σ=1. The seed is 2721; the same samples are reused to compare bandwidths. Values are frequencies and moments from that simulation, not published results." : "Son 2.000 muestras simuladas independientes de errores gaussianos, con el mismo diseño fijo de 240 puntos y la CEF cuadrática del gráfico anterior: salto 1, curvatura derecha 6 y σ=1. La semilla es 2721; se reutilizan las mismas muestras para comparar anchos. Los valores son frecuencias y momentos de esa simulación, no resultados publicados."}</p>
    <p style={paragraph}>{en ? <>Correction uses a quadratic pilot with b=1 and the variance of all joint weights. Both intervals use known σ and the normal quantile; here the corrected interval has 95% conditional theoretical coverage due to the exact quadratic form. At h={num(selected.h,2)}, theoretical conventional coverage is {pct(selected.true_coverage,1)}; Monte Carlo frequencies can differ. This does not guarantee exact coverage for other conditional means, sample sizes or unknown variances.</> : <>La corrección usa un piloto cuadrático con b=1 y la varianza de todos sus pesos conjuntos. Ambos intervalos usan σ conocida y el cuantil normal; aquí el corregido tiene cobertura teórica condicional del 95 % por la forma cuadrática exacta. A h={num(selected.h,2)}, la cobertura teórica convencional es {pct(selected.true_coverage,1)}; las frecuencias pueden diferir por Monte Carlo. Este resultado no garantiza cobertura exacta para otras CEF, tamaños o varianzas desconocidas.</>}</p>
    <p style={paragraph}>{en ? 'MSE averages squared errors; sample variance uses denominator 1,999, so adding it to bias² can differ slightly from MSE. The bandwidth minimizing estimation MSE is not necessarily optimal for coverage. See ' : 'El ECM usa el promedio de errores al cuadrado; la varianza muestral usa denominador 1.999, por lo que su suma con sesgo² puede diferir ligeramente del ECM. El ancho que minimiza ECM de estimación no es necesariamente el óptimo para cobertura. Véase '}<a href="https://rdpackages.github.io/references/Calonico-Cattaneo-Farrell_2020_ECTJ.pdf" target="_blank" rel="noreferrer">Calonico, Cattaneo y Farrell (2020)</a>.</p>
  </Widget>;
}
