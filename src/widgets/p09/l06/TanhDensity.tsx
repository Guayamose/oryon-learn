import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Curve, Region, Segment, Draggable, PointMark, Slider, Readout, Legend, Callout, RichText, useNarrow } from '@/widgets/kit';
import { fx, logJacobian, logJacobianNaiveF32, normalLogPdf, normCdf, squashedEntropy, squashedLogPdf } from './lib';

/*
  Interactivo del diseño de p09-l06 (tanh-squash-density): aplastar una gaussiana con tanh.
  Pregunta: si U ~ N(μ, σ²) y A = tanh(U), ¿qué densidad tiene A y por qué hay que corregir log π?
  El lector mueve μ, σ y una muestra u (arrastrando el punto o con el deslizador, que llega a |u| = 12).
  Tres paneles enlazados: la densidad de U con una franja [u − δ, u + δ], la curva tanh que la transporta y la
  densidad de A con la franja imagen. Las dos franjas tienen la misma masa; la de A es más estrecha (factor 1 − tanh²u)
  y por eso más alta. Lecturas: log p_U, el término del jacobiano en forma estable y en float32 ingenuo, log p_A,
  las entropías de U y de A y la masa que cae en |a| > 0.99.
*/

const U_VIEW = 4;
const DELTA = 0.12;
const EDGE = Math.atanh(0.99);

