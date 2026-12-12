import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, LineChart, useNarrow, num } from '@/widgets/kit';
import { biasTrace } from './lib';

/*
  Interactivo 3 de m06-l20: por qué corregir el sesgo.
  Pregunta: ¿qué pasa en los primeros pasos de Adam si se parte de m₀ = v₀ = 0 y no se corrige?
  Un flujo estacionario de gradientes g_t ~ N(μ, σ²) alimenta los dos promedios exponenciales. Se dibujan m_t y v_t sin y con
  corrección, junto a su valor esperado exacto (1 − βᵗ)·E[·], y el tamaño del paso |Δ_t|/η (con ε = 0) según qué se corrija.
  El lector cambia β₁, β₂, μ, σ y el horizonte y compara β₂ = 0.999 con 0.99.
*/

type Fix = 'none' | 'm' | 'v' | 'both';
const FIX_OPTIONS: { value: Fix; label: string }[] = [
  { value: 'none', label: 'Ninguna' },
  { value: 'm', label: 'Solo $m$' },
  { value: 'v', label: 'Solo $v$' },
  { value: 'both', label: 'Ambas' },
];

export default function BiasCorrection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [beta1, setBeta1] = useState(0.9);
  const [beta2, setBeta2] = useState(0.999);
  const [mu, setMu] = useState(1);
  const [sigma, setSigma] = useState(0.5);
  const [T, setT] = useState(100);
  const [fix, setFix] = useState<Fix>('none');
  const [seed, setSeed] = useState(7);
  const narrow = useNarrow();

  const tr = useMemo(() => biasTrace(mu, sigma, beta1, beta2, T, seed), [mu, sigma, beta1, beta2, T, seed]);

  const step = useMemo(
    () =>
      tr.t.map((_, i) => {
        const mm = fix === 'm' || fix === 'both' ? tr.mHat[i] : tr.m[i];
        const vv = fix === 'v' || fix === 'both' ? tr.vHat[i] : tr.v[i];
        return vv > 0 ? Math.abs(mm) / Math.sqrt(vv) : null;
      }),
    [tr, fix],
  );
  const target = mu * mu + sigma * sigma > 0 ? Math.abs(mu) / Math.sqrt(mu * mu + sigma * sigma) : null;

  const pts = (arr: number[]) => arr.map((v, i) => [tr.t[i], v] as [number, number]);
  const flat = (v: number) => [[1, v], [T, v]] as [number, number][];

  const mSeries = [
    { name: en ? 'uncorrected m_t' : 'm_t sin corregir', color: 'var(--viz-8)', points: pts(tr.m) },
    { name: en ? 'corrected m̂_t' : 'm̂_t corregido', color: 'var(--viz-1)', points: pts(tr.mHat) },
    { name: 'E[m_t] = (1 − β₁ᵗ) μ', color: 'var(--viz-8)', dashed: true, points: pts(tr.Em) },
    { name: 'μ', color: 'var(--ink-2)', dashed: true, points: flat(mu) },
  ];
  const v0 = mu * mu + sigma * sigma;
  const vSeries = [
    { name: en ? 'uncorrected v_t' : 'v_t sin corregir', color: 'var(--viz-8)', points: pts(tr.v) },
    { name: en ? 'corrected v̂_t' : 'v̂_t corregido', color: 'var(--viz-1)', points: pts(tr.vHat) },
    { name: 'E[v_t] = (1 − β₂ᵗ) E[g²]', color: 'var(--viz-8)', dashed: true, points: pts(tr.Ev) },
    { name: 'E[g²]', color: 'var(--ink-2)', dashed: true, points: flat(v0) },
  ];
  const stepPoints = step.flatMap((v, i) => v === null ? [] : [[tr.t[i], v] as [number, number]]);
  const stepSeries = [
    { name: en ? 'step with selected correction' : 'paso con la corrección elegida', color: 'var(--viz-5)', points: stepPoints },
    ...(target === null ? [] : [{ name: en ? 'moment reference |μ|/√E[g²]' : 'referencia de momentos |μ|/√E[g²]', color: 'var(--ink-2)', dashed: true, points: flat(target) }]),
  ];

  const first = (1 - beta1) / Math.sqrt(1 - beta2);
  const at = (t: number) => step[Math.min(step.length, t) - 1];
  const t10 = Math.min(10, T);
  const stepMax = Math.max(0, ...stepPoints.map(([, v]) => v), target ?? 0) * 1.1;
  const h = narrow ? 150 : 165;
  const dom = (arrs: number[][]): [number, number] => {
    const all = arrs.flat();
    const lo = Math.min(0, ...all);
    const hi = Math.max(0.2, ...all);
    return [lo * 1.1, hi * 1.1];
  };

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (en) {
  if (tr.v[0] === 0) {
    status = { tone: 'info', text: 'With zero accumulated squared gradient, the step with $\\varepsilon=0$ is undefined. A positive $\\varepsilon$ would give a zero step here.' };
  } else if (fix === 'none' && first > 1.5) {
    status = { tone: 'warn', text: `Without correction, the first step is independent of the gradient: $|\\Delta_1|/\\eta = (1-\\beta_1)/\\sqrt{1-\\beta_2} = ${num(first, 2)}$. With $\\beta_2$ close to 1, $v$ starts much smaller than $E[g^2]$ and the step spikes.` };
  } else if (fix === 'm' && first > 1.5) {
    status = { tone: 'warn', text: 'Correcting only $m$ worsens the start: the numerator is no longer small but the denominator is. The first step is $1/\\sqrt{1-\\beta_2}$ times $\\eta$.' };
  } else if (fix === 'v' && first > 1.5) {
    status = { tone: 'info', text: 'Correcting only $v$ prevents the spike, but $m$ remains a fraction $1-\\beta_1^t$ of its expected value: the start is slow, not explosive.' };
  } else if (fix === 'both') {
    status = { tone: 'good', text: 'With both corrections and a nonzero first gradient, the first step has magnitude exactly $\\eta$ when $\\varepsilon=0$. The estimates $\\hat m$ and $\\hat v$ fluctuate around $\\mu$ and $E[g^2]$ from $t = 1$.' };
  } else {
    status = { tone: 'info', text: 'With a smaller $\\beta_2$ the bias in $v$ disappears sooner: its weight $1-\\beta_2^t$ approaches 1 in about $1/(1-\\beta_2)$ iterations.' };
  }
  } else {
  if (tr.v[0] === 0) {
    status = { tone: 'info', text: 'Con gradiente cuadrático acumulado nulo, el paso con $\\varepsilon=0$ no está definido. Con $\\varepsilon$ positivo aquí el paso sería cero.' };
  } else if (fix === 'none' && first > 1.5) {
    status = { tone: 'warn', text: `Sin corregir, el primer paso no depende del gradiente: $|\\Delta_1|/\\eta = (1-\\beta_1)/\\sqrt{1-\\beta_2} = ${num(first, 2)}$. Con $\\beta_2$ cercano a 1, $v$ arranca mucho más pequeño que $E[g^2]$ y el paso se dispara.` };
  } else if (fix === 'm' && first > 1.5) {
    status = { tone: 'warn', text: 'Corregir solo $m$ empeora el arranque: el numerador ya no es pequeño y el denominador, sí. El paso del primer instante vale $1/\\sqrt{1-\\beta_2}$ veces $\\eta$.' };
  } else if (fix === 'v' && first > 1.5) {
    status = { tone: 'info', text: 'Corregir solo $v$ evita el disparo, pero $m$ sigue siendo una fracción $1-\\beta_1^t$ de lo debido: el arranque es lento, no explosivo.' };
  } else if (fix === 'both') {
    status = { tone: 'good', text: 'Con ambas correcciones y un primer gradiente no nulo, el primer paso mide exactamente $\\eta$ si $\\varepsilon=0$. Las estimaciones $\\hat m$ y $\\hat v$ oscilan alrededor de $\\mu$ y $E[g^2]$ desde $t = 1$.' };
  } else {
    status = { tone: 'info', text: 'Con $\\beta_2$ más pequeño el sesgo de $v$ desaparece antes: su peso $1-\\beta_2^t$ llega a 1 en unas $1/(1-\\beta_2)$ iteraciones.' };
  }
  }

  const reset = () => {
    setBeta1(0.9);
    setBeta2(0.999);
    setMu(1);
    setSigma(0.5);
    setT(100);
    setFix('none');
    setSeed(7);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Compare β₂ = 0.999 with 0.99, change which moments are corrected, and watch the step size at the start." : "Compara β₂ = 0.999 con 0.99, cambia qué se corrige y mira el tamaño del paso en los primeros instantes."}
      controls={
        <>
          <Segmented<string> label={en ? "Typical $\\beta_2$" : "$\\beta_2$ típico"} value={beta2 === 0.999 ? 'a' : beta2 === 0.99 ? 'b' : ''} onChange={(v) => setBeta2(v === 'a' ? 0.999 : 0.99)} options={[{ value: 'a', label: '0.999' }, { value: 'b', label: '0.99' }]} />
          <Slider label="$\beta_1$" value={beta1} min={0.5} max={0.99} step={0.005} onChange={setBeta1} format={(v) => num(v, 3)} />
          <Slider label="$\beta_2$" value={beta2} min={0.9} max={0.9995} step={0.0005} onChange={setBeta2} format={(v) => num(v, 4)} />
          <Slider label={en ? "Gradient mean $\\mu$" : "Media del gradiente $\\mu$"} value={mu} min={0} max={2} step={0.05} onChange={setMu} format={(v) => num(v, 2)} />
          <Slider label={en ? "Standard deviation $\\sigma$" : "Desviación $\\sigma$"} value={sigma} min={0} max={2} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
          <Segmented<string> label={en ? "Horizon (steps)" : "Horizonte (pasos)"} value={String(T)} onChange={(v) => setT(Number(v))} options={[{ value: '30', label: '30' }, { value: '100', label: '100' }, { value: '300', label: '300' }]} />
          <Segmented<Fix> label={en ? "Correction applied to step" : "Corrección aplicada al paso"} value={fix} onChange={setFix} options={en ? [{value: 'none', label: 'None'}, {value: 'm', label: 'Only $m$'}, {value: 'v', label: 'Only $v$'}, {value: 'both', label: 'Both'}] : FIX_OPTIONS} />
          <Button onClick={() => setSeed((s) => s + 1)} title={en ? "Another gradient stream" : "Otro flujo de gradientes"}>{en ? 'Another sample' : 'Otra muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "First uncorrected step $/\\eta$" : "Primer paso sin corregir $/\\eta$"} value={tr.v[0] > 0 ? num(first, 2) : (en ? 'Undefined' : 'No definido')} color="var(--viz-8)" emphasis />
          <Readout label={`${en ? 'Step at' : 'Paso en'} $t = ${t10}$ ${en ? 'with selected correction' : 'con la corrección elegida'} $/\\eta$`} value={at(t10) === null ? (en ? 'Undefined' : 'No definido') : num(at(t10)!, 2)} color="var(--viz-5)" />
          <Readout label={en ? "Moment reference $/\\eta$" : "Referencia de momentos $/\\eta$"} value={target === null ? (en ? 'Undefined' : 'No definida') : num(target, 2)} />
          <Readout label={en ? "Time scale of $v$: $1/(1-\\beta_2)$" : "Escala de tiempo de $v$: $1/(1-\\beta_2)$"} value={num(1 / (1 - beta2), 0)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
          <RichText text={en ? "First moment $m_t$ (gradient average, window $\\approx 1/(1-\\beta_1)$)" : "Primer momento $m_t$ (promedio de los gradientes, ventana $\\approx 1/(1-\\beta_1)$)"} />
        </div>
        <LineChart height={h} series={mSeries} x={{ domain: [1, T] }} y={{ domain: dom([tr.m, tr.mHat, [mu]]) }} endDots={false} />
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0.5rem 0 2px' }}>
          <RichText text={en ? "Second moment $v_t$ (average of $g^2$, window $\\approx 1/(1-\\beta_2)$)" : "Segundo momento $v_t$ (promedio de $g^2$, ventana $\\approx 1/(1-\\beta_2)$)"} />
        </div>
        <LineChart height={h} series={vSeries} x={{ domain: [1, T] }} y={{ domain: dom([tr.v, tr.vHat, [v0]]) }} endDots={false} />
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0.5rem 0 2px' }}>
          <RichText text={en ? "Adam step size, $|\\Delta_t|/\\eta = |m|/\\sqrt{v}$ with $\\varepsilon = 0$" : "Tamaño del paso de Adam, $|\\Delta_t|/\\eta = |m|/\\sqrt{v}$ con $\\varepsilon = 0$"} />
        </div>
        <LineChart height={h} series={stepSeries} x={{ label: en ? 'iteration t' : 'iteración t', domain: [1, T] }} y={{ domain: [0, Math.max(stepMax, 1.2)] }} endDots={false} />
      </div>
    </Widget>
  );
}
