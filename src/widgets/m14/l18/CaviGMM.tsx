import { useState } from 'react';
import { Widget, Plot, PointMark, LineChart, Slider, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import data from './gmm_known_results.json';

/** Recorrido CAVI medido con una mezcla de 10 medias gaussianas y pesos Dirichlet. */
export default function CaviGMM() {
  const [step,setStep]=useState(0);
  const state=data.history[step];
  const elbos=data.history.map(s=>s.elbo);
  const lo=Math.min(...elbos), hi=Math.max(...elbos);
  return <Widget layout="bottom" hint="Avanza las iteraciones. El radio de cada centro indica su peso posterior; compara la poda con la evolución del ELBO." onReset={() => setStep(0)}
    controls={<Slider label="Iteración CAVI" min={0} max={data.history.length-1} step={1} value={step} onChange={setStep} />}
    readouts={<><Readout label="ELBO" value={num(state.elbo,2)} /><Readout label="Pesos mayores que 0.01" value={String(state.weights.filter(w=>w>0.01).length)} /></>}>
    <Legend items={[{label:'Datos simulados',color:'var(--viz-1)',kind:'dot'},{label:'Medias variacionales',color:'var(--viz-5)',kind:'dot'}]} />
    <Plot x={[-4,4]} y={[-2.5,4]} equal={false} height={250} xLabel="x₁" yLabel="x₂" ariaLabel="Datos de mezcla y medias inferidas">
      {data.data.map((p,i) => <PointMark key={i} at={p as Vec2} color="var(--viz-1)" r={3} />)}
      {state.means.map((p,i) => <PointMark key={i} at={p as Vec2} color="var(--viz-5)" r={Math.max(2,18*Math.sqrt(state.weights[i]))} hollow />)}
    </Plot>
    <LineChart series={[{name:'ELBO',points:data.history.slice(0,step+1).map((s,i):[number,number]=>[i,s.elbo]),color:'var(--viz-1)'}]} x={{label:'Iteración',domain:[0,data.history.length-1]}} y={{label:'ELBO',domain:[lo-5,hi+5]}} height={220} />
  </Widget>;
}
