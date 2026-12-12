import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { LineChart, Readout, Select, Slider, Toggle, Widget, num, type Vec2 } from '@/widgets/kit';

// AirPassengers, enero de 1949 a diciembre de 1960, copiados del MDX actual m26-l10.
// Fuente: https://stat.ethz.ch/R-manual/R-devel/library/datasets/html/AirPassengers.html
const PASSENGERS = [
  112,118,132,129,121,135,148,148,136,119,104,118,115,126,141,135,125,149,170,170,158,133,114,140,
 145,150,178,163,172,178,199,199,184,162,146,166,171,180,193,181,183,218,230,242,209,191,172,194,
 196,196,236,235,229,243,264,272,237,211,180,201,204,188,235,227,234,264,302,293,259,229,203,229,
 242,233,267,269,270,315,364,347,312,274,237,278,284,277,317,313,318,374,413,405,355,306,271,306,
 315,301,356,348,355,422,465,467,404,347,305,336,340,318,362,348,363,435,491,505,404,359,310,337,
 360,342,406,396,420,472,548,559,463,407,362,405,417,391,419,461,472,535,622,606,508,461,390,432,
];

type Matrix = number[][];
type Model = { T: Matrix; Q: Matrix; R: Matrix; names: string[]; seasonal: number[]; regressor: number | null; };
type Fit = { model: Model; mean: number[][]; cov: Matrix[]; loglik: number };
const zeros = (n: number, m = n): Matrix => Array.from({ length: n }, () => Array(m).fill(0));
const eye = (n: number): Matrix => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => +(i === j)));
const transpose = (a: Matrix): Matrix => a[0].map((_, j) => a.map((row) => row[j]));
const mm = (a: Matrix, b: Matrix): Matrix => a.map((row) => b[0].map((_, j) => row.reduce((s, v, k) => s + v * b[k][j], 0)));
const mv = (a: Matrix, x: number[]): number[] => a.map((row) => row.reduce((s, v, i) => s + v * x[i], 0));
const dot = (a: number[], b: number[]): number => a.reduce((s, v, i) => s + v * b[i], 0);
const add = (a: Matrix, b: Matrix, factor = 1): Matrix => a.map((row, i) => row.map((v, j) => v + factor * b[i][j]));
const symmetric = (a: Matrix): Matrix => a.map((row, i) => row.map((v, j) => (v + a[j][i]) / 2));

/** Soluciona A X=B mediante Cholesky, con A simétrica definida positiva. */
function solvePositive(a: Matrix, b: Matrix): Matrix {
  const n = a.length, columns = b[0].length, l = zeros(n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let v = a[i][j];
    for (let k = 0; k < j; k++) v -= l[i][k] * l[j][k];
    if (i === j) {
      if (!(v > 0)) throw new Error('La covarianza predictiva no es definida positiva.');
      l[i][j] = Math.sqrt(v);
    } else l[i][j] = v / l[j][j];
  }
  const y = zeros(n, columns), x = zeros(n, columns);
  for (let col = 0; col < columns; col++) {
    for (let i = 0; i < n; i++) {
      let v = b[i][col];
      for (let k = 0; k < i; k++) v -= l[i][k] * y[k][col];
      y[i][col] = v / l[i][i];
    }
    for (let i = n - 1; i >= 0; i--) {
      let v = y[i][col];
      for (let k = i + 1; k < n; k++) v -= l[k][i] * x[k][col];
      x[i][col] = v / l[i][i];
    }
  }
  return x;
}

/** Arma el sistema, reservando un único estado para Nyquist cuando s es par. */
function assemble(slope: boolean, period: number, harmonics: number, regression: boolean): Model {
  const names = ['nivel'];
  if (slope) names.push('pendiente');
  const seasonal: number[] = [];
  for (let j = 1; j <= harmonics; j++) {
    seasonal.push(names.length);
    names.push(`cos ${j}`);
    if (!(period % 2 === 0 && j === period / 2)) names.push(`sin ${j}`);
  }
  const regressor = regression ? names.length : null;
  if (regression) names.push('coeficiente');
  const n = names.length, T = eye(n), Q = zeros(n), R = eye(n);
  Q[0][0] = 0.0003;
  if (slope) { T[0][1] = 1; Q[1][1] = 0.00001; }
  seasonal.forEach((index, i) => {
    const j = i + 1, theta = 2 * Math.PI * j / period;
    Q[index][index] = 0.0001;
    if (period % 2 === 0 && j === period / 2) T[index][index] = -1;
    else {
      T[index][index] = Math.cos(theta); T[index][index + 1] = Math.sin(theta);
      T[index + 1][index] = -Math.sin(theta); T[index + 1][index + 1] = Math.cos(theta);
      Q[index + 1][index + 1] = 0.0001;
    }
  });
  return { T, Q, R, names, seasonal, regressor };
}

function design(model: Model, t: number): number[] {
  const z = Array(model.names.length).fill(0);
  z[0] = 1;
  for (const i of model.seasonal) z[i] = 1;
  if (model.regressor !== null) z[model.regressor] = t >= 72 ? 1 : 0;
  return z;
}

