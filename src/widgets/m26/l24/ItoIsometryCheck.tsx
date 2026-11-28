import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Readout, Select, Slider, Widget, num, r2, rng, useNarrow, useWidth } from '@/widgets/kit';

const PATHS = 3000;
const MAX_STEPS = 256;
const INITIAL_SEED = 2624;
const INITIAL_POWER = 6;
type Integrand = 'brownian' | 'time' | 'sign' | 'exponential';
type PathData = { brownian: Float64Array[] };
type Result = { integrals: number[]; mean: number; variance: number; secondMoment: number; energy: number; difference: number; meanSe: number; differenceSe: number; theoretical: number };

/** Mallas anidadas de 3000 brownianos estándar independientes en [0,1]. */
export function simulatePaths(seed: number): PathData {
  const random = rng(seed);
  const brownian = Array.from({ length: PATHS }, () => {
    const path = new Float64Array(MAX_STEPS + 1);
    for (let i = 1; i <= MAX_STEPS; i++) path[i] = path[i - 1] + random.normal() / Math.sqrt(MAX_STEPS);
    return path;
  });
  return { brownian };
}

/** E Σ H(tᵢ)² Δt para el integrando simple de la malla concreta. */
export function exactDiscreteEnergy(mode: Integrand, steps: number): number {
  if (mode === 'brownian') return (steps - 1) / (2 * steps);
  if (mode === 'time') return (steps - 1) * (2 * steps - 1) / (6 * steps * steps);
  if (mode === 'sign') return (steps - 1) / steps;
  return Math.expm1(2) / (steps * Math.expm1(2 / steps));
}

export function evaluateIto(data: PathData, mode: Integrand, steps: number): Result {
  const stride = MAX_STEPS / steps, dt = 1 / steps;
  const integrals: number[] = [], energies: number[] = [];
  let sum = 0, sumSquares = 0, sumEnergy = 0;
  for (const path of data.brownian) {
    let integral = 0, energy = 0;
    for (let i = 0; i < steps; i++) {
      const b = path[i * stride], t = i * dt;
      const h = mode === 'brownian' ? b : mode === 'time' ? t : mode === 'sign' ? Math.sign(b) : Math.exp(b);
      integral += h * (path[(i + 1) * stride] - b);
      energy += h * h * dt;
    }
    integrals.push(integral); energies.push(energy);
    sum += integral; sumSquares += integral * integral; sumEnergy += energy;
  }
  const n = data.brownian.length, mean = sum / n, secondMoment = sumSquares / n, energy = sumEnergy / n;
  const variance = Math.max(0, (sumSquares - n * mean * mean) / (n - 1));
  const difference = secondMoment - energy;
  const diffVariance = integrals.reduce((total, x, i) => total + (x * x - energies[i] - difference) ** 2, 0) / (n - 1);
  return { integrals, mean, variance, secondMoment, energy, difference, meanSe: Math.sqrt(variance / n), differenceSe: Math.sqrt(diffVariance / n), theoretical: exactDiscreteEnergy(mode, steps) };
}

