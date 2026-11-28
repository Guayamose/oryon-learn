import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { initialScience, selectionPopulation } from './science-model';

const UNITS=initialScience();

/** Descomposición poblacional exacta para doce tipos y asignación logística. */
export default function SelectionBiasBars({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [strength,setStrength]=useState(1);
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const data=useMemo(()=>selectionPopulation(UNITS,strength),[strength]);
  const ate=UNITS.reduce((s,u)=>s+u.y1-u.y0,0)/UNITS.length;
  const min=Math.min(0,data.att,data.difference),max=Math.max(0,data.att,data.difference),pad=Math.max(.3,(max-min)*.15);
  const low=min-pad,high=max+pad,left=45,right=width-18;
  const sx=(v:number)=>left+(v-low)/(high-low)*(right-left);
  const segment=(a:number,b:number,y:number,color:string)=>
    <line x1={r2(sx(a))} x2={r2(sx(b))} y1={y} y2={y} stroke={color} strokeWidth="12" strokeLinecap="round" />;
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the direction of selection and watch how it adds to or subtracts from the effect on the treated." : "Cambia la dirección de selección y observa cómo suma o resta al efecto sobre tratados."}
    onReset={()=>setStrength(1)}
    controls={<Slider label={en ? "Assignment dependence: κ" : "Dependencia de la asignación: κ"} value={strength} min={-3} max={3} step={.1} onChange={setStrength} />}
    readouts={<>
      <Readout label="ATT" value={num(data.att,3)} />
      <Readout label={en ? "Selection bias" : "Sesgo de selección"} value={num(data.bias,3)} />
      <Readout label={en ? "Observational difference" : "Diferencia observacional"} value={num(data.difference,3)} emphasis />
      <Readout label="ATE" value={num(ate,3)} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "The difference between treated and controls combines the average effect on those treated with a difference in potential outcomes under control. The first bar starts at zero; the second starts where the first ends and may move forwards or backwards." : "La diferencia entre tratados y controles suma el efecto medio de quienes reciben tratamiento y una diferencia entre resultados potenciales bajo control. La primera barra parte de cero; la segunda comienza donde termina la primera y puede avanzar o retroceder."}</p>
    <Legend items={[{label:'ATT',color:'var(--viz-1)',kind:'line'},{label:(en ? 'Selection bias' : 'Sesgo de selección'),color:'var(--viz-2)',kind:'line'},{label:(en ? 'Total difference' : 'Diferencia total'),color:'var(--viz-3)',kind:'dot'}]} />
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height="170" viewBox={`0 0 ${width} 170`} role="img" aria-label={en ? "ATT plus selection bias gives the observational difference" : "Suma de ATT y sesgo de selección para obtener la diferencia observacional"}>
        <line x1={left} x2={right} y1="122" y2="122" stroke="var(--line)" />
        <line x1={r2(sx(0))} x2={r2(sx(0))} y1="20" y2="126" stroke="var(--ink-2)" />
        {segment(0,data.att,46,'var(--viz-1)')}
        <line x1={r2(sx(data.att))} x2={r2(sx(data.att))} y1="46" y2="88" stroke="var(--ink-2)" strokeDasharray="3 3" />
        {segment(data.att,data.difference,88,'var(--viz-2)')}
        <circle cx={r2(sx(data.difference))} cy="122" r="5" fill="var(--viz-3)" />
        {sx(0)-left>45&&<text x={left} y="143" fontSize="10" fill="var(--ink-2)">{num(low,2)}</text>}
        <text x={r2(sx(0))} y="143" textAnchor="middle" fontSize="10" fill="var(--ink-2)">0</text>
        {right-sx(0)>45&&<text x={right} y="143" textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(high,2)}</text>}
        <text x={r2((left+right)/2)} y="164" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{en ? "Outcome difference" : "Diferencia de resultados"}</text>
      </svg>
    </div>
    <p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}>E[Y|T=1] − E[Y|T=0] = ATT + E[Y(0)|T=1] − E[Y(0)|T=0] = {num(data.att,3)} {data.bias<0?'−':'+'} {num(Math.abs(data.bias),3)} = {num(data.difference,3)}.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "Model: twelve equally likely types, zᵢ=(i−5.5)/3, Yᵢ(0)=5+0.9zᵢ and Yᵢ(1)=Yᵢ(0)+1+0.25zᵢ, rounded to four decimal places. Assignment is Bernoulli with P(T=1|i)=1/[1+exp(−κzᵢ)]. Conditional means are calculated exactly by weighting each type by that probability; they are not a simulated sample." : "Modelo: doce tipos equiprobables, zᵢ=(i−5,5)/3, Yᵢ(0)=5+0,9zᵢ y Yᵢ(1)=Yᵢ(0)+1+0,25zᵢ, redondeados a cuatro decimales. La asignación es Bernoulli con P(T=1|i)=1/[1+exp(−κzᵢ)]. Las medias condicionales se calculan exactamente ponderando cada tipo por esa probabilidad; no son una muestra simulada."}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "If κ=0, treatment is independent of type and selection bias is zero. With negative κ, people with larger Y(0) are less likely to be treated: bias can hide or reverse a positive difference. ATT can change with κ as treated types change; it cannot simply be replaced by ATE." : "Si κ=0, el tratamiento es independiente del tipo y el sesgo de selección es cero. Con κ negativo, quienes tienen mayor Y(0) reciben tratamiento con menor probabilidad: el sesgo puede ocultar o invertir una diferencia positiva. El ATT puede cambiar con κ porque cambian los tipos tratados; no debe sustituirse por el ATE sin más."}</p>
  </Widget>;
}
