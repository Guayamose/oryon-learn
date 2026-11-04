import { useState } from 'react';
import { Readout, Slider, Widget, num, r2, useNarrow } from '@/widgets/kit';

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const scientific = (x: number) => x === 0 ? '0' : x < .0001 ? x.toExponential(2) : num(x, 4);
const HORIZON = 100;

export default function CellGradientHighway() {
  const [bias, setBias] = useState(1), [weight, setWeight] = useState(.9), [initial, setInitial] = useState(.1), [distance, setDistance] = useState(30);
  const narrow = useNarrow();
  const f = sigmoid(bias), f0 = sigmoid(0), f1 = sigmoid(1);
  let h = initial, sensitivity = 1;
  const curve = [1];
  for (let t = 1; t <= HORIZON; t++) {
    h = Math.tanh(weight * h);
    sensitivity *= weight * (1 - h * h);
    curve.push(Math.abs(sensitivity));
  }
  const series = [Array.from({ length: HORIZON + 1 }, (_, t) => f0 ** t),
    Array.from({ length: HORIZON + 1 }, (_, t) => f1 ** t),
    Array.from({ length: HORIZON + 1 }, (_, t) => f ** t), curve];
  const colors = ['var(--viz-3)', 'var(--viz-2)', 'var(--viz-1)', 'var(--viz-4)'];
  const width = narrow ? 360 : 620, floor = 1e-16;
  const maxLog = Math.max(0, ...curve.map(v => Math.log10(Math.max(v, floor))));
  const x = (t: number) => r2(48 + (width - 65) * t / HORIZON);
  const y = (v: number) => r2(155 - 135 * (Math.log10(Math.max(v, floor)) + 16) / (maxLog + 16));
  const reset = () => { setBias(1); setWeight(.9); setInitial(.1); setDistance(30); };
  return <Widget layout="bottom" ariaLabel="Sensibilidad de rutas en LSTM y RNN escalar" onReset={reset}
    hint="Compara el producto de puertas constantes y el jacobiano de una recurrencia tanh explícita."
    controls={<>
      <Slider label="Sesgo de olvido b𝒇" min={-2} max={6} step={.1} value={bias} onChange={setBias} format={v => num(v, 1)} />
      <Slider label="Peso recurrente de la RNN" min={-2} max={2} step={.1} value={weight} onChange={setWeight} format={v => num(v, 1)} />
      <Slider label="Estado inicial de la RNN" min={-1} max={1} step={.1} value={initial} onChange={setInitial} format={v => num(v, 1)} />
      <Slider label="Distancia temporal" min={0} max={HORIZON} step={1} value={distance} onChange={setDistance} />
    </>}
    readouts={<>
      <Readout label="Puerta constante σ(b𝒇)" value={num(f, 4)} />
      <Readout label="Ruta directa de celda" value={scientific(f ** distance)} />
      <Readout label="Sensibilidad de RNN escalar" value={scientific(curve[distance])} />
      <Readout label="Semivida directa" value={`${num(Math.log(.5) / Math.log(f), 2)} pasos`} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Modelo explícito: las puertas de olvido se fijan externamente y la derivada por la ruta directa es fᵈ. Comparamos sesgos 0, 1 y el elegido, con preactivación igual al sesgo. La otra curva calcula la sensibilidad exacta de la RNN escalar hₜ=tanh(w hₜ₋₁), sin entradas.</p>
    <svg viewBox={`0 0 ${width} 190`} width="100%" role="img" aria-label={`Sensibilidades frente a distancia. La representación logarítmica recorta valores inferiores a 10 elevado a menos 16; distancia seleccionada ${distance}.`}>
      <line x1="48" x2={width - 17} y1="155" y2="155" stroke="var(--line)" />
      <line x1={x(distance)} x2={x(distance)} y1="20" y2="155" stroke="var(--ink-2)" strokeDasharray="3 3" />
      {series.map((values, i) => <polyline key={i} points={values.map((value, t) => `${x(t)},${y(value)}`).join(' ')} fill="none" stroke={colors[i]} strokeWidth="2.5" strokeDasharray={i === 1 ? '7 4' : i === 3 ? '2 3' : undefined} />)}
      <text x="2" y="26" fill="var(--ink-2)" fontSize="10">10^{num(maxLog, 1)}</text><text x="2" y="158" fill="var(--ink-2)" fontSize="10">10⁻¹⁶</text>
      <text x="48" y="177" fill="var(--ink-2)" fontSize="11">0</text><text x={width - 17} y="177" textAnchor="end" fill="var(--ink-2)" fontSize="11">100 pasos</text>
    </svg>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 'var(--text-sm)' }}>{['f con sesgo 0', 'f con sesgo 1', 'f elegido', 'RNN tanh'].map((label, i) => <span key={label}><span aria-hidden="true" style={{ color: colors[i] }}>●</span> {label}</span>)}</div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>La gráfica usa logaritmos y dibuja los valores menores de 10⁻¹⁶ en ese suelo; las lecturas no usan ese recorte. En una LSTM general, las puertas dependen de h y pueden añadir rutas al jacobiano total: el producto de olvidos solo describe la ruta directa. Un sesgo de 1 aumenta f respecto a 0 bajo esta hipótesis, pero no asegura memoria ni entrenamiento exitoso.</p>
  </Widget>;
}
