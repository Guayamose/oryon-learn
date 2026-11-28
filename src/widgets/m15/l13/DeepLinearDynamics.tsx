import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, fmtCount, num, r2, useWidth } from '@/widgets/kit';

const STRENGTHS = [1, 0.5, 0.25];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];

type Grid = { time: Float64Array; values: Float64Array };
type Model = { grids: Grid[]; horizon: number };

/** Flujo continuo de un modo positivo, integrado en z=log(u/(s−u)). */
function modeGrid(depth: number, initial: number, strength: number, count = 6001): Grid {
  const u0 = initial ** depth;
  if (!(depth >= 2 && initial > 0 && u0 > 0 && u0 < strength)) throw new Error('Se exige L ≥ 2 y 0 < a₀ᴸ < s.');
  const z0 = Math.log(u0 / (strength - u0));
  const h = (30 - z0) / (count - 1);
  const time = new Float64Array(count), values = new Float64Array(count);
  const value = (z: number) => strength / (1 + Math.exp(-z));
  const rate = (z: number) => 1 / (depth * strength * value(z) ** (1 - 2 / depth));
  let previous = rate(z0);
  values[0] = u0;
  for (let i = 1; i < count; i++) {
    const z = z0 + i * h, current = rate(z);
    time[i] = time[i - 1] + h * (previous + 4 * rate(z - h / 2) + current) / 6;
    values[i] = value(z);
    previous = current;
  }
  return { time, values };
}

function interpolate(x: number, xs: Float64Array, ys: Float64Array, right: number): number {
  if (x >= xs[xs.length - 1]) return right;
  let low = 0, high = xs.length - 1;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (xs[mid] <= x) low = mid; else high = mid;
  }
  return ys[low] + (ys[high] - ys[low]) * (x - xs[low]) / (xs[high] - xs[low]);
}

function buildModel(depth: number, initial: number): Model {
  const grids = STRENGTHS.map(s => modeGrid(depth, initial, s));
  const horizon = Math.max(...grids.map((g, i) =>
    interpolate(0.99 * STRENGTHS[i], g.values, g.time, g.time[g.time.length - 1])));
  return { grids, horizon };
}

const formatTime = (value: number) => value < 100 ? num(value, 2) : fmtCount(value);
const formatMode = (value: number) => value > 0 && value < 0.0001 ? value.toExponential(2) : num(value, 4);

