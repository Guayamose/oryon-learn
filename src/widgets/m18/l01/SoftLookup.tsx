import { useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Plot, Draggable, PointMark, Slider, Readout, BarChart, fmt, type Vec2 } from '@/widgets/kit';

const keys: Vec2[] = [[-1.5, -1], [-1, 1.2], [0.2, 0.4], [1.2, 1.3], [1.5, -1]];
const values = [-2, 1, 0, 2, -1];

/** Diccionario suave: consulta, pesos y sensibilidad de la mezcla. */
export default function SoftLookup({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [q, setQ] = useState<Vec2>([0.8, 0.6]);
  const [tau, setTau] = useState(1);
  const scores = keys.map(k => (k[0] * q[0] + k[1] * q[1]) / tau);
  const top = Math.max(...scores);
  const e = scores.map(s => Math.exp(s - top));
  const w = e.map(x => x / e.reduce((a, b) => a + b, 0));
  const y = w.reduce((s, p, i) => s + p * values[i], 0);
  const winner = scores.indexOf(top);
  const grad = [0, 1].map(j => w.reduce((s, p, i) => s + p * (values[i] - y) * keys[i][j] / tau, 0));
  return <Widget
    hint={en ? 'Drag the query and change the temperature. Compare the value and its sensitivity.' : 'Arrastra la consulta y cambia la temperatura. Compara el valor y su sensibilidad.'}
    onReset={() => {setQ([0.8, 0.6]); setTau(1);}}
    controls={<Slider label={en ? 'Temperature τ' : 'Temperatura τ'} value={tau} min={0.1} max={5} step={0.1} onChange={setTau} />}
    readouts={<>
      <Readout label={en ? 'Weighted value' : 'Valor mezclado'} value={fmt(y, 3)} emphasis />
      <Readout label={en ? 'Hard argmax (first maximum)' : 'Argmax duro (primer máximo)'} value={String(values[winner])} />
      <Readout label={en ? 'Gradient norm with respect to q' : 'Norma del gradiente respecto a q'} value={fmt(Math.hypot(...grad), 3)} />
    </>}>
    <Plot x={[-2, 2]} y={[-2, 2]} ariaLabel={en ? 'Query and five keys in the plane' : 'Consulta y cinco claves en el plano'}>
      {keys.map((k, i) => <PointMark key={i} at={k} r={4 + 8 * w[i]} color="var(--viz-1)" label={`k_${i + 1}`} />)}
      <Draggable value={q} onChange={setQ} color="var(--viz-5)" label="q" name={en ? 'query' : 'consulta'} />
    </Plot>
    <BarChart data={w.map((p, i) => ({label: `v=${values[i]}`, value: p}))} />
  </Widget>;
}
