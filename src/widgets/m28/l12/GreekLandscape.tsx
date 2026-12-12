import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segmented, Select, Readout, num, type Vec2 } from '@/widgets/kit';
import { greeks, type Greek } from './math';

export default function GreekLandscape({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [greek,setGreek]=useState<Greek>('gamma'),[portfolio,setPortfolio]=useState<'call'|'butterfly'>('call');
  const data=useMemo(()=>{
    const horizons=[.1,.5,1],weights=portfolio==='call'?[[100,1]]:[[90,-1],[100,2],[110,-1]];
    const lines=horizons.map(T=>Array.from({length:121},(_,i)=>{const S=60+i*2/3;return [S,weights.reduce((sum,[K,w])=>sum+w*greeks(S,K,.03,.25,T)[greek],0)] as Vec2;}));
    const ys=lines.flat().map(p=>p[1]),lo=Math.min(0,...ys),hi=Math.max(0,...ys),pad=Math.max((hi-lo)*.15,.001);
    return {lines,lo:lo-pad,hi:hi+pad,at:weights.reduce((sum,[K,w])=>sum+w*greeks(100,K,.03,.25,.5)[greek],0)};
  },[greek,portfolio]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Derivatives are per option and per unit change of a parameter. Theta is annual and vega is per 1.0 change in volatility. The short butterfly is −call 90 + 2 calls 100 − call 110." : "Derivadas por unidad de opción y cambios unitarios de parámetros; theta es por año y vega por cambio 1.0 de volatilidad. La mariposa corta es −call 90 + 2 calls 100 − call 110."} onReset={()=>{setGreek('gamma');setPortfolio('call');}}
    controls={<><Select label={en ? "Greek" : "Griega"} value={greek} onChange={setGreek} options={[{value:'delta',label:'Delta'},{value:'gamma',label:'Gamma'},{value:'vega',label:'Vega'},{value:'theta',label:'Theta'},{value:'rho',label:'Rho'}]}/><Segmented label={en ? "Portfolio" : "Cartera"} value={portfolio} onChange={setPortfolio} options={[{value:'call',label:'Call'},{value:'butterfly',label:(en ? "Short butterfly" : "Mariposa corta")}]}/></>}
    readouts={<Readout label={en ? "Value at S=100, T=0.5" : "Valor en S=100, T=0.5"} value={num(data.at,4)}/>}>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.4rem 1rem',fontSize:'var(--text-sm)'}}>{['T = 0.1','T = 0.5','T = 1'].map((label,i)=><span key={label} style={{display:'inline-flex',alignItems:'center',gap:4}}><svg width="34" height="12" aria-hidden="true"><line x1="1" x2="33" y1="6" y2="6" stroke={['var(--viz-1)','var(--viz-2)','var(--viz-5)'][i]} strokeWidth="2" strokeDasharray={[undefined,'7 3','2 3'][i]}/></svg>{label}</span>)}</div>
    <Plot x={[50,145]} y={[data.lo,data.hi]} margin={{left:50,right:12,bottom:25,top:12}} height={270} equal={false} xLabel={en ? "Spot price S" : "Precio S"} yLabel={en ? "Greek" : "Griega"} ariaLabel={en ? "Portfolio Greeks for three maturities" : "Griegas de una cartera para tres vencimientos"}>{data.lines.map((line,i)=><g key={i} strokeDasharray={[undefined,'7 3','2 3'][i]}><Curve points={line} color={['var(--viz-1)','var(--viz-2)','var(--viz-5)'][i]} width={2}/></g>)}</Plot>
  </Widget>;
}
