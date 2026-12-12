import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, Segment, PointMark, Slider, Button, Readout, Legend, RichText, Callout, rng, ROLE, type Vec2 } from '@/widgets/kit';
import { PlotText, panelTitle, twoCols, useNarrow, fx, phi, Phi, sigmoid, dsigmoid } from './lib';

/*
  Interactivo 4 de m04-l05: cuándo ∇𝔼 ≠ 𝔼∇.
  X ~ N(0, 1) y f(x, θ) = 1{x < θ} (un salto) o su versión suavizada f_s = σ((θ − x)/s) con temperatura s.
  𝔼 f(X, θ) = Φ(θ) y su derivada es la densidad φ(θ). El estimador pathwise promedia ∂θ f(X, θ), que con el salto
  es 0 casi seguro: sesgo total. Con s > 0 el intercambio es válido (f es lipschitziana en θ), pero la varianza del
  estimador pathwise crece como φ(θ)/(6s). El estimador de la log-derivada (desplazar θ equivale a desplazar X)
  acierta en ambos casos con una varianza que no depende de s.
*/

const SVALS = [0, 0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.75, 1];
const N = 3000;
const XG = Array.from({ length: 3201 }, (_, i) => -8 + (16 * i) / 3200);
const DX = 16 / 3200;

const fS = (x: number, th: number, s: number) => (s === 0 ? (x < th ? 1 : 0) : sigmoid((th - x) / s));
/** Derivada verdadera de θ ↦ 𝔼 f_s(X, θ): para s > 0, ∫ φ(x) σ'((θ − x)/s)/s dx (cuadratura); para s = 0, φ(θ). */
const trueGrad = (th: number, s: number) => (s === 0 ? phi(th) : XG.reduce((a, x) => a + phi(x) * (dsigmoid((th - x) / s) / s) * DX, 0));
const Gfun = (th: number, s: number) => (s === 0 ? Phi(th) : XG.reduce((a, x) => a + phi(x) * sigmoid((th - x) / s) * DX, 0));

