import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Button, Readout, Legend, rng, num, type Vec2 } from '@/widgets/kit';
import { eigenvalues } from '../l04/lib';

/** Criterios calculados sobre la misma correlación sintética de 24 activos. */
export default function FactorCount({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [k,setK]=useState(2),[strength,setStrength]=useState(.7),[t,setT]=useState(120),[seed,setSeed]=useState(28073);
  const n=24;
  const d=useMemo(()=>{
    const g=rng(seed), B=Array.from({length:n},()=>Array.from({length:k},()=>strength*g.normal()));
    const X=Array.from({length:t},()=>{const z=Array.from({length:k},()=>g.normal());return B.map(row=>row.reduce((s,b,j)=>s+b*z[j],0)+g.normal());});
    const means=B.map((_,i)=>X.reduce((s,row)=>s+row[i],0)/t);
    const S=means.map((_,i)=>means.map((_,j)=>X.reduce((s,row)=>s+(row[i]-means[i])*(row[j]-means[j]),0)/t));
    const R=S.map((row,i)=>row.map((v,j)=>v/Math.sqrt(S[i][i]*S[j][j])));
    const eigen=eigenvalues(R).reverse(), upper=(1+Math.sqrt(n/t))**2;
    const mp=eigen.filter(v=>v>upper).length, total=eigen.reduce((a,b)=>a+b,0);
    let cumulative=0, explained=n;
    for(let i=0;i<n;i++){cumulative+=eigen[i];if(cumulative/total>=.8){explained=i+1;break;}}
    const penalty=(n+t)/(n*t)*Math.log(Math.min(n,t));
    const scores=Array.from({length:7},(_,j)=>Math.log(Math.max(1e-12,eigen.slice(j).reduce((a,b)=>a+b,0)/n))+j*penalty);
    const bai=scores.indexOf(Math.min(...scores));
    return {eigen,upper,mp,explained,bai};
  },[k,strength,t,seed]);
  const max=Math.max(d.upper,...d.eigen)*1.08;
  return <Widget locale={locale} layout="bottom" hint={en ? "The horizontal axis shows eigenvalue rank. MP gives a benchmark for independent noise. The Bai–Ng criterion considers 0 to 6 factors." : "El eje horizontal indica el orden del autovalor. MP es una referencia de ruido independiente; Bai-Ng se evalúa solo entre 0 y 6 factores."} onReset={()=>{setK(2);setStrength(.7);setT(120);setSeed(28073);}}
    controls={<><Slider label={en ? "True factors" : "Factores verdaderos"} value={k} min={0} max={3} step={1} onChange={setK}/><Slider label={en ? "Loading strength" : "Fuerza de cargas"} value={strength} min={.1} max={1} step={.1} onChange={setStrength}/><Slider label={en ? "Observations T" : "Observaciones T"} value={t} min={60} max={240} step={20} onChange={setT}/><Button onClick={()=>setSeed(seed+1)}>{en ? 'New sample' : 'Nueva muestra'}</Button></>}
    readouts={<><Readout label={en ? "MP noise edge" : "Borde MP de referencia"} value={num(d.upper,2)}/><Readout label={en ? "Above the edge" : "Encima del borde"} value={String(d.mp)}/><Readout label={en ? "Bai–Ng ICp2 (0 to 6)" : "Bai-Ng ICp2 (0 a 6)"} value={String(d.bai)}/><Readout label={en ? "For 80% of variance" : "Para 80 % de varianza"} value={String(d.explained)}/></>}>
    <Legend items={[{label:(en ? "Ranked eigenvalues" : "Autovalores ordenados"),color:'var(--viz-1)',kind:'line'},{label:(en ? "MP noise edge" : "Borde MP de referencia"),color:'var(--viz-2)',kind:'line'}]}/>
    <Plot x={[-2,25]} y={[-.1,max]} equal={false} height={270} yLabel={en ? "Eigenvalue" : "Autovalor"} ariaLabel={en ? "Ranked correlation eigenvalues and noise benchmark" : "Autovalores de correlación y referencia de ruido, por orden"}>
      <Curve points={d.eigen.map((v,i)=>[i+1,v] as Vec2)} color="var(--viz-1)" width={2}/><Segment from={[0,d.upper]} to={[25,d.upper]} color="var(--viz-2)" dashed/>
    </Plot>
  </Widget>;
}
