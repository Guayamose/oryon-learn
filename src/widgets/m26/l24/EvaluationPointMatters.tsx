import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Curve, Segment, PointMark, usePlot, rng, num, r2 } from '@/widgets/kit';

const FINE_POWER = 10;
const FINE_STEPS = 2 ** FINE_POWER;

type Mesh = { power: number; times: [number, number][]; qv: number; left: number; midpoint: number; right: number };

function brownian(seed: number): number[] {
  const random = rng(262400 + seed);
  const path = [0];
  for (let i = 0; i < FINE_STEPS; i++) path.push(path[i] + random.normal() / Math.sqrt(FINE_STEPS));
  return path;
}

function meshes(path: number[]): Mesh[] {
  return Array.from({ length: FINE_POWER - 1 }, (_, index) => {
    const power = index + 2, n = 2 ** power, stride = FINE_STEPS / n;
    const times: [number, number][] = [];
    let left = 0, qv = 0;
    for (let i = 0; i < n; i++) {
      const current = path[i * stride], delta = path[(i + 1) * stride] - current;
      times.push([i / n, current]);
      left += current * delta;
      qv += delta * delta;
    }
    times.push([1, path[FINE_STEPS]]);
    return { power, times, qv, left, midpoint: left + qv / 2, right: left + qv };
  });
}

function Axes({ x0, x1, y0, y1, ticks, labels }: { x0: number; x1: number; y0: number; y1: number; ticks: number[]; labels: string[] }) {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    <line x1={r2(sx(x0))} x2={r2(sx(x1))} y1={r2(sy(y0))} y2={r2(sy(y0))} stroke="var(--viz-axis)" />
    {ticks.map((x, i) => <text key={x} x={r2(sx(x))} y={r2(sy(y0 - 0.06 * (y1 - y0)))} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}>{labels[i]}</text>)}
    <text x={r2(sx(x0) + 3)} y={r2(sy(y1) + 10)}>{num(y1, 2)}</text>
    <text x={r2(sx(x0) + 3)} y={r2(sy(y0) - 4)}>{num(y0, 2)}</text>
  </g>;
}

