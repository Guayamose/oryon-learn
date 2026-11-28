import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, areaPath, linearTicks, normSf, lfact, COL, type Tick } from './lib';

/*
  Interactivo 5 de m04-l19: el método del segundo momento.
  Pregunta: ¿cuánta masa queda por encima de θ·E[X] si solo conocemos E[X] y E[X²]?
  Cuatro leyes de X ≥ 0 (Poisson, exponencial, dos puntos, lognormal con media 1). Izquierda: la ley, con la zona
  X > θ·E[X] sombreada. Derecha: P(X > θ E[X]) exacta frente a la cota de Paley-Zygmund (1−θ)² E[X]² / E[X²].
  Con θ = 0 la cota vale E[X]²/E[X²] y mejora a la de Chebyshev para P(X = 0).
*/

type Key = 'pois' | 'exp' | 'two' | 'logn';
const OPTIONS: { value: Key; label: string }[] = [
  { value: 'pois', label: 'Poisson(m)' },
  { value: 'exp', label: 'Exponencial(1)' },
  { value: 'two', label: 'Dos puntos: 1/q con prob. q, o 0' },
  { value: 'logn', label: 'Lognormal con media 1' },
];

interface LawInfo {
  mu: number;
  m2: number;
  truth: (th: number) => number;
  discrete: boolean;
  xs: number[];
  ys: number[];
  xmax: number;
  ymax: number;
  parLabel: string;
}

function lawOf(k: Key, par: number): LawInfo {
  if (k === 'pois') {
    const m = par;
    const K = Math.ceil(m + 5 * Math.sqrt(m) + 6);
    const pmf = Array.from({ length: K + 1 }, (_, j) => Math.exp(-m + j * Math.log(m) - lfact(j)));
    const truth = (th: number) => {
      const kk = Math.floor(th * m) + 1;
      let s = 0;
      for (let j = kk; j <= K + 60; j++) s += Math.exp(-m + j * Math.log(m) - lfact(j));
      return s;
    };
    return { mu: m, m2: m + m * m, truth, discrete: true, xs: Array.from({ length: K + 1 }, (_, j) => j), ys: pmf, xmax: K + 0.5, ymax: Math.max(...pmf) * 1.15, parLabel: `Poisson(${m.toFixed(1)})` };
  }
  if (k === 'exp') {
    const xs = Array.from({ length: 201 }, (_, i) => (5 * i) / 200);
    return { mu: 1, m2: 2, truth: (th) => Math.exp(-th), discrete: false, xs, ys: xs.map((x) => Math.exp(-x)), xmax: 5, ymax: 1.1, parLabel: 'Exponencial(1)' };
  }
  if (k === 'two') {
    const q = par;
    return { mu: 1, m2: 1 / q, truth: () => q, discrete: true, xs: [0, 1 / q], ys: [1 - q, q], xmax: (1 / q) * 1.08, ymax: Math.max(1 - q, q) * 1.12, parLabel: `Dos puntos (q = ${q.toFixed(2)})` };
  }
  const s = par;
  const xmax = 4;
  const xs = Array.from({ length: 241 }, (_, i) => 0.005 + ((xmax - 0.005) * i) / 240);
  const pdf = (x: number) => Math.exp(-((Math.log(x) + (s * s) / 2) ** 2) / (2 * s * s)) / (x * s * Math.sqrt(2 * Math.PI));
  const ys = xs.map(pdf);
  const top = Math.min(2.6, Math.max(...ys));
  return {
    mu: 1,
    m2: Math.exp(s * s),
    truth: (th) => (th <= 0 ? 1 : normSf((Math.log(th) + (s * s) / 2) / s)),
    discrete: false,
    xs,
    ys,
    xmax,
    ymax: top * 1.1,
    parLabel: `Lognormal (σ = ${s.toFixed(2)})`,
  };
}

const TH = Array.from({ length: 101 }, (_, i) => i / 100);

