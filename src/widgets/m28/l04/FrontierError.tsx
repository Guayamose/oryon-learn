import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Slider, Button, Legend, Readout, pct, type Vec2 } from '@/widgets/kit';
import { market, frontierWeights, mv } from './lib';

/** Compara la frontera verdadera, la estimada y la valoración verdadera de pesos estimados. */
export default function FrontierError() {
  const [n,setN]=useState(6),[t,setT]=useState(50),[seed,setSeed]=useState(2804);
  const data=useMemo(()=>{
    const M=market(n,t,seed), exact:Vec2[]=[], estimated:Vec2[]=[], actual:Vec2[]=[];
    for(let i=0;i<=50;i++) {const target=.04+i*.08/50;
      const a=frontierWeights(M.mu,M.cov,target),b=frontierWeights(M.mean,M.sample,target);
      if(a && b){exact.push(mv(a,M.mu,M.cov));estimated.push(mv(b,M.mean,M.sample));actual.push(mv(b,M.mu,M.cov));}}
    return {exact,estimated,actual};
  },[n,t,seed]);
  return <Widget hint="Cambia el número de activos y observaciones, o toma otra muestra. Compara lo estimado con la evaluación bajo los momentos verdaderos." onReset={()=>{setN(6);setT(50);setSeed(2804);}}
    controls={<><Slider label="Número de activos N" value={n} min={3} max={10} step={1} onChange={setN} /><Slider label="Observaciones T" value={t} min={20} max={200} step={5} onChange={setT} /><Button onClick={()=>setSeed(seed+1)}>Nueva muestra</Button></>}
    readouts={<Readout label="Objetivos de media" value={`${pct(.04)} a ${pct(.12)}`} />}>
    <Legend items={[{label:'Frontera verdadera',color:'var(--ink-2)',kind:'line'},{label:'Estimación en muestra',color:'var(--viz-1)',kind:'line'},{label:'Pesos estimados, momentos verdaderos',color:'var(--viz-5)',kind:'line'}]} />
    <Plot x={[-.04,.5]} y={[-.03,.19]} equal={false} height={290} xLabel="Volatilidad" yLabel="Media" ariaLabel="Fronteras verdadera, estimada y realizada">
      <Curve points={data.exact} color="var(--ink-2)" width={2}/><Curve points={data.estimated} color="var(--viz-1)" width={2}/><Curve points={data.actual} color="var(--viz-5)" width={2}/>
    </Plot>
  </Widget>;
}
