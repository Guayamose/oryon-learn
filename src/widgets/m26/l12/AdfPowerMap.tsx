import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Readout, Widget, num, pct, r2, rng } from '@/widgets/kit';

type Test = 'df' | 'kpss';
type Cell = { n: number; phi: number; df: number; kpss: number; critical: number; bandwidth: number };
const SIZES = [50, 100, 200, 400];
const PHIS = [0.8, 0.9, 0.95, 0.98, 1];
const REPLICATES = 400;
const CALIBRATION = 1200;
const INITIAL_SEED = 2612;
const KPSS_CRITICAL = 0.463;

/** AR(1) con X₀=0 e innovaciones normales independientes de varianza uno. */
function path(phi: number, n: number, random: ReturnType<typeof rng>): number[] {
  const x = Array(n).fill(0);
  for (let t = 1; t < n; t++) x[t] = phi * x[t - 1] + random.normal();
  return x;
}

/** Estadístico t de ΔXₜ = a + bXₜ₋₁ + eₜ, con cero retardos de ΔX. */
function dickeyFuller(x: number[]): number {
  const m = x.length - 1;
  let sumX = 0; let sumY = 0;
  for (let t = 1; t < x.length; t++) { sumX += x[t - 1]; sumY += x[t] - x[t - 1]; }
  const meanX = sumX / m; const meanY = sumY / m;
  let xx = 0; let xy = 0; let yy = 0;
  for (let t = 1; t < x.length; t++) {
    const a = x[t - 1] - meanX; const b = x[t] - x[t - 1] - meanY;
    xx += a * a; xy += a * b; yy += b * b;
  }
  const slope = xy / xx;
  const residualVariance = Math.max(0, (yy - slope * xy) / (m - 2));
  return slope / Math.sqrt(residualVariance / xx);
}

/** KPSS de nivel, con covarianzas de divisor n y pesos de Bartlett. */
function kpss(x: number[], bandwidth: number): number {
  const n = x.length;
  const mean = x.reduce((sum, value) => sum + value, 0) / n;
  const residuals = x.map((value) => value - mean);
  let partial = 0; let squareSum = 0; let longVariance = 0;
  for (let t = 0; t < n; t++) {
    partial += residuals[t];
    squareSum += partial * partial;
    longVariance += residuals[t] * residuals[t];
  }
  longVariance /= n;
  for (let lag = 1; lag <= bandwidth; lag++) {
    let covariance = 0;
    for (let t = lag; t < n; t++) covariance += residuals[t] * residuals[t - lag];
    longVariance += 2 * (1 - lag / (bandwidth + 1)) * covariance / n;
  }
  return squareSum / (n * n * longVariance);
}

/** Tasas de rechazo: calibración DF y evaluación con flujos separados. */
function calculate(seed: number): Cell[] {
  const cells: Cell[] = [];
  for (let ni = 0; ni < SIZES.length; ni++) {
    const n = SIZES[ni];
    const bandwidth = Math.floor(n ** (1 / 3));
    const nullRng = rng(seed + 10000 + 101 * ni);
    const nullStats = Array.from({ length: CALIBRATION }, () => dickeyFuller(path(1, n, nullRng))).sort((a, b) => a - b);
    // El estadístico de orden 60 de 1200: cobertura marginal 60/1201 bajo este nulo continuo.
    const rank = Math.floor(0.05 * (CALIBRATION + 1));
    const critical = nullStats[rank - 1];
    for (let pi = 0; pi < PHIS.length; pi++) {
      const phi = PHIS[pi];
      const sampleRng = rng(seed + 100000 + 1000 * ni + 17 * pi);
      let dfRejects = 0; let kpssRejects = 0;
      for (let rep = 0; rep < REPLICATES; rep++) {
        const x = path(phi, n, sampleRng);
        if (dickeyFuller(x) < critical) dfRejects++;
        if (kpss(x, bandwidth) > KPSS_CRITICAL) kpssRejects++;
      }
      cells.push({ n, phi, df: dfRejects, kpss: kpssRejects, critical, bandwidth });
    }
  }
  return cells;
}

/** Intervalo Wilson del 95 % para una proporción de rechazos. */
function wilson(successes: number, total: number): [number, number] {
  const z = 1.96; const p = successes / total; const z2 = z * z;
  const denominator = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denominator;
  const half = z * Math.sqrt(p * (1 - p) / total + z2 / (4 * total * total)) / denominator;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}