function Histogram({ values, locale }: { values: number[]; locale: Locale }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const narrow = useNarrow();
  const sorted = [...values].sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * 0.005)], high = sorted[Math.floor(sorted.length * 0.995)];
  const bins = Array(25).fill(0) as number[];
  let outside = 0;
  for (const value of values) {
    if (value < low || value > high) outside++;
    else bins[Math.min(bins.length - 1, Math.floor((value - low) / (high - low) * bins.length))]++;
  }
  const height = narrow ? 180 : 210, left = 38, right = 15, top = 12, bottom = 30;
  const w = width - left - right, h = height - top - bottom, max = Math.max(...bins, 1);
  return <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${locale === "en" ? "Histogram of simulated integrals" : "Histograma de las integrales simuladas"}; ${outside} ${locale === "en" ? "paths fall outside the displayed interval" : "trayectorias quedan fuera del intervalo mostrado"}`}>
      {bins.map((count, i) => <rect key={i} x={r2(left + i * w / bins.length + 0.7)} y={r2(top + h * (1 - count / max))} width={r2(Math.max(0, w / bins.length - 1.4))} height={r2(h * count / max)} fill="var(--viz-1)" />)}
      <line x1={left} x2={r2(left + w)} y1={r2(top + h)} y2={r2(top + h)} stroke="var(--line-strong)" />
      <text x={left - 5} y={top + 5} textAnchor="end" fontSize="10" fill="var(--ink-2)">{max}</text>
      {[low, (low + high) / 2, high].map((v, i) => <text key={i} x={r2(left + i * w / 2)} y={height - 10} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} fontSize="10" fill="var(--ink-2)">{num(v, 2)}</text>)}
    </svg>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', textAlign: 'center' }}>{locale === 'en' ? 'Discrete integral · outside window:' : 'Integral discreta · fuera de la ventana:'} {outside} de {values.length}</div>
  </div>;
}

function Comparison({ result, locale }: { result: Result; locale: Locale }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const rows = [
    { label: locale === 'en' ? 'Mean I²' : 'Media de I²', value: result.secondMoment, color: 'var(--viz-1)' },
    { label: locale === 'en' ? 'Mean energy' : 'Media de la energía', value: result.energy, color: 'var(--viz-3)' },
    { label: locale === 'en' ? 'Theoretical grid expectation' : 'Esperanza teórica en la malla', value: result.theoretical, color: 'var(--ink-2)' },
  ];
  const max = Math.max(...rows.map((row) => row.value), 1e-12), w = width - 24;
  return <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
    <svg width={width} height={133} viewBox={`0 0 ${width} 133`} role="img" aria-label={locale === 'en' ? 'Comparison of sample second moment, sample energy and theoretical expectation' : 'Comparación de segundo momento muestral, energía muestral y esperanza teórica'}>
      {rows.map((row, i) => <g key={row.label}>
        <text x={0} y={i * 43 + 13} fontSize="11" fill="var(--ink-2)">{row.label}</text>
        <text x={width - 1} y={i * 43 + 13} textAnchor="end" fontSize="11" fill="var(--ink)">{num(row.value, 3)}</text>
        <rect x={0} y={i * 43 + 20} width={r2(w * row.value / max)} height={12} fill={row.color} />
      </g>)}
    </svg>
  </div>;
}

export default function ItoIsometryCheck({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [mode, setMode] = useState<Integrand>('brownian');
  const [power, setPower] = useState(INITIAL_POWER);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const paths = useMemo(() => simulatePaths(seed), [seed]);
  const steps = 2 ** power;
  const result = useMemo(() => evaluateIto(paths, mode, steps), [paths, mode, steps]);
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.3rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia el integrando y la malla; compara la energía con el segundo momento y vuelve a simular.")} onReset={() => { setMode('brownian'); setPower(INITIAL_POWER); setSeed(INITIAL_SEED); }} controls={<>
    <Select label={tr("Integrando Hₜ")} value={mode} onChange={setMode} options={[{ value: 'brownian', label: 'Bₜ' }, { value: 'time', label: 't' }, { value: 'sign', label: tr("signo(Bₜ)") }, { value: 'exponential', label: 'exp(Bₜ)' }]} />
    <Slider label={tr("Intervalos de la malla, 2ᵏ")} value={power} min={3} max={8} step={1} onChange={setPower} format={(value) => String(2 ** value)} />
    <Button onClick={() => setSeed((previous) => previous + 1)}>{""}{tr("Nueva muestra")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Media de I")} value={num(result.mean, 3)} />
    <Readout label={tr("Error estándar de la media")} value={num(result.meanSe, 3)} />
    <Readout label={tr("Varianza muestral de I")} value={num(result.variance, 3)} />
    <Readout label={tr("Diferencia I² menos energía")} value={num(result.difference, 3)} />
    <Readout label={tr("Error estándar de la diferencia")} value={num(result.differenceSe, 3)} />
    <Readout label={tr("Trayectorias")} value={String(PATHS)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={paragraph}>{""}{tr("Cada barra cuenta trayectorias según el valor de I = Σ H(tᵢ) ΔBᵢ, evaluando H en el extremo izquierdo. La ventana recorta aproximadamente el 0,5 % de las observaciones en cada cola para que se vea el cuerpo; todos los valores, también los extremos, participan en las cifras.")}{""}</p>
    <Histogram locale={locale} values={result.integrals} />
    <p style={paragraph}>{""}{tr("La isometría dice que E(I²) = E Σ H(tᵢ)² Δt para esta suma discreta adaptada. Compara las dos medias empíricas y su referencia teórica; no tienen que coincidir exactamente en una muestra finita.")}{""}</p>
    <Comparison locale={locale} result={result} />
    <p style={paragraph}>{""}{tr("La varianza muestral resta el cuadrado de la media y usa divisor n−1; la barra azul usa el segundo momento sin centrar. La diferencia y su error estándar se calculan por parejas I² − ΣH²Δt en cada trayectoria. La media teórica de I es cero, pero una media simulada puede alejarse de cero por azar; ningún error estándar es una garantía para una muestra particular.")}{""}</p>
    <p style={paragraph}>{""}{tr("Modelo:")}{" "}{PATHS} {""}{tr("brownianos estándar independientes en [0,1], generados con")}{" "}{MAX_STEPS} {""}{tr("incrementos N(0,1/")}{""}{MAX_STEPS}{""}{tr("); las mallas gruesas conservan esos nodos. H se calcula antes del incremento. Usamos signo(0) = 0; por ello, con una malla finita, la energía teórica del signo es (n−1)/n y tiende a 1. Para exp(Bₜ), E∫₀¹ exp(2Bₜ)dt = (e²−1)/2 es finita, pero sus colas producen fluctuaciones grandes y los errores estándar estimados pueden ser inestables. Las barras usan la esperanza exacta de la suma en la malla elegida, no su límite continuo.")}{""}</p>
  </Widget>;
}
