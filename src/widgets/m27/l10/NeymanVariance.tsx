import { useMemo, useState } from 'react';
import { Legend, Plot, Readout, Slider, Widget, num, pct, r2, usePlot } from '@/widgets/kit';
import { combinations, mean, sampleVariance } from './lib';

const N=12, N1=6, N0=N-N1;
type Assignment={estimate:number; neyman:number};
type Population={y0:number[];y1:number[];effectVariance:number;trueVariance:number};

/** Dos vectores centrados, ortogonales y de varianza muestral uno. */
export function neymanPopulation(correlation:number):Population {
  const raw=Array.from({length:N},(_,i)=>i-(N-1)/2);
  const squared=raw.map(x=>x*x), m2=mean(squared);
  const a=raw.map(x=>x/Math.sqrt(sampleVariance(raw)));
  const b=squared.map(x=>(x-m2)/Math.sqrt(sampleVariance(squared)));
  const y0=a, y1=a.map((x,i)=>1+correlation*x+Math.sqrt(1-correlation*correlation)*b[i]);
  const effects=y1.map((y,i)=>y-y0[i]);
  const effectVariance=sampleVariance(effects);
  return {y0,y1,effectVariance,trueVariance:sampleVariance(y1)/N1+sampleVariance(y0)/N0-effectVariance/N};
}

/** Distribución exacta sobre las 924 asignaciones equiprobables. */
export function neymanRandomization(population:Population):Assignment[] {
  return combinations(N,N1).map(indices=>{
    const treated=new Set(indices),y1:number[]=[],y0:number[]=[];
    for(let i=0;i<N;i++) (treated.has(i)?y1:y0).push(treated.has(i)?population.y1[i]:population.y0[i]);
    return {estimate:mean(y1)-mean(y0),neyman:sampleVariance(y1)/N1+sampleVariance(y0)/N0};
  });
}

function Marks({assignments,selected,trueVariance,expected,xmin,xmax}:{assignments:Assignment[];selected:number;trueVariance:number;expected:number;xmin:number;xmax:number}) {
  const {sx,sy}=usePlot();
  const picked=assignments[selected];
  return <g>
    {assignments.map((a,i)=><circle key={i} cx={r2(sx(a.estimate))} cy={r2(sy(a.neyman))} r="2" fill="var(--viz-1)" opacity=".65" />)}
    <line x1={r2(sx(xmin))} x2={r2(sx(xmax))} y1={r2(sy(trueVariance))} y2={r2(sy(trueVariance))} stroke="var(--viz-2)" strokeWidth="2.5" />
    <line x1={r2(sx(xmin))} x2={r2(sx(xmax))} y1={r2(sy(expected))} y2={r2(sy(expected))} stroke="var(--viz-3)" strokeWidth="2.2" strokeDasharray="6 4" />
    <circle cx={r2(sx(picked.estimate))} cy={r2(sy(picked.neyman))} r="5" fill="var(--viz-4)" stroke="var(--surface)" strokeWidth="1.5" />
  </g>;
}

