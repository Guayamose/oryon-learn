import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, fmtCount, num, type Series } from '@/widgets/kit';

// L(θ) = θ²/2; g = θ + ξ, E[ξ]=0 y Var(ξ)=16/B.
const VARIANCE = 16;
const INITIAL_Q = 1;
const TARGET_LOSS = 0.01;
const TARGET_Q = 2 * TARGET_LOSS;
const B_NOISE_AT_TARGET = VARIANCE / TARGET_Q;
type Mode = 'fixed' | 'scaled';
type Outcome = { batch: number; rate: number; floor: number; steps: number | null; examples: number | null };

/** Primer paso entero en que E[L] alcanza el objetivo, no tiempo medio de primer paso de una trayectoria. */
function outcome(batch: number, rate: number): Outcome {
  const a = (1 - rate) ** 2;
  if (!(rate > 0 && rate < 2)) return { batch, rate, floor: Infinity, steps: null, examples: null };
  const floorQ = rate * VARIANCE / (batch * (2 - rate));
  const floor = floorQ / 2;
  if (INITIAL_Q <= TARGET_Q) return { batch, rate, floor, steps: 0, examples: 0 };
  // Con a=0 se llega al suelo exactamente en un paso; si a>0, solo en el límite.
  const tolerance = 1e-12 * Math.max(TARGET_Q, floorQ);
  if (floorQ > TARGET_Q + tolerance || (Math.abs(floorQ - TARGET_Q) <= tolerance && a > 0)) return { batch, rate, floor, steps: null, examples: null };
  const steps = a === 0 ? 1 : Math.ceil(Math.log((TARGET_Q - floorQ) / (INITIAL_Q - floorQ)) / Math.log(a));
  return { batch, rate, floor, steps, examples: batch * steps };
}

function effectiveRate(batch: number, rate: number, mode: Mode): number {
  return mode === 'fixed' ? rate : rate * batch / (batch + B_NOISE_AT_TARGET);
}

