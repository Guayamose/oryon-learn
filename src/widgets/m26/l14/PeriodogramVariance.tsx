import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, PointMark, Readout, Segment, Segmented, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

type Model = 'white' | 'ar';
type Summary = { mean: number; sd: number; low: number; high: number };
const REPLICATES = 120;
const INITIAL_SEED = 2614;
const FOCUS = 1 / 8;
const PHI = 0.8;

/** Señales independientes: ruido blanco N(0,1) o AR(1) estacionario de varianza uno. */
function simulate(model: Model, n: number, seed: number): Float64Array[] {
  return Array.from({ length: REPLICATES }, (_, rep) => {
    const random = rng(seed + 1000 + 151 * rep);
    let value = random.normal();
    const x = new Float64Array(n);
    x[0] = value;
    for (let i = 1; i < n; i++) {
      value = model === 'white' ? random.normal() : PHI * value + Math.sqrt(1 - PHI * PHI) * random.normal();
      x[i] = value;
    }
    return x;
  });
}

/** Ventana Hann periódica; Welch usa segmentos disjuntos, sin eliminar media. */
function hann(length: number): Float64Array {
  return Float64Array.from({ length }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / length));
}

/** Tapers sinusoidales ortonormales: no son DPSS ni multitaper de Thomson. */
function sineTaper(n: number, k: number): Float64Array {
  const scale = Math.sqrt(2 / (n + 1));
  return Float64Array.from({ length: n }, (_, i) => scale * Math.sin(Math.PI * k * (i + 1) / (n + 1)));
}

/** FFT radix-2 y densidad bilateral con fs=1, sin duplicar frecuencias positivas. */
function fftPower(x: Float64Array, weights: Float64Array): Float64Array {
  const n = x.length;
  const re = new Float64Array(n); const im = new Float64Array(n);
  let energy = 0;
  for (let i = 0; i < n; i++) { re[i] = x[i] * weights[i]; energy += weights[i] * weights[i]; }
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) { j ^= bit; bit >>= 1; }
    j ^= bit;
    if (i < j) { const temp = re[i]; re[i] = re[j]; re[j] = temp; }
  }
  for (let len = 2; len <= n; len *= 2) {
    const angle = -2 * Math.PI / len;
    const wr = Math.cos(angle); const wi = Math.sin(angle);
    for (let start = 0; start < n; start += len) {
      let cr = 1; let ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = start + j; const b = a + len / 2;
        const tr = cr * re[b] - ci * im[b]; const ti = cr * im[b] + ci * re[b];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const next = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = next;
      }
    }
  }
  return Float64Array.from(re, (value, i) => (value * value + im[i] * im[i]) / energy);
}

function prepare(n: number, segments: number, tapers: number) {
  const length = n / segments;
  const window = hann(length);
  const sine = Array.from({ length: tapers }, (_, i) => sineTaper(n, i + 1));
  const cos = Float64Array.from({ length: n }, (_, i) => Math.cos(2 * Math.PI * FOCUS * i));
  const sin = Float64Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * FOCUS * i));
  const windowEnergy = window.reduce((sum, w) => sum + w * w, 0);
  const sineEnergy = sine.map((w) => w.reduce((sum, value) => sum + value * value, 0));
  return { length, window, sine, cos, sin, windowEnergy, sineEnergy };
}

