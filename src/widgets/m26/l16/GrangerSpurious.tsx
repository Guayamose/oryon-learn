import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num, type Series } from '@/widgets/kit';

const BURN = 100;
type Fit = { coefficients: number[]; rss: number; df: number };
type Test = { coefficient: number; f: number; p: number; df: number };

/** Un factor común Z precede un paso a X y dos a Y; X no entra en la ecuación de Y. */
function generate(n: number, noise: number, seed: number) {
  const random = rng(261600 + seed);
  const total = n + BURN + 2;
  const z = Array.from({ length: total }, () => random.normal());
  const ex = Array.from({ length: total }, () => random.normal());
  const ey = Array.from({ length: total }, () => random.normal());
  const x = Array(total).fill(0) as number[];
  const y = Array(total).fill(0) as number[];
  for (let t = 2; t < total; t++) {
    x[t] = z[t - 1] + noise * ex[t];
    y[t] = 0.35 * y[t - 1] + z[t - 2] + noise * ey[t];
  }
  return Array.from({ length: n }, (_, i) => {
    const t = i + BURN + 2;
    return { y: y[t], lagY: y[t - 1], lagX: x[t - 1], lagZ: z[t - 2] };
  });
}

/** QR de Gram-Schmidt modificado con una segunda ortogonalización. */
function ols(columns: number[][], y: number[]): Fit | null {
  const n = y.length, k = columns.length;
  if (n <= k || columns.some((column) => column.length !== n)) return null;
  const q: number[][] = [];
  const r = Array.from({ length: k }, () => Array(k).fill(0) as number[]);
  for (let j = 0; j < k; j++) {
    const v = [...columns[j]];
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < j; i++) {
        const dot = q[i].reduce((s, value, t) => s + value * v[t], 0);
        r[i][j] += dot;
        for (let t = 0; t < n; t++) v[t] -= dot * q[i][t];
      }
    }
    const length = Math.sqrt(v.reduce((s, value) => s + value * value, 0));
    if (!(length > 1e-12) || !Number.isFinite(length)) return null;
    r[j][j] = length;
    q.push(v.map((value) => value / length));
  }
  const qty = q.map((column) => column.reduce((s, value, i) => s + value * y[i], 0));
  const coefficients = Array(k).fill(0) as number[];
  for (let i = k - 1; i >= 0; i--) {
    let value = qty[i];
    for (let j = i + 1; j < k; j++) value -= r[i][j] * coefficients[j];
    coefficients[i] = value / r[i][i];
  }
  const rss = y.reduce((sum, value, t) => {
    const predicted = coefficients.reduce((s, beta, j) => s + beta * columns[j][t], 0);
    return sum + (value - predicted) ** 2;
  }, 0);
  return Number.isFinite(rss) && rss > 0 ? { coefficients, rss, df: n - k } : null;
}

function logGamma(z: number): number {
  const c = [0.9999999999998099, 676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  const x = z - 1;
  let sum = c[0];
  for (let i = 1; i < c.length; i++) sum += c[i] / (x + i);
  const t = x + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(sum);
}

/** Fracción continua de la beta incompleta regularizada. */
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
  return x < (a + 1) / (a + b + 2)
    ? factor * betaFraction(a, b, x) / a
    : 1 - factor * betaFraction(b, a, 1 - x) / b;
}

/** F de una restricción: β_X = 0; P(F₁,df ≥ F) mediante beta incompleta. */
function granger(rows: ReturnType<typeof generate>, conditioned: boolean): Test | null {
  const y = rows.map((r) => r.y);
  const common = [rows.map(() => 1), rows.map((r) => r.lagY)];
  if (conditioned) common.push(rows.map((r) => r.lagZ));
  const restricted = ols(common, y);
  const full = ols([...common, rows.map((r) => r.lagX)], y);
  if (!restricted || !full) return null;
  const f = Math.max(0, (restricted.rss - full.rss) / (full.rss / full.df));
  const p = betaRegularized(full.df / (full.df + f), full.df / 2, 0.5);
  return Number.isFinite(p) ? { coefficient: full.coefficients[full.coefficients.length - 1], f, p: Math.max(0, Math.min(1, p)), df: full.df } : null;
}

