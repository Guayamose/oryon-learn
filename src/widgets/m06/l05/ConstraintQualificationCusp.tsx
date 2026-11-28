import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  Polygon,
  FunctionGraph,
  PointMark,
  Label,
  Segmented,
  Toggle,
  Slider,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  useAnimationFrame,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { cuspState, nf, q4, add, scl, unitv } from './lib';

/*
  Interactivo 3 de m06-l05: cuando KKT falla.
  Problema: min −x  sujeto a  f₁ = y − (1 − x)³ ≤ 0  y  f₂ = −y ≤ 0. La región factible es una cúspide con vértice en
  (1, 0), que es el óptimo. Ahí ∇f₁ = (0, 1) y ∇f₂ = (0, −1) son antiparalelos y ∇f₀ = (−1, 0) no está en su cono:
  no hay multiplicadores. Se perturba la segunda restricción a −y − ε ≤ 0 (y ≥ −ε): el óptimo pasa a (1 + ε^{1/3}, −ε),
  los gradientes dejan de ser paralelos (LICQ) y los multiplicadores reaparecen, λ₁ = λ₂ = 1/(3ε^{2/3}), pero tienden
  a ∞ cuando ε → 0. Se dibujan también el cono tangente T y el cono linealizado L: en la cúspide son distintos.
*/

const X_VIEW: [number, number] = [-0.6, 2.05];
const Y_VIEW: [number, number] = [-0.7, 1.3];
const C1 = 'var(--viz-2)';
const C2 = 'var(--viz-3)';
const LOG_MIN = -6;
const LOG_MAX = -0.7;

