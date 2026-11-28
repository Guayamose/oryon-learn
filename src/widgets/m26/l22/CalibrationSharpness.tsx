import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, Readout, Segmented, Slider, Widget, num, pct, r2, rng, useNarrow, usePlot, useWidth, type Vec2 } from '@/widgets/kit';

const N = 2000;
const INITIAL_SEED = 2622;
const Z90 = 1.6448536269514722;
const SQRT_2PI = Math.sqrt(2 * Math.PI);
// Cuantiles de la normal estándar para τ = 0,1, ..., 0,9.
const NORMAL_DECILES = [-1.2815515655446004, -0.8416212335729142, -0.5244005127080409, -0.2533471031357997, 0, 0.2533471031357997, 0.5244005127080409, 0.8416212335729142, 1.2815515655446004];
type Mode = 'conditional' | 'marginal';
type Group = 'all' | 'positive' | 'negative';
type Observation = { x: number; y: number };
type Result = { bins: number[]; reliability: Vec2[]; count: number; coverage: number; crps: number; logLoss: number; pitPositive: number; pitNegative: number };

/** Aproximación de Abramowitz y Stegun 26.2.17: error absoluto menor que 7,5e-8. */
export function normalCdf(x: number): number {
  const a = Math.abs(x);
  const t = 1 / (1 + 0.2316419 * a);
  const tail = Math.exp(-a * a / 2) / SQRT_2PI * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - tail : tail;
}

export function normalCrps(y: number, mean: number, sigma: number): number {
  const z = (y - mean) / sigma;
  return sigma * (z * (2 * normalCdf(z) - 1) + 2 * Math.exp(-z * z / 2) / SQRT_2PI - 1 / Math.sqrt(Math.PI));
}

export function makeSample(seed: number): Observation[] {
  const random = rng(seed);
  return Array.from({ length: N }, () => {
    const x = random.normal();
    return { x, y: x + random.normal() };
  });
}

export function evaluate(sample: Observation[], mode: Mode, offset: number, scale: number, group: Group): Result {
  const bins = Array(10).fill(0) as number[];
  const below = Array(9).fill(0) as number[];
  let count = 0, inside = 0, crps = 0, logLoss = 0, pitPos = 0, pitNeg = 0, nPos = 0, nNeg = 0;
  const sigma = scale * (mode === 'conditional' ? 1 : Math.SQRT2);
  for (const { x, y } of sample) {
    const mean = (mode === 'conditional' ? x : 0) + offset;
    const z = (y - mean) / sigma;
    const pit = normalCdf(z);
    if (x >= 0) { pitPos += pit; nPos++; } else { pitNeg += pit; nNeg++; }
    if (group === 'positive' && x < 0 || group === 'negative' && x >= 0) continue;
    bins[Math.min(9, Math.floor(pit * 10))]++;
    count++;
    NORMAL_DECILES.forEach((quantile, index) => { if (z <= quantile) below[index]++; });
    if (Math.abs(z) <= Z90) inside++;
    crps += normalCrps(y, mean, sigma);
    logLoss += Math.log(sigma * SQRT_2PI) + z * z / 2;
  }
  return { bins, reliability: below.map((n, i) => [(i + 1) / 10, n / count]), count, coverage: inside / count, crps: crps / count, logLoss: logLoss / count, pitPositive: pitPos / nPos, pitNegative: pitNeg / nNeg };
}

function PitHistogram({ result, locale }: { result: Result; locale: Locale }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const narrow = useNarrow();
  const height = narrow ? 195 : 220;
  const left = 42, right = 12, top = 12, bottom = 30;
  const w = width - left - right, h = height - top - bottom;
  const maxFraction = Math.max(0.16, ...result.bins.map((n) => n / result.count)) * 1.12;
  const y = (v: number) => top + h * (1 - v / maxFraction);
  return <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={locale === 'en' ? 'Histogram of probability integral transforms, with a uniform reference of ten percent per bar' : 'Histograma de las probabilidades integrales transformadas, con referencia uniforme del diez por ciento por barra'}>
      <line x1={left} x2={r2(left + w)} y1={r2(y(0.1))} y2={r2(y(0.1))} stroke="var(--ink-2)" strokeDasharray="4 3" />
      {result.bins.map((n, i) => <rect key={i} x={r2(left + i * w / 10 + 2)} y={r2(y(n / result.count))} width={r2(Math.max(0, w / 10 - 4))} height={r2(top + h - y(n / result.count))} fill="var(--viz-1)" />)}
      <line x1={left} x2={r2(left + w)} y1={r2(top + h)} y2={r2(top + h)} stroke="var(--line-strong)" />
      <text x={left - 5} y={r2(y(0.1) + 4)} textAnchor="end" fontSize="10" fill="var(--ink-2)">10 %</text>
      {[0, 0.5, 1].map((v) => <text key={v} x={r2(left + v * w)} y={height - 9} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{num(v, 1)}</text>)}
    </svg>
  </div>;
}

function ReliabilityPoints({ points }: { points: Vec2[] }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true">{points.map(([x, y], i) => <circle key={i} cx={r2(sx(x))} cy={r2(sy(y))} r={3} fill="var(--viz-3)" />)}</g>;
}

