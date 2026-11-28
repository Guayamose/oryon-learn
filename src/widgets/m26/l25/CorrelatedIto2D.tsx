import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Readout, Select, Slider, Widget, num, r2, rng, useNarrow, useWidth } from '@/widgets/kit';

const X0 = 1;
const Y0 = 0.5;
const EPSILON = 0.7;
const PAIRS = 10000;
const INITIAL_SEED = 2625;
const INITIAL_RHO = 0.6;
const INITIAL_H = 0.1;
type FunctionKind = 'product' | 'ratio' | 'norm';
type Pair = [number, number];
type Drift = { xx: number; yy: number; xy: number; total: number };
type Experiment = { average: number; standardError: number; reference: number };

export function value(kind: FunctionKind, x: number, y: number): number {
  if (kind === 'product') return x * y;
  if (kind === 'ratio') return x * Math.exp(-y);
  return Math.sqrt(x * x + y * y + EPSILON * EPSILON);
}

/** Con varianzas unitarias, los sumandos son fxx/2, fyy/2 y ρfxy. */
export function localDrift(kind: FunctionKind, rho: number): Drift {
  let xx: number, yy: number, xy: number;
  if (kind === 'product') { xx = 0; yy = 0; xy = rho; }
  else if (kind === 'ratio') { xx = 0; yy = X0 * Math.exp(-Y0) / 2; xy = -rho * Math.exp(-Y0); }
  else {
    const r = value('norm', X0, Y0), cube = r ** 3;
    xx = (Y0 * Y0 + EPSILON * EPSILON) / (2 * cube);
    yy = (X0 * X0 + EPSILON * EPSILON) / (2 * cube);
    xy = -rho * X0 * Y0 / cube;
  }
  return { xx, yy, xy, total: xx + yy + xy };
}

export function makePairs(seed: number): Pair[] {
  const random = rng(seed);
  return Array.from({ length: PAIRS }, () => [random.normal(), random.normal()]);
}

/** Cuadratura de Simpson normalizada en [-6,6]², solo para la norma. */
export function normReference(rho: number, h: number): number {
  const segments = 120, grid: number[] = [], weights: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const z = -6 + 12 * i / segments;
    const weight = Math.exp(-z * z / 2) * (i === 0 || i === segments ? 1 : i % 2 ? 4 : 2);
    grid.push(z); weights.push(weight);
  }
  const normalizer = weights.reduce((a, b) => a + b, 0);
  const rootH = Math.sqrt(h), orthogonal = Math.sqrt(Math.max(0, 1 - rho * rho));
  let expectation = 0;
  for (let i = 0; i <= segments; i++) for (let j = 0; j <= segments; j++) {
    const dx = rootH * grid[i], dy = rootH * (rho * grid[i] + orthogonal * grid[j]);
    expectation += weights[i] * weights[j] * value('norm', X0 + dx, Y0 + dy);
  }
  return (expectation / (normalizer * normalizer) - value('norm', X0, Y0)) / h;
}

/** El par antitético es la unidad independiente de Monte Carlo. */
export function evaluate(kind: FunctionKind, rho: number, h: number, pairs: Pair[]): Experiment {
  const orthogonal = Math.sqrt(Math.max(0, 1 - rho * rho)), rootH = Math.sqrt(h);
  const f0 = value(kind, X0, Y0), values: number[] = [];
  for (const [z1, z2] of pairs) {
    const dx = rootH * z1, dy = rootH * (rho * z1 + orthogonal * z2);
    values.push((value(kind, X0 + dx, Y0 + dy) + value(kind, X0 - dx, Y0 - dy) - 2 * f0) / (2 * h));
  }
  const average = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - average) ** 2, 0) / (values.length - 1);
  const reference = kind === 'product' ? rho : kind === 'ratio'
    ? Math.exp(-Y0) * (X0 * Math.expm1(h / 2) - rho * h * Math.exp(h / 2)) / h
    : normReference(rho, h);
  return { average, standardError: Math.sqrt(variance / values.length), reference };
}

