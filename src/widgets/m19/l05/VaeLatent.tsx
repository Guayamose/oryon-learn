import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Draggable, Legend, Plot, PointMark, Readout, Segmented, Select, Slider, Widget, num, r2, rng, useNarrow, usePlot, type Vec2 } from '@/widgets/kit';
import vae from './vae-latent-data.json';
import ae from '../l04/latent-data.json';

type Model = 'vae' | 'ae';
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-5)', 'var(--viz-6)', 'var(--viz-7)', 'var(--viz-8)', 'var(--ink-2)', 'var(--ink)'];
const RINGS = [1, 2].map((r) => Array.from({ length: 101 }, (_, i) => [r * Math.cos(2 * Math.PI * i / 100), r * Math.sin(2 * Math.PI * i / 100)] as Vec2));

/** Elipses de una desviación por eje para gaussianas diagonales, en coordenadas del Plot. */
function Ellipses({ indices }: { indices: number[] }) {
  const { sx, sy } = usePlot();
  return <g>{indices.map((i) => {
    const [x, y] = vae.points[i];
    const [sx0, sy0] = vae.std[i];
    return <ellipse key={i} cx={r2(sx(x))} cy={r2(sy(y))}
      rx={r2(Math.abs(sx(x + sx0) - sx(x)))} ry={r2(Math.abs(sy(y + sy0) - sy(y)))}
      fill="none" stroke={COLORS[vae.labels[i]]} strokeWidth="0.75" opacity="0.28" />;
  })}</g>;
}

function decode(z: Vec2, model: Model): number[] {
  const data = model === 'vae' ? vae : ae;
  const hidden = data.decoder_w1.map((row, i) => Math.max(0, row[0] * z[0] + row[1] * z[1] + data.decoder_b1[i]));
  return data.decoder_w2.map((row, i) => {
    let value = data.decoder_b2[i];
    for (let j = 0; j < hidden.length; j++) value += row[j] * hidden[j];
    return 1 / (1 + Math.exp(-value));
  });
}