/** Modelo de momentos exacto para ruido independiente centrado; no simula una red ni mide entrenamiento real. */
export default function BatchStepsTradeoff({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [batchLog, setBatchLog] = useState(8);
  const [rate, setRate] = useState(1);
  const [mode, setMode] = useState<Mode>('scaled');
  const batch = 2 ** batchLog;
  const chosen = outcome(batch, effectiveRate(batch, rate, mode));
  const cases = Array.from({ length: 13 }, (_, i) => {
    const b = 2 ** i;
    return outcome(b, effectiveRate(b, rate, mode));
  });
  const reached = cases.filter((o): o is Outcome & { steps: number; examples: number } => o.steps !== null && o.examples !== null && o.steps > 0);
  const stepsSeries: Series[] = [{ name: en ? 'Steps' : 'Pasos', color: 'var(--viz-1)', points: reached.map(o => [o.batch, o.steps]) }];
  const examplesSeries: Series[] = [{ name: en ? 'Examples' : 'Ejemplos', color: 'var(--viz-2)', points: reached.map(o => [o.batch, o.examples]) }];
  const stepsDomain: [number, number] = reached.length ? [Math.min(...reached.map(o => o.steps)) / 2, Math.max(...reached.map(o => o.steps)) * 2] : [1, 10];
  const examplesDomain: [number, number] = reached.length ? [Math.min(...reached.map(o => o.examples)) / 2, Math.max(...reached.map(o => o.examples)) * 2] : [1, 10];

  return <Widget layout="bottom"
    hint={en ? 'Compare a fixed rate with a scaled rate and change B. The target refers to expected loss.' : 'Compara una tasa fija con una tasa escalada y cambia B. La meta se refiere a la pérdida esperada.'}
    onReset={() => { setBatchLog(8); setRate(1); setMode('scaled'); }}
    controls={<>
      <Segmented<Mode> label={en ? 'Learning rate' : 'Tasa de aprendizaje'} value={mode} onChange={setMode} options={[
        { value: 'scaled', label: en ? 'Scaled with B' : 'Escalada con B' }, { value: 'fixed', label: en ? 'Fixed' : 'Fija' },
      ]} />
      <Slider label={en ? 'Batch size B' : 'Tamaño de lote B'} min={0} max={12} step={1} value={batchLog} onChange={setBatchLog} format={v => fmtCount(2 ** v)} />
      <Slider label={mode === 'scaled' ? (en ? 'η scale factor' : 'Factor de escala de η') : (en ? 'Rate η' : 'Tasa η')} min={0.01} max={1.9} step={0.01} value={rate} onChange={setRate} format={v => num(v, 2)} />
    </>}
    readouts={<>
      <Readout label={en ? 'Effective rate η' : 'Tasa efectiva η'} value={num(chosen.rate, 5)} />
      <Readout label={en ? 'Expected loss floor' : 'Suelo de pérdida esperada'} value={num(chosen.floor, 5)} />
      <Readout label={en ? 'Steps to target' : 'Pasos hasta la meta'} value={chosen.steps === null ? (en ? 'Not reached' : 'No alcanzada') : fmtCount(chosen.steps)} emphasis />
      <Readout label={en ? 'Examples to target' : 'Ejemplos hasta la meta'} value={chosen.examples === null ? (en ? 'Not reached' : 'No alcanzada') : fmtCount(chosen.examples)} />
    </>}
  >
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
      {en ? 'The function is L(θ) = θ²/2, with θ₀ = 1 and estimated gradient θ + ξ. Noise is independent between steps, centered, and has variance 16/B. The target is E[L] ≤ 0.01; the vertical line marks the selected batch.' : 'La función es L(θ) = θ²/2, con θ₀ = 1 y gradiente estimado θ + ξ. El ruido es independiente entre pasos, centrado y tiene varianza 16/B. La meta es E[L] ≤ 0,01; la línea vertical marca el lote elegido.'}
    </div>
    <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650, marginTop: '0.8rem' }}>{en ? 'Steps to target expected loss' : 'Pasos hasta la pérdida esperada objetivo'}</div>
    {reached.length > 0
      ? <LineChart series={stepsSeries} x={{ label: en ? 'Batch B' : 'Lote B', log: true, domain: [1, 4096] }} y={{ log: true, domain: stepsDomain }} marker={batch} height={240} />
      : <p style={{ color: 'var(--ink-2)' }}>{en ? 'No batch in this sweep reaches the target at the selected rate.' : 'Ningún lote de este barrido alcanza la meta con la tasa elegida.'}</p>}
    <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650, marginTop: '0.8rem' }}>{en ? 'Examples processed to target' : 'Ejemplos procesados hasta la meta'}</div>
    {reached.length > 0 && <LineChart series={examplesSeries} x={{ label: en ? 'Batch B' : 'Lote B', log: true, domain: [1, 4096] }} y={{ log: true, domain: examplesDomain }} marker={batch} height={240} />}
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.65rem' }}>
      {en ? 'Batches whose floor exceeds the target do not appear on the curves. If the floor equals the target, they do not reach it in finite time either, unless η = 1: then the recurrence reaches the floor in one step. Nearly equal values are treated as equal to avoid rounding errors.' : 'Los lotes cuyo suelo está por encima de la meta no aparecen en las curvas. Si el suelo coincide con la meta, tampoco la alcanzan en tiempo finito, salvo que η = 1: entonces la recurrencia llega al suelo en un paso. Valores prácticamente iguales se consideran iguales para evitar errores de redondeo.'}
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.55rem' }}>
      {en ? 'For qₜ = E[θₜ²], the exact recurrence is qₜ₊₁ = (1 − η)²qₜ + η²·16/B and E[Lₜ] = qₜ/2. We compute the first integer step with E[Lₜ] ≤ 0.01, not the average first crossing step of a random trajectory. The calculation assumes independent samples with replacement and constant η during each run.' : 'Para qₜ = E[θₜ²], la recurrencia exacta es qₜ₊₁ = (1 − η)²qₜ + η²·16/B y E[Lₜ] = qₜ/2. Calculamos el primer paso entero con E[Lₜ] ≤ 0,01, no el promedio del primer paso en que una trayectoria aleatoria cruza la meta. La cuenta supone muestras independientes con reemplazo y η constante durante cada ejecución.'}
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.55rem' }}>
      {en ? 'In scaled mode, η = factor · B/(B + 800). The 800 is 16/target q, this model’s noise scale at the target; with factor 1 the formula minimizes qₜ₊₁ if qₜ exactly equals target q. The rate remains fixed for each individual curve: this is neither a universal network guarantee nor a measured estimate.' : 'En el modo escalado, η = factor · B/(B + 800). El 800 es 16/q meta, la escala de ruido de este modelo en la meta; con factor 1 la fórmula minimiza qₜ₊₁ si qₜ vale exactamente q meta. La tasa se mantiene fija durante cada curva individual: no es una garantía universal para redes ni una estimación medida.'}
    </div>
  </Widget>;
}