/** Filtra y suaviza log AirPassengers con P inicial difusa aproximada. */
export function fitStructural(slope: boolean, period: number, harmonics: number, regression: boolean, obsSd: number): Fit {
  const model = assemble(slope, period, harmonics, regression);
  const n = model.names.length, tt = transpose(model.T), h = obsSd * obsSd;
  let a = Array(n).fill(0), p = eye(n).map((row) => row.map((v) => v * 10000));
  const predicted: number[][] = [], predictedCov: Matrix[] = [], filtered: number[][] = [], filteredCov: Matrix[] = [];
  let loglik = 0;
  for (let t = 0; t < PASSENGERS.length; t++) {
    if (t > 0) { a = mv(model.T, a); p = symmetric(add(mm(mm(model.T, p), tt), model.Q)); }
    predicted.push(a.slice()); predictedCov.push(p.map((row) => row.slice()));
    const z = design(model, t), pz = mv(p, z), f = dot(z, pz) + h;
    const innovation = Math.log(PASSENGERS[t]) - dot(z, a);
    loglik -= 0.5 * (Math.log(2 * Math.PI * f) + innovation * innovation / f);
    const k = pz.map((v) => v / f);
    a = a.map((value, i) => value + k[i] * innovation);
    // Joseph conserva simetría y positividad con inicialización difusa aproximada.
    const update = eye(n).map((row, i) => row.map((v, j) => v - k[i] * z[j]));
    p = symmetric(add(mm(mm(update, p), transpose(update)), k.map((ki) => k.map((kj) => h * ki * kj))));
    filtered.push(a.slice()); filteredCov.push(p.map((row) => row.slice()));
  }
  const mean = filtered.map((row) => row.slice()), cov = filteredCov.map((m) => m.map((row) => row.slice()));
  for (let t = PASSENGERS.length - 2; t >= 0; t--) {
    const cross = mm(filteredCov[t], tt);
    const gain = transpose(solvePositive(predictedCov[t + 1], transpose(cross)));
    const delta = mean[t + 1].map((v, i) => v - predicted[t + 1][i]);
    const correction = mv(gain, delta);
    mean[t] = filtered[t].map((v, i) => v + correction[i]);
    cov[t] = symmetric(add(filteredCov[t], mm(mm(gain, add(cov[t + 1], predictedCov[t + 1], -1)), transpose(gain))));
  }
  return { model, mean, cov, loglik };
}

function projection(fit: Fit, vectorAt: (t: number) => number[]) {
  const points: Vec2[] = [], band: [number, number, number][] = [];
  for (let t = 0; t < PASSENGERS.length; t++) {
    const vector = vectorAt(t), value = dot(vector, fit.mean[t]);
    const sd = Math.sqrt(Math.max(0, dot(vector, mv(fit.cov[t], vector))));
    points.push([t + 1, value]); band.push([t + 1, value - 1.96 * sd, value + 1.96 * sd]);
  }
  return { points, band };
}

function matrixText(matrix: Matrix): string {
  return matrix.map((row) => row.map((v) => (Math.abs(v) < 1e-12 ? '0' : num(v, Math.abs(v) < 0.001 ? 6 : 3)).padStart(9)).join(' ')).join('\n');
}

