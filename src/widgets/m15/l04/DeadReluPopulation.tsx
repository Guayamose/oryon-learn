import { useMemo, useState } from 'react';
import { Curve, Legend, Plot, Readout, Slider, Widget, num, pct, rng, useNarrow, type Vec2 } from '@/widgets/kit';

const UNITS = 64;
const N = 128;
const BATCH = 16;
const STEPS = 200;
const STRIDE = 5;
const INPUTS = Array.from({ length: N }, (_, i) => -1 + (2 * i) / (N - 1));
const TARGETS = INPUTS.map((x) => Math.sin(Math.PI * x));
type Status = 0 | 1 | 2;
type Frame = { step: number; status: Status[]; inactiveBatch: number; dead: number; loss: number };

/** Una ejecución de SGD: primero se genera toda la secuencia de lotes con la misma semilla. */
function simulate(lr: number, bias: number) {
  const random = rng(42);
  const w = Array.from({ length: UNITS }, () => random.normal());
  const b = Array.from({ length: UNITS }, () => bias + 0.2 * random.normal());
  const a = Array.from({ length: UNITS }, () => 0.25 * random.normal());
  const batches = Array.from({ length: STEPS }, () => Array.from({ length: BATCH }, () => random.int(0, N - 1)));
  let outputBias = 0;
  const frames: Frame[] = [];
  let diverged = false;

  const predict = (x: number) => {
    let result = outputBias;
    for (let j = 0; j < UNITS; j++) result += a[j] * Math.max(0, w[j] * x + b[j]) / 8;
    return result;
  };
  const record = (step: number, batch: number[]) => {
    // Los extremos −1 y 1 pertenecen al conjunto. El máximo de wx+b en él es b+|w|.
    const status = w.map((weight, j): Status => {
      if (b[j] + Math.abs(weight) <= 0) return 2;
      return batch.every((i) => weight * INPUTS[i] + b[j] <= 0) ? 1 : 0;
    });
    const loss = INPUTS.reduce((sum, x, i) => sum + (predict(x) - TARGETS[i]) ** 2, 0) / (2 * N);
    frames.push({ step, status, inactiveBatch: status.filter((s) => s !== 0).length, dead: status.filter((s) => s === 2).length, loss });
  };

  record(0, batches[0]);
  for (let step = 1; step <= STEPS; step++) {
    const dw = Array(UNITS).fill(0), db = Array(UNITS).fill(0), da = Array(UNITS).fill(0);
    let dc = 0;
    const batch = batches[step - 1];
    for (const i of batch) {
      const x = INPUTS[i];
      const residual = (predict(x) - TARGETS[i]) / BATCH;
      dc += residual;
      for (let j = 0; j < UNITS; j++) {
        const z = w[j] * x + b[j];
        da[j] += residual * Math.max(0, z) / 8;
        // Convención de derivada cero en el codo.
        if (z > 0) {
          dw[j] += residual * a[j] * x / 8;
          db[j] += residual * a[j] / 8;
        }
      }
    }
    for (let j = 0; j < UNITS; j++) {
      w[j] -= lr * dw[j];
      b[j] -= lr * db[j];
      a[j] -= lr * da[j];
    }
    outputBias -= lr * dc;
    if (![...w, ...b, ...a, outputBias].every((v) => Number.isFinite(v) && Math.abs(v) < 1e10)) {
      diverged = true;
      break;
    }
    if (step % STRIDE === 0) record(step, batch);
  }
  return { frames, diverged };
}

const COLORS = ['var(--viz-1)', 'var(--ink-3)', 'var(--viz-8)'];