/** Compara un VAE entrenado y el AE de la lección anterior sin asumir un sistema de coordenadas común. */
export default function VaeLatentExplorer({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [model, setModel] = useState<Model>('vae');
  const [example, setExample] = useState(0);
  const [z, setZ] = useState<Vec2>(vae.points[0] as Vec2);
  const [digit, setDigit] = useState('todas');
  const [ellipseCount, setEllipseCount] = useState(100);
  const [sampleSeed, setSampleSeed] = useState(75);
  const narrow = useNarrow();
  const data = model === 'vae' ? vae : ae;
  const domain: [number, number] = model === 'vae' ? [-6.5, 6.5] : [-3, 17];
  const coordinates = (p: number[]) => [p[0], p[1]] as Vec2;
  const constrain = (p: Vec2): Vec2 => [Math.max(domain[0], Math.min(domain[1], p[0])), Math.max(domain[0], Math.min(domain[1], p[1]))];
  const filtered = useMemo(() => data.points.map((_, i) => i).filter((i) => digit === 'todas' || data.labels[i] === Number(digit)), [model, digit]);
  const pointMarks = useMemo(() => filtered.map((i) => <PointMark key={i} at={[data.points[i][0], data.points[i][1]]} r={2} color={COLORS[data.labels[i]]} />), [model, filtered]);
  const posteriorEllipses = useMemo(() => model === 'vae' ? <Ellipses indices={filtered.slice(0, ellipseCount)} /> : null, [model, filtered, ellipseCount]);
  const nearest = useMemo(() => {
    let index = filtered[0];
    let distance = Infinity;
    for (const i of filtered) {
      const p = data.points[i];
      const d = Math.hypot(p[0] - z[0], p[1] - z[1]);
      if (d < distance) { distance = d; index = i; }
    }
    return { index, distance };
  }, [model, digit, z]);
  const pixels = useMemo(() => decode(z, model), [z, model]);
  const changeModel = (value: Model) => {
    setModel(value);
    setDigit('todas');
    setZ(coordinates((value === 'vae' ? vae : ae).points[example]));
  };
  const nextExample = () => {
    const next = (example + 1) % data.points.length;
    setExample(next);
    setDigit('todas');
    setZ(coordinates(data.points[next]));
  };
  const samplePrior = () => {
    const random = rng(sampleSeed);
    setSampleSeed((n) => n + 1);
    setZ([random.normal(), random.normal()]);
  };
  return <Widget locale={locale}
    layout="bottom"
    hint={tr("Elige VAE o AE y mueve el punto. En el VAE compara las elipses de las posteriores con las curvas del prior y prueba una muestra del prior.")}
    onReset={() => { setModel('vae'); setExample(0); setZ(coordinates(vae.points[0])); setDigit('todas'); setEllipseCount(100); setSampleSeed(75); }}
    controls={<>
      <Segmented label={tr("Modelo")} value={model} onChange={changeModel} options={[
        { value: 'vae', label: 'VAE' }, { value: 'ae', label: tr("AE de la lección anterior") },
      ]} />
      <Select label={tr("Clases visibles")} value={digit} onChange={setDigit} options={[
        { value: 'todas', label: tr("Todas") }, ...Array.from({ length: 10 }, (_, i) => ({ value: String(i), label: `${en ? "Digit " : "Dígito "}${i}` })),
      ]} />
      {model === 'vae' && <Slider label={tr("Máximo de elipses posteriores")} value={ellipseCount} min={0} max={1000} step={25} onChange={setEllipseCount} />}
      <Button onClick={nextExample}>{""}{tr("Siguiente ejemplo emparejado")}{""}</Button>
      {model === 'vae' && <Button onClick={samplePrior}>{""}{tr("Muestra del prior")}{""}</Button>}
    </>}
    readouts={<>
      <Readout label={tr("Coordenadas del punto")} value={`(${num(z[0], 2)}, ${num(z[1], 2)})`} />
      <Readout label={model === 'vae' ? tr("Distancia a la media visible más cercana") : tr("Distancia al código visible más cercano")} value={num(nearest.distance, 3)} />
      <Readout label={model === 'vae' ? tr("Clase de esa media") : tr("Clase de ese código")} value={String(data.labels[nearest.index])} />
      {model === 'vae' && <Readout label={tr("Desviaciones de esa posterior")} value={`(${num(vae.std[nearest.index][0], 2)}, ${num(vae.std[nearest.index][1], 2)})`} />}
    </>}
  >
    <Legend items={COLORS.map((color, i) => ({ label: String(i), color, kind: 'dot' as const }))} />
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '1rem', alignItems: 'center' }}>
      <div style={{ minWidth: 0 }}>
        <Plot x={domain} y={domain} equal height={360} onClick={(p) => setZ(constrain(p))} onHover={(p) => { if (p) setZ(constrain(p)); }} ariaLabel={tr("Códigos latentes, posteriores y punto explorado")}>
          {model === 'vae' && RINGS.map((ring, i) => <Curve key={`prior-${i}`} points={ring} color="var(--ink-2)" width={1.2} dashed opacity={0.8} />)}
          {posteriorEllipses}
          {pointMarks}
          <Draggable value={z} onChange={(p) => setZ(constrain(p))} constrain={constrain} color="var(--ink)" r={6} name={tr("punto latente")} />
        </Plot>
      </div>
      <div style={{ minWidth: 0, textAlign: 'center' }}>
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.3rem' }}>
          {model === 'vae' ? tr("Probabilidades Bernoulli por píxel") : tr("Reconstrucción del AE")}
        </div>
        <svg viewBox="0 0 28 28" role="img" aria-label={tr("Imagen producida por el decodificador")} style={{ display: 'block', margin: '0 auto', width: 'min(70%, 220px)', aspectRatio: '1', background: 'var(--viz-surface)', border: '1px solid var(--ink-3)', imageRendering: 'pixelated' }}>
          {pixels.map((value, i) => <rect key={i} x={i % 28} y={Math.floor(i / 28)} width="1" height="1" fill="var(--ink)" fillOpacity={Math.round(value * 255) / 255} />)}
        </svg>
      </div>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {"\n      "}{tr("Cada punto es la media posterior del VAE o el código determinista del AE; los colores indican etiquetas conocidas, no usadas para entrenar. Se muestran los mismos 1000 ejemplos de MNIST de sus 6000 imágenes de entrenamiento. Las elipses del VAE tienen una desviación típica por eje y los círculos discontinuos de radios 1 y 2 son curvas de igual densidad del prior normal estándar.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      {"\n      "}{tr("El VAE se entrenó con imágenes binarizadas mediante el umbral 128 y verosimilitud Bernoulli; el AE anterior usa intensidades en gris y error cuadrático. Sus coordenadas, escalas y objetivos no son comparables directamente. El prior del VAE tiene densidad positiva en todo el plano: eso no garantiza muestras convincentes ni ausencia de regiones mal aprendidas. La distancia se mide solo a los códigos visibles.")}{"\n    "}</p>
  </Widget>;
}
