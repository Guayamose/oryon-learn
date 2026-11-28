import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useMemo, useState } from 'react';
import { Slider, Widget, num, pct, r2, rng } from '@/widgets/kit';

const PROBABILITIES = [0.4, 0.25, 0.15, 0.12, 0.08];
const REPLICATES = 4096;
const SHOWN = 200;
const VERTICES = PROBABILITIES.map((_, i) => {
  const angle = -Math.PI / 2 + i * 2 * Math.PI / 5;
  return [220 + 112 * Math.cos(angle), 145 + 112 * Math.sin(angle)] as const;
});

type Simulation = { points: [number, number][]; variance: number; mean: number; sharp: number };

function simulate(noise: number[][], temperature: number): Simulation {
  let mean = 0;
  let sumSquares = 0;
  let sharp = 0;
  const points: [number, number][] = [];
  noise.forEach((gumbels, i) => {
    const logits = gumbels.map((g, k) => (Math.log(PROBABILITIES[k]) + g) / temperature);
    const largest = Math.max(...logits);
    const weights = logits.map((x) => Math.exp(x - largest));
    const total = weights.reduce((a, b) => a + b, 0);
    const y = weights.map((w) => w / total);
    const gradient = y[0] * (1 - y[0]) / temperature;
    const delta = gradient - mean;
    mean += delta / (i + 1);
    sumSquares += delta * (gradient - mean);
    if (Math.max(...y) > 0.9) sharp++;
    if (i < SHOWN) {
      points.push([
        y.reduce((s, value, k) => s + value * VERTICES[k][0], 0),
        y.reduce((s, value, k) => s + value * VERTICES[k][1], 0),
      ]);
    }
  });
  return { points, mean, variance: sumSquares / (noise.length - 1), sharp: sharp / noise.length };
}

/** Muestra el compromiso entre muestras casi categóricas y varianza del gradiente relajado. */
export default function GumbelTemperature({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [step, setStep] = useState(0);
  const [noise, setNoise] = useState<number[][] | null>(null);
  useEffect(() => {
    const random = rng(2027);
    setNoise(Array.from({ length: REPLICATES }, () => PROBABILITIES.map(() => {
      const u = Math.max(1e-12, Math.min(1 - 1e-12, random.uniform()));
      return -Math.log(-Math.log(u));
    })));
  }, []);
  const temperature = 10 ** (step / 20);
  const result = useMemo(() => noise ? simulate(noise, temperature) : null, [noise, temperature]);
  const discreteGradient = PROBABILITIES[0] * (1 - PROBABILITIES[0]);

  return <Widget locale={locale}
    hint={tr("Enfría la distribución y compara la concentración junto a los vértices con la varianza del gradiente.")}
    onReset={() => setStep(0)}
    controls={<Slider label={tr("Temperatura τ")} value={step} min={-20} max={14} step={1} onChange={setStep} format={(v) => num(10 ** (v / 20), 2)} />}
    readouts={result && <div style={{ display: 'grid', gap: '0.65rem', fontSize: 'var(--text-sm)', minWidth: 0 }}>
      <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Varianza del gradiente")}{""}</span><br /><strong>{num(result.variance, 6)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Gradiente medio relajado")}{""}</span><br /><strong>{num(result.mean, 4)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Gradiente categórico exacto")}{""}</span><br /><strong>{num(discreteGradient, 4)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Muestras con máximo > 0,9")}{""}</span><br /><strong>{pct(result.sharp, 1)}</strong></div>
    </div>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ margin: '0 0 0.5rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
        {"\n        "}{tr("Cinco categorías con probabilidades 0,40, 0,25, 0,15, 0,12 y 0,08. Cada punto es una muestra relajada; los vértices representan categorías puras.")}{"\n      "}</p>
      <svg viewBox="0 0 440 285" role="img" aria-label={tr("Proyección de muestras del símplex de cinco categorías sobre un pentágono")} style={{ width: '100%', maxHeight: 300, display: 'block' }}>
        <polygon points={VERTICES.map(([x, y]) => `${r2(x)},${r2(y)}`).join(' ')} fill="var(--surface-2)" stroke="var(--viz-axis)" strokeWidth="1.5" />
        {result?.points.map(([x, y], i) => <circle key={i} cx={r2(x)} cy={r2(y)} r="2.5" fill="var(--viz-1)" fillOpacity="0.75" />)}
        {VERTICES.map(([x, y], i) => <g key={i}>
          <circle cx={r2(x)} cy={r2(y)} r="5" fill={`var(--viz-${i + 1})`} />
          <text x={r2(220 + (x - 220) * 1.19)} y={r2(145 + (y - 145) * 1.19)} textAnchor="middle" dominantBaseline="middle" fill="var(--ink)" fontSize="13">{i + 1}</text>
        </g>)}
      </svg>
      <p style={{ margin: '0.3rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        {"\n        "}{tr("Se proyectan 200 de las")}{" "}{REPLICATES} {" "}{tr("muestras como combinaciones de los cinco vértices: la proyección a dos dimensiones no es única. Cada temperatura reutiliza los mismos ruidos Gumbel (semilla 2027). La varianza muestral usa las")}{" "}{REPLICATES} {" "}{tr("réplicas y divisor N−1. Para la función f(y) = y₁ se deriva respecto al primer logit: y₁(1−y₁)/τ. La media estima el gradiente del objetivo relajado; el valor categórico exacto es π₁(1−π₁). Su diferencia incluye sesgo de relajación y error Monte Carlo.")}{"\n      "}</p>
    </div>
  </Widget>;
}
