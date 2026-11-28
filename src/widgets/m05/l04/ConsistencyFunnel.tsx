import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Player, useStepper } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  bandPath,
  linearTicks,
  rng,
  f2,
  Phi,
  quantileSorted,
} from './lib';

/*
  Interactivo 3 de m05-l04: el embudo de la consistencia.
  Pregunta: ¿qué estimadores se concentran en torno al estimando al crecer n, aunque sean sesgados, y cuáles no, aunque sean insesgados?
  Datos X_i ~ N(3, 2²). Cuatro estimadores de μ calculados con las MISMAS 300 réplicas: la media, solo X₁ (insesgado, inconsistente),
  Σ X_i/(n + 10) (sesgado, consistente) y la media de las primeras ⌈√n⌉ observaciones (consistente, pero lentísimo).
  Panel izquierdo: el embudo (banda entre los percentiles 5 y 95 de las réplicas) y 24 trayectorias, con la banda μ ± ε.
  Panel derecho: la fracción de réplicas fuera de la banda frente a n, que solo tiende a 0 en los consistentes.
*/

const MU = 3;
const SIGMA = 2;
const R = 300;
const NMAX = 2000;
const PATHS = 24;
const CPS = Array.from(new Set(Array.from({ length: 70 }, (_, i) => Math.round(10 ** ((i * Math.log10(NMAX)) / 69)))));
const LX = CPS.map((c) => Math.log10(c));
const XMAX_LOG = Math.log10(NMAX);
const START = CPS.findIndex((c) => c >= 20);

type Est = 'mean' | 'first' | 'shrunk' | 'sqrt';
const ESTS: Est[] = ['mean', 'first', 'shrunk', 'sqrt'];
// sin rojo ni verde: están reservados a «fuera» y a la banda μ ± ε
const COLOR: Record<Est, string> = { mean: 'var(--viz-1)', first: 'var(--viz-5)', shrunk: 'var(--viz-2)', sqrt: 'var(--viz-7)' };
const SHORT: Record<Est, string> = { mean: 'media', first: 'solo X₁', shrunk: 'Σ/(n+10)', sqrt: 'media de ⌈√n⌉' };
const OPTS = [
  { value: 'mean' as Est, label: '$\\bar X_n$' },
  { value: 'first' as Est, label: '$X_1$' },
  { value: 'shrunk' as Est, label: '$\\sum X_i/(n+10)$' },
  { value: 'sqrt' as Est, label: '$\\bar X_{\\lceil\\sqrt n\\rceil}$' },
];
const INFO: Record<Est, { cons: string; text: string }> = {
  mean: { cons: 'sí', text: 'insesgado y consistente' },
  first: { cons: 'no', text: 'insesgado, pero inconsistente' },
  shrunk: { cons: 'sí', text: 'sesgado, pero consistente' },
  sqrt: { cons: 'sí', text: 'consistente, pero a paso de caracol' },
};

/** (m, δ) tales que el estimador es m/(m + δ) · X̄_m. */
const shape = (e: Est, n: number): [number, number] =>
  e === 'mean' ? [n, 0] : e === 'first' ? [1, 0] : e === 'shrunk' ? [n, 10] : [Math.min(n, Math.ceil(Math.sqrt(n))), 0];

/** Probabilidad exacta de que el estimador caiga fuera de μ ± ε. */
function theoryOut(e: Est, n: number, eps: number): number {
  const [m, dlt] = shape(e, n);
  const c = m / (m + dlt);
  const mu = c * MU;
  const sd = (c * SIGMA) / Math.sqrt(m);
  return 1 - (Phi((MU + eps - mu) / sd) - Phi((MU - eps - mu) / sd));
}

