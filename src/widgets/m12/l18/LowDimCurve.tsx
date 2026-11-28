import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Segment, PointMark, Label, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, num } from './lib';
import { fitAB } from './umapMath';

/*
  Interactivo «La curva de baja dimensión y sus fuerzas» de m12-l18.
  Pregunta: ¿qué hacen min_dist y spread, y dónde se equilibra un par de puntos?
  Modelo explícito: la curva objetivo ψ(d) = 1 si d ≤ min_dist y exp(−(d − min_dist)/spread) si no; se ajusta
  Φ(d) = 1/(1 + a d^{2b}) por mínimos cuadrados en 300 puntos de [0, 3·spread] (Levenberg-Marquardt, como curve_fit en
  find_ab_params de umap-learn). En el modo «Fuerzas», para un par con peso μ, la pérdida −μ log Φ − (1 − μ) log(1 − Φ)
  produce una atracción μ·2ab d^{2b−1}/(1 + a d^{2b}) y una repulsión (1 − μ)·2b d/((ε + d²)(1 + a d^{2b})) con ε = 0.001;
  se cortan donde Φ(d*) = μ.
*/

type View = 'curve' | 'force';

export default function LowDimCurve({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [md, setMd] = useState(0.1);
  const [spread, setSpread] = useState(1);
  const [view, setView] = useState<View>('curve');
  const [mu, setMu] = useState(0.3);

  const { a, b } = useMemo(() => fitAB(md, spread), [md, spread]);
  const phi = (d: number) => 1 / (1 + a * Math.pow(d, 2 * b));
  const psi = (d: number) => (d <= md ? 1 : Math.exp(-(d - md) / spread));
  const cauchy = (d: number) => 1 / (1 + d * d);
  // equilibrio: Φ(d*) = μ  ⇒  d* = ((1/μ − 1)/a)^{1/(2b)}
  const dStar = Math.pow((1 / mu - 1) / a, 1 / (2 * b));
  const att = (d: number) => (mu * 2 * a * b * Math.pow(d, 2 * b - 1)) / (1 + a * Math.pow(d, 2 * b));
  const rep = (d: number) => ((1 - mu) * 2 * b * d) / ((0.001 + d * d) * (1 + a * Math.pow(d, 2 * b)));
  const xMax = Math.max(3, 3 * spread);
  const fMax = view === 'force' ? Math.min(6, Math.max(att(xMax), rep(0.35), att(1.2)) * 1.15) : 1.1;
  const H = narrow ? 260 : 320;
  const dHalf = Math.pow(1 / a, 1 / (2 * b));

  return (
    <Widget
      onReset={() => {
        setMd(0.1);
        setSpread(1);
        setView('curve');
        setMu(0.3);
      }}
      hint={en ? "Adjust min_dist and see the curve flatten near 0. In “Forces”, change μ and follow the equilibrium point." : "Mueve min_dist y mira cómo se aplana la curva cerca de 0. En «Fuerzas», cambia μ y sigue el punto de equilibrio."}
      controls={
        <>
          <Segmented
            label={en ? "View" : "Vista"}
            value={view}
            options={[
              { value: 'curve', label: (en ? 'Curve' : 'Curva') },
              { value: 'force', label: (en ? 'Pair forces' : 'Fuerzas de un par') },
            ]}
            onChange={setView}
          />
          <Slider label="min_dist" value={md} min={0} max={1} step={0.01} onChange={setMd} format={(v) => num(v, 2)} />
          <Slider label="spread" value={spread} min={0.5} max={3} step={0.05} onChange={setSpread} format={(v) => num(v, 2)} />
          {view === 'force' && <Slider label={en ? "Pair weight $\\mu$" : "Peso $\\mu$ del par"} value={mu} min={0.02} max={0.98} step={0.01} onChange={setMu} format={(v) => num(v, 2)} />}
        </>
      }
      readouts={
        <>
          <Readout label="$a$" value={num(a, 3)} />
          <Readout label="$b$" value={num(b, 3)} />
          <Readout label={en ? "Distance with $\\Phi = 1/2$" : "Distancia con $\\Phi = 1/2$"} value={num(dHalf, 3)} />
          {view === 'force' && <Readout label={en ? "Equilibrium $t^*$ con $\\Phi(t^*) = \\mu$" : "Equilibrio $t^*$ con $\\Phi(t^*) = \\mu$"} value={num(dStar, 3)} emphasis />}
          <Callout tone="info">
            <RichText
              text={
                view === 'curve'
                  ? (en ? 'With min_dist = 0.1 and spread = 1 we obtain $a \\approx 1.577$, $b \\approx 0.895$, umap-learn defaults. With $a = b = 1$ the curve is the t-SNE Cauchy kernel (orange). min_dist does not change the high-dimensional graph: it controls how tightly connected points can pack in the plane.' : 'Con min_dist = 0.1 y spread = 1 sale $a \\approx 1.577$, $b \\approx 0.895$, los valores por defecto de umap-learn. Con $a = b = 1$ la curva es el núcleo de Cauchy de t-SNE (naranja). min_dist no toca el grafo de alta dimensión: solo decide cuánto se pueden apretar en el plano los puntos muy conectados.')
                  : (en ? 'Attraction grows with distance and repulsion explodes near 0 (except for $\\varepsilon$). They cross at $\\Phi(t) = \\mu$: nominal pairwise loss reproduces the weight. Increase μ to 0.9 and then min_dist: equilibrium moves away from 0.' : 'La atracción crece con la distancia y la repulsión estalla cerca de 0 (salvo por $\\varepsilon$). Se cortan justo donde $\\Phi(t) = \\mu$: la pérdida nominal, par a par, pide reproducir el peso. Sube μ a 0.9 y luego sube min_dist: el equilibrio se aleja de 0.')
              }
            />
          </Callout>
        </>
      }
    >
      <Plot x={[0, xMax]} y={[0, fMax]} equal={false} height={H} grid ticks margin={{ left: 40, bottom: 34, right: 10, top: 10 }} ariaLabel={view === 'curve' ? (en ? 'Target and fitted curves' : 'Curva objetivo y curva ajustada') : (en ? 'Attractive and repulsive forces of a pair' : 'Fuerzas de atracción y repulsión de un par')}>
        {view === 'curve' ? (
          <>
            <FunctionGraph f={psi} color="var(--ink-2)" width={2} dashed samples={600} />
            <FunctionGraph f={cauchy} color="var(--viz-2)" width={1.75} opacity={0.85} />
            <FunctionGraph f={phi} color="var(--viz-1)" width={2.75} />
            {md > 0 && <Segment from={[md, 0]} to={[md, 1]} color="var(--ink-3)" width={1} dashed />}
            {md > 0 && <Label at={[md, 1.04]} text="min_dist" offset={[4, -10]} size={11} color="var(--ink-2)" />}
          </>
        ) : (
          <>
            <FunctionGraph f={att} color="var(--viz-3)" width={2.5} samples={500} />
            <FunctionGraph f={rep} color="var(--viz-8)" width={2.5} samples={500} domain={[0.02, xMax]} />
            {dStar < xMax && <Segment from={[dStar, 0]} to={[dStar, fMax]} color="var(--ink-3)" width={1} dashed />}
            {dStar < xMax && <PointMark at={[dStar, att(dStar)]} color="var(--accent)" r={5} />}
          </>
        )}
      </Plot>
      <div style={{ fontSize: '0.75rem', color: 'var(--ink-3)', textAlign: 'right', margin: '0 0.4rem 0.2rem 0' }}>
        <RichText text={en ? "Horizontal axis: distance $t$ between two points in the plane" : "Eje horizontal: distancia $t$ entre dos puntos del plano"} />
      </div>
      <Legend
        items={
          view === 'curve'
            ? [
                { label: (en ? 'target $\\psi(t)$' : 'objetivo $\\psi(t)$'), color: 'var(--ink-2)', kind: 'dash' },
                { label: (en ? 'fit $\\Phi(t) = 1/(1 + a t^{2b})$' : 'ajuste $\\Phi(t) = 1/(1 + a t^{2b})$'), color: 'var(--viz-1)' },
                { label: 't-SNE: $1/(1 + t^2)$', color: 'var(--viz-2)' },
              ]
            : [
                { label: (en ? 'attraction $\\mu\\,\\lvert\\partial_t(-\\log\\Phi)\\rvert$' : 'atracción $\\mu\\,\\lvert\\partial_t(-\\log\\Phi)\\rvert$'), color: 'var(--viz-3)' },
                { label: (en ? 'repulsion $(1 - \\mu)\\,\\lvert\\partial_t(-\\log(1 - \\Phi))\\rvert$' : 'repulsión $(1 - \\mu)\\,\\lvert\\partial_t(-\\log(1 - \\Phi))\\rvert$'), color: 'var(--viz-8)' },
                { label: (en ? 'equilibrium $\\Phi(t^*) = \\mu$' : 'equilibrio $\\Phi(t^*) = \\mu$'), color: 'var(--accent)', kind: 'dot' },
              ]
        }
      />
    </Widget>
  );
}
