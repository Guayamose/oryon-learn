import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useMemo, useState } from 'react';
import { Histogram, LineChart, Select, Slider, Widget, num, rng, type Series } from '@/widgets/kit';

type FunctionKey = 'linear' | 'square' | 'sine' | 'constant';
const SAMPLE_COUNTS = [1, 2, 4, 8, 16, 32, 64, 128, 256];
const REPETITIONS = 256;

function f(key: FunctionKey, z: number): number {
  if (key === 'linear') return z;
  if (key === 'square') return z * z;
  if (key === 'sine') return Math.sin(z);
  return 1;
}
function derivative(key: FunctionKey, z: number): number {
  if (key === 'linear') return 1;
  if (key === 'square') return 2 * z;
  if (key === 'sine') return Math.cos(z);
  return 0;
}

/** Momentos exactos para una muestra, con q=N(mu,sigma²) y score sin baseline. */
function exact(key: FunctionKey, mu: number, sigma: number) {
  const s2 = sigma * sigma;
  if (key === 'constant') return { gradient: 0, path: 0, score: 1 / s2 };
  if (key === 'linear') return { gradient: 1, path: 0, score: 2 + mu * mu / s2 };
  if (key === 'square') return { gradient: 2 * mu, path: 4 * s2, score: mu ** 4 / s2 + 14 * mu * mu + 15 * s2 };
  const mean = Math.exp(-s2 / 2) * Math.cos(mu);
  const c = Math.cos(2 * mu) * Math.exp(-2 * s2);
  return {
    gradient: mean,
    path: Math.max(0, (1 + c) / 2 - mean * mean),
    score: Math.max(0, (1 - c * (1 - 4 * s2)) / (2 * s2) - mean * mean),
  };
}

function simulate(key: FunctionKey, mu: number, sigma: number, n: number) {
  const random = rng(427);
  const path: number[] = [];
  const score: number[] = [];
  for (let trial = 0; trial < REPETITIONS; trial++) {
    let totalPath = 0;
    let totalScore = 0;
    for (let i = 0; i < n; i++) {
      const epsilon = random.normal();
      const z = mu + sigma * epsilon;
      totalPath += derivative(key, z);
      totalScore += f(key, z) * epsilon / sigma;
    }
    path.push(totalPath / n);
    score.push(totalScore / n);
  }
  const stats = (values: number[]) => {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1);
    return { mean, variance };
  };
  return { path, score, pathStats: stats(path), scoreStats: stats(score) };
}

