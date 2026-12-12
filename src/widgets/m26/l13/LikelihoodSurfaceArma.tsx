import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Plot, Curve, Segment, PointMark, Draggable, usePlot, rng, num, r2, type Vec2 } from '@/widgets/kit';

type Method = 'exact' | 'conditional';
type Likelihood = { logL: number; variance: number };
type Cell = { phi: number; theta: number; exact: Likelihood | null; conditional: Likelihood | null };
const LIMIT = 0.9;
const SIDE = 21;
const STEP = 2 * LIMIT / (SIDE - 1);
const CUTOFF = 14;

/** ARMA causal e invertible: X_t = φX_{t−1} + ε_t + θε_{t−1}, con σ² = 1. */
function simulate(n: number, phi: number, theta: number, seed: number): number[] {
  const random = rng(261300 + seed);
  const burn = 200;
  let previousX = 0, previousE = 0;
  const result: number[] = [];
  for (let t = 0; t < n + burn; t++) {
    const e = random.normal();
    const x = phi * previousX + e + theta * previousE;
    if (t >= burn) result.push(x);
    previousX = x;
    previousE = e;
  }
  return result;
}

/** Cholesky exacta de la covarianza estacionaria, usando su estructura semiseparable. */
function exactLikelihood(x: number[], phi: number, theta: number): Likelihood | null {
  const n = x.length;
  if (!n || Math.abs(phi) >= 1 || Math.abs(theta) >= 1) return null;
  const g0 = (1 + theta * theta + 2 * phi * theta) / (1 - phi * phi);
  const g1 = (phi + theta) * (1 + phi * theta) / (1 - phi * phi);
  let s = 0, predicted = 0, quadratic = 0, logdet = 0;
  for (let i = 0; i < n; i++) {
    const diagonal2 = g0 - s;
    if (!(diagonal2 > 1e-14) || !Number.isFinite(diagonal2)) return null;
    const diagonal = Math.sqrt(diagonal2);
    const z = (x[i] - predicted) / diagonal;
    const offdiag = (g1 - phi * s) / diagonal;
    quadratic += z * z;
    logdet += Math.log(diagonal2);
    predicted = phi * predicted + offdiag * z;
    s = phi * phi * s + offdiag * offdiag;
  }
  const variance = quadratic / n;
  if (!(variance > 0) || !Number.isFinite(variance)) return null;
  return { variance, logL: -0.5 * (n * (Math.log(2 * Math.PI) + 1 + Math.log(variance)) + logdet) };
}

/** Verosimilitud condicional aproximada: se fija ε_0 = 0 y se condiciona en X_0. */
function conditionalLikelihood(x: number[], phi: number, theta: number): Likelihood | null {
  if (x.length < 2 || Math.abs(phi) >= 1 || Math.abs(theta) >= 1) return null;
  let previousE = 0, quadratic = 0;
  for (let t = 1; t < x.length; t++) {
    const e = x[t] - phi * x[t - 1] - theta * previousE;
    quadratic += e * e;
    previousE = e;
  }
  const n = x.length - 1;
  const variance = quadratic / n;
  if (!(variance > 0) || !Number.isFinite(variance)) return null;
  return { variance, logL: -0.5 * n * (Math.log(2 * Math.PI) + 1 + Math.log(variance)) };
}

const coordinate = (index: number) => r2(-LIMIT + index * STEP);
const nearest = (value: number) => Math.max(0, Math.min(SIDE - 1, Math.round((value + LIMIT) / STEP)));
const metric = (cell: Cell, method: Method) => cell[method]?.logL ?? -Infinity;

function Heatmap({ cells, maximum, method }: { cells: Cell[]; maximum: number; method: Method }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true">{cells.map((cell, i) => {
    const left = sx(cell.phi - STEP / 2), right = sx(cell.phi + STEP / 2);
    const top = sy(cell.theta + STEP / 2), bottom = sy(cell.theta - STEP / 2);
    const value = metric(cell, method);
    const alpha = Number.isFinite(value) ? 0.13 + 0.82 * Math.max(0, 1 + (value - maximum) / CUTOFF) : 0;
    return <rect key={i} x={r2(left)} y={r2(top)} width={r2(right - left + 0.2)} height={r2(bottom - top + 0.2)} fill="var(--viz-1)" fillOpacity={r2(alpha)} />;
  })}</g>;
}

