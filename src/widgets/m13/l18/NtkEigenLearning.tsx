import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, LineChart, Plot, Curve, Segment, Legend, usePlot, useStepper, Player, num, pct, r2, useNarrow } from '@/widgets/kit';
import { circEigs, circKernel, realDft, CIRC_N, CIRC_ETA } from './lib';

/*
  Interactivo 2 de m13-l18: aprender por autodirecciones.
  Modelo explícito: n = 64 puntos equiespaciados en la circunferencia, entrada aumentada x = (cos φ, sen φ, 1)/√2 y
  kernel H∞ de la red ReLU de dos capas. La matriz de Gram es circulante: sus autovectores son los modos de Fourier y
  su autovalor en la frecuencia k es λ_k = Σ_j H∞(φ_j) cos(kφ_j). Gradient flow del modelo linealizado con η = 0.1 y
  f₀ = 0: el residuo en la frecuencia k decae como e^(−ηλ_k t). La curva continua es el predictor en tiempo t,
  f_t(φ) = Θ(φ, X) Θ⁻¹ (I − e^(−ηΘt)) y, calculado modo a modo. Es la misma dinámica que verifica la celda
  «Sesgo espectral: el residuo de una red real, modo a modo».
*/

type Tgt = 'mix' | 'single' | 'step';
const N = CIRC_N;
const K = N / 2;
const LAM = circEigs(N);
const PHI = Array.from({ length: N }, (_, j) => (2 * Math.PI * j) / N);
const NPLOT = 241;
const PLOT_PHI = Array.from({ length: NPLOT }, (_, i) => (2 * Math.PI * i) / (NPLOT - 1));
const KPLOT = PLOT_PHI.map((p) => PHI.map((q) => circKernel(p - q)));
const STEPS = 121;
const logTof = (s: number) => -1 + (6 * s) / (STEPS - 1);
const C_FIT = 'var(--viz-1)';
const C_FILTER = 'var(--viz-2)';
const C_RES = 'var(--viz-8)';
const C_TGT = 'var(--ink-2)';

function targetFn(tgt: Tgt, k: number) {
  if (tgt === 'mix') return (p: number) => Math.cos(p) + Math.sin(k * p);
  if (tgt === 'single') return (p: number) => Math.sin(k * p);
  return (p: number) => (Math.cos(p) >= 0 ? 1 : -1);
}

/** Energía en las muestras: Σ_j r_j² en función de los coeficientes reales de Fourier. */
function sampleEnergy(a: Float64Array, b: Float64Array, w: (k: number) => number) {
  let s = N * a[0] * a[0] * w(0) + N * a[K] * a[K] * w(K);
  for (let k = 1; k < K; k++) s += ((N / 2) * (a[k] * a[k] + b[k] * b[k])) * w(k);
  return s;
}

function Bars({ xs, hs, color, width, opacity }: { xs: number[]; hs: number[]; color: string; width: number; opacity: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {xs.map((x, i) => {
        const h = hs[i];
        if (h <= 1e-4) return null;
        const x0 = sx(x - width / 2);
        const x1 = sx(x + width / 2);
        return <rect key={i} x={r2(x0)} y={r2(sy(h))} width={r2(Math.max(1, x1 - x0))} height={r2(Math.max(0, sy(0) - sy(h)))} fill={color} opacity={opacity} />;
      })}
    </g>
  );
}

