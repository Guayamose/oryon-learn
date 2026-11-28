import { useEffect, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Select, Slider, Widget, num, useNarrow, type Vec2 } from '@/widgets/kit';
import rawExperiment from './warmup-measure.json';

type Point = { step: number; loss: number; lr: number; update_norm: number; curvature: number | null; curvature_residual: number | null };
type Run = { peak: number; warmup: number; points: Point[] };
const runs = rawExperiment.records as Run[];
const checkpoints = [0, 1, ...Array.from({ length: 50 }, (_, i) => 10 * (i + 1))];
type Metric = 'loss' | 'update_norm' | 'curvature';

function SeriesPlot({ selected, reference, metric, step, narrow, ready, en }: {
  selected: Run; reference: Run; metric: Metric; step: number; narrow: boolean; ready: boolean; en: boolean;
}) {
  const toPoints = (run: Run): Vec2[] => run.points.flatMap(p => p[metric] === null ? [] : [[p.step, p[metric] as number]]);
  const a = toPoints(selected), b = toPoints(reference);
  const values = [...a, ...b].map(p => p[1]);
  const low = Math.min(0, ...values), high = Math.max(...values);
  const padding = Math.max((high-low)*0.08, 1e-7);
  const current = a.find(p => p[0] === step);
  if (!ready) return <div role="status" style={{ height: '170px', display: 'grid', placeItems: 'center' }}>{en ? 'Preparing the chart…' : 'Preparando la gráfica…'}</div>;
  return <Plot x={[-8, 520]} y={[low-padding, high+padding]} equal={false} height={narrow ? 180 : 230} grid="major" margin={{ left: 48, right: 12, bottom: 28, top: 10 }} ariaLabel={en ? metric + ' versus steps' : 'Curva de ' + metric + ' en función de los pasos'}>
    <Curve points={b} color="var(--ink-2)" dashed width={2} />
    <Curve points={a} color="var(--viz-1)" width={2.5} />
    {current && <PointMark at={current} color="var(--viz-1)" r={5} />}
  </Plot>;
}

