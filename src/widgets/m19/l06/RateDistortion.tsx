import { useEffect, useRef, useState } from 'react';
import { Legend, Plot, PointMark, Segment, Slider, Widget, num } from '@/widgets/kit';
import rawData from './beta-sweep-data.json';

type Run = { beta: number; seed: number; rate: number; distortion: number; reconstruction: number[][]; samples: number[][] };
type Sweep = { status?: string; dataset?: string; trainCount?: number; testCount?: number; epochs?: number; batchSize?: number; latent?: number; mcSamples?: number; beta: number[]; seeds: number[]; originals?: number[][]; results: Run[] };
const data = rawData as Sweep;

/** Los valores de gris son intensidades medidas o decodificadas, no colores de la interfaz. */
function GrayImage({ pixels, label }: { pixels: number[]; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const image = context.createImageData(28, 28);
    for (let i = 0; i < 784; i++) {
      image.data[4 * i] = image.data[4 * i + 1] = image.data[4 * i + 2] = pixels[i];
      image.data[4 * i + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }, [pixels]);
  return <canvas ref={canvas} width={28} height={28} aria-label={label} role="img" style={{ width: '100%', maxWidth: 84, aspectRatio: '1', imageRendering: 'pixelated', border: '1px solid var(--line-strong)' }} />;
}

export default function RateDistortion() {
  const [betaIndex, setBetaIndex] = useState(Math.min(4, Math.max(0, data.beta.length - 1)));
  const [seedIndex, setSeedIndex] = useState(0);
  if (!data.results.length || !data.originals) {
    return <Widget><div style={{ padding: '1rem', color: 'var(--ink-2)' }}>Las mediciones reales del barrido de β están pendientes de la ejecución corta. La figura se completará con sus resultados y muestras.</div></Widget>;
  }
  const beta = data.beta[betaIndex];
  const seed = data.seeds[seedIndex];
  const selected = data.results.find((run) => run.beta === beta && run.seed === seed);
  if (!selected) return <Widget><div>Falta la medición seleccionada en el artefacto.</div></Widget>;
  const xmax = Math.max(...data.results.map((run) => run.rate)) * 1.1 || 1;
  const ds = data.results.map((run) => run.distortion);
  const span = Math.max(1, Math.max(...ds) - Math.min(...ds));
  const ymin = Math.min(...ds) - span * 0.12;
  const ymax = Math.max(...ds) + span * 0.12;
  const objective = selected.distortion + beta * selected.rate;
  const left = beta === 0 ? 0 : Math.max(0, (objective - ymax) / beta);
  const right = beta === 0 ? xmax : Math.min(xmax, (objective - ymin) / beta);

  return <Widget
    hint={`Cambia β y la semilla. Cada punto usa el mismo conjunto de test; compara imágenes y recuerda que ${data.epochs} épocas no trazan una frontera óptima.`}
    onReset={() => { setBetaIndex(Math.min(4, data.beta.length - 1)); setSeedIndex(0); }}
    controls={<>
      <Slider label="Peso β" value={betaIndex} min={0} max={data.beta.length - 1} step={1} onChange={setBetaIndex} format={(i) => String(data.beta[i])} />
      <Slider label="Semilla" value={seedIndex} min={0} max={data.seeds.length - 1} step={1} onChange={setSeedIndex} format={(i) => String(data.seeds[i])} />
    </>}
    readouts={<div style={{ display: 'grid', gap: '0.5rem', fontSize: 'var(--text-sm)' }}>
      <div><span style={{ color: 'var(--ink-2)' }}>Tasa KL en test</span><br /><strong>{num(selected.rate, 2)} nats / imagen</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>Distorsión en test</span><br /><strong>{num(selected.distortion, 2)} nats / imagen</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>Pendiente de la recta</span><br /><strong>{num(-beta, 2)}</strong></div>
    </div>}
  >
    <div style={{ padding: '0.25rem', minWidth: 0 }}>
      <p style={{ margin: '0 0 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Cada punto es un modelo y una semilla; la recta muestra el nivel de D + βR que pasa por la selección.</p>
      <Legend items={[
        { label: 'Modelo seleccionado', color: 'var(--viz-1)', kind: 'dot' },
        { label: 'Otros modelos', color: 'var(--ink-3)', kind: 'dot' },
        { label: 'D + βR constante', color: 'var(--viz-2)', kind: 'line' },
      ]} />
      <Plot x={[0, xmax]} y={[ymin, ymax]} equal={false} height={260} margin={{ left: 48, right: 12, top: 15, bottom: 26 }} xStep={Math.max(1, Math.ceil(xmax / 50) * 10)} yStep={Math.max(1, Math.ceil((ymax - ymin) / 50) * 10)} xLabel="Tasa R (nats / imagen)" yLabel="Distorsión D" ariaLabel="Tasa frente a distorsión para el barrido de beta">
        {left <= right && <Segment from={[left, objective - beta * left]} to={[right, objective - beta * right]} color="var(--viz-2)" width={1.5} dashed />}
        {data.results.filter((r) => r !== selected).map((r) => <PointMark key={`${r.beta}-${r.seed}`} at={[r.rate, r.distortion]} color="var(--ink-3)" r={3} />)}
        <PointMark at={[selected.rate, selected.distortion]} color="var(--viz-1)" r={5} />
      </Plot>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.7rem', marginTop: '0.7rem' }}>
        {[
          { label: 'Entradas de test', images: data.originals },
          { label: 'Reconstrucción', images: selected.reconstruction },
          { label: 'Prior: medias', images: selected.samples },
        ].map((group) => <div key={group.label} style={{ minWidth: 0 }}>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.3rem' }}>{group.label}</div>
          <div style={{ display: 'flex', gap: '0.2rem' }}>{group.images.map((pixels, i) => <GrayImage key={i} pixels={pixels} label={`${group.label}, imagen ${i + 1}`} />)}</div>
        </div>)}
      </div>
      <p style={{ margin: '0.7rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        Ejecución corta: {data.dataset}, {data.trainCount} imágenes de entrenamiento, {data.testCount} de test, {data.epochs} épocas y tres semillas para cada β. La distorsión es una media de {data.mcSamples} muestras posteriores; las reconstrucciones utilizan la media latente y las imágenes del prior muestran la media Bernoulli. No son muestras binarias. Cuando β = 1, D + R es la pérdida correspondiente al ELBO negativo; para otros β cambia el objetivo. La recta es un nivel del objetivo, no una frontera óptima ni una recta ajustada a los puntos.
      </p>
    </div>
  </Widget>;
}
