import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, Polygon, Readout, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';

const REPLICATES = 600;
const INITIAL_SEED = 2609;
const BINS = 20;

/** AR(1) gaussiano estacionario, con media cero y varianza marginal uno. */
function simulateMeans(phi: number, n: number, seed: number): number[] {
  const random = rng(seed);
  const innovationScale = Math.sqrt(1 - phi * phi);
  return Array.from({ length: REPLICATES }, () => {
    let state = random.normal();
    let sum = state;
    for (let i = 1; i < n; i++) {
      state = phi * state + innovationScale * random.normal();
      sum += state;
    }
    return sum / n;
  });
}

/** Varianza exacta de la media para n observaciones con γ(k)=φ^|k|. */
function finiteVariance(phi: number, n: number): number {
  let sum = 0;
  let power = phi;
  for (let k = 1; k < n; k++) {
    sum += (1 - k / n) * power;
    power *= phi;
  }
  return (1 + 2 * sum) / n;
}

const normalDensity = (x: number, sd: number) => Math.exp(-0.5 * (x / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));

/** Compara la distribución empírica de medias con errores estándar exacto e ingenuo. */
export default function EffectiveSampleSize({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [phiPercent, setPhiPercent] = useState(80);
  const [n, setN] = useState(100);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const phi = phiPercent / 100;
  const means = useMemo(() => simulateMeans(phi, n, seed), [phi, n, seed]);
  const meanOfMeans = means.reduce((sum, value) => sum + value, 0) / REPLICATES;
  const empiricalSD = Math.sqrt(means.reduce((sum, value) => sum + (value - meanOfMeans) ** 2, 0) / (REPLICATES - 1));
  const iidSD = 1 / Math.sqrt(n);
  const exactVariance = finiteVariance(phi, n);
  const exactSD = Math.sqrt(exactVariance);
  const effectiveFinite = 1 / exactVariance;
  const effectiveAsymptotic = n * (1 - phi) / (1 + phi);
  const bound = Math.max(4 * iidSD, 4 * exactSD, 1.05 * Math.max(...means.map(Math.abs)));
  const width = 2 * bound / BINS;
  const counts = Array.from({ length: BINS }, () => 0);
  for (const value of means) counts[Math.min(BINS - 1, Math.max(0, Math.floor((value + bound) / width)))]++;
  const iidCurve: Vec2[] = Array.from({ length: 301 }, (_, i) => {
    const x = -bound + 2 * bound * i / 300;
    return [x, normalDensity(x, iidSD)];
  });
  const exactCurve: Vec2[] = iidCurve.map(([x]) => [x, normalDensity(x, exactSD)]);
  const yMaximum = Math.max(...counts.map((count) => count / (REPLICATES * width)), ...iidCurve.map((point) => point[1]), ...exactCurve.map((point) => point[1])) * 1.12;

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Cambia φ y n. Compara la dispersión simulada con las dos curvas, especialmente cerca de φ = ±1.")}
      onReset={() => { setPhiPercent(80); setN(100); setSeed(INITIAL_SEED); }}
      controls={
        <>
          <Slider label={tr("Autocorrelación φ")} value={phiPercent} min={-95} max={95} step={5} onChange={setPhiPercent} format={(value) => num(value / 100, 2)} />
          <Slider label={tr("Observaciones por trayectoria n")} value={n} min={25} max={400} step={25} onChange={setN} />
          <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nuevas trayectorias")}{""}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Dispersión de las medias simuladas")} value={num(empiricalSD, 4)} />
          <Readout label={tr("Error estándar ingenuo")} value={num(iidSD, 4)} />
          <Readout label={tr("Error estándar exacto para n")} value={num(exactSD, 4)} />
          <Readout label={tr("Tamaño efectivo exacto para n")} value={num(effectiveFinite, 1)} />
          <Readout label={tr("Tamaño efectivo asintótico aproximado")} value={num(effectiveAsymptotic, 1)} />
          <Readout label={tr("Réplicas y semilla")} value={`${REPLICATES} · ${seed}`} />
        </>
      }
    >
      <Plot x={[-bound * 1.04, bound * 1.04]} y={[-0.04 * yMaximum, yMaximum]} equal={false} height={270} margin={{ left: 45, right: 18, top: 12, bottom: 25 }} grid="major" ariaLabel={tr("Histograma de medias de series AR uno comparado con densidades normal exacta e ingenua")}>
        {counts.map((count, i) => {
          const left = -bound + i * width;
          const right = left + width;
          const height = count / (REPLICATES * width);
          return <Polygon key={i} points={[[left, 0], [right, 0], [right, height], [left, height]]} fill="var(--viz-1)" fillOpacity={0.24} stroke="var(--viz-1)" width={0.8} />;
        })}
        <Curve points={iidCurve} color="var(--viz-8)" width={2} dashed />
        <Curve points={exactCurve} color="var(--viz-3)" width={2.5} />
      </Plot>
      <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Media de cada trayectoria; eje vertical en densidad")}{""}</div>
      <Legend items={[
        { label: `${en ? "Means of " : "Medias de "}${REPLICATES}${en ? " paths" : " trayectorias"}`, color: 'var(--viz-1)', kind: 'area' },
        { label: tr("Normal con error ingenuo"), color: 'var(--viz-8)', kind: 'dash' },
        { label: tr("Normal con varianza finita exacta"), color: 'var(--viz-3)', kind: 'line' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.5rem 0' }}>
        {"\n        "}{tr("Cada réplica empieza en la ley estacionaria normal de media 0 y varianza 1; las innovaciones tienen varianza 1 − φ². El histograma muestra las medias simuladas y su dispersión varía con la semilla. Ambas curvas son densidades normales teóricas: la ingenua supone independencia y la otra usa la varianza exacta de esta media finita.")}{"\n      "}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem 0.5rem 0' }}>
        {"\n        "}{tr("La varianza exacta suma las autocorrelaciones φᵏ con peso 1 − k/n. El tamaño efectivo finito es 1 dividido entre esa varianza, porque la varianza marginal es 1. La expresión n(1 − φ)/(1 + φ) es una aproximación asintótica: puede ser imprecisa con n pequeño y |φ| cercano a 1. Con correlación negativa el tamaño efectivo puede superar n: la media oscila menos que con observaciones independientes.")}{"\n      "}</p>
    </Widget>
  );
}
