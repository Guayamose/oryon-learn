import { useEffect, useState } from 'react';
import { Curve, Legend, Player, Plot, PointMark, Readout, Select, Widget, num, useNarrow, useStepper, type Vec2 } from '@/widgets/kit';
import experiment from './symmetry-prototype.json';

type Row = { step: number; loss: number; weights: number[]; momentum: number[]; gradient: number[] };
type Case = 'simetrica' | 'ruido_entrada' | 'salidas_distintas' | 'momento_distinto';
const records = experiment.records as Record<Case, Row[]>;
const formatDifference = (value: number) => value > 0 && value < 0.00005 ? value.toExponential(2) : num(value, 4);

function WeightChart({ rows, step, start, label, narrow, en }: { rows: Row[]; step: number; start: number; label: string; narrow: boolean; en: boolean }) {
  const values = rows.flatMap(row => [row.weights[start], row.weights[start+1]]);
  const low = Math.min(...values), high = Math.max(...values), margin = Math.max(.1, (high-low)*.12);
  const crossesZero = low - margin < 0 && high + margin > 0;
  const first: Vec2[] = rows.slice(0, step+1).map(row => [row.step, row.weights[start]]);
  const second: Vec2[] = rows.slice(0, step+1).map(row => [row.step, row.weights[start+1]]);
  return <>
    <div style={{ fontWeight: 650, fontSize: 'var(--text-sm)', marginTop: '.65rem' }}>{label}</div>
    {crossesZero && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? 'Vertical range' : 'Rango vertical'}: {num(low-margin, 2)} {en ? 'to' : 'a'} {num(high+margin, 2)}</div>}
    <Plot x={[0, 200]} y={[low-margin, high+margin]} equal={false} height={narrow ? 180 : 220} ticks={!crossesZero} xStep={50} grid="major" margin={{ left: 48, right: 12, top: 10, bottom: 27 }} ariaLabel={label + (en ? ' over training steps' : ' a lo largo de los pasos de entrenamiento')}>
      <Curve points={first} color="var(--viz-1)" width={3} />
      <Curve points={second} color="var(--viz-2)" width={2} dashed />
      <PointMark at={first[first.length-1]} color="var(--viz-1)" r={5} />
      <PointMark at={second[second.length-1]} color="var(--viz-2)" r={3} />
    </Plot>
    {crossesZero && <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'space-between', padding: '0 12px 0 48px', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}><span>0</span><span>50</span><span>100</span><span>150</span><span>200</span></div>}
  </>;
}

