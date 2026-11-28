import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';

/** Caso publicado: 39 rangos distintos y estadístico positivo T=715. */
export function rosenbaumBounds(gamma:number):[number,number] {
  if(gamma<1||!Number.isFinite(gamma))throw new Error('Γ debe ser finito y al menos 1');
  const tail=(p:number)=>{
    const mass=new Float64Array(781);mass[0]=1;let last=0;
    for(let rank=1;rank<=39;rank++){
      for(let k=last+rank;k>=0;k--)mass[k]=(k<=last?mass[k]*(1-p):0)+(k>=rank?mass[k-rank]*p:0);
      last+=rank;
    }
    let total=0;for(let k=715;k<=780;k++)total+=mass[k];return total;
  };
  return [tail(1/(1+gamma)),tail(gamma/(1+gamma))];
}
export function criticalGamma(){
  let a=1,b=8;
  for(let i=0;i<40;i++){const m=(a+b)/2;if(rosenbaumBounds(m)[1]<.05)a=m;else b=m;}
  return (a+b)/2;
}
const pformat=(v:number)=>v<.001?v.toExponential(3):num(v,5);

export default function RosenbaumGamma({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [gamma,setGamma]=useState(1),[ref,width]=useWidth<HTMLDivElement>(640,260);
  const curve=useMemo(()=>Array.from({length:141},(_,i)=>{const g=1+i*.05;return {g,p:rosenbaumBounds(g)};}),[]);
  const critical=useMemo(()=>criticalGamma(),[]),current=rosenbaumBounds(gamma);
  const left=58,right=width-15,top=18,bottom=226;
  const x=(g:number)=>left+(g-1)/7*(right-left),y=(p:number)=>top+Math.max(0,Math.min(26,-Math.log10(p)))/26*(bottom-top);
  const line=(index:number)=>curve.map(s=>r2(x(s.g))+','+r2(y(s.p[index]))).join(' ');
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget locale={locale} layout="bottom" hint={en ? "Increase Γ and follow the upper p-value bound against the 0.05 threshold." : "Aumenta Γ y sigue el límite superior del valor p frente al umbral 0,05."}
    onReset={()=>setGamma(1)} controls={<Slider label={en ? "Assignment bias Γ" : "Sesgo de asignación Γ"} min={1} max={8} step={.05} value={gamma} onChange={setGamma}/>}
    readouts={<><Readout label={en ? "Lower p" : "p inferior"} value={pformat(current[0])}/><Readout label={en ? "Upper p" : "p superior"} value={pformat(current[1])} emphasis/><Readout label={en ? "Crossing of 0.05" : "Cruce con 0,05"} value={'Γ ≈ '+num(critical,3)}/></>}>
    <p style={paragraph}>{en ? "For each Γ, the curves bound the upper one-sided p-value under assignments compatible with that degree of bias. The vertical scale is logarithmic: do not mistake its bottom for zero." : "Para cada Γ, las curvas delimitan el valor p unilateral superior bajo asignaciones compatibles con ese grado de sesgo. La escala vertical es logarítmica: no confundas la parte inferior con cero."}</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="270" viewBox={'0 0 '+width+' 270'} role="img" aria-label={en ? "Exact one-sided p-value bounds versus gamma" : "Cotas exactas del valor p unilateral frente a gamma"}>
      {[0,5,10,15,20,25].map(k=><g key={k}><line x1={left} x2={right} y1={y(10**(-k))} y2={y(10**(-k))} stroke="var(--line)"/><text x={left-7} y={y(10**(-k))+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{k===0?'1':'10⁻'+k}</text></g>)}
      <line x1={left} x2={right} y1={y(.05)} y2={y(.05)} stroke="var(--ink)" strokeDasharray="4 3"/>
      <text x={right} y={y(.05)+12} textAnchor="end" fill="var(--ink)" fontSize="10">{en ? "0.05" : "0,05"}</text>
      <polyline points={line(0)} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>
      <polyline points={line(1)} fill="none" stroke="var(--viz-2)" strokeWidth="2"/>
      <line x1={r2(x(gamma))} x2={r2(x(gamma))} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="3 3"/>
      {[0,1].map(i=><circle key={i} cx={r2(x(gamma))} cy={r2(y(current[i]))} r="4" fill={i?'var(--viz-2)':'var(--viz-1)'} stroke="var(--surface)" strokeWidth="1.3"/>)}
      {[1,3,5,8].map(g=><text key={g} x={x(g)} y="245" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{g}</text>)}
      <text x={(left+right)/2} y="266" textAnchor="middle" fill="var(--ink)" fontSize="12">Γ</text>
    </svg></div>
    <Legend items={[{label:(en ? 'lower p' : 'p inferior'),color:'var(--viz-1)'},{label:(en ? 'upper p' : 'p superior'),color:'var(--viz-2)'},{label:(en ? 'Threshold 0.05' : 'Umbral 0,05'),color:'var(--ink)',kind:'dash'}]}/>
    <p style={paragraph}>{current[1]<.05?(en ? 'Rejection at the 0.05 level holds for every assignment allowed by this Γ.' : 'El rechazo al nivel 0,05 se mantiene para todas las asignaciones permitidas por este Γ.'):(en ? 'The upper bound reaches or exceeds 0.05: rejection is no longer guaranteed for every allowed assignment.' : 'El límite superior alcanza o supera 0,05: el rechazo ya no está garantizado para todas las asignaciones permitidas.')} {en ? "This does not show that such hidden bias actually exists." : "Esto no indica que exista realmente ese sesgo oculto."}</p>
    <p style={paragraph}>{en ? "Published example: 39 disjoint pairs of welders and controls, with T=715 and no tied ranks. The exact calculation uses P(Σᵢ iBᵢ ≥ 715), i=1,…,39, with independent Bᵢ of probability 1/(1+Γ) for the lower bound and Γ/(1+Γ) for the upper. Pairs are conditioned on one treated and one control; Γ bounds the assignment odds ratio within a pair." : "Ejemplo publicado: 39 pares disjuntos de soldadores y controles, con T=715 y sin empates de rangos. El cálculo exacto usa P(Σᵢ iBᵢ ≥ 715), i=1,…,39, con Bᵢ independientes de probabilidad 1/(1+Γ) para la cota inferior y Γ/(1+Γ) para la superior. Los pares se condicionan a un tratado y un control; Γ acota el cociente de odds de asignación dentro del par."}</p>
    <p style={paragraph}>{en ? "This is a one-sided test of the sharp null of zero effect, not a general ATE test or an interval for the effect. Source:" : "Es un contraste unilateral del nulo agudo de efecto cero, no una prueba general del ATE ni un intervalo para el efecto. Fuente:"} <a href="https://stewartschultz.com/statistics/books/Design%20of%20observational%20studies.pdf" target="_blank" rel="noreferrer">Rosenbaum, Design of Observational Studies, §§3.5 y 3.9</a>{en ? ". As context, " : ". Como contexto, "}<a href="https://doi.org/10.1111/j.1541-0420.2006.00717.x" target="_blank" rel="noreferrer">Rosenbaum (2007)</a>{en ? " mentions another tobacco and lung-cancer study insensitive to Γ=5; it is not the study shown or an exact critical threshold." : " menciona otro estudio sobre tabaco y cáncer de pulmón que era insensible a Γ=5; no es el estudio mostrado ni un umbral crítico exacto."}</p>
  </Widget>;
}
