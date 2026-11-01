import { useState } from 'react';
import { Segmented, Slider, Widget } from '@/widgets/kit';
import metadata from './stylegan-assets/metadata.json';

const assets = import.meta.glob<string>('./stylegan-assets/mix-*.png', { eager: true, query: '?url', import: 'default' });
const seeds = ['17', '29', '41'] as const;
type Seed = typeof seeds[number];
const cuts = metadata.cuts;
const url = (a: Seed, b: Seed, cut: number) => assets[`./stylegan-assets/mix-${a}-${b}-${cut}.png`];

/** Explora mezclas reales pregeneradas con el generador StyleGAN2-ADA de CIFAR-10. */
export default function StyleMixing() {
  const [a, setA] = useState<Seed>('17');
  const [b, setB] = useState<Seed>('29');
  const [cutIndex, setCutIndex] = useState(2);
  const cut = cuts[cutIndex];
  const images = [
    { label: `Fuente A: semilla ${a}`, src: url(a, a, 0) },
    { label: `Mezcla: corte ${cut}`, src: url(a, b, cut) },
    { label: `Fuente B: semilla ${b}`, src: url(b, b, 0) },
  ];
  return <Widget layout="bottom" hint="Elige dos semillas y desplaza el corte. Compara la mezcla con ambas fuentes y observa qué cambia en cada tramo." onReset={() => { setA('17'); setB('29'); setCutIndex(2); }}
    controls={<>
      <Segmented label="Fuente A" value={a} onChange={setA} options={seeds.map(seed => ({ value: seed, label: seed }))} />
      <Segmented label="Fuente B" value={b} onChange={setB} options={seeds.map(seed => ({ value: seed, label: seed }))} />
      <Slider label="Corte después de entradas W" value={cutIndex} min={0} max={cuts.length - 1} step={1} onChange={setCutIndex} format={i => String(cuts[i])} />
    </>}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>Entradas de A</span><br /><strong>{cut} / {metadata.num_ws}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>Entradas de B</span><br /><strong>{metadata.num_ws - cut} / {metadata.num_ws}</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.6rem' }}>Las imágenes son salidas reales pregeneradas de StyleGAN2-ADA para la clase gato de CIFAR-10. Se amplían desde 32×32 píxeles.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.6rem', maxWidth: 580 }}>
        {images.map(({ label, src }) => <div key={label} style={{ minWidth: 0 }}>
          <img src={src} alt={label} width="32" height="32" style={{ width: '100%', height: 'auto', imageRendering: 'pixelated', display: 'block', borderRadius: 4 }} />
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.25rem' }}>{label}</div>
        </div>)}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.75rem 0 0.3rem' }}>Entradas W en orden de síntesis, índices 0 a {metadata.num_ws - 1}</p>
      <div aria-label={`${cut} entradas de A y ${metadata.num_ws - cut} entradas de B`} style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: 3, maxWidth: 580 }}>
        {Array.from({ length: metadata.num_ws }, (_, i) => <div key={i} style={{ textAlign: 'center', padding: '0.25rem 0', background: i < cut ? 'var(--accent-soft)' : 'var(--surface-3)', color: 'var(--ink)', fontSize: 'var(--text-xs)', border: '1px solid var(--line-strong)', borderRadius: 3 }}>{i}<br />{i < cut ? 'A' : 'B'}</div>)}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
        La mezcla usa las primeras {cut} entradas W de A y las restantes de B; corte 0 reproduce B y corte {metadata.num_ws} reproduce A. Hay tres semillas y cinco cortes precalculados, no síntesis en el navegador. Se usó truncamiento ψ = 1 y ruido interno fijo. En esta implementación algunas entradas W se comparten entre operaciones de bloques contiguos; el corte no equivale necesariamente al límite limpio entre resoluciones. La relación entre índice y atributo no es universal.
      </p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
        Modelo y código: <a href="https://github.com/NVlabs/stylegan2-ada-pytorch">NVIDIA StyleGAN2-ADA</a>, checkpoint CIFAR-10. Uso para investigación o evaluación no comercial bajo la <a href="https://nvlabs.github.io/stylegan2-ada-pytorch/license.html">licencia NVIDIA</a>; se conserva una copia junto al interactivo.
      </p>
    </div>
  </Widget>;
}
