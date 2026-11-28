import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Curve,
  PointMark,
  Segment,
  Label,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  useNarrow,
  rng,
  num,
} from '@/widgets/kit';

/*
  Interactivo 2 de m06-l19: el momentum como filtro.
  Pregunta: ¿qué hace el buffer de momentum con una sucesión de gradientes ruidosos, y cuánto avanza cada paso?
  Se genera una señal de gradientes verdaderos (escalón, oscilación o decaimiento) más ruido gaussiano; el buffer de
  PyTorch b_k = β b_{k−1} + g_k (con b_0 = g_0) es (1 − β)⁻¹ veces la media exponencial m_k = (1 − β) b_k. La primera
  vista muestra m_k frente al gradiente verdadero: suaviza el ruido (desviación σ √((1 − β)/(1 + β))) pero llega
  tarde (retraso medio β/(1 − β)). La segunda vista muestra el desplazamiento η b_k frente al de SGD con paso
  η/(1 − β): en régimen estacionario coinciden. Debajo, los pesos (1 − β) βʲ con los que m_k mezcla el pasado.
*/

type SignalKind = 'step' | 'wave' | 'decay';
type View = 'ema' | 'step';
const K = 240;
const START = 40; // las estadísticas se miden desde aquí, tras el transitorio inicial

const truth = (kind: SignalKind, k: number) => {
  if (kind === 'step') return k < 110 ? 1 : -0.6;
  if (kind === 'wave') return Math.sin((2 * Math.PI * k) / 90);
  return 1.6 * Math.exp(-k / 60);
};

function filter(g: Float64Array, beta: number) {
  const b = new Float64Array(g.length);
  b[0] = g[0];
  for (let k = 1; k < g.length; k++) b[k] = beta * b[k - 1] + g[k];
  return b;
}

function stats(kind: SignalKind, beta: number, noise: Float64Array, sigma: number) {
  const G = Float64Array.from({ length: K }, (_, k) => truth(kind, k));
  const g = Float64Array.from({ length: K }, (_, k) => G[k] + sigma * noise[k]);
  const b = filter(g, beta);
  const bClean = filter(G, beta);
  let se = 0;
  let sn = 0;
  for (let k = START; k < K; k++) {
    const m = (1 - beta) * b[k];
    se += (m - G[k]) ** 2;
    sn += ((1 - beta) * (b[k] - bClean[k])) ** 2;
  }
  const cnt = K - START;
  return { G, g, b, rms: Math.sqrt(se / cnt), noiseStd: Math.sqrt(sn / cnt) };
}

