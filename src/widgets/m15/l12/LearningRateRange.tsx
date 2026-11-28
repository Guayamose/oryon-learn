import { useEffect, useMemo, useState } from 'react';
import { LineChart, Readout, Slider, Widget, num, rng, type Series } from '@/widgets/kit';

type Example = { x: number; y: number; label: number };
type Model = { w: number[][]; b: number[]; v: number[]; c: number };
type Run = { points: [number, number][]; stopped: number | null };
const HIDDEN = 6;
const STEPS = 160;
const BATCH = 16;
const MIN_RATE = 0.001;
const MAX_RATE = 10;
const LIMIT = 100;

// Dos particiones sintéticas independientes de la tarea XOR continua.
function examples(seed: number): Example[] {
  const random = rng(seed);
  return Array.from({ length: 64 }, () => {
    const x = 2 * random.uniform() - 1;
    const y = 2 * random.uniform() - 1;
    return { x, y, label: Number(x * y > 0) };
  });
}
const TRAIN = examples(1201);
const VALID = examples(1202);
function initial(): Model {
  const random = rng(1203);
  return { w: Array.from({ length: HIDDEN }, () => [random.uniform() - 0.5, random.uniform() - 0.5]), b: Array(HIDDEN).fill(0), v: Array.from({ length: HIDDEN }, () => random.uniform() - 0.5), c: 0 };
}
function batchIndices(): number[][] {
  const random = rng(1204);
  return Array.from({ length: STEPS }, () => Array.from({ length: BATCH }, () => random.int(0, TRAIN.length - 1)));
}
const BATCHES = batchIndices();

function forward(model: Model, sample: Example): { h: number[]; z: number } {
  const h = model.w.map((w, j) => Math.tanh(w[0] * sample.x + w[1] * sample.y + model.b[j]));
  return { h, z: model.c + h.reduce((sum, value, j) => sum + model.v[j] * value, 0) };
}
function loss(model: Model): number {
  return VALID.reduce((sum, sample) => {
    const z = forward(model, sample).z;
    return sum + Math.max(z, 0) - sample.label * z + Math.log1p(Math.exp(-Math.abs(z)));
  }, 0) / VALID.length;
}
function update(model: Model, indices: number[], rate: number): void {
  const dw = Array.from({ length: HIDDEN }, () => [0, 0]);
  const db = Array(HIDDEN).fill(0), dv = Array(HIDDEN).fill(0);
  let dc = 0;
  for (const i of indices) {
    const sample = TRAIN[i];
    const { h, z } = forward(model, sample);
    const error = (1 / (1 + Math.exp(-z)) - sample.label) / indices.length;
    dc += error;
    for (let j = 0; j < HIDDEN; j++) {
      dv[j] += error * h[j];
      const dz = error * model.v[j] * (1 - h[j] * h[j]);
      dw[j][0] += dz * sample.x;
      dw[j][1] += dz * sample.y;
      db[j] += dz;
    }
  }
  for (let j = 0; j < HIDDEN; j++) {
    model.w[j][0] -= rate * dw[j][0];
    model.w[j][1] -= rate * dw[j][1];
    model.b[j] -= rate * db[j];
    model.v[j] -= rate * dv[j];
  }
  model.c -= rate * dc;
}
function train(rateAt: (step: number) => number, sweep: boolean): Run {
  const model = initial();
  const points: [number, number][] = [];
  if (!sweep) points.push([0, loss(model)]);
  for (let step = 0; step < STEPS; step++) {
    const rate = rateAt(step);
    update(model, BATCHES[step], rate);
    if (sweep || (step + 1) % 4 === 0) {
      const value = loss(model);
      if (!Number.isFinite(value) || value > LIMIT) return { points, stopped: step + 1 };
      points.push([sweep ? rate : step + 1, value]);
    }
  }
  return { points, stopped: null };
}
const runSweep = () => train(step => MIN_RATE * (MAX_RATE / MIN_RATE) ** (step / (STEPS - 1)), true);
const displayRate = (value: number) => value < 0.01 ? value.toExponential(2) : num(value, 3);
function domain(runs: Run[]): [number, number] {
  const values = runs.flatMap(run => run.points.map(point => point[1])).filter(value => value > 0 && Number.isFinite(value));
  return values.length ? [Math.min(...values) / 1.2, Math.max(...values) * 1.2] : [0.1, 10];
}

