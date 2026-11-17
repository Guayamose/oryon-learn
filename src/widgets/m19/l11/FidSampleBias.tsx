import { useState } from 'react';
import { Curve, PointMark, Plot, Readout, Segmented, Slider, Widget, num, usePlot, type Vec2 } from '@/widgets/kit';
import data from './fid-bias-data.json';

type Metric = 'fid' | 'kid';
type Interval = 'media' | 'muestra';
const dimensions = [2, 8, 16, 32];
const sizes = [32, 64, 128, 256];

function valuesFor(row: typeof data[number], metric: Metric, interval: Interval) {
  const stat = row[metric];
  return interval === 'media'
    ? { point: stat.mean, lo: stat.lo, hi: stat.hi }
    : { point: stat.sample, lo: stat.sampleLo, hi: stat.sampleHi };
}

function Whiskers({ rows, metric, interval }: { rows: typeof data; metric: Metric; interval: Interval }) {
  const { sx, sy } = usePlot();
  return <g stroke="var(--viz-2)" strokeWidth={1.5}>{rows.map((r) => {
    const stat = valuesFor(r, metric, interval);
    return <g key={r.n}>
      <line x1={sx(r.n)} x2={sx(r.n)} y1={sy(stat.lo)} y2={sy(stat.hi)} />
      <line x1={sx(r.n) - 4} x2={sx(r.n) + 4} y1={sy(stat.lo)} y2={sy(stat.lo)} />
      <line x1={sx(r.n) - 4} x2={sx(r.n) + 4} y1={sy(stat.hi)} y2={sy(stat.hi)} />
    </g>;
  })}</g>;
}

export default function FidSampleBias() {
  const [dimension, setDimension] = useState(8);
  const [index, setIndex] = useState(1);
  const [metric, setMetric] = useState<Metric>('fid');
  const [interval, setInterval] = useState<Interval>('media');
  const rows = data.filter((row) => row.dimension === dimension);
  const selected = valuesFor(rows[index], metric, interval);
  const values = rows.flatMap((r) => { const v = valuesFor(r, metric, interval); return [v.lo, v.hi, v.point]; });
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const padding = Math.max(0.001, (max - min) * 0.17);
  const points = rows.map((r) => [r.n, valuesFor(r, metric, interval).point] as Vec2);
  return <Widget layout="bottom" hint="Cambia la dimensión y la cantidad de muestras; compara FID y MMD² y distingue los dos intervalos." onReset={() => { setDimension(8); setIndex(1); setMetric('fid'); setInterval('media'); }}
    controls={<>
      <Segmented label="Estadístico" value={metric} onChange={(v: Metric) => setMetric(v)} options={[{ value: 'fid', label: 'FID' }, { value: 'kid', label: 'MMD² polinómico' }]} />
      <Segmented label="Qué se remuestrea" value={interval} onChange={(v: Interval) => setInterval(v)} options={[{ value: 'media', label: '1024 repeticiones' }, { value: 'muestra', label: 'Una pareja de muestras' }]} />
      <Segmented label="Dimensión" value={String(dimension)} onChange={(v: string) => setDimension(Number(v))} options={dimensions.map((d) => ({ value: String(d), label: String(d) }))} />
      <Slider label="Muestras por conjunto" value={index} min={0} max={3} step={1} onChange={setIndex} format={(v) => String(sizes[v])} />
    </>}
    readouts={<>
      <Readout label={interval === 'media' ? 'Media de 1024 repeticiones' : 'Estimación de una pareja'} value={num(selected.point, 4)} emphasis />
      <Readout label={interval === 'media' ? 'Bootstrap de la media' : 'Bootstrap de observaciones'} value={`${num(selected.lo, 4)} a ${num(selected.hi, 4)}`} />
      <Readout label="Valor poblacional" value="0" />
    </>}>
    <Plot x={[20, 270]} y={[min - padding, max + padding]} equal={false} height={250} margin={{ left: 72, right: 18, top: 12, bottom: 38 }} xStep={32} yLabel={metric === 'fid' ? 'FID' : 'MMD²'} grid="major" ariaLabel="Estimaciones e intervalos bootstrap por tamaño de muestra">
      <Curve points={[[32, 0], [256, 0]]} color="var(--ink-3)" width={1} />
      <Whiskers rows={rows} metric={metric} interval={interval} />
      <Curve points={points} color="var(--viz-2)" width={2} />
      {points.map((p, i) => <PointMark key={i} at={p} color={i === index ? 'var(--viz-1)' : 'var(--viz-2)'} r={i === index ? 5 : 3} />)}
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.3rem 0' }}>Eje horizontal, de izquierda a derecha: 32, 64, 128 y 256 muestras por conjunto. El punto resaltado corresponde al selector.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>En el primer modo, cada punto es la media de 1024 pares independientes de muestras de N(0, I) y las barras son percentiles de 2000 remuestreos de esas 1024 mediciones. En el segundo, el punto es una pareja independiente adicional y las barras son percentiles de 200 remuestreos de observaciones dentro de esa pareja. Ambos usan niveles 2.5 y 97.5; no describen la misma incertidumbre y el bootstrap no elimina el sesgo del FID.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>El remuestreo de observaciones introduce duplicados y sus percentiles pueden ni siquiera contener la estimación original. En particular, con MMD² bajo la hipótesis de igualdad, este bootstrap ingenuo no garantiza cobertura correcta. Interprétalo como diagnóstico del remuestreo, no como garantía del valor poblacional.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>La MMD² usa el núcleo (1 + x·y/d)³ y excluye diagonales intragrupo. Su esperanza es 0 en este experimento, pero una media finita o su intervalo pueden no contener 0; un estimador sin sesgo puede ser negativo. Son características gaussianas sintéticas, no imágenes ni una evaluación con Inception. Semillas NumPy: 191101 para repeticiones y 191102 para las muestras individuales.</p>
  </Widget>;
}
