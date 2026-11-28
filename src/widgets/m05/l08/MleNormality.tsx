import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Player, Callout, Button, useStepper } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  panelTitle,
  scaleOf,
  linearTicks,
  linePath,
  histPath,
  rng,
  f2,
  pctf,
  phi,
  gammaSample,
  poissonSample,
  gammaShapeMLE,
  gammaShapeAvar,
} from './lib';

/*
  Interactivo 1 de m05-l08: la normal emerge.
  Pregunta: ¿cuándo es buena la aproximación √n(θ̂ − θ) ≈ N(0, I(θ)⁻¹), y cuándo no?
  El lector elige el modelo (exponencial con tasa λ, Poisson con media λ, gamma con forma α y escala desconocidas),
  el tamaño muestral n y el parámetro. Se acumulan réplicas del EMV (3000 en total, en tandas de 100) y se dibuja el
  histograma de √n(θ̂ − θ) con la normal límite encima. Lecturas: media y desviación típica empíricas frente a las
  asintóticas, asimetría y cobertura real del intervalo de Wald θ̂ ± 1.96·SE(θ̂) con la información en θ̂.
  Con n pequeño se ve la asimetría; con λ de Poisson cerca de 0 (la frontera) el EMV vale 0 con probabilidad alta,
  el intervalo de Wald degenera y la cobertura se hunde.
*/

type Model = 'expo' | 'pois' | 'gamma';
const NS = [5, 10, 20, 50, 100, 200, 500];
const R = 3000;
const BATCH = 100;
const STEPS = R / BATCH;
const Z975 = 1.959964;

const MODEL_OPTS = [
  { value: 'expo' as Model, label: 'Exponencial' },
  { value: 'pois' as Model, label: 'Poisson' },
  { value: 'gamma' as Model, label: 'Gamma (forma)' },
];

const SYMB: Record<Model, string> = { expo: '\\lambda', pois: '\\lambda', gamma: '\\alpha' };

interface Sim {
  z: Float64Array; // √n(θ̂ − θ)
  cover: Uint8Array; // ¿el intervalo de Wald cubre θ?
  atBoundary: Uint8Array; // θ̂ en la frontera (Poisson con media muestral 0)
  sd: number; // desviación típica asintótica, √(I(θ)⁻¹)
  lattice: number; // separación de la retícula (Poisson) o 0
}

function simulate(model: Model, n: number, theta: number, seed: number): Sim {
  const g = rng(seed * 7919 + n * 31 + Math.round(theta * 1000) + (model === 'expo' ? 1 : model === 'pois' ? 2 : 3));
  const z = new Float64Array(R);
  const cover = new Uint8Array(R);
  const atB = new Uint8Array(R);
  const sn = Math.sqrt(n);
  let sd = 1;
  let lattice = 0;
  if (model === 'expo') {
    // tasa λ = theta; la suma de n exponenciales es Gamma(n, λ)
    sd = theta;
    for (let r = 0; r < R; r++) {
      const S = gammaSample(n, g) / theta;
      const est = n / S;
      z[r] = sn * (est - theta);
      const se = est / sn;
      cover[r] = Math.abs(est - theta) <= Z975 * se ? 1 : 0;
    }
  } else if (model === 'pois') {
    sd = Math.sqrt(theta);
    lattice = 1 / sn;
    for (let r = 0; r < R; r++) {
      const S = poissonSample(n * theta, g);
      const est = S / n;
      z[r] = sn * (est - theta);
      const se = Math.sqrt(est / n);
      cover[r] = Math.abs(est - theta) <= Z975 * se ? 1 : 0;
      atB[r] = S === 0 ? 1 : 0;
    }
  } else {
    // forma α = theta, escala 1 desconocida: el EMV de α depende de log(media) − media(log x)
    sd = Math.sqrt(gammaShapeAvar(theta));
    for (let r = 0; r < R; r++) {
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < n; i++) {
        const x = Math.max(1e-300, gammaSample(theta, g));
        s1 += x;
        s2 += Math.log(x);
      }
      const c = Math.log(s1 / n) - s2 / n;
      const est = gammaShapeMLE(c);
      z[r] = sn * (est - theta);
      const se = Number.isFinite(est) ? Math.sqrt(gammaShapeAvar(est) / n) : Infinity;
      cover[r] = Math.abs(est - theta) <= Z975 * se ? 1 : 0;
    }
  }
  return { z, cover, atBoundary: atB, sd, lattice };
}

