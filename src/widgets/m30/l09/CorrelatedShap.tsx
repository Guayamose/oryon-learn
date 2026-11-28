import { useState } from 'react';
import { Widget, Slider, BarChart, Readout, num, useNarrow } from '@/widgets/kit';

/** Juego normal: el predictor solo usa x1; la correlación afecta al juego condicional. */
export default function CorrelatedShap({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [rho,setRho]=useState(0.8);
  const narrow=useNarrow();
  // f(x)=x1, x=(1,1), E[X]=0. v({2})=rho; v({1})=v({1,2})=1.
  const obs1=1-rho/2, obs2=rho/2;
  return <Widget layout="bottom" hint={en?"Move the correlation. M is marginal and C conditional: x₂ informs x₁ even though f does not use x₂.":"Mueve la correlación. M es marginal y C condicional: x₂ informa sobre x₁, aunque f no use x₂."}
    onReset={()=>setRho(0.8)} controls={<Slider label={en?"Correlation":"Correlación"} value={rho} min={-0.9} max={0.9} step={0.1} onChange={setRho}/>}
    readouts={<><Readout label={en?"Interventional":"Intervencional"} value="(1, 0)"/><Readout label={en?"Observational":"Observacional"} value={`(${num(obs1,2)}, ${num(obs2,2)})`}/></>}>
    <BarChart data={[{label:narrow?'x1 M':'x1 marginal',value:1},{label:narrow?'x2 M':'x2 marginal',value:0},{label:narrow?'x1 C':'x1 cond.',value:obs1},{label:narrow?'x2 C':'x2 cond.',value:obs2}]}/>
  </Widget>;
}