function Scatter({ pairs, rho, locale }: { pairs: Pair[]; rho: number; locale: Locale }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const narrow = useNarrow(), size = narrow ? 190 : 215;
  const side = size - 30, x0 = Math.max(25, (width - side) / 2), y0 = 8;
  const mapX = (z: number) => x0 + (z + 3) * side / 6;
  const mapY = (z: number) => y0 + (3 - z) * side / 6;
  const residual = Math.sqrt(Math.max(0, 1 - rho * rho));
  return <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
    <svg width={width} height={size + 23} viewBox={`0 0 ${width} ${size + 23}`} role="img" aria-label={`Nube de incrementos gaussianos normalizados con correlación ${num(rho, 1)}`}>
      <rect x={r2(x0)} y={y0} width={side} height={side} fill="var(--surface)" stroke="var(--line)" />
      <line x1={r2(mapX(0))} x2={r2(mapX(0))} y1={y0} y2={r2(y0 + side)} stroke="var(--line)" />
      <line x1={r2(x0)} x2={r2(x0 + side)} y1={r2(mapY(0))} y2={r2(mapY(0))} stroke="var(--line)" />
      {pairs.slice(0, 240).map(([z1, z2], i) => { const y = rho * z1 + residual * z2; return Math.abs(z1) <= 3 && Math.abs(y) <= 3 ? <circle key={i} cx={r2(mapX(z1))} cy={r2(mapY(y))} r={2.3} fill="var(--viz-1)" opacity={0.65} /> : null; })}
      <text x={r2(x0 + side / 2)} y={size + 14} textAnchor="middle" fill="var(--ink-2)" fontSize="11">ΔX/√h</text>
      <text x={r2(Math.max(8, x0 - 14))} y={r2(y0 + side / 2)} textAnchor="middle" fill="var(--ink-2)" fontSize="11" transform={`rotate(-90 ${r2(Math.max(8, x0 - 14))} ${r2(y0 + side / 2)})`}>ΔY/√h</text>
    </svg>
  </div>;
}

function DriftBars({ drift, locale }: { drift: Drift; locale: Locale }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const rows = [
    { label: locale === 'en' ? 'X variation: fxx/2' : 'Variación de X: fxx/2', val: drift.xx, color: 'var(--viz-1)' },
    { label: locale === 'en' ? 'Y variation: fyy/2' : 'Variación de Y: fyy/2', val: drift.yy, color: 'var(--viz-2)' },
    { label: locale === 'en' ? 'Covariation: ρ fxy' : 'Covariación: ρ fxy', val: drift.xy, color: 'var(--viz-3)' },
    { label: locale === 'en' ? 'Total local drift' : 'Deriva local total', val: drift.total, color: 'var(--ink-2)' },
  ];
  const left = 10, right = width - 10, middle = (left + right) / 2;
  const max = Math.max(0.05, ...rows.map((row) => Math.abs(row.val))) * 1.05;
  const x = (val: number) => middle + (val / max) * (right - left) / 2;
  return <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
    <svg width={width} height={184} viewBox={`0 0 ${width} 184`} role="img" aria-label={locale === 'en' ? 'Contributions of second derivatives and covariation to Itô drift' : 'Contribuciones de las derivadas segundas y la covariación a la deriva de Itô'}>
      {rows.map((row, i) => <g key={row.label}>
        <text x={left} y={i * 45 + 13} fontSize="11" fill="var(--ink-2)">{row.label}</text>
        <text x={right} y={i * 45 + 13} textAnchor="end" fontSize="11" fill="var(--ink)">{num(row.val, 3)}</text>
        <line x1={left} x2={right} y1={i * 45 + 28} y2={i * 45 + 28} stroke="var(--line)" />
        <line x1={r2(middle)} x2={r2(middle)} y1={i * 45 + 20} y2={i * 45 + 36} stroke="var(--ink-2)" />
        <rect x={r2(Math.min(middle, x(row.val)))} y={i * 45 + 22} width={r2(Math.abs(x(row.val) - middle))} height={12} fill={row.color} />
      </g>)}
    </svg>
  </div>;
}

