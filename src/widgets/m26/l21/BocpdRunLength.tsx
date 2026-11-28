import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, LineChart, Player, Readout, Slider, Widget, num, pct, r2, rng, useNarrow, useStepper, useWidth, type Series } from '@/widgets/kit';

const N = 90;
const CHANGES = [30, 60];
const INITIAL_SEED = 2621;
const INITIAL_LENGTH = 40;
const INITIAL_KAPPA_TENTHS = 10;
const SHORT_LENGTH = 5;

type Posterior = { mu: number; kappa: number; alpha: number; beta: number };
type BocpdResult = { probabilities: number[][]; shortMass: number[]; map: number[]; maxNormalizationError: number };

/** Lanczos para log Γ en el dominio positivo usado por la predictiva Student. */
function logGamma(z: number): number {
  const coefficients = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  const x = z - 1;
  let sum = 0.9999999999998099;
  coefficients.forEach((coefficient, i) => { sum += coefficient / (x + i + 1); });
  const t = x + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(sum);
}

export function predictiveLogDensity(x: number, state: Posterior): number {
  const degrees = 2 * state.alpha;
  const scale2 = state.beta * (state.kappa + 1) / (state.alpha * state.kappa);
  const standardized2 = (x - state.mu) ** 2 / scale2;
  return logGamma((degrees + 1) / 2) - logGamma(degrees / 2) - 0.5 * Math.log(degrees * Math.PI * scale2) - (degrees + 1) / 2 * Math.log1p(standardized2 / degrees);
}

function update(state: Posterior, x: number): Posterior {
  const kappa = state.kappa + 1;
  const delta = x - state.mu;
  return {
    mu: state.mu + delta / kappa,
    kappa,
    alpha: state.alpha + 0.5,
    beta: state.beta + state.kappa * delta * delta / (2 * kappa),
  };
}

function logSumExp(values: number[]): number {
  const max = Math.max(...values);
  return max + Math.log(values.reduce((sum, value) => sum + Math.exp(value - max), 0));
}

/** Riesgo después de observar xₜ: no se trunca ninguna longitud de racha. */
export function runBocpd(y: number[], hazard: number, kappa: number): BocpdResult {
  const prior: Posterior = { mu: 0, kappa, alpha: 2, beta: 1 };
  let states: Posterior[] = [prior];
  let logWeights: number[] = [0];
  const probabilities: number[][] = []; const shortMass: number[] = []; const map: number[] = [];
  let maxNormalizationError = 0;
  for (const x of y) {
    const weighted = states.map((state, r) => logWeights[r] + predictiveLogDensity(x, state));
    const evidence = logSumExp(weighted);
    const unnormalized = [evidence + Math.log(hazard), ...weighted.map((value) => value + Math.log1p(-hazard))];
    const normalizer = logSumExp(unnormalized);
    logWeights = unnormalized.map((value) => value - normalizer);
    const row = logWeights.map(Math.exp);
    probabilities.push(row);
    shortMass.push(row.slice(1, SHORT_LENGTH + 1).reduce((sum, value) => sum + value, 0));
    map.push(row.reduce((best, probability, index) => probability > row[best] ? index : best, 0));
    maxNormalizationError = Math.max(maxNormalizationError, Math.abs(row.reduce((sum, value) => sum + value, 0) - 1));
    states = [prior, ...states.map((state) => update(state, x))];
  }
  return { probabilities, shortMass, map, maxNormalizationError };
}

export function sampleSeries(seed: number): number[] {
  const random = rng(seed);
  return Array.from({ length: N }, (_, t) => (t < CHANGES[0] ? 0 : t < CHANGES[1] ? 2 : -1) + random.normal(0, 0.6));
}

