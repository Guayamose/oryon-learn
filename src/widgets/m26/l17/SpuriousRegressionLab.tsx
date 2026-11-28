import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Plot, Curve, Histogram, usePlot, rng, num, pct, r2, type Vec2 } from '@/widgets/kit';

type Mode = 'levels' | 'differences';
type Fit = { intercept: number; slope: number; r2: number; t: number; dw: number };
type Pair = { levelsX: number[]; levelsY: number[]; dx: number[]; dy: number[] };
const REPLICAS = 1200;
const HIST_LIMIT = 12;

function generatePair(n: number, random: ReturnType<typeof rng>): Pair {
  let x = 0, y = 0;
  const levelsX: number[] = [], levelsY: number[] = [], dx: number[] = [], dy: number[] = [];
  for (let t = 0; t < n; t++) {
    const u = random.normal(), v = random.normal();
    x += u; y += v;
    dx.push(u); dy.push(v); levelsX.push(x); levelsY.push(y);
  }
  return { levelsX, levelsY, dx, dy };
}

/** OLS con intercepto y varianza residual dividida por n−2. */
function regress(x: number[], y: number[]): Fit | null {
  const n = x.length;
  if (n < 3 || y.length !== n) return null;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < n; i++) {
    const cx = x[i] - mx, cy = y[i] - my;
    xx += cx * cx; yy += cy * cy; xy += cx * cy;
  }
  if (!(xx > 1e-14) || !(yy > 1e-14)) return null;
  const slope = xy / xx, intercept = my - slope * mx;
  let rss = 0, differences = 0, previous = 0;
  for (let i = 0; i < n; i++) {
    const e = y[i] - intercept - slope * x[i];
    rss += e * e;
    if (i > 0) differences += (e - previous) ** 2;
    previous = e;
  }
  if (!(rss > 1e-14) || !Number.isFinite(rss)) return null;
  const t = slope / Math.sqrt(rss / (n - 2) / xx);
  return Number.isFinite(t) ? { intercept, slope, r2: Math.max(0, Math.min(1, xy * xy / (xx * yy))), t, dw: differences / rss } : null;
}

function logGamma(z: number): number {
  const c = [0.9999999999998099, 676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  const x = z - 1;
  let s = c[0];
  for (let i = 1; i < c.length; i++) s += c[i] / (x + i);
  const t = x + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(s);
}

function betaFraction(a: number, b: number, x: number): number {
  const tiny = 1e-300;
  let c = 1, d = 1 - (a + b) * x / (a + 1);
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    let aa = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 3e-14) break;
  }
  return h;
}

function betaRegularized(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const factor = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x));
  return x < (a + 1) / (a + b + 2) ? factor * betaFraction(a, b, x) / a : 1 - factor * betaFraction(b, a, 1 - x) / b;
}

/** Cola bilateral de Student: I_{ν/(ν+t²)}(ν/2, 1/2). */
function studentP(t: number, df: number): number {
  return Math.max(0, Math.min(1, betaRegularized(df / (df + t * t), df / 2, 0.5)));
}

function studentCritical(df: number): number {
  let low = 0, high = 20;
  for (let i = 0; i < 52; i++) {
    const mid = (low + high) / 2;
    if (studentP(mid, df) > 0.05) low = mid; else high = mid;
  }
  return (low + high) / 2;
}

function studentDensity(t: number, df: number): number {
  return Math.exp(logGamma((df + 1) / 2) - logGamma(df / 2) - 0.5 * Math.log(df * Math.PI) - (df + 1) / 2 * Math.log1p(t * t / df));
}

function monteCarlo(n: number, seed: number) {
  const random = rng(1261700 + seed);
  const levels: number[] = [], differences: number[] = [];
  for (let i = 0; i < REPLICAS; i++) {
    const pair = generatePair(n, random);
    const l = regress(pair.levelsX, pair.levelsY), d = regress(pair.dx, pair.dy);
    if (l) levels.push(l.t);
    if (d) differences.push(d.t);
  }
  return { levels, differences };
}

function Dots({ x, y }: { x: number[]; y: number[] }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true">{x.map((value, i) => <circle key={i} cx={r2(sx(value))} cy={r2(sy(y[i]))} r={2} fill="var(--viz-1)" fillOpacity={0.55} />)}</g>;
}

function domain(values: number[]): [number, number] {
  const lo = Math.min(...values), hi = Math.max(...values);
  const pad = Math.max((hi - lo) * 0.08, 0.1);
  return [lo - pad, hi + pad];
}

