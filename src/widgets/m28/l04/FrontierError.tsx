import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Slider, Button, Legend, Readout, pct, type Vec2 } from '@/widgets/kit';
import { market, frontierWeights, mv } from './lib';

/** Compara la frontera verdadera, la estimada y la valoración verdadera de pesos estimados. */
export default function FrontierError({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n,setN]=useState(6),[t,setT]=useState(50),[seed,setSeed]=useState(2804);
  const data=useMemo(()=>{
    const M=market(n,t,seed), exact:Vec2[]=[], estimated:Vec2[]=[], actual:Vec2[]=[];
    for(let i=0;i<=50;i++) {const target=.04+i*.08/50;
      const a=frontierWeights(M.mu,M.cov,target),b=frontierWeights(M.mean,M.sample,target);
      if(a && b){exact.push(mv(a,M.mu,M.cov));estimated.push(mv(b,M.mean,M.sample));actual.push(mv(b,M.mu,M.cov));}}
    return {exact,estimated,actual};
  },[n,t,seed]);
  return <Widget locale={locale} hint={en ? "Change the number of assets and observations, or draw another sample. Evaluate the estimated weights under the true moments." : "Cambia el número de activos y observaciones, o toma otra muestra. Compara lo estimado con la evaluación bajo los momentos verdaderos."} onReset={()=>{setN(6);setT(50);setSeed(2804);}}
    controls={<><Slider label={en ? "Number of assets N" : "Número de activos N"} value={n} min={3} max={10} step={1} onChange={setN} /><Slider label={en ? "Observations T" : "Observaciones T"} value={t} min={20} max={200} step={5} onChange={setT} /><Button onClick={()=>setSeed(seed+1)}>{en ? "New sample" : "Nueva muestra"}</Button></>}
    readouts={<Readout label={en ? "Target means" : "Objetivos de media"} value={`${pct(.04)} ${en ? 'to' : 'a'} ${pct(.12)}`} />}>
    <Legend items={[{label:(en ? "True frontier" : "Frontera verdadera"),color:'var(--ink-2)',kind:'line'},{label:(en ? "In-sample estimate" : "Estimación en muestra"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Estimated weights, true moments" : "Pesos estimados, momentos verdaderos"),color:'var(--viz-5)',kind:'line'}]} />
    <Plot x={[-.04,.5]} y={[-.03,.19]} equal={false} height={290} xLabel={en ? "Volatility" : "Volatilidad"} yLabel={en ? "Mean" : "Media"} ariaLabel={en ? "True, estimated, and realized frontiers" : "Fronteras verdadera, estimada y realizada"}>
      <Curve points={data.exact} color="var(--ink-2)" width={2}/><Curve points={data.estimated} color="var(--viz-1)" width={2}/><Curve points={data.actual} color="var(--viz-5)" width={2}/>
    </Plot>
  </Widget>;
}
