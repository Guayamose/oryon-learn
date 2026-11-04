import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { mediation } from './counterfactual-model';

type Order='direct'|'mediator';
export default function MediationDecomposition(){
  const [alpha,setAlpha]=useState(.8),[beta,setBeta]=useState(.4),[gamma,setGamma]=useState(1),[delta,setDelta]=useState(.6),[order,setOrder]=useState<Order>('direct');
  const [ref,width]=useWidth<HTMLDivElement>(640,260),m=mediation(alpha,beta,gamma,delta);
  const bars=[{label:'Efecto total',value:m.total,color:'var(--ink-2)'},
    {label:order==='direct'?'Directo puro':'Directo total',value:order==='direct'?m.pureDirect:m.totalDirect,color:'var(--viz-1)'},
    {label:order==='direct'?'Indirecto total':'Indirecto puro',value:order==='direct'?m.totalIndirect:m.pureIndirect,color:'var(--viz-2)'},
    ...m.controlled.map((value,i)=>({label:`Controlado m=${i}`,value,color:'var(--viz-3)'}))];
  const values=bars.map(b=>b.value),lo=Math.min(0,...values),hi=Math.max(0,...values),pad=Math.max(.3,(hi-lo)*.14),min=lo-pad,max=hi+pad;
  const left=118,right=width-48,x=(v:number)=>left+(v-min)/(max-min)*(right-left),paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  const first=order==='direct'?m.pureDirect:m.totalDirect,second=order==='direct'?m.totalIndirect:m.pureIndirect;
  return <Widget layout="bottom" hint="Cambia la interacción y el orden del desglose; compara los efectos controlados." onReset={()=>{setAlpha(.8);setBeta(.4);setGamma(1);setDelta(.6);setOrder('direct');}}
    controls={<><Slider label="Efecto de X sobre M: α" min={-2} max={2} step={.1} value={alpha} onChange={setAlpha}/><Slider label="Coeficiente directo: β" min={-2} max={2} step={.1} value={beta} onChange={setBeta}/><Slider label="Coeficiente de M: γ" min={-2} max={2} step={.1} value={gamma} onChange={setGamma}/><Slider label="Interacción X·M: δ" min={-2} max={2} step={.1} value={delta} onChange={setDelta}/><Segmented label="Orden de descomposición" value={order} onChange={setOrder} options={[{value:'direct' as const,label:'Directo primero'},{value:'mediator' as const,label:'Mediador primero'}]}/></>}
    readouts={<><Readout label="Efecto total" value={num(m.total,2)} emphasis/><Readout label="Directo natural" value={num(first,2)}/><Readout label="Indirecto natural" value={num(second,2)}/></>}>
    <p style={paragraph}>Cada barra mide un efecto medio en unidades de Y. Los dos efectos naturales mostrados suman el total; cambiar el orden redistribuye la interacción entre ellos. Los efectos controlados fijan M en un mismo valor para todas las unidades.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="252" viewBox={'0 0 '+width+' 252'} role="img" aria-label="Efecto total y descomposición directa, indirecta y controlada">
      <line x1={r2(x(0))} x2={r2(x(0))} y1="10" y2="218" stroke="var(--ink-2)" strokeDasharray="4 4"/>
      {bars.map((bar,i)=>{const yy=27+i*32,zero=x(0),end=x(bar.value);return <g key={bar.label}>
        <text x={left-7} y={yy+4} textAnchor="end" fill="var(--ink)" fontSize="10">{bar.label}</text>
        <line x1={r2(zero)} x2={r2(end)} y1={yy} y2={yy} stroke={bar.color} strokeWidth="9" strokeLinecap="round"/>
        <text x={width-2} y={yy+4} textAnchor="end" fill="var(--ink)" fontSize="10">{num(bar.value,2)}</text>
      </g>})}
      <text x={r2(x(0))} y="239" textAnchor="middle" fill="var(--ink-2)" fontSize="10">0</text><text x={(left+right)/2} y="251" textAnchor="middle" fill="var(--ink)" fontSize="11">Cambio medio en Y</text>
    </svg></div>
    <p style={paragraph}>SCM explícito: X es Bernoulli(1/2), M=0,5+αX+Uₘ e Y=βX+γM+δXM+Uᵧ. Los errores normales de media cero son independientes entre sí y de X. Las barras son expectativas exactas del modelo, sin muestra simulada.</p>
    <p style={paragraph}>Escribe M₀ y M₁ para los mediadores bajo X=0 y X=1. Cambiar primero X da directo puro E[Y(1,M₀)−Y(0,M₀)]=β+0,5δ e indirecto total E[Y(1,M₁)−Y(1,M₀)]=α(γ+δ). Cambiar primero el mediador da indirecto puro αγ y directo total β+δ(0,5+α). Ambas sumas son β+αγ+δ(0,5+α). El directo controlado es β+δm.</p>
    <p style={paragraph}>Aquí los errores independientes dan las condiciones entre mundos del SCM y no hay confusor del mediador afectado por X. En datos reales, identificar efectos naturales requiere hipótesis adicionales, incluidas positividad y ausencia de confusión apropiada; no se deduce solo de observar X, M e Y. Véase <a href="https://arxiv.org/abs/1301.2300" target="_blank" rel="noreferrer">Pearl (2001)</a>.</p>
  </Widget>;
}