/** Proyección directa en f=1/8, igual al bin correspondiente de la FFT. */
function targetEstimates(x: Float64Array, setup: ReturnType<typeof prepare>): [number, number, number] {
  let rawRe = 0; let rawIm = 0;
  const n = x.length;
  for (let i = 0; i < n; i++) { rawRe += x[i] * setup.cos[i]; rawIm += x[i] * setup.sin[i]; }
  let welch = 0;
  const segments = n / setup.length;
  for (let s = 0; s < segments; s++) {
    let re = 0; let im = 0;
    for (let j = 0; j < setup.length; j++) {
      const value = x[s * setup.length + j] * setup.window[j];
      re += value * setup.cos[j]; im += value * setup.sin[j];
    }
    welch += (re * re + im * im) / setup.windowEnergy;
  }
  let multitaper = 0;
  for (let k = 0; k < setup.sine.length; k++) {
    let re = 0; let im = 0;
    for (let i = 0; i < n; i++) {
      const value = x[i] * setup.sine[k][i];
      re += value * setup.cos[i]; im += value * setup.sin[i];
    }
    multitaper += (re * re + im * im) / setup.sineEnergy[k];
  }
  return [(rawRe * rawRe + rawIm * rawIm) / n, welch / segments, multitaper / setup.sine.length];
}

function summarize(values: number[]): Summary {
  const mean = values.reduce((sum, x) => sum + x, 0) / values.length;
  const sd = Math.sqrt(values.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (values.length - 1));
  const sorted = [...values].sort((a, b) => a - b);
  const quantile = (p: number) => {
    const z = (sorted.length - 1) * p; const i = Math.floor(z);
    return sorted[i] + (z - i) * (sorted[Math.min(i + 1, sorted.length - 1)] - sorted[i]);
  };
  return { mean, sd, low: quantile(0.1), high: quantile(0.9) };
}

function theoretical(model: Model, frequency: number): number {
  return model === 'white' ? 1 : (1 - PHI * PHI) / (1 + PHI * PHI - 2 * PHI * Math.cos(2 * Math.PI * frequency));
}

/** FFT de una realización, evaluada sobre las frecuencias de los segmentos Welch. */
function sampleSpectrum(x: Float64Array, setup: ReturnType<typeof prepare>, model: Model) {
  const n = x.length; const length = setup.length; const segments = n / length;
  const raw = fftPower(x, new Float64Array(n).fill(1));
  const welch = new Float64Array(length);
  for (let s = 0; s < segments; s++) {
    const power = fftPower(x.slice(s * length, (s + 1) * length), setup.window);
    for (let i = 0; i < length; i++) welch[i] += power[i] / segments;
  }
  const multi = new Float64Array(n);
  for (const taper of setup.sine) {
    const power = fftPower(x, taper);
    for (let i = 0; i < n; i++) multi[i] += power[i] / setup.sine.length;
  }
  const step = Math.max(1, Math.floor(length / 256));
  const bins = Array.from({ length: Math.floor((length / 2) / step) + 1 }, (_, i) => i * step);
  const toPoints = (f: (b: number) => number): Vec2[] => bins.map((b) => [b / length, f(b)]);
  return {
    raw: toPoints((b) => raw[b * segments]), welch: toPoints((b) => welch[b]),
    multi: toPoints((b) => multi[b * segments]), truth: toPoints((b) => theoretical(model, b / length)),
  };
}

function SpectrumLabels({ maximum }: { maximum: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[0, 0.125, 0.25, 0.5].map((x) => <text key={x} x={r2(sx(x))} y={r2(sy(-0.11 * maximum))} textAnchor="middle">{num(x, 3)}</text>)}
    {[0, maximum / 2, maximum].map((y, i) => <text key={i} x={r2(sx(0) - 5)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, 1)}</text>)}
  </g>;
}

