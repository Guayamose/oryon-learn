import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Histogram, Slider, Button, Readout, rng, num, pct } from '@/widgets/kit';
import { eigenvalues } from './lib';

/** Compara los autovalores de una correlación simulada con la ley de Marchenko-Pastur. */
export default function NoiseBand({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n,setN]=useState(20),[t,setT]=useState(80),[f,setF]=useState(0),[seed,setSeed]=useState(28041);
  const q=n/t, lo=(1-Math.sqrt(q))**2, hi=(1+Math.sqrt(q))**2;
  const values=useMemo(()=>{
    const g=rng(seed);
    const B=Array.from({length:n},(_,i)=>Array.from({length:f},(_,j)=>.4*Math.sin((i+1)*(j+1))));
    const X=Array.from({length:t},()=>{const z=Array.from({length:f},()=>g.normal());return B.map(row=>row.reduce((s,v,j)=>s+v*z[j],0)+Math.sqrt(1-row.reduce((s,v)=>s+v*v,0))*g.normal());});
    const mean=B.map((_,i)=>X.reduce((s,row)=>s+row[i],0)/t);
    const S=B.map((_,i)=>B.map((_,j)=>X.reduce((s,row)=>s+(row[i]-mean[i])*(row[j]-mean[j]),0)/(t-1)));
    const R=S.map((row,i)=>row.map((v,j)=>v/Math.sqrt(S[i][i]*S[j][j])));
    return eigenvalues(R);
  },[n,t,f,seed]);
  const density=(x:number)=>x>lo && x<hi ? Math.sqrt((hi-x)*(x-lo))/(2*Math.PI*q*x) : 0;
  return <Widget locale={locale} layout="bottom" hint={en ? "Vary N, T, and the factors. The curve gives the identity-covariance reference density." : "Cambia N, T y los factores. La densidad es la referencia de identidad, no una prueba de señal."} onReset={()=>{setN(20);setT(80);setF(0);setSeed(28041);}}
    controls={<><Slider label={en ? "Assets N" : "Activos N"} value={n} min={10} max={24} step={2} onChange={setN}/><Slider label={en ? "Observations T" : "Observaciones T"} value={t} min={12} max={160} step={4} onChange={setT}/><Slider label={en ? "True factors" : "Factores verdaderos"} value={f} min={0} max={3} step={1} onChange={setF}/><Button onClick={()=>setSeed(seed+1)}>{en ? "New sample" : "Nueva muestra"}</Button></>}
    readouts={<><Readout label="q = N / T" value={num(q,2)}/><Readout label={en ? "Upper edge" : "Borde superior"} value={num(hi,3)}/><Readout label={en ? "Theoretical mass at zero" : "Masa teórica en cero"} value={pct(Math.max(0,1-1/q))}/><Readout label={en ? "Eigenvalues above the edge" : "Autovalores por encima del borde"} value={String(values.filter(v=>v>hi).length)}/></>}>
    <Histogram values={values} bins={15} domain={[0,6]} density name={en ? "Sample correlation" : "Correlación muestral"} x={{label:(en ? "Eigenvalue" : "Autovalor")}} overlay={{name:(en ? "Marchenko–Pastur (identity)" : "Marchenko-Pastur (identidad)"),f:density,color:'var(--viz-2)'}} />
  </Widget>;
}
