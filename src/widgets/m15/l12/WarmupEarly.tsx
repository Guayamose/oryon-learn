import { useEffect, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Select, Slider, Widget, num, useNarrow, type Vec2 } from '@/widgets/kit';
import rawExperiment from './warmup-measure.json';

type Point = { step: number; loss: number; lr: number; update_norm: number; curvature: number | null; curvature_residual: number | null };
type Run = { peak: number; warmup: number; points: Point[] };
const runs = rawExperiment.records as Run[];
const checkpoints = [0, 1, ...Array.from({ length: 50 }, (_, i) => 10 * (i + 1))];
type Metric = 'loss' | 'update_norm' | 'curvature';

function SeriesPlot({ selected, reference, metric, step, narrow, ready }: {
  selected: Run; reference: Run; metric: Metric; step: number; narrow: boolean; ready: boolean;
}) {
  const toPoints = (run: Run): Vec2[] => run.points.flatMap(p => p[metric] === null ? [] : [[p.step, p[metric] as number]]);
  const a = toPoints(selected), b = toPoints(reference);
  const values = [...a, ...b].map(p => p[1]);
  const low = Math.min(0, ...values), high = Math.max(...values);
  const padding = Math.max((high-low)*0.08, 1e-7);
  const current = a.find(p => p[0] === step);
  if (!ready) return <div role="status" style={{ height: '170px', display: 'grid', placeItems: 'center' }}>Preparando la gráfica…</div>;
  return <Plot x={[-8, 520]} y={[low-padding, high+padding]} equal={false} height={narrow ? 180 : 230} grid="major" margin={{ left: 48, right: 12, bottom: 28, top: 10 }} ariaLabel={'Curva de ' + metric + ' en función de los pasos'}>
    <Curve points={b} color="var(--ink-2)" dashed width={2} />
    <Curve points={a} color="var(--viz-1)" width={2.5} />
    {current && <PointMark at={current} color="var(--viz-1)" r={5} />}
  </Plot>;
}

/** Compara nueve entrenamientos reales guardados, no vuelve a entrenar al mover controles. */
export default function WarmupEarly() {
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
    hint="Compara el mismo pico con y sin warmup. Mueve el paso y mira la norma, la pérdida y el diagnóstico de curvatura."
    onReset={() => { setPeak('0.03'); setWarmup('25'); setIndex(1); }}
    controls={<>
      <Select label="Tasa pico" value={peak} onChange={setPeak} options={[
        { value: '0.003', label: '0,003' }, { value: '0.01', label: '0,01' }, { value: '0.03', label: '0,03' },
      ]} />
      <Select label="Duración del warmup" value={warmup} onChange={setWarmup} options={[
        { value: '0', label: '0 pasos' }, { value: '25', label: '25 pasos' }, { value: '100', label: '100 pasos' },
      ]} />
      <Slider label="Paso observado" min={0} max={checkpoints.length-1} step={1} value={index} onChange={setIndex} format={i => String(checkpoints[i])} />
    </>}
    readouts={<>
      <Readout label="Tasa aplicada" value={step === 0 ? 'Antes de actualizar' : num(point.lr, 5)} />
      <Readout label="Pérdida diagnóstica" value={num(point.loss, 4)} />
      <Readout label="Norma de actualización" value={step === 0 ? 'Sin actualización' : num(point.update_norm, 5)} />
      <Readout label="Curvatura estimada" value={point.curvature === null ? 'No medida' : num(point.curvature, 3)} />
      <Readout label="Residuo relativo HVP" value={point.curvature_residual === null ? 'No medido' : num(point.curvature_residual, 3)} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.55rem', fontSize: '0.85rem', lineHeight: 1.5 }}>
        Nueve ejecuciones cortas reales de un MLP 64 → 32 → 10 con Adam sobre <code>load_digits</code>. Todas parten de los mismos pesos y usan los mismos minibatches. La pérdida y la curvatura se evalúan en un lote fijo de 128 ejemplos de entrenamiento; la curva compara la configuración elegida con la misma tasa pico sin warmup.
      </p>
      <Legend items={[{ label: 'Warmup seleccionado', color: 'var(--viz-1)', kind: 'line' }, { label: 'Sin warmup, mismo pico', color: 'var(--ink-2)', kind: 'dash' }]} />
      <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650, marginTop: '0.65rem' }}>Pérdida del lote diagnóstico</div>
      <SeriesPlot selected={selected} reference={reference} metric="loss" step={step} narrow={narrow} ready={ready} />
      <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650, marginTop: '0.6rem' }}>Norma euclídea de la actualización</div>
      <SeriesPlot selected={selected} reference={reference} metric="update_norm" step={step} narrow={narrow} ready={ready} />
      <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650, marginTop: '0.6rem' }}>Cociente de Rayleigh del Hessiano</div>
      <SeriesPlot selected={selected} reference={reference} metric="curvature" step={step} narrow={narrow} ready={ready} />
      <div style={{ textAlign: 'center', fontSize: 'var(--text-xs)' }}>Eje horizontal: pasos de entrenamiento</div>
      <p style={{ fontSize: '0.8rem', lineHeight: 1.5, margin: '0.65rem 0 0' }}>
        Se guardan pérdida y norma cada cinco pasos y también en el primero; la curvatura se calcula cada diez pasos. Es un cociente de Rayleigh tras cinco iteraciones de potencia con productos Hessiano-vector en el lote fijo. Puede aproximar el autovalor de mayor módulo, no necesariamente el mayor algebraico. El residuo relativo es ‖Hv − λv‖ / ‖Hv‖; si es grande, la lectura no demuestra convergencia. En los codos ReLU se usa el convenio de diferenciación automática del framework.
      </p>
      <p style={{ fontSize: '0.8rem', lineHeight: 1.5, margin: '0.5rem 0 0' }}>
        En este ensayo el warmup reduce la primera actualización al aplicar una tasa menor. Las curvas no demuestran por sí solas que evitara un pico ni que la red entrara en una región más plana: la pérdida y el diagnóstico pueden comportarse de otra manera en otras redes o datos.
      </p>
    </div>
  </Widget>;
}
