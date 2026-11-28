import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Segmented, Toggle, Readout, Legend, RichText, Player } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  areaPath,
  logTicks,
  linearTicks,
  phi,
  sumLaw,
  MORPH_BASES,
  MORPH_NS,
  BERRY_ESSEEN_C,
  type BaseKey,
  type SumLaw,
  type Tick,
} from './lib';

/*
  Interactivo 1 de m04-l18: la campana emerge por convolución.
  Pregunta: ¿con qué rapidez se parece la suma estandarizada a una normal, y de qué depende?
  Se calcula la ley exacta de S_n (convolución repetida, por FFT) para cinco bases. Izquierda: densidad (o el residuo
  √n (f_n − φ), que muestra la corrección de Edgeworth) frente a N(0, 1). Derecha: distancia de Kolmogorov frente a n en
  doble escala logarítmica, con la cota de Berry-Esseen y los dos términos que explican su tamaño: la asimetría y los saltos.
*/

const OPTIONS: { value: BaseKey; label: string }[] = [
  { value: 'unif', label: 'Uniforme(0, 1)' },
  { value: 'exp', label: 'Exponencial(1)' },
  { value: 'bern', label: 'Bernoulli(0.05)' },
  { value: 'bimodal', label: 'Bimodal discreta' },
  { value: 'pareto', label: 'Pareto α = 1.5' },
];

const X_TICKS: Tick[] = logTicks(0, 2.6, true).map((t) => (t.label && ![0, 1, 2].includes(t.v) ? { v: t.v, minor: true } : t));
const Z_TICKS: Tick[] = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((v) => ({ v, label: v < 0 ? `−${-v}` : String(v) }));
const KS_TICKS: Tick[] = [-3, -2, -1, 0].map((v) => ({ v, label: v === 0 ? '1' : v === -1 ? '0.1' : v === -2 ? '0.01' : '0.001' }));
const INIT_STEP = MORPH_NS.indexOf(5);

const he3 = (z: number) => z * z * z - 3 * z;

/** Camino en escalera (barras) o polilínea, decimando a ~700 puntos como máximo. */
function densPath(L: SumLaw, ys: ArrayLike<number>, lattice: boolean, sx: (v: number) => number, sy: (v: number) => number): string {
  const n = L.z.length;
  const stride = Math.max(1, Math.ceil(n / 700));
  const zs: number[] = [];
  const vs: number[] = [];
  for (let i = 0; i < n; i += stride) {
    zs.push(L.z[i]);
    vs.push(ys[i]);
  }
  if (!lattice || stride > 1) return linePath(zs, vs, sx, sy);
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = sx(L.z[i] - L.dz / 2);
    const b = sx(L.z[i] + L.dz / 2);
    d += `${i === 0 ? 'M' : 'L'}${a},${sy(ys[i])}L${b},${sy(ys[i])}`;
  }
  return d;
}

