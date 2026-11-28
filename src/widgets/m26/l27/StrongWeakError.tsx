import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, LineChart, Readout, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';

const STEPS = [8, 16, 32, 64, 128];

/** Compara error fuerte y sesgo débil usando incrementos brownianos anidados. */
export default function StrongWeakError({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [samples, setSamples] = useState(1024);
  const [mu, setMu] = useState(0.2);
  const [sigma, setSigma] = useState(0.5);
  const [seed, setSeed] = useState(2702);
  const rows = useMemo(() => {
    const random = rng(seed);
    const sums = STEPS.map(() => ({ squared: 0, diff: 0, diff2: 0 }));
    for (let path = 0; path < samples; path++) {
      const euler = STEPS.map(() => 1), accum = STEPS.map(() => 0);
      let brownian = 0;
      for (let k = 0; k < 128; k++) {
        const dW = random.normal() / Math.sqrt(128);
        brownian += dW;
        STEPS.forEach((n, j) => {
          accum[j] += dW;
          if ((k + 1) % (128 / n) === 0) {
            euler[j] *= 1 + mu / n + sigma * accum[j];
            accum[j] = 0;
          }
        });
      }
      const exact = Math.exp(mu - sigma * sigma / 2 + sigma * brownian);
      euler.forEach((value, j) => {
        const diff = value - exact;
        sums[j].squared += diff * diff;
        sums[j].diff += diff;
        sums[j].diff2 += diff * diff;
      });
    }
    return STEPS.map((n, j) => {
      const signed = sums[j].diff / samples;
      const se = Math.sqrt(Math.max(0, (sums[j].diff2 - samples * signed * signed) / (samples - 1)) / samples);
      return { n, strong: Math.sqrt(sums[j].squared / samples), signed, se,
        bias: Math.abs((1 + mu / n) ** n - Math.exp(mu)) };
    });
  }, [samples, mu, sigma, seed]);
  const points = (f: (row: typeof rows[number]) => number): Vec2[] => rows.map((r) => [Math.log10(1 / r.n), Math.log10(Math.max(f(r), 1e-8))]);
  const last = rows[rows.length - 1];
  return <Widget locale={locale} layout="bottom" hint={tr("Aumenta las muestras y compara el sesgo débil con su ruido Monte Carlo.")} onReset={() => { setSamples(1024); setMu(0.2); setSigma(0.5); setSeed(2702); }}
    controls={<><Slider label={tr("Trayectorias")} value={samples} min={256} max={4096} step={256} onChange={setSamples} />
      <Slider label={tr("Deriva μ")} value={mu} min={0.1} max={0.5} step={0.05} onChange={setMu} format={(v) => num(v, 2)} />
      <Slider label={tr("Difusión σ")} value={sigma} min={0.2} max={0.9} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
      <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nueva muestra")}{""}</Button></>}
    readouts={<><Readout label={tr("Pasos de la malla fina")} value="128" /><Readout label={tr("Error fuerte RMS")} value={num(last.strong, 5)} />
      <Readout label={tr("Sesgo débil exacto")} value={num(last.bias, 6)} /><Readout label={tr("Sesgo emparejado con signo")} value={num(last.signed, 6)} />
      <Readout label={tr("Error estándar del sesgo")} value={num(last.se, 6)} /></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("GBM con X₀=1 y horizonte 1. Las cinco mallas suman los mismos incrementos finos de cada trayectoria; distintas trayectorias reciben ruido independiente. El error fuerte es la raíz de la media del error cuadrático terminal. El sesgo emparejado estima E[X de Euler − X exacto].")}{""}</p>
    <LineChart series={[
      { name: tr("Error fuerte RMS"), points: points((r) => r.strong), color: 'var(--viz-1)' },
      { name: tr("Sesgo débil exacto"), points: points((r) => r.bias), color: 'var(--viz-2)' },
      { name: tr("Sesgo emparejado absoluto"), points: points((r) => Math.abs(r.signed)), color: 'var(--viz-3)' },
      { name: tr("Error estándar emparejado"), points: points((r) => r.se), color: 'var(--viz-4)', dashed: true },
    ]} x={{ label: 'log₁₀ Δt' }} y={{ label: 'log₁₀ error' }} height={250} hover />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El sesgo exacto procede de |(1+μ/n)ⁿ−e^μ|; el ruido Monte Carlo se calcula con las diferencias emparejadas, no con muestras independientes. Si el sesgo es comparable a su error estándar, su valor absoluto puede subir o bajar por azar y una pendiente logarítmica deja de ser fiable. El suelo gráfico 10⁻⁸ evita logaritmos de cero.")}{""}</p>
  </Widget>;
}
