import { useCallback, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  Draggable,
  FunctionGraph,
  Segment,
  Slider,
  Segmented,
  Readout,
  Callout,
  RichText,
  Legend,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, num } from './lib';

/*
  Interactivo 4 de m07-l16: la KL vista de cerca.
  Pregunta: ¿cuánto se parece la KL entre gaussianas cercanas a una forma cuadrática, y hasta dónde?
  Plano de parámetros (μ, σ). Bandas: D(p_θ₀‖p_θ) exacta en nats (o la inversa D(p_θ‖p_θ₀)). Curva gruesa: el
  nivel c exacto; discontinua: la elipse ½ δᵀ I(θ₀) δ = c con I = diag(1/σ₀², 2/σ₀²). Cerca de θ₀ coinciden;
  al alejarse, la elipse (simétrica) no ve que la KL crece mucho más deprisa hacia σ → 0 que hacia σ grande.
*/

const LEVELS = [0.02, 0.1, 0.25, 0.5, 1, 2];
const TH0: Vec2 = [-0.8, 1];
const TH: Vec2 = [-0.5, 1.15];
const C0 = 0.1;
const SMIN = 0.12;

/** D(N(μ₀, σ₀²) ‖ N(μ₁, σ₁²)) en nats. */
const klG = (m0: number, s0: number, m1: number, s1: number) => Math.log(s1 / s0) + (s0 * s0 + (m0 - m1) ** 2) / (2 * s1 * s1) - 0.5;
const quadG = (m0: number, s0: number, m1: number, s1: number) => 0.5 * (((m1 - m0) ** 2) / (s0 * s0) + (2 * (s1 - s0) ** 2) / (s0 * s0));
const gauss = (m: number, s: number) => (x: number) => Math.exp(-((x - m) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));

type Dir = 'fwd' | 'rev';