export default function CLTConvolutionMorph({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Uniforme(0, 1)":"Uniform(0, 1)","Exponencial(1)":"Exponential(1)","Bimodal discreta":"Discrete bimodal"};
  const narrow = useNarrow();
  const [key, setKey] = useState<BaseKey>('exp');
  const [view, setView] = useState<'dens' | 'resid'>('dens');
  const [edge, setEdge] = useState(true);
  const total = MORPH_NS.length;
  const [step, setStep] = useState(INIT_STEP);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStep((s) => {
        if (s >= total - 1) {
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, 700 / speed);
    return () => window.clearInterval(id);
  }, [playing, speed, total]);
  const stepper = { step, setStep, playing, setPlaying, speed, setSpeed, total, reset: () => { setPlaying(false); setStep(INIT_STEP); } };
  const n = MORPH_NS[step];
  const [refA, wA] = useWidth<HTMLDivElement>(430, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const base = MORPH_BASES[key];
  const mode = base.heavy ? 'dens' : view;
  const law = useMemo(() => sumLaw(base, n), [base, n]);
  const curve = useMemo(() => MORPH_NS.map((k) => sumLaw(base, k).ks), [base]);

  const gamma = base.skew ?? 0;
  const lat = base.lattice;
  const be = base.rho3 === null ? null : (BERRY_ESSEEN_C * base.rho3) / Math.sqrt(n);
  const skewTerm = base.skew === null ? null : (Math.abs(gamma) / 6) * phi(0) / Math.sqrt(n);
  const jumpTerm = lat && base.sd !== null ? (0.5 * phi(0)) / (base.sd * Math.sqrt(n)) : null;

  /* ---------- panel A ---------- */
  const hA = narrow ? 270 : 320;
  const mA = { l: 44, r: 10, t: 22, b: 36 };
  const sxA = scaleOf(-4.5, 4.5, mA.l, wA - mA.r);
  const edgeVals = useMemo(() => Array.from(law.z, (z) => phi(z) * (1 + (gamma / (6 * Math.sqrt(n))) * he3(z))), [law, gamma, n]);
  const resid = useMemo(() => Array.from(law.z, (z, i) => Math.sqrt(n) * (law.dens[i] - phi(z))), [law, n]);
  const edgeResid = useMemo(() => Array.from(law.z, (z) => (gamma / 6) * he3(z) * phi(z)), [law, gamma]);
  let yMax = 0.45;
  let yMin = 0;
  if (mode === 'dens') {
    let mx = 0;
    for (let i = 0; i < law.z.length; i++) if (Math.abs(law.z[i]) <= 4.5) mx = Math.max(mx, law.dens[i]);
    yMax = Math.max(0.45, Math.min(1.1, mx * 1.1));
  } else {
    let mx = 0.25;
    for (let i = 0; i < edgeResid.length; i++) mx = Math.max(mx, Math.abs(edgeResid[i]) * 1.25);
    yMax = Math.min(1.2, mx);
    yMin = -yMax;
  }
  const syA = scaleOf(yMin, yMax, hA - mA.b, mA.t);
  const yTicksA: Tick[] = linearTicks(yMin, yMax, 5);
  const zNorm = useMemo(() => Array.from({ length: 181 }, (_, i) => -4.5 + (9 * i) / 180), []);
  const nrm = useMemo(() => zNorm.map(phi), [zNorm]);
  const mainVals = mode === 'dens' ? law.dens : resid;

  /* ---------- panel B ---------- */
  const hB = narrow ? 250 : 320;
  const mB = { l: 46, r: 10, t: 22, b: 36 };
  const sxB = scaleOf(0, 2.6, mB.l, wB - mB.r);
  const syB = scaleOf(-3, 0, hB - mB.b, mB.t);
  const lns = MORPH_NS.map((k) => Math.log10(k));
  const lcur = curve.map((v) => Math.log10(Math.max(v, 1e-9)));
  const nGrid = [1, 400];
  const beLine = base.rho3 === null ? null : nGrid.map((k) => Math.log10((BERRY_ESSEEN_C * base.rho3!) / Math.sqrt(k)));
  const skLine = base.skew !== null && Math.abs(gamma) > 0.05 ? nGrid.map((k) => Math.log10(((Math.abs(gamma) / 6) * phi(0)) / Math.sqrt(k))) : null;
  const jpLine = lat && base.sd !== null ? nGrid.map((k) => Math.log10((0.5 * phi(0)) / (base.sd! * Math.sqrt(k)))) : null;
  const i0 = step;

  const reset = () => {
    setKey('exp');
    setView('dens');
    setEdge(true);
    stepper.reset();
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Pulsa reproducir, o mueve $n$, y cambia de ley base. Mira cuáles se parecen a la campana con pocos sumandos y cuáles no. Pasa a «Residuo» para ver la corrección que queda.", "Press play or move $n$ and change the base law. See which sums resemble the bell curve with few summands. Switch to “Residual” to see the remaining correction.")}
      controls={
        <>
          <Select label={tr("Ley de $X_i$", "Law of $X_i$")} value={key} options={OPTIONS.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={(v) => setKey(v)} />
          <Segmented
            label={tr("Vista", "View")}
            value={mode}
            options={base.heavy ? [{ value: 'dens', label: tr("Densidad", "Density") }] : [{ value: 'dens', label: tr("Densidad", "Density") }, { value: 'resid', label: tr("Residuo", "Residual") }]}
            onChange={setView}
          />
          <Toggle label={tr("Corrección de Edgeworth", "Edgeworth correction")} checked={edge && !base.heavy} onChange={setEdge} disabled={base.heavy} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("$n$ (número de sumandos)", "$n$ (number of summands)")} value={String(n)} />
          <Readout label={tr("Distancia de Kolmogorov $D_n$", "Kolmogorov distance $D_n$")} value={num(law.ks, 4)} emphasis />
          <Readout label={tr("Cota de Berry-Esseen ($C = 0.4748$)", "Berry–Esseen bound ($C = 0.4748$)")} value={be === null ? tr("no existe (ρ = ∞)", "undefined (ρ = ∞)") : num(be, 4)} />
          <Readout label={tr("Cota / $D_n$", "Bound / $D_n$")} value={be === null ? '-' : num(be / law.ks, 1)} />
          <Readout label={tr("Asimetría $\\gamma$", "Skewness $\\gamma$")} value={base.skew === null ? tr("no existe", "undefined") : num(gamma, 2)} />
          <Readout label={tr("Término de asimetría $0.0665\\,|\\gamma|/\\sqrt{n}$", "Skewness term $0.0665\\,|\\gamma|/\\sqrt{n}$")} value={skewTerm === null ? '-' : num(skewTerm, 4)} />
          {jumpTerm !== null && <Readout label={tr("Salto de la red, mitad: $0.1995/(\\sigma\\sqrt{n})$", "Half lattice jump: $0.1995/(\\sigma\\sqrt{n})$")} value={num(jumpTerm, 4)} />}
        </>
      }
    >
      <div style={{ marginBottom: '0.4rem' }}>
        <Player locale={locale} stepper={stepper} label={(s) => `n = ${MORPH_NS[s]}`} />
      </div>
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText
              text={
                mode === 'dens'
                  ? base.heavy
                    ? tr("Densidad de $S_n$ estandarizada con la mediana y el rango intercuartílico (no hay $\\sigma$)", "Density of $S_n$ standardized by the median and interquartile range (there is no $\\sigma$)")
                    : tr("Densidad de $S_n^* = (S_n - n\\mu)/(\\sigma\\sqrt{n})$ frente a $\\Normal(0, 1)$", "Density of $S_n^* = (S_n - n\\mu)/(\\sigma\\sqrt{n})$ versus $\\Normal(0, 1)$")
                  : tr("Residuo $\\sqrt{n}\\,\\big(f_n(z) - \\phi(z)\\big)$ y su predicción $\\tfrac{\\gamma}{6}(z^3 - 3z)\\phi(z)$", "Residual $\\sqrt{n}\\,\\big(f_n(z) - \\phi(z)\\big)$ and prediction $\\tfrac{\\gamma}{6}(z^3 - 3z)\\phi(z)$")
              }
            />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={Z_TICKS} yTicks={yTicksA} xLabel="z" yLabel={mode === 'dens' ? tr("densidad", "density") : tr("residuo × √n", "residual × √n")} ariaLabel={(locale === 'en' ? `Density of the standardized sum of ${n} variables ${tr(base.label, globalsEn[base.label] ?? base.label)}` : `Densidad de la suma estandarizada de ${n} variables ${tr(base.label, globalsEn[base.label] ?? base.label)}`)}>
              {mode === 'dens' && <path d={areaPath(law.z, law.dens, 0, sxA, syA)} fill="var(--viz-1)" fillOpacity={lat ? 0.16 : 0.2} stroke="none" />}
              {mode === 'resid' && <line x1={sxA(-4.5)} x2={sxA(4.5)} y1={syA(0)} y2={syA(0)} stroke="var(--ink-3)" strokeWidth={1} />}
              {mode === 'dens' && <path d={linePath(zNorm, nrm, sxA, syA)} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 4" />}
              <path d={densPath(law, mainVals, lat, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} strokeLinejoin="round" />
              {edge && !base.heavy && mode === 'dens' && <path d={linePath(law.z, edgeVals, sxA, syA)} fill="none" stroke="var(--viz-2)" strokeWidth={1.8} />}
              {edge && !base.heavy && mode === 'resid' && <path d={linePath(law.z, edgeResid, sxA, syA)} fill="none" stroke="var(--viz-2)" strokeWidth={2} />}
              <SvgText x={wA - mA.r - 6} y={mA.t + 14} anchor="end" color="var(--ink)">{`n = ${n}`}</SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("$S_n^*$ exacta (convolución)", "exact $S_n^*$ (convolution)"), color: 'var(--viz-1)', kind: 'line' },
                ...(mode === 'dens' ? [{ label: '$\\Normal(0, 1)$', color: 'var(--ink)', kind: 'dash' as const }] : []),
                ...(edge && !base.heavy ? [{ label: mode === 'dens' ? tr("con el término de asimetría", "with skewness term") : tr("predicción de Edgeworth", "Edgeworth prediction"), color: 'var(--viz-2)', kind: 'line' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Distancia de Kolmogorov $D_n = \\sup_x |F_n(x) - \\Phi(x)|$ frente a $n$", "Kolmogorov distance $D_n = \\sup_x |F_n(x) - \\Phi(x)|$ versus $n$")} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={X_TICKS} yTicks={KS_TICKS} xLabel={tr("n (escala logarítmica)", "n (logarithmic scale)")} ariaLabel={(locale === 'en' ? `Kolmogorov distance versus n for ${tr(base.label, globalsEn[base.label] ?? base.label)}` : `Distancia de Kolmogorov frente a n para ${tr(base.label, globalsEn[base.label] ?? base.label)}`)}>
              {beLine && <path d={linePath([0, Math.log10(400)], beLine, sxB, syB)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="6 4" />}
              {skLine && <path d={linePath([0, Math.log10(400)], skLine, sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={1.5} strokeDasharray="2 3" />}
              {jpLine && <path d={linePath([0, Math.log10(400)], jpLine, sxB, syB)} fill="none" stroke="var(--viz-7)" strokeWidth={1.5} strokeDasharray="2 3" />}
              <path d={linePath(lns, lcur, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
              {lns.map((x, i) => (
                <circle key={i} cx={sxB(x)} cy={syB(lcur[i])} r={2.2} fill="var(--viz-1)" />
              ))}
              <line x1={sxB(lns[i0])} x2={sxB(lns[i0])} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.7} />
              <circle cx={sxB(lns[i0])} cy={syB(lcur[i0])} r={5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              {base.heavy && (
                <SvgText x={mB.l + 8} y={mB.t + 14} color="var(--ink)">
                  {tr(" no hay cota: E|X|³ = ∞ ", " no bound: E|X|³ = ∞ ")}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("$D_n$ exacta", "exact $D_n$"), color: 'var(--viz-1)', kind: 'line' },
                ...(beLine ? [{ label: tr("cota de Berry-Esseen", "Berry–Esseen bound"), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
                ...(skLine ? [{ label: tr("término de asimetría", "skewness term"), color: 'var(--viz-2)', kind: 'dash' as const }] : []),
                ...(jpLine ? [{ label: tr("salto de la red", "lattice jump"), color: 'var(--viz-7)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