export default function SpuriousRegressionLab({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [n, setN] = useState(200);
  const [seed, setSeed] = useState(1);
  const [mode, setMode] = useState<Mode>('levels');
  const pair = useMemo(() => generatePair(n, rng(261700 + seed)), [n, seed]);
  const simulation = useMemo(() => monteCarlo(n, seed), [n, seed]);
  const critical = useMemo(() => studentCritical(n - 2), [n]);
  const x = mode === 'levels' ? pair.levelsX : pair.dx;
  const y = mode === 'levels' ? pair.levelsY : pair.dy;
  const fit = useMemo(() => regress(x, y), [x, y]);
  const values = simulation[mode];
  const rejected = values.filter((t) => Math.abs(t) > critical).length;
  const rate = values.length ? rejected / values.length : null;
  const mcSe = rate === null ? null : Math.sqrt(rate * (1 - rate) / values.length);
  const outside = values.filter((t) => Math.abs(t) > HIST_LIMIT).length;
  const p = fit ? studentP(fit.t, n - 2) : null;
  const pDisplay = p === null ? tr("No definido") : p < 0.0001 ? '< 0.0001' : num(p, 4);
  const xd = domain(x), yd = domain(y);
  const line: Vec2[] = fit ? [[xd[0], fit.intercept + fit.slope * xd[0]], [xd[1], fit.intercept + fit.slope * xd[1]]] : [];

  return <Widget locale={locale}
    hint={tr("Alterna entre niveles y diferencias con las mismas innovaciones. Aumenta n y observa la frecuencia de falsas alarmas.")}
    onReset={() => { setN(200); setSeed(1); setMode('levels'); }}
    controls={<>
      <Segmented label={tr("Regresión")} value={mode} onChange={setMode} options={[{ value: 'levels', label: tr("Niveles") }, { value: 'differences', label: tr("Diferencias") }]} />
      <Slider label={tr("Observaciones n")} value={n} min={50} max={800} step={50} onChange={setN} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={10} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("R² del par visible")} value={fit ? num(fit.r2, 3) : tr("No definido")} emphasis />
      <Readout label={tr("t de la pendiente")} value={fit ? num(fit.t, 3) : tr("No definido")} />
      <Readout label="Durbin-Watson" value={fit ? num(fit.dw, 3) : tr("No definido")} />
      <Readout label={tr("p convencional bilateral")} value={pDisplay} />
      <Readout label={tr("Falsas alarmas simuladas")} value={rate === null ? tr("No definido") : `${rejected}/${values.length} (${pct(rate, 1)})`} emphasis />
      <Readout label={tr("Error MC estimado, una desviación")} value={mcSe === null ? tr("No definido") : pct(mcSe, 1)} />
      <Readout label={tr("Valores fuera del histograma")} value={`${outside} / ${values.length}`} />
    </>}
  >
    <div style={{ minWidth: 0, padding: '0.25rem' }}>
      <p style={{ margin: '0 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Par visible: puntos observados y recta OLS con intercepto.")}{""}</p>
      <Plot x={xd} y={yd} height={230} equal={false} grid="major" xLabel="X" yLabel="Y" ariaLabel={tr("Dispersión y recta de regresión del par simulado")}>
        <Dots x={x} y={y} />
        {line.length === 2 && <Curve points={line} color="var(--viz-2)" width={2.5} />}
      </Plot>
      <p style={{ margin: '0.65rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Distribución de t en")}{" "}{REPLICAS} {""}{tr("pares nuevos, comparada con la referencia t convencional.")}{""}</p>
      <Histogram values={values} bins={48} domain={[-HIST_LIMIT, HIST_LIMIT]} density height={230} name={tr("Estadístico simulado")} x={{ label: tr("estadístico t") }}
        overlay={{ name: `${en ? "t reference" : "Referencia t"}(${n - 2})`, f: (v) => studentDensity(v, n - 2), color: 'var(--viz-2)' }} />
      <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("Los dos paseos parten de cero y suman innovaciones normales estándar independientes. La vista de diferencias usa exactamente esas innovaciones, con el mismo número de filas. La simulación para el histograma usa otro flujo reproducible, independiente del par visible.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("El contraste bilateral rechaza si |t| supera")}{" "}{num(critical, 3)}{""}{tr(", el cuantil 97.5 % de t con n−2 grados de libertad. Bajo independencia, cada rechazo es una falsa alarma. Las tasas se calculan con las réplicas válidas; el error mostrado mide la variación Monte Carlo aproximada. El histograma muestra solo t entre −")}{""}{HIST_LIMIT} y {HIST_LIMIT}{""}{tr(", pero el contador de falsas alarmas incluye también las colas omitidas.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("En niveles, la referencia t convencional y su p no son válidos: la dependencia temporal de los residuos altera la inferencia. Para las diferencias, bajo este modelo iid gaussiano, el contraste convencional tiene tamaño 5 %; eso permite falsas alarmas y no garantiza el mismo resultado en cada muestra. Diferenciar no soluciona por sí solo cualquier problema de series temporales.")}{"\n      "}</p>
    </div>
  </Widget>;
}
