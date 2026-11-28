import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Slider, Segmented, Toggle, Readout, Callout, Legend, RichText, ControlGroup, type Vec2 } from '@/widgets/kit';
import { PlotText, PlotRect, AxisTicks, simpson, num, linspace, useNarrow, clamp } from './lib';

/*
  Interactivo 3 de m04-l13: la forma de la cumulante.
  Pregunta: ¿qué dicen ψ(λ) = log E[e^{λX}] y sus derivadas de la ley de X?
  Se dibuja ψ con la tangente en λ0 (su pendiente es la media de la ley inclinada, ψ'(λ0)), la parábola osculatriz (su curvatura
  es la varianza de la ley inclinada, ψ''(λ0)) y la tangente en 0 (pendiente E[X]). A la derecha, la densidad original y la
  inclinada exponencialmente p_λ(x) = p(x) e^{λx − ψ(λ)}. El corte de la tangente con λ = 0 es −I, con I = λ0 ψ'(λ0) − ψ(λ0)
  el exponente de Cramér-Chernoff de la cola que empieza en la media inclinada. Exponencial: asíntota en la tasa. Pareto y
  log-normal: ψ = +∞ para todo λ > 0, y la inclinación solo es posible hacia la izquierda.
*/

type DistId = 'normal' | 'exp' | 'poisson' | 'uniforme' | 'pareto' | 'lognormal';

interface Dist {
  plain: string;
  lamView: [number, number];
  yView: [number, number];
  /** extremo superior del dominio de ψ (el dominio es (−∞, hi) o (−∞, hi]) */
  hi: number;
  /** rango del deslizador de λ0 */
  slider: [number, number];
  lam0: number;
  psi: (l: number) => number;
  d1: (l: number) => number;
  d2: (l: number) => number;
  pdf: (x: number) => number;
  xView: [number, number];
  discrete?: boolean;
  mean: number;
  variance: number;
  kappas: string;
  note: string;
}

/* Momentos exponenciales numéricos M_k(λ) = E[X^k e^{λX}] para Pareto(3) y log-normal(0, 1) (λ ≤ 0) */
const paretoM = (k: number, l: number) =>
  simpson((u) => (u < 1e-12 ? (l === 0 && k === 2 ? 3 : 0) : 3 * u ** (2 - k) * Math.exp(l / u)), 0, 1, 1200);
const SQ2PI = Math.sqrt(2 * Math.PI);
const lognM = (k: number, l: number) => simpson((z) => Math.exp(k * z + l * Math.exp(z) - z * z / 2) / SQ2PI, -9, 9, 1400);

const moments3 = (M: (k: number, l: number) => number) => (l: number) => {
  const m0 = M(0, l);
  const m1 = M(1, l);
  const m2 = M(2, l);
  return { psi: Math.log(m0), mean: m1 / m0, variance: m2 / m0 - (m1 / m0) ** 2 };
};
const paretoT = moments3(paretoM);
const lognT = moments3(lognM);

const sinhc = (l: number) => (Math.abs(l) < 1e-3 ? 1 + (l * l) / 6 : Math.sinh(l) / l);

const POISSON_PMF = (() => {
  const out: number[] = [];
  let a = Math.exp(-2);
  for (let k = 0; k <= 16; k++) {
    out.push(a);
    a = (a * 2) / (k + 1);
  }
  return out;
})();

