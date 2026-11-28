import { useEffect, useMemo, useState } from 'react';
import { LineChart, Readout, Select, Slider, Widget, num, rng, type Series } from '@/widgets/kit';

type Activation = 'relu' | 'tanh' | 'sigmoide' | 'lineal';
type Scheme = 'he' | 'xavier' | 'lecun' | 'ortogonal';
type Layer = { depth: number; rms: number; std: number; mean: number; sample: number[] };
const WIDTH = 16, BATCH = 48, DEPTH = 50;
const SNAPSHOTS = [1, 10, 25, 50];
const fmt = (x: number) => x === 0 ? '0' : Math.abs(x) < 0.001 || Math.abs(x) >= 1000 ? x.toExponential(2).replace('e+', 'e') : num(x, 4);

// Gram-Schmidt modificado con una segunda pasada, sobre filas gaussianas.
function orthogonal(rows: number[][]): number[][] {
  const basis: number[][] = [];
  for (const source of rows) {
    const v = [...source];
    for (let pass = 0; pass < 2; pass++) for (const q of basis) {
      let dot = 0;
      for (let j = 0; j < WIDTH; j++) dot += v[j] * q[j];
      for (let j = 0; j < WIDTH; j++) v[j] -= dot * q[j];
    }
    const norm = Math.hypot(...v);
    if (!(norm > 1e-12)) throw new Error('Matriz ortogonal degenerada');
    basis.push(v.map(x => x / norm));
  }
  return basis;
}
function activate(z: number, activation: Activation): number {
  return activation === 'relu' ? Math.max(0, z) : activation === 'tanh' ? Math.tanh(z) : activation === 'sigmoide' ? 1 / (1 + Math.exp(-z)) : z;
}
function simulate(activation: Activation, scheme: Scheme, multiplier: number): Layer[] {
  const dataRandom = rng(1414), weightRandom = rng(1415);
  let activations = Float64Array.from({ length: BATCH * WIDTH }, () => dataRandom.normal());
  const output: Layer[] = [];
  for (let depth = 1; depth <= DEPTH; depth++) {
    let weights = Array.from({ length: WIDTH }, () => Array.from({ length: WIDTH }, () => weightRandom.normal()));
    if (scheme === 'ortogonal') weights = orthogonal(weights);
    const gain = multiplier * (scheme === 'ortogonal' ? 1 : Math.sqrt((scheme === 'he' ? 2 : 1) / WIDTH));
    let mean = 0, m2 = 0, count = 0, zSquares = 0;
    const next = new Float64Array(BATCH * WIDTH);
    for (let b = 0; b < BATCH; b++) for (let i = 0; i < WIDTH; i++) {
      let z = 0;
      for (let j = 0; j < WIDTH; j++) z += weights[i][j] * activations[b * WIDTH + j];
      z *= gain;
      const a = activate(z, activation);
      next[b * WIDTH + i] = a;
      zSquares += z * z;
      count++;
      const delta = a - mean;
      mean += delta / count;
      m2 += delta * (a - mean);
    }
    const n = next.length;
    output.push({ depth, rms: Math.sqrt(zSquares / n), std: Math.sqrt(Math.max(0, m2 / n)), mean, sample: SNAPSHOTS.includes(depth) ? Array.from(next) : [] });
    activations = next;
  }
  return output;
}
function histogram(values: number[]) {
  const max = Math.max(...values.map(Math.abs));
  const edge = max > 0 ? max : 1;
  const counts = Array(12).fill(0);
  for (const v of values) counts[Math.max(0, Math.min(11, Math.floor(12 * (v + edge) / (2 * edge))))]++;
  return { edge, counts, max: Math.max(...counts) };
}

