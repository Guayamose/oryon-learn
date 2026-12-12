import { useState } from 'react';
import { Legend, Readout, Select, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { mte, mteEffects, mteWeights } from './mte-model';

const snap=(x:number)=>Math.round(x*20)/20;
export default function MTECurve({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [lo,setLo]=useState(.2),[hi,setHi]=useState(.8),[slope,setSlope]=useState(1.4),[curve,setCurve]=useState(.8),[ref,width]=useWidth<HTMLDivElement>(640,260);
  const [shown,setShown]=useState<'all'|'ate'|'att'|'atu'|'late'>('all');
  const estimates=mteEffects(lo,hi,slope,curve),left=45,right=width-14,x=(u:number)=>left+u*(right-left);
  const points=Array.from({length:101},(_,i)=>mte(i/100,slope,curve));
  const low=Math.min(0,...points)-.15,high=Math.max(0,...points)+.15,top=16,bottom=142;
  const y=(v:number)=>bottom-(v-low)/(high-low)*(bottom-top);
  const segment=(a:number,b:number)=>Array.from({length:51},(_,i)=>{const u=a+(b-a)*i/50;return r2(x(u))+','+r2(y(mte(u,slope,curve)));}).join(' ');
  const maxWeight=Math.max(1,1/(hi-lo),1/estimates.treated,1/(1-estimates.treated))*1.08;
  const wtop=204,wbottom=350,wy=(v:number)=>wbottom-v/maxWeight*(wbottom-wtop);
  const weightLine=(name:'ate'|'att'|'atu')=>[0,lo,hi,1].map(u=>r2(x(u))+','+r2(wy(mteWeights(u,lo,hi)[name]))).join(' ');
  const lateLine=[[0,0],[lo,0],[lo,1/(hi-lo)],[hi,1/(hi-lo)],[hi,0],[1,0]].map(([u,v])=>r2(x(u))+','+r2(wy(v))).join(' ');
  const needs=[...(lo>0||hi<1?['ATE']:[]),...(lo>0?['ATT']:[]),...(hi<1?['ATU']:[])];
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the curve and support; compare weights and see which parts require extrapolation." : "Modifica la curva y el soporte; compara los pesos y observa qué partes requieren extrapolación."}
    onReset={()=>{setLo(.2);setHi(.8);setSlope(1.4);setCurve(.8);setShown('all');}}
    controls={<><Slider label={en ? "Lower support endpoint" : "Extremo inferior del soporte"} min={0} max={.95} step={.05} value={lo} onChange={v=>setLo(snap(Math.min(v,hi-.05)))}/><Slider label={en ? "Upper support endpoint" : "Extremo superior del soporte"} min={.05} max={1} step={.05} value={hi} onChange={v=>setHi(snap(Math.max(v,lo+.05)))}/><Slider label={en ? "MTE slope" : "Pendiente de MTE"} min={-2} max={2} step={.1} value={slope} onChange={setSlope}/><Slider label={en ? "MTE curvature" : "Curvatura de MTE"} min={-3} max={3} step={.1} value={curve} onChange={setCurve}/><Select label={en ? "Weight curves shown" : "Curvas de peso visibles"} value={shown} onChange={setShown} options={[{value:'all',label:en ? 'All' : 'Todas'},{value:'ate',label:'ATE'},{value:'att',label:'ATT'},{value:'atu',label:'ATU'},{value:'late',label:'LATE'}]}/></>}
    readouts={<><Readout label={en ? "Model ATE" : "ATE del modelo"} value={num(estimates.ate,3)}/><Readout label={en ? "Model ATT" : "ATT del modelo"} value={num(estimates.att,3)}/><Readout label={en ? "Model ATU" : "ATU del modelo"} value={num(estimates.atu,3)}/><Readout label={en ? "Interval LATE" : "LATE del intervalo"} value={num(estimates.late,3)} emphasis/></>}>
    <p style={paragraph}>{en ? "Top: marginal effect by resistance U. The band marks propensity support; outside it, the dashed curve comes from the model. Bottom: each curve is a weight density integrating to one." : "Arriba: efecto marginal por resistencia U. La banda indica el soporte de la propensión; fuera de ella la curva discontinua proviene del modelo. Abajo: cada curva es una densidad de peso que integra uno."}</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="394" viewBox={'0 0 '+width+' 394'} role="img" aria-label={en ? "Marginal treatment effect curve and ATE, ATT, ATU and LATE weights" : "Curva del efecto marginal y pesos de ATE, ATT, ATU y LATE"}>
      <rect x={r2(x(lo))} y={top} width={r2(x(hi)-x(lo))} height={bottom-top} fill="var(--viz-1)" fillOpacity=".12"/>
      <line x1={left} x2={right} y1={r2(y(0))} y2={r2(y(0))} stroke="var(--line)"/>
      {lo>0&&<polyline points={segment(0,lo)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="4 4"/>}
      <polyline points={segment(lo,hi)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5"/>
      {hi<1&&<polyline points={segment(hi,1)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="4 4"/>}
      <text x="4" y={top+4} fill="var(--ink-2)" fontSize="10">{num(high,1)}</text><text x="4" y={bottom} fill="var(--ink-2)" fontSize="10">{num(low,1)}</text>
      <text x={left} y="182" fill="var(--ink)" fontSize="12">{en ? "Weights on U" : "Pesos sobre U"}</text>
      <rect x={r2(x(lo))} y={wtop} width={r2(x(hi)-x(lo))} height={wbottom-wtop} fill="var(--viz-1)" fillOpacity=".08"/>
      <line x1={left} x2={right} y1={wbottom} y2={wbottom} stroke="var(--line)"/>
      <text x={left-7} y={wtop+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(maxWeight,1)}</text><text x={left-7} y={wbottom+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">0</text>
      {(shown==='all'||shown==='ate')&&<polyline points={weightLine('ate')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>}
      {(shown==='all'||shown==='att')&&<polyline points={weightLine('att')} fill="none" stroke="var(--viz-2)" strokeWidth="2"/>}
      {(shown==='all'||shown==='atu')&&<polyline points={weightLine('atu')} fill="none" stroke="var(--viz-3)" strokeWidth="2"/>}
      {(shown==='all'||shown==='late')&&<polyline points={lateLine} fill="none" stroke="var(--viz-4)" strokeWidth="2" strokeDasharray="5 3"/>}
      {[0,.25,.5,.75,1].map(u=><text key={u} x={x(u)} y="370" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{num(u,2)}</text>)}
      <text x={(left+right)/2} y="391" textAnchor="middle" fill="var(--ink)" fontSize="12">{en ? "Resistance U" : "Resistencia U"}</text>
    </svg></div>
    <Legend items={[{label:'ATE',color:'var(--viz-1)'},{label:'ATT',color:'var(--viz-2)'},{label:'ATU',color:'var(--viz-3)'},{label:(en ? 'Interval LATE' : 'LATE del intervalo'),color:'var(--viz-4)',kind:'dash'}]}/>
    <p style={paragraph}>{en ? <>{needs.length?`With this support, ${needs.join(', ')} generally depend on MTE values outside it; displayed figures use the assumed full shape and are not identified without extrapolation.`:'The support covers [0,1]: under the model assumptions the curve is identified throughout its interior, without extrapolation for these integrals.'} Interval LATE uses the portion between its endpoints.</> : <>{needs.length?`Con este soporte, ${needs.join(', ')} dependen en general de valores de MTE fuera de él; las cifras mostradas usan la forma completa supuesta, no están identificadas sin extrapolación.`:'El soporte cubre [0,1]: bajo los supuestos del modelo la curva queda identificada en todo el interior, sin extrapolar para estas integrales.'} El LATE del intervalo usa la parte comprendida entre sus extremos.</>}</p>
    <p style={paragraph}>{en ? <>Model: U∼Uniform(0,1), P∼Uniform(a,b) independent of U, D=1{'{'}U≤P{'}'}, Y(0)=0.5+0.4U and Y(1)=Y(0)+τ(U), with τ(u)=1+s(u−0.5)+c((u−0.5)²−1/12). Endpoints a and b are the selected support; s and c control the curve. The treated proportion is E[P]=(a+b)/2.</> : <>Modelo: U∼Uniforme(0,1), P∼Uniforme(a,b) independiente de U, D=1{'{'}U≤P{'}'}, Y(0)=0,5+0,4U e Y(1)=Y(0)+τ(U), con τ(u)=1+s(u−0,5)+c((u−0,5)²−1/12). Los límites a y b son el soporte elegido; s y c controlan la curva. La proporción tratada es E[P]=(a+b)/2.</>}</p>
    <p style={paragraph}>{en ? <>Weights are 1 for ATE, P(P≥u)/E[P] for ATT, P(P&lt;u)/(1−E[P]) for ATU and 1{'{'}a≤u≤b{'}'}/(b−a) for LATE. Integrating τ(u) with each weight gives exact model values, not sample estimates. Independence of P and U and exclusion are assumptions; a zero first stage does not identify a LATE. See</> : <>Los pesos son 1 para ATE, P(P≥u)/E[P] para ATT, P(P&lt;u)/(1−E[P]) para ATU y 1{'{'}a≤u≤b{'}'}/(b−a) para el LATE. Integrar τ(u) con cada peso da las lecturas exactas del modelo, no estimaciones de una muestra. La independencia de P y U y la exclusión son supuestos; una primera etapa nula no identifica un LATE. Véanse</>} <a href="https://doi.org/10.1111/j.1468-0262.2005.00594.x" target="_blank" rel="noreferrer">{en ? "Heckman and Vytlacil (2005)" : "Heckman y Vytlacil (2005)"}</a>.</p>
  </Widget>;
}
