import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num, type Series } from '@/widgets/kit';

const YEARS = 8;
const PERIOD = 12;
const GRID_MIN = -1;
const GRID_MAX = 2;
const GRID_STEP = 0.01;
const REPLICAS = 80;

/** Serie mensual positiva: tendencia, estacionalidad y ruido son multiplicativos. */
function generate(seed: number) {
  const random = rng(261000 + seed);
  return Array.from({ length: YEARS * PERIOD }, (_, t) => {
    const trend = 40 * Math.exp(0.012 * t);
    const season = Math.exp(0.28 * Math.sin(2 * Math.PI * (t % PERIOD) / PERIOD));
    const noise = Math.exp(0.12 * random.normal() - 0.12 ** 2 / 2);
    return trend * season * noise;
  });
}

function mean(values: number[]) {
  return values.reduce((sum, x) => sum + x, 0) / values.length;
}

function sd(values: number[]) {
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, x) => sum + (x - m) ** 2, 0) / (values.length - 1));
}

function yearlyStats(series: number[]) {
  return Array.from({ length: YEARS }, (_, y) => {
    const block = series.slice(y * PERIOD, (y + 1) * PERIOD);
    return { mean: mean(block), sd: sd(block) };
  });
}

/** Guerrero: CV de s_j / media_j^(1−λ), con medias y desviaciones de bloques originales. */
function criterion(years: { mean: number; sd: number }[], lambda: number): number | null {
  if (years.length < 2 || years.some((y) => y.mean <= 0 || !Number.isFinite(y.sd))) return null;
  const ratios = years.map((y) => y.sd * Math.exp((lambda - 1) * Math.log(y.mean)));
  const avg = mean(ratios);
  return avg > 0 ? sd(ratios) / avg : null;
}

/** Mínimo discreto de Guerrero en una malla conocida, no un optimizador continuo. */
function estimate(years: { mean: number; sd: number }[]): number | null {
  let best: number | null = null;
  let bestScore = Infinity;
  const count = Math.round((GRID_MAX - GRID_MIN) / GRID_STEP);
  for (let i = 0; i <= count; i++) {
    const lambda = Math.round((GRID_MIN + i * GRID_STEP) * 100) / 100;
    const score = criterion(years, lambda);
    if (score !== null && score < bestScore) { bestScore = score; best = lambda; }
  }
  return best;
}

function boxCox(x: number, lambda: number): number {
  if (!(x > 0)) return NaN;
  return Math.abs(lambda) < 1e-12 ? Math.log(x) : Math.expm1(lambda * Math.log(x)) / lambda;
}

function quantile(sorted: number[], p: number) {
  const index = (sorted.length - 1) * p;
  const lo = Math.floor(index), hi = Math.ceil(index);
  return sorted[lo] + (index - lo) * (sorted[hi] - sorted[lo]);
}