/** Una misma trayectoria muestra cómo cambia la suma con el punto interpolado. */
export default function EvaluationPointMatters({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [power, setPower] = useState(5);
  const [percent, setPercent] = useState(0);
  const [seed, setSeed] = useState(1);
  const path = useMemo(() => brownian(seed), [seed]);
  const allMeshes = useMemo(() => meshes(path), [path]);
  const mesh = allMeshes[power - 2];
  const lambda = percent / 100;
  const value = mesh.left + lambda * mesh.qv;
  const endpointHalf = path[FINE_STEPS] ** 2 / 2;
  const predicted = endpointHalf + lambda - 0.5;
  const minPath = Math.min(...path), maxPath = Math.max(...path);
  const pathMargin = Math.max(0.3, (maxPath - minPath) * 0.12);
  const pathMin = minPath - pathMargin, pathMax = maxPath + pathMargin;
  const values = allMeshes.flatMap((m) => [m.left, m.midpoint, m.right]);
  const lo = Math.min(endpointHalf - 0.5, ...values) - 0.1;
  const hi = Math.max(endpointHalf + 0.5, ...values) + 0.1;

  return <Widget locale={locale} layout="bottom" hint={tr("Refina la misma trayectoria y cambia λ. Compara la suma de la malla con el límite de esa convención.")}
    onReset={() => { setPower(5); setPercent(0); setSeed(1); }}
    controls={<>
      <Slider label={tr("Malla: n = 2ᵏ")} value={power} min={2} max={FINE_POWER} step={1} onChange={setPower} />
      <Slider label={tr("Punto interpolado λ (%)")} value={percent} min={0} max={100} step={5} onChange={setPercent} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("Intervalos de la malla")} value={String(2 ** power)} />
      <Readout label={tr("Variación cuadrática de malla")} value={num(mesh.qv, 4)} />
      <Readout label={tr("Suma con λ")} value={num(value, 4)} emphasis />
      <Readout label={tr("Límite asociado a λ")} value={num(predicted, 4)} />
      <Readout label={tr("Itô: izquierda")} value={num(endpointHalf - 0.5, 4)} />
      <Readout label={tr("Stratonovich: centro")} value={num(endpointHalf, 4)} />
      <Readout label={tr("Derecha")} value={num(endpointHalf + 0.5, 4)} />
    </>}>
    <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Se simula una trayectoria en 1.024 intervalos; la malla elegida reutiliza un subconjunto anidado de esos nodos. Ambas curvas son interpolaciones lineales finitas.")}{""}</p>
    <Legend items={[{ label: tr("Malla fina"), color: 'var(--viz-1)', kind: 'line' }, { label: tr("Malla elegida"), color: 'var(--viz-2)', kind: 'line' }]} />
    <Plot x={[0, 1]} y={[pathMin - 0.14 * (pathMax - pathMin), pathMax]} height={190} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Trayectoria con mallas anidadas")}>
      <Curve points={path.map((y, i): [number, number] => [i / FINE_STEPS, y])} color="var(--viz-1)" width={1} />
      <Curve points={mesh.times} color="var(--viz-2)" width={2} />
      <Axes x0={0} x1={1} y0={pathMin} y1={pathMax} ticks={[0, 0.5, 1]} labels={['0', '0.5', '1']} />
    </Plot>
    <p style={{ margin: '0.5rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Sumas de izquierda, centro y derecha para cada malla 2ᵏ. El punto destaca el valor actual de λ; las líneas discontinuas son los tres límites teóricos con T=1.")}{""}</p>
    <Legend items={[{ label: tr("Izquierda"), color: 'var(--viz-1)', kind: 'line' }, { label: tr("Centro"), color: 'var(--viz-2)', kind: 'line' }, { label: tr("Derecha"), color: 'var(--viz-3)', kind: 'line' }, { label: tr("Suma con λ"), color: 'var(--viz-4)', kind: 'dot' }]} />
    <Plot x={[1.85, FINE_POWER + 0.15]} y={[lo - 0.14 * (hi - lo), hi]} height={210} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Sumas de izquierda, centro y derecha al refinar la malla")}>
      {[endpointHalf - 0.5, endpointHalf, endpointHalf + 0.5].map((y, i) => <Segment key={`limit${i}`} from={[2, y]} to={[FINE_POWER, y]} color={`var(--viz-${i + 1})`} width={1} dashed />)}
      <Curve points={allMeshes.map((m) => [m.power, m.left])} color="var(--viz-1)" width={2} />
      <Curve points={allMeshes.map((m) => [m.power, m.midpoint])} color="var(--viz-2)" width={2} />
      <Curve points={allMeshes.map((m) => [m.power, m.right])} color="var(--viz-3)" width={2} />
      <PointMark at={[power, value]} color="var(--viz-4)" r={5} />
      <Axes x0={2} x1={FINE_POWER} y0={lo} y1={hi} ticks={[2, 4, 6, 8, 10]} labels={['2', '4', '6', '8', '10']} />
    </Plot>
    <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Para esta figura, la suma es Σ[(1−λ)Bᵢ+λBᵢ₊₁]ΔBᵢ. El valor entre extremos se obtiene interpolando; no es el valor browniano real en un instante interior. La elección de λ>0 usa el extremo futuro y no representa una posición conocida al comienzo del intervalo.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La identidad es exacta en cada malla: Sλ=B₁²/2+(λ−1/2)Σ(ΔBᵢ)². Como la variación cuadrática converge a 1, los límites son (B₁²−1)/2 para Itô, B₁²/2 para Stratonovich y (B₁²+1)/2 para derecha. La figura solo alcanza una resolución finita; no demuestra el límite por sí sola.")}{""}</p>
  </Widget>;
}
