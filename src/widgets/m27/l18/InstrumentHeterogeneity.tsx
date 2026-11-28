import { useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, pct, r2, useWidth } from '@/widgets/kit';
import { binaryInstrument, mte } from './mte-model';

type Instrument='a'|'b';
const settings={a:{lo:.15,hi:.45},b:{lo:.55,hi:.85}};
export default function InstrumentHeterogeneity({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [choice,setChoice]=useState<Instrument>('a'),[slope,setSlope]=useState(1.4),[curve,setCurve]=useState(.8),[ref,width]=useWidth<HTMLDivElement>(640,260);
  const {lo,hi}=settings[choice],result=binaryInstrument(lo,hi,slope,curve),data=Array.from({length:101},(_,i)=>({u:i/100,v:mte(i/100,slope,curve)}));
  const low=Math.min(0,...data.map(q=>q.v))-.15,high=Math.max(0,...data.map(q=>q.v))+.15;
  const left=44,right=width-14,top=17,bottom=174,x=(u:number)=>left+u*(right-left),y=(v:number)=>bottom-(v-low)/(high-low)*(bottom-top);
  const path=data.map(q=>r2(x(q.u))+','+r2(y(q.v))).join(' '),paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the instrument and effect shape to compare complier populations." : "Cambia el instrumento y la forma del efecto para comparar las poblaciones de cumplidores."}
    onReset={()=>{setChoice('a');setSlope(1.4);setCurve(.8);}}
    controls={<><Segmented label={en ? "Binary instrument" : "Instrumento binario"} value={choice} onChange={setChoice} options={[{value:'a' as const,label:'A'},{value:'b' as const,label:'B'}]}/><Slider label={en ? "Effect slope" : "Pendiente del efecto"} min={-2} max={2} step={.1} value={slope} onChange={setSlope}/><Slider label={en ? "Effect curvature" : "Curvatura del efecto"} min={-3} max={3} step={.1} value={curve} onChange={setCurve}/></>}
    readouts={<><Readout label={en ? "Complier proportion" : "Proporción de cumplidores"} value={pct(result.firstStage,0)}/><Readout label={en ? "ITT on Y" : "ITT sobre Y"} value={num(result.itt,3)}/><Readout label="Wald = LATE" value={num(result.wald,3)} emphasis/><Readout label={en ? "Population ATE" : "ATE poblacional"} value={num(result.ate,3)}/></>}>
    <p style={paragraph}>{en ? "The band shows which people change treatment when the selected instrument moves from 0 to 1. The curve is their individual effect in the model; its average over the band is LATE." : "La franja muestra qué personas cambian de tratamiento cuando el instrumento elegido pasa de 0 a 1. La curva es su efecto individual en el modelo; su media sobre la franja es el LATE."}</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="220" viewBox={'0 0 '+width+' 220'} role="img" aria-label={en ? "Heterogeneous effect and complier subpopulation for the selected instrument" : "Efecto heterogéneo y subpoblación de cumplidores para el instrumento seleccionado"}>
      <rect x={r2(x(lo))} y={top} width={r2(x(hi)-x(lo))} height={bottom-top} fill="var(--viz-1)" fillOpacity=".16"/>
      <line x1={left} x2={right} y1={r2(y(0))} y2={r2(y(0))} stroke="var(--line)"/>
      <polyline points={path} fill="none" stroke="var(--viz-2)" strokeWidth="2.6"/>
      {[0,.25,.5,.75,1].map(u=><text key={u} x={x(u)} y="194" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{num(u,2)}</text>)}
      <text x={left-5} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(high,1)}</text>
      <text x={left-5} y={bottom} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(low,1)}</text>
      <text x={(left+right)/2} y="215" textAnchor="middle" fill="var(--ink)" fontSize="12">{en ? "Resistance U" : "Resistencia U"}</text>
    </svg></div>
    <Legend items={[{label:(en ? 'Effect Y(1)−Y(0)' : 'Efecto Y(1)−Y(0)'),color:'var(--viz-2)'},{label:(en ? 'Compliers' : 'Cumplidores'),color:'var(--viz-1)',kind:'area'}]}/>
    <p style={paragraph}>{en ? <>With this instrument, P(D=1|Z=0)={num(lo,2)} and P(D=1|Z=1)={num(hi,2)}. Wald divides the outcome difference {num(result.itt,3)} by the treatment difference {num(result.firstStage,2)}. These are exact model values, not sample estimates.</> : <>Con este instrumento, P(D=1|Z=0)={num(lo,2)} y P(D=1|Z=1)={num(hi,2)}. Wald divide la diferencia de resultados {num(result.itt,3)} entre la diferencia de tratamientos {num(result.firstStage,2)}. Son valores exactos del modelo, no estimaciones de una muestra.</>}</p>
    <p style={paragraph}>{en ? <>Shared model: U∼Uniform(0,1), Z is randomized binary and independent of U, D=1{'{'}U≤P(Z){'}'} and Y=Y(0)+D·τ(U), with Y(0)=0.5+0.4U. The curve is τ(u)=1+s(u−0.5)+c((u−0.5)²−1/12); s and c are the controls. A uses P(0)=0.15 and P(1)=0.45; B uses 0.55 and 0.85.</> : <>Modelo compartido: U∼Uniforme(0,1), Z binario aleatorizado e independiente de U, D=1{'{'}U≤P(Z){'}'} y Y=Y(0)+D·τ(U), con Y(0)=0,5+0,4U. La curva τ(u)=1+s(u−0,5)+c((u−0,5)²−1/12); s y c son los controles. A usa P(0)=0,15 y P(1)=0,45; B usa 0,55 y 0,85.</>}</p>
    <p style={paragraph}>{en ? "Both designs satisfy independence, exclusion and monotonicity in this model, with a positive first stage. They move different U intervals, so LATE may differ even when both are valid. Agreement with ATE follows here from effect shape, not instrument validity. See" : "Ambos diseños cumplen independencia, exclusión y monotonía en este modelo, con primera etapa positiva. Mueven intervalos distintos de U, de modo que LATE puede cambiar aunque ambos sean válidos. La coincidencia con ATE solo se deduce aquí de la forma del efecto, no de la validez del instrumento. Véase"} <a href="https://www.nber.org/papers/t0118" target="_blank" rel="noreferrer">{en ? "Imbens and Angrist, LATE identification" : "Imbens y Angrist, identificación de LATE"}</a>.</p>
  </Widget>;
}
