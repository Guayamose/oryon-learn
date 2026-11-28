import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Segment, Slider, Toggle, Widget, num, r2, usePlot, type Vec2 } from '@/widgets/kit';

// AirPassengers, enero 1949 a diciembre 1960, miles de pasajeros.
// Copia de la lección m26-l10; fuente: https://stat.ethz.ch/R-manual/R-devel/library/datasets/html/AirPassengers.html
const PASSENGERS = [
  112,118,132,129,121,135,148,148,136,119,104,118,115,126,141,135,125,149,170,170,158,133,114,140,
  145,150,178,163,172,178,199,199,184,162,146,166,171,180,193,181,183,218,230,242,209,191,172,194,
  196,196,236,235,229,243,264,272,237,211,180,201,204,188,235,227,234,264,302,293,259,229,203,229,
  242,233,267,269,270,315,364,347,312,274,237,278,284,277,317,313,318,374,413,405,355,306,271,306,
  315,301,356,348,355,422,465,467,404,347,305,336,340,318,362,348,363,435,491,505,404,359,310,337,
  360,342,406,396,420,472,548,559,463,407,362,405,417,391,419,461,472,535,622,606,508,461,390,432,
];
const PERIOD = 12;
const LAGS = 30;
const GRID = Array.from({ length: 19 }, (_, i) => (i - 9) / 10);
const BANDWIDTH = 13;

function difference(values: number[], lag: number): number[] {
  return values.slice(lag).map((value, i) => value - values[i]);
}

/** Autocovarianzas centradas con divisor n; PACF por Durbin-Levinson. */
function correlations(values: number[]): { acf: number[]; pacf: number[] } {
  const mean = values.reduce((sum, x) => sum + x, 0) / values.length;
  const z = values.map((x) => x - mean);
  const ss = z.reduce((sum, x) => sum + x * x, 0);
  const acf = Array.from({ length: LAGS + 1 }, (_, lag) => {
    let total = 0;
    for (let i = lag; i < z.length; i++) total += z[i] * z[i - lag];
    return total / ss;
  });
  const pacf = [1];
  let coefficients: number[] = [];
  let variance = 1;
  for (let k = 1; k <= LAGS; k++) {
    let numerator = acf[k];
    for (let j = 1; j < k; j++) numerator -= coefficients[j - 1] * acf[k - j];
    const reflection = numerator / variance;
    coefficients = [...coefficients.map((value, j) => value - reflection * coefficients[k - 2 - j]), reflection];
    variance *= 1 - reflection * reflection;
    pacf.push(reflection);
  }
  return { acf, pacf };
}

/** Covarianzas para (1+θB)(1+ΘB¹²)ε con varianza de innovación uno. */
function airlineCovariances(theta: number, seasonal: number): number[] {
  const weights = new Array<number>(BANDWIDTH + 1).fill(0);
  weights[0] = 1; weights[1] = theta; weights[PERIOD] = seasonal; weights[BANDWIDTH] = theta * seasonal;
  return Array.from({ length: BANDWIDTH + 1 }, (_, lag) => {
    let sum = 0;
    for (let i = 0; i + lag < weights.length; i++) sum += weights[i] * weights[i + lag];
    return sum;
  });
}

/** Densidad gaussiana exacta del vector actual: Cholesky bandeado y σ² perfilada. */
function profileLikelihood(values: number[], theta: number, seasonal: number): number {
  const cov = airlineCovariances(theta, seasonal);
  const n = values.length;
  // L[i][k] representa la entrada L_{i,i-k}; el resto es cero.
  const factor = Array.from({ length: n }, () => new Float64Array(BANDWIDTH + 1));
  const whitened = new Float64Array(n);
  let logdet = 0;
  let quadratic = 0;
  for (let i = 0; i < n; i++) {
    for (let j = Math.max(0, i - BANDWIDTH); j <= i; j++) {
      let value = cov[i - j];
      for (let k = Math.max(0, i - BANDWIDTH, j - BANDWIDTH); k < j; k++) {
        value -= factor[i][i - k] * factor[j][j - k];
      }
      if (i === j) {
        if (value <= 0) return Number.NEGATIVE_INFINITY;
        factor[i][0] = Math.sqrt(value);
        logdet += 2 * Math.log(factor[i][0]);
      } else factor[i][i - j] = value / factor[j][0];
    }
    let residual = values[i];
    for (let j = Math.max(0, i - BANDWIDTH); j < i; j++) residual -= factor[i][i - j] * whitened[j];
    whitened[i] = residual / factor[i][0];
    quadratic += whitened[i] * whitened[i];
  }
  const variance = quadratic / n;
  return variance > 0 ? -0.5 * (n * (Math.log(2 * Math.PI) + 1 + Math.log(variance)) + logdet) : Number.NEGATIVE_INFINITY;
}

