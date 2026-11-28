import { useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Plot, PointMark, FunctionGraph, Slider, Toggle, Readout, Legend, fmt } from '@/widgets/kit';

const xs = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
const ys = xs.map((x, i) => Math.sin(2 * x) + [0.12, -0.08, 0.04, -0.1, 0.07, 0.09, -0.06, 0.03, -0.08][i]);
// Ajuste por mínimos cuadrados sobre las características x y x³. La muestra simétrica hace ambas ortogonales a la constante.
const s2 = xs.reduce((s, x) => s + x ** 2, 0), s4 = xs.reduce((s, x) => s + x ** 4, 0), s6 = xs.reduce((s, x) => s + x ** 6, 0);
const xy = xs.reduce((s, x, i) => s + x * ys[i], 0), x3y = xs.reduce((s, x, i) => s + x ** 3 * ys[i], 0);
const determinant = s2 * s6 - s4 * s4;
const w1 = (s6 * xy - s4 * x3y) / determinant, w3 = (s2 * x3y - s4 * xy) / determinant;
const phi = (x: number) => w1 * x + w3 * x ** 3;
function weights(x: number, h: number, projected: boolean) {
  const scores = xs.map(xi => -(projected ? (phi(x) - phi(xi)) ** 2 : (x - xi) ** 2) / (2 * h * h));
  const m = Math.max(...scores); const e = scores.map(s => Math.exp(s - m)); const z = e.reduce((a, b) => a + b, 0);
  return e.map(v => v / z);
}
/** Regresión kernel como mezcla de valores, con una proyección de características explícita. */
export default function KernelAttention({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [x, setX] = useState(0.4); const [h, setH] = useState(0.7); const [projected, setProjected] = useState(false);
  const w = weights(x, h, projected); const f = (z: number) => weights(z, h, projected).reduce((s, p, i) => s + p * ys[i], 0); const y = f(x);
  return <Widget
    hint={en ? 'Move the query and adjust the bandwidth. Enable projection to change the similarity geometry.' : 'Mueve la consulta y el ancho; activa la proyección para modificar la geometría de similitud.'}
    onReset={() => {setX(0.4); setH(0.7); setProjected(false);}}
    controls={<>
      <Slider label={en ? 'Query x' : 'Consulta x'} value={x} min={-2} max={2} step={0.05} onChange={setX} />
      <Slider label={en ? 'Bandwidth h' : 'Ancho h'} value={h} min={0.2} max={2} step={0.1} onChange={setH} />
      <Toggle label={en ? 'Feature projection' : 'Proyección de características'} checked={projected} onChange={setProjected} />
    </>}
    readouts={<Readout label={en ? 'Prediction' : 'Predicción'} value={fmt(y, 3)} emphasis />}>
    <Legend items={[
      { label: en ? 'data, point size represents weight' : 'datos, tamaño proporcional al peso', color: 'var(--viz-1)', kind: 'dot' },
      { label: en ? 'regression' : 'regresión', color: 'var(--viz-5)', kind: 'line' },
    ]} />
    <Plot x={[-2.2, 2.2]} y={[-1.5, 1.5]} equal={false} height={280} ariaLabel={en ? 'Kernel regression and point weights' : 'Regresión por kernel y pesos de los puntos'}>
      <FunctionGraph f={f} color="var(--viz-5)" />
      {xs.map((xi, i) => <PointMark key={i} at={[xi, ys[i]]} r={4 + 13 * w[i]} color="var(--viz-1)" />)}
      <PointMark at={[x, y]} r={6} color="var(--viz-5)" />
    </Plot>
  </Widget>;
}