export default function FisherKLLocal({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [th0, setTh0] = useState<Vec2>(TH0);
  const [th, setTh] = useState<Vec2>(TH);
  const [c, setC] = useState(C0);
  const [dir, setDir] = useState<Dir>('fwd');
  const narrow = useNarrow();

  const kl = useCallback((m: number, s: number) => (dir === 'fwd' ? klG(th0[0], th0[1], m, s) : klG(m, s, th0[0], th0[1])), [dir, th0]);
  const f = useCallback((x: number, y: number) => (y <= 0.02 ? 50 : Math.min(50, kl(x, y))), [kl]);
  const ramp = useCallback((_l: number, i: number) => `var(--seq-${Math.min(7, i + 1) * 100})`, []);
  const faint = useCallback(() => 'var(--ink-3)', []);
  const cl = useMemo(() => [c], [c]);

  // elipse de la aproximación de Fisher: semiejes σ₀√(2c) en μ y σ₀√c en σ
  const ellipse = useMemo(() => {
    const out: Vec2[] = [];
    for (let k = 0; k <= 160; k++) {
      const t = (2 * Math.PI * k) / 160;
      out.push([th0[0] + th0[1] * Math.sqrt(2 * c) * Math.cos(t), th0[1] + th0[1] * Math.sqrt(c) * Math.sin(t)]);
    }
    return out;
  }, [th0, c]);

  const exact = kl(th[0], th[1]);
  const quad = quadG(th0[0], th0[1], th[0], th[1]);
  const other = dir === 'fwd' ? klG(th[0], th[1], th0[0], th0[1]) : klG(th0[0], th0[1], th[0], th[1]);
  const rel = exact > 1e-9 ? (quad - exact) / exact : 0;
  const s0 = th0[1];

  const xDom: [number, number] = narrow ? [-2.6, 1.0] : [-3, 3];
  const clampTheta = (p: Vec2): Vec2 => [Math.max(xDom[0] + 0.1, Math.min(xDom[1] - 0.1, p[0])), Math.max(SMIN, Math.min(3.0, p[1]))];

  const reset = () => {
    setTh0(TH0);
    setTh(TH);
    setC(C0);
    setDir('fwd');
  };

  const status =
    Math.abs(rel) < 0.1
      ? { tone: 'good' as const, text: en ? `Relative quadratic approximation error: ${num(100 * rel, 1)}%. Here KL is effectively a Euclidean distance with metric $\\mat{I}(\\theta_0)$.` : `Error relativo de la aproximación cuadrática: ${num(100 * rel, 1)} %. En esta zona la KL es, a efectos prácticos, una distancia euclídea con métrica $\\mat{I}(\\theta_0)$.` }
      : Math.abs(rel) < 0.5
        ? { tone: 'info' as const, text: en ? `Relative error: ${num(100 * rel, 1)}%. The quadratic form begins to fail, especially in the $\\sigma$ direction.` : `Error relativo: ${num(100 * rel, 1)} %. La forma cuadrática empieza a fallar, sobre todo en la dirección de $\\sigma$.` }
        : { tone: 'warn' as const, text: en ? `Relative error: ${num(100 * rel, 1)}%. Far from $\\theta_0$ the Fisher approximation fails: KL is asymmetric and grows much faster as $\\sigma \\to 0$.` : `Error relativo: ${num(100 * rel, 1)} %. Lejos de $\\theta_0$ la aproximación de Fisher no sirve: la KL es asimétrica y crece mucho más deprisa hacia $\\sigma \\to 0$.` };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag $\\theta$ (orange) away from $\\theta_0$ (blue), first horizontally then vertically. Move level $c$ and reverse the KL direction." : "Arrastra $\\theta$ (naranja) alejándolo de $\\theta_0$ (azul), primero en horizontal y después en vertical. Mueve el nivel $c$ y cambia la dirección de la KL."}
      controls={
        <>
          <Slider label={en ? "Level $c$ (nats)" : "Nivel $c$ (nats)"} value={c} min={0.005} max={1.5} step={0.005} onChange={setC} format={(v) => v.toFixed(3)} />
          <Segmented
            label={en ? "Divergence" : "Divergencia"}
            value={dir}
            options={[
              { value: 'fwd', label: '$\\KL(p_{\\theta_0}\\|\\,p_\\theta)$' },
              { value: 'rev', label: '$\\KL(p_\\theta\\|\\,p_{\\theta_0})$' },
            ]}
            onChange={setDir}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$\theta_0 = (\mu_0, \sigma_0)$" value={`(${num(th0[0], 2)}, ${num(th0[1], 2)})`} color="var(--viz-1)" />
          <Readout label="$\theta = (\mu, \sigma)$" value={`(${num(th[0], 2)}, ${num(th[1], 2)})`} color="var(--viz-2)" />
          <Readout label="Fisher $\mat{I}(\theta_0)$" value={`diag(${num(1 / (s0 * s0), 2)}, ${num(2 / (s0 * s0), 2)})`} />
          <Readout label={dir === 'fwd' ? (en ? 'Exact KL $\\KL(p_{\\theta_0}\\,\\|\\,p_\\theta)$' : 'KL exacta $\\KL(p_{\\theta_0}\\,\\|\\,p_\\theta)$') : (en ? 'Exact KL $\\KL(p_\\theta\\,\\|\\,p_{\\theta_0})$' : 'KL exacta $\\KL(p_\\theta\\,\\|\\,p_{\\theta_0})$')} value={`${num(exact, 4)} nats`} emphasis />
          <Readout label={en ? "Quadratic $\\tfrac12\\boldsymbol{\\delta}\\T\\mat{I}(\\theta_0)\\boldsymbol{\\delta}$" : "Cuadrática $\\tfrac12\\boldsymbol{\\delta}\\T\\mat{I}(\\theta_0)\\boldsymbol{\\delta}$"} value={`${num(quad, 4)} nats`} emphasis />
          <Readout label={en ? "KL in the other direction" : "La otra dirección de la KL"} value={`${num(other, 4)} nats`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={xDom} y={[0, 3.1]} height={narrow ? 300 : 400} grid="major" xStep={1} yStep={0.5} ticks xLabel="μ" yLabel="σ" margin={{ left: 26, bottom: 22 }} ariaLabel={en ? "Gaussian parameter plane (μ, σ) with KL contours and Fisher ellipses" : "Plano de parámetros (μ, σ) de la gaussiana con curvas de nivel de la KL y elipses de Fisher"}>
        <g opacity={0.4}>
          <Contours f={f} levels={LEVELS} color={faint} width={0.7} resolution={130} fillRamp={ramp} />
        </g>
        <Contours f={f} levels={cl} color="var(--accent-strong)" width={2.6} resolution={170} />
        <Curve points={ellipse} color="var(--ink)" width={2} dashed closed />
        <Segment from={th0} to={th} color="var(--ink-2)" width={1.2} dashed />
        <Draggable value={th0} onChange={(p) => setTh0(clampTheta(p))} color="var(--viz-1)" r={7} label="θ₀" labelOffset={[-22, -12]} name={en ? "reference parameter θ0" : "parámetro de referencia θ0"} constrain={clampTheta} />
        <Draggable value={th} onChange={(p) => setTh(clampTheta(p))} color="var(--viz-2)" r={7} label="θ" labelOffset={[10, -12]} name={en ? "parameter θ" : "parámetro θ"} constrain={clampTheta} />
        <PlotText at={[xDom[0] + 0.05, 0.12]} anchor="start" style={{ fontWeight: 400, fontSize: 11 }}>
          {en ? 'σ → 0: KL diverges' : 'σ → 0: la KL explota'}
        </PlotText>
        <PlotText at={[xDom[1], 0]} anchor="end" offset={[-6, -10]}>
          μ
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'exact KL level $c$' : 'nivel $c$ de la KL exacta', color: 'var(--accent-strong)', kind: 'line' },
            { label: en ? 'ellipse $\\tfrac12\\boldsymbol{\\delta}\\T\\mat{I}(\\theta_0)\\boldsymbol{\\delta} = c$' : 'elipse $\\tfrac12\\boldsymbol{\\delta}\\T\\mat{I}(\\theta_0)\\boldsymbol{\\delta} = c$', color: 'var(--ink)', kind: 'dash' },
            { label: en ? 'KL bands: 0.02, 0.1, 0.25, 0.5, 1 and 2 nats' : 'bandas de la KL: 0.02, 0.1, 0.25, 0.5, 1 y 2 nats', color: 'var(--seq-400)', kind: 'area' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? "The two densities: $p_{\\theta_0}$ (blue) and $p_\\theta$ (orange)" : "Las dos densidades: $p_{\\theta_0}$ (azul) y $p_\\theta$ (naranja)"} />
        </div>
        <Plot x={[-6, 6]} y={[0, Math.round((1.12 / (Math.min(th0[1], th[1]) * Math.sqrt(2 * Math.PI))) * 100) / 100]} equal={false} height={narrow ? 90 : 110} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 4, bottom: 4 }} ariaLabel={en ? "Densities of the two Gaussians" : "Densidades de las dos gaussianas"}>
          <Segment from={[-6, 0]} to={[6, 0]} color="var(--viz-axis)" width={1} />
          <FunctionGraph f={gauss(th0[0], th0[1])} color="var(--viz-1)" width={2} samples={300} />
          <FunctionGraph f={gauss(th[0], th[1])} color="var(--viz-2)" width={2} samples={300} />
        </Plot>
      </div>
    </Widget>
  );
}