export default function MleNormality({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [model, setModel] = useState<Model>('expo');
  const [nIdx, setNIdx] = useState(1);
  const [lam, setLam] = useState(2);
  const [alpha, setAlpha] = useState(2);
  const [seed, setSeed] = useState(1);
  const st = useStepper(STEPS, { interval: 160, startAtEnd: true });
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);

  const n = NS[nIdx];
  const theta = model === 'expo' ? 1 : model === 'pois' ? lam : alpha;
  const sim = useMemo(() => simulate(model, n, theta, seed), [model, n, theta, seed]);
  const shown = (st.step + 1) * BATCH;

  const stats = useMemo(() => {
    let m = 0;
    let cov = 0;
    let bnd = 0;
    let out = 0;
    let fin = 0;
    for (let r = 0; r < shown; r++) {
      const v = sim.z[r];
      cov += sim.cover[r];
      bnd += sim.atBoundary[r];
      if (!Number.isFinite(v)) continue;
      m += v;
      fin++;
    }
    m /= Math.max(1, fin);
    let v2 = 0;
    let v3 = 0;
    for (let r = 0; r < shown; r++) {
      const v = sim.z[r];
      if (!Number.isFinite(v)) continue;
      const d = v - m;
      v2 += d * d;
      v3 += d * d * d;
      if (Math.abs(v) > 4.5 * sim.sd) out++;
    }
    const sd = Math.sqrt(v2 / Math.max(1, fin - 1));
    const skew = v3 / Math.max(1, fin) / Math.max(1e-12, (v2 / Math.max(1, fin)) ** 1.5);
    return { mean: m, sd, skew, cov: cov / shown, bnd: bnd / shown, out: out / shown };
  }, [sim, shown]);

  // histograma: en la Poisson, si la retícula es gruesa, una barra por punto de la retícula
  const LO = -4.5 * sim.sd;
  const HI = 4.5 * sim.sd;
  const hist = useMemo(() => {
    let bw = (HI - LO) / 54;
    let lo = LO;
    if (sim.lattice > 0) {
      // cada barra abarca un número entero de puntos de la retícula: si no, unas barras contienen un punto más que
      // otras y el histograma sale dentado aunque la distribución sea suave
      bw = sim.lattice * Math.max(1, Math.round(bw / sim.lattice));
      // celdas con los bordes a media separación de la retícula (k − nλ)/√n
      const off = (-n * theta) / Math.sqrt(n);
      lo = off + Math.floor((LO - off) / bw) * bw - sim.lattice / 2;
    }
    const nb = Math.max(1, Math.ceil((HI - lo) / bw));
    const cnt = new Float64Array(nb);
    for (let r = 0; r < shown; r++) {
      const v = sim.z[r];
      const b = Math.floor((v - lo) / bw);
      if (b >= 0 && b < nb) cnt[b]++;
    }
    for (let b = 0; b < nb; b++) cnt[b] /= shown * bw;
    return { dens: cnt, lo, bw };
  }, [sim, shown, LO, HI, n, theta]);

  const peakN = phi(0) / sim.sd;
  let peakH = 0;
  for (const d of hist.dens) peakH = Math.max(peakH, d);
  const YHI = Math.max(peakN * 1.25, Math.min(peakH * 1.08, peakN * 3));

  const h = narrow ? 260 : 320;
  const m = { l: 44, r: 12, t: 16, b: 38 };
  const sx = scaleOf(LO, HI, m.l, w - m.r);
  const sy = scaleOf(0, YHI, h - m.b, m.t);
  const xs = Array.from({ length: 241 }, (_, i) => LO + ((HI - LO) * i) / 240);
  const ys = xs.map((x) => phi(x / sim.sd) / sim.sd);
  const xTicks = [-4, -2, 0, 2, 4].map((k) => ({ v: k * sim.sd, label: k === 0 ? '0' : `${k > 0 ? '' : '−'}${Math.abs(k)}σ` }));
  const yTicks = linearTicks(0, YHI, 4).map((t) => ({ ...t, label: undefined }));

  const reset = () => {
    setModel('expo');
    setNIdx(1);
    setLam(2);
    setAlpha(2);
    setSeed(1);
    st.setPlaying(false);
    st.setStep(STEPS - 1);
  };

  const restartWith = (fn: () => void) => {
    fn();
    st.setPlaying(false);
    st.setStep(STEPS - 1);
  };

  const mcErr = Math.sqrt((0.95 * 0.05) / shown);
  const status = (() => {
    if (shown < 500) return null;
    if (en) {
      if (stats.cov < 0.95 - 3 * mcErr) return { tone: 'warn' as const, text: `The nominal 95 % Wald interval covers only ${pctf(stats.cov)} of the time: the normal approximation is not yet good at $n = ${n}$.` };
      if (Math.abs(stats.skew) > 0.3) return { tone: 'info' as const, text: 'Coverage is acceptable, but the histogram remains skewed: the two interval endpoints fail at different rates.' };
      return { tone: 'good' as const, text: 'Mean, standard deviation, skewness and coverage nearly match the limiting normal prediction.' };
    }
    if (stats.cov < 0.95 - 3 * mcErr)
      return { tone: 'warn' as const, text: `El intervalo de Wald nominal del 95 % solo cubre el ${pctf(stats.cov)} de las veces: la normal todavía no es una buena aproximación con $n = ${n}$.` };
    if (Math.abs(stats.skew) > 0.3)
      return { tone: 'info' as const, text: 'La cobertura es aceptable, pero el histograma todavía es asimétrico: los dos extremos del intervalo fallan con frecuencias distintas.' };
    return { tone: 'good' as const, text: 'Media, desviación típica, asimetría y cobertura casi coinciden con lo que predice la normal límite.' };
  })();

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? 'Press play to watch replicates accumulate. Start with exponential and $n = 10$; increase $n$; then try Poisson with $\\lambda$ near 0.' : 'Pulsa reproducir para ver cómo se acumulan las réplicas. Empieza con la exponencial y $n = 10$; sube $n$; después prueba la Poisson con $\\lambda$ cerca de 0.'}
      controls={
        <>
          <Segmented label={en ? 'Model' : 'Modelo'} value={model} options={en ? MODEL_OPTS.map((o) => ({ ...o, label: o.value === 'expo' ? 'Exponential' : o.value === 'gamma' ? 'Gamma (shape)' : 'Poisson' })) : MODEL_OPTS} onChange={(v) => restartWith(() => setModel(v))} />
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => restartWith(() => setNIdx(Math.round(v)))} format={(v) => String(NS[Math.round(v)])} />
          {model === 'pois' && <Slider label={en ? 'Poisson mean $\\lambda$' : 'Media $\\lambda$ de la Poisson'} value={lam} min={0.02} max={5} step={0.01} onChange={(v) => restartWith(() => setLam(v))} format={(v) => f2(v, 2)} />}
          {model === 'gamma' && <Slider label={en ? 'Gamma shape $\\alpha$' : 'Forma $\\alpha$ de la gamma'} value={alpha} min={0.2} max={5} step={0.05} onChange={(v) => restartWith(() => setAlpha(v))} format={(v) => f2(v, 2)} />}
          <Player stepper={st} label={(s) => `${(s + 1) * BATCH} ${en ? 'replicates' : 'réplicas'}`} />
          <div>
            <Button onClick={() => restartWith(() => setSeed((s) => s + 1))}>{en ? 'Another simulation' : 'Otra simulación'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Replicates' : 'Réplicas'} value={String(shown)} />
          <Readout label={`${en ? 'Mean' : 'Media'} $\\sqrt{n}(\\hat${SYMB[model]} - ${SYMB[model]})$`} value={`${f2(stats.mean, 3)}   (${en ? 'limit' : 'límite'} 0)`} />
          <Readout label={en ? 'Standard deviation: actual | asymptotic' : 'Desviación típica: real | asintótica'} value={`${f2(stats.sd, 3)} | ${f2(sim.sd, 3)}`} />
          <Readout label={en ? 'Skewness (normal is 0)' : 'Asimetría (la normal tiene 0)'} value={f2(stats.skew, 2)} />
          <Readout label={en ? '95 % Wald coverage' : 'Cobertura del Wald al 95 %'} value={`${pctf(stats.cov)} ± ${f2(196 * mcErr, 1)}`} emphasis color={stats.cov < 0.95 - 3 * mcErr ? 'var(--viz-8)' : undefined} />
          {model === 'pois' && <Readout label={en ? 'Replicates with $\\hat\\lambda = 0$' : 'Réplicas con $\\hat\\lambda = 0$'} value={pctf(stats.bnd)} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Histogram of $\\sqrt{n}(\\hat${SYMB[model]} - ${SYMB[model]})$ with $n = ${n}$ and limiting normal $\\mathcal{N}(0, I(${SYMB[model]})^{-1})$, $\\sigma = ${f2(sim.sd, 3)}$` : `Histograma de $\\sqrt{n}(\\hat${SYMB[model]} - ${SYMB[model]})$ con $n = ${n}$ y la normal límite $\\mathcal{N}(0, I(${SYMB[model]})^{-1})$, $\\sigma = ${f2(sim.sd, 3)}$`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={w} height={h} m={m} sx={sx} sy={sy} xTicks={xTicks} yTicks={yTicks} xLabel={en ? '√n (θ̂ − θ), in asymptotic standard deviation σ units' : '√n (θ̂ − θ), en unidades de la desviación típica asintótica σ'} ariaLabel={en ? 'Histogram of centered and scaled MLE with limiting normal density' : 'Histograma de la distribución del EMV centrado y escalado, con la densidad normal límite'}>
          <path d={histPath(hist.dens, hist.lo, hist.bw, sx, sy)} fill="var(--viz-1)" fillOpacity={0.35} stroke="var(--viz-1)" strokeWidth={1} />
          <path d={linePath(xs, ys, sx, sy)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
          <line x1={sx(0)} x2={sx(0)} y1={m.t} y2={h - m.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
          <line x1={sx(stats.mean)} x2={sx(stats.mean)} y1={m.t} y2={h - m.b} stroke="var(--viz-2)" strokeWidth={2} />
          <SvgText x={Math.min(w - m.r - 4, sx(stats.mean) + 6)} y={m.t + 12} color="var(--viz-2)" anchor={sx(stats.mean) > w - 120 ? 'end' : 'start'}>
            {en ? 'replicate mean' : 'media de las réplicas'}
          </SvgText>
        </Frame>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'MLE replicates' : 'réplicas del EMV', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'limiting normal' : 'normal límite', color: 'var(--ink-2)', kind: 'line' },
            { label: en ? 'replicate mean' : 'media de las réplicas', color: 'var(--viz-2)', kind: 'line' },
          ]}
        />
      </div>
      {stats.out > 0.002 && (
        <div style={{ ...panelTitle, fontWeight: 400, marginTop: '0.2rem' }}>{en ? `Outside the plot (over 4.5σ): ${pctf(stats.out)} of replicates.` : `Fuera del dibujo (más de 4.5σ): ${pctf(stats.out)} de las réplicas.`}</div>
      )}
    </Widget>
  );
}