function SpreadLabels({ maximum }: { maximum: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {['Periodograma', 'Welch', 'Senos'].map((label, i) => <text key={label} x={r2(sx(-0.03 * maximum))} y={r2(sy(3 - i) + 3)} textAnchor="end">{label}</text>)}
    {[0, maximum].map((x) => <text key={x} x={r2(sx(x))} y={r2(sy(0.36))} textAnchor="middle">{num(x, 1)}</text>)}
  </g>;
}

/** Compara fluctuación, sesgo y suavizado espectral en simulaciones reproducibles. */
export default function PeriodogramVariance({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [model, setModel] = useState<Model>('white');
  const [power, setPower] = useState(8);
  const [segmentPower, setSegmentPower] = useState(2);
  const [tapers, setTapers] = useState(4);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const [visible, setVisible] = useState('all');
  const n = 2 ** power; const segments = 2 ** segmentPower;
  const paths = useMemo(() => simulate(model, n, seed), [model, n, seed]);
  const setup = useMemo(() => prepare(n, segments, tapers), [n, segments, tapers]);
  const evaluations = useMemo(() => paths.map((path) => targetEstimates(path, setup)), [paths, setup]);
  const summaries = [0, 1, 2].map((j) => summarize(evaluations.map((row) => row[j])));
  const sample = useMemo(() => sampleSpectrum(paths[0], setup, model), [paths, setup, model]);
  const truth = theoretical(model, FOCUS);
  const spectrumMax = Math.max(...[...sample.raw, ...sample.welch, ...sample.multi, ...sample.truth].map((point) => point[1])) * 1.08;
  const rangeMax = Math.max(truth, ...summaries.map((s) => s.high)) * 1.15;
  const colors = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-8)'];
  return <Widget locale={locale} layout="bottom" hint={tr("Aumenta n; después cambia segmentos y tapers y compara dispersión y sesgo en f = 1/8.")} onReset={() => { setModel('white'); setPower(8); setSegmentPower(2); setTapers(4); setSeed(INITIAL_SEED); setVisible('all'); }} controls={<>
    <Segmented label={tr("Proceso")} value={model} onChange={setModel} options={[{ value: 'white', label: tr("Ruido blanco") }, { value: 'ar', label: 'AR(1)' }]} />
    <Segmented label={en ? 'Displayed estimate' : 'Estimación mostrada'} value={visible} onChange={setVisible} options={[{value:'all',label:en ? 'All' : 'Todas'},{value:'raw',label:en ? 'Periodogram' : 'Periodograma'},{value:'welch',label:'Welch'},{value:'multi',label:en ? 'Sine multitaper' : 'Multitaper de senos'}]} />
    <Slider label={tr("Tamaño de la serie n")} value={power} min={7} max={14} step={1} onChange={setPower} format={(v) => String(2 ** v)} />
    <Slider label={tr("Segmentos Welch")} value={segmentPower} min={0} max={3} step={1} onChange={setSegmentPower} format={(v) => String(2 ** v)} />
    <Slider label={tr("Tapers seno")} value={tapers} min={1} max={8} step={1} onChange={setTapers} />
    <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nuevas réplicas")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Espectro verdadero en f = 1/8")} value={num(truth, 3)} />
    <Readout label={tr("Periodograma: media · desviación")} value={`${num(summaries[0].mean, 3)} · ${num(summaries[0].sd, 3)}`} />
    <Readout label={tr("Welch: media · desviación")} value={`${num(summaries[1].mean, 3)} · ${num(summaries[1].sd, 3)}`} />
    <Readout label={tr("Senos: media · desviación")} value={`${num(summaries[2].mean, 3)} · ${num(summaries[2].sd, 3)}`} />
    <Readout label={tr("Réplicas y semilla")} value={`${REPLICATES} · ${seed}`} />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.3rem 0.4rem' }}>{""}{tr("Una realización: estimaciones espectrales en frecuencias comunes a los segmentos")}{""}</p>
    <Plot x={[-0.055, 0.515]} y={[-0.17 * spectrumMax, 1.04 * spectrumMax]} equal={false} height={220} grid="major" axes={false} margin={{ left: 8, right: 10, top: 8, bottom: 8 }} ariaLabel={tr("Estimaciones espectrales de una trayectoria")}>
      <SpectrumLabels maximum={spectrumMax} />
      <Segment from={[FOCUS, 0]} to={[FOCUS, spectrumMax]} color="var(--ink-2)" width={1} dashed />
      {(visible==='all'||visible==='raw') && <Curve points={sample.raw} color="var(--viz-1)" width={1.3} />}
      {(visible==='all'||visible==='welch') && <Curve points={sample.welch} color="var(--viz-3)" width={1.8} />}
      {(visible==='all'||visible==='multi') && <Curve points={sample.multi} color="var(--viz-8)" width={1.8} />}
      <Curve points={sample.truth} color="var(--ink-2)" width={1.8} dashed />
    </Plot>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', textAlign: 'center' }}>{""}{tr("Frecuencia en ciclos por observación; línea vertical en 1/8")}{""}</div>
    <Legend items={[...(visible==='all'||visible==='raw' ? [{ label: en ? 'Periodogram' : 'Periodograma', color: 'var(--viz-1)' }] : []), ...(visible==='all'||visible==='welch' ? [{ label: 'Welch', color: 'var(--viz-3)' }] : []), ...(visible==='all'||visible==='multi' ? [{ label: tr("Multitaper de senos"), color: 'var(--viz-8)' }] : []), { label: tr("Espectro verdadero"), color: 'var(--ink-2)', kind: 'dash' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.8rem 0.4rem 0.2rem' }}>{""}{tr("En f = 1/8: barras del percentil 10 al 90 y puntos en la media de")}{" "}{REPLICATES} {" "}{tr("réplicas")}{""}</p>
    <Plot x={[-0.43 * rangeMax, 1.06 * rangeMax]} y={[0.15, 3.7]} equal={false} height={160} axes={false} grid="major" margin={{ left: 8, right: 15, top: 8, bottom: 8 }} ariaLabel={tr("Dispersión de estimaciones en una frecuencia interior")}>
      <SpreadLabels maximum={rangeMax} />
      <Segment from={[truth, 0.6]} to={[truth, 3.45]} color="var(--ink-2)" width={1.2} dashed />
      {summaries.map((summary, i) => <g key={i}><Segment from={[summary.low, 3 - i]} to={[summary.high, 3 - i]} color={colors[i]} width={5} /><PointMark at={[summary.mean, 3 - i]} color={colors[i]} r={4} /></g>)}
    </Plot>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', textAlign: 'center' }}>{""}{tr("Estimación de densidad; línea discontinua = valor verdadero")}{""}</div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("Todas las series tienen varianza marginal 1. En el AR(1), Xₜ = 0.8Xₜ₋₁ + 0.6εₜ, con inicio estacionario y εₜ normales independientes. Usamos densidad bilateral S(f), en ciclos por observación, cuya integral de −1/2 a 1/2 es la varianza: S = 1 para ruido blanco. No duplicamos las frecuencias positivas ni restamos la media conocida, cero.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Welch promedia")}{" "}{segments} {" "}{tr("segmentos disjuntos de longitud")}{" "}{setup.length}{""}{tr(", con Hann periódica y normalización por la suma de cuadrados de la ventana. Multitaper promedia")}{" "}{tapers} {" "}{tr("ventanas seno ortonormales hₖ(t) = √(2/(n+1)) sen(πk(t+1)/(n+1)), t = 0,…,n−1. Son tapers sinusoidales, no DPSS de Thomson. Las dos alternativas ensanchan la ventana espectral y pueden sesgar picos o valles: usa AR(1) para verlo.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Para ruido blanco gaussiano y esta frecuencia interior de Fourier, la ordenada cruda tiene distribución exponencial de media y desviación 1 para cada n: aumentar n no la hace consistente. Welch con un número fijo de segmentos tampoco elimina su variación; bajo condiciones regulares se necesita que crezcan tanto segmentos como longitud. Para multitaper de senos, el suavizado consistente requiere también más tapers y una banda relativa K/n que tienda a cero. Las")}{" "}{REPLICATES} {" "}{tr("réplicas son finitas y sus resúmenes fluctúan con la semilla.")}{"\n    "}</p>
  </Widget>;
}