export default function BoxCoxVariance({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [lambda, setLambda] = useState(1);
  const [seed, setSeed] = useState(1);
  const [yearCount, setYearCount] = useState(YEARS);
  const [firstYear, setFirstYear] = useState(0);
  const source = useMemo(() => generate(seed), [seed]);
  const transformed = useMemo(() => source.map((x) => boxCox(x, lambda)), [source, lambda]);
  const originalYears = useMemo(() => yearlyStats(source), [source]);
  const transformedYears = useMemo(() => yearlyStats(transformed), [transformed]);
  const selectedOriginal = originalYears.slice(firstYear, firstYear + yearCount);
  const selectedSD = transformedYears.slice(firstYear, firstYear + yearCount).map((y) => y.sd);
  const estimateLambda = useMemo(() => estimate(selectedOriginal), [originalYears, firstYear, yearCount]); // eslint-disable-line react-hooks/exhaustive-deps
  const currentScore = criterion(selectedOriginal, lambda);
  const sdCv = mean(selectedSD) > 0 ? sd(selectedSD) / mean(selectedSD) : null;
  const uncertainty = useMemo(() => {
    const estimates: number[] = [];
    for (let i = 0; i < REPLICAS; i++) {
      const candidate = estimate(yearlyStats(generate(1001 + i)).slice(firstYear, firstYear + yearCount));
      if (candidate !== null) estimates.push(candidate);
    }
    estimates.sort((a, b) => a - b);
    return estimates.length ? [quantile(estimates, 0.1), quantile(estimates, 0.9)] : null;
  }, [firstYear, yearCount]);
  const path: Series[] = [{ name: tr("Serie transformada"), color: 'var(--viz-1)', points: transformed.map((x, t) => [t + 1, x]) }];
  const yearly: Series[] = [
    { name: tr("Todos los años"), color: 'var(--ink-3)', points: transformedYears.map((y, i) => [i + 1, y.sd]) },
    { name: tr("Ventana de estimación"), color: 'var(--viz-5)', points: transformedYears.slice(firstYear, firstYear + yearCount).map((y, i) => [firstYear + i + 1, y.sd]) },
  ];
  const show = (v: number | null, digits = 3) => v === null ? tr("No definido") : num(v, digits);

  return (
    <Widget locale={locale}
      hint={tr("Compara λ = 1 y λ = 0. Ajusta la ventana de años y observa cuánto cambia la estimación de Guerrero.")}
      onReset={() => { setLambda(1); setSeed(1); setYearCount(YEARS); setFirstYear(0); }}
      controls={
        <>
          <Slider label={tr("Transformación λ")} value={lambda} min={GRID_MIN} max={GRID_MAX} step={GRID_STEP} onChange={setLambda} format={(v) => num(v, 2)} />
          <button type="button" onClick={() => { if (estimateLambda !== null) setLambda(estimateLambda); }} disabled={estimateLambda === null} style={{ padding: '0.45rem 0.7rem', border: '1px solid var(--ink-3)', borderRadius: '0.4rem', background: 'var(--surface)', color: 'var(--ink)', cursor: 'pointer' }}>{""}{tr("Usar λ de Guerrero")}{""}</button>
          <Slider label={tr("Años en la ventana")} value={yearCount} min={3} max={YEARS} step={1} onChange={(n) => { setYearCount(n); setFirstYear((previous) => Math.min(previous, YEARS - n)); }} />
          <Slider label={tr("Primer año de la ventana")} value={firstYear + 1} min={1} max={YEARS - yearCount + 1} step={1} onChange={(v) => setFirstYear(v - 1)} disabled={yearCount === YEARS} />
          <Slider label={tr("Muestra reproducible")} value={seed} min={1} max={10} step={1} onChange={setSeed} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Años usados en Guerrero")} value={`${firstYear + 1}${en ? " to " : " a "}${firstYear + yearCount}`} />
          <Readout label={tr("λ de Guerrero, malla de 0.01")} value={show(estimateLambda, 2)} emphasis />
          <Readout label={tr("Criterio de Guerrero con el λ elegido")} value={show(currentScore)} />
          <Readout label={tr("CV de las desviaciones transformadas en la ventana")} value={show(sdCv)} />
          <Readout label={tr("λ en 80 series nuevas: percentiles 10 y 90")} value={uncertainty ? `${num(uncertainty[0], 2)}${en ? " to " : " a "}${num(uncertainty[1], 2)}` : tr("No definido")} />
        </>
      }
    >
      <div style={{ minWidth: 0, padding: '0.25rem' }}>
        <p style={{ margin: '0 0 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Serie mensual transformada: para λ = 0 se usa el logaritmo; para λ = 1 se obtiene la serie original menos 1.")}{"\n        "}</p>
        <LineChart series={path} x={{ label: tr("mes") }} y={{ label: tr("valor transformado") }} height={220} endDots={false} hover={false} />
        <p style={{ margin: '0.7rem 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Desviación típica muestral de los 12 meses de cada año después de transformar. Los años en magenta forman la ventana con la que se estima λ.")}{"\n        "}</p>
        <LineChart series={yearly} x={{ label: tr("año"), domain: [1, YEARS], ticks: YEARS }} height={220} endDots={false} hover={false} />
        <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("La serie generada es positiva: tendencia 40 exp(0.012 t), factor estacional exp(0.28 sen(2πt/12)) y factor de ruido exp(0.12 Z − 0.12²/2), con Z normales independientes y t desde 0. La tendencia eleva la escala; la desviación anual mezcla estacionalidad, tendencia dentro del año y ruido, no mide solo la varianza residual.")}{"\n        "}</p>
        <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Guerrero divide la serie original en años completos. Para cada año j calcula media mⱼ y desviación muestral sⱼ; busca el λ que minimiza el coeficiente de variación de sⱼ / mⱼ^(1−λ). Aquí se busca en la malla [−1, 2] con paso 0.01. Es un criterio aproximado distinto del CV de las desviaciones después de transformar. Fuente:")}{" "}<a href="https://github.com/robjhyndman/forecast/blob/master/R/guerrero.R" target="_blank" rel="noreferrer">{""}{tr("implementación de Guerrero en forecast")}{""}</a>.
        </p>
        <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Los percentiles resumen 80 simulaciones nuevas del mismo modelo y la misma ventana; describen variación entre muestras bajo este modelo, no son un intervalo de confianza general. Box-Cox necesita datos estrictamente positivos: con ceros o valores negativos, esta versión no se puede aplicar sin replantear el modelo o justificar otra transformación.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
