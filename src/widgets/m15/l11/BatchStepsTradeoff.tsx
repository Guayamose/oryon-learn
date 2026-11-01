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
export default function BatchStepsTradeoff() {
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
  const stepsSeries: Series[] = [{ name: 'Pasos', color: 'var(--viz-1)', points: reached.map(o => [o.batch, o.steps]) }];
  const examplesSeries: Series[] = [{ name: 'Ejemplos', color: 'var(--viz-2)', points: reached.map(o => [o.batch, o.examples]) }];
  const stepsDomain: [number, number] = reached.length ? [Math.min(...reached.map(o => o.steps)) / 2, Math.max(...reached.map(o => o.steps)) * 2] : [1, 10];
  const examplesDomain: [number, number] = reached.length ? [Math.min(...reached.map(o => o.examples)) / 2, Math.max(...reached.map(o => o.examples)) * 2] : [1, 10];

  return <Widget layout="bottom"
    hint="Compara una tasa fija con una tasa escalada y cambia B. La meta se refiere a la pérdida esperada."
    onReset={() => { setBatchLog(8); setRate(1); setMode('scaled'); }}
    controls={<>
      <Segmented<Mode> label="Tasa de aprendizaje" value={mode} onChange={setMode} options={[
        { value: 'scaled', label: 'Escalada con B' }, { value: 'fixed', label: 'Fija' },
      ]} />
      <Slider label="Tamaño de lote B" min={0} max={12} step={1} value={batchLog} onChange={setBatchLog} format={v => fmtCount(2 ** v)} />
      <Slider label={mode === 'scaled' ? 'Factor de escala de η' : 'Tasa η'} min={0.01} max={1.9} step={0.01} value={rate} onChange={setRate} format={v => num(v, 2)} />
    </>}
    readouts={<>
      <Readout label="Tasa efectiva η" value={num(chosen.rate, 5)} />
      <Readout label="Suelo de pérdida esperada" value={num(chosen.floor, 5)} />
      <Readout label="Pasos hasta la meta" value={chosen.steps === null ? 'No alcanzada' : fmtCount(chosen.steps)} emphasis />
      <Readout label="Ejemplos hasta la meta" value={chosen.examples === null ? 'No alcanzada' : fmtCount(chosen.examples)} />
    </>}
  >
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
      La función es L(θ) = θ²/2, con θ₀ = 1 y gradiente estimado θ + ξ. El ruido es independiente entre pasos, centrado y tiene varianza 16/B. La meta es E[L] ≤ 0,01; la línea vertical marca el lote elegido.
    </div>
    <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650, marginTop: '0.8rem' }}>Pasos hasta la pérdida esperada objetivo</div>
    {reached.length > 0
      ? <LineChart series={stepsSeries} x={{ label: 'Lote B', log: true, domain: [1, 4096] }} y={{ log: true, domain: stepsDomain }} marker={batch} height={240} />
      : <p style={{ color: 'var(--ink-2)' }}>Ningún lote de este barrido alcanza la meta con la tasa elegida.</p>}
    <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650, marginTop: '0.8rem' }}>Ejemplos procesados hasta la meta</div>
    {reached.length > 0 && <LineChart series={examplesSeries} x={{ label: 'Lote B', log: true, domain: [1, 4096] }} y={{ log: true, domain: examplesDomain }} marker={batch} height={240} />}
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.65rem' }}>
      Los lotes cuyo suelo está por encima de la meta no aparecen en las curvas. Si el suelo coincide con la meta, tampoco la alcanzan en tiempo finito, salvo que η = 1: entonces la recurrencia llega al suelo en un paso. Valores prácticamente iguales se consideran iguales para evitar errores de redondeo.
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.55rem' }}>
      Para qₜ = E[θₜ²], la recurrencia exacta es qₜ₊₁ = (1 − η)²qₜ + η²·16/B y E[Lₜ] = qₜ/2. Calculamos el primer paso entero con E[Lₜ] ≤ 0,01, no el promedio del primer paso en que una trayectoria aleatoria cruza la meta. La cuenta supone muestras independientes con reemplazo y η constante durante cada ejecución.
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.55rem' }}>
      En el modo escalado, η = factor · B/(B + 800). El 800 es 16/q meta, la escala de ruido de este modelo en la meta; con factor 1 la fórmula minimiza qₜ₊₁ si qₜ vale exactamente q meta. La tasa se mantiene fija durante cada curva individual: no es una garantía universal para redes ni una estimación medida.
    </div>
  </Widget>;
}
