import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, LineChart, Plot, Readout, Slider, Widget, num, pct, rng, type Vec2 } from '@/widgets/kit';

const S0 = 100;
const PATHS = 2000;
const STEPS = 64;
const INITIAL_SEED = 2625;

/** Aproximación de la distribución normal estándar, error absoluto inferior a 7,5e-8. */
function normalCdf(x: number): number {
  if (x === 0) return 0.5;
  const a = Math.abs(x), t = 1 / (1 + 0.2316419 * a);
  const tail = Math.exp(-a * a / 2) / Math.sqrt(2 * Math.PI) * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - tail : tail;
}

/** Muestras brownianas estándar en malla; se reutilizan al modificar parámetros. */
export function brownianSamples(seed: number): Float64Array[] {
  const random = rng(seed);
  return Array.from({ length: PATHS }, () => {
    const path = new Float64Array(STEPS + 1);
    for (let j = 1; j <= STEPS; j++) path[j] = path[j - 1] + random.normal() / Math.sqrt(STEPS);
    return path;
  });
}

function summarize(paths: Float64Array[], mu: number, sigma: number, horizon: number) {
  const sampleMean: Vec2[] = [], sampleMedian: Vec2[] = [], theoryMean: Vec2[] = [], theoryMedian: Vec2[] = [], sampleBelow: Vec2[] = [], theoryBelow: Vec2[] = [];
  const examples: Vec2[][] = Array.from({ length: 12 }, () => []);
  let finalMeanSe = 0, finalBelowSe = 0;
  const drift = mu - sigma * sigma / 2;
  for (let j = 0; j <= STEPS; j++) {
    const t = horizon * j / STEPS;
    const values = paths.map((path) => S0 * Math.exp(drift * t + sigma * Math.sqrt(horizon) * path[j]));
    let sum = 0, squares = 0, below = 0;
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      sum += v; squares += v * v;
      if (v < S0) below++;
      if (i < examples.length) examples[i].push([t, v]);
    }
    values.sort((a, b) => a - b);
    const mean = sum / PATHS, med = (values[PATHS / 2 - 1] + values[PATHS / 2]) / 2, frac = below / PATHS;
    const prob = t === 0 ? 0 : sigma === 0 ? (mu < 0 ? 1 : 0) : normalCdf(-drift * Math.sqrt(t) / sigma);
    sampleMean.push([t, mean]); sampleMedian.push([t, med]); theoryMean.push([t, S0 * Math.exp(mu * t)]); theoryMedian.push([t, S0 * Math.exp(drift * t)]);
    sampleBelow.push([t, frac]); theoryBelow.push([t, prob]);
    if (j === STEPS) {
      finalMeanSe = Math.sqrt(Math.max(0, (squares - PATHS * mean * mean) / (PATHS - 1)) / PATHS);
      finalBelowSe = Math.sqrt(frac * (1 - frac) / PATHS);
    }
  }
  return { examples, sampleMean, sampleMedian, theoryMean, theoryMedian, sampleBelow, theoryBelow, finalMeanSe, finalBelowSe };
}

