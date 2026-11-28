import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, RichText, Player, useStepper } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, stepPath, densityBins, linearTicks, rng, f2, phi, type Scale } from './lib';

/*
  Interactivo 2 de m05-l06: la distribución del score.
  Pregunta: ¿qué distribución tiene el score ℓ'(θ) = ∂/∂θ log L(θ; X) cuando los datos salen del modelo, y qué pasa si se evalúa en otro θ?
  Se simulan R muestras con θ₀ fijo y de cada una se dibuja su curva score s(θ), en unidades de √(n·I(θ₀)).
  Las curvas cruzan el eje con pendiente media −n·I(θ₀) y en θ₀ su media es cero y su dispersión es √(n·I(θ₀)).
  A la derecha, el histograma del score evaluado en un θ elegido, con la normal teórica N(E s, Var s).
  La animación va añadiendo muestras (1, 2, 3, 5, 8...): la media y la varianza se estabilizan en 0 y n·I(θ₀).
*/

type ModelKey = 'poisson' | 'expo' | 'bern';

interface Model {
  label: string;
  sym: string;
  min: number;
  max: number;
  step: number;
  def: number;
  fmt: (x: number) => string;
  /** estadístico suficiente de una muestra (suma o recuento) */
  stat: (g: { uniform: () => number }, n: number, th: number) => number;
  score: (T: number, n: number, th: number) => number;
  obsInfo: (T: number, n: number, th: number) => number;
  meanScore: (n: number, th0: number, th: number) => number;
  varScore: (n: number, th0: number, th: number) => number;
  info1: (th0: number) => number;
  lo: number;
  hi: number;
}

const MODELS: Record<ModelKey, Model> = {
  poisson: {
    label: 'Poisson',
    sym: 'λ',
    min: 1,
    max: 8,
    step: 0.5,
    def: 3,
    fmt: (x) => f2(x, 1),
    stat: (g, n, th) => {
      const L = Math.exp(-th);
      let s = 0;
      for (let i = 0; i < n; i++) {
        let k = 0;
        let p = 1;
        do {
          k++;
          p *= g.uniform();
        } while (p > L);
        s += k - 1;
      }
      return s;
    },
    score: (T, n, th) => T / th - n,
    obsInfo: (T, _n, th) => T / (th * th),
    meanScore: (n, th0, th) => n * (th0 / th - 1),
    varScore: (n, th0, th) => (n * th0) / (th * th),
    info1: (th0) => 1 / th0,
    lo: 0.15,
    hi: 4,
  },
  expo: {
    label: 'Exponencial',
    sym: 'λ',
    min: 0.5,
    max: 4,
    step: 0.25,
    def: 1,
    fmt: (x) => f2(x, 2),
    stat: (g, n, th) => {
      let s = 0;
      for (let i = 0; i < n; i++) s += -Math.log(Math.max(1e-300, g.uniform())) / th;
      return s;
    },
    score: (T, n, th) => n / th - T,
    obsInfo: (_T, n, th) => n / (th * th),
    meanScore: (n, th0, th) => n / th - n / th0,
    varScore: (n, th0) => n / (th0 * th0),
    info1: (th0) => 1 / (th0 * th0),
    lo: 0.15,
    hi: 4,
  },
  bern: {
    label: 'Bernoulli',
    sym: 'p',
    min: 0.1,
    max: 0.9,
    step: 0.05,
    def: 0.3,
    fmt: (x) => f2(x, 2),
    stat: (g, n, th) => {
      let k = 0;
      for (let i = 0; i < n; i++) if (g.uniform() < th) k++;
      return k;
    },
    score: (T, n, th) => (T - n * th) / (th * (1 - th)),
    obsInfo: (T, n, th) => T / (th * th) + (n - T) / ((1 - th) * (1 - th)),
    meanScore: (n, th0, th) => (n * (th0 - th)) / (th * (1 - th)),
    varScore: (n, th0, th) => (n * th0 * (1 - th0)) / (th * (1 - th)) ** 2,
    info1: (th0) => 1 / (th0 * (1 - th0)),
    lo: 0.02,
    hi: 0.98,
  },
};

const R_MAX = 600;
const SCHEDULE = [1, 2, 3, 5, 8, 12, 18, 25, 40, 60, 100, 150, 250, 400, 600];
const N_CURVES = 40;

