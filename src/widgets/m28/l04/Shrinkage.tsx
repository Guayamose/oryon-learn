import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, LineChart, Slider, Button, Readout, num, pct, type Vec2 } from '@/widgets/kit';
import { market, solve, mv, eigenvalues, type Matrix } from './lib';

/** Compara la contracción lineal con la verdad conocida de una muestra simulada. */
export default function Shrinkage({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [intensity,setIntensity]=useState(.3),[seed,setSeed]=useState(28042);
  const data=useMemo(()=>{
    const t=50,n=6,M=market(n,t,seed),S=M.sample.map(row=>row.map(v=>v*(t-1)/t));
    const avg=S.reduce((s,row,i)=>s+row[i],0)/n;
    const F=S.map((row,i)=>row.map((_,j)=>i===j?avg:0));
    let numerator=0,denominator=0,ss=0;
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){const a=F[i][j]-S[i][j];numerator+=a*(M.cov[i][j]-S[i][j]);denominator+=a*a;ss+=S[i][j]**2;}
    const oracle=Math.max(0,Math.min(1,numerator/denominator));
    const fourth=M.X.reduce((sum,row)=>sum+row.reduce((s,x,i)=>s+(x-M.mean[i])**2,0)**2,0)/t;
    const beta=(fourth-ss)/(n*t), delta=denominator/n;
    const lw=Math.max(0,Math.min(1,beta/delta));
    const metrics=(d:number)=>{
      const cov:Matrix=S.map((row,i)=>row.map((v,j)=>(1-d)*v+d*F[i][j]));
      const error=Math.sqrt(cov.reduce((s,row,i)=>s+row.reduce((q,x,j)=>q+(x-M.cov[i][j])**2,0),0));
      const x=solve(cov,M.mu.map(()=>1));
      const total=x?.reduce((a,b)=>a+b,0) ?? 0;
      const risk=x && total!==0 ? mv(x.map(v=>v/total),M.mu,M.cov)[0] : NaN;
      const eig=eigenvalues(cov), condition=eig[eig.length-1]/eig[0];
      return [error,risk,condition];
    };
    const raw=Array.from({length:51},(_,i)=>metrics(i/50)), base=raw[0];
    const labels=en ? ['Covariance error','Realized GMV volatility','Condition number'] : ['Error de covarianza','Volatilidad GMV realizada','Condición'];
    const series=labels.map((name,k)=>({name,points:raw.map((v,i)=>[i/50,v[k]/base[k]] as Vec2)}));
    return {oracle,lw,series,metrics};
  },[seed,en]);
  const current=data.metrics(intensity);
  return <Widget locale={locale} layout="bottom" hint={en ? "Vary shrinkage intensity. The vertical line marks Ledoit–Wolf. Compare it with the oracle choice." : "Desliza la intensidad. La línea vertical marca Ledoit-Wolf; compara sus valores con el oráculo."} onReset={()=>{setIntensity(.3);setSeed(28042);}}
    controls={<><Slider label={en ? "Intensity δ" : "Intensidad δ"} value={intensity} min={0} max={1} step={.02} onChange={setIntensity} format={pct}/><Button onClick={()=>setSeed(seed+1)}>{en ? "New sample" : "Nueva muestra"}</Button></>}
    readouts={<><Readout label={en ? "Oracle δ for this sample" : "δ oráculo de esta muestra"} value={pct(data.oracle)}/><Readout label={en ? "Ledoit–Wolf δ" : "δ de Ledoit-Wolf"} value={pct(data.lw)}/><Readout label={en ? "Frobenius error" : "Error de Frobenius"} value={num(current[0],4)}/><Readout label={en ? "True GMV volatility" : "Volatilidad GMV verdadera"} value={pct(current[1])}/><Readout label={en ? "Condition number" : "Número de condición"} value={num(current[2],2)}/></>}>
    <LineChart series={data.series} x={{label:(en ? "Intensity δ" : "Intensidad δ"),domain:[0,1]}} y={{label:(en ? "Ratio to the unshrunk sample" : "Razón frente a muestra sin contraer")}} marker={Math.round(data.lw*10000)/10000} endDots={false}/>
  </Widget>;
}