/** Entrena un MLP binario para leer un barrido de tasa y contrastarlo con tres entrenamientos independientes. */
export default function LearningRateRange({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logRate, setLogRate] = useState(0);
  // No se ejecuta una simulación potencialmente sensible al redondeo durante SSR.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const sweep = useMemo(() => ready ? runSweep() : null, [ready]);
  const rate = 10 ** logRate;
  const runs = useMemo(() => ready ? [rate / 3, rate, rate * 3].map(r => train(() => r, false)) : [], [ready, rate]);
  const labels = ['η / 3', en ? 'chosen η' : 'η elegida', '3 η'];
  const series: Series[] = runs.map((run, i) => ({ name: labels[i], color: `var(--viz-${i + 1})`, points: run.points }));
  return <Widget layout="bottom"
    hint={en ? 'Move the selector over the sweep and compare three runs from the same start.' : 'Desplaza el selector sobre el barrido y compara tres entrenamientos desde el mismo inicio.'}
    onReset={() => setLogRate(0)}
    controls={<Slider label={en ? 'Chosen rate η' : 'Tasa elegida η'} min={-3} max={1} step={0.05} value={logRate} onChange={setLogRate} format={v => displayRate(10 ** v)} />}
    readouts={<>
      <Readout label="η / 3" value={displayRate(rate / 3)} />
      <Readout label={en ? 'Chosen η' : 'η elegida'} value={displayRate(rate)} emphasis />
      <Readout label="3 η" value={displayRate(rate * 3)} />
    </>}
  >
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
      {en ? 'A real MLP with 2 inputs, 6 tanh neurons and sigmoid output learns a synthetic continuous XOR task. The sweep uses SGD without momentum or weight decay: rate grows exponentially from 0.001 to 10 over 160 updates. The marker shows your choice.' : 'Un MLP real de 2 entradas, 6 neuronas tanh y salida sigmoide aprende una tarea XOR continua sintética. El barrido usa SGD, sin momentum ni weight decay: la tasa crece exponencialmente de 0,001 a 10 durante 160 actualizaciones. El marcador señala tu elección.'}
    </div>
    {sweep && runs.length === 3 ? <>
      <div style={{ color: 'var(--ink)', fontWeight: 650, marginTop: '0.8rem' }}>{en ? 'Sweep: validation loss versus η' : 'Barrido: pérdida de validación frente a η'}</div>
      <LineChart series={[{ name: en ? 'Sweep' : 'Barrido', points: sweep.points, color: 'var(--viz-1)' }]} x={{ label: en ? 'Rate η, logarithmic scale' : 'Tasa η, escala logarítmica', log: true, domain: [MIN_RATE, MAX_RATE] }} y={{ log: true, domain: domain([sweep]) }} marker={rate} height={240} />
      <div style={{ color: 'var(--ink)', fontWeight: 650, marginTop: '0.8rem' }}>{en ? 'Comparison: validation loss versus steps' : 'Comparación: pérdida de validación frente a pasos'}</div>
      <LineChart series={series} x={{ label: en ? 'Updates' : 'Actualizaciones', domain: [0, STEPS] }} y={{ log: true, domain: domain(runs) }} height={250} />
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', marginTop: '0.5rem' }}>
        {runs.map((run, i) => <div key={i}>{labels[i]}: {run.stopped === null ? `${en ? 'final loss' : 'pérdida final'} ${num(run.points[run.points.length - 1][1], 4)}` : `${en ? 'stopped at step' : 'detenido en el paso'} ${run.stopped}, ${en ? 'loss non-finite or greater than' : 'pérdida no finita o mayor que'} ${LIMIT}`}</div>)}
        {sweep.stopped !== null && <div>{en ? 'Sweep stopped at step' : 'Barrido detenido en el paso'} {sweep.stopped}: {en ? 'loss non-finite or greater than' : 'pérdida no finita o mayor que'} {LIMIT}.</div>}
      </div>
    </> : <p style={{ color: 'var(--ink-2)' }}>{en ? 'Preparing the reproducible experiment…' : 'Preparando el experimento reproducible…'}</p>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.75rem' }}>
      {en ? 'Inputs are uniform on [−1, 1]² and the label is 1 if x₁x₂ > 0. We generate 64 training and 64 validation examples with seeds 1201 and 1202. Each update uses 16 training examples sampled with replacement (seed 1204); initial weights use seed 1203. Mean binary cross-entropy is computed on the validation split. The second chart measures every four steps, with the same initialization and batches for all three rates; it does not continue from weights altered by the sweep. A loss greater than ' : 'Las entradas son uniformes en [−1, 1]² y la etiqueta vale 1 si x₁x₂ > 0. Se generan 64 ejemplos de entrenamiento y 64 de validación con semillas 1201 y 1202. Cada actualización usa 16 ejemplos de entrenamiento muestreados con reemplazo (semilla 1204); los pesos iniciales usan la semilla 1203. Se calcula entropía cruzada binaria media en la partición de validación. En la segunda gráfica se mide cada cuatro pasos, con la misma inicialización y los mismos lotes para las tres tasas; no se continúa desde los pesos alterados por el barrido. Una pérdida mayor que '}{LIMIT} {en ? 'or non-finite stops the run. Vertical axes use a logarithmic scale.' : 'o no finita detiene la ejecución. Los ejes verticales usan escala logarítmica.'}
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en ? 'The sweep mixes changing rates with training progress, and its values depend on the model and batches. Choosing before a sustained rise is a candidate to test, not a guarantee of optimality.' : 'El barrido mezcla el cambio de tasa con el progreso del entrenamiento, y sus valores dependen del modelo y los lotes. Elegir antes de un ascenso sostenido es una pista para ensayar, no una garantía de optimalidad.'}</p>
  </Widget>;
}
