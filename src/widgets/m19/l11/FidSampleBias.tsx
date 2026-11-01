import { useState } from 'react';
import { Curve, PointMark, Plot, Readout, Segmented, Slider, Widget, num, usePlot, type Vec2 } from '@/widgets/kit';
import data from './fid-bias-data.json';

type Metric = 'fid' | 'kid';
const dimensions = [2, 8, 16, 32];
const sizes = [32, 64, 128, 256];

function Whiskers({ rows, metric }: { rows: typeof data; metric: Metric }) {
  const { sx, sy } = usePlot();
  return <g stroke="var(--viz-2)" strokeWidth={1.5}>{rows.map((r) => <g key={r.n}>
    <line x1={sx(r.n)} x2={sx(r.n)} y1={sy(r[metric].lo)} y2={sy(r[metric].hi)} />
    <line x1={sx(r.n) - 4} x2={sx(r.n) + 4} y1={sy(r[metric].lo)} y2={sy(r[metric].lo)} />
    <line x1={sx(r.n) - 4} x2={sx(r.n) + 4} y1={sy(r[metric].hi)} y2={sy(r[metric].hi)} />
  </g>)}</g>;
}

export default function FidSampleBias() {
  const [dimension, setDimension] = useState(8);
  const [index, setIndex] = useState(1);
  const [metric, setMetric] = useState<Metric>('fid');
  const rows = data.filter((row) => row.dimension === dimension);
  const selected = rows[index][metric];
  const values = rows.flatMap((r) => [r[metric].lo, r[metric].hi]);
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const padding = Math.max(0.001, (max - min) * 0.17);
  const points = rows.map((r) => [r.n, r[metric].mean] as Vec2);
  return <Widget layout="bottom" hint="Cambia la dimensión y la cantidad de muestras; después compara FID y MMD²." onReset={() => { setDimension(8); setIndex(1); setMetric('fid'); }}
    controls={<>
      <Segmented label="Estadístico" value={metric} onChange={(v: Metric) => setMetric(v)} options={[{ value: 'fid', label: 'FID' }, { value: 'kid', label: 'MMD² polinómico' }]} />
      <Segmented label="Dimensión" value={String(dimension)} onChange={(v: string) => setDimension(Number(v))} options={dimensions.map((d) => ({ value: String(d), label: String(d) }))} />
      <Slider label="Muestras por conjunto" value={index} min={0} max={3} step={1} onChange={setIndex} format={(v) => String(sizes[v])} />
    </>}
    readouts={<>
      <Readout label="Media de 64 repeticiones" value={num(selected.mean, 4)} emphasis />
      <Readout label="Intervalo bootstrap de la media" value={`${num(selected.lo, 4)} a ${num(selected.hi, 4)}`} />
      <Readout label="Valor poblacional" value="0" />
    </>}>
    <Plot x={[20, 270]} y={[min - padding, max + padding]} equal={false} height={230} margin={{ left: 58, right: 18, top: 12, bottom: 25 }} xStep={64} grid="major" ariaLabel="Medias del estimador y sus intervalos bootstrap por tamaño de muestra">
      <Curve points={[[32, 0], [256, 0]]} color="var(--ink-3)" width={1} />
      <Whiskers rows={rows} metric={metric} />
      <Curve points={points} color="var(--viz-2)" width={2} />
      {points.map((p, i) => <PointMark key={i} at={p} color={i === index ? 'var(--viz-1)' : 'var(--viz-2)'} r={i === index ? 5 : 3} />)}
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.3rem 0' }}>Eje horizontal, de izquierda a derecha: 32, 64, 128 y 256 muestras por conjunto. El punto resaltado corresponde al selector.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>Cada punto resume 64 pares independientes de muestras de N(0, I), con covarianza dividida por n − 1; el FID poblacional es 0. Las barras muestran percentiles 2,5 y 97,5 de 2000 remuestreos bootstrap de las 64 repeticiones: describen incertidumbre de la media simulada, no la dispersión de un único FID ni un intervalo insesgado del FID poblacional.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>La MMD² usa el núcleo (1 + x·y/d)³ y excluye diagonales intragrupo. Su esperanza es 0 en este experimento, pero una media finita o su intervalo pueden no contener 0; un estimador sin sesgo puede ser negativo. Son características gaussianas sintéticas, no imágenes ni una evaluación con Inception. Semilla NumPy: 191101.</p>
  </Widget>;
}