/** Apila componentes y observa sus matrices y sus estimaciones suavizadas. */
export default function StructuralComponentsLego({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [slope, setSlope] = useState(true);
  const [period, setPeriod] = useState('12');
  const [harmonics, setHarmonics] = useState(3);
  const [regression, setRegression] = useState(false);
  const [obsSd, setObsSd] = useState(0.05);
  const [month, setMonth] = useState(72);
  const s = Number(period), k = Math.min(harmonics, Math.floor(s / 2));
  const fit = useMemo(() => fitStructural(slope, s, k, regression, obsSd), [slope, s, k, regression, obsSd]);
  const { model } = fit, n = model.names.length;
  const select = (indices: number[]) => { const v = Array(n).fill(0); indices.forEach((i) => { v[i] = 1; }); return v; };
  const signal = projection(fit, (t) => design(model, t));
  const level = projection(fit, () => select([0]));
  const seasonal = projection(fit, () => select(model.seasonal));
  const reg = projection(fit, (t) => model.regressor === null || t < 72 ? Array(n).fill(0) : select([model.regressor]));
  const trend = slope ? projection(fit, () => select([1])) : null;
  const raw: Vec2[] = PASSENGERS.map((v, t) => [t + 1, Math.log(v)]);
  const periodChange = (value: string) => { setPeriod(value); setHarmonics((old) => Math.min(old, Math.floor(Number(value) / 2))); };
  return <Widget locale={locale} layout="bottom" hint={tr("Añade componentes y observa cómo cambian las matrices y el reparto de la señal suavizada.")}
    onReset={() => { setSlope(true); setPeriod('12'); setHarmonics(3); setRegression(false); setObsSd(0.05); setMonth(72); }}
    controls={<>
      <Toggle label={tr("Pendiente local")} checked={slope} onChange={setSlope} />
      <Toggle label={tr("Regresor escalón ilustrativo")} checked={regression} onChange={setRegression} />
      <Select label={tr("Periodo s en meses")} value={period} onChange={periodChange} options={[{ value: '5', label: '5' }, { value: '6', label: '6' }, { value: '12', label: '12' }, { value: '13', label: '13' }]} />
      <Slider label={tr("Armónicos k")} value={k} min={0} max={Math.floor(s / 2)} step={1} onChange={setHarmonics} />
      <Slider label={tr("Desviación observacional")} value={obsSd} min={0.01} max={0.15} step={0.01} onChange={setObsSd} />
      <Slider label={tr("Mes para mostrar Zₜ")} value={month} min={1} max={144} step={1} onChange={setMonth} />
    </>}
    readouts={<>
      <Readout label={tr("Dimensión del estado")} value={String(n)} />
      <Readout label={tr("Frecuencias estacionales")} value={String(k)} />
      <Readout label={tr("Log-verosimilitud aproximada")} value={num(fit.loglik, 2)} />
      <Readout label={tr("Señal suavizada, mes 144")} value={num(signal.points[143][1], 4)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Datos reales: logaritmo de AirPassengers mensual, 1949 a 1960, miles de pasajeros.")}{" "}<a href="https://stat.ethz.ch/R-manual/R-devel/library/datasets/html/AirPassengers.html" target="_blank" rel="noreferrer">{""}{tr("Fuente: R Datasets")}{""}</a>{""}{tr(". El ajuste usa toda la muestra y no es una predicción fuera de muestra.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Modelo: aₜ=T aₜ₋₁+Rηₜ, yₜ=Zₜaₜ+εₜ, con Var(η)=Q y Var(ε)=σ². Nivel y estacionalidad reciben varianzas 0,0003 y 0,0001 por estado; pendiente 0,00001; el coeficiente del escalón es constante. La inicialización usa a₀=0, P₀=10 000 I: es difusa aproximada. Las varianzas son elecciones explícitas, no estimaciones.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El indicador ficticio vale 0 hasta el mes 72 y 1 a partir del 73; sirve para explorar una intervención hipotética, sin interpretación causal. El nivel y el coeficiente pueden repartirse la señal de maneras inciertas. Los armónicos usan rotaciones de 2πj/s; si s es par, el último armónico j=s/2 tiene un único estado alternante.")}{""}</p>
    <details style={{ margin: '0.8rem 0', minWidth: 0 }}>
      <summary>{""}{tr("Ver matrices y orden de los estados")}{""}</summary>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Estados:")}{" "}{model.names.map(tr).join(', ')}{""}{tr(". Z corresponde al mes")}{" "}{month}{""}{tr("; R es identidad. Q muestra las varianzas de las perturbaciones, con cero para un coeficiente fijo. H=σ²=")}{""}{num(obsSd * obsSd, 4)}.</p>
      <div style={{ overflowX: 'auto', maxWidth: '100%' }}><pre style={{ fontSize: '0.72rem', lineHeight: 1.45 }}>{`T =\n${matrixText(model.T)}\n\nZₜ =\n${matrixText([design(model, month - 1)])}\n\nR =\n${matrixText(model.R)}\n\nQ =\n${matrixText(model.Q)}`}</pre></div>
    </details>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Las bandas al 95 % son marginales para la señal o componente latente, condicionadas a los parámetros fijados. La banda de la señal incluye las covarianzas entre componentes y no incluye ruido observacional futuro.")}{""}</p>
    <LineChart series={[{ name: tr("Log de datos"), points: raw, color: 'var(--ink-2)' }, { name: tr("Señal suavizada"), ...signal, color: 'var(--viz-1)', dashed: true }]} x={{ label: tr("Mes"), domain: [1, 144] }} height={240} hover={false} endDots={false} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 20rem), 1fr))', gap: '1rem' }}>
      <div style={{ minWidth: 0 }}><p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Nivel suavizado")}{""}</p><LineChart series={[{ name: tr("Nivel"), ...level, color: 'var(--viz-1)' }]} x={{ label: tr("Mes"), domain: [1, 144] }} height={210} hover={false} endDots={false} /></div>
      {trend && <div style={{ minWidth: 0 }}><p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Pendiente suavizada")}{""}</p><LineChart series={[{ name: tr("Pendiente"), ...trend, color: 'var(--viz-2)' }]} x={{ label: tr("Mes"), domain: [1, 144] }} height={210} hover={false} endDots={false} /></div>}
      {k > 0 && <div style={{ minWidth: 0 }}><p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Estacionalidad suavizada")}{""}</p><LineChart series={[{ name: tr("Estacionalidad"), ...seasonal, color: 'var(--viz-3)' }]} x={{ label: tr("Mes"), domain: [1, 144] }} height={210} hover={false} endDots={false} /></div>}
      {regression && <div style={{ minWidth: 0 }}><p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Efecto del escalón suavizado")}{""}</p><LineChart series={[{ name: tr("Efecto del escalón"), ...reg, color: 'var(--viz-4)' }]} x={{ label: tr("Mes"), domain: [1, 144] }} height={210} hover={false} endDots={false} /></div>}
    </div>
  </Widget>;
}