/** Simetría de un MLP real 1→2→1; datos generados por el laboratorio. */
export default function SymmetryTrap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Case>('simetrica');
  const [ready, setReady] = useState(false);
  const narrow = useNarrow();
  const stepper = useStepper(201, { interval: 60, startAtEnd: true });
  useEffect(() => { setReady(true); }, []);
  const rows = records[mode], row = rows[stepper.step];
  const weightsDifference = Math.abs(row.weights[0]-row.weights[1]);
  const outputDifference = Math.abs(row.weights[4]-row.weights[5]);
  const momentumDifference = Math.abs(row.momentum[0]-row.momentum[1]);
  const gradientDifference = Math.abs(row.gradient[0]-row.gradient[1]);

  return <Widget layout="bottom"
    hint={en ? 'Replay training and change an initial condition. Compare trajectories and gradients of the two neurons.' : 'Reproduce el entrenamiento y cambia una condición inicial. Compara las trayectorias y los gradientes de las dos neuronas.'}
    onReset={() => { setMode('simetrica'); stepper.reset(); stepper.setStep(200); }}
    controls={<Select label={en ? 'Initial condition' : 'Condición inicial'} value={mode} onChange={v => { setMode(v); stepper.setPlaying(false); }} options={[
      { value: 'simetrica', label: en ? 'Fully symmetric' : 'Todo simétrico' },
      { value: 'ruido_entrada', label: en ? 'Perturb one input' : 'Perturbar una entrada' },
      { value: 'salidas_distintas', label: en ? 'Different outputs' : 'Salidas distintas' },
      { value: 'momento_distinto', label: en ? 'Different momentum' : 'Momentum distinto' },
    ]} />}
    readouts={<>
      <Readout label={en ? 'Input-weight difference' : 'Diferencia entre pesos de entrada'} value={formatDifference(weightsDifference)} />
      <Readout label={en ? 'Output-weight difference' : 'Diferencia entre pesos de salida'} value={formatDifference(outputDifference)} />
      <Readout label={en ? 'Input-gradient difference' : 'Diferencia entre gradientes de entrada'} value={formatDifference(gradientDifference)} />
      <Readout label={en ? 'Input-momentum difference' : 'Diferencia entre momentos de entrada'} value={formatDifference(momentumDifference)} />
      <Readout label={en ? 'Batch loss' : 'Pérdida del lote'} value={num(row.loss, 5)} />
    </>}
  >
    <div style={{ padding: '.4rem .55rem', color: 'var(--ink)' }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5, margin: '0 0 .6rem' }}>
        {en ? 'Two tanh neurons form a 1 → 2 → 1 network trained on five points of y = x². The symmetric setting starts with w₁ = w₂ = 1, b₁ = b₂ = 0.4 and v₁ = v₂ = 0.8; the others change one initial condition. SGD uses momentum 0.8 and rate 0.05, without noise during training.' : 'Dos neuronas tanh forman una red 1 → 2 → 1 entrenada sobre cinco puntos de y = x². La configuración simétrica empieza con w₁ = w₂ = 1, b₁ = b₂ = 0,4 y v₁ = v₂ = 0,8; las otras cambian una condición inicial. Se usa SGD con momentum 0,8 y tasa 0,05, sin ruido durante el entrenamiento.'}
      </p>
      <Player stepper={stepper} label={s => `${en ? 'step' : 'paso'} ${s} / 200`} />
      <div style={{ marginTop: '.6rem' }}><Legend items={[
        { label: en ? 'Neuron 1' : 'Neurona 1', color: 'var(--viz-1)', kind: 'line' },
        { label: en ? 'Neuron 2' : 'Neurona 2', color: 'var(--viz-2)', kind: 'dash' },
      ]} /></div>
      {ready ? <>
        <WeightChart en={en} rows={rows} step={stepper.step} start={0} label={en ? 'Input weights w₁ and w₂' : 'Pesos de entrada w₁ y w₂'} narrow={narrow} />
        <WeightChart en={en} rows={rows} step={stepper.step} start={4} label={en ? 'Output weights v₁ and v₂' : 'Pesos de salida v₁ y v₂'} narrow={narrow} />
      </> : <div role="status" style={{ height: '180px' }}>{en ? 'Preparing charts…' : 'Preparando gráficas…'}</div>}
      <div style={{ textAlign: 'center', fontSize: 'var(--text-xs)' }}>{en ? 'Horizontal axis: optimizer steps' : 'Eje horizontal: pasos del optimizador'}</div>
      <p style={{ fontSize: 'var(--text-sm)', lineHeight: 1.5, margin: '.6rem 0 0', color: 'var(--ink-2)' }}>
        {en ? 'Curves are computed with mean loss ½·E[(ŷ − y)²]. The perturbation adds 0.05 to w₁; different outputs add 0.2 to v₁; different momentum starts with state 0.2 for w₁ and zero for w₂. Other parameters and states are equal. If incoming weights, biases, outgoing weights, and states are identical, the same gradient preserves symmetry; changing one condition can break it.' : 'Las curvas se calculan con la pérdida media ½·E[(ŷ − y)²]. La perturbación suma 0,05 a w₁; las salidas distintas suman 0,2 a v₁; el caso de momentum distinto empieza con estado 0,2 para w₁ y cero para w₂. Los demás parámetros y estados son iguales. Si son idénticos los pesos entrantes, sesgos, pesos salientes y estados, el mismo gradiente mantiene la simetría; cambiar una de esas condiciones puede romperla.'}
      </p>
      <p style={{ fontSize: 'var(--text-sm)', lineHeight: 1.5, margin: '.5rem 0 0', color: 'var(--ink-2)' }}>
        {en ? 'With perturbation, the initial difference grows, but another task or initialization can make it decrease. The lab reproduces the trajectories and checks their gradient with finite differences.' : 'En el caso de perturbación, la diferencia inicial se amplifica, pero otra tarea o inicialización puede hacerla disminuir. El laboratorio reproduce las trayectorias y verifica su gradiente con diferencias finitas.'}
      </p>
    </div>
  </Widget>;
}