export default function CorrelatedIto2D({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [kind, setKind] = useState<FunctionKind>('product');
  const [rho, setRho] = useState(INITIAL_RHO);
  const [h, setH] = useState(INITIAL_H);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const pairs = useMemo(() => makePairs(seed), [seed]);
  const drift = localDrift(kind, rho);
  const experiment = useMemo(() => evaluate(kind, rho, h, pairs), [kind, rho, h, pairs]);
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.3rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia ρ, la función y el paso. Compara la deriva local con su promedio a paso finito y la simulación.")} onReset={() => { setKind('product'); setRho(INITIAL_RHO); setH(INITIAL_H); setSeed(INITIAL_SEED); }} controls={<>
    <Select label={tr("Función f(X,Y)")} value={kind} onChange={setKind} options={[{ value: 'product', label: tr("Producto XY") }, { value: 'ratio', label: tr("Cociente X / exp(Y)") }, { value: 'norm', label: tr("Norma regularizada") }]} />
    <Slider label={tr("Correlación ρ")} value={rho} min={-1} max={1} step={0.1} onChange={setRho} />
    <Slider label={tr("Duración del paso h")} value={h} min={0.01} max={0.5} step={0.01} onChange={setH} />
    <Button onClick={() => setSeed((previous) => previous + 1)}>{""}{tr("Nueva muestra")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Deriva local de Itô")} value={num(drift.total, 3)} />
    <Readout label={tr("Referencia a paso h")} value={num(experiment.reference, 3)} />
    <Readout label={tr("Monte Carlo a paso h")} value={num(experiment.average, 3)} />
    <Readout label={tr("Error estándar Monte Carlo")} value={num(experiment.standardError, 3)} />
    <Readout label={tr("Pares independientes")} value={String(PAIRS)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={paragraph}>{""}{tr("Partimos de X₀ = 1, Y₀ = 0,5. La nube muestra hasta 240 incrementos normalizados, limitados a tres desviaciones por eje; su inclinación cambia con ρ. Cada componente tiene varianza h y covarianza ρh; ρ = ±1 también es válido, aunque la nube quede en una recta.")}{""}</p>
    <Scatter locale={locale} pairs={pairs} rho={rho} />
    <p style={paragraph}>{""}{tr("En el punto inicial, el término dt de Itô es fxx/2 + fyy/2 + ρfxy. El eje central de las barras representa cero: las contribuciones pueden tener signos distintos.")}{""}</p>
    <DriftBars locale={locale} drift={drift} />
    <p style={paragraph}>{""}{tr("Usamos X = 1 + W¹ y Y = 0,5 + W², brownianos con covariación [W¹,W²]ₜ = ρt. Las funciones son XY, X/exp(Y) y √(X²+Y²+0,7²). El denominador exponencial siempre es positivo y la norma regularizada es suave también en el origen.")}{""}</p>
    <p style={paragraph}>{""}{tr("La referencia a paso h es E[(f(Xₕ,Yₕ)−f(X₀,Y₀))/h], que puede diferir de la deriva local para h positivo. Se calcula exactamente para producto y cociente; para la norma se aproxima con cuadratura de Simpson bidimensional normalizada en [−6,6]², con 120 subintervalos por eje. La nube y Monte Carlo usan la misma semilla; cada par de incrementos opuestos cuenta como una unidad independiente, y el error estándar se calcula entre los")}{" "}{PAIRS} {""}{tr("pares. La fluctuación no tiene por qué quedar dentro de un margen prefijado.")}{""}</p>
  </Widget>;
}
