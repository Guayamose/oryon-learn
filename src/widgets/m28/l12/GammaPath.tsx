import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Slider, Readout, Legend, num, pct, type Vec2 } from '@/widgets/kit';
import { call, delta, greeks, rng } from './math';
const g=rng(281201), z=Array.from({length:64},()=>g.normal());

/** Call comprada y acción vendida; efectivo autofinanciado, r=0. */
export default function GammaPath({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [real,setReal]=useState(.3),[implied,setImplied]=useState(.2);
  const data=useMemo(()=>{
    const n=64,dt=1/n,K=100;let S=100,h=delta(S,K,0,implied,1),cash=h*S-call(S,K,0,0,implied,1),gain=0,decay=0;
    const exact:Vec2[]=[[0,0]],approx:Vec2[]=[[0,0]],gamma:Vec2[]=[[0,0]],theta:Vec2[]=[[0,0]];
    for(let i=0;i<n;i++){
      const tau=1-i*dt,gr=greeks(S,K,0,implied,tau),next=S*Math.exp(-.5*real*real*dt+real*Math.sqrt(dt)*z[i]),ds=next-S;
      gain+=.5*gr.gamma*ds*ds;decay+=gr.theta*dt;
      const t=(i+1)*dt,V=call(next,K,0,0,implied,1-t),pnl=V-h*next+cash;
      exact.push([t,pnl]);gamma.push([t,gain]);theta.push([t,decay]);approx.push([t,gain+decay]);
      const hnew=t<1?delta(next,K,0,implied,1-t):0;cash+=(hnew-h)*next;h=hnew;S=next;
    }
    const all=[...exact,...gamma,...theta,...approx].map(p=>p[1]),lo=Math.min(0,...all),hi=Math.max(0,...all),pad=Math.max(1,(hi-lo)*.1);
    return {exact,gamma,theta,approx,lo:lo-pad,hi:hi+pad,final:exact[n][1],approxFinal:approx[n][1],terminal:S};
  },[real,implied]);
  return <Widget locale={locale} layout="bottom" hint={en ? "The exact curve includes financing the short position. Gamma and theta form a Taylor approximation. The sign of the P&L on an individual path can differ from the sign of its mean." : "La curva exacta incluye la financiación de la posición corta; gamma y theta son una aproximación de Taylor. El signo de una sola trayectoria puede diferir del promedio."} onReset={()=>{setReal(.3);setImplied(.2);}}
    controls={<><Slider label={en ? "Simulation volatility" : "Volatilidad de simulación"} value={real} min={.1} max={.5} step={.05} onChange={setReal} format={pct}/><Slider label={en ? "Implied volatility" : "Volatilidad implícita"} value={implied} min={.1} max={.4} step={.05} onChange={setImplied} format={pct}/></>}
    readouts={<><Readout label={en ? "Terminal S" : "S final"} value={num(data.terminal,2)}/><Readout label={en ? "Exact P&L" : "P&L exacto"} value={num(data.final,3)}/><Readout label={en ? "Approximate gamma + theta" : "Gamma + theta aproximados"} value={num(data.approxFinal,3)}/></>}>
    <Legend items={[{label:(en ? "Portfolio P&L" : "P&L de la cartera"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Cumulative gamma" : "Gamma acumulada"),color:'var(--viz-2)',kind:'line'},{label:(en ? "Cumulative theta" : "Theta acumulada"),color:'var(--viz-5)',kind:'line'},{label:'Gamma + theta',color:'var(--ink-2)',kind:'dash'}]}/>
    <Plot x={[-.05,1.05]} y={[data.lo,data.hi]} equal={false} height={280} xLabel={en ? "Time" : "Tiempo"} yLabel="P&L" ariaLabel={en ? "P&L attribution for a hedged call" : "Atribución de una call cubierta"}><Curve points={data.exact} color="var(--viz-1)" width={2}/><Curve points={data.gamma} color="var(--viz-2)"/><Curve points={data.theta} color="var(--viz-5)"/><Curve points={data.approx} color="var(--ink-2)" dashed/></Plot>
  </Widget>;
}
