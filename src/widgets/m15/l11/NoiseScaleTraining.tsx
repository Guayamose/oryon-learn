import { useEffect, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Slider, Widget, num, useNarrow, type Vec2 } from '@/widgets/kit';
import experiment from './fashion-noise.json';

const records = experiment.history;
const steps = records.map(row => row.step);
const sampleCurve: Vec2[] = records.map(row => [row.step, row.noise_full_reference]);
const twoBatchCurve: Vec2[] = records.filter(row => row.noise_two_batch !== null).map(row => [row.step, row.noise_two_batch!]);

/** Las coordenadas y los estimadores proceden del entrenamiento corto guardado en el JSON. */
export default function NoiseScaleTraining({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const narrow = useNarrow();
  useEffect(() => { setReady(true); }, []);
  const row = records[index];
  const cloud = row.cloud as Vec2[];
  const center = row.full_projection as Vec2;
  const xs = [...cloud.map(p => p[0]), center[0]];
  const ys = [...cloud.map(p => p[1]), center[1]];
  const xmin = Math.min(...xs), xmax = Math.max(...xs);
  const ymin = Math.min(...ys), ymax = Math.max(...ys);
  const xpad = Math.max((xmax-xmin)*0.1, 1e-5);
  const ypad = Math.max((ymax-ymin)*0.1, 1e-5);
  const ceiling = Math.max(...sampleCurve.map(p => p[1]), ...twoBatchCurve.map(p => p[1])) * 1.12;

  return <Widget layout="bottom"
    hint={en ? 'Step through checkpoints and compare the cloud, loss, and two noise-scale estimates.' : 'Recorre los checkpoints y compara la nube, la pérdida y las dos estimaciones de la escala de ruido.'}
    onReset={() => setIndex(0)}
    controls={<Slider label={en ? 'Training step' : 'Paso de entrenamiento'} min={0} max={steps.length-1} step={1} value={index} onChange={setIndex} format={i => String(steps[i])} />}
    readouts={<>
      <Readout label={en ? 'Subset loss' : 'Pérdida en el subconjunto'} value={num(row.loss, 4)} />
      <Readout label={en ? 'Scale, two batches' : 'Escala, dos lotes'} value={row.noise_two_batch === null ? (en ? 'Undefined' : 'No definida') : num(row.noise_two_batch, 1)} />
      <Readout label={en ? 'Scale with full gradient' : 'Escala con gradiente completo'} value={num(row.noise_full_reference, 1)} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.5rem', fontSize: '0.85rem', lineHeight: 1.5 }}>
        {en ? 'MLP 784 → 128 → 10 trained with SGD on 8192 Fashion-MNIST images. At each checkpoint the same 2048 training examples and 128 gradients of batches of 32 sampled with replacement are evaluated. The large point is the mean gradient of the full subset.' : 'MLP 784 → 128 → 10 entrenado con SGD sobre 8192 imágenes de Fashion-MNIST. En cada checkpoint se evalúan los mismos 2048 ejemplos de entrenamiento y 128 gradientes de lotes de 32, muestreados con reemplazo. El punto grande es el gradiente medio del subconjunto completo.'}
      </p>
      <div style={{ fontSize: 'var(--text-xs)', marginBottom: '0.3rem' }}>{en ? 'Vertical axis: projection onto a direction orthogonal to the full gradient' : 'Eje vertical: proyección sobre una dirección ortogonal al gradiente completo'}</div>
      {ready ? <Plot x={[xmin-xpad, xmax+xpad]} y={[ymin-ypad, ymax+ypad]} equal={false} height={narrow ? 280 : 330} grid="major" margin={{ left: 50, right: 15, bottom: 30, top: 12 }} ariaLabel={en ? 'Two-dimensional projection of 128 minibatch gradients and the full gradient' : 'Proyección bidimensional de 128 gradientes de minibatch y del gradiente completo'}>
        {cloud.map((p, i) => <PointMark key={i} at={p} color="var(--viz-1)" r={2.8} />)}
        <PointMark at={center} color="var(--viz-2)" r={7} />
      </Plot> : <div role="status" style={{ height: '280px', display: 'grid', placeItems: 'center' }}>{en ? 'Preparing the projection…' : 'Preparando la proyección…'}</div>}
      <div style={{ fontSize: 'var(--text-xs)', textAlign: 'center' }}>{en ? 'Horizontal axis: projection onto the full-gradient direction' : 'Eje horizontal: proyección sobre la dirección del gradiente completo'}</div>
      <Legend items={[{ label: en ? 'Batch of 32' : 'Lote de 32', color: 'var(--viz-1)', kind: 'dot' }, { label: en ? 'Gradient of 2048 examples' : 'Gradiente de 2048 ejemplos', color: 'var(--viz-2)', kind: 'dot' }]} />
      <p style={{ margin: '0.45rem 0 0.8rem', fontSize: '0.8rem', lineHeight: 1.5 }}>
        {en ? 'Both directions are recalculated at each checkpoint: the first follows the full gradient and the second is an orthogonal random vector. Axes scale independently; the projection shows only two dimensions, while noise scale uses all parameters.' : 'Las dos direcciones se recalculan en cada checkpoint: la primera sigue el gradiente completo y la segunda es un vector aleatorio ortogonal. Los ejes se escalan de forma independiente; la proyección solo muestra dos dimensiones, mientras que la escala de ruido usa todos los parámetros.'}
      </p>
      <strong style={{ color: 'var(--ink)' }}>{en ? 'Noise scale during this training run' : 'Escala de ruido durante este entrenamiento'}</strong>
      <div style={{ fontSize: 'var(--text-xs)', margin: '0.35rem 0' }}>{en ? 'Vertical axis: estimated scale in examples · horizontal axis: SGD steps' : 'Eje vertical: escala estimada en ejemplos · eje horizontal: pasos SGD'}</div>
      {ready ? <Plot x={[-20, 640]} y={[0, ceiling]} equal={false} height={narrow ? 220 : 270} grid="major" margin={{ left: 50, right: 15, bottom: 28, top: 10 }} ariaLabel={en ? 'Noise scale estimates at four checkpoints' : 'Estimaciones de escala de ruido en cuatro checkpoints'}>
        <Curve points={sampleCurve} color="var(--viz-1)" width={2.5} />
        <Curve points={twoBatchCurve} color="var(--viz-2)" width={2} dashed />
        {sampleCurve.map((p, i) => <PointMark key={'a'+i} at={p} color="var(--viz-1)" r={i === index ? 6 : 3} />)}
        {twoBatchCurve.map((p, i) => <PointMark key={'b'+i} at={p} color="var(--viz-2)" r={i === index ? 6 : 3} hollow />)}
      </Plot> : <div role="status" style={{ height: '220px', display: 'grid', placeItems: 'center' }}>{en ? 'Preparing the curve…' : 'Preparando la curva…'}</div>}
      <Legend items={[{ label: en ? 'Sample variance / full gradient' : 'Varianza muestral / gradiente completo', color: 'var(--viz-1)', kind: 'line' }, { label: en ? 'Two-batch estimator' : 'Estimador de dos lotes', color: 'var(--viz-2)', kind: 'dash' }]} />
      <p style={{ fontSize: '0.8rem', lineHeight: 1.5, marginBottom: 0 }}>
        {en ? 'The first curve uses sample variance of 128 gradients of size 32 and the norm of the full gradient over those 2048 examples. The second estimates numerator and denominator from sizes 32 and 256; each large batch groups eight small ones, so there are only 16 large samples. Differences reflect sampling uncertainty. Loss falls in this run, but the scale fluctuates and need not grow monotonically or universally.' : 'La primera curva usa la varianza muestral de los 128 gradientes de tamaño 32 y la norma del gradiente completo de esos 2048 ejemplos. La segunda estima numerador y denominador a partir de tamaños 32 y 256; cada lote grande agrupa ocho lotes pequeños, por lo que solo hay 16 muestras grandes. Sus diferencias reflejan incertidumbre muestral. La pérdida cae en esta ejecución, pero la escala fluctúa y no tiene por qué crecer de forma monótona ni universal.'}
      </p>
    </div>
  </Widget>;
}