function Labels({ xTicks, yTicks, xAt, labelY, digits = 1, xDigits = digits }: { xTicks: number[]; yTicks: number[]; xAt: number; labelY: number; digits?: number; xDigits?: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {xTicks.map((x) => <text key={`x${x}`} x={r2(sx(x))} y={r2(sy(labelY))} textAnchor="middle">{num(x, xDigits)}</text>)}
    {yTicks.filter((value, i, a) => a.indexOf(value) === i).map((y) => <text key={`y${y}`} x={r2(sx(xAt) - 5)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, digits)}</text>)}
  </g>;
}

function Correlogram({ title, values, color, locale = 'es' }: { title: string; values: number[]; color: string; locale?: Locale }) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  return <div style={{ minWidth: 0 }}>
    <p style={{ margin: '0.4rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{title}</p>
    <Plot x={[-5, LAGS + 1]} y={[-1.4, 1.15]} axes={false} equal={false} height={210} grid="major" xStep={5} yStep={0.5} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={title}>
      <Labels xTicks={[0, 5, 10, 15, 20, 25, 30]} yTicks={[-1, 0, 1]} xAt={0} labelY={-1.28} digits={0} />
      <Segment from={[0, 0]} to={[LAGS, 0]} color="var(--ink-2)" width={1} />
      {values.map((value, lag) => <Segment key={lag} from={[lag, 0]} to={[lag, value]} color={color} width={3} />)}
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Retardo mensual")}{""}</div>
  </div>;
}

function SurfaceCells({ values, min, max }: { values: number[][]; min: number; max: number }) {
  const { sx, sy } = usePlot();
  const span = Math.max(1e-12, max - min);
  return <g aria-hidden="true">{values.flatMap((row, j) => row.map((value, i) => {
    const x = GRID[i];
    const y = GRID[j];
    const opacity = 0.1 + 0.85 * (value - min) / span;
    return <rect key={`${i}-${j}`} x={r2(sx(x - 0.05))} y={r2(sy(y + 0.05))}
      width={r2(sx(x + 0.05) - sx(x - 0.05))} height={r2(sy(y - 0.05) - sy(y + 0.05))}
      fill="var(--viz-1)" fillOpacity={r2(opacity)} />;
  }))}</g>;
}

/** ACF, PACF y superficie de un modelo explícito sobre la serie seleccionada. */
export default function AirlineModelExplorer({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [useLog, setUseLog] = useState(true);
  const [regular, setRegular] = useState(true);
  const [seasonal, setSeasonal] = useState(true);
  const [theta, setTheta] = useState(-0.4);
  const [Theta, setThetaSeasonal] = useState(-0.4);
  const data = useMemo(() => {
    let values = PASSENGERS.map((x) => useLog ? Math.log(x) : x);
    if (regular) values = difference(values, 1);
    if (seasonal) values = difference(values, PERIOD);
    return values;
  }, [useLog, regular, seasonal]);
  const { acf, pacf } = useMemo(() => correlations(data), [data]);
  const surface = useMemo(() => {
    const values = GRID.map((s) => GRID.map((t) => profileLikelihood(data, t, s)));
    let min = Infinity, max = -Infinity, bestTheta = 0, bestSeasonal = 0;
    for (let j = 0; j < GRID.length; j++) for (let i = 0; i < GRID.length; i++) {
      const value = values[j][i];
      if (value < min) min = value;
      if (value > max) { max = value; bestTheta = GRID[i]; bestSeasonal = GRID[j]; }
    }
    return { values, min, max, bestTheta, bestSeasonal };
  }, [data]);
  const selected = useMemo(() => profileLikelihood(data, theta, Theta), [data, theta, Theta]);
  const low = Math.min(...data), high = Math.max(...data);
  const pad = Math.max((high - low) * 0.13, 1e-6);
  const points: Vec2[] = data.map((value, i) => [i + 1, value]);
  const axisDigits = useLog ? 2 : 1;
  return <Widget locale={locale} layout="bottom" hint={tr("Activa logaritmo y diferencias; compara las firmas y mueve θ y Θ sobre la superficie.")} onReset={() => { setUseLog(true); setRegular(true); setSeasonal(true); setTheta(-0.4); setThetaSeasonal(-0.4); }} controls={<>
    <Toggle label={tr("Logaritmo")} checked={useLog} onChange={setUseLog} />
    <Toggle label={tr("Diferencia regular (1−B)")} checked={regular} onChange={setRegular} />
    <Toggle label={tr("Diferencia estacional (1−B¹²)")} checked={seasonal} onChange={setSeasonal} />
    <Slider label={tr("MA regular θ")} value={theta} min={-0.9} max={0.9} step={0.1} onChange={setTheta} />
    <Slider label={tr("MA estacional Θ")} value={Theta} min={-0.9} max={0.9} step={0.1} onChange={setThetaSeasonal} />
  </>} readouts={<>
    <Readout label={tr("Observaciones en la serie actual")} value={String(data.length)} />
    <Readout label={tr("Log-verosimilitud del punto")} value={num(selected, 2)} />
    <Readout label={tr("Máximo de la cuadrícula")} value={num(surface.max, 2)} />
    <Readout label={tr("θ y Θ del máximo de cuadrícula")} value={`${num(surface.bestTheta, 1)}, ${num(surface.bestSeasonal, 1)}`} />
    <Readout label={tr("Diferencia frente al máximo")} value={num(selected - surface.max, 2)} />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("AirPassengers contiene 144 totales mensuales de 1949 a 1960, en miles de pasajeros; son los mismos datos de la lección anterior. Fuente:")}{" "}<a href="https://stat.ethz.ch/R-manual/R-devel/library/datasets/html/AirPassengers.html" target="_blank" rel="noreferrer">R Datasets</a>{""}{tr(". Las diferencias pierden una y doce observaciones, respectivamente; aquí el eje de tiempo empieza en la primera observación transformada disponible.")}{"\n    "}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 265px), 1fr))', gap: '0.7rem' }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0.4rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Serie después de las operaciones elegidas")}{""}</p>
        <Plot x={[-30, data.length + 5]} y={[low - 2.5 * pad, high + pad]} axes={false} grid="major" xStep={50} equal={false} height={210} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={tr("Serie de pasajeros tras la transformación seleccionada")}>
          <Labels xTicks={[0, 50, 100]} yTicks={[low, (low + high) / 2, high]} xAt={0} labelY={low - 1.5 * pad} digits={axisDigits} xDigits={0} />
          <Curve points={points} color="var(--viz-1)" width={1.6} />
        </Plot>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Observación transformada")}{""}</div>
      </div>
      <Correlogram locale={locale} title={tr("ACF muestral")} values={acf} color="var(--viz-2)" />
      <Correlogram locale={locale} title={tr("PACF muestral")} values={pacf} color="var(--viz-3)" />
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("La ACF usa autocovarianzas centradas con divisor n; la PACF se calcula a partir de ellas mediante Durbin-Levinson. El aspecto de una sola muestra no identifica automáticamente un orden. El modelo de aerolíneas se aplica habitualmente al logaritmo con ambas diferencias: su componente MA tiene retardos 0, 1, 12 y 13.")}{"\n    "}</p>
    <p style={{ margin: '0.7rem 0.4rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Superficie de log-verosimilitud del vector seleccionado")}{""}</p>
    <Plot x={[-1.3, 1.05]} y={[-1.3, 1.05]} axes={false} equal={false} height={270} grid={false} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={tr("Superficie de verosimilitud en el plano θ y Θ")}>
      <SurfaceCells values={surface.values} min={surface.min} max={surface.max} />
      <Labels xTicks={[-0.8, -0.4, 0, 0.4, 0.8]} yTicks={[-0.8, -0.4, 0, 0.4, 0.8]} xAt={-0.95} labelY={-1.12} />
      <PointMark at={[surface.bestTheta, surface.bestSeasonal]} color="var(--viz-3)" r={5} />
      <PointMark at={[theta, Theta]} color="var(--viz-2)" r={6} hollow />
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("θ horizontal; Θ vertical. Un tono más intenso indica mayor log-verosimilitud.")}{""}</div>
    <Legend items={[{ label: tr("Punto elegido"), color: 'var(--viz-2)', kind: 'dot' }, { label: tr("Máximo de cuadrícula"), color: 'var(--viz-3)', kind: 'dot' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("Para cada par se supone que el vector actual tiene media cero y covarianza exacta de (1+θB)(1+ΘB¹²)ε, con innovación gaussiana; σ² se maximiza analíticamente. La densidad conjunta se calcula por Cholesky bandeado, sin fijar innovaciones iniciales a cero. La cuadrícula va de −0.9 a 0.9 en pasos de 0.1 y su máximo no es un óptimo continuo.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Esta es la verosimilitud del vector transformado o diferenciado seleccionado, sin modelar los valores iniciales en niveles; no incluye un jacobiano de transformación ni una verosimilitud completa de los niveles originales. Al cambiar la transformación o las diferencias cambia el vector observado: no uses estas cifras para comparar directamente modelos entre esas opciones. El mapa es descriptivo, no una región de confianza.")}{"\n    "}</p>
  </Widget>;
}
