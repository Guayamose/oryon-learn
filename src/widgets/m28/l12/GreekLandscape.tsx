import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segmented, Select, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import { greeks, type Greek } from './math';

export default function GreekLandscape(){
  const [greek,setGreek]=useState<Greek>('gamma'),[portfolio,setPortfolio]=useState<'call'|'butterfly'>('call');
  const data=useMemo(()=>{
    const horizons=[.1,.5,1],weights=portfolio==='call'?[[100,1]]:[[90,-1],[100,2],[110,-1]];
    const lines=horizons.map(T=>Array.from({length:121},(_,i)=>{const S=60+i*2/3;return [S,weights.reduce((sum,[K,w])=>sum+w*greeks(S,K,.03,.25,T)[greek],0)] as Vec2;}));
    const ys=lines.flat().map(p=>p[1]),lo=Math.min(0,...ys),hi=Math.max(0,...ys),pad=Math.max((hi-lo)*.15,.001);
    return {lines,lo:lo-pad,hi:hi+pad,at:weights.reduce((sum,[K,w])=>sum+w*greeks(100,K,.03,.25,.5)[greek],0)};
  },[greek,portfolio]);
  return <Widget layout="bottom" hint="Derivadas por unidad de opción y cambios unitarios de parámetros; theta es por año y vega por cambio 1.0 de volatilidad. La mariposa corta es −call 90 + 2 calls 100 − call 110." onReset={()=>{setGreek('gamma');setPortfolio('call');}}
    controls={<><Select label="Griega" value={greek} onChange={setGreek} options={[{value:'delta',label:'Delta'},{value:'gamma',label:'Gamma'},{value:'vega',label:'Vega'},{value:'theta',label:'Theta'},{value:'rho',label:'Rho'}]}/><Segmented label="Cartera" value={portfolio} onChange={setPortfolio} options={[{value:'call',label:'Call'},{value:'butterfly',label:'Mariposa corta'}]}/></>}
    readouts={<Readout label="Valor en S=100, T=0.5" value={num(data.at,4)}/>}>
    <Legend items={[{label:'T = 0.1',color:'var(--viz-1)',kind:'line'},{label:'T = 0.5',color:'var(--viz-2)',kind:'line'},{label:'T = 1',color:'var(--viz-5)',kind:'line'}]}/>
    <Plot x={[50,145]} y={[data.lo,data.hi]} margin={{left:50,right:12,bottom:25,top:12}} height={270} equal={false} xLabel="Precio S" yLabel="Griega" ariaLabel="Griegas de una cartera para tres vencimientos">{data.lines.map((line,i)=><Curve key={i} points={line} color={['var(--viz-1)','var(--viz-2)','var(--viz-5)'][i]} width={2}/>)}</Plot>
  </Widget>;
}