export default function ConsistencyFunnel({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const shortEn: Record<Est, string> = { mean: 'mean', first: 'only X₁', shrunk: 'Σ/(n+10)', sqrt: 'mean of ⌈√n⌉' };
  const infoEn: Record<Est, string> = { mean: 'yes: unbiased and consistent', first: 'no: unbiased but inconsistent', shrunk: 'yes: biased but consistent', sqrt: 'yes: consistent, but very slowly' };
  const narrow = useNarrow();
  const [est, setEst] = useState<Est>('mean');
  const [eps, setEps] = useState(0.5);
  const [seed, setSeed] = useState(1);
  const st = useStepper(CPS.length, { interval: 130, startAtEnd: false });
  useEffect(() => st.setStep(START), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [refA, wA] = useWidth<HTMLDivElement>(430, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 240);
  const ci = st.step;
  const n = CPS[ci];

  // T[e][c][r]
  const data = useMemo(() => {
    // semilla elegida para que la tanda inicial sea representativa (desvío máximo frente a la teoría de 0.026, un error estándar)
    const g = rng(seed * 4099 + 12);
    const T: Record<Est, Float32Array[]> = { mean: [], first: [], shrunk: [], sqrt: [] };
    for (const e of ESTS) for (let c = 0; c < CPS.length; c++) T[e].push(new Float32Array(R));
    const P = new Float64Array(NMAX + 1);
    for (let r = 0; r < R; r++) {
      for (let i = 1; i <= NMAX; i++) P[i] = P[i - 1] + g.normal(MU, SIGMA);
      for (let c = 0; c < CPS.length; c++) {
        const nn = CPS[c];
        for (const e of ESTS) {
          const [m, dl] = shape(e, nn);
          T[e][c][r] = P[m] / (m + dl);
        }
      }
    }
    // percentiles 5 y 95 de cada estimador en cada punto de control
    const lo: Record<Est, number[]> = { mean: [], first: [], shrunk: [], sqrt: [] };
    const hi: Record<Est, number[]> = { mean: [], first: [], shrunk: [], sqrt: [] };
    for (const e of ESTS)
      for (let c = 0; c < CPS.length; c++) {
        const s = Float64Array.from(T[e][c]).sort();
        lo[e].push(quantileSorted(s, 0.05));
        hi[e].push(quantileSorted(s, 0.95));
      }
    return { T, lo, hi };
  }, [seed]);

  // fracción fuera de la banda para cada estimador y n
  const out = useMemo(() => {
    const o: Record<Est, number[]> = { mean: [], first: [], shrunk: [], sqrt: [] };
    for (const e of ESTS)
      for (let c = 0; c < CPS.length; c++) {
        let k = 0;
        for (const t of data.T[e][c]) if (Math.abs(t - MU) > eps) k++;
        o[e].push(k / R);
      }
    return o;
  }, [data, eps]);

  const cur = useMemo(() => {
    const a = data.T[est][ci];
    let m = 0;
    for (const t of a) m += t;
    m /= R;
    let v = 0;
    let ecm = 0;
    for (const t of a) {
      v += (t - m) ** 2;
      ecm += (t - MU) ** 2;
    }
    return { bias: m - MU, sd: Math.sqrt(v / (R - 1)), ecm: ecm / R };
  }, [data, est, ci]);

  /* ---------- panel A: el embudo ---------- */
  const hA = narrow ? 280 : 320;
  const mA = { l: 38, r: 12, t: 20, b: 38 };
  const YLO = -2;
  const YHI = 8;
  const sxA = scaleOf(0, XMAX_LOG, mA.l, wA - mA.r);
  const syA = scaleOf(YLO, YHI, hA - mA.b, mA.t);
  const trajectories = useMemo(() => {
    return Array.from({ length: PATHS }, (_, r) => linePath(LX, CPS.map((_, c) => data.T[est][c][r]), sxA, syA));
  }, [data, est, sxA, syA]);

  /* ---------- panel B: fracción fuera ---------- */
  const hB = narrow ? 260 : 320;
  const mB = { l: 44, r: 12, t: 20, b: 38 };
  const sxB = scaleOf(0, XMAX_LOG, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1, hB - mB.b, mB.t);
  const th = CPS.map((c) => theoryOut(est, c, eps));

  const reset = () => {
    setEst('mean');
    setEps(0.5);
    setSeed(1);
    st.setPlaying(false);
    st.setStep(START);
  };

  const xTicks = [0, 1, 2, 3].map((k) => ({ v: k, label: String(10 ** k) }));

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Press play: $n$ grows from 1 to 2000. Change estimator and notice two things: funnel center (bias) and whether it narrows (variance).' : 'Pulsa reproducir: $n$ crece de 1 a 2000. Cambia de estimador y fíjate en dos cosas distintas: dónde se centra el embudo (sesgo) y si se estrecha (varianza).'}
      controls={
        <>
          <Segmented label={en ? 'Estimator of $\\mu$' : 'Estimador de $\\mu$'} value={est} options={OPTS} onChange={setEst} />
          <Slider label={en ? 'Band half-width $\\varepsilon$' : 'Semiancho $\\varepsilon$ de la banda'} value={eps} min={0.1} max={1.5} step={0.05} onChange={setEps} format={(x) => f2(x, 2)} />
          <Player locale={locale} stepper={st} label={() => `n = ${n}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={String(n)} emphasis />
          <Readout label={en ? `Replicates outside $\\mu \\pm \\varepsilon$ (${shortEn[est]})` : `Réplicas fuera de $\\mu \\pm \\varepsilon$ (${SHORT[est]})`} value={`${f2(100 * out[est][ci], 1)} %`} emphasis color={COLOR[est]} />
          <Readout label={en ? 'Same quantity, exact theory' : 'Misma cantidad, teoría exacta'} value={`${f2(100 * th[ci], 1)} %`} />
          <Readout label={en ? 'Bias | standard deviation' : 'Sesgo | desviación típica'} value={`${f2(cur.bias, 3)} | ${f2(cur.sd, 3)}`} />
          <Readout label={en ? 'MSE' : 'ECM'} value={f2(cur.ecm, 3)} />
          <Readout label={en ? 'Consistent?' : '¿Consistente?'} value={en ? infoEn[est] : `${INFO[est].cons}: ${INFO[est].text}`} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Funnel of $T_n$ and band $\\mu \\pm \\varepsilon$ (${R} replicates)` : `Embudo de $T_n$ y banda $\\mu \\pm \\varepsilon$ (${R} réplicas)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={xTicks} yTicks={linearTicks(YLO, YHI, 5)} xLabel={en ? 'n (log scale)' : 'n (escala logarítmica)'} ariaLabel={en ? 'Estimation funnel as sample size grows' : 'Embudo de las estimaciones al crecer el tamaño muestral'}>
              <rect x={mA.l} y={syA(MU + eps)} width={Math.max(0, wA - mA.r - mA.l)} height={Math.max(0, syA(MU - eps) - syA(MU + eps))} fill="var(--viz-6)" fillOpacity={0.14} />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(MU + eps)} y2={syA(MU + eps)} stroke="var(--viz-6)" strokeDasharray="4 3" strokeOpacity={0.9} />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(MU - eps)} y2={syA(MU - eps)} stroke="var(--viz-6)" strokeDasharray="4 3" strokeOpacity={0.9} />
              <path d={bandPath(LX, data.lo[est], data.hi[est], sxA, syA)} fill={COLOR[est]} fillOpacity={0.2} />
              {trajectories.map((d, r) => (
                <path key={r} d={d} fill="none" stroke={COLOR[est]} strokeWidth={1} strokeOpacity={0.4} />
              ))}
              <line x1={mA.l} x2={wA - mA.r} y1={syA(MU)} y2={syA(MU)} stroke="var(--ink)" strokeWidth={1.5} />
              <line x1={sxA(LX[ci])} x2={sxA(LX[ci])} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.2} strokeOpacity={0.7} />
              {Array.from({ length: PATHS }, (_, r) => {
                const t = data.T[est][ci][r];
                const bad = Math.abs(t - MU) > eps;
                return <circle key={r} cx={sxA(LX[ci])} cy={syA(t)} r={3.2} fill={bad ? 'var(--viz-8)' : 'var(--viz-6)'} stroke="var(--viz-surface)" strokeWidth={1} />;
              })}
              <SvgText x={mA.l + 6} y={syA(MU) - 6} color="var(--ink)" size={10.5}>
                μ = 3
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'funnel (5th to 95th percentiles)' : 'embudo (percentiles 5 a 95)', color: COLOR[est], kind: 'area' },
                { label: en ? 'band $\\mu \\pm \\varepsilon$' : 'banda $\\mu \\pm \\varepsilon$', color: 'var(--viz-6)', kind: 'area' },
                { label: en ? 'trajectory inside' : 'trayectoria dentro', color: 'var(--viz-6)', kind: 'dot' },
                { label: en ? 'outside' : 'fuera', color: 'var(--viz-8)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Fraction of replicates with $|T_n - \\mu| > \\varepsilon$' : 'Fracción de réplicas con $|T_n - \\mu| > \\varepsilon$'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicks} yTicks={linearTicks(0, 1, 5)} xLabel={en ? 'n (log scale)' : 'n (escala logarítmica)'} ariaLabel={en ? 'Fraction of replicates outside the band versus sample size' : 'Fracción de réplicas fuera de la banda frente al tamaño muestral'}>
              {ESTS.filter((e) => e !== est).map((e) => (
                <path key={e} d={linePath(LX, out[e], sxB, syB)} fill="none" stroke={COLOR[e]} strokeWidth={1.6} strokeOpacity={0.55} strokeLinejoin="round" />
              ))}
              <path d={linePath(LX, th, sxB, syB)} fill="none" stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 4" />
              <path d={linePath(LX, out[est], sxB, syB)} fill="none" stroke={COLOR[est]} strokeWidth={2.8} strokeLinejoin="round" />
              <line x1={sxB(LX[ci])} x2={sxB(LX[ci])} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.2} strokeOpacity={0.7} />
              <circle cx={sxB(LX[ci])} cy={syB(out[est][ci])} r={5} fill={COLOR[est]} stroke="var(--viz-surface)" strokeWidth={1.5} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                ...ESTS.map((e) => ({ label: en ? shortEn[e] : SHORT[e], color: COLOR[e], kind: 'line' as const })),
                { label: en ? 'exact theory for selected estimator' : 'teoría exacta del elegido', color: 'var(--ink)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}