function HeatmapTicks() {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="11">
    {[-0.9, 0, 0.9].map((v) => <text key={`x${v}`} x={sx(v)} y={sy(-1.075)} textAnchor="middle">{num(v, 1)}</text>)}
    {[-0.9, 0, 0.9].map((v) => <text key={`y${v}`} x={sx(-1.02)} y={r2(sy(v) + 4)} textAnchor="end">{num(v, 1)}</text>)}
  </g>;
}

function Surface({ cells, maximum, method }: { cells: Cell[]; maximum: number; method: Method }) {
  const project = (cell: Cell): Vec2 => {
    const relative = metric(cell, method) - maximum;
    const z = Number.isFinite(relative) ? Math.max(0, 1 + relative / CUTOFF) : 0;
    return [r2(0.68 * (cell.phi - cell.theta)), r2(0.32 * (cell.phi + cell.theta) + 1.05 * z)];
  };
  return <>
    {Array.from({ length: SIDE }, (_, row) => <Curve key={`r${row}`} points={cells.slice(row * SIDE, (row + 1) * SIDE).map(project)} color="var(--viz-1)" width={1.1} opacity={0.8} />)}
    {Array.from({ length: SIDE }, (_, col) => <Curve key={`c${col}`} points={Array.from({ length: SIDE }, (_, row) => project(cells[row * SIDE + col]))} color="var(--viz-2)" width={1.1} opacity={0.8} />)}
  </>;
}