export default function ConstraintQualificationCusp({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'exact' | 'pert'>('exact');
  const [logE, setLogE] = useState(-1.3);
  const [playing, setPlaying] = useState(false);
  const [cones, setCones] = useState(true);
  const narrow = useNarrow();

  const eps = mode === 'exact' ? 0 : 10 ** logE;
  const st = useMemo(() => cuspState(eps), [eps]);
  const x = st.x;

  useAnimationFrame((_, dt) => {
    setLogE((v) => {
      const nv = v - 0.55 * dt;
      if (nv <= LOG_MIN) {
        setPlaying(false);
        return LOG_MIN;
      }
      return nv;
    });
  }, playing);

  const play = () => {
    setMode('pert');
    setLogE(LOG_MAX);
    setPlaying(true);
  };

  const reset = () => {
    setPlaying(false);
    setMode('exact');
    setLogE(-1.3);
    setCones(true);
  };

  /* región factible: −ε ≤ y ≤ (1 − x)³ para x ≤ x* */
  const region = useMemo(() => {
    const ymax = Y_VIEW[1];
    const xs: number[] = [];
    const N = 80;
    const xa = X_VIEW[0];
    const xb = x[0];
    for (let i = 0; i <= N; i++) xs.push(xa + ((xb - xa) * i) / N);
    const top: Vec2[] = xs.map((u) => [q4(u), q4(Math.min((1 - u) ** 3, ymax))]);
    return [[q4(xa), q4(-eps)] as Vec2, [q4(xb), q4(-eps)] as Vec2, ...top.slice().reverse()];
  }, [x, eps]);

  /* cono generado por ∇f₁ y ∇f₂ (la combinación cónica admisible para −∇f₀) */
  const a1 = unitv(st.g1);
  const a2 = unitv(st.g2);
  const R = 0.62;
  const normalCone = useMemo(() => {
    const t1 = Math.atan2(a1[1], a1[0]);
    const t2 = Math.atan2(a2[1], a2[0]);
    let da = t2 - t1;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(Math.abs(da) - Math.PI) < 1e-9) return null; // antiparalelos: el cono es una recta
    const pts: Vec2[] = [x];
    for (let k = 0; k <= 30; k++) {
      const t = t1 + (da * k) / 30;
      pts.push([q4(x[0] + R * Math.cos(t)), q4(x[1] + R * Math.sin(t))]);
    }
    return pts;
  }, [a1[0], a1[1], x[0], x[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  /* cono tangente T = {d : ∇f₁·d ≤ 0, ∇f₂·d ≤ 0} en la perturbación (rayo izquierdo con ε = 0, donde además hay que
     usar la geometría real de la cúspide) */
  const tangentWedge = useMemo(() => {
    if (eps === 0) return null;
    const pts: Vec2[] = [x];
    const N = 40;
    const t0 = Math.PI; // dirección (−1, 0)
    const t1 = Math.PI - Math.atan(st.g1[0]); // dirección (−1, a): ∇f₁·d = 0
    for (let k = 0; k <= N; k++) {
      const t = t0 + ((t1 - t0) * k) / N;
      pts.push([q4(x[0] + 0.75 * Math.cos(t)), q4(x[1] + 0.75 * Math.sin(t))]);
    }
    return pts;
  }, [eps, x[0], x[1], st.g1[0]]); // eslint-disable-line react-hooks/exhaustive-deps

  const lambdaTxt = Number.isFinite(st.lambda) ? nf(st.lambda, st.lambda >= 100 ? 0 : 2) : en ? 'does not exist' : 'no existe';
  const epsTxt = eps === 0 ? '0' : eps.toExponential(1).replace('-', '−');

  const plotH = narrow ? 280 : 340;
  const ticksX = [-0.5, 0, 0.5, 1, 1.5, 2];

  return (
    <Widget
      onReset={reset}
      hint={en ? String.raw`Compare $\varepsilon = 0$ (the original cusp) with $\varepsilon > 0$. Press “Play” to see what happens to the multipliers as the perturbation tends to 0.` : String.raw`Compara $\varepsilon = 0$ (la cúspide original) con $\varepsilon > 0$. Pulsa «Reproducir» para ver qué pasa con los multiplicadores cuando la perturbación tiende a 0.`}
      controls={
        <>
          <Segmented
            label={en ? 'Problem' : 'Problema'}
            value={mode}
            options={[
              { value: 'exact', label: en ? 'Cusp ($\\varepsilon = 0$)' : 'Cúspide ($\\varepsilon = 0$)' },
              { value: 'pert', label: en ? 'Perturbed ($\\varepsilon > 0$)' : 'Perturbada ($\\varepsilon > 0$)' },
            ]}
            onChange={(m) => {
              setPlaying(false);
              setMode(m);
            }}
          />
          <Slider
            label="$\log_{10}\varepsilon$"
            value={logE}
            min={LOG_MIN}
            max={LOG_MAX}
            step={0.05}
            disabled={mode === 'exact'}
            onChange={(v) => {
              setPlaying(false);
              setLogE(v);
            }}
            format={(v) => nf(v, 2)}
          />
          <Button variant="primary" onClick={play}>
            {en ? 'Play (ε → 0)' : 'Reproducir (ε → 0)'}
          </Button>
          <Toggle label={en ? 'Cones $T$ and $L$ at the optimum' : 'Conos $T$ y $L$ en el óptimo'} checked={cones} onChange={setCones} />
        </>
      }
      readouts={
        <>
          <Readout label="$\varepsilon$" value={epsTxt} />
          <Readout label={en ? String.raw`Optimum $\vb{x}^\star$` : String.raw`Óptimo $\vb{x}^\star$`} value={`(${nf(x[0], 3)}, ${nf(x[1], eps > 0 && eps < 1e-3 ? 6 : 3)})`} />
          <Readout label="$\nabla f_1(\vb{x}^\star)$" value={`(${nf(st.g1[0], 4)}, 1)`} color={C1} />
          <Readout label="$\nabla f_2(\vb{x}^\star)$" value="(0, −1)" color={C2} />
          <Readout label="LICQ" value={st.licq ? (en ? 'holds' : 'se cumple') : (en ? 'fails' : 'falla')} emphasis={!st.licq} />
          <Readout label="MFCQ" value={st.mfcq ? (en ? 'holds' : 'se cumple') : (en ? 'fails' : 'falla')} emphasis={!st.mfcq} />
          <Readout label="$\min_{\lambda\ge 0}\|\nabla f_0 + \sum_i\lambda_i\nabla f_i\|$" value={nf(st.minResid, 3)} />
          <Readout label="$\lambda_1 = \lambda_2$" value={lambdaTxt} emphasis />
          <Callout tone={eps === 0 ? 'warn' : 'info'}>
            <RichText
              text={
                eps === 0
                  ? en ? 'At the cusp, $\\nabla f_1$ and $\\nabla f_2$ are antiparallel: their cone is a vertical line and $-\\nabla f_0 = (1, 0)$ lies outside it. The optimum exists, but KKT does not hold.' : 'En la cúspide, $\\nabla f_1$ y $\\nabla f_2$ son antiparalelos: su cono es una recta vertical y $-\\nabla f_0 = (1, 0)$ queda fuera. El óptimo existe, pero KKT no se cumple.'
                  : en ? `With $\\varepsilon > 0$ the gradients are no longer parallel and the cone opens almost to a half-plane: $-\\nabla f_0$ lies inside. The multipliers equal $1/(3\\varepsilon^{2/3})$ and grow without bound as $\\varepsilon \\to 0$.` : `Con $\\varepsilon > 0$ los gradientes ya no son paralelos y el cono se abre casi hasta un semiplano: $-\\nabla f_0$ entra en él. Los multiplicadores valen $1/(3\\varepsilon^{2/3})$ y crecen sin límite cuando $\\varepsilon \\to 0$.`
              }
            />
          </Callout>
        </>
      }
    >
      <Plot x={X_VIEW} y={Y_VIEW} height={plotH} grid={false} ticks={false} ariaLabel={en ? 'Cusp-shaped feasible region, optimum and gradients of active constraints' : 'Región factible con forma de cúspide, el óptimo y los gradientes de las restricciones activas'}>
        {/* curvas de nivel de f₀ = −x: rectas verticales */}
        {ticksX.map((u) => (
          <Segment key={u} from={[u, Y_VIEW[0]]} to={[u, Y_VIEW[1]]} color="var(--line-strong)" width={1} />
        ))}
        <Segment from={[x[0], Y_VIEW[0]]} to={[x[0], Y_VIEW[1]]} color="var(--ink-3)" width={1.75} />
        <Polygon points={region} fill="var(--ink-2)" fillOpacity={0.12} stroke="none" />
        <FunctionGraph f={(u) => (1 - u) ** 3} domain={[X_VIEW[0], X_VIEW[1]]} color={C1} width={3.25} samples={300} />
        <Segment from={[X_VIEW[0], -eps]} to={[X_VIEW[1], -eps]} color={C2} width={3.25} />
        {/* conos en el óptimo */}
        {cones && eps === 0 && (
          <>
            {/* L: todo el eje x (franja clara, para que se vea bajo la recta y = 0 y la flecha); T: solo el rayo izquierdo */}
            <Segment from={[x[0] - 0.8, 0]} to={[x[0] + 0.8, 0]} color={ROLE.w} width={12} opacity={0.3} />
            <Segment from={[x[0] - 0.8, 0]} to={x} color={ROLE.w} width={5} opacity={0.95} />
          </>
        )}
        {cones && tangentWedge && <Polygon points={tangentWedge} fill={ROLE.w} fillOpacity={0.28} stroke={ROLE.w} width={1.25} />}
        {normalCone ? <Polygon points={normalCone} fill={ROLE.u} fillOpacity={0.1} stroke={ROLE.u} width={1} /> : <Segment from={[x[0], x[1] - 0.95]} to={[x[0], x[1] + 0.95]} color={ROLE.u} width={12} opacity={0.22} />}
        <Arrow from={x} to={add(x, scl(a1, 0.55))} color={C1} width={2.75} label="\nabla f_1" labelOffset={[8, -8]} />
        <Arrow from={x} to={add(x, scl(a2, 0.55))} color={C2} width={2.75} label="\nabla f_2" labelOffset={[8, 8]} />
        <Arrow from={x} to={add(x, [0.62, 0])} color={ROLE.u} width={3} label="-\nabla f_0" labelOffset={[2, -14]} />
        <PointMark at={x} color="var(--ink)" r={6} label="\vb{x}^\star" labelOffset={[10, 12]} />
        <Label at={[0.42, 1.0]} text="y = (1 − x)³" offset={[0, 0]} color="var(--ink-2)" size={12} />
        <Label at={[-0.25, -eps - 0.07]} text={eps === 0 ? 'y = 0' : 'y = −ε'} color="var(--ink-2)" size={12} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'feasible region' : 'región factible', color: 'var(--ink-2)', kind: 'area' },
            { label: en ? 'level curve of $f_0 = -x$ through $\\vb{x}^\\star$' : 'curva de nivel de $f_0 = -x$ por $\\vb{x}^\\star$', color: 'var(--ink-3)', kind: 'line' },
            { label: '$f_1 = y - (1-x)^3 \\le 0$', color: C1, kind: 'line' },
            { label: eps === 0 ? '$f_2 = -y \\le 0$' : '$f_2 = -y - \\varepsilon \\le 0$', color: C2, kind: 'line' },
            { label: en ? 'cone of $\\nabla f_1, \\nabla f_2$' : 'cono de $\\nabla f_1, \\nabla f_2$', color: ROLE.u, kind: 'area' },
            ...(cones
              ? eps === 0
                ? [
                    { label: en ? 'tangent cone $T$ (leftward ray)' : 'cono tangente $T$ (rayo hacia la izquierda)', color: ROLE.w, kind: 'line' as const },
                    { label: en ? 'linearized cone $L$ (band: entire $x$ axis)' : 'cono linealizado $L$ (franja: todo el eje $x$)', color: ROLE.w, kind: 'area' as const },
                  ]
                : [{ label: en ? 'tangent cone $T = L$' : 'cono tangente $T = L$', color: ROLE.w, kind: 'area' as const }]
              : []),
          ]}
        />
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <div style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.25rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? String.raw`$\log_{10}\lambda$ versus $\log_{10}\varepsilon$: the multipliers grow as $\varepsilon^{-2/3}$ (line of slope $-2/3$)` : String.raw`$\log_{10}\lambda$ frente a $\log_{10}\varepsilon$: los multiplicadores crecen como $\varepsilon^{-2/3}$ (recta de pendiente $-2/3$)`} />
        </div>
        <Plot
          x={[LOG_MIN - 0.2, LOG_MAX + 0.3]}
          y={[-0.5, 4.2]}
          equal={false}
          height={narrow ? 150 : 170}
          grid
          axes
          ticks
          xStep={1}
          yStep={1}
          xLabel="log₁₀ ε"
          margin={{ left: 34, bottom: 28, top: 8, right: 12 }}
          ariaLabel={en ? 'Logarithm of the multiplier versus logarithm of epsilon' : 'Logaritmo del multiplicador en función del logaritmo de epsilon'}
        >
          <FunctionGraph f={(u) => (-2 / 3) * u - Math.log10(3)} domain={[LOG_MIN, LOG_MAX]} color={C1} width={2.25} />
          {mode === 'pert' ? (
            <PointMark at={[logE, (-2 / 3) * logE - Math.log10(3)]} color="var(--ink)" r={5.5} />
          ) : (
            <>
              <Arrow from={[LOG_MIN + 0.1, 3.2]} to={[LOG_MIN + 0.1, 4.1]} color="var(--ink)" width={2.5} />
              <Label at={[LOG_MIN + 2.6, 3.7]} text={en ? 'ε = 0: λ = ∞ (does not exist)' : 'ε = 0: λ = ∞ (no existe)'} color="var(--ink-2)" size={12} />
            </>
          )}
        </Plot>
      </div>
    </Widget>
  );
}
