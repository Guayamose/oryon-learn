import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Segment,
  Slider,
  Button,
  Toggle,
  Readout,
  Callout,
  RichText,
  LineChart,
  Legend,
  useNarrow,
  rng,
  type Vec2,
} from '@/widgets/kit';
import { ClientOnly, PlotText, lnFact, log2, num, sci } from './lib';

/*
  Interactivo 3 de m07-l16: la KL como velocidad de decisión (lema de Chernoff-Stein).
  Pregunta: con el error de tipo I fijado en ε, ¿a qué velocidad puede bajar el error de tipo II?
  Hipótesis H₀: Xᵢ ~ Bern(p₀) frente a H₁: Xᵢ ~ Bern(p₁). Arriba, la log-razón de verosimilitudes media
  (1/k) Σ log₂ P₀(Xᵢ)/P₁(Xᵢ) de varias secuencias simuladas bajo cada hipótesis: se van a D(P₀‖P₁) y a −D(P₁‖P₀).
  Abajo, (1/n) log₂ βₙ del test de Neyman-Pearson aleatorizado de nivel exacto ε, calculado de forma exacta con la
  binomial, frente a −D(P₀‖P₁). Al intercambiar las hipótesis cambia el exponente: la KL no es simétrica.
*/

const NGRID = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400, 500, 600, 800, 1000];
const L = 400;
const PATHS = 8;
const P0D = 0.5;
const P1D = 0.1;
const EPSD = 0.05;

const kl2 = (a: number, b: number) => (a > 0 ? a * log2(a / b) : 0) + (a < 1 ? (1 - a) * log2((1 - a) / (1 - b)) : 0);

function log2Binom(n: number, k: number, p: number): number {
  return (lnFact(n) - lnFact(k) - lnFact(n - k)) / Math.LN2 + k * log2(p) + (n - k) * log2(1 - p);
}

function lse2(a: number[]): number {
  let m = -Infinity;
  for (const x of a) if (x > m) m = x;
  if (!Number.isFinite(m)) return -Infinity;
  let s = 0;
  for (const x of a) s += 2 ** (x - m);
  return m + log2(s);
}

/** log₂ βₙ del test de Neyman-Pearson aleatorizado con αₙ = ε exactamente. */
export function log2BetaNP(p0: number, p1: number, n: number, eps: number): number {
  const l0: number[] = [];
  const l1: number[] = [];
  for (let k = 0; k <= n; k++) {
    // orientamos para que H₀ favorezca los k grandes
    const kk = p0 >= p1 ? k : n - k;
    l0.push(log2Binom(n, kk, p0));
    l1.push(log2Binom(n, kk, p1));
  }
  // se rechaza H₀ con k < c y con probabilidad γ en k = c
  let cum = 0;
  let c = 0;
  while (c <= n && cum + 2 ** l0[c] <= eps) {
    cum += 2 ** l0[c];
    c++;
  }
  if (c > n) return -Infinity;
  const gam = Math.min(1, Math.max(0, (eps - cum) / 2 ** l0[c]));
  const parts: number[] = [];
  if (gam < 1) parts.push(l1[c] + log2(1 - gam));
  for (let k = c + 1; k <= n; k++) parts.push(l1[k]);
  return lse2(parts);
}

function chernoffInfo(p0: number, p1: number): { c: number; lam: number } {
  let best = { c: 0, lam: 0.5 };
  let mn = Infinity;
  for (let i = 0; i <= 400; i++) {
    const l = i / 400;
    const v = log2(p0 ** l * p1 ** (1 - l) + (1 - p0) ** l * (1 - p1) ** (1 - l));
    if (v < mn) {
      mn = v;
      best = { c: -v, lam: l };
    }
  }
  return best;
}

