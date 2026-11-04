import { useState } from 'react';
import { Readout, Select, Slider, Widget, num, pct } from '@/widgets/kit';
import data from './visual-results.json';

type Reconstruction = { ratio: number; hidden_patches: number; total_patches: number; normalized_mse: number | null; image: string };
type Sample = { source: string; source_sha256: string; reconstructions: Reconstruction[] };

export default function PretrainedMAEMasking() {
  const samples = data as Sample[];
  const [sampleIndex, setSampleIndex] = useState('0');
  const sample = samples[Number(sampleIndex)];
  const initial = Math.max(0, sample.reconstructions.findIndex(item => item.ratio === .75));
  const [index, setIndex] = useState(initial);
  const item = sample.reconstructions[index];
  return <Widget layout="bottom" ariaLabel="Reconstrucción con MAE preentrenado"
    hint="Elige una imagen y cambia la fracción de parches ocultos; el modelo es el mismo en todas las vistas."
    onReset={() => { setSampleIndex('0'); setIndex(Math.max(0, samples[0].reconstructions.findIndex(item => item.ratio === .75))); }}
    controls={<><Select label="Imagen de validación" value={sampleIndex} onChange={value => { setSampleIndex(value); setIndex(Math.max(0, samples[Number(value)].reconstructions.findIndex(item => item.ratio === .75))); }} options={samples.map((s, i) => ({ value: String(i), label: `Imagen ${i + 1}, fila ${s.source.split(':').at(-1)}` }))} />
      <Slider label="Máscara solicitada" min={0} max={sample.reconstructions.length - 1} step={1} value={index} onChange={setIndex} format={value => pct(sample.reconstructions[value].ratio, 0)} /></>}
    readouts={<><Readout label="Parches ocultos" value={`${item.hidden_patches} / ${item.total_patches}`} />
      <Readout label="Máscara efectiva" value={pct(item.hidden_patches / item.total_patches, 2)} />
      <Readout label="ECM en ocultos" value={item.normalized_mse === null ? 'No definido' : num(item.normalized_mse, 4)} /></>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', width: '100%', maxWidth: 672, fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}><span>Original</span><span>Entrada visible</span><span>Reconstrucción</span></div>
    <img src={item.image} alt="Imagen original, entrada con parches ocultos y reconstrucción combinada con los visibles" style={{ display: 'block', width: '100%', maxWidth: 672, height: 'auto' }} />
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Pesos preentrenados <a href="https://huggingface.co/facebook/vit-mae-base" target="_blank" rel="noreferrer">facebook/vit-mae-base</a>, revisión 25b184bea5538bf5c4c852c79d221195fdd2778d. Las máscaras usan una misma permutación por imagen y son anidadas. La fracción efectiva puede variar por el redondeo al número entero de parches.</p>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>El error cuadrático medio se calcula solo en los parches ocultos, sobre valores normalizados por el preprocesador del modelo; este checkpoint no normaliza cada parche para su objetivo. En el panel derecho los parches visibles se copian de la entrada. Al 0 % no hay pérdida sobre ocultos y se muestran únicamente píxeles visibles.</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Imagen {sample.source}; SHA-256 de la imagen original {sample.source_sha256}. Fuente: <a href="https://www.robots.ox.ac.uk/~vgg/data/pets/" target="_blank" rel="noreferrer">Oxford-IIIT Pet</a>, Parkhi, Vedaldi, Zisserman y Jawahar, CC BY-SA 4.0; los derechos corresponden a sus propietarios originales. Una imagen no demuestra rendimiento general.</p>
  </Widget>;
}
