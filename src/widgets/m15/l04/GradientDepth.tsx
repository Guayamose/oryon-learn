import { useMemo, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Segmented, Slider, Widget, num, useNarrow, type Vec2 } from '@/widgets/kit';

type Activation = 'sigmoid' | 'tanh' | 'relu' | 'leaky' | 'silu';
const options: { value: Activation; label: string }[] = [
  { value: 'sigmoid', label: 'Sigmoide' }, { value: 'tanh', label: 'tanh' },
  { value: 'relu', label: 'ReLU' }, { value: 'leaky', label: 'Leaky' }, { value: 'silu', label: 'SiLU' },
];
function activation(x: number, kind: Activation): [number, number] {
  const s = 1 / (1 + Math.exp(-x));
  if (kind === 'sigmoid') return [s, s * (1 - s)];
  if (kind === 'tanh') { const h = Math.tanh(x); return [h, 1 - h * h]; }
  if (kind === 'relu') return [Math.max(0, x), x > 0 ? 1 : 0];
  if (kind === 'leaky') return [x >= 0 ? x : 0.1 * x, x > 0 ? 1 : 0.1];
  return [x * s, s + x * s * (1 - s)];
}

export default function GradientDepth({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [kind, setKind] = useState<Activation>('sigmoid');
  const [depth, setDepth] = useState(20);
  const [weight, setWeight] = useState(1);
  const [bias, setBias] = useState(0);
  const [input, setInput] = useState(1);
  const narrow = useNarrow();
  const result = useMemo(() => {
    let h = input, sign = 1, log = 0, zero = false;
    const points: Vec2[] = [[0, 0]];
    let lastDerivative = 1;
    for (let i = 1; i <= depth; i++) {
      const [next, derivative] = activation(weight * h + bias, kind);
      lastDerivative = derivative;
      const local = weight * derivative;
      if (local === 0) { zero = true; sign = 0; }
      else if (!zero) { log += Math.log10(Math.abs(local)); sign *= Math.sign(local); }
      if (!zero) points.push([i, Math.max(-40, Math.min(20, log))]);
      h = next;
    }
    return { h, sign, log, zero, lastDerivative, points };
  }, [kind, depth, weight, bias, input]);
  const display = result.zero ? '0' : `${result.sign < 0 ? '−' : '+'}10^${num(result.log, 2)}`;

  return <Widget
    hint={en ? 'Change activation, weight and depth. The product includes weights: a small activation derivative alone does not determine the total gradient.' : 'Cambia activación, peso y profundidad. El producto incluye los pesos: una derivada de activación pequeña no basta por sí sola para decidir el gradiente total.'}
    onReset={() => { setKind('sigmoid'); setDepth(20); setWeight(1); setBias(0); setInput(1); }}
    controls={<>
      <Segmented label={en ? 'Activation' : 'Activación'} value={kind} onChange={setKind} options={en ? options.map(o => o.value === 'sigmoid' ? { ...o, label: 'Sigmoid' } : o) : options} />
      <Slider label={en ? 'Layers' : 'Capas'} value={depth} min={1} max={50} step={1} onChange={setDepth} />
      <Slider label={en ? 'Shared weight $w$' : 'Peso compartido $w$'} value={weight} min={-3} max={3} step={0.1} onChange={setWeight} />
      <Slider label={en ? 'Shared bias $b$' : 'Bias compartido $b$'} value={bias} min={-2} max={2} step={0.1} onChange={setBias} />
      <Slider label={en ? 'Input $h_0$' : 'Entrada $h_0$'} value={input} min={-2} max={2} step={0.1} onChange={setInput} />
    </>}
    readouts={<>
      <Readout label={en ? 'Final output' : 'Salida final'} value={num(result.h, 4)} />
      <Readout label={en ? 'Last activation derivative' : 'Derivada de la última activación'} value={num(result.lastDerivative, 4)} />
      <Readout label={en ? 'Total derivative' : 'Derivada total'} value={display} emphasis />
    </>}
  >
    <Plot x={[0, 50]} y={[-40, 20]} equal={false} height={narrow ? 260 : 340} margin={{ left: 42, right: 20, top: 16, bottom: 18 }} grid="major" xLabel={en ? 'Layers traversed' : 'Capas recorridas'} yLabel={en ? 'log₁₀ |derivative|' : 'log₁₀ |derivada|'} ariaLabel={en ? 'Log magnitude of the accumulated derivative across layers' : 'Logaritmo del módulo de la derivada acumulada a través de las capas'}>
      <Curve points={result.points} color="var(--viz-1)" width={2.5} />
      <PointMark at={result.points[result.points.length - 1]} color="var(--viz-5)" r={5} />
    </Plot>
    <Legend items={[{ label: en ? 'Accumulated product' : 'Producto acumulado', color: 'var(--viz-1)', kind: 'line' }, { label: en ? 'Last nonzero value' : 'Último valor distinto de cero', color: 'var(--viz-5)', kind: 'dot' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
      {en ? 'We compute hᵢ = φ(w hᵢ₋₁ + b) and its derivative as a product of w φ′ at each layer. The plot clips the logarithm to [−40, 20]; if a factor is exactly zero, the line ends because log₁₀(0) is not finite. At the origin, the derivative is taken as 0 for ReLU and 0.1 for Leaky ReLU. Weights can offset or amplify local derivatives, and ReLU preserves the gradient only with suitable weights and positive preactivations.' : 'Se calcula hᵢ = φ(w hᵢ₋₁ + b) y su derivada como producto de w φ′ en cada capa. La gráfica recorta el logaritmo a [−40, 20]; si un factor es exactamente cero, la línea termina porque log₁₀(0) no es finito. En ReLU se toma derivada 0 en el origen; en Leaky ReLU, 0.1. Los pesos pueden compensar o amplificar las derivadas locales y ReLU solo conserva el gradiente con pesos adecuados y preactivaciones positivas.'}
    </p>
  </Widget>;
}
