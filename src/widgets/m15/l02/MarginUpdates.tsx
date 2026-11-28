import { useMemo, useState } from 'react';
import { Curve, FunctionGraph, Legend, Plot, PointMark, Readout, Slider, Widget, num, rng, useNarrow, type Vec2 } from '@/widgets/kit';

/*
 * Modelo reproducible: 198 coordenadas tangenciales uniformes con semilla 42 y dos extremos ±1.
 * Para cada t_i se toma y_i alternando +1 y −1, x_i = y_i (γ, t_i).
 * El separador unitario (1, 0) tiene margen γ y el radio es √(γ² + 1).
 * Es un perceptrón homogéneo, sin bias: los vectores x_i son precisamente los
 * que aparecen en la garantía. El orden de presentación permanece fijo.
 */
const generator = rng(42);
const tangent = [...Array.from({ length: 198 }, () => 2 * generator.uniform() - 1), 1, -1];

function train(gamma: number) {
  let w0 = 0;
  let w1 = 0;
  let updates = 0;
  let passes = 0;
  let changed: boolean;
  do {
    changed = false;
    passes += 1;
    for (const t of tangent) {
      // y_i x_i = (γ, t_i), con la misma regla para las dos etiquetas.
      if (w0 * gamma + w1 * t <= 0) {
        w0 += gamma;
        w1 += t;
        updates += 1;
        changed = true;
      }
    }
  } while (changed);
  return { updates, passes, w0, w1 };
}

const bound = (gamma: number) => (1 + gamma * gamma) / (gamma * gamma);
const GRID = Array.from({ length: 41 }, (_, i) => -2 + i * 0.05);
const curve: Vec2[] = GRID.map((x) => [x, Math.log10(train(10 ** x).updates)]);

export default function MarginUpdates({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logGamma, setLogGamma] = useState(-1);
  const narrow = useNarrow();
  const gamma = 10 ** logGamma;
  const result = useMemo(() => train(gamma), [gamma]);
  const radius = Math.sqrt(1 + gamma * gamma);

  return (
    <Widget
      hint={en ? 'Reduce the margin and compare actual updates with the guarantee. A bound does not predict the exact number of mistakes.' : 'Reduce el margen y compara las actualizaciones reales con la garantía. Una cota no predice exactamente el número de errores.'}
      onReset={() => setLogGamma(-1)}
      controls={<Slider label={en ? String.raw`Log margin $\log_{10}\gamma$` : String.raw`Logaritmo del margen $\log_{10}\gamma$`} min={-2} max={0} step={0.05} value={logGamma} onChange={setLogGamma} format={(v) => num(v, 2)} />}
      readouts={
        <>
          <Readout label={en ? String.raw`Margin $\gamma$` : String.raw`Margen $\gamma$`} value={num(gamma, 4)} />
          <Readout label={en ? 'Radius $R$' : 'Radio $R$'} value={num(radius, 4)} />
          <Readout label={en ? 'Updates' : 'Actualizaciones'} value={String(result.updates)} emphasis />
          <Readout label={en ? String.raw`Bound $(R/\gamma)^2$` : String.raw`Cota $(R/\gamma)^2$`} value={num(bound(gamma), 2)} />
          <Readout label={en ? 'Passes, including the final one' : 'Pasadas, incluida la final'} value={String(result.passes)} />
        </>
      }
    >
      <div style={{ color: 'var(--ink-2)', fontSize: '0.75rem', margin: '0.5rem 0.75rem 0' }}>{en ? 'Vertical axis: log₁₀ of updates or bound' : 'Eje vertical: log₁₀ de las actualizaciones o de la cota'}</div>
      <Plot x={[-2.1, 0.1]} y={[-0.15, 4.25]} height={narrow ? 290 : 360} equal={false} grid="major" xStep={0.5} yStep={1} ariaLabel={en ? 'Log plot of actual updates and the perceptron bound versus margin' : 'Gráfica logarítmica de actualizaciones reales y cota del perceptrón frente al margen'}>
        <FunctionGraph f={(x) => Math.log10(bound(10 ** x))} color="var(--viz-8)" width={2} />
        <Curve points={curve} color="var(--viz-1)" width={1.5} />
        {curve.map((point, i) => <PointMark key={i} at={point} color="var(--viz-1)" r={2.5} />)}
        <PointMark at={[logGamma, Math.log10(result.updates)]} color="var(--viz-5)" r={6} />
      </Plot>
      <div style={{ color: 'var(--ink-2)', fontSize: '0.75rem', textAlign: 'center', marginBottom: '0.4rem' }}>{en ? 'Horizontal axis: log₁₀ of margin' : 'Eje horizontal: log₁₀ del margen'}</div>
      <Legend items={[
        { label: en ? 'Observed updates' : 'Actualizaciones observadas', color: 'var(--viz-1)', kind: 'line' },
        { label: en ? 'Bound (R/γ)²' : 'Cota (R/γ)²', color: 'var(--viz-8)', kind: 'line' },
        { label: en ? 'Selected margin' : 'Margen seleccionado', color: 'var(--viz-5)', kind: 'dot' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', lineHeight: 1.5 }}>
        {en ? 'Both axes show base-10 logarithms. Points are actual runs on the same dataset: tangential coordinates are generated with seed 42 and retained as γ moves. Each input is xᵢ = yᵢ(γ, tᵢ), with alternating labels and tᵢ between −1 and 1, including both endpoints. The unit separator (1, 0) has margin γ and R = √(1 + γ²). Weights start at zero and ties also trigger updates. The bound increases as margin decreases, but the observed count can vary with order and data.' : 'Ambos ejes muestran logaritmos en base 10. Los puntos son ejecuciones reales sobre el mismo conjunto: las coordenadas tangenciales se generan con semilla 42 y se conservan al mover γ. Cada entrada es xᵢ = yᵢ(γ, tᵢ), con etiquetas alternas y tᵢ entre −1 y 1, incluyendo ambos extremos. El separador unitario (1, 0) tiene margen γ y R = √(1 + γ²). Se empieza con pesos cero y se actualiza también en un empate. La cota crece al reducir el margen, pero el número observado puede oscilar con el orden y los datos.'}
      </p>
    </Widget>
  );
}
