import { useEffect, useState } from 'react';
import { LineChart, Slider, Widget, num, type Series } from '@/widgets/kit';

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const grid = Array.from({ length: 401 }, (_, i) => sigmoid(-8 + i * 16 / 400));
const losses: Series[] = [
  { name: 'Saturante: log(1 − D)', color: 'var(--viz-1)', points: grid.map(d => [d, Math.log1p(-d)]) },
  { name: 'No saturante: −log D', color: 'var(--viz-2)', points: grid.map(d => [d, -Math.log(d)]) },
];
const slopes: Series[] = [
  { name: 'Saturante: −D', color: 'var(--viz-1)', points: grid.map(d => [d, -d]) },
  { name: 'No saturante: D − 1', color: 'var(--viz-2)', points: grid.map(d => [d, d - 1]) },
];

/** Compara las pérdidas del generador y sus derivadas respecto al logit del discriminador. */
export default function GanGradients() {
  const [logit, setLogit] = useState(-4);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const d = sigmoid(logit);
  return <Widget
    hint="Reduce el logit y compara la altura de las pérdidas con sus pendientes respecto al logit."
    layout="bottom"
    onReset={() => setLogit(-4)}
    controls={<Slider label="Logit a de una muestra falsa" value={logit} min={-8} max={8} step={0.1} onChange={setLogit} />}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>D = σ(a)</span><br /><strong>{num(d, 4)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>Pendiente saturante</span><br /><strong>{num(-d, 4)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>Pendiente no saturante</span><br /><strong>{num(d - 1, 4)}</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ margin: '0 0 0.5rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Para una muestra falsa, D = σ(a). La línea vertical marca el valor seleccionado.</p>
      {mounted ? <>
        <LineChart series={losses} x={{ label: 'D', domain: [0, 1] }} y={{ label: 'Pérdida', domain: [-8.1, 8.1] }} marker={d} height={230} endDots={false} hover={false} />
        <div style={{ marginTop: '0.8rem' }}>
          <LineChart series={slopes} x={{ label: 'D', domain: [0, 1] }} y={{ label: 'dL/da', domain: [-1, 0] }} marker={d} height={230} endDots={false} hover={false} />
        </div>
      </> : <div style={{ minHeight: 490 }} />}
      <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        Ambas pérdidas se minimizan respecto al generador. Sus derivadas respecto al logit a son −D y D−1, respectivamente. Cuando D se aproxima a cero, la primera pendiente tiende a cero y la segunda a −1. Estas no son pendientes respecto a D: incluyen la derivada de la sigmoide. El gradiente de los parámetros del generador multiplica además por ∂a/∂θ, que también puede ser pequeño o nulo.
      </p>
    </div>
  </Widget>;
}