export default function GrangerSpurious({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [n, setN] = useState(200);
  const [noise, setNoise] = useState(0.8);
  const [seed, setSeed] = useState(1);
  const rows = useMemo(() => generate(n, noise, seed), [n, noise, seed]);
  const omitted = useMemo(() => granger(rows, false), [rows]);
  const conditioned = useMemo(() => granger(rows, true), [rows]);
  const pvalue = (test: Test | null) => !test ? tr("No definido") : test.p < 0.0001 ? '< 0.0001' : num(test.p, 4);
  const decision = (test: Test | null) => !test ? tr("No definido") : test.p < 0.05 ? tr("Rechaza al 5 %") : tr("No rechaza al 5 %");
  const series: Series[] = [
    { name: 'Yₜ', color: 'var(--viz-1)', points: rows.slice(0, 80).map((r, i) => [i + 1, r.y]) },
    { name: 'Xₜ₋₁', color: 'var(--viz-2)', points: rows.slice(0, 80).map((r, i) => [i + 1, r.lagX]) },
    { name: 'Zₜ₋₂', color: 'var(--viz-5)', points: rows.slice(0, 80).map((r, i) => [i + 1, r.lagZ]) },
  ];

  return <Widget locale={locale}
    hint={tr("Compara ambos contrastes; cambia la semilla, n y el ruido para ver que una muestra no garantiza la misma conclusión.")}
    onReset={() => { setN(200); setNoise(0.8); setSeed(1); }}
    controls={<>
      <Slider label={tr("Observaciones en la regresión")} value={n} min={80} max={400} step={40} onChange={setN} />
      <Slider label={tr("Desviación típica del ruido")} value={noise} min={0.3} max={2} step={0.1} onChange={setNoise} format={(v) => num(v, 1)} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={10} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("p sin Z")} value={pvalue(omitted)} emphasis />
      <Readout label={tr("Contraste sin Z")} value={decision(omitted)} />
      <Readout label={tr("p con Z")} value={pvalue(conditioned)} emphasis />
      <Readout label={tr("Contraste con Z")} value={decision(conditioned)} />
      <Readout label={tr("Coeficiente X sin / con Z")} value={omitted && conditioned ? `${num(omitted.coefficient, 3)} / ${num(conditioned.coefficient, 3)}` : tr("No definido")} />
      <Readout label={tr("F sin / con Z")} value={omitted && conditioned ? `${num(omitted.f, 2)} / ${num(conditioned.f, 2)}` : tr("No definido")} />
    </>}
  >
    <div style={{ minWidth: 0, padding: '0.25rem' }}>
      <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Primeras 80 observaciones alineadas de Yₜ, Xₜ₋₁ y el factor común Zₜ₋₂.")}{""}</p>
      <LineChart series={series} x={{ label: tr("fila de la regresión") }} height={230} endDots={false} hover={false} />
      <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("El modelo simulado es Xₜ = Zₜ₋₁ + σuₜ y Yₜ = 0.35Yₜ₋₁ + Zₜ₋₂ + σvₜ. Z, u y v son ruidos normales estándar independientes y σ es el control de ruido. Se descartan 100 pasos iniciales. El retardo Xₜ₋₁ contiene información de Zₜ₋₂, que también interviene en Yₜ, aunque X no aparezca en la ecuación estructural de Y.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Cada contraste compara dos regresiones de Yₜ por mínimos cuadrados: ambas incluyen constante y Yₜ₋₁; la no restringida añade Xₜ₋₁. En la comparación con Z, ambas añaden Zₜ₋₂. La nula es que el coeficiente de Xₜ₋₁ vale cero. Se usa F = (RSS restringida − RSS completa)/(RSS completa/gl), con una restricción y gl = n − 3 sin Z o n − 4 con Z.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Los valores p son colas de la distribución F(1, gl), la referencia habitual del contraste; con regresores dinámicos su calibración finita no es automática. La señal predictiva puede desaparecer al incluir el factor observado, pero los resultados varían entre muestras. Granger mide capacidad predictiva condicionada al conjunto de información, no demuestra causalidad estructural.")}{"\n      "}</p>
    </div>
  </Widget>;
}
