import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { LineChart, Plot, PointMark, Segment, Segmented, Slider, Widget, num, type Series, type Vec2 } from '@/widgets/kit';
import data from './bottleneck-data.json';

type Method = 'pca' | 'ae' | 'analytic';
type Point3 = [number, number, number];

/** Proyección ortográfica del mismo sistema 3D, aplicada a datos y reconstrucciones. */
function project(point: number[], degrees: number): Vec2 {
  const [x, y, z] = point as Point3;
  const angle = degrees * Math.PI / 180;
  const horizontal = Math.cos(angle) * x - Math.sin(angle) * z;
  const depth = Math.sin(angle) * x + Math.cos(angle) * z;
  const elevation = Math.PI / 8;
  return [horizontal, Math.cos(elevation) * y - Math.sin(elevation) * depth];
}

export default function BottleneckComparison({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [dim, setDim] = useState(2);
  const [method, setMethod] = useState<Method>('ae');
  const [angle, setAngle] = useState(25);
  const result = data.results[dim - 1];
  const maxError = Math.max(...data.results.flatMap((r) => [r.pcaMse, r.aeMse, r.analyticMse])) * 1.15;
  const originals = data.points.map((p) => project(p, angle));
  const reconstructed = result[method].map((p) => project(p, angle));
  const series: Series[] = [
    { name: 'PCA', color: 'var(--viz-2)', points: data.results.map((r) => [r.dimension, r.pcaMse]) },
    { name: 'Autoencoder MLP', color: 'var(--viz-5)', points: data.results.map((r) => [r.dimension, r.aeMse]) },
    { name: en ? 'Analytic autoencoder' : 'Autoencoder analítico', color: 'var(--viz-3)', points: data.results.map((r) => [r.dimension, r.analyticMse]) },
  ];
  const color = method === 'pca' ? 'var(--viz-2)' : method === 'ae' ? 'var(--viz-5)' : 'var(--viz-3)';
  const methodLabel = method === 'pca' ? 'PCA' : method === 'ae' ? 'autoencoder MLP' : en ? 'analytic autoencoder' : 'autoencoder analítico';
  return (
    <Widget locale={locale}
      hint={tr("Cambia la dimensión y la reconstrucción superpuesta. Gira la vista para distinguir desplazamientos ocultos por la proyección.")}
      onReset={() => { setDim(2); setMethod('ae'); setAngle(25); }}
      controls={<>
        <Slider label={tr("Dimensión del latente")} value={dim} min={1} max={3} step={1} onChange={setDim} />
        <Segmented label={tr("Reconstrucción")} value={method} onChange={setMethod} options={[
          { value: 'pca', label: 'PCA' }, { value: 'ae', label: 'MLP' }, { value: 'analytic', label: tr("Analítico") },
        ]} />
        <Slider label={tr("Giro de la vista")} value={angle} min={-180} max={180} step={1} onChange={setAngle} format={(v) => `${v}°`} />
      </>}
      readouts={<div style={{ display: 'grid', gap: '0.5rem', fontSize: 'var(--text-sm)', minWidth: 0 }}>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("PCA: error en test")}{""}</span><br /><strong>{num(result.pcaMse, 4)}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Autoencoder MLP: error en test")}{""}</span><br /><strong>{num(result.aeMse, 4)}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Autoencoder analítico: error en test")}{""}</span><br /><strong>{num(result.analyticMse, 4)}</strong></div>
      </div>}
    >
      <div style={{ padding: '0.25rem', minWidth: 0 }}>
        <p style={{ margin: '0 0 0.45rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Los puntos grises son datos de test; las reconstrucciones superpuestas usan el mismo giro y escala. Cada segmento une un punto con su reconstrucción.")}{"\n        "}</p>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
          {en ? '● Filled circle: test data. ○ Hollow circle: reconstruction, ' : '● Círculo lleno: dato de test. ○ Círculo hueco: reconstrucción, '}{methodLabel}.
        </p>
        <div style={{ width: '100%', maxWidth: 360, margin: '0 auto' }}>
          <Plot x={[-3.5, 3.5]} y={[-3.5, 3.5]} equal height={320} ariaLabel={tr("Proyección del rollo suizo y sus reconstrucciones")}>
            {originals.map((p, i) => <Segment key={`line-${i}`} from={p} to={reconstructed[i]} color="var(--ink-3)" width={0.8} opacity={0.45} />)}
            {originals.map((p, i) => <PointMark key={`point-${i}`} at={p} color="var(--ink-2)" r={2.4} />)}
            {reconstructed.map((p, i) => <PointMark key={`rec-${i}`} at={p} color={color} r={4} hollow />)}
          </Plot>
        </div>
        <div style={{ fontSize: 'var(--text-sm)', fontWeight: 650, color: 'var(--ink)', margin: '0.6rem 0 0' }}>{""}{tr("Error cuadrático medio por coordenada en test")}{""}</div>
        {series.map((item) => <div key={item.name}>
          <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, marginTop: '0.5rem' }}>{item.name}</div>
          <LineChart series={[item]} x={{ label: tr("Dimensión latente"), domain: [1, 3], ticks: 3 }} y={{ label: tr("Error medio"), domain: [0, maxError] }} height={180} marker={dim} endDots={false} />
        </div>)}
        <p style={{ margin: '0.25rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
          {"\n          "}{tr("Rollo suizo sin ruido con semilla")}{" "}{data.seed}: {data.trainCount} {" "}{tr("puntos de entrenamiento y")}{" "}{data.testCount} {" "}{tr("de test, centrado y escalado con estadísticas de entrenamiento. PCA se ajusta con esos datos. Cada MLP se entrena")}{" "}{data.steps} {" "}{tr("pasos de Adam, con lotes de")}{" "}{data.batchSize}{""}{tr("; la comparación es una ejecución corta, no una garantía sobre arquitecturas o semillas. La referencia analítica conoce la parametrización: codifica el radio y, con dimensión 2, también la altura; el decodificador reconstruye la espiral con seno y coseno. Con dimensión 1 fija la altura media, y con dimensión 3 usa la identidad. Se dibujan")}{" "}{data.plottedCount} {" "}{tr("puntos de test; el error usa los")}{" "}{data.testCount}{""}{tr(". Los segmentos unen las tres dimensiones enteras medidas.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
