import { useEffect, useRef, useState } from 'react';
import { Contours, Curve, Plot, PointMark, Polygon, Readout, Slider, Widget, num, rng, useNarrow, type Vec2 } from '@/widgets/kit';
import moons from './moons.json';

type Sample = { x: number; y: number; label: number; train: boolean };
type Config = { width: number; depth: number; rate: number; decay: number };
type Snapshot = { weights: number[][][]; biases: number[][]; step: number; history: Vec2[] };
const TRAIN = (moons as Sample[]).filter(p => p.train);
const TEST = (moons as Sample[]).filter(p => !p.train);
const INITIAL: Config = { width: 8, depth: 2, rate: 0.2, decay: 0 };
const LEVEL = [0];

// Cada operación conserva sus padres y el producto local para propagar la señal.
class Value {
  grad = 0;
  constructor(public data: number, public parents: Value[] = [], public propagate: (g: number) => void = () => {}) {}
  add(b: Value): Value {
    const a = this;
    return new Value(a.data + b.data, [a, b], g => { a.grad += g; b.grad += g; });
  }
  mul(b: Value): Value {
    const a = this;
    return new Value(a.data * b.data, [a, b], g => { a.grad += b.data * g; b.grad += a.data * g; });
  }
  tanh(): Value {
    const a = this, t = Math.tanh(a.data);
    return new Value(t, [a], g => { a.grad += (1 - t * t) * g; });
  }
  relu(): Value {
    const a = this;
    return new Value(Math.max(0, a.data), [a], g => { a.grad += (a.data > 0 ? 1 : 0) * g; });
  }
  backward() {
    const order: Value[] = [], seen = new Set<Value>();
    const stack: [Value, boolean][] = [[this, false]];
    while (stack.length) {
      const [v, exit] = stack.pop()!;
      if (exit) { order.push(v); continue; }
      if (seen.has(v)) continue;
      seen.add(v);
      stack.push([v, true]);
      for (const parent of v.parents) if (!seen.has(parent)) stack.push([parent, false]);
    }
    this.grad = 1;
    for (let i = order.length - 1; i >= 0; i--) order[i].propagate(order[i].grad);
  }
}

type Layer = { w: Value[][]; b: Value[] };
type Model = { layers: Layer[]; parameters: Value[]; step: number; history: Vec2[] };
function makeModel(config: Config): Model {
  const random = rng(31);
  const dims = [2, ...Array(config.depth).fill(config.width), 1];
  const layers: Layer[] = dims.slice(1).map((output, index) => ({
    w: Array.from({ length: output }, () => Array.from({ length: dims[index] }, () => new Value((2 * random.uniform() - 1) / Math.sqrt(dims[index])))),
    b: Array.from({ length: output }, () => new Value(0)),
  }));
  return { layers, parameters: layers.flatMap(layer => [...layer.w.flat(), ...layer.b]), step: 0, history: [] };
}
function forwardGraph(model: Model, x: number, y: number): Value {
  let h = [new Value(x), new Value(y)];
  model.layers.forEach((layer, i) => {
    h = layer.w.map((row, j) => {
      let z = layer.b[j];
      row.forEach((weight, k) => { z = z.add(weight.mul(h[k])); });
      return i === model.layers.length - 1 ? z : z.tanh();
    });
  });
  return h[0];
}
function snapshot(model: Model): Snapshot {
  return { weights: model.layers.map(l => l.w.map(row => row.map(v => v.data))), biases: model.layers.map(l => l.b.map(v => v.data)), step: model.step, history: [...model.history] };
}
function predict(s: Snapshot, x: number, y: number): number {
  let h = [x, y];
  s.weights.forEach((weights, i) => {
    h = weights.map((row, j) => {
      const z = row.reduce((sum, w, k) => sum + w * h[k], s.biases[i][j]);
      return i === s.weights.length - 1 ? z : Math.tanh(z);
    });
  });
  return h[0];
}
function accuracy(s: Snapshot, data: Sample[]) {
  return data.filter(p => (predict(s, p.x, p.y) >= 0 ? 1 : 0) === p.label).length / data.length;
}
function loss(s: Snapshot) {
  return TRAIN.reduce((sum, p) => sum + Math.max(0, 1 - (p.label ? 1 : -1) * predict(s, p.x, p.y)), 0) / TRAIN.length;
}
function trainStep(model: Model, config: Config) {
  model.parameters.forEach(p => { p.grad = 0; });
  // Bloques de ocho, recorriendo los 80 ejemplos; no se usa el conjunto de prueba.
  const batch = Array.from({ length: 8 }, (_, j) => TRAIN[(model.step * 8 + j) % TRAIN.length]);
  let objective = new Value(0);
  for (const p of batch) {
    const margin = forwardGraph(model, p.x, p.y).mul(new Value(p.label ? -1 : 1)).add(new Value(1)).relu();
    objective = objective.add(margin.mul(new Value(1 / batch.length)));
  }
  for (const layer of model.layers) for (const row of layer.w) for (const w of row) {
    objective = objective.add(w.mul(w).mul(new Value(config.decay)));
  }
  objective.backward();
  model.parameters.forEach(p => { p.data -= config.rate * p.grad; });
  model.step++;
}

