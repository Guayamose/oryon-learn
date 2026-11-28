import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Draggable, Legend, Plot, PointMark, Readout, Widget, num, rng, useNarrow, type Vec2 } from '@/widgets/kit';
import vae from '../l05/vae-latent-data.json';

const rings = [1, 2].map((r) => Array.from({ length: 101 }, (_, i) => [r * Math.cos(2 * Math.PI * i / 100), r * Math.sin(2 * Math.PI * i / 100)] as Vec2));
const random = rng(1906);
// Una muestra por posterior de entrenamiento. No son medias ni puntos inventados.
const cloud = vae.points.map((mean, i) => [mean[0] + vae.std[i][0] * random.normal(), mean[1] + vae.std[i][1] * random.normal()] as Vec2);
const logPrior = ([x, y]: Vec2) => -Math.log(2 * Math.PI) - (x * x + y * y) / 2;

/** Densidad exacta de la mezcla finita de las 1000 gaussianas almacenadas. */
function logAggregate(z: Vec2) {
  const logs = vae.points.map((m, i) => {
    const [s0, s1] = vae.std[i];
    return -Math.log(2 * Math.PI * s0 * s1) - 0.5 * (((z[0] - m[0]) / s0) ** 2 + ((z[1] - m[1]) / s1) ** 2);
  });
  const max = Math.max(...logs);
  return max + Math.log(logs.reduce((sum, value) => sum + Math.exp(value - max), 0) / logs.length);
}

function decode(z: Vec2) {
  const hidden = vae.decoder_w1.map((row, i) => Math.max(0, row[0] * z[0] + row[1] * z[1] + vae.decoder_b1[i]));
  return vae.decoder_w2.map((row, i) => {
    let logit = vae.decoder_b2[i];
    for (let j = 0; j < hidden.length; j++) logit += row[j] * hidden[j];
    return 1 / (1 + Math.exp(-logit));
  });
}

const limit = (z: Vec2): Vec2 => [Math.max(-6, Math.min(6, z[0])), Math.max(-6, Math.min(6, z[1]))];

export default function AggregatePosterior({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [z, setZ] = useState<Vec2>([0, 0]);
  const [seed, setSeed] = useState(60);
  const narrow = useNarrow();
  const pixels = useMemo(() => decode(z), [z]);
  const logQ = logAggregate(z);
  const logP = logPrior(z);
  const samplePrior = () => {
    const generator = rng(seed);
    setZ(limit([generator.normal(), generator.normal()]));
    setSeed((n) => n + 1);
  };
  return <Widget locale={locale}
    layout="bottom"
    hint={tr("Mueve el punto o toma una muestra del prior. Compara las densidades locales y mira qué imagen asigna el decoder.")}
    onReset={() => { setZ([0, 0]); setSeed(60); }}
    controls={<Button onClick={samplePrior}>{""}{tr("Muestra del prior")}{""}</Button>}
    readouts={<>
      <Readout label={tr("Punto latente")} value={`(${num(z[0], 2)}, ${num(z[1], 2)})`} />
      <Readout label={tr("log densidad del prior")} value={num(logP, 2)} />
      <Readout label={tr("log densidad agregada finita")} value={num(logQ, 2)} />
      <Readout label="log q(z) / p(z)" value={num(logQ - logP, 2)} emphasis />
    </>}
  >
    <Legend items={[
      { label: tr("Muestras de las 1000 posteriores"), color: 'var(--viz-2)', kind: 'dot' },
      { label: tr("Curvas de igual densidad del prior"), color: 'var(--ink-2)', kind: 'dash' },
      { label: tr("Punto consultado"), color: 'var(--ink)', kind: 'dot' },
    ]} />
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: '1rem', alignItems: 'center' }}>
      <div style={{ minWidth: 0 }}>
        <Plot x={[-6, 6]} y={[-6, 6]} equal height={360} onClick={(point) => setZ(limit(point))} ariaLabel={tr("Muestras de la posterior agregada y curvas del prior")}>
          {rings.map((ring, i) => <Curve key={i} points={ring} color="var(--ink-2)" width={1.3} dashed />)}
          {cloud.map((point, i) => <PointMark key={i} at={point} r={1.8} color="var(--viz-2)" />)}
          <Draggable value={z} onChange={setZ} constrain={limit} color="var(--ink)" r={6} name={tr("punto latente")} />
        </Plot>
      </div>
      <div style={{ textAlign: 'center', minWidth: 0 }}>
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.3rem' }}>{""}{tr("Probabilidades Bernoulli por píxel")}{""}</div>
        <svg viewBox="0 0 28 28" role="img" aria-label={tr("Imagen producida por el decoder")} style={{ display: 'block', width: 'min(70%, 220px)', aspectRatio: '1', margin: '0 auto', background: 'var(--viz-surface)', border: '1px solid var(--ink-3)', imageRendering: 'pixelated' }}>
          {pixels.map((p, i) => <rect key={i} x={i % 28} y={Math.floor(i / 28)} width="1" height="1" fill="var(--ink)" fillOpacity={Math.round(p * 255) / 255} />)}
        </svg>
      </div>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {"\n      "}{tr("Es el VAE 2D de la lección anterior, entrenado 15 épocas con 6000 imágenes de MNIST binarizadas a partir de 128. La nube dibuja una muestra reproducible de cada una de 1000 posteriores de entrenamiento; la densidad se evalúa como su mezcla gaussiana completa, no como densidad de las medias. Los círculos de radio 1 y 2 son curvas del prior N(0, I).")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      {"\n      "}{tr("Un cociente q/p pequeño señala menor densidad agregada relativa, pero la ausencia de puntos en una nube finita no demuestra un hueco ni implica que la imagen sea defectuosa. El decoder muestra probabilidades, no muestras Bernoulli; tanto el prior como estas gaussianas tienen densidad positiva en todo el plano.")}{"\n    "}</p>
  </Widget>;
}
