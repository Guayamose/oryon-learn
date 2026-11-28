import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, Segmented, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import { geoPrice, rng, stats } from './math';
type Method='raw'|'control'|'antithetic';
export default function AsianFunnel({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [method,setMethod]=useState<Method>('control');
 const data=useMemo(()=>{
  const g=rng(281301),n=32,dt=1/n,S=100,K=100,r=.03,sigma=.25,disc=Math.exp(-r),M=geoPrice(S,K,r,sigma,1,n);
  const sample=(anti:boolean)=>{let a=0,b=0,la=0,lb=0,x=S,y=S;for(let j=0;j<n;j++){const z=g.normal(),drift=(r-.5*sigma*sigma)*dt,shock=sigma*Math.sqrt(dt)*z;x*=Math.exp(drift+shock);y*=Math.exp(drift-shock);a+=x;b+=y;la+=Math.log(x);lb+=Math.log(y);}const A=disc*Math.max(a/n-K,0),G=disc*Math.max(Math.exp(la/n)-K,0);return anti?[(A+disc*Math.max(b/n-K,0))/2,(G+disc*Math.max(Math.exp(lb/n)-K,0))/2]:[A,G];};
  const pilot=Array.from({length:1024},()=>sample(false)),pa=pilot.map(x=>x[0]),pg=pilot.map(x=>x[1]),ma=stats(pa).mean,mg=stats(pg).mean;
  const beta=pilot.reduce((s,p)=>s+(p[0]-ma)*(p[1]-mg),0)/pilot.reduce((s,p)=>s+(p[1]-mg)**2,0);
  const xs:number[]=[],raws:number[]=[],ns=[128,256,512,1024,2048,4096,8192],curve:Vec2[]=[],lower:Vec2[]=[],upper:Vec2[]=[];
  for(let i=0;i<8192;i++){const [a,b]=sample(method==='antithetic');xs.push(method==='control'?a-beta*(b-M):a);raws.push(a);if(ns.includes(i+1)){const s=stats(xs),x=Math.log10(i+1);curve.push([x,s.mean]);lower.push([x,s.mean-1.96*s.se]);upper.push([x,s.mean+1.96*s.se]);}}
  const all=[...upper,...lower].map(p=>p[1]),lo=Math.min(...all),hi=Math.max(...all),pad=Math.max(.2,(hi-lo)*.15),last=stats(xs);
  return {curve,lower,upper,lo:lo-pad,hi:hi+pad,last,beta,factor:stats(raws).variance/last.variance};
 },[method]);
 return <Widget locale={locale} layout="bottom" hint={en ? "N counts independent units, with two paths per antithetic unit. The control variate estimates β on 1,024 separate pilot paths. The band uses a pointwise normal approximation." : "N cuenta unidades independientes: cada unidad antitética consume dos trayectorias. El control estima β en 1024 trayectorias piloto separadas; la banda es normal aproximada, no simultánea."} onReset={()=>setMethod('control')}
  controls={<Segmented label={en ? "Estimator" : "Estimador"} value={method} onChange={setMethod} options={[{value:'raw',label:(en ? "Plain" : "Simple")},{value:'control',label:(en ? "Control variate" : "Control")},{value:'antithetic',label:(en ? "Antithetic" : "Antitético")}]}/>} readouts={<><Readout label={en ? "Price with 8,192 units" : "Precio con 8192 unidades"} value={num(data.last.mean,4)}/><Readout label={en ? "Standard error" : "Error estándar"} value={num(data.last.se,4)}/><Readout label={en ? "Pilot β" : "β piloto"} value={num(data.beta,3)}/>{method==='control'&&<Readout label={en ? "Variance reduction per unit" : "Reducción de varianza por unidad"} value={num(data.factor,1)}/>}</>}>
  <Legend items={[{label:(en ? "Estimate" : "Estimación"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Pointwise 95% CI" : "IC 95 % puntual"),color:'var(--viz-1)',kind:'area'}]}/>
  <Plot x={[1.8,4.1]} y={[data.lo,data.hi]} margin={{left:48,bottom:26,right:14,top:10}} equal={false} height={270} xLabel="log₁₀ N" yLabel={en ? "Price" : "Precio"} ariaLabel={en ? "Convergence of the Asian option estimator" : "Convergencia del estimador de la asiática"}><Polygon points={[...data.upper,...data.lower.slice().reverse()]} fill="var(--viz-1)" fillOpacity={.16}/><Curve points={data.curve} color="var(--viz-1)" width={2}/></Plot>
 </Widget>;
}