export default function SteinExponent({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p0, setP0] = useState(P0D);
  const [p1, setP1] = useState(P1D);
  const [eps, setEps] = useState(EPSD);
  const [showC, setShowC] = useState(false);
  const narrow = useNarrow();

  const close = Math.abs(p0 - p1) < 0.02;
  const D01 = kl2(p0, p1);
  const D10 = kl2(p1, p0);
  const ch = useMemo(() => chernoffInfo(p0, p1), [p0, p1]);
  const a1 = log2(p0 / p1); // log-razón de un 1
  const a0 = log2((1 - p0) / (1 - p1)); // log-razón de un 0

  const betas = useMemo(() => (close ? [] : NGRID.map((n) => log2BetaNP(p0, p1, n, eps))), [p0, p1, eps, close]);
  const nMin = useMemo(() => {
    if (close) return NaN;
    const target = log2(1e-6);
    let lo = 1;
    let hi = 1;
    while (log2BetaNP(p0, p1, hi, eps) > target && hi < 20000) hi *= 2;
    if (hi >= 20000) return NaN;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (log2BetaNP(p0, p1, mid, eps) <= target) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }, [p0, p1, eps, close]);

  // trayectorias de la log-razón media bajo cada hipótesis (semilla fija)
  const paths = useMemo(() => {
    const r = rng(11).uniform;
    const make = (p: number) =>
      Array.from({ length: PATHS }, () => {
        const pts: Vec2[] = [];
        let s = 0;
        for (let k = 1; k <= L; k++) {
          s += r() < p ? a1 : a0;
          if (k <= 20 || k % 4 === 0) pts.push([k, s / k]);
        }
        return pts;
      });
    return { h0: make(p0), h1: make(p1) };
  }, [p0, p1, a1, a0]);

  const yLo = Math.min(a0, a1);
  const yHi = Math.max(a0, a1);
  const pad = 0.08 * (yHi - yLo || 1);
  const yDom: [number, number] = [Math.max(yLo, -1.8 * D10 - 0.3) - pad, Math.min(yHi, 1.8 * D01 + 0.3) + pad];

  const series = [
    { name: en ? '(1/n) log₂ βₙ, Neyman-Pearson test' : '(1/n) log₂ βₙ, test de Neyman-Pearson', color: 'var(--viz-5)', points: NGRID.map((n, i) => [n, betas[i] / n] as [number, number]) },
    { name: en ? '−D(P₀‖P₁), Stein exponent' : '−D(P₀‖P₁), exponente de Stein', color: 'var(--ink-2)', dashed: true, points: NGRID.map((n) => [n, -D01] as [number, number]) },
    { name: en ? '−D(P₁‖P₀), swapped hypotheses' : '−D(P₁‖P₀), con las hipótesis intercambiadas', color: 'var(--viz-2)', dashed: true, points: NGRID.map((n) => [n, -D10] as [number, number]) },
    ...(showC ? [{ name: en ? '−C(P₀, P₁), Chernoff information' : '−C(P₀, P₁), información de Chernoff', color: 'var(--viz-3)', dashed: true, points: NGRID.map((n) => [n, -ch.c] as [number, number]) }] : []),
  ];

  const reset = () => {
    setP0(P0D);
    setP1(P1D);
    setEps(EPSD);
    setShowC(false);
  };

  const b1000 = betas.length ? betas[betas.length - 1] : NaN;
  const b100 = betas.length ? betas[NGRID.indexOf(100)] : NaN;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Change $p_0$, $p_1$ and $\\varepsilon$; select “Swap hypotheses” and compare the asymptotes. Enable Chernoff information to see the Bayesian exponent." : "Cambia $p_0$, $p_1$ y $\\varepsilon$; pulsa «Intercambiar hipótesis» y compara las dos asíntotas. Activa la información de Chernoff para ver el exponente bayesiano."}
      controls={
        <>
          <Slider label={en ? "$p_0 = P_0(X = 1)$, null hypothesis" : "$p_0 = P_0(X = 1)$, hipótesis nula"} value={p0} min={0.02} max={0.98} step={0.01} onChange={setP0} color="var(--viz-1)" />
          <Slider label={en ? "$p_1 = P_1(X = 1)$, alternative" : "$p_1 = P_1(X = 1)$, alternativa"} value={p1} min={0.02} max={0.98} step={0.01} onChange={setP1} color="var(--viz-2)" />
          <Slider label={en ? "Type I error $\\varepsilon$" : "Error de tipo I $\\varepsilon$"} value={eps} min={0.001} max={0.5} step={0.001} onChange={setEps} format={(v) => v.toFixed(3)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button
              variant="primary"
              onClick={() => {
                setP0(p1);
                setP1(p0);
              }}
            >
              {en ? 'Swap hypotheses' : 'Intercambiar hipótesis'}
            </Button>
            <Toggle label={en ? "Chernoff information" : "Información de Chernoff"} checked={showC} onChange={setShowC} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\KL(P_0\,\|\,P_1)$" value={`${num(D01, 4)} bits`} color="var(--viz-1)" emphasis />
          <Readout label="$\KL(P_1\,\|\,P_0)$" value={`${num(D10, 4)} bits`} color="var(--viz-2)" />
          <Readout label={en ? "Chernoff information $C$" : "Información de Chernoff $C$"} value={`${num(ch.c, 4)} bits (λ* = ${num(ch.lam, 2)})`} />
          <Readout label={en ? "$\\beta_{100}$ and $\\beta_{1000}$" : "$\\beta_{100}$ y $\\beta_{1000}$"} value={close ? (en ? 'n/a' : 'n/d') : `${sci(b100)}  ${en ? 'and' : 'y'}  ${sci(b1000)}`} />
          <Readout label={en ? "$\\tfrac1n\\log_2\\beta_n$ at $n = 1000$" : "$\\tfrac1n\\log_2\\beta_n$ con $n = 1000$"} value={close ? (en ? 'n/a' : 'n/d') : `${num(b1000 / 1000, 4)}  ${en ? 'versus' : 'frente a'}  ${num(-D01, 4)}`} emphasis />
          <Readout label={en ? "Minimum $n$ with $\\beta_n \\le 10^{-6}$" : "$n$ mínimo con $\\beta_n \\le 10^{-6}$"} value={close || !Number.isFinite(nMin) ? (en ? 'n/a' : 'n/d') : `${nMin}  (${en ? 'naive' : 'ingenuo'}: log₂10⁶/D = ${num(log2(1e6) / D01, 1)})`} />
          {close ? (
            <Callout tone="warn">
              <RichText text={en ? "With $p_0 \\approx p_1$ the hypotheses are nearly indistinguishable: $\\KL(P_0\\,\\|\\,P_1) \\approx 0$ and $\\beta_n$ barely falls." : "Con $p_0 \\approx p_1$ las hipótesis son casi indistinguibles: $\\KL(P_0\\,\\|\\,P_1) \\approx 0$ y $\\beta_n$ apenas baja."} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? `The magenta curve approaches $-\\KL(P_0\\,\\|\\,P_1)$ slowly, with an order-$1/\\sqrt{n}$ offset depending on $\\varepsilon$; the asymptote does not. ${Math.abs(D01 - D10) > 0.02 ? 'The asymptotes differ: which hypothesis you protect changes the rate.' : 'The two KLs nearly agree here; try $p_0 = 0.5$ and $p_1 = 0.05$.'}` : `La curva magenta se acerca a $-\\KL(P_0\\,\\|\\,P_1)$ despacio, con un desfase de orden $1/\\sqrt{n}$ que depende de $\\varepsilon$; la asíntota no. ${Math.abs(D01 - D10) > 0.02 ? 'Las dos asíntotas difieren: qué hipótesis proteges cambia la velocidad.' : 'Aquí las dos KL casi coinciden; prueba $p_0 = 0.5$ y $p_1 = 0.05$.'}`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: narrow ? '0.75rem' : '1rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.25rem' }}>
            <RichText text={en ? "Mean log ratio $\\tfrac1k\\sum_{i \\le k}\\log_2\\frac{P_0(X_i)}{P_1(X_i)}$ versus $k$" : "Log-razón media $\\tfrac1k\\sum_{i \\le k}\\log_2\\frac{P_0(X_i)}{P_1(X_i)}$ según $k$"} />
          </div>
          <ClientOnly minHeight={narrow ? 240 : 300}>
            <Plot x={[0, L]} y={yDom} equal={false} height={narrow ? 240 : 300} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 6, bottom: 6 }} ariaLabel={en ? "Mean log-likelihood ratio paths under each hypothesis" : "Trayectorias de la log-razón de verosimilitudes media bajo cada hipótesis"}>
              <Segment from={[0, 0]} to={[L, 0]} color="var(--viz-axis)" width={1} />
              {paths.h1.map((pts, i) => (
                <Curve key={`b${i}`} points={pts} color="var(--viz-2)" width={1.3} opacity={0.55} />
              ))}
              {paths.h0.map((pts, i) => (
                <Curve key={`a${i}`} points={pts} color="var(--viz-1)" width={1.3} opacity={0.55} />
              ))}
              <Segment from={[0, D01]} to={[L, D01]} color="var(--ink)" width={1.6} dashed />
              <Segment from={[0, -D10]} to={[L, -D10]} color="var(--ink)" width={1.6} dashed />
              <PlotText at={[L, D01]} anchor="end" offset={[-4, -11]}>{`D(P₀‖P₁) = ${num(D01, 3)}`}</PlotText>
              <PlotText at={[L, -D10]} anchor="end" offset={[-4, 12]}>{`−D(P₁‖P₀) = ${num(-D10, 3)}`}</PlotText>
              <PlotText at={[0, yDom[0]]} anchor="start" offset={[4, -10]} style={{ fontWeight: 400, fontSize: 11 }}>k = 0</PlotText>
              <PlotText at={[L, yDom[0]]} anchor="end" offset={[-4, -10]} style={{ fontWeight: 400, fontSize: 11 }}>{`k = ${L}`}</PlotText>
            </Plot>
          </ClientOnly>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? 'samples from $H_0$: $X_i \\sim P_0$' : 'muestras de $H_0$: $X_i \\sim P_0$', color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'samples from $H_1$: $X_i \\sim P_1$' : 'muestras de $H_1$: $X_i \\sim P_1$', color: 'var(--viz-2)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.25rem' }}>
            <RichText text={en ? "Exact type II error exponent with $\\alpha_n = \\varepsilon$" : "Exponente del error de tipo II con $\\alpha_n = \\varepsilon$, exacto"} />
          </div>
          <ClientOnly minHeight={300}>
            {close ? (
              <Callout tone="warn">
                <RichText text={en ? "Separate $p_0$ and $p_1$ to see the exponent." : "Separa $p_0$ y $p_1$ para ver el exponente."} />
              </Callout>
            ) : (
              <LineChart
                series={series}
                height={narrow ? 260 : 300}
                x={{ label: 'n', log: true, domain: [1, 1000], format: (v) => String(Math.round(v)) }}
                y={{ label: en ? 'bits per sample' : 'bits por muestra', domain: [Math.min(-D01, -D10, ...betas.map((b, i) => b / NGRID[i]).filter(Number.isFinite)) * 1.15, 0] }}
              />
            )}
          </ClientOnly>
        </div>
      </div>
    </Widget>
  );
}
