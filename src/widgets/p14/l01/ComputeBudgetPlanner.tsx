import { useState } from 'react';
import { Widget, Slider, Readout, Plot, Segment, PointMark, Label, Legend, num, fmtCount, r2, VIZ } from '@/widgets/kit';

const BUDGETS = [1e15, 3e15, 1e16, 3e16, 1e17];
const BUDGET_TEX = ['10^{15}', '3\\cdot 10^{15}', '10^{16}', '3\\cdot 10^{16}', '10^{17}'];
const X: [number, number] = [6, 8.4];
const Y: [number, number] = [5.8, 10.6];
const LOG6 = Math.log10(6);

const DEFAULTS = { sizes: 6, minM: 5, maxM: 60, ratio: 20, seeds: 1, throughput: 12, available: 24 };

/** log10 D sobre la isoFLOP log10 C = log10 6 + log10 N + log10 D */
const isoY = (logC: number, x: number) => logC - LOG6 - x;

export default function ComputeBudgetPlanner() {
  const [sizes, setSizes] = useState(DEFAULTS.sizes);
  const [minM, setMinM] = useState(DEFAULTS.minM);
  const [maxM, setMaxM] = useState(DEFAULTS.maxM);
  const [ratio, setRatio] = useState(DEFAULTS.ratio);
  const [seeds, setSeeds] = useState(DEFAULTS.seeds);
  const [throughput, setThroughput] = useState(DEFAULTS.throughput);
  const [available, setAvailable] = useState(DEFAULTS.available);

  const sumC = BUDGETS.reduce((a, b) => a + b, 0);
  const total = sizes * seeds * sumC;
  const hours = total / (throughput * 1e12 * 3600);
  const fits = hours <= available;
  const grid = Array.from({ length: sizes }, (_, i) => minM * 1e6 * (maxM / minM) ** (i / (sizes - 1)));
  // óptimo previsto con D = r N sobre C = 6 N D: N* = sqrt(C / (6 r))
  const nStar = BUDGETS.map((c) => Math.sqrt(c / (6 * ratio)));
  const covered = nStar.map((n) => n > grid[0] && n < grid[grid.length - 1]);
  const nCovered = covered.filter(Boolean).length;
  const minTokens = BUDGETS[0] / (6 * grid[grid.length - 1]);

  const reset = () => {
    setSizes(DEFAULTS.sizes); setMinM(DEFAULTS.minM); setMaxM(DEFAULTS.maxM); setRatio(DEFAULTS.ratio);
    setSeeds(DEFAULTS.seeds); setThroughput(DEFAULTS.throughput); setAvailable(DEFAULTS.available);
  };

  const lx = Math.log10(ratio);
  return (
    <Widget
      hint="Cada recta es un presupuesto fijo; cada punto, una ejecución. Ajusta los extremos hasta que la marca hueca de cada perfil quede entre dos puntos y comprueba si las horas caben."
      onReset={reset}
      controls={<>
        <Slider label="Tamaños por perfil" value={sizes} min={3} max={9} step={1} onChange={setSizes} format={(v) => String(v)} />
        <Slider label="Tamaño mínimo (M parámetros)" value={minM} min={1} max={40} step={1} format={(v) => String(v)}
          onChange={(v) => { setMinM(v); if (v + 5 > maxM) setMaxM(v + 5); }} />
        <Slider label="Tamaño máximo (M parámetros)" value={maxM} min={10} max={150} step={5} format={(v) => String(v)}
          onChange={(v) => { setMaxM(v); if (v - 5 < minM) setMinM(Math.max(1, v - 5)); }} />
        <Slider label="Tokens por parámetro previstos $r$" value={ratio} min={2} max={100} step={1} format={(v) => String(v)} onChange={setRatio} color="var(--viz-2)" />
        <Slider label="Semillas por configuración" value={seeds} min={1} max={3} step={1} format={(v) => String(v)} onChange={setSeeds} />
        <Slider label="Rendimiento efectivo medido (TFLOP/s)" value={throughput} min={1} max={30} step={1} format={(v) => String(v)} onChange={setThroughput} />
        <Slider label="Horas de GPU disponibles" value={available} min={4} max={100} step={2} format={(v) => String(v)} onChange={setAvailable} />
      </>}
      readouts={<>
        <Readout label="Ejecuciones" value={String(5 * sizes * seeds)} />
        <Readout label="Cómputo total (FLOPs)" value={total.toExponential(2).replace('e+', 'e')} />
        <Readout label="Horas de entrenamiento" value={`${num(hours, 1)} de ${available}`} emphasis color={fits ? 'var(--viz-3)' : 'var(--viz-8)'} />
        <Readout label="Óptimos previstos cubiertos" value={`${nCovered} de 5`} color={nCovered === 5 ? 'var(--viz-3)' : 'var(--viz-8)'} />
        <Readout label="Tokens mínimos por ejecución" value={fmtCount(minTokens)} />
      </>}
    >
      <Plot x={X} y={Y} equal={false} height={330} xStep={0.5} yStep={1}
        xLabel="log₁₀ N (parámetros)" yLabel="log₁₀ D (tokens)" margin={{ left: 44, bottom: 40 }}
        ariaLabel="Perfiles isoFLOP en el plano logarítmico de parámetros y tokens">
        {BUDGETS.map((c, k) => {
          const lc = Math.log10(c);
          return <Segment key={`l${k}`} from={[X[0], r2(isoY(lc, X[0]))]} to={[X[1], r2(isoY(lc, X[1]))]} color={VIZ(1)} width={1.2} opacity={0.35 + 0.13 * k} />;
        })}
        <Segment from={[X[0], r2(X[0] + lx)]} to={[X[1], r2(X[1] + lx)]} color="var(--viz-2)" width={1.6} dashed />
        {BUDGETS.map((c, k) => grid.map((n, i) => {
          const x = Math.log10(n);
          return <PointMark key={`p${k}-${i}`} at={[r2(x), r2(isoY(Math.log10(c), x))]} r={3.5} color={VIZ(1)} />;
        }))}
        {nStar.map((n, k) => {
          const x = Math.log10(n);
          if (x < X[0] || x > X[1]) return null;
          return <PointMark key={`o${k}`} at={[r2(x), r2(isoY(Math.log10(BUDGETS[k]), x))]} r={6} hollow color={covered[k] ? 'var(--viz-3)' : 'var(--viz-8)'} />;
        })}
        {BUDGETS.map((c, k) => (
          <Label key={`t${k}`} at={[8.15, r2(isoY(Math.log10(c), 8.15))]} offset={[0, -16]} tex={`C=${BUDGET_TEX[k]}`} size={11} color="var(--ink-2)" />
        ))}
      </Plot>
      <Legend items={[
        { label: 'Ejecución planificada (tamaño de la rejilla)', color: 'var(--viz-1)', kind: 'dot' },
        { label: 'Recta $D = rN$ del cociente previsto', color: 'var(--viz-2)', kind: 'dash' },
        { label: 'Óptimo previsto cubierto por la rejilla', color: 'var(--viz-3)', kind: 'dot' },
        { label: 'Óptimo previsto fuera de la rejilla', color: 'var(--viz-8)', kind: 'dot' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.25rem 0 0' }}>
        Rejilla geométrica compartida por los cinco perfiles. Coste C = 6ND con una tasa común; no incluye validación, pilotos, búsqueda de hiperparámetros ni fallos.
      </p>
    </Widget>
  );
}
