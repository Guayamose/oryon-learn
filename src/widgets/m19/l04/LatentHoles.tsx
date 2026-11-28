import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Plot, PointMark, Draggable, Select, Readout, Legend, useNarrow, num, type Vec2 } from '@/widgets/kit';
import data from './latent-data.json';

const colors = [
  'var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-5)',
  'var(--viz-6)', 'var(--viz-7)', 'var(--viz-8)', 'var(--ink-2)', 'var(--ink)',
];
const points = data.points.map((p) => [p[0], p[1]] as Vec2);
const xmin = Math.min(...points.map((p) => p[0]));
const xmax = Math.max(...points.map((p) => p[0]));
const ymin = Math.min(...points.map((p) => p[1]));
const ymax = Math.max(...points.map((p) => p[1]));
const px = (xmax - xmin) * 0.16;
const py = (ymax - ymin) * 0.16;
const XD: [number, number] = [xmin - px, xmax + px];
const YD: [number, number] = [ymin - py, ymax + py];
const INITIAL: Vec2 = points[0];

/** Evalúa el decodificador real exportado por la ejecución corta de MNIST. */
function decode(z: Vec2) {
  const hidden = data.decoder_w1.map((row, i) => Math.max(0, row[0] * z[0] + row[1] * z[1] + data.decoder_b1[i]));
  return data.decoder_w2.map((row, i) => {
    let logit = data.decoder_b2[i];
    for (let j = 0; j < hidden.length; j++) logit += row[j] * hidden[j];
    return 1 / (1 + Math.exp(-logit));
  });
}

/** Permite explorar un latente 2D sin prior y observar su reconstrucción. */
export default function LatentHoles({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [z, setZ] = useState<Vec2>(INITIAL);
  const [digit, setDigit] = useState('todas');
  const narrow = useNarrow();
  const pixels = useMemo(() => decode(z), [z]);
  const pointMarks = useMemo(() => points.map((p, i) => (digit === 'todas' || Number(digit) === data.labels[i]) &&
    <PointMark key={i} at={p} r={2} color={colors[data.labels[i]]} />), [digit]);
  const nearest = useMemo(() => {
    let best = 0;
    let distance = Infinity;
    points.forEach((p, i) => {
      if (digit !== 'todas' && Number(digit) !== data.labels[i]) return;
      const d = Math.hypot(z[0] - p[0], z[1] - p[1]);
      if (d < distance) { distance = d; best = i; }
    });
    return { distance, digit: data.labels[best] };
  }, [z, digit]);
  const position = (p: Vec2) => [Math.max(XD[0], Math.min(XD[1], p[0])), Math.max(YD[0], Math.min(YD[1], p[1]))] as Vec2;
  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Mueve el cursor por el plano o arrastra el punto. Explora regiones con muchos códigos y otras alejadas de ellos.")}
      onReset={() => { setZ(INITIAL); setDigit('todas'); }}
      controls={<Select label={tr("Códigos visibles")} value={digit} onChange={setDigit} options={[
        { value: 'todas', label: tr("Todas las clases") },
        ...Array.from({ length: 10 }, (_, i) => ({ value: String(i), label: `${en ? "Digit " : "Dígito "}${i}` })),
      ]} />}
      readouts={
        <>
          <Readout label={tr("Coordenadas latentes")} value={`(${num(z[0], 2)}, ${num(z[1], 2)})`} />
          <Readout label={tr("Distancia al código mostrado más cercano")} value={num(nearest.distance, 2)} />
          <Readout label={tr("Etiqueta de ese código")} value={String(nearest.digit)} />
        </>
      }
    >
      <Legend items={colors.map((color, i) => ({ label: String(i), color, kind: 'dot' as const }))} />
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: '1rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={XD} y={YD} equal={false} height={300} xLabel="z₁" yLabel="z₂" onClick={(p) => setZ(position(p))} onHover={(p) => { if (p) setZ(position(p)); }} ariaLabel={tr("Códigos de entrenamiento y punto latente explorado")}>
            {pointMarks}
            <Draggable value={z} onChange={(p) => setZ(position(p))} constrain={position} color="var(--ink)" r={6} name={tr("punto latente")} />
          </Plot>
        </div>
        <div style={{ minWidth: 0, textAlign: 'center' }}>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.3rem' }}>{""}{tr("Decodificación de la posición actual")}{""}</div>
          <svg viewBox="0 0 28 28" role="img" aria-label={tr("Imagen reconstruida por el decodificador")} style={{ display: 'block', margin: '0 auto', width: 'min(70%, 220px)', aspectRatio: '1', background: 'var(--viz-surface)', border: '1px solid var(--ink-3)', imageRendering: 'pixelated' }}>
            {pixels.map((value, i) => <rect key={i} x={i % 28} y={Math.floor(i / 28)} width="1" height="1" fill="var(--ink)" fillOpacity={Math.round(value * 255) / 255} />)}
          </svg>
        </div>
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
        {"\n        "}{tr("Puntos y pesos proceden de una ejecución corta de un autoencoder con cuello de botella 2D sobre MNIST. Se muestran 1000 códigos de los 6000 ejemplos de entrenamiento, no toda la distribución. La imagen se muestra con 256 niveles de intensidad. La distancia es a esos códigos, no una medida de calidad de la imagen ni una prueba de que un punto sea imposible.")}{"\n      "}</p>
    </Widget>
  );
}
