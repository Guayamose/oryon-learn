import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Slider, Readout, Legend, rng, num } from '@/widgets/kit';

/** Posterior exacto de dos secuencias deterministas bajo ruido gaussiano. */
export default function DenoiseMixture({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [signal, setSignal] = useState(0.24);
  const [seed, setSeed] = useState(2);
  const data = useMemo(() => {
    const r = rng(seed);
    const mode = r.uniform() < 0.5 ? -1 : 1;
    const f = Array.from({ length: 16 }, (_, i) => Math.sin(Math.PI * i / 15));
    const noise = f.map(() => r.normal());
    const x = f.map((v, i) => Math.sqrt(signal) * mode * v + Math.sqrt(1 - signal) * noise[i]);
    const dot = x.reduce((s, v, i) => s + v * f[i], 0);
    const meanSign = Math.tanh(Math.sqrt(signal) * dot / (1 - signal));
    return { x, estimate: f.map(v => meanSign * v), mode, probability: (meanSign + 1) / 2 };
  }, [seed, signal]);
  return <Widget layout="bottom" hint={en ? 'Change the seed and signal fraction; observe how ambiguity is resolved.' : 'Cambia la semilla y la fracción de señal; observa cómo se resuelve la ambigüedad.'} onReset={() => { setSignal(0.24); setSeed(2); }}
    controls={<><Slider label={en ? 'Signal fraction' : 'Fracción de señal'} value={signal} min={0.02} max={0.98} step={0.02} onChange={setSignal} /><Slider label={en ? 'Seed' : 'Semilla'} value={seed} min={1} max={12} step={1} onChange={setSeed} /></>}
    readouts={<><Readout label={en ? 'Posterior probability of upper mode' : 'Probabilidad posterior del modo superior'} value={num(data.probability, 3)} /><Readout label={en ? 'Generated mode' : 'Modo generado'} value={data.mode > 0 ? (en ? 'upper' : 'superior') : (en ? 'lower' : 'inferior')} /></>}>
    <Legend items={[{ label: en ? 'Noisy sequence' : 'Secuencia ruidosa', color: 'var(--ink-2)', kind: 'line' }, { label: en ? 'Exact posterior mean' : 'Media posterior exacta', color: 'var(--viz-1)', kind: 'line' }]} />
    <Plot x={[0, 15]} y={[-3.5, 3.5]} equal={false} height={240} yLabel={en ? 'action' : 'acción'} ariaLabel={en ? 'A noisy sequence and its posterior mean at each future step' : 'Una secuencia ruidosa y su media posterior en cada paso futuro'}>
      <Curve points={data.x.map((v, i) => [i, v] as [number, number])} color="var(--ink-2)" width={1.5} />
      <Curve points={data.estimate.map((v, i) => [i, v] as [number, number])} color="var(--viz-1)" width={2.5} />
    </Plot>
  </Widget>;
}
