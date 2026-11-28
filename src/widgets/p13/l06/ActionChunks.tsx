import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Slider, Readout, Legend, num } from '@/widgets/kit';

/** Modelo didáctico explícito: cada fragmento pronostica una consigna constante y un error sinusoidal. */
export default function ActionChunks({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [k, setK] = useState(8);
  const [m, setM] = useState(0.15);
  const [t, setT] = useState(29);
  const target = (s: number) => s < 25 ? 0 : 1;
  const pred = (s: number, u: number) => target(s) + 0.2 * Math.sin(0.8 * s + 0.3 * (u - s));
  const values = useMemo(() => Array.from({ length: 50 }, (_, u) => {
    const starts = Array.from({ length: Math.min(k, u + 1) }, (_, i) => Math.max(0, u - k + 1) + i);
    const weights = starts.map((_, i) => Math.exp(-m * i));
    return starts.reduce((a, s, i) => a + weights[i] * pred(s, u), 0) / weights.reduce((a, b) => a + b, 0);
  }), [k, m]);
  const starts = Array.from({ length: Math.min(k, t + 1) }, (_, i) => Math.max(0, t - k + 1) + i);
  return <Widget layout="bottom" hint={en ? 'Move the instant around the jump at 25; compare short and long chunks.' : 'Mueve el instante alrededor del salto en 25; compara fragmentos cortos y largos.'} onReset={() => { setK(8); setM(0.15); setT(29); }}
    controls={<><Slider label={en ? 'Chunk length' : 'Longitud del fragmento'} value={k} min={1} max={12} step={1} onChange={setK} /><Slider label={en ? 'Exponential weight m' : 'Peso exponencial m'} value={m} min={0} max={0.5} step={0.05} onChange={setM} /><Slider label={en ? 'Instant' : 'Instante'} value={t} min={0} max={49} step={1} onChange={setT} /></>}
    readouts={<><Readout label={en ? 'Available predictions' : 'Predicciones disponibles'} value={String(starts.length)} /><Readout label={en ? 'Ensembled action' : 'Acción ensamblada'} value={num(values[t], 3)} /><Readout label={en ? 'Current setpoint' : 'Consigna actual'} value={String(target(t))} /></>}>
    <Legend items={[{ label: en ? 'Setpoint' : 'Consigna', color: 'var(--ink-2)', kind: 'line' }, { label: en ? 'Ensembled action' : 'Acción ensamblada', color: 'var(--viz-1)', kind: 'line' }, { label: en ? 'Active chunks' : 'Fragmentos activos', color: 'var(--viz-2)', kind: 'line' }]} />
    <Plot x={[0, 50]} y={[-0.35, 1.35]} equal={false} height={260} xLabel={en ? 'step' : 'paso'} yLabel={en ? 'action' : 'acción'} ariaLabel={en ? 'Overlapping chunks and ensembled action' : 'Fragmentos solapados y acción ensamblada'}>
      <Curve points={Array.from({ length: 50 }, (_, u) => [u, target(u)] as [number, number])} color="var(--ink-2)" dashed />
      <Curve points={values.map((v, u) => [u, v] as [number, number])} color="var(--viz-1)" width={2.5} />
      {starts.map(s => <Curve key={s} points={Array.from({ length: Math.min(k, 50 - s) }, (_, i) => [s + i, pred(s, s + i)] as [number, number])} color="var(--viz-2)" opacity={1} width={1.5} />)}
      <PointMark at={[t, values[t]]} color="var(--viz-1)" r={5} />
    </Plot>
  </Widget>;
}