export default function CalibrationSharpness({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [mode, setMode] = useState<Mode>('conditional');
  const [group, setGroup] = useState<Group>('all');
  const [offset, setOffset] = useState(0);
  const [scale, setScale] = useState(1);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const sample = useMemo(() => makeSample(seed), [seed]);
  const result = useMemo(() => evaluate(sample, mode, offset, scale, group), [sample, mode, offset, scale, group]);
  const sigma = scale * (mode === 'conditional' ? 1 : Math.SQRT2);
  const meanAtOne = (mode === 'conditional' ? 1 : 0) + offset;
  const density = (x: number, mean: number, sd: number) => Math.exp(-0.5 * ((x - mean) / sd) ** 2) / (sd * SQRT_2PI);
  const truth: Vec2[] = Array.from({ length: 241 }, (_, i) => { const x = -7 + i * 14 / 240; return [x, density(x, 1, 1)]; });
  const forecast: Vec2[] = truth.map(([x]) => [x, density(x, meanAtOne, sigma)]);
  const yMax = Math.max(0.42, 1 / (sigma * SQRT_2PI)) * 1.12;
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.3rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Compara las dos predictivas con desplazamiento 0 y escala 1; después explora cómo cambia el PIT al desplazar o ensanchar la distribución.")} onReset={() => { setMode('conditional'); setGroup('all'); setOffset(0); setScale(1); setSeed(INITIAL_SEED); }} controls={<>
    <Segmented label={tr("Predictiva base")} value={mode} onChange={setMode} options={[{ value: 'conditional', label: tr("Condicional") }, { value: 'marginal', label: tr("Marginal") }]} />
    <Slider label={tr("Desplazamiento de la media")} value={offset} min={-2} max={2} step={0.1} onChange={setOffset} />
    <Slider label={tr("Multiplicador de la desviación")} value={scale} min={0.3} max={3} step={0.1} onChange={setScale} />
    <Segmented label={tr("Evaluar observaciones")} value={group} onChange={setGroup} options={[{ value: 'all', label: tr("Todas") }, { value: 'positive', label: 'X ≥ 0' }, { value: 'negative', label: 'X < 0' }]} />
    <Button onClick={() => setSeed((previous) => previous + 1)}>{""}{tr("Nueva muestra")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Observaciones evaluadas")} value={String(result.count)} />
    <Readout label={tr("Cobertura central 90 %")} value={pct(result.coverage, 1)} />
    <Readout label={tr("CRPS medio")} value={num(result.crps, 3)} />
    <Readout label={tr("Log-pérdida media")} value={num(result.logLoss, 3)} />
    <Readout label={tr("PIT medio con X ≥ 0")} value={num(result.pitPositive, 3)} />
    <Readout label={tr("PIT medio con X < 0")} value={num(result.pitNegative, 3)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={paragraph}>{""}{tr("Para una covariable conocida X = 1, compara la densidad verdadera con la que predices. La gráfica usa ese valor fijo; las métricas usan todas las observaciones del grupo seleccionado.")}{""}</p>
    <Plot x={[-7, 7]} y={[0, yMax]} equal={false} height={180} grid="major" axes={true} ariaLabel={tr("Densidad verdadera condicional y densidad predictiva para X igual a uno")}>
      <Curve points={truth} color="var(--ink-2)" width={2} dashed />
      <Curve points={forecast} color="var(--viz-1)" width={2.5} />
    </Plot>
    <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: tr("Verdadera, X = 1"), color: 'var(--ink-2)', kind: 'dash' }, { label: tr("Predictiva, X = 1"), color: 'var(--viz-1)' }]} /></div>
    <p style={paragraph}>{""}{tr("Histograma PIT del grupo elegido: cada barra contiene una décima del intervalo [0, 1]. La línea señala el 10 % esperado por barra bajo uniformidad.")}{""}</p>
    <PitHistogram locale={locale} result={result} />
    <p style={paragraph}>{""}{tr("Fiabilidad de cuantiles: para cada nivel τ, la altura es la proporción observada de Y por debajo del cuantil predictivo τ. La diagonal es la referencia ideal; con muestras finitas aparecen desviaciones aunque la predictiva sea correcta.")}{""}</p>
    <Plot x={[0, 1]} y={[0, 1]} equal={false} height={180} grid="major" axes={true} ariaLabel={tr("Fiabilidad de los cuantiles: nivel anunciado en horizontal y frecuencia empírica en vertical")}>
      <Curve points={[[0, 0], [1, 1]]} color="var(--ink-2)" width={1.5} dashed />
      <Curve points={result.reliability} color="var(--viz-3)" width={2} />
      <ReliabilityPoints points={result.reliability} />
    </Plot>
    <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: tr("Referencia ideal"), color: 'var(--ink-2)', kind: 'dash' }, { label: tr("Frecuencia observada"), color: 'var(--viz-3)' }]} /></div>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Horizontal: nivel τ · vertical: frecuencia de Y ≤ qτ")}{""}</div>
    <p style={paragraph}>{""}{tr("Generamos")}{" "}{N} {""}{tr("pares independientes: X y ε son normales estándar independientes, Y = X + ε. La predictiva condicional base es N(X, 1) y la marginal base es N(0, 2), donde 2 es la varianza. La segunda ignora X: con desplazamiento 0 y escala 1 tiene PIT uniforme y cobertura correcta en conjunto, pero es menos nítida y está mal calibrada condicionalmente. Compara los PIT medios por signo de X y selecciona cada grupo.")}{""}</p>
    <p style={paragraph}>{""}{tr("El desplazamiento se suma a la media base y la escala multiplica su desviación estándar. Una predictiva simplemente demasiado ancha no queda automáticamente calibrada: produce, en general, exceso de cobertura y un PIT concentrado en el centro. Las métricas son promedios de esta muestra, no garantías para cada realización. La log-pérdida es −log de la densidad; tanto ella como el CRPS se prefieren pequeños. El PIT usa una aproximación normal con error absoluto inferior a 0,000000075.")}{""}</p>
  </Widget>;
}