/** Simulación finita de propagación de señales con inicializaciones reproducibles. */
export default function VarianceDepth({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [activation, setActivation] = useState<Activation>('relu');
  const [scheme, setScheme] = useState<Scheme>('he');
  const [multiplier, setMultiplier] = useState(1);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const layers = useMemo(() => ready ? simulate(activation, scheme, multiplier) : [], [activation, scheme, multiplier, ready]);
  const last = layers.at(-1);
  const series: Series[] = [
    { name: en ? 'Preactivation RMS √E[z²]' : 'RMS de preactivación √E[z²]', color: 'var(--viz-1)', points: layers.filter(v => v.rms > 0).map(v => [v.depth, v.rms]) },
    { name: en ? 'Activation standard deviation' : 'Desviación típica de activación', color: 'var(--viz-2)', points: layers.filter(v => v.std > 0).map(v => [v.depth, v.std]) },
  ];
  const positives = series.flatMap(s => s.points.map(p => p[1]));
  const domain: [number, number] = positives.length ? [Math.min(...positives) / 1.2, Math.max(...positives) * 1.2] : [0.1, 1];
  return <Widget layout="bottom" hint={en ? 'Change activation, rule, and scale. Compare the two moments and distributions throughout the network.' : 'Cambia activación, regla y escala. Compara los dos momentos y las distribuciones a lo largo de la red.'}
    onReset={() => { setActivation('relu'); setScheme('he'); setMultiplier(1); }}
    controls={<>
      <Select<Activation> label={en ? 'Activation' : 'Activación'} value={activation} onChange={setActivation} options={[{ value:'relu', label:'ReLU' }, { value:'tanh', label:'Tanh' }, { value:'sigmoide', label:en ? 'Sigmoid' : 'Sigmoide' }, { value:'lineal', label:en ? 'Linear' : 'Lineal' }]} />
      <Select<Scheme> label={en ? 'Initialization' : 'Inicialización'} value={scheme} onChange={setScheme} options={[{ value:'he', label:'He normal' }, { value:'xavier', label:'Xavier normal' }, { value:'lecun', label:'LeCun normal' }, { value:'ortogonal', label:en ? 'Orthogonal, gain 1' : 'Ortogonal, ganancia 1' }]} />
      <Slider label={en ? 'Weight multiplier' : 'Multiplicador de los pesos'} min={0.5} max={2} step={0.1} value={multiplier} onChange={setMultiplier} format={v => num(v, 1)} />
    </>}
    readouts={last ? <>
      <Readout label={en ? 'Layer 50: preactivation RMS' : 'Capa 50: RMS preactivación'} value={fmt(last.rms)} />
      <Readout label={en ? 'Layer 50: activation mean' : 'Capa 50: media activación'} value={fmt(last.mean)} />
      <Readout label={en ? 'Layer 50: activation deviation' : 'Capa 50: desviación activación'} value={fmt(last.std)} />
    </> : undefined}
  >
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-sm)' }}>{en ? 'A fixed batch of' : 'Se propaga un lote fijo de'} {BATCH} {en ? 'vectors passes through' : 'vectores por'} {DEPTH} {en ? 'layers of width' : 'capas de anchura'} {WIDTH}, {en ? 'without biases. The same initial random numbers are used when controls change. The network is not trained.' : 'sin sesgos. Los mismos números aleatorios iniciales se usan al cambiar controles. No se entrena la red.'}</p>
    {last ? <>
      <div style={{ color:'var(--ink)', fontSize:'var(--text-sm)', fontWeight:650 }}>{en ? 'Two quantities per layer' : 'Dos magnitudes por capa'}</div>
      <LineChart series={series} x={{ label:en ? 'Layer' : 'Capa', domain:[1, DEPTH] }} y={{ log:true, domain }} height={240} />
      <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>{en ? 'The vertical axis is logarithmic; an exactly zero quantity is omitted. RMS is the square root of z’s second moment; standard deviation is the square root of activation second moment minus squared mean.' : 'Eje vertical logarítmico; si una magnitud es exactamente cero se omite. RMS es la raíz del segundo momento de z; la desviación típica es la raíz de la diferencia entre el segundo momento de la activación y el cuadrado de su media.'}</p>
      <div style={{ color:'var(--ink)', fontSize:'var(--text-sm)', fontWeight:650 }}>{en ? 'Activation histograms' : 'Histogramas de activaciones'}</div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))', gap:'0.7rem', marginTop:'0.5rem' }}>
        {layers.filter(l => SNAPSHOTS.includes(l.depth)).map(layer => {
          const h = histogram(layer.sample);
          return <div key={layer.depth} style={{ minWidth:0, color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>
            <strong style={{ color:'var(--ink)' }}>{en ? 'Layer' : 'Capa'} {layer.depth}</strong><span> · {en ? 'mean' : 'media'} {fmt(layer.mean)} · σ {fmt(layer.std)}</span>
            <div role="img" aria-label={`${en ? 'Layer' : 'Capa'} ${layer.depth}, ${en ? 'activation histogram, counts' : 'histograma de activaciones, recuentos'} ${h.counts.join(', ')}`} style={{ height:70, display:'flex', alignItems:'end', gap:'2px', borderBottom:'1px solid var(--line)' }}>
              {h.counts.map((count, i) => <div key={i} style={{ flex:'1 1 0', minWidth:0, background:'var(--viz-2)', height:`${100*count/h.max}%` }} />)}
            </div>
            <div style={{ display:'flex', justifyContent:'space-between' }}><span>−{fmt(h.edge)}</span><span>0</span><span>{fmt(h.edge)}</span></div>
          </div>;
        })}
      </div>
      <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>{en ? 'Each histogram has its own symmetric range and height fitted to its data: compare axis figures. Each contains ' : 'Cada histograma tiene su propio rango simétrico y su propia altura, ajustados a sus datos: compara las cifras de los ejes. Cada uno reúne '}{BATCH * WIDTH} {en ? 'activations from the same batch and one weight realization.' : 'activaciones de un mismo lote y una realización de pesos.'}</p>
    </> : <p role="status">{en ? 'Calculating propagation…' : 'Calculando la propagación…'}</p>}
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>{en ? 'Standard normal inputs use seed 1414 and Gaussian matrices seed 1415. He uses deviation √(2/' : 'Entradas normales estándar de semilla 1414 y matrices gaussianas de semilla 1415. He usa desviación √(2/'}{WIDTH}); {en ? 'Xavier and LeCun use' : 'Xavier y LeCun usan'} 1/√{WIDTH}, {en ? 'equal here because layers are square. Orthogonal initialization orthonormalizes Gaussian rows with two passes and uses gain 1. Weights are then multiplied by the chosen scale.' : 'iguales aquí porque las capas son cuadradas. La opción ortogonal ortonormaliza las filas gaussianas con dos pasadas y usa ganancia 1. Después se multiplican los pesos por la escala elegida.'}</p>
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>{en ? 'In the idealized model, He preserves the second moment of ReLU preactivations in expectation under symmetry and independence, not the observed deviation of every layer or finite realization. ReLU mean is positive, so its variance is not its second moment; tanh and sigmoid can saturate and orthogonality alone does not prevent that loss.' : 'En el modelo idealizado, He preserva en expectativa el segundo momento de preactivaciones ReLU bajo simetría e independencia, no la desviación observada de cada capa ni cada realización finita. La media de ReLU es positiva, por eso su varianza no es su segundo momento; tanh y sigmoide pueden saturarse y la ortogonalidad no evita por sí sola esa pérdida.'}</p>
  </Widget>;
}