const E1 = Math.E;
const DISTS: Record<DistId, Dist> = {
  normal: {
    plain: 'Normal',
    lamView: [-3, 3], yView: [-2.5, 7.5], hi: Infinity, slider: [-2.5, 2.5], lam0: 0.8,
    psi: (l) => l + (l * l) / 2, d1: (l) => 1 + l, d2: () => 1,
    pdf: (x) => Math.exp(-((x - 1) ** 2) / 2) / SQ2PI, xView: [-4, 6],
    mean: 1, variance: 1, kappas: '1, 1, 0, 0',
    note: 'Con $X \\sim \\Normal(1, 1)$, $\\psi$ es una parábola: $\\kappa_3 = \\kappa_4 = \\cdots = 0$. Inclinar una normal solo la desplaza, $\\psi\'(\\lambda) = 1 + \\lambda$, y deja la varianza en $1$.',
  },
  exp: {
    plain: 'Exponencial',
    lamView: [-3, 1.3], yView: [-2, 4.5], hi: 1, slider: [-2.5, 0.92], lam0: 0.5,
    psi: (l) => -Math.log(1 - l), d1: (l) => 1 / (1 - l), d2: (l) => 1 / (1 - l) ** 2,
    pdf: (x) => (x >= 0 ? Math.exp(-x) : 0), xView: [0, 9],
    mean: 1, variance: 1, kappas: '1, 1, 2, 6',
    note: 'Para $X \\sim \\operatorname{Exp}(1)$, $\\psi(\\lambda) = -\\log(1 - \\lambda)$ tiene una asíntota vertical en la tasa, $\\lambda = 1$: $M(\\lambda) = \\infty$ si $\\lambda \\ge 1$. La inclinación es otra exponencial, de tasa $1 - \\lambda$.',
  },
  poisson: {
    plain: 'Poisson',
    lamView: [-3, 1.6], yView: [-2.4, 8], hi: Infinity, slider: [-2.5, 1.4], lam0: 0.7,
    psi: (l) => 2 * (Math.exp(l) - 1), d1: (l) => 2 * Math.exp(l), d2: (l) => 2 * Math.exp(l),
    pdf: (k) => POISSON_PMF[Math.round(k)] ?? 0, xView: [-0.8, 14.8], discrete: true,
    mean: 2, variance: 2, kappas: '2, 2, 2, 2',
    note: 'Para $\\operatorname{Poisson}(2)$, $\\psi(\\lambda) = 2(e^\\lambda - 1)$ y todos los cumulantes valen $2$. Inclinar una Poisson$(2)$ da una Poisson$(2e^\\lambda)$.',
  },
  uniforme: {
    plain: 'Uniforme',
    lamView: [-4, 4], yView: [-0.5, 3.5], hi: Infinity, slider: [-3.8, 3.8], lam0: 1.5,
    psi: (l) => Math.log(sinhc(l)),
    d1: (l) => (Math.abs(l) < 1e-3 ? l / 3 : 1 / Math.tanh(l) - 1 / l),
    d2: (l) => (Math.abs(l) < 1e-3 ? 1 / 3 - (l * l) / 15 : 1 / (l * l) - 1 / Math.sinh(l) ** 2),
    pdf: (x) => (Math.abs(x) <= 1 ? 0.5 : 0), xView: [-1.4, 1.4],
    mean: 0, variance: 1 / 3, kappas: '0, 1/3, 0, −2/15',
    note: 'La uniforme en $(-1, 1)$ tiene soporte acotado: $\\psi$ existe en todo $\\mathbb{R}$ y crece con pendiente asintótica $1$, el extremo del soporte. La media inclinada $\\psi\'(\\lambda)$ se acerca a $\\pm 1$ sin alcanzarlo.',
  },
  pareto: {
    plain: 'Pareto',
    lamView: [-3, 1.2], yView: [-4.5, 1.5], hi: 0, slider: [-2.8, -0.03], lam0: -0.6,
    psi: (l) => paretoT(l).psi, d1: (l) => paretoT(l).mean, d2: (l) => paretoT(l).variance,
    pdf: (x) => (x >= 1 ? 3 * x ** -4 : 0), xView: [0.8, 7],
    mean: 1.5, variance: 0.75, kappas: '1.5, 0.75, ∞, ∞',
    note: 'Con cola polinómica, $\\Pr(X > x) = x^{-3}$, $M(\\lambda) = \\infty$ para todo $\\lambda > 0$: $\\psi$ solo existe a la izquierda y la región $\\lambda > 0$ es un muro. Solo puedes inclinar la ley hacia el origen.',
  },
  lognormal: {
    plain: 'Log-normal',
    lamView: [-3, 1.2], yView: [-3, 1.5], hi: 0, slider: [-2.8, -0.03], lam0: -0.5,
    psi: (l) => lognT(l).psi, d1: (l) => lognT(l).mean, d2: (l) => lognT(l).variance,
    pdf: (x) => (x > 0 ? Math.exp(-(Math.log(x) ** 2) / 2) / (x * SQ2PI) : 0), xView: [0, 7],
    mean: Math.exp(0.5), variance: Math.E * (Math.E - 1), kappas: `${num(Math.exp(0.5), 2)}, ${num(Math.E * (Math.E - 1), 2)}, ${num(Math.exp(4.5) - 3 * Math.exp(2.5) + 2 * Math.exp(1.5), 0)}, ${num(Math.exp(8) - 4 * Math.exp(5) - 3 * Math.exp(4) + 12 * Math.exp(3) - 6 * Math.exp(2), 0)}`,
    note: 'La log-normal tiene todos los momentos finitos y, aun así, $M(\\lambda) = \\infty$ para todo $\\lambda > 0$: los momentos $e^{k^2/2}$ crecen tan deprisa que la serie $\\sum_k \\E[X^k]\\lambda^k/k!$ diverge para todo $\\lambda > 0$. Es el caso extremo de la última sección de esta lección.',
  },
};