/** Compara la media, la mediana y la probabilidad de terminar bajo S₀ en un GBM exacto. */
export default function GBMMeanVsMedian({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [mu, setMu] = useState(0.05);
  const [sigma, setSigma] = useState(0.4);
  const [horizon, setHorizon] = useState(10);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const brownian = useMemo(() => brownianSamples(seed), [seed]);
  const result = useMemo(() => summarize(brownian, mu, sigma, horizon), [brownian, mu, sigma, horizon]);
  const drift = mu - sigma * sigma / 2;
  const last = STEPS;
  const ymax = Math.max(S0, ...result.examples.flatMap((path) => path.map((p) => p[1]))) * 1.08;
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia μ y σ: busca cuándo sube la media mientras baja la mediana; observa qué ocurre con σ=0.")}
    onReset={() => { setMu(0.05); setSigma(0.4); setHorizon(10); setSeed(INITIAL_SEED); }}
    controls={<>
      <Slider label={tr("Deriva μ")} value={mu} min={-0.1} max={0.2} step={0.01} onChange={setMu} format={(v) => num(v, 2)} />
      <Slider label={tr("Volatilidad σ")} value={sigma} min={0} max={0.8} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} />
      <Slider label={tr("Horizonte T")} value={horizon} min={1} max={20} step={1} onChange={setHorizon} />
      <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nuevas trayectorias")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Tasa de log S")} value={num(drift, 4)} />
      <Readout label={tr("Media empírica al final")} value={num(result.sampleMean[last][1], 2)} />
      <Readout label={tr("Error estándar de media")} value={num(result.finalMeanSe, 2)} />
      <Readout label={tr("Media teórica al final")} value={num(result.theoryMean[last][1], 2)} />
      <Readout label={tr("Mediana empírica al final")} value={num(result.sampleMedian[last][1], 2)} />
      <Readout label={tr("Mediana teórica al final")} value={num(result.theoryMedian[last][1], 2)} />
      <Readout label={tr("Bajo 100: muestra")} value={pct(result.sampleBelow[last][1])} />
      <Readout label={tr("Error estándar de fracción")} value={pct(result.finalBelowSe)} />
      <Readout label={tr("Bajo 100: teoría")} value={pct(result.theoryBelow[last][1])} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Simulamos exactamente en 65 fechas")}{" "}{PATHS} {""}{tr("trayectorias de S(t)=100 exp[(μ−σ²/2)t+σB(t)]. Estas doce muestran solo una parte de la muestra; las curvas entre nodos son interpolaciones.")}{""}</p>
    <Legend items={[{ label: tr("Doce trayectorias de precio frente al tiempo"), color: 'var(--viz-1)', kind: 'line' }]} />
    <Plot x={[0, horizon]} y={[0, ymax]} equal={false} height={235} margin={{ left: 62, right: 18, top: 10, bottom: 30 }} grid="major" xStep={horizon / 5} ariaLabel={tr("Doce trayectorias geométricas muestreadas en la misma malla")}>
      {result.examples.map((path, i) => <Curve key={i} points={path} color="var(--viz-1)" opacity={0.42} />)}
    </Plot>
    <LineChart series={[
      { name: tr("Media teórica"), points: result.theoryMean, color: 'var(--viz-1)' },
      { name: tr("Media empírica"), points: result.sampleMean, color: 'var(--viz-1)', dashed: true },
      { name: tr("Mediana teórica"), points: result.theoryMedian, color: 'var(--viz-2)' },
      { name: tr("Mediana empírica"), points: result.sampleMedian, color: 'var(--viz-2)', dashed: true },
    ]} x={{ label: tr("Tiempo"), domain: [0, horizon] }} height={250} hover={false} endDots={false} />
    <LineChart series={[
      { name: tr("Fracción empírica bajo 100"), points: result.sampleBelow, color: 'var(--viz-3)' },
      { name: tr("Probabilidad teórica"), points: result.theoryBelow, color: 'var(--viz-2)', dashed: true },
    ]} x={{ label: tr("Tiempo"), domain: [0, horizon] }} y={{ label: tr("Fracción"), domain: [0, 1] }} height={220} hover={false} endDots={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La media teórica es 100e^(μt) y la mediana es 100e^((μ−σ²/2)t).")}{" "}{mu > 0 && drift < 0 ? tr("Aquí la media crece y la mediana decrece.") : tr("La dirección de cada curva depende del signo de su propia tasa.")} {""}{tr("Las líneas discontinuas usan las mismas muestras y fluctúan: la media puede ser especialmente sensible a trayectorias grandes. El error estándar de la media es estimado; no mide el error de la mediana.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Para σ>0 y t>0, P(S(t)<100)=Φ((σ²/2−μ)√t/σ). En t=0 la probabilidad estricta es cero, aunque para σ>0 su límite por la derecha es 1/2; el gráfico une los nodos y aproxima ese salto. Con tasa logarítmica negativa la probabilidad tiende a uno, pero S permanece positivo en todo tiempo finito y tiende a cero sin alcanzarlo. Para σ=0 la trayectoria es determinista: está por debajo de 100 exactamente si μ<0 y t>0. El error estándar binomial estimado usa")}{" "}{PATHS} {""}{tr("trayectorias; si la fracción observada es 0 o 1, su valor nulo no implica certeza sobre la probabilidad verdadera.")}{""}</p>
  </Widget>;
}