function Heatmap({ result, step, locale }: { result: BocpdResult; step: number; locale: Locale }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const narrow = useNarrow();
  const height = narrow ? 230 : 270;
  const left = 34; const right = 12; const top = 8; const bottom = 28;
  const plotWidth = width - left - right; const plotHeight = height - top - bottom;
  const cellWidth = plotWidth / N; const cellHeight = plotHeight / (N + 1);
  const x = (t: number) => left + t * cellWidth;
  const y = (r: number) => top + plotHeight - (r + 1) * cellHeight;
  return <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${locale === "en" ? "Run-length distribution through observation" : "Distribución de longitud de racha hasta la observación"} ${step}; ${locale === "en" ? "color indicates probability" : "el color indica probabilidad"}`}>
      <rect x={left} y={top} width={r2(plotWidth)} height={r2(plotHeight)} fill="var(--surface)" stroke="var(--line)" />
      {result.probabilities.slice(0, step + 1).flatMap((row, t) => row.map((probability, r) => probability > 1e-8 ? <rect key={`${t}-${r}`} x={r2(x(t))} y={r2(y(r))} width={r2(cellWidth + 0.1)} height={r2(cellHeight + 0.1)} fill="var(--viz-1)" opacity={r2(Math.sqrt(probability))} /> : null))}
      {CHANGES.map((t) => <line key={t} x1={r2(x(t))} x2={r2(x(t))} y1={top} y2={r2(top + plotHeight)} stroke="var(--viz-3)" strokeWidth={1.2} strokeDasharray="4 3" />)}
      <line x1={r2(x(step) + cellWidth / 2)} x2={r2(x(step) + cellWidth / 2)} y1={top} y2={r2(top + plotHeight)} stroke="var(--ink)" strokeWidth={1} />
      {[0, 30, 60, 90].map((r) => <text key={r} x={left - 5} y={r2(y(r) + cellHeight / 2 + 3)} textAnchor="end" fontSize="10" fill="var(--ink-2)">{r}</text>)}
      {[0, 30, 60, 89].map((t) => <text key={t} x={r2(x(t) + cellWidth / 2)} y={height - 9} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{t}</text>)}
    </svg>
  </div>;
}

export default function BocpdRunLength({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [seed, setSeed] = useState(INITIAL_SEED);
  const [expectedLength, setExpectedLength] = useState(INITIAL_LENGTH);
  const [kappaTenths, setKappaTenths] = useState(INITIAL_KAPPA_TENTHS);
  const stepper = useStepper(N, { interval: 180, startAtEnd: true });
  const sample = useMemo(() => sampleSeries(seed), [seed]);
  const hazard = 1 / expectedLength;
  const kappa = kappaTenths / 10;
  const result = useMemo(() => runBocpd(sample, hazard, kappa), [sample, hazard, kappa]);
  const step = stepper.step;
  const show = (value: number, t: number) => t <= step ? [[t, value] as [number, number]] : [];
  const observations: Series[] = [{ name: tr("Observaciones"), color: 'var(--viz-1)', points: sample.flatMap(show) }];
  const short: Series[] = [{ name: tr("Rachas 1 a 5"), color: 'var(--viz-3)', points: result.shortMass.flatMap(show) }];
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.3rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia el riesgo o el prior y reproduce la evolución de la distribución de racha.")} onReset={() => { setSeed(INITIAL_SEED); setExpectedLength(INITIAL_LENGTH); setKappaTenths(INITIAL_KAPPA_TENTHS); stepper.setPlaying(false); stepper.setStep(N - 1); }} controls={<>
    <Slider label={tr("Duración media previa, 1/H")} value={expectedLength} min={10} max={100} step={5} onChange={setExpectedLength} />
    <Slider label={tr("Concentración previa κ")} value={kappaTenths} min={2} max={50} step={1} onChange={setKappaTenths} format={(value) => num(value / 10, 1)} />
    <Button onClick={() => { setSeed((previous) => previous + 1); stepper.setPlaying(false); stepper.setStep(N - 1); }}>{""}{tr("Nueva muestra")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Índice observado")} value={String(step)} />
    <Readout label={tr("Riesgo H")} value={pct(hazard, 2)} />
    <Readout label={tr("P(racha 0)")} value={pct(result.probabilities[step][0], 2)} />
    <Readout label={tr("P(racha entre 1 y 5)")} value={pct(result.shortMass[step], 2)} />
    <Readout label={tr("Racha más probable")} value={String(result.map[step])} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={paragraph}>{""}{tr("La observación tiene cambios conocidos antes de los índices 30 y 60. La línea vertical oscura indica la fecha seleccionada; las discontinuas marcan esos cambios solo porque conocemos el generador.")}{""}</p>
    <LineChart series={observations} x={{ label: tr("índice de observación, desde 0") }} marker={step} height={150} hover={false} endDots={false} />
    <p style={paragraph}>{""}{tr("Cada columna muestra la distribución posterior de longitud de racha tras observar esa fecha: abajo está r = 0. La intensidad azul crece con la raíz cuadrada de la probabilidad; las zonas vacías son imposibles o tienen probabilidad muy pequeña.")}{""}</p>
    <Heatmap locale={locale} result={result} step={step} />
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Índice de observación · eje vertical: longitud de racha")}{""}</div>
    <Player locale={locale} stepper={stepper} label={(current) => `${en ? "observation" : "observación"} ${current} / ${N - 1}`} />
    <p style={paragraph}>{""}{tr("La curva siguiente muestra la probabilidad acumulada de rachas positivas de 1 a")}{" "}{SHORT_LENGTH}{""}{tr("; puede subir tras un cambio, pero también puede dar falsas alarmas o reaccionar tarde. Al comienzo es alta porque aún no existen rachas largas, sin que eso implique una ruptura.")}{""}</p>
    <LineChart series={short} x={{ label: tr("índice de observación") }} y={{ domain: [0, 1] }} marker={step} height={140} hover={false} endDots={false} />
    <p style={paragraph}>{""}{tr("En esta convención de BOCPD la observación se predice con la racha previa y luego se decide si comienza una nueva. Con riesgo constante H, la probabilidad posterior de r = 0 es exactamente H en cada fecha: no es una señal de cambio dependiente del dato. Si el cambio ocurre antes de xₜ, una racha corta positiva puede reflejarlo después de observar xₜ.")}{""}</p>
    <p style={paragraph}>{""}{tr("Generador: 90 observaciones independientes normales con σ = 0,6 y medias 0, 2 y −1 en los tres tramos. El modelo ajustado usa una media y una precisión desconocidas por segmento con prior normal-gamma μ₀ = 0, κ =")}{" "}{num(kappa, 1)}{""}{tr(", α = 2 y β = 1. La predictiva es una Student con 2α grados de libertad y escala √[β(κ+1)/(ακ)]. Se conservan todas las rachas posibles; el cálculo exacto crece cuadráticamente con la longitud.")}{""}</p>
    <p style={paragraph}>{""}{tr("El riesgo H = 1/")}{""}{expectedLength} {""}{tr("implica una duración previa geométrica media de")}{" "}{expectedLength} {""}{tr("observaciones, no una duración estimada. El prior y la independencia dentro de cada segmento son supuestos; no hay garantía de que cada cambio se detecte. Referencia:")}{" "}<a href="https://arxiv.org/abs/0710.3742" target="_blank" rel="noreferrer">{""}{tr("Adams y MacKay, Bayesian Online Changepoint Detection")}{""}</a>.</p>
  </Widget>;
}