const COL_PSI = 'var(--viz-1)';
const COL_TILT = 'var(--viz-5)';

export default function CumulantShape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const notesEn: Record<string, string> = {"Con $X \\sim \\Normal(1, 1)$, $\\psi$ es una parábola: $\\kappa_3 = \\kappa_4 = \\cdots = 0$. Inclinar una normal solo la desplaza, $\\psi'(\\lambda) = 1 + \\lambda$, y deja la varianza en $1$.":"For $X \\sim \\Normal(1, 1)$, $\\psi$ is a parabola: $\\kappa_3 = \\kappa_4 = \\cdots = 0$. Tilting a normal only shifts it, $\\psi'(\\lambda) = 1 + \\lambda$, leaving variance $1$.","Para $X \\sim \\operatorname{Exp}(1)$, $\\psi(\\lambda) = -\\log(1 - \\lambda)$ tiene una asíntota vertical en la tasa, $\\lambda = 1$: $M(\\lambda) = \\infty$ si $\\lambda \\ge 1$. La inclinación es otra exponencial, de tasa $1 - \\lambda$.":"For $X \\sim \\operatorname{Exp}(1)$, $\\psi(\\lambda) = -\\log(1 - \\lambda)$ has a vertical asymptote at rate $\\lambda = 1$: $M(\\lambda) = \\infty$ for $\\lambda \\ge 1$. The tilted law is another exponential, with rate $1 - \\lambda$.","Para $\\operatorname{Poisson}(2)$, $\\psi(\\lambda) = 2(e^\\lambda - 1)$ y todos los cumulantes valen $2$. Inclinar una Poisson$(2)$ da una Poisson$(2e^\\lambda)$.":"For $\\operatorname{Poisson}(2)$, $\\psi(\\lambda) = 2(e^\\lambda - 1)$ and all cumulants equal $2$. Tilting Poisson$(2)$ gives Poisson$(2e^\\lambda)$.","La uniforme en $(-1, 1)$ tiene soporte acotado: $\\psi$ existe en todo $\\mathbb{R}$ y crece con pendiente asintótica $1$, el extremo del soporte. La media inclinada $\\psi'(\\lambda)$ se acerca a $\\pm 1$ sin alcanzarlo.":"The uniform on $(-1, 1)$ has bounded support: $\\psi$ exists on all $\\mathbb{R}$ and grows with asymptotic slope $1$, the support endpoint. Tilted mean $\\psi'(\\lambda)$ approaches $\\pm 1$ without reaching it.","Con cola polinómica, $\\Pr(X > x) = x^{-3}$, $M(\\lambda) = \\infty$ para todo $\\lambda > 0$: $\\psi$ solo existe a la izquierda y la región $\\lambda > 0$ es un muro. Solo puedes inclinar la ley hacia el origen.":"With polynomial tail $\\Pr(X > x) = x^{-3}$, $M(\\lambda) = \\infty$ for every $\\lambda > 0$: $\\psi$ exists only to the left and $\\lambda > 0$ is a wall. You can tilt the law only toward the origin.","La log-normal tiene todos los momentos finitos y, aun así, $M(\\lambda) = \\infty$ para todo $\\lambda > 0$: los momentos $e^{k^2/2}$ crecen tan deprisa que la serie $\\sum_k \\E[X^k]\\lambda^k/k!$ diverge para todo $\\lambda > 0$. Es el caso extremo de la última sección de esta lección.":"The log-normal has all finite moments yet $M(\\lambda) = \\infty$ for every $\\lambda > 0$: moments $e^{k^2/2}$ grow so fast that $\\sum_k \\E[X^k]\\lambda^k/k!$ diverges for every $\\lambda > 0$. This is the extreme case in the last section."};
  const labelsEn: Record<string, string> = {"Exponencial":"Exponential","Uniforme":"Uniform"};
  const [id, setId] = useState<DistId>('exp');
  const [lam0, setLam0] = useState(DISTS.exp.lam0);
  const [showCurv, setShowCurv] = useState(true);
  const narrow = useNarrow();
  const d = DISTS[id];

  const change = (v: DistId) => {
    setId(v);
    setLam0(DISTS[v].lam0);
  };
  const l0 = clamp(lam0, d.slider[0], d.slider[1]);

  const curve = useMemo(() => {
    const hiEnd = Math.min(d.lamView[1], d.hi === Infinity ? Infinity : d.hi - (d.hi === 0 ? 0 : 0.004));
    const n = id === 'pareto' || id === 'lognormal' ? 90 : 240;
    return linspace(d.lamView[0], hiEnd, n).map((l) => [l, d.psi(l)] as Vec2);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const psi0 = d.psi(l0);
  const m1 = d.d1(l0);
  const v1 = d.d2(l0);
  const I = l0 * m1 - psi0;

  // densidades original e inclinada
  const xs = useMemo(() => (d.discrete ? Array.from({ length: 17 }, (_, k) => k) : linspace(d.xView[0], d.xView[1], 260)), [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const orig = xs.map((x) => d.pdf(x));
  const tilt = xs.map((x, i) => orig[i] * Math.exp(l0 * x - psi0));
  const yMax = 1.12 * Math.max(...orig, ...tilt.map((v) => (Number.isFinite(v) ? v : 0)), 1e-9);
  const tiltTail = l0 >= 0 ? tr("cola derecha $\\Pr(X \\ge a)$", "right tail $\\Pr(X \\ge a)$") : tr("cola izquierda $\\Pr(X \\le a)$", "left tail $\\Pr(X \\le a)$");

  const lamLo = d.lamView[0];
  const lamHi = d.lamView[1];
  const tangent: Vec2[] = [
    [lamLo, psi0 + m1 * (lamLo - l0)],
    [Math.min(lamHi, d.hi === Infinity ? lamHi : d.hi + 0.3), psi0 + m1 * (Math.min(lamHi, d.hi === Infinity ? lamHi : d.hi + 0.3) - l0)],
  ];
  const parab = useMemo(() => {
    const a = Math.max(lamLo, l0 - 1.4);
    const b = Math.min(d.hi === Infinity ? lamHi : Math.min(lamHi, d.hi - (d.hi === 0 ? 0 : 0.004)), l0 + 1.4);
    return linspace(a, b, 60).map((l) => [l, psi0 + m1 * (l - l0) + (v1 * (l - l0) ** 2) / 2] as Vec2);
  }, [l0, id]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => {
    change('exp');
    setShowCurv(true);
  };

  const wall = d.hi !== Infinity;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Elige una ley y mueve $\\lambda_0$ (con el deslizador o pulsando en la gráfica de $\\psi$). A la derecha ves cómo la inclinación exponencial mueve la masa.", "Choose a law and move $\\lambda_0$ (using the slider or by clicking the $\\psi$ graph). On the right, exponential tilting moves the mass.")}
      controls={
        <>
          <Segmented<DistId>
            label={tr("Ley de $X$", "Law of $X$")}
            value={id}
            onChange={change}
            options={(Object.keys(DISTS) as DistId[]).map((k) => ({ value: k, label: tr(DISTS[k].plain, labelsEn[DISTS[k].plain] ?? DISTS[k].plain) }))}
          />
          <Slider label={tr("Punto de inclinación $\\lambda_0$", "Tilt point $\\lambda_0$")} value={l0} min={d.slider[0]} max={d.slider[1]} step={0.01} onChange={setLam0} format={(v) => num(v, 2)} color={COL_TILT} />
          <ControlGroup>
            <Toggle label={tr("Parábola de curvatura $\\psi''(\\lambda_0)$", "Curvature parabola $\\psi''(\\lambda_0)$")} checked={showCurv} onChange={setShowCurv} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$\psi(\lambda_0)$" value={num(psi0, 3)} />
          <Readout label={tr("$\\psi'(\\lambda_0)$, media inclinada", "$\\psi'(\\lambda_0)$, tilted mean")} value={num(m1, 3)} color={COL_TILT} emphasis />
          <Readout label={tr("$\\psi''(\\lambda_0)$, varianza inclinada", "$\\psi''(\\lambda_0)$, tilted variance")} value={num(v1, 3)} color={COL_TILT} />
          <Readout label="$\psi'(0) = \E[X]$, $\psi''(0) = \Var(X)$" value={`${num(d.mean, 3)}, ${num(d.variance, 3)}`} />
          <Readout label="$\kappa_1, \dots, \kappa_4$" value={d.kappas} />
          <Readout label="$I = \lambda_0\psi'(\lambda_0) - \psi(\lambda_0)$" value={num(I, 3)} />
          <Callout tone="info">
            <RichText text={tr(d.note, notesEn[d.note] ?? d.note)} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 }}>
            <RichText text={tr("Cumulante $\\psi(\\lambda) = \\log \\E[e^{\\lambda X}]$", "Cumulant function $\\psi(\\lambda) = \\log \\E[e^{\\lambda X}]$")} />
          </div>
          <Plot
            x={d.lamView}
            y={d.yView}
            equal={false}
            height={narrow ? 270 : 320}
            grid="major"
            xLabel="λ"
            margin={{ bottom: 18, left: 20 }}
            onClick={(p) => setLam0(clamp(Math.round(p[0] * 100) / 100, d.slider[0], d.slider[1]))}
            ariaLabel={tr("Función generadora de cumulantes con su tangente y su parábola de curvatura", "Cumulant generating function with its tangent and curvature parabola")}
          >
            {wall && d.hi > 0 && <Segment from={[d.hi, d.yView[0]]} to={[d.hi, d.yView[1]]} color="var(--viz-8)" width={1.6} dashed />}
            {wall && d.hi === 0 && <PlotRect x0={0} x1={d.lamView[1]} y0={d.yView[0]} y1={d.yView[1]} fill="var(--viz-8)" opacity={0.1} />}
            {wall && d.hi > 0 && <PlotRect x0={d.hi} x1={d.lamView[1]} y0={d.yView[0]} y1={d.yView[1]} fill="var(--viz-8)" opacity={0.1} />}
            {wall && (
              <PlotText at={[d.hi === 0 ? (d.hi + d.lamView[1]) / 2 : d.hi, d.yView[1] - 0.35 * (d.yView[1] - d.yView[0]) * 0.18]} anchor={d.hi === 0 ? 'middle' : 'end'} offset={[d.hi === 0 ? 0 : -6, 0]} style={{ fontSize: 11, fill: 'var(--viz-8)' }}>
                ψ = +∞
              </PlotText>
            )}
            <Segment from={[lamLo, d.mean * lamLo]} to={[lamHi, d.mean * lamHi]} color="var(--ink-3)" width={1.2} dashed opacity={0.8} />
            <Curve points={tangent} color="var(--ink-2)" width={1.4} dashed />
            {showCurv && <Curve points={parab} color={COL_TILT} width={1.6} dashed opacity={0.9} />}
            <Curve points={curve} color={COL_PSI} width={2.8} />
            <PointMark at={[0, -I]} color="var(--ink-2)" r={4} />
            <PlotText at={[0, -I]} anchor="start" offset={[8, 12]} style={{ fontSize: 11 }}>
              −I
            </PlotText>
            <PointMark at={[l0, psi0]} color={COL_TILT} r={7} />
          </Plot>
          <Legend
            items={[
              { label: '$\\psi(\\lambda)$', color: COL_PSI, kind: 'line' },
              { label: tr("tangente en $\\lambda_0$", "tangent at $\\lambda_0$"), color: 'var(--ink-2)', kind: 'dash' },
              { label: tr("tangente en $0$, pendiente $\\E[X]$", "tangent at $0$, slope $\\E[X]$"), color: 'var(--ink-3)', kind: 'dash' },
              { label: tr("parábola de curvatura", "curvature parabola"), color: COL_TILT, kind: 'dash' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 }}>
            <RichText text={tr("Ley original y ley inclinada $p_{\\lambda_0}(x) = p(x)\\,e^{\\lambda_0 x - \\psi(\\lambda_0)}$", "Original and tilted laws $p_{\\lambda_0}(x) = p(x)\\,e^{\\lambda_0 x - \\psi(\\lambda_0)}$")} />
          </div>
          <Plot x={d.xView} y={[-0.06 * yMax, yMax]} equal={false} height={narrow ? 230 : 270} grid={false} axes={false} margin={{ bottom: 26, right: 14, left: 12 }} ariaLabel={tr("Densidad original e inclinada exponencialmente", "Original and exponentially tilted density")}>
            <Segment from={[d.xView[0], 0]} to={[d.xView[1], 0]} color="var(--ink-3)" width={1} />
            {d.discrete
              ? xs.map((k, i) => (
                  <g key={k}>
                    <PlotRect x0={k - 0.4} x1={k - 0.02} y0={0} y1={orig[i]} fill={COL_PSI} opacity={0.7} />
                    <PlotRect x0={k + 0.02} x1={k + 0.4} y0={0} y1={tilt[i]} fill={COL_TILT} opacity={0.75} />
                  </g>
                ))
              : (
                <>
                  <Curve points={[[xs[0], 0] as Vec2, ...xs.map((x, i) => [x, orig[i]] as Vec2), [xs[xs.length - 1], 0] as Vec2]} color={COL_PSI} width={2} closed fill="color-mix(in srgb, var(--viz-1) 16%, transparent)" />
                  <Curve points={[[xs[0], 0] as Vec2, ...xs.map((x, i) => [x, Number.isFinite(tilt[i]) ? tilt[i] : 0] as Vec2), [xs[xs.length - 1], 0] as Vec2]} color={COL_TILT} width={2.2} closed fill="color-mix(in srgb, var(--viz-5) 16%, transparent)" />
                </>
              )}
            <Segment from={[d.mean, 0]} to={[d.mean, yMax * 0.93]} color={COL_PSI} width={1.6} dashed />
            <Segment from={[m1, 0]} to={[m1, yMax * 0.86]} color={COL_TILT} width={1.8} dashed />
            <AxisTicks xs={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14].filter((v) => v >= d.xView[0] && v <= d.xView[1]).map((v) => [v, String(v)] as [number, string])} />
          </Plot>
          <Legend
            items={[
              { label: tr("$p(x)$ y su media $\\E[X]$", "$p(x)$ and its mean $\\E[X]$"), color: COL_PSI, kind: 'area' },
              { label: `$p_{\\lambda_0}(x)$ y su media $\\psi'(\\lambda_0)$`, color: COL_TILT, kind: 'area' },
            ]}
          />
          <div style={{ font: '500 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0.1rem 0' }}>
            <RichText text={(locale === 'en' ? `With $a = \\psi'(\\lambda_0) = ${num(m1, 2)}$, the Chernoff bound on the ${tiltTail} is $e^{-I} = ${num(Math.exp(-I), 3)}$. On the graph of $\\psi$, the tangent intersects the axis $\\lambda = 0$ at $-I = ${num(-I, 2)}$.` : `Con $a = \\psi'(\\lambda_0) = ${num(m1, 2)}$, la cota de Chernoff de la ${tiltTail} es $e^{-I} = ${num(Math.exp(-I), 3)}$. En la gráfica de $\\psi$, la tangente corta el eje $\\lambda = 0$ en $-I = ${num(-I, 2)}$.`)} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