export default function MomentumFilter({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [kind, setKind] = useState<SignalKind>('step');
  const [view, setView] = useState<View>('ema');
  const [beta, setBeta] = useState(0.9);
  const [eta, setEta] = useState(0.1);
  const [sigma, setSigma] = useState(1);
  const [seed, setSeed] = useState(5);
  const narrow = useNarrow();

  const noise = useMemo(() => {
    const r = rng(seed);
    return Float64Array.from({ length: K }, () => r.normal());
  }, [seed]);

  const s = useMemo(() => stats(kind, beta, noise, sigma), [kind, beta, noise, sigma]);
  // ruido de m_k medido sobre una sucesión larga (6000 pasos) para que la lectura sea estable
  const noiseStdLong = useMemo(() => {
    const r = rng(seed + 1000);
    let m = 0;
    let acc = 0;
    let cnt = 0;
    for (let k = 0; k < 6000; k++) {
      m = beta * m + (1 - beta) * sigma * r.normal();
      if (k >= 1000) {
        acc += m * m;
        cnt++;
      }
    }
    return Math.sqrt(acc / cnt);
  }, [seed, beta, sigma]);
  const win = 1 / (1 - beta);
  const lag = beta / (1 - beta);
  const theoryStd = sigma * Math.sqrt((1 - beta) / (1 + beta));
  const effEta = eta / (1 - beta);

  const bestBeta = () => {
    let best = 0;
    let bv = Infinity;
    for (let i = 0; i <= 198; i++) {
      const bt = i / 200;
      const v = stats(kind, bt, noise, sigma).rms;
      if (v < bv) {
        bv = v;
        best = bt;
      }
    }
    setBeta(best);
  };

  const reset = () => {
    setKind('step');
    setView('ema');
    setBeta(0.9);
    setEta(0.1);
    setSigma(1);
    setSeed(5);
  };

  // datos de la vista
  const ys: { dots: [number, number][]; truthLine: [number, number][]; filt: [number, number][]; yr: number } = (() => {
    if (view === 'ema') {
      const filt = Array.from(s.b, (v, k) => [k, (1 - beta) * v] as [number, number]);
      return {
        dots: Array.from(s.g, (v, k) => [k, v] as [number, number]),
        truthLine: Array.from(s.G, (v, k) => [k, v] as [number, number]),
        filt,
        yr: 3,
      };
    }
    const filt = Array.from(s.b, (v, k) => [k, eta * v] as [number, number]);
    const truthLine = Array.from(s.G, (v, k) => [k, effEta * v] as [number, number]);
    let m = 0.05;
    for (const [, v] of truthLine) m = Math.max(m, Math.abs(v));
    for (const [, v] of filt) m = Math.max(m, Math.abs(v));
    return { dots: Array.from(s.g, (v, k) => [k, eta * v] as [number, number]), truthLine, filt, yr: m * 1.15 };
  })();
  const clampY = (p: [number, number]): [number, number] => [p[0], Math.max(-ys.yr, Math.min(ys.yr, p[1]))];

  const J = 100;
  const wMax = Math.max(1 - beta, 0.012) * 1.15;

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (beta >= 0.97) {
    status = { tone: 'warn', text: en ? `With $\\beta = ${num(beta, 3)}$ the buffer averages about ${num(win, 0)} iterations: little noise, but the ${num(lag, 0)}-step delay means it keeps pushing after the gradient changes.` : `Con $\\beta = ${num(beta, 3)}$ el buffer promedia unas ${num(win, 0)} iteraciones: casi sin ruido, pero el retraso de ${num(lag, 0)} pasos hace que siga empujando mucho después de que el gradiente cambie.` };
  } else if (beta < 0.3) {
    status = { tone: 'info', text: en ? 'With small $\\beta$ the buffer barely filters: displacement is almost SGD’s, with all its noise.' : 'Con $\\beta$ pequeño el buffer apenas filtra: el desplazamiento es casi el de SGD, con todo su ruido.' };
  } else if (view === 'step') {
    status = { tone: 'info', text: en ? `After about ${num(win, 0)} iterations, each step advances $\\eta/(1 - \\beta) = ${num(effEta, 3)}$ times the gradient: the same average displacement as SGD with that step. Changing $\\beta$ without changing $\\eta$ changes the effective step.` : `Tras unas ${num(win, 0)} iteraciones, cada paso avanza $\\eta/(1 - \\beta) = ${num(effEta, 3)}$ veces el gradiente: el mismo desplazamiento medio que SGD con ese paso. Al cambiar $\\beta$ sin tocar $\\eta$, cambias el paso efectivo.` };
  } else {
    status = { tone: 'info', text: en ? 'Press Best β to see which momentum minimizes error against the true gradient: it depends on how quickly the signal changes and how noisy it is.' : 'Pulsa «Mejor β» para ver qué inercia minimiza el error frente al gradiente verdadero: depende de lo deprisa que cambie la señal y de cuánto ruido haya.' };
  }

  const plotH = narrow ? 210 : 280;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Change β, noise and the signal. Switch to Displacement to see the effective step." : "Mueve β y el ruido; cambia la señal. Pasa a la vista «Desplazamiento» para leer el paso efectivo."}
      controls={
        <>
          <Segmented<SignalKind>
            label={en ? "True gradient" : "Gradiente verdadero"}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'step', label: en ? 'Step' : 'Escalón' },
              { value: 'wave', label: en ? 'Oscillating' : 'Oscila' },
              { value: 'decay', label: en ? 'Decaying' : 'Decae' },
            ]}
          />
          <Segmented<View>
            label={en ? "View" : "Vista"}
            value={view}
            onChange={setView}
            options={[
              { value: 'ema', label: en ? 'Moving average' : 'Media móvil' },
              { value: 'step', label: en ? 'Displacement' : 'Desplazamiento' },
            ]}
          />
          <Slider label={en ? "Momentum $\\beta$" : "Inercia $\\beta$"} value={beta} min={0} max={0.99} step={0.005} onChange={setBeta} format={(v) => num(v, 3)} color="var(--viz-1)" />
          {view === 'step' && <Slider label={en ? "Step $\\eta$" : "Paso $\\eta$"} value={eta} min={0.01} max={0.5} step={0.005} onChange={setEta} format={(v) => num(v, 3)} />}
          <Slider label={en ? "Noise $\\sigma$" : "Ruido $\\sigma$"} value={sigma} min={0} max={2} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={bestBeta} title={en ? "Find β minimizing mean squared error of m_k against the true gradient" : "Busca el β que minimiza el error cuadrático medio de m_k frente al gradiente verdadero"}>
              {en ? 'Best β' : 'Mejor β'}
            </Button>
            <Button onClick={() => setSeed((v) => v + 1)}>{en ? 'New noise' : 'Otro ruido'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Effective window $1/(1 - \\beta)$" : "Ventana efectiva $1/(1 - \\beta)$"} value={`${num(win, 1)} ${en ? 'steps' : 'pasos'}`} />
          <Readout label={en ? "Mean lag $\\beta/(1 - \\beta)$" : "Retraso medio $\\beta/(1 - \\beta)$"} value={`${num(lag, 1)} ${en ? 'steps' : 'pasos'}`} />
          <Readout label={en ? "Noise in $m_k$: measured and theoretical" : "Ruido en $m_k$: medido y teórico"} value={`${num(noiseStdLong, 3)}  ${en ? 'and' : 'y'}  ${num(theoryStd, 3)}`} color="var(--viz-1)" />
          <Readout label={en ? "RMS error of $m_k$ against $\\grad f$" : "Error RMS de $m_k$ frente a $\\grad f$"} value={num(s.rms, 3)} emphasis />
          <Readout label={en ? "Effective step $\\eta/(1 - \\beta)$" : "Paso efectivo $\\eta/(1 - \\beta)$"} value={num(effEta, 3)} emphasis={view === 'step'} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={[-4, K]} y={[-ys.yr, ys.yr]} equal={false} height={plotH} grid="major" axes={false} ticks={false} xStep={40} yStep={view === 'ema' ? 1 : ys.yr / 2} ariaLabel={en ? "Noisy gradients, true gradient and exponential average" : "Gradientes ruidosos, gradiente verdadero y su media exponencial"}>
          <Segment from={[0, 0]} to={[K, 0]} color="var(--viz-axis)" width={1} />
          {ys.dots.map((p, i) => (
            <PointMark key={i} at={clampY(p)} color="var(--viz-4)" r={2.3} />
          ))}
          <Curve points={ys.truthLine} color="var(--ink-2)" width={2} dashed={view === 'step'} />
          <Curve points={ys.filt.map(clampY)} color="var(--viz-1)" width={2.4} />
          {[40, 80, 120, 160, 200].map((k) => (
            <Label key={k} at={[k, -ys.yr]} text={`k = ${k}`} offset={[-14, -5]} color="var(--ink-3)" size={10} />
          ))}
          {(view === 'ema' ? [-2, -1, 1, 2] : [-ys.yr / 2, ys.yr / 2]).map((v) => (
            <Label key={v} at={[-4, v]} text={num(v, view === 'ema' ? 0 : 2)} offset={[3, 4]} color="var(--ink-3)" size={10} />
          ))}
        </Plot>
        <div style={{ margin: '0.35rem 0 0.4rem' }}>
          <Legend
            items={
              view === 'ema'
                ? [
                    { label: en ? 'stochastic gradient $g_k$' : 'gradiente estocástico $g_k$', color: 'var(--viz-4)', kind: 'dot' },
                    { label: en ? 'true gradient' : 'gradiente verdadero', color: 'var(--ink-2)', kind: 'line' },
                    { label: en ? 'exponential average $m_k = (1 - \\beta)\\,b_k$' : 'media exponencial $m_k = (1 - \\beta)\\,b_k$', color: 'var(--viz-1)', kind: 'line' },
                  ]
                : [
                    { label: en ? 'SGD with step $\\eta$: $\\eta g_k$' : 'SGD con paso $\\eta$: $\\eta g_k$', color: 'var(--viz-4)', kind: 'dot' },
                    { label: en ? 'noiseless SGD with step $\\eta/(1 - \\beta)$' : 'SGD sin ruido con paso $\\eta/(1 - \\beta)$', color: 'var(--ink-2)', kind: 'dash' },
                    { label: 'momentum: $\\eta\\,b_k$', color: 'var(--viz-1)', kind: 'line' },
                  ]
            }
          />
        </div>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.25rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? "Weights $(1 - \\beta)\\beta^j$ with which $m_k$ mixes the gradient from $j$ steps ago" : "Pesos $(1 - \\beta)\\beta^j$ con los que $m_k$ mezcla el gradiente de hace $j$ pasos"} />
        </div>
        <Plot x={[-2, J]} y={[0, wMax]} equal={false} height={narrow ? 110 : 120} grid={false} axes={false} ticks={false} margin={{ left: 10, right: 10, top: 6, bottom: 18 }} ariaLabel={en ? "Exponential filter weights" : "Pesos del filtro exponencial"}>
          <Segment from={[-2, 0]} to={[J, 0]} color="var(--viz-axis)" width={1} />
          {Array.from({ length: J }, (_, j) => (
            <Segment key={j} from={[j, 0]} to={[j, (1 - beta) * Math.pow(beta, j)]} color="var(--viz-1)" width={narrow ? 1.6 : 2.4} opacity={0.75} />
          ))}
          {lag <= J && <Segment from={[lag, 0]} to={[lag, wMax * 0.9]} color="var(--viz-5)" width={2} dashed />}
          {lag <= J && <Label at={[lag, wMax * 0.9]} text={`${en ? 'mean lag' : 'retraso medio'} ${num(lag, 1)}`} offset={[lag > J * 0.7 ? -70 : 6, -2]} color="var(--viz-5)" size={11} />}
          {[0, 25, 50, 75].map((j) => (
            <Label key={j} at={[j, 0]} text={String(j)} offset={[-3, 14]} color="var(--ink-3)" size={10} />
          ))}
        </Plot>
      </div>
    </Widget>
  );
}