export default function ScoreDistribution({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [model, setModel] = useState<ModelKey>('poisson');
  const [th0, setTh0] = useState(3);
  const [n, setN] = useState(20);
  const [delta, setDelta] = useState(0);
  const [seed, setSeed] = useState(1);
  const stepper = useStepper(SCHEDULE.length, { interval: 700, startAtEnd: true });
  const [refL, wL] = useWidth<HTMLDivElement>(420, 270);
  const [refR, wR] = useWidth<HTMLDivElement>(320, 240);

  const M = MODELS[model];
  const m = SCHEDULE[stepper.step];

  const changeModel = (k: ModelKey) => {
    setModel(k);
    setTh0(MODELS[k].def);
  };

  /* ---------- muestras ---------- */
  const stats = useMemo(() => {
    const g = rng(seed * 8191 + n * 17 + Math.round(th0 * 100) * 3 + (model === 'poisson' ? 1 : model === 'expo' ? 2 : 3));
    const T = new Float64Array(R_MAX);
    for (let r = 0; r < R_MAX; r++) T[r] = M.stat(g, n, th0);
    return T;
  }, [model, th0, n, seed]); // eslint-disable-line react-hooks/exhaustive-deps

  const I1 = M.info1(th0);
  const nI = n * I1;
  const sd0 = Math.sqrt(nI);

  /* ---------- ventana de θ y punto de evaluación ---------- */
  const h = 3.6 / sd0;
  const tLo = Math.max(M.lo * th0, th0 - h);
  const tHi = Math.min(model === 'bern' ? M.hi : 1e9, th0 + h);
  const thEval = Math.min(tHi, Math.max(tLo, th0 + delta / sd0));

  /* ---------- curvas y media empírica ---------- */
  const NG = 90;
  const grid = useMemo(() => Array.from({ length: NG + 1 }, (_, i) => tLo + ((tHi - tLo) * i) / NG), [tLo, tHi]);
  const curves = useMemo(() => {
    const out: number[][] = [];
    for (let r = 0; r < Math.min(m, N_CURVES); r++) out.push(grid.map((t) => M.score(stats[r], n, t) / sd0));
    return out;
  }, [grid, stats, m, n, sd0, model]); // eslint-disable-line react-hooks/exhaustive-deps
  const meanEmp = useMemo(() => grid.map((t) => {
    let s = 0;
    for (let r = 0; r < m; r++) s += M.score(stats[r], n, t);
    return s / m / sd0;
  }), [grid, stats, m, n, sd0, model]); // eslint-disable-line react-hooks/exhaustive-deps
  const meanTh = grid.map((t) => M.meanScore(n, th0, t) / sd0);
  const bandHi = grid.map((t, i) => meanTh[i] + (2 * Math.sqrt(M.varScore(n, th0, t))) / sd0);
  const bandLo = grid.map((t, i) => meanTh[i] - (2 * Math.sqrt(M.varScore(n, th0, t))) / sd0);

  /* ---------- score en θ_eval ---------- */
  const sc = useMemo(() => {
    const a = new Float64Array(m);
    for (let r = 0; r < m; r++) a[r] = M.score(stats[r], n, thEval) / sd0;
    return a;
  }, [stats, m, n, thEval, sd0, model]); // eslint-disable-line react-hooks/exhaustive-deps
  let mean = 0;
  for (let r = 0; r < m; r++) mean += sc[r];
  mean /= m;
  let vr = 0;
  for (let r = 0; r < m; r++) vr += (sc[r] - mean) ** 2;
  vr = m > 1 ? vr / (m - 1) : NaN;
  const muTh = M.meanScore(n, th0, thEval) / sd0;
  const vTh = M.varScore(n, th0, thEval) / nI;

  /* segunda identidad: Var(score en θ₀) y media de la información observada en θ₀ */
  const identity = useMemo(() => {
    let s = 0;
    let s2 = 0;
    let j = 0;
    for (let r = 0; r < m; r++) {
      const v = M.score(stats[r], n, th0);
      s += v;
      s2 += v * v;
      j += M.obsInfo(stats[r], n, th0);
    }
    const mu = s / m;
    return { varS: m > 1 ? (s2 - m * mu * mu) / (m - 1) : NaN, J: j / m };
  }, [stats, m, n, th0, model]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- geometría ---------- */
  const hL = narrow ? 280 : 320;
  const mL = { l: 40, r: 12, t: 14, b: 38 };
  const sxL: Scale = scaleOf(tLo, tHi, mL.l, wL - mL.r);
  const YR = 7;
  const syL: Scale = scaleOf(-YR, YR, hL - mL.b, mL.t);

  const hR = narrow ? 280 : 320;
  const mR = { l: 12, r: 12, t: 14, b: 38 };
  const XR = 6.5;
  const NB = 32;
  const hist = densityBins(sc, -XR, XR, NB);
  const sxR: Scale = scaleOf(-XR, XR, mR.l, wR - mR.r);
  const sdTh = Math.sqrt(vTh);
  const curveX = Array.from({ length: 201 }, (_, i) => -XR + (2 * XR * i) / 200);
  const curveY = curveX.map((x) => phi((x - muTh) / sdTh) / sdTh);
  let yMaxR = 0;
  for (const v of hist.dens) yMaxR = Math.max(yMaxR, v);
  for (const v of curveY) yMaxR = Math.max(yMaxR, v);
  yMaxR *= 1.12;
  const syR: Scale = scaleOf(0, yMaxR, hR - mR.b, mR.t);

  const reset = () => {
    setModel('poisson');
    setTh0(3);
    setN(20);
    setDelta(0);
    setSeed(1);
    stepper.setPlaying(false);
    stepper.setStep(SCHEDULE.length - 1);
  };

  const ci = (a: number, b: number) => `${f2(a, 3)} | ${f2(b, 3)}`;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Each thin curve is the score of a different sample. At true $\\theta$ they cross zero with spread $\\sqrt{nI(\\theta_0)}$; evaluate another $\\theta$ with the slider and the center moves. Press play to see them accumulate.' : 'Cada curva fina es el score de una muestra distinta. Con el $\\theta$ verdadero cruzan el cero repartidas con dispersión $\\sqrt{nI(\\theta_0)}$; evalúa en otro $\\theta$ con el deslizador y el centro se desplaza. Pulsa reproducir para ver cómo se acumulan.'}
      controls={
        <>
          <Segmented label={en ? 'Model' : 'Modelo'} value={model} options={[{ value: 'poisson', label: 'Poisson' }, { value: 'expo', label: en ? 'Exponential' : 'Exponencial' }, { value: 'bern', label: 'Bernoulli' }]} onChange={changeModel} />
          <Slider label={`${en ? 'True parameter' : 'Parámetro verdadero'} $\\theta_0$ (${M.sym})`} value={th0} min={M.min} max={M.max} step={M.step} onChange={setTh0} format={M.fmt} color="var(--ink-2)" />
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={n} min={5} max={100} step={5} onChange={setN} format={(x) => String(x)} />
          <Slider label={en ? 'Evaluate at $\\theta_0 + \\delta/\\sqrt{nI}$, $\\delta$ =' : 'Evaluar en $\\theta_0 + \\delta/\\sqrt{nI}$, $\\delta$ ='} value={delta} min={-3} max={3} step={0.1} onChange={setDelta} format={(x) => f2(x, 1)} color="var(--viz-2)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another batch of' : 'Otra tanda de'} {R_MAX}</Button>
          <Player locale={locale} stepper={stepper} label={(s) => `${SCHEDULE[s]} ${en ? 'samples' : 'muestras'}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Accumulated samples' : 'Muestras acumuladas'} value={String(m)} />
          <Readout label={en ? 'Score mean at evaluated $\\theta$ (simulated | theoretical), in $\\sqrt{nI}$ units' : 'Media del score en $\\theta$ evaluado (simulada | teórica), en unidades de $\\sqrt{nI}$'} value={ci(mean, muTh)} emphasis color="var(--viz-2)" />
          <Readout label={en ? 'Score variance at evaluated $\\theta$ (simulated | theoretical), same units' : 'Varianza del score en $\\theta$ evaluado (simulada | teórica), ídem'} value={Number.isFinite(vr) ? ci(vr, vTh) : (en ? 'n/a | ' : 'n/d | ') + f2(vTh, 3)} />
          <Readout label={en ? `At $\\theta_0$: simulated $\\operatorname{Var}(s)$ | mean of $-\\ell''$ | $nI(\\theta_0)$` : `En $\\theta_0$: $\\operatorname{Var}(s)$ simulada | media de $-\\ell''$ | $nI(\\theta_0)$`} value={`${Number.isFinite(identity.varS) ? f2(identity.varS, 2) : en ? 'n/a' : 'n/d'} | ${f2(identity.J, 2)} | ${f2(nI, 2)}`} color="var(--viz-1)" />
        </>
      }
    >
      <div style={twoCols(narrow, 1.3)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Score $s(\\theta)/\\sqrt{nI(\\theta_0)}$ of the first ${Math.min(m, N_CURVES)} samples` : `Score $s(\\theta)/\\sqrt{nI(\\theta_0)}$ de las primeras ${Math.min(m, N_CURVES)} muestras`} />
          </div>
          <div ref={refL} style={{ minWidth: 0 }}>
            <Frame width={wL} height={hL} m={mL} sx={sxL} sy={syL} xTicks={linearTicks(tLo, tHi, 5)} yTicks={linearTicks(-YR, YR, 7)} xLabel={`θ (${M.sym})`} ariaLabel={en ? 'Score curves of simulated samples' : 'Curvas score de muestras simuladas'}>
              <path d={`${linePath(grid, bandHi, sxL, syL)}L${[...grid].reverse().map((t, i) => `${sxL(t)},${syL(bandLo[NG - i])}`).join('L')}Z`} fill="var(--viz-1)" fillOpacity={0.09} stroke="none" />
              <line x1={mL.l} x2={wL - mL.r} y1={syL(0)} y2={syL(0)} stroke="var(--ink-3)" strokeWidth={1} />
              {curves.map((c, i) => (
                <path key={i} d={linePath(grid, c, sxL, syL)} fill="none" stroke="var(--viz-1)" strokeOpacity={m > 12 ? 0.3 : 0.55} strokeWidth={1.3} />
              ))}
              <path d={linePath(grid, meanTh, sxL, syL)} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="6 4" />
              <path d={linePath(grid, meanEmp, sxL, syL)} fill="none" stroke="var(--viz-2)" strokeWidth={2.6} />
              <line x1={sxL(th0)} x2={sxL(th0)} y1={mL.t} y2={hL - mL.b} stroke="var(--ink)" strokeWidth={1.6} />
              <line x1={sxL(thEval)} x2={sxL(thEval)} y1={mL.t} y2={hL - mL.b} stroke="var(--viz-2)" strokeWidth={1.4} strokeDasharray="4 3" />
              <SvgText x={sxL(th0) + 5} y={mL.t + 11} color="var(--ink)" size={10.5}>
                θ₀
              </SvgText>
              {Math.abs(delta) > 0.15 && (
                <SvgText x={sxL(thEval) + (delta > 0 ? 5 : -5)} y={mL.t + 24} anchor={delta > 0 ? 'start' : 'end'} color="var(--viz-2)" size={10.5}>
                  {en ? 'evaluated θ' : 'θ evaluado'}
                </SvgText>
              )}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Histogram of $s(\\theta)$ at evaluated $\\theta$ (${m} samples)` : `Histograma de $s(\\theta)$ en el $\\theta$ evaluado (${m} muestras)`} />
          </div>
          <div ref={refR} style={{ minWidth: 0 }}>
            <Frame width={wR} height={hR} m={mR} sx={sxR} sy={syR} xTicks={linearTicks(-XR, XR, 6)} yTicks={[]} xLabel="score / √(n·I(θ₀))" ariaLabel={en ? 'Score histogram at evaluated point' : 'Histograma del score en el punto evaluado'}>
              <path d={stepPath(hist.dens, -XR, hist.bw, sxR, syR)} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeLinejoin="round" />
              <path d={linePath(curveX, curveY, sxR, syR)} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="6 4" />
              <line x1={sxR(0)} x2={sxR(0)} y1={mR.t} y2={hR - mR.b} stroke="var(--ink)" strokeWidth={1.2} />
              <line x1={sxR(mean)} x2={sxR(mean)} y1={mR.t} y2={hR - mR.b} stroke="var(--viz-2)" strokeWidth={2.2} />
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'sample score' : 'score de una muestra', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'empirical mean' : 'media empírica', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'theoretical mean and normal' : 'media y normal teóricas', color: 'var(--ink-2)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