export default function PaleyZygmundExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Exponencial(1)":"Exponential(1)","Dos puntos: 1/q con prob. q, o 0":"Two points: 1/q with prob. q, or 0","Lognormal con media 1":"Lognormal with mean 1"};
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('pois');
  const [par, setPar] = useState(1.5);
  const [theta, setTheta] = useState(0.3);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const L = useMemo(() => lawOf(key, par), [key, par]);
  const lawLabel = locale === 'en' ? L.parLabel.replace('Exponencial', 'Exponential').replace('Dos puntos', 'Two points') : L.parLabel;
  const pz = (th: number) => ((1 - th) ** 2 * L.mu * L.mu) / L.m2;
  const truthGrid = useMemo(() => TH.map((th) => L.truth(th)), [L]);
  const pzGrid = useMemo(() => TH.map(pz), [L]); // eslint-disable-line react-hooks/exhaustive-deps
  const var_ = L.m2 - L.mu * L.mu;
  const cut = theta * L.mu;
  const truthNow = L.truth(theta);
  const pzNow = pz(theta);
  const secondMoment = (L.mu * L.mu) / L.m2;

  const parSpec = {
    pois: { label: '$m = \\E[X]$', min: 0.2, max: 10, step: 0.1, fmt: (v: number) => v.toFixed(1) },
    exp: null,
    two: { label: '$q$', min: 0.02, max: 0.5, step: 0.01, fmt: (v: number) => v.toFixed(2) },
    logn: { label: '$\\sigma$', min: 0.2, max: 1.6, step: 0.05, fmt: (v: number) => v.toFixed(2) },
  }[key];

  const changeKey = (k: Key) => {
    setKey(k);
    setPar(k === 'pois' ? 1.5 : k === 'two' ? 0.1 : k === 'logn' ? 0.8 : 1);
  };

  const hA = narrow ? 250 : 300;
  const mA = { l: 38, r: 12, t: 20, b: 34 };
  const xmin = L.discrete ? -0.045 * L.xmax - 0.2 : 0;
  const sxA = scaleOf(xmin, L.xmax, mA.l, wA - mA.r);
  const syA = scaleOf(0, L.ymax, hA - mA.b, mA.t);
  const xTicksA: Tick[] = linearTicks(0, L.xmax, 6);
  const yTicksA: Tick[] = linearTicks(0, L.ymax, 4);
  const barW = Math.max(3, Math.min(22, ((wA - mA.l - mA.r) / (L.xmax + 0.5)) * 0.62));

  const hB = narrow ? 250 : 300;
  const mB = { l: 40, r: 12, t: 20, b: 34 };
  const sxB = scaleOf(0, 1, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1.02, hB - mB.b, mB.t);

  const reset = () => {
    setKey('pois');
    setPar(1.5);
    setTheta(0.3);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Desliza $\\theta$: la zona sombreada es $\\{X > \\theta\\E[X]\\}$ y su masa siempre queda por encima de la curva azul. Con «Dos puntos» la cota se toca en $\\theta = 0$. Con la lognormal y $\\sigma$ grande, la cota se hunde aunque $X > 0$ siempre.", "Move $\\theta$: the shaded region is $\\{X > \\theta\\E[X]\\}$ and its mass remains above the blue curve. With “Two points” the bound is attained at $\\theta = 0$. For the lognormal with large $\\sigma$, the bound sinks even though $X > 0$ always.")}
      controls={
        <>
          <Select label={tr("Ley de $X$", "Law of $X$")} value={key} options={OPTIONS.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={changeKey} />
          {parSpec && <Slider label={parSpec.label} value={par} min={parSpec.min} max={parSpec.max} step={parSpec.step} onChange={setPar} format={parSpec.fmt} />}
          <Slider label="$\theta$" value={theta} min={0} max={1} step={0.01} onChange={setTheta} format={(v) => v.toFixed(2)} color={COL.cheb} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("$\\E[X]$ y $\\E[X^2]$", "$\\E[X]$ and $\\E[X^2]$")} value={(locale === 'en' ? `${L.mu.toFixed(3)} and ${L.m2.toFixed(3)}` : `${L.mu.toFixed(3)} y ${L.m2.toFixed(3)}`)} />
          <Readout label={(locale === 'en' ? `$\\Pr(X > \\theta\\,\\E[X])$ exact, $\\theta = ${theta.toFixed(2)}$` : `$\\Pr(X > \\theta\\,\\E[X])$ exacta, $\\theta = ${theta.toFixed(2)}$`)} value={truthNow.toFixed(4)} emphasis />
          <Readout label={tr("Cota de Paley-Zygmund", "Paley–Zygmund bound")} value={pzNow.toFixed(4)} color={COL.chernoff} emphasis />
          <Readout label={tr("Cota sobre $\\Pr(X = 0)$: Chebyshev $\\Var/\\E[X]^2$", "Bound on $\\Pr(X = 0)$: Chebyshev $\\Var/\\E[X]^2$")} value={Math.min(1, var_ / (L.mu * L.mu)).toFixed(4)} color={COL.cheb} />
          <Readout label={tr("Cota sobre $\\Pr(X = 0)$: segundo momento $\\Var/\\E[X^2]$", "Bound on $\\Pr(X = 0)$: second moment $\\Var/\\E[X^2]$")} value={(1 - secondMoment).toFixed(4)} color={COL.chernoff} />
          {key === 'two' && theta === 0 && (
            <Callout tone="good">
              <RichText text={tr("Con $\\theta = 0$ y dos puntos, la cota es exacta: $\\Pr(X > 0) = q = \\E[X]^2/\\E[X^2]$.", "With $\\theta = 0$ and two points, the bound is exact: $\\Pr(X > 0) = q = \\E[X]^2/\\E[X^2]$.")} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `The law of $X$ (${lawLabel}) and region $\\{X > \\theta\\E[X]\\}$` : `La ley de $X$ (${lawLabel}) y la zona $\\{X > \\theta\\E[X]\\}$`)} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={xTicksA} yTicks={yTicksA} xLabel="x" ariaLabel={tr("Ley de X con la zona por encima de theta por la media", "Law of X with region above theta times the mean")}>
              {L.discrete
                ? L.xs.map((x, i) => {
                    const above = x > cut + 1e-12;
                    return <rect key={i} x={sxA(x) - barW / 2} y={syA(L.ys[i])} width={barW} height={Math.max(0, syA(0) - syA(L.ys[i]))} fill={above ? COL.cheb : 'var(--ink-3)'} opacity={above ? 0.9 : 0.45} rx={1.5} />;
                  })
                : (
                  <>
                    <path d={linePath(L.xs, L.ys, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={2.2} />
                    <path d={areaPath(L.xs.filter((x) => x > cut), L.ys.filter((_, i) => L.xs[i] > cut), 0, sxA, syA)} fill={COL.cheb} opacity={0.35} />
                  </>
                )}
              <line x1={sxA(cut)} x2={sxA(cut)} y1={mA.t} y2={hA - mA.b} stroke={COL.cheb} strokeWidth={2} strokeDasharray="5 4" />
              <line x1={sxA(L.mu)} x2={sxA(L.mu)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.4} />
              <SvgText x={sxA(L.mu) + 5} y={mA.t + 12} color="var(--ink)">
                μ
              </SvgText>
              {theta > 0.12 && (
                <SvgText x={sxA(cut) - 5} y={mA.t + 26} anchor="end" color={COL.cheb}>
                  θμ
                </SvgText>
              )}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("$\\Pr(X > \\theta\\E[X])$ frente a la cota de Paley-Zygmund", "$\\Pr(X > \\theta\\E[X])$ versus the Paley–Zygmund bound")} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(0, 1, 4)} xLabel="θ" ariaLabel={tr("Cola exacta y cota de Paley-Zygmund en función de theta", "Exact tail and Paley–Zygmund bound as functions of theta")}>
              <path d={areaPath(TH, pzGrid, 0, sxB, syB)} fill={COL.chernoff} opacity={0.1} />
              <path d={linePath(TH, truthGrid, sxB, syB)} fill="none" stroke={COL.exact} strokeWidth={2.4} strokeLinejoin="round" />
              <path d={linePath(TH, pzGrid, sxB, syB)} fill="none" stroke={COL.chernoff} strokeWidth={2.6} strokeLinejoin="round" />
              <line x1={sxB(theta)} x2={sxB(theta)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.2} strokeOpacity={0.55} />
              <circle cx={sxB(theta)} cy={syB(truthNow)} r={4.5} fill={COL.exact} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxB(theta)} cy={syB(pzNow)} r={4.5} fill={COL.chernoff} stroke="var(--viz-surface)" strokeWidth={1.5} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$\\Pr(X > \\theta\\E[X])$', color: COL.exact, kind: 'line' },
                { label: '$(1-\\theta)^2\\E[X]^2/\\E[X^2]$', color: COL.chernoff, kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
