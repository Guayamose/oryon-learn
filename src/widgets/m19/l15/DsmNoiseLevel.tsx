import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, FunctionGraph, Legend, Plot, Slider, Widget, num, rng } from '@/widgets/kit';
import { MIX_CENTER, MIX_STD, mixture1d } from './math';

const TRAIN_SEED = 1520, TEST_SEED = 1521, BATCH_SEED = 1522;
const TRAIN_SIZE = 2048, TEST_SIZE = 512, BATCH = 64, UPDATES = 800, WIDTH = 0.6;
const CENTERS = Array.from({ length: 17 }, (_, i) => -4 + i * 0.5);
const features = (x: number) => [1, x, ...CENTERS.map(c => Math.exp(-0.5 * ((x - c) / WIDTH) ** 2))];
type Example = { y: number; eps: number; f: number[] };

function dataset(sigma: number, seed: number, n: number): Example[] {
  const random = rng(seed);
  return Array.from({ length: n }, () => {
    const x = (random.uniform() < 0.5 ? -MIX_CENTER : MIX_CENTER) + MIX_STD * random.normal();
    const eps = random.normal(), y = x + sigma * eps;
    return { y, eps, f: features(y) };
  });
}
const predict = (x: number, weights: number[], sigma: number) => features(x).reduce((sum, f, j) => sum + f * weights[j], 0) / sigma;

