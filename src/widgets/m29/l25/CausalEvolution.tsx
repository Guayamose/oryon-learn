import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import hard from './causal_training.json';
import refined from './causal32_training.json';

/** Errores por tiempo y pesos guardados de dos entrenamientos de convección. */
export default function CausalEvolution() {
  const [step, setStep] = useState(1);
  const [scenario, setScenario] = useState<'hard'|'refined'>('hard');
  const data = scenario==='hard'?hard:refined;
  const standard = data.runs[0].snapshots[step];
  const causal = data.runs[1].snapshots[step];
  const errors = [
    {name:'Estándar',color:'var(--viz-1)',points:data.times.map((x,i) => [x,standard.rmse_by_time[i]] as [number,number])},
    {name:'Causal',color:'var(--viz-2)',points:data.times.map((x,i) => [x,causal.rmse_by_time[i]] as [number,number])},
  ];
  const weights = [{name:'Peso causal',color:'var(--viz-2)',points:data.slab_times.map((x,i) => [x,causal.weights[i]] as [number,number])}];
  return <Widget layout="bottom" hint="Recorre los estados guardados y compara error por tiempo físico y peso por bloque. No presupongas que el remedio gane."
    onReset={() => {setStep(1);setScenario('hard');}}
    controls={<><Segmented label="Convección" value={scenario} onChange={v=>{setScenario(v);setStep(1);}} options={[{value:'hard',label:'β = 5, 5 bloques'},{value:'refined',label:'β = 1, 32 bloques'}]} />
      <Slider label="Estado guardado" value={step} min={0} max={3} step={1} onChange={setStep} format={v => `${data.runs[0].snapshots[v].step} pasos`} /></>}
    readouts={<><Readout label="RMSE final estándar" value={num(standard.rmse_by_time.at(-1)!,4)} />
      <Readout label="RMSE final causal" value={num(causal.rmse_by_time.at(-1)!,4)} />
      <Readout label="Peso del último bloque" value={num(causal.weights.at(-1)!,4)} /></>}>
    <LineChart series={errors} x={{label:'Tiempo físico',domain:[0,1]}} y={{label:'RMSE espacial'}} height={220} />
    <LineChart series={weights} x={{label:'Centro del bloque',domain:[0,1]}} y={{label:'Peso causal',domain:[0,1]}} height={200} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Convección periódica manufacturada, β = {data.beta}, ε = {data.epsilon}, {data.slab_times.length} bloques y semilla 25. En cada caso ambos modelos usan la misma arquitectura y presupuesto. Las curvas son ejecuciones reales, no una garantía de mejora; la evaluación usa puntos espaciales distintos de los de colocación.</p>
  </Widget>;
}
