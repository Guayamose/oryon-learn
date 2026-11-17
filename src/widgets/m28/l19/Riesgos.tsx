import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, num } from '@/widgets/kit';
import { covariance, variance, contributions, gmv, erc, hrp } from './lib';

const names=['A','B','C','D','E'];
const colors=names.map((_,i)=>`var(--viz-${i+1})`);
/** Muestra pesos y contribuciones de cuatro reglas bajo una covarianza positiva. */
export default function Riesgos() {
  const [alta,setAlta]=useState(.3),[rho,setRho]=useState(.7);
  const result=useMemo(()=>{
    const m=covariance([.08,.12,.16,.20,alta],rho);
    const weights=[[.2,.2,.2,.2,.2],gmv(m),erc(m),hrp(m)];
    return weights.map((w,i)=>({name:['1/N','GMV larga','ERC','HRP'][i],w,sigma:Math.sqrt(variance(m,w)),rc:contributions(m,w)}));
  },[alta,rho]);
  const bar=(values:number[],label:string)=><div role="img" aria-label={`${label}: ${values.map((v,i)=>`${names[i]} ${num(100*v,1)} por ciento`).join(', ')}`} style={{display:'flex',height:19,overflow:'hidden',borderRadius:4}}>{values.map((v,i)=><div key={i} style={{width:`${Math.max(0,100*v)}%`,background:colors[i]}} />)}</div>;
  return <Widget layout="bottom" hint="Aumenta la volatilidad E y la correlación interna. Compara pesos y aportaciones a la volatilidad." onReset={()=>{setAlta(.3);setRho(.7)}}
    controls={<><Slider label="Volatilidad E" value={alta} min={.12} max={.45} step={.01} onChange={setAlta} format={v=>`${num(100*v,0)} %`} /><Slider label="Intensidad de los bloques" value={rho} min={0} max={1} step={.05} onChange={setRho} format={v=>num(v,2)} /></>}
    readouts={result.map(x=><Readout key={x.name} label={`Volatilidad ${x.name}`} value={`${num(100*x.sigma,2)} %`} />)}>
    <p>Covarianza sintética: correlación común 0.15, más 0.5 por la intensidad entre activos del mismo bloque (A-B y C-D-E). La GMV es larga y HRP usa el orden de bloques mostrado.</p>
    <Legend items={names.map((label,i)=>({label,color:colors[i],kind:'area' as const}))} />
    {result.map(x=><div key={x.name} style={{padding:'0.5rem 0'}}><strong>{x.name}</strong><div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',margin:'0.3rem 0'}}>Pesos A a E (%): {x.w.map(v=>num(v*100,1)).join(' / ')}</div>{bar(x.w,`${x.name}, pesos`)}<div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',margin:'0.3rem 0'}}>Contribución al riesgo A a E (%): {x.rc.map(v=>num(100*v/x.sigma,1)).join(' / ')}</div>{bar(x.rc.map(v=>v/x.sigma),`${x.name}, contribuciones`)}</div>)}
  </Widget>;
}