export default function DsmNoiseLevel({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [sigma, setSigma] = useState(0.5);
  const [weights, setWeights] = useState<number[]>(() => Array(CENTERS.length + 2).fill(0));
  const [iteration, setIteration] = useState(0);
  const [running, setRunning] = useState(false);
  const [mounted, setMounted] = useState(false);
  const generation = useRef(0);
  useEffect(() => { setMounted(true); return () => { generation.current++; }; }, []);
  const trainSet = useMemo(() => dataset(sigma, TRAIN_SEED, TRAIN_SIZE), [sigma]);
  const testSet = useMemo(() => dataset(sigma, TEST_SEED, TEST_SIZE), [sigma]);
  const testLoss = testSet.reduce((sum, item) => sum + (sigma * predict(item.y, weights, sigma) + item.eps) ** 2, 0) / TEST_SIZE;
  const scoreError = testSet.reduce((sum, item) => sum + (sigma * (predict(item.y, weights, sigma) - mixture1d(item.y, sigma).score)) ** 2, 0) / TEST_SIZE;
  const bound = Math.max(3, ...Array.from({ length: 181 }, (_, i) => { const x = -4.5 + i * 9 / 180; return 1.1 * Math.max(Math.abs(mixture1d(x, sigma).score), Math.abs(predict(x, weights, sigma))); }));
  const reset = (nextSigma = sigma) => { generation.current++; setRunning(false); setSigma(nextSigma); setWeights(Array(CENTERS.length + 2).fill(0)); setIteration(0); };

  function train() {
    const token = ++generation.current;
    const random = rng(BATCH_SEED);
    const w = Array(CENTERS.length + 2).fill(0), m = [...w], v = [...w];
    let step = 0;
    setWeights([...w]); setIteration(0); setRunning(true);
    const chunk = () => {
      if (token !== generation.current) return;
      for (let pass = 0; pass < 16 && step < UPDATES; pass++) {
        step++;
        const grad = Array(w.length).fill(0);
        for (let i = 0; i < BATCH; i++) {
          const example = trainSet[random.int(0, trainSet.length - 1)];
          const residual = example.f.reduce((sum, f, j) => sum + f * w[j], 0) + example.eps;
          for (let j = 0; j < w.length; j++) grad[j] += 2 * residual * example.f[j] / BATCH;
        }
        for (let j = 0; j < w.length; j++) {
          m[j] = 0.9 * m[j] + 0.1 * grad[j];
          v[j] = 0.999 * v[j] + 0.001 * grad[j] * grad[j];
          w[j] -= 0.01 * (m[j] / (1 - 0.9 ** step)) / (Math.sqrt(v[j] / (1 - 0.999 ** step)) + 1e-8);
        }
      }
      setWeights([...w]); setIteration(step);
      if (step < UPDATES) requestAnimationFrame(chunk); else setRunning(false);
    };
    requestAnimationFrame(chunk);
  }

  return <Widget locale={locale} layout="bottom" hint={en ? "Fit the score at one σ, compare it with the exact score, and then change the noise level." : "Entrena para un σ, compara el score aprendido con el exacto y cambia después el nivel de ruido."} onReset={() => reset(0.5)}
    controls={<><Slider label={en ? "Noise standard deviation σ" : "Desviación del ruido σ"} value={sigma} min={0.1} max={1.5} step={0.05} onChange={value => reset(value)} /><Button onClick={train} disabled={running}>{iteration ? (en ? "Train again" : 'Entrenar de nuevo') : (en ? "Train in the browser" : 'Entrenar en el navegador')}</Button>{running && <Button onClick={() => { generation.current++; setRunning(false); }}>{en ? "Stop" : "Detener"}</Button>}</>}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Completed updates" : "Actualizaciones reales"}</span><br /><strong>{iteration} / {UPDATES}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Weighted evaluation DSM loss" : "DSM ponderada en evaluación"}</span><br /><strong>{num(testLoss, 4)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Weighted squared score error" : "Error cuadrático del score, ponderado"}</span><br /><strong>{num(scoreError, 4)}</strong></div></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>{en ? "The top plot shows the smoothed density. The lower plot compares the exact score with the function fitted to noisy examples." : "Arriba aparece la densidad suavizada; abajo, el score exacto y la función que se ajusta con ejemplos ruidosos."}</p>
      {mounted ? <>
        <Plot x={[-4.5, 4.5]} y={[0, 0.65]} height={180} equal={false} xStep={1} xLabel="x̃" yLabel={en ? "density" : "densidad"} ariaLabel={en ? "Smoothed mixture density" : "Densidad suavizada de la mezcla"}><FunctionGraph f={x => mixture1d(x, sigma).density} color="var(--viz-1)" width={2.5} /></Plot>
        <div style={{ marginTop: '0.6rem' }}><Plot x={[-4.5, 4.5]} y={[-bound, bound]} height={240} equal={false} xStep={1} xLabel="x̃" yLabel="score" ariaLabel={en ? "Exact score and score learned through DSM" : "Score exacto y score aprendido por DSM"}><FunctionGraph f={x => mixture1d(x, sigma).score} color="var(--viz-1)" width={2.5} /><FunctionGraph f={x => predict(x, weights, sigma)} color="var(--viz-2)" width={2} /></Plot></div>
      </> : <div style={{ minHeight: 420 }} />}
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: (en ? "Exact density and score" : 'Densidad y score exactos'), color: 'var(--viz-1)', kind: 'line' }, { label: iteration ? (en ? `Score after ${iteration} steps` : `Score tras ${iteration} pasos`) : (en ? "Untrained score" : 'Score sin entrenar'), color: 'var(--viz-2)', kind: 'line' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>The data are an equal-weight mixture N(±{num(MIX_CENTER, 1)}, {num(MIX_STD, 1)}²). Adding Gaussian noise raises each component’s variance to {num(MIX_STD, 1)}² + σ². The model is a linear combination of 17 radial basis functions, a constant and x̃. Each training run starts from scratch with Adam, {TRAIN_SIZE} examples, batches of {BATCH}, {UPDATES} updates and seeds {TRAIN_SEED}/{BATCH_SEED}. Updates run in chunks to keep the interface responsive. The loss is the mean of (σ sθ(x̃) + ε)². Changing σ discards the previous model.</> : <>Datos: mezcla equiprobable N(±{num(MIX_CENTER, 1)}, {num(MIX_STD, 1)}²); al añadir ruido gaussiano la varianza de cada componente pasa a {num(MIX_STD, 1)}² + σ². El modelo es una combinación lineal de 17 bases radiales, una constante y x̃. En cada pulsación se entrena desde cero con Adam, {TRAIN_SIZE} ejemplos, lotes de {BATCH}, {UPDATES} actualizaciones y semillas {TRAIN_SEED}/{BATCH_SEED}; el trabajo se reparte en bloques para mantener la interfaz disponible. La pérdida es la media de (σ sθ(x̃) + ε)². Cambiar σ descarta el modelo anterior.</>}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>Both metrics use {TEST_SIZE} independent noisy observations with seed {TEST_SEED}. The first gives the weighted DSM loss. The second compares against the analytic score and weights squared error by σ². Each noise level changes the target and evaluation distribution, so the metrics at different σ describe different tasks. The fit can be unreliable outside regions with data. A finite run cannot establish a general trend across σ.</> : <>Ambas lecturas usan {TEST_SIZE} observaciones ruidosas independientes, semilla {TEST_SEED}: la primera mide DSM ponderada; la segunda compara con el score analítico y también multiplica el error cuadrático por σ². El ruido cambia el objetivo y su distribución de evaluación; no se deben comparar directamente las cifras como si midieran la misma tarea. Fuera de regiones con datos el ajuste puede ser poco fiable. Una ejecución finita no garantiza que cada σ siga una tendencia universal.</>}</p>
    </div>
  </Widget>;
}