export default function TanhDensity({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mu, setMu] = useState(0.5);
  const [sigma, setSigma] = useState(0.8);
  const [u, setU] = useState(1.2);
  const narrow = useNarrow();

  const a = Math.tanh(u);
  const logPU = normalLogPdf(u, mu, sigma);
  const logJ = logJacobian(u);
  const logJNaive = logJacobianNaiveF32(u);
  const logPA = logPU - logJ;
  const hU = 0.5 * Math.log(2 * Math.PI * Math.E * sigma * sigma);
  const hA = useMemo(() => squashedEntropy(mu, sigma), [mu, sigma]);
  const pEdge = normCdf((-EDGE - mu) / sigma) + 1 - normCdf((EDGE - mu) / sigma);
  const uIn = Math.max(-U_VIEW, Math.min(U_VIEW, u));
  const outside = Math.abs(u) > U_VIEW;

  // Curva de p_A muestreada en la variable latente (así los bordes quedan bien resueltos).
  const pA = useMemo(() => {
    const pts: [number, number][] = [[-1, 0]];
    const lo = Math.max(-18, mu - 9 * sigma);
    const hi = Math.min(18, mu + 9 * sigma);
    const n = 900;
    for (let i = 0; i <= n; i++) {
      const x = lo + ((hi - lo) * i) / n;
      const t = Math.tanh(x);
      if (Math.abs(t) >= 1) continue;
      pts.push([t, Math.exp(squashedLogPdf(x, mu, sigma))]);
    }
    pts.push([1, 0]);
    return pts;
  }, [mu, sigma]);
  const peakA = Math.max(...pA.map((p) => p[1]));
  const yTopA = Math.min(6, Math.max(1.2, peakA * 1.12));
  const clipped = peakA > yTopA;
  const yTopU = Math.max(0.45, (1 / (sigma * Math.sqrt(2 * Math.PI))) * 1.15);
  const densA = (x: number) => (Math.abs(x) >= 1 ? 0 : Math.min(yTopA, Math.exp(squashedLogPdf(Math.atanh(x), mu, sigma))));
  const densU = (x: number) => Math.exp(normalLogPdf(x, mu, sigma));
  const u1 = uIn - DELTA;
  const u2 = uIn + DELTA;
  const mass = normCdf((u2 - mu) / sigma) - normCdf((u1 - mu) / sigma);

  const reset = () => {
    setMu(0.5);
    setSigma(0.8);
    setU(1.2);
  };
  const title = (t: string, first = false) => (
    <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: first ? '0.45rem 0 0.1rem 0.25rem' : '1rem 0 0.1rem 0.25rem' }}>
      <RichText text={t} />
    </div>
  );

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag point u. Raise σ above 1.5 and check where the action probability mass accumulates. Set u to 10 with the slider and compare the two Jacobian calculations." : "Arrastra el punto u. Sube σ por encima de 1.5: ¿dónde se acumula la masa de la acción? Lleva u a 10 con el deslizador y compara las dos formas de calcular el jacobiano."}
      controls={
        <>
          <Slider label={en ? "Latent mean $\\mu$" : "Media latente $\\mu$"} value={mu} min={-2} max={2} step={0.05} onChange={setMu} format={(v) => fx(v, 2)} color="var(--viz-1)" />
          <Slider label={en ? "Latent standard deviation $\\sigma$" : "Desviación latente $\\sigma$"} value={sigma} min={0.2} max={3} step={0.05} onChange={setSigma} format={(v) => fx(v, 2)} color="var(--viz-1)" />
          <Slider label={en ? "Latent sample $u$" : "Muestra latente $u$"} value={u} min={-12} max={12} step={0.05} onChange={setU} format={(v) => fx(v, 2)} color="var(--viz-2)" />
        </>
      }
      readouts={
        <>
          <Readout label="$a = \tanh u$" value={fx(a, 6)} color="var(--viz-3)" />
          <Readout label="$\log p_U(u)$" value={fx(logPU, 4)} color="var(--viz-1)" />
          <Readout label={en ? "Stable $\\log(1-\\tanh^2 u)$" : "$\\log(1-\\tanh^2 u)$ estable"} value={fx(logJ, 4)} />
          <Readout label={en ? "Naive calculation in float32" : "Lo mismo ingenuo en float32"} value={fx(logJNaive, 4)} color={Number.isFinite(logJNaive) && Math.abs(logJNaive - logJ) < 0.01 ? undefined : 'var(--viz-8)'} />
          <Readout label={en ? "Corrected $\\log p_A(a)$" : "$\\log p_A(a)$ corregida"} value={fx(logPA, 4)} color="var(--viz-3)" emphasis />
          <Readout label={en ? "Probability mass in each band" : "Masa de cada franja"} value={fx(mass, 4)} />
          <Readout label={en ? "$\\Ent(U)$ / $\\Ent(A)$ in nats" : "$\\Ent(U)$ / $\\Ent(A)$ en nats"} value={`${fx(hU, 3)} / ${fx(hA, 3)}`} />
          <Readout label="$\Pr(\abs{A} > 0.99)$" value={`${fx(100 * pEdge, 1)} %`} />
          {!Number.isFinite(logJNaive) && (
            <Callout tone="warn">
              <RichText text={en ? "In float32, $\\tanh u$ rounds to exactly 1. The naive formula gives $\\log 0 = -\\infty$ and $\\log \\pi = +\\infty$. The stable form still gives the correct value." : "En float32, $\\tanh u$ ya vale exactamente 1: la fórmula ingenua da $\\log 0 = -\\infty$ y $\\log \\pi = +\\infty$. La forma estable sigue siendo exacta."} />
            </Callout>
          )}
          {clipped && (
            <Callout tone="info">
              <RichText text={(en ? `The density of $A$ reaches ${fx(peakA, 1)} near the edges, so the vertical axis is clipped. Probability comes from integrating the density over an interval.` : `La densidad de $A$ llega a ${fx(peakA, 1)} cerca de los bordes: se recorta la escala. Una densidad alta no es una probabilidad.`)} />
            </Callout>
          )}
        </>
      }
    >
      {title((en ? "Density of latent variable $U \\sim \\Normal(\\mu, \\sigma^2)$" : "Densidad de la variable latente $U \\sim \\Normal(\\mu, \\sigma^2)$"), true)}
      <Plot x={[-U_VIEW, U_VIEW]} y={[0, yTopU]} equal={false} height={narrow ? 120 : 135} grid="major" xStep={1} ticks ariaLabel={en ? "Gaussian density of the latent variable" : "Densidad gaussiana de la variable latente"}>
        <Region f={densU} a={u1} b={u2} color="var(--viz-2)" opacity={0.35} samples={30} />
        <FunctionGraph f={densU} color="var(--viz-1)" width={2.5} samples={400} />
        <Segment from={[uIn, 0]} to={[uIn, densU(uIn)]} color="var(--viz-2)" width={1.5} dashed />
        <Draggable value={[uIn, 0]} onChange={(p) => setU(Math.round(Math.max(-U_VIEW, Math.min(U_VIEW, p[0])) * 100) / 100)} constrain={(p) => [p[0], 0]} color="var(--viz-2)" name={en ? "sample u" : "muestra u"} />
      </Plot>
      {title(`${en ? 'The map' : 'La aplicación'} $a = \\tanh u$ ${outside ? (en ? "(u beyond the plot, marker at the edge)" : "(u fuera de la vista: se marca el borde)") : ''}`)}
      <Plot x={[-U_VIEW, U_VIEW]} y={[-1.15, 1.15]} equal={false} height={narrow ? 105 : 120} grid="major" xStep={1} yStep={1} ticks ariaLabel={en ? "Hyperbolic tangent curve" : "Curva tangente hiperbólica"}>
        <Segment from={[u1, -1.15]} to={[u1, Math.tanh(u1)]} color="var(--viz-2)" width={1} opacity={0.6} />
        <Segment from={[u2, -1.15]} to={[u2, Math.tanh(u2)]} color="var(--viz-2)" width={1} opacity={0.6} />
        <Segment from={[-U_VIEW, Math.tanh(u1)]} to={[u1, Math.tanh(u1)]} color="var(--viz-3)" width={1} opacity={0.6} />
        <Segment from={[-U_VIEW, Math.tanh(u2)]} to={[u2, Math.tanh(u2)]} color="var(--viz-3)" width={1} opacity={0.6} />
        <FunctionGraph f={Math.tanh} color="var(--ink-2)" width={2.25} samples={200} />
        <PointMark at={[uIn, Math.tanh(uIn)]} color="var(--viz-2)" r={5} />
      </Plot>
      {title((en ? "Density of action $A = \\tanh U$" : "Densidad de la acción $A = \\tanh U$"))}
      <Plot x={[-1.05, 1.05]} y={[0, yTopA]} equal={false} height={narrow ? 120 : 135} grid="major" xStep={0.5} ticks ariaLabel={en ? "Density of the squashed action" : "Densidad de la acción aplastada"}>
        <Region f={densA} a={Math.tanh(u1)} b={Math.tanh(u2)} color="var(--viz-3)" opacity={0.35} samples={30} />
        <Curve points={pA.map(([x, y]) => [x, Math.min(yTopA, y)] as [number, number])} color="var(--viz-3)" width={2.5} />
        <Segment from={[-1, 0]} to={[-1, yTopA]} color="var(--ink-3)" width={1} dashed />
        <Segment from={[1, 0]} to={[1, yTopA]} color="var(--ink-3)" width={1} dashed />
        <Segment from={[a, 0]} to={[a, densA(a)]} color="var(--viz-3)" width={1.5} dashed />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$p_U(u)$', color: 'var(--viz-1)', kind: 'line' },
            { label: '$p_A(a)$', color: 'var(--viz-3)', kind: 'line' },
            { label: (en ? "band $[u-\\delta, u+\\delta]$" : "franja $[u-\\delta, u+\\delta]$"), color: 'var(--viz-2)', kind: 'area' },
            { label: (en ? "image under tanh: same probability mass" : "su imagen por tanh: misma masa"), color: 'var(--viz-3)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
