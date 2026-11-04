import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, pct, r2, useWidth } from '@/widgets/kit';
import { simulateSelection } from './selection-model';

export default function SingleDoubleSelection(){
  const [n,setN]=useState(200),[lambda,setLambda]=useState(.12);
  const run=useMemo(()=>simulateSelection(n,lambda),[n,lambda]), rows=run.results;
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const mean=(v:number[])=>v.reduce((a,b)=>a+b,0)/v.length;
  const simple=rows.map(r=>r.single),double=rows.map(r=>r.double);
  const rate=(fn:(r:typeof rows[number])=>boolean)=>rows.filter(fn).length/rows.length;
  const percent=(v:number)=>pct(v,1).replace(/\s/g,'\u00a0');
  const min=Math.min(1,...simple,...double)-.03,max=Math.max(1,...simple,...double)+.03,bins=14;
  const counts=(values:number[])=>{const a=Array(bins).fill(0);values.forEach(v=>{const i=Math.min(bins-1,Math.max(0,Math.floor((v-min)/(max-min)*bins)));a[i]++;});return a;};
  const c1=counts(simple),c2=counts(double),heightMax=Math.max(1,...c1,...c2),left=39,right=width-10,top=24,bottom=200,dx=(right-left)/bins;
  const x=(v:number)=>left+(v-min)/(max-min)*(right-left),y=(v:number)=>bottom-(v/heightMax)*(bottom-top);
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget layout="bottom" hint="Cambia n y la penalización y compara la selección del confusor con las estimaciones."
    onReset={()=>{setN(200);setLambda(.12);}}
    controls={<><Slider label="Tamaño por muestra" min={100} max={400} step={50} value={n} onChange={setN}/><Slider label="Penalización λ" min={.06} max={.28} step={.02} value={lambda} onChange={setLambda}/></>}
    readouts={<><Readout label="Sesgo medio simple" value={num(mean(simple)-1,3)} emphasis/><Readout label="Sesgo medio doble" value={num(mean(double)-1,3)}/><Readout label="Confusor: simple" value={percent(rate(r=>r.simpleSelected))}/><Readout label="Confusor: doble" value={percent(rate(r=>r.outcomeSelected||r.treatmentSelected))}/></>}>
    <p style={paragraph}>Ambos histogramas se calculan con las mismas muestras; cada barra cuenta las réplicas que caen en su intervalo. La línea discontinua señala el efecto verdadero θ=1. Las alturas son números de réplicas, no densidades ni probabilidades.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="254" viewBox={'0 0 '+width+' 254'} role="img" aria-label="Histogramas de los estimadores de selección simple y doble">
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--ink-2)"/>
      {[0,.5,1].map(f=><g key={f}><line x1={left} x2={right} y1={y(heightMax*f)} y2={y(heightMax*f)} stroke="var(--line)"/><text x={left-5} y={y(heightMax*f)+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(heightMax*f,0)}</text></g>)}
      {c1.map((v,i)=><g key={i}>
        <rect x={r2(left+i*dx+dx*.06)} y={r2(y(v))} width={r2(dx*.4)} height={r2(bottom-y(v))} fill="var(--viz-1)" fillOpacity=".8"/>
        <rect x={r2(left+i*dx+dx*.54)} y={r2(y(c2[i]))} width={r2(dx*.4)} height={r2(bottom-y(c2[i]))} fill="var(--viz-2)" fillOpacity=".8"/>
      </g>)}
      <line x1={r2(x(1))} x2={r2(x(1))} y1={top} y2={bottom} stroke="var(--ink)" strokeDasharray="4 3" strokeWidth="1.4"/>
      <text x={left} y="220" textAnchor="start" fill="var(--ink-2)" fontSize="11">{num(min,2)}</text>
      <text x={right} y="220" textAnchor="end" fill="var(--ink-2)" fontSize="11">{num(max,2)}</text>
      <text x={(left+right)/2} y="244" textAnchor="middle" fill="var(--ink)" fontSize="12">Estimación del efecto de D</text>
      <text x="3" y="13" fill="var(--ink-2)" fontSize="10">Réplicas</text>
    </svg></div>
    <Legend items={[{label:'Selección simple',color:'var(--viz-1)'},{label:'Doble selección',color:'var(--viz-2)'},{label:'Valor real',color:'var(--ink)',kind:'dash'}]}/>
    <p style={paragraph}>Selección del confusor X₀: simple {percent(rate(r=>r.simpleSelected))}; ramas dobles de resultado {percent(rate(r=>r.outcomeSelected))} y de tratamiento {percent(rate(r=>r.treatmentSelected))}. La doble selección usa su unión. Se calcularon {rows.length} réplicas válidas de 120; {run.discarded} no convergieron o tuvieron ajuste singular.</p>
    <p style={paragraph}>Modelo reproducible: las 20 covariables, V y ε son N(0,1) independientes; D=1,2X₀+V e Y=D+0,35X₀+ε. Se usa semilla fija 16016, con muestras nuevas al cambiar n. La referencia al omitir X₀ es 1+0,35·1,2/(1+1,2²)≈1,172.</p>
    <p style={paragraph}>En la selección simple el lasso predice Y con D y X, dejando intercepto y D sin penalizar; luego MCO reestima el efecto con los controles seleccionados. La doble ejecuta lasso de Y sobre X y de D sobre X, toma la unión y ajusta MCO. En ambos casos se minimiza ||residuo||²/(2n)+λ||β||₁ y se usa la misma λ para las ramas.</p>
    <p style={paragraph}>Las medias y las frecuencias varían entre simulaciones. La doble selección no garantiza recuperar todos los confusores ni protege frente a confusión no observada. Los resultados dependen del modelo, n y λ; no prueban cobertura ni validez uniforme. Procedimiento de referencia: <a href="https://doi.org/10.1093/restud/rdt044" target="_blank" rel="noreferrer">Belloni, Chernozhukov y Hansen</a>; esta simulación es propia.</p>
  </Widget>;
}
