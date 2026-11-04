import { useMemo, useState } from 'react';
import { Legend, Plot, Slider, Widget, num, usePlot } from '@/widgets/kit';
import { sequenceExperiment } from './distillMath';

type Result = ReturnType<typeof sequenceExperiment>;
function Lines({ data }: { data: Result }) {
  const { sx, sy } = usePlot();
  const path = (values: number[]) => values.map((v,i) => `${i ? 'L' : 'M'} ${sx(i+1)} ${sy(v)}`).join(' ');
  return <><path d={path(data.teacherStates)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" /><path d={path(data.off.state)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" /><path d={path(data.on.state)} fill="none" stroke="var(--viz-3)" strokeWidth="2.5" /></>;
}
export default function OnOffPolicyDistill() {
  const [capacity,setCapacity] = useState(1), [horizon,setHorizon] = useState(20), [step,setStep] = useState(10);
  const result = useMemo(() => sequenceExperiment(capacity,horizon),[capacity,horizon]), t = Math.min(step,horizon);
  return <Widget layout="bottom" hint="Compara la distribución de prefijos con ambas reglas de ajuste y observa cómo evoluciona con el horizonte." onReset={() => { setCapacity(1); setHorizon(20); setStep(10); }}
    controls={<><Slider label="Separación de logits del alumno" value={capacity} min={0} max={2.2} step={.1} onChange={setCapacity} /><Slider label="Número de pasos" value={horizon} min={2} max={30} step={1} onChange={v => { setHorizon(v); setStep(old => Math.min(old,v)); }} /><Slider label="Paso para las lecturas" value={t} min={1} max={horizon} step={1} onChange={setStep} /></>}
    readouts={<><div><span>P(estado 1), maestro</span><br/><strong>{num(result.teacherStates[t-1], 4)}</strong></div><div><span>Fuera de política</span><br/><strong>{num(result.off.state[t-1], 4)}</strong></div><div><span>En política</span><br/><strong>{num(result.on.state[t-1], 4)}</strong></div><div><span>KL media en prefijos propios, fuera</span><br/><strong>{num(result.off.meanOwnKl, 4)}</strong></div><div><span>KL media en prefijos propios, en política</span><br/><strong>{num(result.on.meanOwnKl, 4)}</strong></div></>}>
    <Plot x={[1,horizon]} y={[0,1]} equal={false} height={260} grid="major" margin={{top:12,right:14,bottom:28,left:46}} ariaLabel="Distribución de prefijos del maestro y los dos alumnos"><Lines data={result} /></Plot>
    <Legend items={[{label:'maestro',color:'var(--viz-1)'},{label:'ajuste con prefijos del maestro',color:'var(--viz-2)'},{label:'ajuste con prefijos del alumno',color:'var(--viz-3)'}]} />
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-sm)' }}>Eje horizontal: paso de decisión. Eje vertical: probabilidad de estado 1.</p>
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-sm)' }}>En este ajuste: q(1 | estado 0) es {num(result.off.q0,3)} fuera de política y {num(result.on.q0,3)} en política; q(1 | estado 1) es {num(result.off.q1,3)} y {num(result.on.q1,3)}. El maestro usa 0,1 y 0,9.</p>
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>Modelo exacto: el estado es el último bit y comienza en 0. El alumno comparte un parámetro θ: q(1|0)=σ(θ−c), q(1|1)=σ(θ+c), donde c es el control. Fuera de política se minimiza KL directa bajo la ocupación del maestro. En política se alternan ocupaciones exactas del alumno y el ajuste con esos prefijos congelados, amortiguado hasta convergencia o 300 iteraciones; residuo del punto fijo {num(result.residual,8)}. Las curvas de estado y KL son expectativas exactas de este modelo, no una ejecución de un LLM. El ajuste en política no garantiza menor error en todas las métricas y no deriva la distribución de muestreo.</p>
  </Widget>;
}
