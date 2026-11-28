import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Readout, Callout, Legend, num, type Vec2 } from '@/widgets/kit';
import { svi,gfun,density,bsTotal } from './math';
export default function SmileDensity({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [b,setB]=useState(.12),[rho,setRho]=useState(-.4),[s,setS]=useState(.2);
 const data=useMemo(()=>{
  const p={a:.025,b,rho,m:0,s},smile:Vec2[]=[],den:Vec2[]=[];let min=Infinity,Kmin=100;
  for(let i=0;i<=160;i++){const K=60+i*.5,k=Math.log(K/100),x=svi(k,p),g=gfun(k,x.w,x.wk,x.wkk);smile.push([K,Math.sqrt(x.w)]);den.push([K,density(k,x.w,x.wk,x.wkk)]);if(g<min){min=g;Kmin=K;}}
  const butterfly=bsTotal(Kmin-1,svi(Math.log((Kmin-1)/100),p).w)-2*bsTotal(Kmin,svi(Math.log(Kmin/100),p).w)+bsTotal(Kmin+1,svi(Math.log((Kmin+1)/100),p).w);
  const ys=den.map(p=>p[1]),lo=Math.min(0,...ys)-.002,hi=Math.max(...ys)+.003;
  return {smile,den,min,Kmin,butterfly,lo,hi};
 },[b,rho,s]);
 return <Widget locale={locale} layout="bottom" hint={en ? "r = q = 0, T = 1. Both the diagnostic and the butterfly use the displayed grid. Violations can still occur between or beyond its points." : "r = q = 0, T = 1. El diagnóstico y la mariposa se calculan en la cuadrícula mostrada; ausencia de violaciones en ella no prueba ausencia global."} onReset={()=>{setB(.12);setRho(-.4);setS(.2);}}
  controls={<><Slider label={en ? "Slope b" : "Pendiente b"} value={b} min={.02} max={.8} step={.02} onChange={setB}/><Slider label={en ? "Asymmetry ρ" : "Asimetría ρ"} value={rho} min={-.9} max={.9} step={.1} onChange={setRho}/><Slider label={en ? "Curvature s" : "Curvatura s"} value={s} min={.05} max={.4} step={.05} onChange={setS}/></>}
  readouts={<><Readout label={en ? "Minimum g on the grid" : "Mínimo g en rejilla"} value={num(data.min,3)}/><Readout label={en ? "Strike at the minimum" : "Strike del mínimo"} value={num(data.Kmin,1)}/><Readout label={en ? "Unit-width butterfly cost" : "Coste mariposa de ancho 1"} value={num(data.butterfly,5)}/>{data.butterfly<0&&<Callout tone="warn">{en ? 'A negative cost for a nonnegative butterfly payoff is a discrete arbitrage violation.' : 'Coste negativo para un pago mariposa no negativo: violación discreta.'}</Callout>}</>}>
  <Legend items={[{label:(en ? "Implied volatility" : "Volatilidad implícita"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Implied density" : "Densidad implicada"),color:'var(--viz-2)',kind:'line'}]}/>
  <Plot x={[55,145]} y={[0,1.2*Math.max(...data.smile.map(x=>x[1]))]} margin={{left:48,right:12,bottom:24,top:10}} equal={false} height={180} xLabel="Strike K" yLabel={en ? "Implied σ" : "σ implícita"} ariaLabel={en ? "Implied volatility smile" : "Sonrisa implícita"}><Curve points={data.smile} color="var(--viz-1)"/></Plot>
  <Plot x={[55,145]} y={[data.lo,data.hi]} margin={{left:48,right:12,bottom:24,top:10}} equal={false} height={180} xLabel="Strike K" yLabel={en ? "Density" : "Densidad"} ariaLabel={en ? "Density and butterfly" : "Densidad y mariposa"}><Segment from={[60,0]} to={[140,0]} color="var(--ink-3)" dashed/><Curve points={data.den} color="var(--viz-2)"/></Plot>
 </Widget>;
}
