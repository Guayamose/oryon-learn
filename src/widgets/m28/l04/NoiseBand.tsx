import { useMemo, useState } from 'react';
import { Widget, Histogram, Slider, Button, Readout, rng, num, pct } from '@/widgets/kit';
import { eigenvalues } from './lib';

/** Compara los autovalores de una correlación simulada con la ley de Marchenko-Pastur. */
export default function NoiseBand() {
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
  return <Widget layout="bottom" hint="Cambia N, T y los factores. La densidad es la referencia de identidad, no una prueba de señal." onReset={()=>{setN(20);setT(80);setF(0);setSeed(28041);}}
    controls={<><Slider label="Activos N" value={n} min={10} max={24} step={2} onChange={setN}/><Slider label="Observaciones T" value={t} min={12} max={160} step={4} onChange={setT}/><Slider label="Factores verdaderos" value={f} min={0} max={3} step={1} onChange={setF}/><Button onClick={()=>setSeed(seed+1)}>Nueva muestra</Button></>}
    readouts={<><Readout label="q = N / T" value={num(q,2)}/><Readout label="Borde superior" value={num(hi,3)}/><Readout label="Masa teórica en cero" value={pct(Math.max(0,1-1/q))}/><Readout label="Autovalores por encima del borde" value={String(values.filter(v=>v>hi).length)}/></>}>
    <Histogram values={values} bins={15} domain={[0,6]} density name="Correlación muestral" x={{label:'Autovalor'}} overlay={{name:'Marchenko-Pastur (identidad)',f:density,color:'var(--viz-2)'}} />
  </Widget>;
}