export default function GradientOfExpectation({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [th, setTh] = useState(0.6);
  const [si, setSi] = useState(0);
  const [seed, setSeed] = useState(7);
  const narrow = useNarrow();
  const s = SVALS[si];

  const z = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: N }, () => r.normal());
  }, [seed]);

  const est = useMemo(() => {
    const path = z.map((x) => (s === 0 ? 0 : dsigmoid((th - x) / s) / s));
    const score = z.map((x) => -x * fS(x, th, s));
    const stat = (a: number[]) => {
      const m = a.reduce((p, q) => p + q, 0) / a.length;
      const v = a.reduce((p, q) => p + (q - m) ** 2, 0) / (a.length - 1);
      return { m, v, se: Math.sqrt(v / a.length) };
    };
    return { path: stat(path), score: stat(score) };
  }, [z, th, s]);

  const truth = useMemo(() => trueGrad(th, s), [th, s]);
  const Gcurve = useMemo<Vec2[]>(() => Array.from({ length: 121 }, (_, i) => -3 + (6 * i) / 120).map((t) => [t, Gfun(t, s)] as Vec2), [s]);
  const Gth = s === 0 ? Phi(th) : Gfun(th, s);
  const dens = useMemo<Vec2[]>(() => Array.from({ length: 161 }, (_, i) => -4 + (8 * i) / 160).map((x) => [x, phi(x)] as Vec2), []);
  const fcurve = useMemo<Vec2[]>(() => (s === 0 ? [[-4, 1], [th, 1], [th, 0], [4, 0]] : Array.from({ length: 241 }, (_, i) => -4 + (8 * i) / 240).map((x) => [x, fS(x, th, s)] as Vec2)), [th, s]);
  const tl = 1.1;
  const margin = { left: 38, right: 12, top: 10, bottom: 28 };
  const H = narrow ? 240 : 280;
  const predVar = s > 0 ? phi(th) / (6 * s) : Infinity;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setTh(0.6);
        setSi(0);
        setSeed(7);
      }}
      hint={en ? "With the jump ($s = 0$), compare the true slope with the pathwise estimator. Then raise temperature $s$: when do they agree? What happens to pathwise variance as $s \\to 0$?" : "Con el salto ($s = 0$) compara la pendiente verdadera con la del estimador pathwise. Después sube la temperatura $s$: ¿cuándo coinciden? ¿Qué le pasa a la varianza del pathwise cuando $s \\to 0$?"}
      controls={
        <>
          <Slider label={en ? "Threshold $\\theta$" : "Umbral $\\theta$"} value={th} min={-2.5} max={2.5} step={0.05} onChange={setTh} />
          <Slider label={en ? "Temperature $s$" : "Temperatura $s$"} value={si} min={0} max={SVALS.length - 1} step={1} onChange={setSi} format={(v) => (SVALS[v] === 0 ? (en ? "0 (jump)" : '0 (salto)') : String(SVALS[v]))} color="var(--viz-3)" />
          <Button onClick={() => setSeed((v) => v + 1)}>{en ? "New samples" : "Nuevas muestras"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? String.raw`Truth: $\frac{\dd}{\dd\theta}\E[f(X, \theta)]$` : String.raw`Verdad: $\frac{\dd}{\dd\theta}\E[f(X, \theta)]$`} value={fx(truth, 4)} color="var(--ink-2)" emphasis />
          <Readout label={en ? String.raw`Pathwise: mean of $\partial_\theta f$ (± error)` : String.raw`Pathwise: media de $\partial_\theta f$ (± error)`} value={`${fx(est.path.m, 4)} ± ${fx(est.path.se, 4)}`} color="var(--viz-8)" />
          <Readout label={en ? "Log derivative (± error)" : "Log-derivada (± error)"} value={`${fx(est.score.m, 4)} ± ${fx(est.score.se, 4)}`} color="var(--viz-3)" />
          <Readout label={en ? "Variance per sample: pathwise" : "Varianza por muestra: pathwise"} value={fx(est.path.v, 3)} color="var(--viz-8)" />
          <Readout label={en ? "Variance per sample: log derivative" : "Varianza por muestra: log-derivada"} value={fx(est.score.v, 3)} color="var(--viz-3)" />
          <Readout label={en ? String.raw`Prediction $\varphi(\theta)/(6s)$` : String.raw`Predicción $\varphi(\theta)/(6s)$`} value={s > 0 ? fx(predVar, 3) : '∞'} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "The function $f(x, \\theta)$ (red) and the density of $X \\sim \\Normal(0, 1)$ (blue)" : "La función $f(x, \\theta)$ (rojo) y la densidad de $X \\sim \\Normal(0, 1)$ (azul)"} />
          </div>
          <Plot x={[-4, 4]} y={[-0.05, 1.15]} equal={false} height={H} grid="major" xStep={1} yStep={0.25} margin={margin} xLabel="x" ariaLabel={en ? "Function f and density of X" : "La función f y la densidad de X"}>
            <Polygon points={[[-4, 0], ...dens, [4, 0]] as Vec2[]} fill="var(--viz-1)" fillOpacity={0.2} stroke="var(--viz-1)" width={1.5} />
            <Curve points={fcurve} color="var(--viz-8)" width={2.75} />
            <Segment from={[th, -0.05]} to={[th, 1.15]} color="var(--ink-3)" width={1} dashed />
            <PlotText at={[th, 1.09]} offset={[8, 0]} anchor="start" style={{ fontSize: 11 }}>θ</PlotText>
            {z.slice(0, 70).map((x, i) => (Math.abs(x) < 4 ? <Segment key={i} from={[x, -0.05]} to={[x, -0.012]} color="var(--viz-1)" width={1} opacity={0.55} /> : null))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? String.raw`The function $\theta \mapsto \E[f(X, \theta)]$ and three slopes at the current $\theta$` : String.raw`La función $\theta \mapsto \E[f(X, \theta)]$ y tres pendientes en el $\theta$ actual`} />
          </div>
          <Plot x={[-3, 3]} y={[-0.05, 1.05]} equal={false} height={H} grid="major" xStep={1} yStep={0.25} margin={margin} xLabel="θ" ariaLabel={en ? "Expectation as a function of the threshold and its tangents" : "La esperanza como función del umbral y sus tangentes"}>
            <Curve points={Gcurve} color="var(--ink)" width={2.5} />
            <Segment from={[th - tl, Gth - tl * truth]} to={[th + tl, Gth + tl * truth]} color={ROLE.truth} width={4} opacity={0.9} />
            <Segment from={[th - tl, Gth - tl * est.score.m]} to={[th + tl, Gth + tl * est.score.m]} color="var(--viz-3)" width={2} dashed />
            <Segment from={[th - tl, Gth - tl * est.path.m]} to={[th + tl, Gth + tl * est.path.m]} color="var(--viz-8)" width={2.5} />
            <PointMark at={[th, Gth]} color="var(--ink)" r={5.5} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Callout tone={s === 0 ? 'warn' : 'good'}>
          {s === 0
            ? (en ? "With the jump, ∂θ f is 0 for every x ≠ θ: the pathwise mean is 0 and the true slope is φ(θ). The derivative cannot move inside the expectation because a positive-probability band changes for each nonzero increment, even as the band shrinks." : 'Con el salto, ∂θ f vale 0 en todo x ≠ θ: la media pathwise es 0 y la pendiente verdadera es φ(θ). La derivada no cabe dentro de la esperanza porque para cada incremento no nulo cambia una banda de probabilidad positiva, aunque su anchura tienda a cero.')
            : en ? `With s = ${s}, f is Lipschitz in θ with constant 1/(4s) = ${fx(1 / (4 * s), 2)}: an integrable dominating function exists and the exchange is valid. The price is pathwise estimator variance, which increases as s falls.` : `Con s = ${s}, f es lipschitziana en θ con constante 1/(4s) = ${fx(1 / (4 * s), 2)}: hay dominante integrable y el intercambio es válido. El precio es la varianza del estimador pathwise, que crece cuando s baja.`}
        </Callout>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "true slope" : 'pendiente verdadera'), color: ROLE.truth, kind: 'line' },
            { label: (en ? "pathwise slope" : 'pendiente pathwise'), color: 'var(--viz-8)', kind: 'line' },
            { label: (en ? "log-derivative slope" : 'pendiente log-derivada'), color: 'var(--viz-3)', kind: 'dash' },
            { label: (en ? "density of $X$ and samples" : 'densidad de $X$ y muestras'), color: 'var(--viz-1)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