export default function ReparamVarianceRace({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [key, setKey] = useState<FunctionKey>('square');
  const [mu, setMu] = useState(0.8);
  const [sigma, setSigma] = useState(0.7);
  const [index, setIndex] = useState(4);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const n = SAMPLE_COUNTS[index];
  const moments = exact(key, mu, sigma);
  const sim = useMemo(() => simulate(key, mu, sigma, n), [key, mu, sigma, n]);
  const series: Series[] = [
    { name: tr("REINFORCE sin baseline"), color: 'var(--viz-2)', points: SAMPLE_COUNTS.map((k): [number, number] => [k, moments.score / k]) },
    ...(moments.path > 0 ? [{ name: tr("Reparametrización"), color: 'var(--viz-1)', points: SAMPLE_COUNTS.map((k): [number, number] => [k, moments.path / k]) }] : []),
  ];
  const positive = series.flatMap((s) => s.points.map((p) => p[1])).filter((v) => v > 0);
  const yMin = Math.max(1e-12, Math.min(...positive) / 2);
  const yMax = Math.max(...positive) * 2;
  const extent = [...sim.path, ...sim.score, moments.gradient];
  const lo = Math.min(...extent);
  const hi = Math.max(...extent);
  const margin = Math.max(0.1, (hi - lo) * 0.05);
  const domain: [number, number] = [lo - margin, hi + margin];

  return (
    <Widget locale={locale}
      hint={tr("Compara las varianzas para distintas funciones y N. Prueba seno con media 0 y desviación 2: la ventaja no es universal.")}
      onReset={() => { setKey('square'); setMu(0.8); setSigma(0.7); setIndex(4); }}
      controls={<>
        <Select label={tr("Función f(z)")} value={key} onChange={setKey} options={[
          { value: 'linear', label: 'z' }, { value: 'square', label: 'z²' },
          { value: 'sine', label: tr("sen(z)") }, { value: 'constant', label: '1' },
        ]} />
        <Slider label={tr("Media μ")} value={mu} min={-2} max={2} step={0.1} onChange={setMu} />
        <Slider label={tr("Desviación σ")} value={sigma} min={0.25} max={2} step={0.05} onChange={setSigma} />
        <Slider label={tr("Muestras por estimación N")} value={index} min={0} max={8} step={1} onChange={setIndex} format={(i) => String(SAMPLE_COUNTS[i])} />
      </>}
      readouts={<div style={{ display: 'grid', gap: '0.5rem', color: 'var(--ink)', fontSize: 'var(--text-sm)', minWidth: 0 }}>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Gradiente exacto")}{""}</span><br /><strong>{num(moments.gradient, 4)}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Varianza exacta: reparametrización")}{""}</span><br /><strong>{num(moments.path / n, 6)}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Varianza exacta: REINFORCE")}{""}</span><br /><strong>{num(moments.score / n, 6)}</strong></div>
      </div>}
    >
      <div style={{ padding: '0.25rem', minWidth: 0 }}>
        <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Para Z = μ + σε y ε normal estándar, comparamos")}{" "}<span style={{ whiteSpace: 'nowrap' }}>f′(Z)</span> {" "}{tr("con")}{" "}<span style={{ whiteSpace: 'nowrap' }}>f(Z)ε/σ</span>{""}{tr(". Cada estimación promedia N muestras independientes; REINFORCE no usa baseline.")}{"\n        "}</p>
        <div style={{ fontWeight: 650, fontSize: 'var(--text-sm)', color: 'var(--ink)' }}>{""}{tr("Varianza exacta del promedio")}{""}</div>
        <LineChart series={series} x={{ label: tr("Muestras N"), domain: [1, 256], log: true }} y={{ label: tr("Varianza"), domain: [yMin, yMax], log: true }} height={230} marker={n} endDots={false} />
        {moments.path === 0 && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.1rem 0 0.5rem' }}>{""}{tr("La única curva es REINFORCE. La varianza de reparametrización es exactamente cero y no aparece en el eje logarítmico.")}{""}</p>}
        <div style={{ fontWeight: 650, fontSize: 'var(--text-sm)', color: 'var(--ink)', margin: '0.6rem 0 0.35rem' }}>{""}{tr("Distribución de")}{" "}{REPETITIONS} {" "}{tr("estimaciones simuladas")}{""}</div>
        {mounted ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))', gap: '0.5rem' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Reparametrización: media")}{" "}{num(sim.pathStats.mean, 3)}{""}{tr(", varianza muestral")}{" "}{num(sim.pathStats.variance, 4)}</div>
            <Histogram values={sim.path} bins={20} domain={domain} color="var(--viz-1)" x={{ label: tr("Gradiente estimado") }} height={180} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("REINFORCE: media")}{" "}{num(sim.scoreStats.mean, 3)}{""}{tr(", varianza muestral")}{" "}{num(sim.scoreStats.variance, 4)}</div>
            <Histogram values={sim.score} bins={20} domain={domain} color="var(--viz-2)" x={{ label: tr("Gradiente estimado") }} height={180} />
          </div>
        </div> : <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Preparando las simulaciones reproducibles…")}{""}</p>}
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
          {"\n          "}{tr("Las curvas se calculan con momentos gaussianos exactos y varianza dividida por N. Los histogramas son una simulación reproducible con semilla 427: cada par de estimaciones comparte los mismos ε, pero sus N muestras son independientes. Sus varianzas muestrales fluctúan. Se deriva respecto de μ manteniendo σ fija; una baseline apropiada puede reducir la varianza de REINFORCE.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
