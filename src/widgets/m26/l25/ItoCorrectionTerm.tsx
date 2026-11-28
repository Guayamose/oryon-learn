import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Plot, Curve, usePlot, rng, num, r2 } from '@/widgets/kit';

type FunctionKind = 'square' | 'exponential' | 'sine' | 'logarithm';
type Point = [number, number];
type Result = { observed: Point[]; ordinary: Point[]; ito: Point[] };
const MAX_POWER = 10;
const FINE_STEPS = 2 ** MAX_POWER;

/** Genera una sola trayectoria, compartida por todas las mallas. */
function brownian(seed: number): number[] {
  const random = rng(262500 + seed);
  const path = [0];
  for (let i = 0; i < FINE_STEPS; i++) path.push(path[i] + random.normal() / Math.sqrt(FINE_STEPS));
  return path;
}

/** Suma izquierda de f'(X)ΔX y corrección ½f''(X)σ(X)²Δt. */
function calculate(path: number[], power: number, kind: FunctionKind): Result {
  const n = 2 ** power, stride = FINE_STEPS / n, dt = 1 / n;
  const x = (b: number, t: number) => kind === 'logarithm' ? Math.exp(b - t / 2) : b;
  const f = (v: number) => kind === 'square' ? v * v : kind === 'exponential' ? Math.exp(v) : kind === 'sine' ? Math.sin(v) : Math.log(v);
  const fp = (v: number) => kind === 'square' ? 2 * v : kind === 'exponential' ? Math.exp(v) : kind === 'sine' ? Math.cos(v) : 1 / v;
  const fpp = (v: number) => kind === 'square' ? 2 : kind === 'exponential' ? Math.exp(v) : kind === 'sine' ? -Math.sin(v) : -1 / (v * v);
  const initial = x(path[0], 0), initialValue = f(initial);
  const observed: Point[] = [[0, 0]], ordinary: Point[] = [[0, 0]], ito: Point[] = [[0, 0]];
  let naive = 0, correction = 0;
  for (let i = 0; i < n; i++) {
    const t = i * dt, current = x(path[i * stride], t), next = x(path[(i + 1) * stride], (i + 1) * dt);
    const sigma = kind === 'logarithm' ? current : 1;
    naive += fp(current) * (next - current);
    correction += 0.5 * fpp(current) * sigma * sigma * dt;
    const end = (i + 1) * dt;
    observed.push([end, f(next) - initialValue]);
    ordinary.push([end, naive]);
    ito.push([end, naive + correction]);
  }
  return { observed, ordinary, ito };
}

function Axes({ lower, upper }: { lower: number; upper: number }) {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    <line x1={r2(sx(0))} x2={r2(sx(1))} y1={r2(sy(lower))} y2={r2(sy(lower))} stroke="var(--viz-axis)" />
    {[0, 0.5, 1].map((t) => <text key={t} x={r2(sx(t))} y={r2(sy(lower - 0.06 * (upper - lower)))} textAnchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'}>{num(t, 1)}</text>)}
    <text x={r2(sx(0) + 3)} y={r2(sy(upper) + 10)}>{num(upper, 2)}</text>
    <text x={r2(sx(0) + 3)} y={r2(sy(lower) - 4)}>{num(lower, 2)}</text>
  </g>;
}

/** Contrasta la regla ordinaria con la corrección cuadrática de Itô. */
export default function ItoCorrectionTerm({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [kind, setKind] = useState<FunctionKind>('square');
  const [power, setPower] = useState(6);
  const [seed, setSeed] = useState(1);
  const path = useMemo(() => brownian(seed), [seed]);
  const result = useMemo(() => calculate(path, power, kind), [path, power, kind]);
  const curves = [...result.observed, ...result.ordinary, ...result.ito];
  const min = Math.min(...curves.map((p) => p[1])), max = Math.max(...curves.map((p) => p[1]));
  const margin = Math.max(0.12, (max - min) * 0.12), lower = min - margin, upper = max + margin;
  const last = (points: Point[]) => points[points.length - 1][1];
  const observed = last(result.observed), ordinary = last(result.ordinary), ito = last(result.ito);
  const model = kind === 'logarithm' ? 'Xₜ=exp(Bₜ−t/2), dXₜ=Xₜ dBₜ' : 'Xₜ=Bₜ, dXₜ=dBₜ';

  return <Widget locale={locale} layout="bottom" hint={tr("Cambia la función y refina la misma trayectoria. Compara el cambio observado con las sumas con y sin corrección.")}
    onReset={() => { setKind('square'); setPower(6); setSeed(1); }}
    controls={<>
      <Segmented label={tr("Función f")} value={kind} onChange={setKind} options={[{ value: 'square', label: 'x²' }, { value: 'exponential', label: 'eˣ' }, { value: 'sine', label: tr("sen x") }, { value: 'logarithm', label: 'log x' }]} />
      <Slider label={tr("Malla: n = 2ᵏ")} value={power} min={3} max={MAX_POWER} step={1} onChange={setPower} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("Intervalos")} value={String(2 ** power)} />
      <Readout label={tr("Cambio observado")} value={num(observed, 4)} />
      <Readout label={tr("Suma sin corrección")} value={num(ordinary, 4)} />
      <Readout label={tr("Suma con corrección")} value={num(ito, 4)} emphasis />
      <Readout label={tr("Error absoluto sin corrección")} value={num(Math.abs(ordinary - observed), 4)} />
      <Readout label={tr("Error absoluto con corrección")} value={num(Math.abs(ito - observed), 4)} />
    </>}>
    <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Modelo actual:")}{" "}{model}{""}{tr(". La curva de referencia es f(Xₜ)−f(X₀) en los nodos de la malla; las tres curvas usan la misma realización.")}{""}</p>
    <Legend items={[{ label: tr("Cambio observado"), color: 'var(--viz-1)', kind: 'line' }, { label: tr("Sin corrección"), color: 'var(--viz-2)', kind: 'line' }, { label: tr("Con corrección de Itô"), color: 'var(--viz-3)', kind: 'line' }]} />
    <Plot x={[0, 1]} y={[lower - 0.14 * (upper - lower), upper]} height={260} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Cambio de la función y sumas con y sin corrección")}>
      <Curve points={result.observed} color="var(--viz-1)" width={2.4} />
      <Curve points={result.ordinary} color="var(--viz-2)" width={1.8} />
      <Curve points={result.ito} color="var(--viz-3)" width={1.8} />
      <Axes lower={lower} upper={upper} />
    </Plot>
    <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("En cada intervalo usamos el extremo izquierdo: la suma sin corrección es Σf′(Xᵢ)ΔXᵢ y añadimos ½Σf″(Xᵢ)σᵢ²Δt. Para cuadrado, exponencial y seno, X=B y σ=1. Para el logaritmo, X=exp(B−t/2) permanece estrictamente positivo y σ=X: no se aplica logaritmo a valores negativos de B.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Se conserva una malla fina de 1.024 incrementos normales y se usan subconjuntos anidados al cambiar n. Las sumas son aproximaciones finitas: su error no tiene por qué disminuir monótonamente al refinar una sola trayectoria. La identidad de Itô se obtiene en el límite, bajo sus hipótesis.")}{""}</p>
  </Widget>;
}