function MapPanel({ test, cells, selected, onSelect, locale = 'es' }: { test: Test; cells: Cell[]; selected: { n: number; phi: number; test: Test }; onSelect: (n: number, phi: number, test: Test) => void; locale?: Locale }) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const title = test === 'df' ? tr("Dickey-Fuller: rechazar raíz unitaria") : tr("KPSS: rechazar estacionariedad de nivel");
  return <section style={{ minWidth: 0 }} aria-label={title}>
    <p style={{ color: 'var(--ink)', fontWeight: 600, fontSize: 'var(--text-sm)', margin: '0.3rem 0' }}>{title}</p>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', textAlign: 'center', marginBottom: '0.25rem' }}>{""}{tr("Número de observaciones n")}{""}</div>
    <div style={{ display: 'grid', gridTemplateColumns: '2.8rem repeat(4, minmax(0, 1fr))', gap: '3px', alignItems: 'stretch' }}>
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', textAlign: 'center' }}>φ</div>
      {SIZES.map((n) => <div key={n} style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', textAlign: 'center' }}>{n}</div>)}
      {PHIS.map((phi) => <div key={`row-${phi}`} style={{ display: 'contents' }}>
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', display: 'grid', placeItems: 'center' }}>{num(phi, 2)}</div>
        {SIZES.map((n) => {
          const cell = cells.find((item) => item.phi === phi && item.n === n)!;
          const rate = cell[test] / REPLICATES;
          const active = selected.phi === phi && selected.n === n && selected.test === test;
          return <button key={n} type="button" onClick={() => onSelect(n, phi, test)} aria-pressed={active} aria-label={`${title}, φ ${num(phi, 2)}, n ${n}, ${pct(rate, 1)}`} style={{
            minWidth: 0, minHeight: '2.4rem', padding: '0.2rem 0', cursor: 'pointer', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums', color: 'var(--ink)',
            background: `color-mix(in srgb, var(--viz-1) ${r2(7 + 28 * rate)}%, var(--surface))`, border: `2px solid ${active ? 'var(--viz-3)' : 'var(--line)'}`, borderRadius: '0.25rem',
          }}>{pct(rate, 0)}</button>;
        })}
      </div>)}
    </div>
  </section>;
}

/** Compara rechazo DF y KPSS con simulación, calibración separada e incertidumbre. */
export default function AdfPowerMap({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [seed, setSeed] = useState(INITIAL_SEED);
  const [selected, setSelected] = useState<{ n: number; phi: number; test: Test }>({ n: 100, phi: 0.95, test: 'df' });
  const cells = useMemo(() => calculate(seed), [seed]);
  const cell = cells.find((item) => item.n === selected.n && item.phi === selected.phi)!;
  const count = cell[selected.test];
  const interval = wilson(count, REPLICATES);
  return <Widget locale={locale} layout="bottom" hint={tr("Elige una celda para comparar ambos contrastes y la incertidumbre de la tasa.")} onReset={() => { setSeed(INITIAL_SEED); setSelected({ n: 100, phi: 0.95, test: 'df' }); }} controls={<>
    <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Repetir simulación")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Celda elegida")} value={`${selected.test === 'df' ? 'DF' : 'KPSS'} · φ ${num(cell.phi, 2)} · n ${cell.n}`} />
    <Readout label={tr("Rechazos / réplicas")} value={`${count} / ${REPLICATES}`} />
    <Readout label={tr("Intervalo Wilson 95 %")} value={`${pct(interval[0], 1)}${en ? " to " : " a "}${pct(interval[1], 1)}`} />
    <Readout label={tr("Crítico DF calibrado")} value={num(cell.critical, 3)} />
    <Readout label={tr("Retardos Bartlett KPSS")} value={String(cell.bandwidth)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: '1rem' }}>
      <MapPanel locale={locale} test="df" cells={cells} selected={selected} onSelect={(n, phi, test) => setSelected({ n, phi, test })} />
      <MapPanel locale={locale} test="kpss" cells={cells} selected={selected} onSelect={(n, phi, test) => setSelected({ n, phi, test })} />
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.7rem 0.4rem' }}>
      {"\n      "}{tr("Cada celda muestra la proporción de")}{" "}{REPLICATES} {" "}{tr("rechazos en trayectorias Xₜ = φXₜ₋₁ + εₜ, X₀ = 0, con εₜ normales independientes de varianza 1. En φ = 1 el nulo de raíz unitaria de DF es verdadero; con φ < 1 el modelo tiene solución estacionaria, aunque estas trayectorias empiezan en cero y no en su distribución estacionaria.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("DF usa constante y cero retardos de diferencias: es un caso concreto de ADF. Para cada n el umbral inferior se calcula con")}{" "}{CALIBRATION} {" "}{tr("paseos independientes de la evaluación, usando el orden 60. KPSS elimina una media, estima la varianza de largo plazo con Bartlett y q = ⌊∛n⌋ retardos, y rechaza por encima del crítico asintótico 0.463 al 5 % de")}{" "}<a href="https://github.com/statsmodels/statsmodels/blob/main/statsmodels/tsa/stattools/_stattools.py#L3220-L3224" target="_blank" rel="noreferrer">statsmodels</a>{""}{tr(". Sus tamaños finitos pueden diferir de 5 %, especialmente cerca de la unidad.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("El intervalo Wilson describe la incertidumbre de las réplicas de la celda; para DF está condicionado al umbral simulado y no incluye la incertidumbre de calibrarlo. Los mapas son tasas de rechazo, no probabilidades de que una hipótesis sea verdadera ni una garantía para otras tendencias, retardos, condiciones iniciales o innovaciones.")}{"\n    "}</p>
  </Widget>;
}
