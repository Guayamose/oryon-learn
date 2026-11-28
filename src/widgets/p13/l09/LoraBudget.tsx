import { useState } from 'react';
import { Widget, Plot, Curve, PointMark, Slider, Readout, Legend, num } from '@/widgets/kit';

/** Contabilidad hipotética de matrices cuadradas; no es una medición de GPU. */
export default function LoraBudget({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [rank, setRank] = useState(8);
  const [matrices, setMatrices] = useState(100);
  const width = 1024;
  const base = 450_000_000 * 2;
  const trainable = matrices * rank * (width + width);
  const adapterBytes = trainable * (2 + 2 + 8);
  const fraction = (r: number) => 100 * r * (width + width) / (width * width);
  const format = new Intl.NumberFormat(en ? 'en-US' : 'es-ES');
  return <Widget hint={en ? 'Change rank and matrix count; compare the hypothetical cost with the frozen base.' : 'Cambia el rango y el número de matrices; compara el coste hipotético con la base congelada.'}
    onReset={() => { setRank(8); setMatrices(100); }}
    controls={<><Slider label={en ? 'LoRA rank' : 'Rango LoRA'} value={rank} min={1} max={64} step={1} onChange={setRank} />
      <Slider label={en ? 'Adapted matrices' : 'Matrices adaptadas'} value={matrices} min={1} max={100} step={1} onChange={setMatrices} /></>}
    readouts={<><Readout label={en ? 'Adapter parameters' : 'Parámetros adaptadores'} value={format.format(trainable)} />
      <Readout label={en ? 'Fraction of dense matrix' : 'Fracción de matriz densa'} value={`${num(fraction(rank), 2)} %`} />
      <Readout label={en ? 'Weights, gradients and moments' : 'Pesos, gradientes y momentos'} value={`${num(adapterBytes / 1e6, 2)} MB`} />
      <Readout label={en ? 'Base and adapters' : 'Base y adaptadores'} value={`${num((base + adapterBytes) / 2 ** 30, 3)} GiB`} /></>}>
    <Legend items={[{ label: en ? 'Adapter size relative to a dense matrix' : 'Tamaño del adaptador frente a una matriz densa', color: 'var(--viz-1)', kind: 'line' }]} />
    <Plot x={[1, 64]} y={[0, 13]} equal={false} height={230} xLabel={en ? 'rank' : 'rango'} yLabel={en ? 'percentage' : 'porcentaje'} ariaLabel={en ? 'LoRA parameters versus a 1024 by 1024 dense matrix' : 'Parámetros de LoRA frente a los de una matriz densa de 1024 por 1024'}>
      <Curve points={Array.from({ length: 64 }, (_, i) => [i + 1, fraction(i + 1)] as [number, number])} color="var(--viz-1)" width={2.5} />
      <PointMark at={[rank, fraction(rank)]} color="var(--viz-2)" r={5} />
    </Plot>
  </Widget>;
}