export default function DeadReluPopulation() {
  const [lr, setLr] = useState(0.3);
  const [bias, setBias] = useState(0);
  const [step, setStep] = useState(200);
  const narrow = useNarrow();
  const run = useMemo(() => simulate(lr, bias), [lr, bias]);
  const index = Math.min(Math.round(step / STRIDE), run.frames.length - 1);
  const current = run.frames[index];
  const deadCurve: Vec2[] = run.frames.map((f) => [f.step, f.dead / UNITS]);
  const batchCurve: Vec2[] = run.frames.map((f) => [f.step, f.inactiveBatch / UNITS]);

  return (
    <Widget
      hint="Cambia el bias inicial o la tasa y recorre el entrenamiento. Gris significa inactiva en el minilote mostrado; rojo significa inactiva en todo el conjunto."
      onReset={() => { setLr(0.3); setBias(0); setStep(200); }}
      controls={<>
        <Slider label="Tasa de aprendizaje" min={0.1} max={2} step={0.1} value={lr} onChange={setLr} />
        <Slider label="Desplazamiento del bias inicial" min={-1} max={0.3} step={0.1} value={bias} onChange={setBias} />
        <Slider label="Paso examinado" min={0} max={200} step={5} value={step} onChange={setStep} />
      </>}
      readouts={<>
        <Readout label="Paso disponible" value={String(current.step)} />
        <Readout label="Inactivas en todo el conjunto" value={`${current.dead} / ${UNITS}`} emphasis />
        <Readout label="Inactivas en el minilote" value={`${current.inactiveBatch} / ${UNITS}`} />
        <Readout label="Pérdida en entrenamiento" value={num(current.loss, 4)} />
        {run.diverged && <Readout label="Simulación interrumpida" value="divergencia numérica" />}
      </>}
    >
      <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', margin: '0.5rem 0.25rem' }}>Cada fila es una neurona y cada columna es un estado, cada 5 pasos. La línea marca el paso seleccionado.</div>
      <svg viewBox="0 0 410 256" preserveAspectRatio="none" role="img" aria-label="Mapa de actividad de 64 neuronas durante el entrenamiento" style={{ width: '100%', height: 256, display: 'block' }}>
        {run.frames.flatMap((frame, t) => frame.status.map((status, j) => <rect key={`${t}-${j}`} x={t * 10} y={j * 4} width={10} height={4} fill={COLORS[status]} />))}
        <line x1={index * 10 + 5} x2={index * 10 + 5} y1={0} y2={256} stroke="var(--ink)" strokeWidth={1.5} />
      </svg>
      <Legend items={[
        { label: 'Activa en el minilote', color: COLORS[0], kind: 'area' },
        { label: 'Inactiva en ese minilote', color: COLORS[1], kind: 'area' },
        { label: 'Inactiva en todo el conjunto', color: COLORS[2], kind: 'area' },
      ]} />
      <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', margin: '0.8rem 0.25rem 0' }}>Fracción inactiva, sobre 64 neuronas</div>
      <Plot x={[0, 200]} y={[0, 1]} equal={false} height={narrow ? 160 : 180} grid="major" ariaLabel="Fracción de unidades inactivas por paso">
        <Curve points={batchCurve} color="var(--ink-3)" width={1.5} />
        <Curve points={deadCurve} color="var(--viz-8)" width={2.5} />
      </Plot>
      <div style={{ color: 'var(--ink-2)', fontSize: '0.75rem', textAlign: 'center', marginTop: '0.5rem' }}>Pasos de entrenamiento</div>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', lineHeight: 1.5 }}>
        Se entrena una red 1 → 64 → 1 para aproximar sin(πx), con 128 entradas fijas entre −1 y 1, lotes de 16, pérdida cuadrática media dividida por 2 y SGD. El minilote mostrado es el usado en el último paso, evaluado después de la actualización; en el paso 0 se muestra el primero. La curva gris incluye las rojas. Aquí hay {pct(current.dead / UNITS, 1)} inactivas en todo el conjunto.
      </p>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', lineHeight: 1.5 }}>
        Para esta primera capa, con entradas fijas, SGD sin momento ni regularización y derivada cero en el codo, una neurona roja no vuelve a actualizar sus pesos entrantes ni su bias: seguirá inactiva en este conjunto. Un minilote gris puede dejar de serlo. Esto no garantiza inactividad para entradas fuera de [−1, 1], ni con otros optimizadores o entradas aprendidas. La semilla es 42 y al cambiar controles se repite la misma secuencia de lotes.
      </p>
    </Widget>
  );
}