/** Varianza exacta y estimador de Neyman bajo heterogeneidad de efectos. */
export default function NeymanVariance({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [correlation,setCorrelation]=useState(.4),[selected,setSelected]=useState(1);
  const population=useMemo(()=>neymanPopulation(correlation),[correlation]);
  const assignments=useMemo(()=>neymanRandomization(population),[population]);
  const expected=mean(assignments.map(a=>a.neyman));
  const chosen=assignments[selected-1];
  const less=assignments.filter(a=>a.neyman<population.trueVariance-1e-10).length;
  const xmin=Math.min(-.25,Math.floor(Math.min(...assignments.map(a=>a.estimate))*4)/4);
  const xmax=Math.max(1.3,Math.ceil(Math.max(...assignments.map(a=>a.estimate))*4)/4);
  const ymax=Math.ceil(Math.max(...assignments.map(a=>a.neyman),expected,population.trueVariance)*1.1*10)/10;
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the correlation, then find an assignment whose point lies below the true variance." : "Mueve la correlación; después busca una asignación cuyo punto quede por debajo de la varianza verdadera."}
    onReset={()=>{setCorrelation(.4);setSelected(1);}}
    controls={<>
      <Slider label={en ? "Finite-population correlation between Y(0) and Y(1)" : "Correlación finita entre Y(0) e Y(1)"} min={-1} max={1} step={.05} value={correlation} onChange={setCorrelation} />
      <Slider label={en ? "Specific assignment" : "Asignación concreta"} min={1} max={assignments.length} step={1} value={selected} onChange={setSelected} />
    </>}
    readouts={<>
      <Readout label={en ? "True variance" : "Varianza verdadera"} value={num(population.trueVariance,3)} emphasis />
      <Readout label={en ? "Neyman mean" : "Media de Neyman"} value={num(expected,3)} />
      <Readout label={en ? "Neyman for selected assignment" : "Neyman en asignación elegida"} value={num(chosen.neyman,3)} />
      <Readout label={en ? "Variance of effects" : "Varianza de efectos"} value={num(population.effectVariance,3)} />
      <Readout label={en ? "Assignments that underestimate" : "Asignaciones que subestiman"} value={pct(less/assignments.length,1)} />
    </>}>
    <p style={paragraph}>{en ? <>Each point is one of the {assignments.length} equally likely assignments: the horizontal axis shows the difference in means and the vertical axis its Neyman variance estimator. The highlighted mark is the selected assignment. The population ATE is 1.</> : <>Cada punto es una de las {assignments.length} asignaciones equiprobables: en horizontal está la diferencia de medias y en vertical su estimador de varianza de Neyman. La marca destacada corresponde a la asignación elegida. El ATE de esta población es 1.</>}</p>
    <Plot x={[xmin,xmax]} y={[0,ymax]} equal={false} height={270} xLabel={en ? "Difference in means" : "Diferencia de medias"} yLabel={en ? "Estimated variance" : "Varianza estimada"} ariaLabel={en ? "Distribution of assignments and Neyman variance" : "Distribución de asignaciones y varianza de Neyman"}>
      <Marks assignments={assignments} selected={selected-1} trueVariance={population.trueVariance} expected={expected} xmin={xmin} xmax={xmax} />
    </Plot>
    <div style={{marginTop:'1rem'}}><Legend items={[{label:(en ? 'Assignments' : 'Asignaciones'),color:'var(--viz-1)',kind:'dot'},{label:(en ? 'Selected assignment' : 'Asignación elegida'),color:'var(--viz-4)',kind:'dot'},{label:(en ? 'True variance' : 'Varianza verdadera'),color:'var(--viz-2)'},{label:(en ? 'Neyman mean' : 'Media de Neyman'),color:'var(--viz-3)',kind:'dash'}]} /></div>
    <p style={paragraph}>{en ? "Explicit population: for i=0,…,11 take aᵢ=i−5.5, centered and normalized to sample variance one. Take bᵢ=(i−5.5)² and center and normalize it likewise. They are orthogonal. Define Yᵢ(0)=aᵢ and Yᵢ(1)=1+ρaᵢ+√(1−ρ²)bᵢ: both variances are one and their finite-population correlation is exactly ρ." : "Población explícita: para i=0,…,11 toma aᵢ=i−5,5, centrado y normalizado a varianza muestral uno. Toma bᵢ=(i−5,5)², céntralo y normalízalo igual. Son ortogonales. Define Yᵢ(0)=aᵢ e Yᵢ(1)=1+ρaᵢ+√(1−ρ²)bᵢ: ambas varianzas son uno y su correlación finita es exactamente ρ."}</p>
    <p style={paragraph}>{en ? "With 6 treated and 6 controls, Var(Δ̂)=S₁²/6+S₀²/6−Sτ²/12. The observable estimator uses s₁²/6+s₀²/6. Its mean across assignments exceeds the true variance by Sτ²/12; they coincide if individual effects are constant, here with ρ=1. The inequality is in expectation: a particular assignment can underestimate variance, even with a constant effect. In a real application we cannot observe both potential outcomes and do not know the true line." : "Con 6 tratados y 6 controles, Var(Δ̂)=S₁²/6+S₀²/6−Sτ²/12. El estimador observable usa s₁²/6+s₀²/6. Su media sobre todas las asignaciones excede la varianza verdadera en Sτ²/12; coincide si el efecto individual es constante, aquí con ρ=1. La desigualdad es en esperanza: una asignación concreta puede subestimar la varianza, incluso con efecto constante. En una aplicación real no observamos ambos resultados potenciales y no conocemos la línea verdadera."}</p>
  </Widget>;
}
