import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segmented, Readout, Legend, Callout, num, type Vec2 } from '@/widgets/kit';
import { N, rng, stats } from './math';
type Payoff='call'|'digital';
export default function GreekRace({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [kind,setKind]=useState<Payoff>('call');
 const d=useMemo(()=>{
  const g=rng(281304),S=100,K=100,r=.03,sigma=.25,h=1,discount=Math.exp(-r),a:number[]=[],b:number[]=[],c:number[]=[],d:number[]=[];
  const ST=(s:number,z:number)=>s*Math.exp(r-.5*sigma*sigma+sigma*z),pay=(s:number)=>kind==='call'?Math.max(s-K,0):Number(s>K);
  for(let i=0;i<8192;i++){const z=g.normal(),z2=g.normal(),s=ST(S,z);a.push(discount*(pay(ST(S+h,z))-pay(ST(S-h,z)))/(2*h));b.push(discount*(pay(ST(S+h,z))-pay(ST(S-h,z2)))/(2*h));c.push(kind==='call'?discount*(s>K?s/S:0):0);d.push(discount*pay(s)*z/(S*sigma));}
  const series=[a,b,c,d],ss=series.map(x=>stats(x)),ns=[256,512,1024,2048,4096,8192],curves=ss.map(s=>ns.map(n=>[Math.log10(n),-Math.log10(Math.max(s.se*Math.sqrt(8192/n),1e-7))] as Vec2));
  const all=curves.flat().filter((_,i)=>!(kind==='digital'&&i>=12&&i<18)).map(p=>p[1]),lo=Math.min(0,...all)-.2,hi=Math.max(...all)+.2;
  const d1=(r+.5*sigma*sigma)/sigma,d2=d1-sigma,ref=kind==='call'?N(d1):discount*Math.exp(-.5*d2*d2)/Math.sqrt(2*Math.PI)/(S*sigma);
  return {ss,curves,lo,hi,ref};
 },[kind]);
 return <Widget locale={locale} layout="bottom" hint={en ? "The vertical scale is −log₁₀ of the standard error estimated from 8,192 observations. A higher value means less error. For a digital payoff, the pathwise derivative is almost surely zero and gives a biased estimate of delta." : "La escala vertical es −log₁₀ del error estándar estimado desde 8192 observaciones: más alto significa menor error. Para digital, pathwise es cero casi siempre y no estima la delta verdadera."} onReset={()=>setKind('call')}
  controls={<Segmented label={en ? "Payoff" : "Pago"} value={kind} onChange={setKind} options={[{value:'call',label:'Call'},{value:'digital',label:'Digital'}]}/>} readouts={<><Readout label={en ? "Analytical delta" : "Delta analítica"} value={num(d.ref,5)}/><Readout label={en ? "Common / independent draws" : "Comunes / independientes"} value={`${num(d.ss[0].mean,5)} / ${num(d.ss[1].mean,5)}`}/><Readout label={en ? "Pathwise / likelihood ratio" : "Pathwise / verosimilitud"} value={`${num(d.ss[2].mean,5)} / ${num(d.ss[3].mean,5)}`}/>{kind==='digital'&&<Callout tone="warn">{en ? 'The zero pathwise derivative is biased for the discontinuous payoff.' : 'La derivada pathwise cero es sesgada para el pago discontinuo.'}</Callout>}</>}>
  <Legend items={[{label:(en ? "Differences with common draws" : "Diferencias comunes"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Differences with independent draws" : "Diferencias independientes"),color:'var(--viz-2)',kind:'line'},{label:'Pathwise',color:'var(--viz-5)',kind:'line'},{label:(en ? "Likelihood ratio" : "Verosimilitud"),color:'var(--ink-2)',kind:'dash'}]}/>
  <Plot x={[2.25,4.05]} y={[d.lo,d.hi]} margin={{left:48,right:12,bottom:25,top:12}} equal={false} height={270} xLabel="log₁₀ N" yLabel={en ? "−log₁₀ SE" : "−log₁₀ EE"} ariaLabel={en ? "Precision of delta by method" : "Precisión de delta por método"}>{d.curves.map((p,i)=>kind==='digital'&&i===2?null:<Curve key={i} points={p} color={['var(--viz-1)','var(--viz-2)','var(--viz-5)','var(--ink-2)'][i]} dashed={i===3}/>)}</Plot>
 </Widget>;
}