export default function NtkEigenLearning({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [tgt, setTgt] = useState<Tgt>('mix');
  const [k, setK] = useState(6);
  const st = useStepper(STEPS, { interval: 90 });
  useEffect(() => st.setStep(50), []); // eslint-disable-line react-hooks/exhaustive-deps
  const logT = logTof(st.step);
  const t = 10 ** logT;

  const f = useMemo(() => targetFn(tgt, k), [tgt, k]);
  const y = useMemo(() => PHI.map(f), [f]);
  const { a, b } = useMemo(() => realDft(y), [y]);

  const decay = (kk: number) => Math.exp(-CIRC_ETA * LAM[kk] * t);
  const fit = useMemo(() => {
    // α_j = Σ_k (a_k cos kφ_j + b_k sen kφ_j) (1 − e^(−ηλ_k t)) / λ_k
    const g = Array.from({ length: K + 1 }, (_, kk) => (1 - Math.exp(-CIRC_ETA * LAM[kk] * t)) / LAM[kk]);
    const alpha = PHI.map((p) => {
      let s = a[0] * g[0] + a[K] * Math.cos(K * p) * g[K];
      for (let kk = 1; kk < K; kk++) s += (a[kk] * Math.cos(kk * p) + b[kk] * Math.sin(kk * p)) * g[kk];
      return s;
    });
    return KPLOT.map((row) => row.reduce((s, kv, j) => s + kv * alpha[j], 0));
  }, [a, b, t]);

  const e0 = sampleEnergy(a, b, () => 1);
  const et = sampleEnergy(a, b, (kk) => decay(kk) ** 2);
  const energy = Array.from({ length: K + 1 }, (_, kk) => (kk === 0 || kk === K ? 2 : 1) * (a[kk] * a[kk] + b[kk] * b[kk]));
  const emax = Math.max(...energy, 1e-12);
  const kk = tgt === 'step' ? 3 : k;
  const half = Math.LN2 / (CIRC_ETA * LAM[kk]);
  const learnedHi = 1 - decay(kk);
  const learnedLo = 1 - decay(1);
  const ks = Array.from({ length: K + 1 }, (_, i) => i);

  let status: { tone: 'info' | 'warn' | 'good'; text: string } | null = null;
  if (tgt !== 'step') {
    if (learnedLo > 0.99 && learnedHi < 0.5 && tgt === 'mix') status = { tone: 'warn', text: (en ? `The $\\cos\\varphi$ component is already learned (${pct(learnedLo, 0)}), and frequency ${k} is only at ${pct(learnedHi, 0)}. The network fits smooth components first. Stopping here applies the orange filter.` : `La componente $\\cos\\varphi$ ya está aprendida (${pct(learnedLo, 0)}) y la de frecuencia ${k} solo al ${pct(learnedHi, 0)}: la red ajusta primero lo suave. Detenerte aquí es aplicar el filtro naranja.`) };
    else if (learnedHi > 0.99) status = { tone: 'good', text: (en ? `At $t$ around ${num(t / half, 0)} times the half-life of mode ${k}, the high frequency has also been learned. The predictor interpolates all ${N} samples.` : `Con $t$ unas ${num(t / half, 0)} veces la semivida del modo ${k}, también la alta frecuencia está aprendida: el predictor interpola las ${N} muestras.`) };
    else status = { tone: 'info', text: (en ? `The mode at frequency ${k} has $\\lambda_{${k}} = ${num(LAM[k], 4)}$, compared with $\\lambda_1 = ${num(LAM[1], 3)}$. Its half-life is ${num(LAM[1] / LAM[k], 0)} times as long.` : `El modo de frecuencia ${k} tiene $\\lambda_{${k}} = ${num(LAM[k], 4)}$ frente a $\\lambda_1 = ${num(LAM[1], 3)}$: su semivida es ${num(LAM[1] / LAM[k], 0)} veces más larga.`) };
  } else status = { tone: 'info', text: (en ? "The square wave contains only odd frequencies, with energy falling as $1/k^2$. Watch the fit incorporate the harmonics from lowest to highest." : 'La onda cuadrada solo tiene frecuencias impares, con energía que cae como $1/k^2$. Mira cómo el ajuste incorpora un armónico tras otro, de menor a mayor.') };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setTgt('mix');
        setK(6);
        st.setPlaying(false);
        st.setStep(50);
      }}
      hint={en ? "Press play or move the time slider. Increase the target frequency and see how long it takes to learn." : "Pulsa reproducir o mueve el tiempo. Sube la frecuencia del objetivo y mira cuánto tarda en aprenderse."}
      controls={
        <>
          <Segmented<Tgt>
            label={en ? "Target" : "Objetivo"}
            value={tgt}
            onChange={setTgt}
            options={[
              { value: 'mix', label: en ? '$\\cos\\varphi + \\sin k\\varphi$' : '$\\cos\\varphi + \\operatorname{sen} k\\varphi$' },
              { value: 'single', label: en ? '$\\sin k\\varphi$' : '$\\operatorname{sen} k\\varphi$' },
              { value: 'step', label: (en ? "square wave" : 'onda cuadrada') },
            ]}
          />
          <Slider label={en ? "Frequency $k$" : "Frecuencia $k$"} value={k} min={1} max={12} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} disabled={tgt === 'step'} color={C_RES} />
          <Slider label={en ? "Time $\\log_{10} t$" : "Tiempo $\\log_{10} t$"} value={st.step} min={0} max={STEPS - 1} step={1} onChange={(v) => st.setStep(Math.round(v))} format={(v) => `t = ${num(10 ** logTof(Math.round(v)), 10 ** logTof(Math.round(v)) < 10 ? 2 : 0)}`} />
          <Player locale={locale} stepper={st} label={() => `t = ${num(t, t < 10 ? 2 : 0)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Residual $\\|\\vb{y} - f_t(\\mat{X})\\|^2 / \\|\\vb{y}\\|^2$" : "Residuo $\\|\\vb{y} - f_t(\\mat{X})\\|^2 / \\|\\vb{y}\\|^2$"} value={pct(et / e0, 2)} color={C_RES} emphasis />
          <Readout label={(en ? `Fraction learned for mode k = ${kk}: $1 - e^{-\\eta\\lambda_k t}$` : `Aprendido del modo k = ${kk}: $1 - e^{-\\eta\\lambda_k t}$`)} value={pct(learnedHi, 1)} color={C_FILTER} />
          <Readout label={(en ? `Half-life of mode k = ${kk}: $\\ln 2/(\\eta\\lambda_k)$` : `Semivida del modo k = ${kk}: $\\ln 2/(\\eta\\lambda_k)$`)} value={num(half, half < 10 ? 2 : 0)} />
          <Readout label={en ? "Equivalent ridge $\\rho \\approx 1/(\\eta t)$" : "Ridge equivalente $\\rho \\approx 1/(\\eta t)$"} value={num(1 / (CIRC_ETA * t), 1 / (CIRC_ETA * t) < 1 ? 4 : 2)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.6rem', minWidth: 0 }}>
        <Legend
          items={[
            { label: (en ? "target $f^*$" : 'objetivo $f^*$'), color: C_TGT, kind: 'dash' },
            { label: (en ? "linearized network at t" : 'red linealizada en t'), color: C_FIT },
          ]}
        />
        <Plot x={[0, 2 * Math.PI]} y={[-2.4, 2.4]} equal={false} height={narrow ? 170 : 200} ticks xLabel="φ" ariaLabel={en ? "Target and linearized network fit on the circle" : "Objetivo y ajuste de la red linealizada sobre la circunferencia"}>
          <Curve points={PLOT_PHI.map((p) => [p, f(p)] as [number, number])} color={C_TGT} width={1.6} dashed />
          <Curve points={PLOT_PHI.map((p, i) => [p, Math.max(-2.4, Math.min(2.4, fit[i]))] as [number, number])} color={C_FIT} width={2.4} />
        </Plot>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: '0.8rem', alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', marginBottom: 4 }}>
              <RichText text={en ? "For each frequency $k$, the light bar shows target energy, the red bar shows residual energy, and the orange marks show the filter $1 - e^{-\\eta\\lambda_k t}$." : "Por frecuencia $k$: energía del objetivo (barra clara), energía que queda en el residuo (barra roja) y filtro $1 - e^{-\\eta\\lambda_k t}$ (naranja)"} />
            </div>
            <Plot x={[-0.6, K + 0.6]} y={[0, 1.08]} equal={false} height={narrow ? 170 : 190} ticks xLabel={en ? "frequency k" : "frecuencia k"} ariaLabel={en ? "Energy by frequency and spectral filter" : "Energía por frecuencia y filtro espectral"}>
              <Bars xs={ks} hs={energy.map((e) => e / emax)} color={C_FIT} width={0.8} opacity={0.25} />
              <Bars xs={ks} hs={energy.map((e, i) => (e / emax) * decay(i) ** 2)} color={C_RES} width={0.5} opacity={0.85} />
              <Curve points={ks.map((i) => [i, 1 - decay(i)] as [number, number])} color={C_FILTER} width={2} />
              {tgt !== 'step' && <Segment from={[kk, 0]} to={[kk, 1.08]} color="var(--ink-3)" width={1} dashed />}
            </Plot>
          </div>
          <div style={{ minWidth: 0 }}>
            <LineChart
              height={narrow ? 170 : 210}
              marker={kk}
              endDots={false}
              series={[{ name: (en ? "NTK eigenvalue λ_k" : 'autovalor λ_k del NTK'), points: ks.map((i) => [i, LAM[i]] as [number, number]), color: 'var(--viz-7)' }]}
              x={{ label: (en ? "frequency k" : 'frecuencia k'), domain: [0, K] }}
              y={{ label: (en ? "λ_k (log scale)" : 'λ_k (escala log)'), log: true, domain: [3e-3, 20] }}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