export default function LikelihoodSurfaceArma({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [n, setN] = useState(80);
  const [truePhi, setTruePhi] = useState(0.6);
  const [trueTheta, setTrueTheta] = useState(0.4);
  const [seed, setSeed] = useState(1);
  const [method, setMethod] = useState<Method>('exact');
  const [selection, setSelection] = useState<Vec2>([0, 0]);
  const sample = useMemo(() => simulate(n, truePhi, trueTheta, seed), [n, truePhi, trueTheta, seed]);
  const cells = useMemo(() => Array.from({ length: SIDE * SIDE }, (_, k) => {
    const phi = coordinate(k % SIDE), theta = coordinate(Math.floor(k / SIDE));
    return { phi, theta, exact: exactLikelihood(sample, phi, theta), conditional: conditionalLikelihood(sample, phi, theta) };
  }), [sample]);
  const valid = cells.filter((cell) => Number.isFinite(metric(cell, method)));
  const maximum = valid.length ? Math.max(...valid.map((cell) => metric(cell, method))) : 0;
  const best = valid.reduce<Cell | null>((a, b) => !a || metric(b, method) > metric(a, method) ? b : a, null);
  const selected = cells[nearest(selection[1]) * SIDE + nearest(selection[0])];
  const display = (v: number | null | undefined) => v === null || v === undefined || !Number.isFinite(v) ? tr("No definido") : num(v, 2);
  const move = (v: Vec2) => setSelection([coordinate(nearest(v[0])), coordinate(nearest(v[1]))]);

  return <Widget locale={locale}
    hint={tr("Arrastra el punto sobre la malla. Después acerca θ a −φ en los parámetros verdaderos y cambia el tamaño de la muestra.")}
    onReset={() => { setN(80); setTruePhi(0.6); setTrueTheta(0.4); setSeed(1); setMethod('exact'); setSelection([0, 0]); }}
    controls={<>
      <Segmented label={tr("Superficie")} value={method} onChange={setMethod} options={[{ value: 'exact', label: tr("Exacta") }, { value: 'conditional', label: tr("Condicional") }]} />
      <Slider label={tr("Tamaño de muestra n")} value={n} min={40} max={160} step={40} onChange={setN} />
      <Slider label={tr("φ verdadero")} value={truePhi} min={-LIMIT} max={LIMIT} step={0.1} onChange={setTruePhi} format={(v) => num(v, 1)} />
      <Slider label={tr("θ verdadero")} value={trueTheta} min={-LIMIT} max={LIMIT} step={0.1} onChange={setTrueTheta} format={(v) => num(v, 1)} />
      <Slider label={tr("Muestra reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
      <Slider label={tr("φ evaluado")} value={selected.phi} min={-LIMIT} max={LIMIT} step={STEP} onChange={(v) => move([v, selection[1]])} format={(v) => num(v, 2)} />
      <Slider label={tr("θ evaluado")} value={selected.theta} min={-LIMIT} max={LIMIT} step={STEP} onChange={(v) => move([selection[0], v])} format={(v) => num(v, 2)} />
    </>}
    readouts={<>
      <Readout label={tr("Puntos válidos de la malla")} value={`${valid.length} / ${SIDE * SIDE}`} />
      <Readout label={tr("Máximo de la superficie elegida")} value={display(best && metric(best, method))} emphasis />
      <Readout label={tr("Máximo en (φ, θ), dentro de la malla")} value={best ? `(${num(best.phi, 2)}, ${num(best.theta, 2)})` : tr("No definido")} />
      <Readout label={tr("Log-verosimilitud exacta en el punto")} value={display(selected.exact?.logL)} />
      <Readout label={tr("Log-verosimilitud condicional en el punto")} value={display(selected.conditional?.logL)} />
      <Readout label={tr("σ² perfilada: exacta / condicional")} value={`${display(selected.exact?.variance)} / ${display(selected.conditional?.variance)}`} />
    </>}
  >
    <div style={{ minWidth: 0, padding: '0.25rem' }}>
      <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Superficie en perspectiva: la altura representa log-verosimilitud menos su máximo en la malla.")}{""}</p>
      <Plot x={[-1.45, 1.45]} y={[-0.72, 1.72]} height={250} equal={false} grid={false} axes={false} ticks={false} ariaLabel={tr("Superficie de log-verosimilitud relativa en perspectiva")}>
        <Surface cells={cells} maximum={maximum} method={method} />
      </Plot>
      <p style={{ margin: '0.45rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? 'Top view: horizontal axis φ, vertical axis θ. A hollow circle marks the true parameters; the filled draggable point is evaluated.' : 'Vista superior: eje horizontal φ, eje vertical θ. Un círculo hueco marca los parámetros verdaderos; el punto relleno desplazable es el evaluado.'}</p>
      <div style={{display:'flex',alignItems:'center',gap:6,fontSize:'var(--text-sm)'}}><svg width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="5" fill="var(--viz-surface)" stroke="var(--viz-2)" strokeWidth="2"/></svg>{en ? 'True parameters (hollow)' : 'Parámetros verdaderos (hueco)'}</div>
      <Legend items={[
        { label: tr("Punto evaluado"), color: 'var(--viz-5)', kind: 'dot' },
        { label: tr("Cancelación θ = −φ"), color: 'var(--ink-2)', kind: 'dash' },
      ]} />
      <Plot x={[-1.22, 1]} y={[-1.19, 1]} height={245} equal={false} grid={false} axes={false} ticks={false} ariaLabel={tr("Mapa de log-verosimilitud relativa para φ y θ")} onClick={move}>
        <Heatmap cells={cells} maximum={maximum} method={method} />
        <Segment from={[-LIMIT, LIMIT]} to={[LIMIT, -LIMIT]} color="var(--ink-2)" width={1.2} dashed />
        <PointMark at={[truePhi, trueTheta]} color="var(--viz-2)" r={5} hollow />
        <Draggable value={[selected.phi, selected.theta]} onChange={move} constrain={(v) => [Math.max(-LIMIT, Math.min(LIMIT, v[0])), Math.max(-LIMIT, Math.min(LIMIT, v[1]))]} color="var(--viz-5)" r={6} name={tr("parámetros evaluados")} />
        <HeatmapTicks />
      </Plot>
      <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("El azul más intenso corresponde a valores más cercanos al máximo. En ambas vistas se recortan visualmente las diferencias inferiores a −")}{""}{CUTOFF}{""}{tr("; los cálculos y lecturas usan valores sin recortar. Los puntos son una malla de")}{" "}{SIDE} {" "}{tr("por")}{" "}{SIDE}{""}{tr(", con |φ| y |θ| ≤ 0.9. El máximo es el mayor de esa malla, no una optimización continua.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("La muestra sigue Xₜ = φXₜ₋₁ + εₜ + θεₜ₋₁, con innovaciones normales de varianza 1, media cero y 200 pasos de calentamiento. Al cambiar n o los parámetros verdaderos se reutiliza el mismo flujo reproducible. La proximidad φ + θ = 0 provoca casi cancelación y puede dejar una cresta poco identificada.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("En la exacta se factoriza por Cholesky la covarianza estacionaria del vector completo; la varianza se perfila como el cuadrático de Mahalanobis dividido por n. En la condicional se fija ε₀ = 0, se condiciona en X₀ y se perfila con n − 1 residuos. Sus log-verosimilitudes absolutas usan distinto número de observaciones: compara sus superficies, no sus niveles directamente.")}{"\n      "}</p>
    </div>
  </Widget>;
}