export default function MoonsTraining({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [config, setConfig] = useState(INITIAL);
  const model = useRef<Model | null>(null);
  if (!model.current) model.current = makeModel(INITIAL);
  const [view, setView] = useState(() => {
    const initial = snapshot(model.current!);
    initial.history.push([0, loss(initial)]);
    model.current!.history = initial.history;
    return initial;
  });
  const [busy, setBusy] = useState(false);
  const cancel = useRef(0);
  const narrow = useNarrow();
  useEffect(() => () => { cancel.current++; }, []);
  function reset(next: Config) {
    cancel.current++;
    setBusy(false);
    setConfig(next);
    model.current = makeModel(next);
    const initial = snapshot(model.current);
    model.current.history.push([0, loss(initial)]);
    setView(snapshot(model.current));
  }
  function run() {
    if (busy) return;
    setBusy(true);
    const token = ++cancel.current;
    let remaining = 500;
    const chunk = () => {
      if (token !== cancel.current || !model.current) return;
      for (let i = 0; i < 10 && remaining > 0; i++, remaining--) trainStep(model.current, config);
      const next = snapshot(model.current);
      model.current.history.push([next.step, loss(next)]);
      // Mantiene acotado el historial sin borrar el inicio ni el estado más reciente.
      if (model.current.history.length > 301) model.current.history = model.current.history.filter((_, i, a) => i % 2 === 0 || i === a.length - 1);
      setView(snapshot(model.current));
      if (remaining) setTimeout(chunk, 0); else setBusy(false);
    };
    setTimeout(chunk, 0);
  }
  const f = (x: number, y: number) => predict(view, x, y);
  const maxLoss = Math.max(1, ...view.history.map(p => p[1]));
  return <Widget
    hint={en ? 'Train and observe how the boundary and test accuracy change. Changing a hyperparameter resets the network.' : 'Entrena y observa cómo cambian la frontera y el acierto de prueba. Cambiar un hiperparámetro reinicia la red.'}
    onReset={() => reset(INITIAL)}
    controls={<>
      <Slider label={en ? 'Hidden layer width' : 'Anchura de capas ocultas'} min={4} max={12} step={2} value={config.width} onChange={width => reset({ ...config, width })} />
      <Slider label={en ? 'Number of hidden layers' : 'Número de capas ocultas'} min={1} max={3} step={1} value={config.depth} onChange={depth => reset({ ...config, depth })} />
      <Slider label={en ? 'Learning rate' : 'Tasa de aprendizaje'} min={0.01} max={0.2} step={0.01} value={config.rate} onChange={rate => reset({ ...config, rate })} />
      <Slider label={en ? 'L2 regularization' : 'Regularización L2'} min={0} max={0.01} step={0.001} value={config.decay} format={value => num(value, 3)} onChange={decay => reset({ ...config, decay })} />
      <button type="button" disabled={busy} onClick={run} style={{ padding: '0.5rem 0.8rem', border: '1px solid var(--line)', borderRadius: '0.4rem', background: 'var(--surface)', color: 'var(--ink)', cursor: busy ? 'wait' : 'pointer' }}>{busy ? (en ? 'Training…' : 'Entrenando…') : (en ? 'Train 500 steps' : 'Entrenar 500 pasos')}</button>
    </>}
    readouts={<><Readout label={en ? 'Steps' : 'Pasos'} value={String(view.step)} /><Readout label={en ? 'Training accuracy' : 'Acierto en entrenamiento'} value={`${num(100 * accuracy(view, TRAIN), 1)} %`} /><Readout label={en ? 'Test accuracy' : 'Acierto en prueba'} value={`${num(100 * accuracy(view, TEST), 1)} %`} /></>}
  >
    <Plot x={[-1.5, 2.5]} y={[-1.1, 1.6]} equal={false} height={narrow ? 290 : 360} grid="major" ariaLabel={en ? 'Two moons, training and test data, and decision boundary' : 'Dos lunas, entrenamiento y prueba, y frontera de decisión'}>
      <Contours f={f} levels={LEVEL} color="var(--ink)" width={2} resolution={70} />
      {(moons as Sample[]).map((p, i) => p.label
        ? <Polygon key={i} points={[[p.x, p.y + (p.train ? .044 : .055)], [p.x + (p.train ? .055 : .07), p.y], [p.x, p.y - (p.train ? .044 : .055)], [p.x - (p.train ? .055 : .07), p.y]]} fill={p.train ? 'var(--viz-2)' : 'var(--surface)'} fillOpacity={1} stroke="var(--viz-2)" width={1.8} />
        : <PointMark key={i} at={[p.x, p.y]} color="var(--viz-1)" r={p.train ? 4.2 : 5} hollow={!p.train} />)}
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>{en ? 'Circles: class 0; diamonds: class 1. Filled marks: training; hollow marks: test. The boundary is approximated on a grid.' : 'Círculos: clase 0; rombos: clase 1. Marcas llenas: entrenamiento; huecas: prueba. La frontera se aproxima en una rejilla.'}</p>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>{en ? 'Mean training hinge loss, without L2 · horizontal axis: steps' : 'Pérdida hinge media sobre entrenamiento, sin L2 · eje horizontal: pasos'}</div>
    <Plot x={[0, Math.max(100, view.step)]} y={[0, maxLoss * 1.1]} equal={false} height={160} grid="major" margin={{ left: 35, right: 10, bottom: 25, top: 10 }} ariaLabel={en ? 'Training loss curve' : 'Curva de pérdida de entrenamiento'}>
      <Curve points={view.history} color="var(--viz-3)" width={2.5} />
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.8rem', lineHeight: 1.5 }}>
      {en ? 'The 100 samples come from make_moons with noise 0.08 and seed 7; a stratified split with seed 42 reserves 20 for testing. The MLP uses tanh, a linear output and mean hinge loss with L2 on weights. Each update uses eight consecutive training examples, SGD and a new scalar graph; uniform initialization uses seed 31. Accuracy changes with the configuration and does not guarantee generalization.' : 'Las 100 muestras proceden de make_moons con ruido 0.08 y semilla 7; una partición estratificada con semilla 42 reserva 20 para prueba. El MLP usa tanh, salida lineal y pérdida hinge media con L2 en los pesos. Cada actualización usa ocho ejemplos consecutivos de entrenamiento, SGD y un grafo nuevo de escalares; la inicialización uniforme usa semilla 31. El acierto cambia con la configuración y no garantiza generalización.'}
    </p>
  </Widget>;
}