/** Compara nueve entrenamientos reales guardados, no vuelve a entrenar al mover controles. */
export default function WarmupEarly({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [peak, setPeak] = useState('0.03');
  const [warmup, setWarmup] = useState('25');
  const [index, setIndex] = useState(1);
  const [ready, setReady] = useState(false);
  const narrow = useNarrow();
  useEffect(() => { setReady(true); }, []);
  const step = checkpoints[index];
  const selected = runs.find(r => String(r.peak) === peak && String(r.warmup) === warmup)!;
  const reference = runs.find(r => String(r.peak) === peak && r.warmup === 0)!;
  const point = selected.points.find(p => p.step === step)!;

  return <Widget layout="bottom"
    hint={en ? 'Compare the same peak with and without warmup. Move the step and inspect norm, loss, and curvature diagnostic.' : 'Compara el mismo pico con y sin warmup. Mueve el paso y mira la norma, la pérdida y el diagnóstico de curvatura.'}
    onReset={() => { setPeak('0.03'); setWarmup('25'); setIndex(1); }}
    controls={<>
      <Select label={en ? 'Peak rate' : 'Tasa pico'} value={peak} onChange={setPeak} options={[
        { value: '0.003', label: en ? '0.003' : '0,003' }, { value: '0.01', label: en ? '0.01' : '0,01' }, { value: '0.03', label: en ? '0.03' : '0,03' },
      ]} />
      <Select label={en ? 'Warmup duration' : 'Duración del warmup'} value={warmup} onChange={setWarmup} options={[
        { value: '0', label: en ? '0 steps' : '0 pasos' }, { value: '25', label: en ? '25 steps' : '25 pasos' }, { value: '100', label: en ? '100 steps' : '100 pasos' },
      ]} />
      <Slider label={en ? 'Observed step' : 'Paso observado'} min={0} max={checkpoints.length-1} step={1} value={index} onChange={setIndex} format={i => String(checkpoints[i])} />
    </>}
    readouts={<>
      <Readout label={en ? 'Applied rate' : 'Tasa aplicada'} value={step === 0 ? (en ? 'Before updating' : 'Antes de actualizar') : num(point.lr, 5)} />
      <Readout label={en ? 'Diagnostic loss' : 'Pérdida diagnóstica'} value={num(point.loss, 4)} />
      <Readout label={en ? 'Update norm' : 'Norma de actualización'} value={step === 0 ? (en ? 'No update' : 'Sin actualización') : num(point.update_norm, 5)} />
      <Readout label={en ? 'Estimated curvature' : 'Curvatura estimada'} value={point.curvature === null ? (en ? 'Not measured' : 'No medida') : num(point.curvature, 3)} />
      <Readout label={en ? 'Relative HVP residual' : 'Residuo relativo HVP'} value={point.curvature_residual === null ? (en ? 'Not measured' : 'No medido') : num(point.curvature_residual, 3)} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.55rem', fontSize: '0.85rem', lineHeight: 1.5 }}>
        {en ? 'Nine real short runs of a 64 → 32 → 10 MLP with Adam on ' : 'Nueve ejecuciones cortas reales de un MLP 64 → 32 → 10 con Adam sobre '}<code>load_digits</code>. {en ? 'All start with the same weights and use the same minibatches. Loss and curvature are evaluated on a fixed batch of 128 training examples; the curve compares the chosen setting with the same peak rate without warmup.' : 'Todas parten de los mismos pesos y usan los mismos minibatches. La pérdida y la curvatura se evalúan en un lote fijo de 128 ejemplos de entrenamiento; la curva compara la configuración elegida con la misma tasa pico sin warmup.'}
      </p>
      <Legend items={[{ label: en ? 'Selected warmup' : 'Warmup seleccionado', color: 'var(--viz-1)', kind: 'line' }, { label: en ? 'No warmup, same peak' : 'Sin warmup, mismo pico', color: 'var(--ink-2)', kind: 'dash' }]} />
      <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650, marginTop: '0.65rem' }}>{en ? 'Diagnostic batch loss' : 'Pérdida del lote diagnóstico'}</div>
      <SeriesPlot en={en} selected={selected} reference={reference} metric="loss" step={step} narrow={narrow} ready={ready} />
      <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650, marginTop: '0.6rem' }}>{en ? 'Euclidean update norm' : 'Norma euclídea de la actualización'}</div>
      <SeriesPlot en={en} selected={selected} reference={reference} metric="update_norm" step={step} narrow={narrow} ready={ready} />
      <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650, marginTop: '0.6rem' }}>{en ? 'Hessian Rayleigh quotient' : 'Cociente de Rayleigh del Hessiano'}</div>
      <SeriesPlot en={en} selected={selected} reference={reference} metric="curvature" step={step} narrow={narrow} ready={ready} />
      <div style={{ textAlign: 'center', fontSize: 'var(--text-xs)' }}>{en ? 'Horizontal axis: training steps' : 'Eje horizontal: pasos de entrenamiento'}</div>
      <p style={{ fontSize: '0.8rem', lineHeight: 1.5, margin: '0.65rem 0 0' }}>
        {en ? 'Loss and norm are saved every five steps and at the first; curvature is computed every ten steps. It is a Rayleigh quotient after five power iterations with Hessian-vector products on the fixed batch. It can approximate the eigenvalue of largest magnitude, not necessarily the algebraically largest. The relative residual is ‖Hv − λv‖ / ‖Hv‖; a large value does not demonstrate convergence. At ReLU kinks the framework’s automatic differentiation convention is used.' : 'Se guardan pérdida y norma cada cinco pasos y también en el primero; la curvatura se calcula cada diez pasos. Es un cociente de Rayleigh tras cinco iteraciones de potencia con productos Hessiano-vector en el lote fijo. Puede aproximar el autovalor de mayor módulo, no necesariamente el mayor algebraico. El residuo relativo es ‖Hv − λv‖ / ‖Hv‖; si es grande, la lectura no demuestra convergencia. En los codos ReLU se usa el convenio de diferenciación automática del framework.'}
      </p>
      <p style={{ fontSize: '0.8rem', lineHeight: 1.5, margin: '0.5rem 0 0' }}>
        {en ? 'In this test warmup reduces the first update by applying a lower rate. The curves alone do not show that it avoided a spike or that the network entered a flatter region: loss and the diagnostic can behave differently for other networks or data.' : 'En este ensayo el warmup reduce la primera actualización al aplicar una tasa menor. Las curvas no demuestran por sí solas que evitara un pico ni que la red entrara en una región más plana: la pérdida y el diagnóstico pueden comportarse de otra manera en otras redes o datos.'}
      </p>
    </div>
  </Widget>;
}
