import { useState } from 'react';
import { Legend, Readout, Segmented, Widget, num, r2, useWidth } from '@/widgets/kit';
import { dagModel } from './longitudinal-model';

type Mode='none'|'adjust'|'ipw';
export default function TimeVaryingDilemma({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [mode,setMode]=useState<Mode>('none'),[ref,width]=useWidth<HTMLDivElement>(640,260),model=dagModel();
  const a=36,l=width*.36,b=width*.65,y=width-37,row=115,latent=34;
  const hot='var(--viz-2)',normal='var(--ink-2)',h=(active:boolean)=>active?hot:normal;
  const estimate=mode==='none'?model.noAdjust:mode==='adjust'?model.adjust:model.weighted;
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget locale={locale} layout="bottom" hint={en ? "Compare the regime contrast with two regressions and IPW." : "Compara el contraste de regímenes con dos regresiones y con IPW."} onReset={()=>setMode('none')}
    controls={<Segmented label={en ? "Method" : "Método"} value={mode} onChange={setMode} options={[{value:'none' as const,label:en ? 'Without L₁' : 'Sin L₁'},{value:'adjust' as const,label:en ? 'Adjust for L₁' : 'Ajustar L₁'},{value:'ipw' as const,label:'IPW'}]}/>}
    readouts={<><Readout label={en ? "Method contrast" : "Contraste del método"} value={num(estimate,3)} emphasis/><Readout label={en ? "True causal contrast" : "Contraste causal real"} value={num(model.truth,3)}/><Readout label="E[Y⁰⁰] / E[Y¹¹]" value={num(model.g0,1)+' / '+num(model.g1,1)}/></>}>
    <p style={paragraph}>{en ? "We compare setting (A₀,A₁)=(1,1) with (0,0). In regressions, the readout sums the A₀ and A₁ coefficients: it is a projection of the chosen model, not necessarily that causal contrast." : "Comparamos fijar (A₀,A₁)=(1,1) frente a (0,0). En las regresiones, la lectura suma los coeficientes de A₀ y A₁: es una proyección del modelo elegido, no necesariamente ese contraste causal."}</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="194" viewBox={'0 0 '+width+' 194'} role="img" aria-label={en ? "Graph of confounding affected by prior treatment" : "Grafo de confusión afectada por tratamiento previo"}>
      <defs><marker id="l24-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--ink-2)"/></marker><marker id="l24-arrow-hot" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--viz-2)"/></marker></defs>
      {[
        {d:`M ${a+20} ${row} L ${l-20} ${row}`,on:mode==='adjust'},
        {d:`M ${l+20} ${row} L ${b-20} ${row}`,on:mode==='none'},
        {d:`M ${b+20} ${row} L ${y-20} ${row}`,on:false},
        {d:`M ${l} ${latent+18} L ${l} ${row-20}`,on:mode==='adjust'},
        {d:`M ${l+18} ${latent} Q ${r2((l+y)/2)} 3 ${y} ${row-20}`,on:mode==='adjust'},
        {d:`M ${l+12} ${row+16} Q ${r2((l+y)/2)} 184 ${y-14} ${row+16}`,on:mode==='none'}
      ].map((edge,i)=><path key={i} d={edge.d} fill="none" stroke={h(edge.on)} strokeWidth={edge.on?2.6:1.5} markerEnd={`url(#${edge.on?'l24-arrow-hot':'l24-arrow'})`}/>)}
      {[{x:a,label:'A₀'},{x:l,label:'L₁'},{x:b,label:'A₁'},{x:y,label:'Y'}].map(n=><g key={n.label}><circle cx={r2(n.x)} cy={row} r="19" fill={n.label==='L₁'&&mode==='adjust'?'var(--viz-2)':'var(--surface-2)'} stroke="var(--ink-2)"/><text x={r2(n.x)} y={row+4} textAnchor="middle" fill="var(--ink)" fontSize="12">{n.label}</text></g>)}
      <circle cx={r2(l)} cy={latent} r="17" fill="var(--surface-2)" stroke="var(--ink-2)" strokeDasharray="3 2"/><text x={r2(l)} y={latent+4} textAnchor="middle" fill="var(--ink)" fontSize="12">U</text><text x={r2(l)} y="11" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{en ? 'unobserved' : 'no observado'}</text>
    </svg></div>
    <Legend items={[{label:en ? 'Highlighted path' : 'Camino destacado',color:'var(--viz-2)'},{label:en ? 'Other arrows' : 'Otras flechas',color:'var(--ink-2)'}]}/>
    {mode==='none'?<p style={paragraph}>{en ? <>Omitting L₁ from the regression containing both treatments leaves confounding for A₁ via A₁←L₁→Y. The sum of coefficients is {num(estimate,3)} in this distribution.</> : <>Al omitir L₁ en la regresión que incluye ambos tratamientos, queda confusión para A₁ por la vía A₁←L₁→Y. La suma de coeficientes es {num(estimate,3)} en esta distribución.</>}</p>:mode==='adjust'?<p style={paragraph}>{en ? <>Conditioning on L₁ blocks part of A₀’s mediation and opens collider A₀→L₁←U→Y. The sum of coefficients is {num(estimate,3)}; do not automatically interpret it as a total or identified direct effect.</> : <>Condicionar en L₁ bloquea parte de la mediación de A₀ y abre el colisionador A₀→L₁←U→Y. La suma de coeficientes es {num(estimate,3)}; no la interpretes automáticamente como efecto total ni como efecto directo identificado.</>}</p>:<p style={paragraph}>{en ? <>IPW uses the true probability of observed history, including decisions based on L₁, and reproduces the contrast {num(model.weighted,3)} in this population. In real data these probabilities are estimated and additional assumptions are needed.</> : <>IPW usa la probabilidad verdadera de la historia observada, incluidas las decisiones según L₁, y reproduce el contraste {num(model.weighted,3)} en esta población. En datos reales se estiman esas probabilidades y se necesitan hipótesis adicionales.</>}</p>}
    <p style={paragraph}>{en ? <>Exact model: U∼Bernoulli(0.3), independent A₀∼Bernoulli(0.5), L₁=A₀ XOR U, P(A₁=1|L₁)=0.2+0.6L₁ and Y=A₁+L₁+U. The A₁ decision has independent innovation. Enumerating eight states gives E[Y⁰⁰]={num(model.g0,1)} and E[Y¹¹]={num(model.g1,1)}. These are not real observations.</> : <>Modelo exacto: U∼Bernoulli(0,3), A₀∼Bernoulli(0,5) independiente, L₁=A₀ XOR U, P(A₁=1|L₁)=0,2+0,6L₁ e Y=A₁+L₁+U. La decisión A₁ tiene innovación independiente. Al enumerar los ocho estados, E[Y⁰⁰]={num(model.g0,1)} y E[Y¹¹]={num(model.g1,1)}. No son observaciones reales.</>}</p>
    <p style={paragraph}>{en ? <>Lack of adjustment does not bias every question: A₀ is randomized and its marginal effect allowing A₁ to act naturally is {num(model.natural,2)}. The dilemma above concerns joint regimes. The g-formula and IPW require consistency, sequential ignorability and positivity. See </> : <>La falta de ajuste no sesga toda pregunta: A₀ está aleatorizado y su efecto marginal dejando A₁ actuar naturalmente es {num(model.natural,2)}. El dilema anterior se refiere a los regímenes conjuntos. La g-fórmula e IPW requieren consistencia, ignorabilidad secuencial y positividad. Véase </>}<a href="https://miguelhernan.org/s/hernanrobins_WhatIf_2jan25.pdf" target="_blank" rel="noreferrer">Hernán y Robins</a>.</p>
  </Widget>;
}
