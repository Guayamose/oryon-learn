import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useState } from 'react';
import { LineChart, Slider, Widget, num, rng, type Series } from '@/widgets/kit';

const KS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
const REPLICATES = 8192;

type Result = { k: number; mean: number; sd: number; snr: number };

/** Procesa réplicas completas por lotes; cambiar el reparto no cambia la secuencia aleatoria. */
function createSimulation(mu: number) {
  const random = rng(871);
  const means = KS.map(() => 0);
  const squared = KS.map(() => 0);
  let trial = 0;

  const runBatch = (maxTrials: number, budgetMs: number) => {
    const deadline = performance.now() + budgetMs;
    const start = trial;
    const end = Math.min(REPLICATES, trial + maxTrials);
    while (trial < end && (trial === start || performance.now() < deadline)) {
      trial++;
      let maxLog = -Infinity;
      let sumWeight = 0;
      let sumGradient = 0;
      let index = 0;
      for (let k = 1; k <= KS[KS.length - 1]; k++) {
        const epsilon = random.normal();
        const z = mu + epsilon;
        // Las constantes de normalización comunes se cancelan al normalizar los pesos.
        const logWeight = -0.5 * z * z - 0.5 * (1 - z) ** 2 + 0.5 * epsilon * epsilon;
        const derivative = 1 - 2 * z;
        if (logWeight > maxLog) {
          const ratio = Math.exp(maxLog - logWeight);
          sumWeight = sumWeight * ratio + 1;
          sumGradient = sumGradient * ratio + derivative;
          maxLog = logWeight;
        } else {
          const weight = Math.exp(logWeight - maxLog);
          sumWeight += weight;
          sumGradient += weight * derivative;
        }
        if (k === KS[index]) {
          const gradient = sumGradient / sumWeight;
          const delta = gradient - means[index];
          means[index] += delta / trial;
          squared[index] += delta * (gradient - means[index]);
          index++;
        }
      }
    }
    return trial;
  };
  const result = (): Result[] => KS.map((k, i) => {
    const sd = Math.sqrt(squared[i] / (REPLICATES - 1));
    return { k, mean: means[i], sd, snr: Math.abs(means[i]) / sd };
  });
  return { runBatch, result };
}

/** Coeficiente de la aproximación SNR ≈ c/sqrt(K), válida para K grande. */
function asymptoticCoefficient(mu: number): number {
  const tiltedMean = (2 - mu) / 3;
  const expectedSquareWeight = 2 / Math.sqrt(3) * Math.exp(-0.5 + mu * mu / 2 + 1.5 * tiltedMean ** 2);
  const tiltedGradient = (2 * mu - 1) / 3;
  return Math.sqrt(expectedSquareWeight) * Math.abs(tiltedGradient) / Math.sqrt(tiltedGradient ** 2 + 4 / 3);
}

export default function EncoderSnr({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [mu, setMu] = useState(-0.5);
  const [index, setIndex] = useState(4);
  const [results, setResults] = useState<Result[] | null>(null);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    setResults(null);
    setProgress(0);
    let frame = 0;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const simulation = createSimulation(mu);
      const advance = () => {
        if (cancelled) return;
        const completed = simulation.runBatch(64, 6);
        setProgress(completed);
        if (completed === REPLICATES) setResults(simulation.result());
        else frame = window.requestAnimationFrame(advance);
      };
      frame = window.requestAnimationFrame(advance);
    }, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
    };
  }, [mu]);
  const k = KS[index];
  const result = results?.[index];
  const c = asymptoticCoefficient(mu);
  const noise = 1 / Math.sqrt(REPLICATES);
  const series: Series[] = results ? [
    { name: tr("SNR estimada"), color: 'var(--viz-1)', points: results.filter((r) => r.snr > 0).map((r): [number, number] => [r.k, r.snr]) },
    ...(c > 0 ? [{ name: tr("Aproximación para K grande"), color: 'var(--viz-2)', dashed: true, points: KS.filter((v) => v >= 16).map((v): [number, number] => [v, c / Math.sqrt(v)]) }] : []),
    { name: tr("Incertidumbre MC orientativa"), color: 'var(--ink-3)', dashed: true, points: KS.map((v): [number, number] => [v, noise]) },
  ] : [];
  const allValues = series.flatMap((s) => s.points.map((p) => p[1])).filter((v) => v > 0);
  const low = allValues.length ? Math.max(1e-6, Math.min(...allValues) / 2) : 0.001;
  const high = allValues.length ? Math.max(...allValues) * 2 : 2;

  return (
    <Widget locale={locale}
      hint={tr("Aumenta K y compara la media con su desviación. Mueve μ; cerca de la posterior la señal es tan pequeña que la simulación necesita más repeticiones.")}
      onReset={() => { setMu(-0.5); setIndex(4); }}
      controls={<>
        <Slider label={tr("Media de la propuesta μ")} value={mu} min={-1.5} max={1.5} step={0.1} onChange={setMu} />
        <Slider label={tr("Muestras de importancia K")} value={index} min={0} max={KS.length - 1} step={1} onChange={setIndex} format={(i) => String(KS[i])} />
      </>}
      readouts={result && <div style={{ display: 'grid', gap: '0.5rem', fontSize: 'var(--text-sm)', minWidth: 0 }}>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Media del gradiente")}{""}</span><br /><strong>{num(result.mean, 4)}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Desviación del gradiente")}{""}</span><br /><strong>{num(result.sd, 4)}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("SNR estimada")}{""}</span><br /><strong>{num(result.snr, 4)}</strong></div>
        <div><span style={{ color: 'var(--ink-2)' }}>{""}{tr("Error estándar de la media")}{""}</span><br /><strong>{num(result.sd / Math.sqrt(REPLICATES), 4)}</strong></div>
      </div>}
    >
      <div style={{ padding: '0.25rem', minWidth: 0 }}>
        <p style={{ margin: '0 0 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Modelo: Z tiene prior normal estándar, X dado Z es normal con media Z y varianza 1, y observamos X = 1. La propuesta es q(Z) = N(μ, 1); la posterior exacta es N(0.5, 0.5).")}{"\n        "}</p>
        {results ? <LineChart series={series} x={{ label: tr("Muestras K"), domain: [1, 1024], log: true }} y={{ label: 'SNR', domain: [low, high], log: true }} marker={k} height={260} endDots={false} />
          : <div style={{ minHeight: 260, display: 'grid', placeItems: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Calculando las réplicas reproducibles:")}{" "}{progress} / {REPLICATES}</div>}
        <p style={{ margin: '0.3rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
          {"\n          "}{tr("Cada punto resume")}{" "}{REPLICATES} {" "}{tr("réplicas con semilla 871 del gradiente reparametrizado de la cota IWAE respecto de μ. Su señal es el valor absoluto de la media y su ruido, la desviación estándar; los valores de K de una misma réplica comparten prefijos. La línea discontinua de referencia usa la expansión asintótica de este modelo, no es la SNR exacta para K finito. La línea gris marca 1/√")}{""}{REPLICATES}{""}{tr(", escala orientativa del error Monte Carlo de la SNR, no una cota de confianza. Cuando μ = 0.5 la señal verdadera es cero por simetría y el cociente estimado refleja ruido de simulación.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