/** Modos diagonales de una red lineal equilibrada, no una red arbitraria. */
export default function DeepLinearDynamics({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [depth, setDepth] = useState(3);
  const [initial, setInitial] = useState(0.2);
  const [progress, setProgress] = useState(60);
  const model = useMemo(() => buildModel(depth, initial), [depth, initial]);
  const logHorizon = Math.log1p(model.horizon);
  const currentTime = Math.expm1(logHorizon * progress / 100);
  const current = model.grids.map((g, i) => interpolate(currentTime, g.time, g.values, STRENGTHS[i]));
  const [chartRef, width] = useWidth<HTMLDivElement>(320);
  const height = 270, left = 44, right = 14, top = 12, bottom = 40;
  const sx = (fraction: number) => left + fraction * (width - left - right);
  const sy = (u: number) => top + (1 - u) * (height - top - bottom);
  const paths = model.grids.map((g, j) => Array.from({ length: 401 }, (_, i) => {
    const fraction = i / 400;
    const t = Math.expm1(logHorizon * fraction);
    const u = interpolate(t, g.time, g.values, STRENGTHS[j]);
    return (i === 0 ? 'M' : 'L') + r2(sx(fraction)) + ',' + r2(sy(u));
  }).join(' '));
  const ticks = [0, 0.5, 1];

  return <Widget layout="bottom"
    hint={en ? 'Change depth and initial scale; move the marker to read each mode during learning.' : 'Cambia profundidad y escala inicial; mueve el marcador para leer cada modo durante el aprendizaje.'}
    onReset={() => { setDepth(3); setInitial(0.2); setProgress(60); }}
    controls={<>
      <Slider label={en ? 'Number of matrices L' : 'Número de matrices L'} min={2} max={8} step={1} value={depth} onChange={setDepth} />
      <Slider label={en ? 'Initial weight per layer a₀' : 'Peso inicial por capa a₀'} min={0.1} max={0.4} step={0.05} value={initial} onChange={setInitial} format={v => num(v, 2)} />
      <Slider label={en ? 'Marker position' : 'Posición del marcador'} min={0} max={100} step={1} value={progress} onChange={setProgress} format={v => v + (en ? ' % of axis' : ' % del eje')} />
    </>}
    readouts={<>
      <Readout label={en ? 'Marker time' : 'Tiempo del marcador'} value={formatTime(currentTime)} />
      <Readout label={en ? 'Target mode 1' : 'Modo objetivo 1'} value={formatMode(current[0])} color={COLORS[0]} />
      <Readout label={en ? 'Target mode 0.5' : 'Modo objetivo 0,5'} value={formatMode(current[1])} color={COLORS[1]} />
      <Readout label={en ? 'Target mode 0.25' : 'Modo objetivo 0,25'} value={formatMode(current[2])} color={COLORS[2]} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.6rem' }}>{en ? 'A linear network learns a diagonal matrix with target modes 1, 0.5, and 0.25. Inputs are whitened and the L matrices start diagonal, aligned, and balanced, with positive a₀ in each layer. These are assumptions of this model, not a description of every deep network.' : 'Una red lineal aprende una matriz diagonal con modos objetivo 1, 0,5 y 0,25. Las entradas están blanqueadas y las L matrices empiezan diagonales, alineadas y equilibradas, con a₀ positivo en cada capa. Son hipótesis de este modelo, no una descripción de toda red profunda.'}</p>
      <div style={{ fontSize: 'var(--text-xs)', marginBottom: '0.4rem' }}>{en ? 'Vertical axis: learned strength u of each mode' : 'Eje vertical: intensidad aprendida u de cada modo'}</div>
      <div ref={chartRef} style={{ width: '100%', minWidth: 0 }}>
        <Legend items={STRENGTHS.map((s, i) => ({ label: (en ? 'Target ' : 'Objetivo ') + num(s, 2), color: COLORS[i], kind: 'line' as const }))} />
        <svg viewBox={'0 0 ' + width + ' ' + height} width={width} height={height} role="img" aria-label={en ? 'Learned strength of three modes versus gradient-flow time' : 'Intensidad aprendida de tres modos en función del tiempo de flujo de gradiente'} style={{ display: 'block', width: '100%', height: 'auto' }}>
          {[0, 0.25, 0.5, 0.75, 1].map(y => <g key={y}>
            <line x1={left} x2={width-right} y1={r2(sy(y))} y2={r2(sy(y))} stroke="var(--line)" />
            <text x={left-7} y={r2(sy(y)+4)} textAnchor="end" fill="var(--ink-2)" fontSize={11}>{num(y, 2)}</text>
          </g>)}
          {ticks.map(f => <text key={f} x={r2(sx(f))} y={height-bottom+16} textAnchor="middle" fill="var(--ink-2)" fontSize={11}>{formatTime(Math.expm1(logHorizon*f))}</text>)}
          <line x1={left} x2={width-right} y1={height-bottom} y2={height-bottom} stroke="var(--ink-3)" />
          {paths.map((path, i) => <path key={i} d={path} fill="none" stroke={COLORS[i]} strokeWidth={2.25} />)}
          <line x1={r2(sx(progress/100))} x2={r2(sx(progress/100))} y1={top} y2={height-bottom} stroke="var(--ink-3)" strokeDasharray="3 3" />
          {current.map((u, i) => <circle key={i} cx={r2(sx(progress/100))} cy={r2(sy(u))} r={3.5} fill={COLORS[i]} />)}
          <text x={r2((left+width-right)/2)} y={height-3} textAnchor="middle" fill="var(--ink-2)" fontSize={11}>{en ? 'Time t, log(1 + t) scale' : 'Tiempo t, escala log(1 + t)'}</text>
        </svg>
      </div>
      <p style={{ fontSize: 'var(--text-sm)', margin: '0.5rem 0' }}>{en ? 'Time is gradient-flow time, not seconds or execution steps. The axis uses log(1 + t) to include t = 0; its endpoint changes with the controls and reaches ' : 'El tiempo es el del flujo de gradiente, no segundos ni pasos de una ejecución. El eje usa log(1 + t) para incluir t = 0; su extremo cambia con los controles y llega a '}{formatTime(model.horizon)}, {en ? 'when the slowest mode reaches 99% of its target.' : 'cuando el modo más lento alcanza el 99 % de su objetivo.'}</p>
      <p style={{ fontSize: 'var(--text-sm)', margin: '0.5rem 0' }}>{en ? 'For each mode, u = aᴸ and loss is (u − s)²/2. With all its layers equal, exact flow satisfies du/dt = L·u^(2 − 2/L)(s − u). We integrate that equation by quadrature and use the same time for all three modes.' : 'Para cada modo, u = aᴸ y la pérdida es (u − s)²/2. Con todas sus capas iguales, el flujo exacto satisface du/dt = L·u^(2 − 2/L)(s − u). Integramos esa ecuación mediante cuadratura y usamos el mismo tiempo para los tres modos.'}</p>
      <p style={{ fontSize: 'var(--text-sm)', margin: '0.5rem 0 0' }}>{en ? 'For L = 2 the solution is logistic; for larger L the equation differs. Smaller a₀ can greatly extend the plateau. Initializing exactly at zero leaves the mode stuck for L ≥ 2. Unaligned initialization, correlated data, or large discrete steps can yield different dynamics.' : 'Con L = 2 la solución es una logística; para L mayor la ecuación es distinta. Un a₀ menor puede prolongar mucho la meseta. Inicializar exactamente en cero deja el modo bloqueado para L ≥ 2. Una inicialización no alineada, datos correlacionados o pasos discretos grandes pueden producir otra dinámica.'}</p>
    </div>
  </Widget>;
}
