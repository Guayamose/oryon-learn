import RoundedArrow from './RoundedArrow';
import { useMemo, useState, type CSSProperties } from 'react';
import {
  Widget,
  Plot,

  Draggable,
  Curve,
  Contours,
  Parametric,
  InfiniteLine,
  Segment,
  Slider,
  Toggle,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { usePlot } from '@/widgets/kit';
import { hessFromEig, quadForm, num, PlotText } from './lib';

/*
  Interactivo 4 de m03-l09: curvatura en cada dirección.
  Pregunta: ¿por qué el descenso por gradiente zigzaguea y qué lo decide?
  A la izquierda, la curvatura κ(v) = vᵀHv de un hessiano con λ_max = 1 y λ_min = 1/κ en coordenadas polares (un
  «cacahuete» que toca la circunferencia unidad en u₁ y se estrecha en u₂). El dial v se arrastra sobre la curva.
  A la derecha, el descenso por gradiente sobre f(h) = ½hᵀHh con paso η = s · 2/λ_max: la componente en u_i se
  multiplica por 1 − ηλ_i en cada paso. Si s es grande, la componente en u₁ cambia de signo (zigzag) mientras la
  de u₂ avanza despacio; con s > 1 la primera diverge.
*/

const N_MAX = 80;
const LAM_MAX = 1;

function runGD(H: ReturnType<typeof hessFromEig>, h0: Vec2, eta: number, n: number): Vec2[] {
  const out: Vec2[] = [h0];
  let h = h0;
  for (let i = 0; i < n; i++) {
    const gx = H[0][0] * h[0] + H[0][1] * h[1];
    const gy = H[1][0] * h[0] + H[1][1] * h[1];
    h = [h[0] - eta * gx, h[1] - eta * gy];
    out.push(h);
    if (Math.hypot(h[0], h[1]) > 1e4) break;
  }
  return out;
}

export default function CurvaturePolarDial({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logK, setLogK] = useState(1.3);
  const [phiDeg, setPhiDeg] = useState(25);
  const [psi, setPsi] = useState(1.0);
  const [s, setS] = useState(0.7);
  const [h0, setH0] = useState<Vec2>([1.5, 1.2]);
  const [nShow, setNShow] = useState(30);
  const [showOpt, setShowOpt] = useState(true);
  const narrow = useNarrow();

  const kappa = 10 ** logK;
  const lmin = LAM_MAX / kappa;
  const phi = (phiDeg * Math.PI) / 180;
  const H = useMemo(() => hessFromEig(LAM_MAX, lmin, phi), [lmin, phi]);
  const q = useMemo(() => (x: number, y: number) => 0.5 * quadForm(H, [x, y]), [H]);
  const v1: Vec2 = [Math.cos(phi), Math.sin(phi)];
  const v2: Vec2 = [-Math.sin(phi), Math.cos(phi)];

  const curv = (a: number) => {
    const c = Math.cos(a - phi);
    const sn = Math.sin(a - phi);
    return LAM_MAX * c * c + lmin * sn * sn;
  };
  const kv = curv(psi);

  const eta = s * (2 / LAM_MAX);
  const etaOpt = 2 / (LAM_MAX + lmin);
  const rho = (e: number) => Math.max(Math.abs(1 - e * LAM_MAX), Math.abs(1 - e * lmin));
  const path = useMemo(() => runGD(H, h0, eta, N_MAX), [H, h0, eta]);
  const pathOpt = useMemo(() => runGD(H, h0, etaOpt, N_MAX), [H, h0, etaOpt]);

  // iteraciones hasta reducir ‖h‖ por 10⁻³ (simulación, tope 20000)
  const itersTo = (e: number) => {
    const n0 = Math.hypot(h0[0], h0[1]);
    let h = h0;
    for (let i = 1; i <= 20000; i++) {
      const gx = H[0][0] * h[0] + H[0][1] * h[1];
      const gy = H[1][0] * h[0] + H[1][1] * h[1];
      h = [h[0] - e * gx, h[1] - e * gy];
      const nn = Math.hypot(h[0], h[1]);
      if (nn < 1e-3 * n0) return i;
      if (nn > 1e6 * n0) return Infinity;
    }
    return Infinity;
  };
  const nIter = useMemo(() => itersTo(eta), [H, h0, eta]); // eslint-disable-line react-hooks/exhaustive-deps
  const nIterOpt = useMemo(() => itersTo(etaOpt), [H, h0, etaOpt]); // eslint-disable-line react-hooks/exhaustive-deps

  const flips = 1 - eta * LAM_MAX < 0;
  const diverges = eta * LAM_MAX >= 2;
  const clamp = (p: Vec2): Vec2 => [Math.max(-2.1, Math.min(2.1, p[0])), Math.max(-2.1, Math.min(2.1, p[1]))];
  const reset = () => {
    setLogK(1.3);
    setPhiDeg(25);
    setPsi(1);
    setS(0.7);
    setH0([1.5, 1.2]);
    setNShow(30);
    setShowOpt(true);
  };

  const shown = path.slice(0, nShow + 1);
  const shownOpt = pathOpt.slice(0, nShow + 1);
  const logNorm = (p: Vec2) => Math.log10(Math.max(1e-9, Math.hypot(p[0], p[1])));
  const nh0 = logNorm(h0);
  const yLo = -4.2;
  const yHi = Math.max(1, nh0 + 0.3);
  const curveNorm = (arr: Vec2[]) => arr.map((p, i) => [i, Math.min(yHi, Math.max(yLo, logNorm(p)))] as Vec2);

  const grid2: CSSProperties = { display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' };
  const titleStyle: CSSProperties = { font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag the blue point on the “peanut” to choose the direction $\\vb{v}$. On the right, increase the step to the limit $2/\\lambda_{\\max}$ and increase $\\kappa$: descent zigzags more and advances less." : "Arrastra el punto azul sobre el «cacahuete» para elegir la dirección $\\vb{v}$. A la derecha, sube el paso hasta el límite $2/\\lambda_{\\max}$ y sube $\\kappa$: el descenso zigzaguea más y avanza menos."}
      controls={
        <>
          <Slider label={en ? "Condition number $\\kappa = \\lambda_{\\max}/\\lambda_{\\min}$" : "Número de condición $\\kappa = \\lambda_{\\max}/\\lambda_{\\min}$"} value={logK} min={0} max={3} step={0.02} onChange={setLogK} format={(v) => num(10 ** v, kappa >= 100 ? 0 : 1)} />
          <Slider label={en ? "Angle of $\\vb{u}_1$" : "Ángulo de $\\vb{u}_1$"} value={phiDeg} min={0} max={180} step={1} onChange={setPhiDeg} format={(v) => `${v.toFixed(0)}°`} color={ROLE.e1} />
          <Slider label={en ? "Step $\\eta = s \\cdot 2/\\lambda_{\\max}$" : "Paso $\\eta = s \\cdot 2/\\lambda_{\\max}$"} value={s} min={0.05} max={1.1} step={0.01} onChange={setS} format={(v) => `s = ${v.toFixed(2)}`} />
          <Slider label={en ? "Iterations displayed" : "Iteraciones mostradas"} value={nShow} min={1} max={N_MAX} step={1} onChange={setNShow} format={(v) => v.toFixed(0)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setS(0.5)}><RichText text="$\eta = 1/\lambda_{\max}$" /></Button>
            <Button onClick={() => setS(etaOpt / 2)}>{en ? 'Optimal step' : 'Paso óptimo'}</Button>
            <Button onClick={() => setS(0.98)}>Casi inestable</Button>
          </div>
          <Toggle label={en ? "Compare with optimal step" : "Comparar con el paso óptimo"} checked={showOpt} onChange={setShowOpt} color="var(--ink-2)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Curvature in the chosen direction $\\vb{v}^\\top\\mat{H}\\vb{v}$" : "Curvatura en la dirección elegida $\\vb{v}^\\top\\mat{H}\\vb{v}$"} value={num(kv, 3)} color={ROLE.u} emphasis />
          <Readout label="$\lambda_{\max},\ \lambda_{\min}$" value={`${num(LAM_MAX, 2)},  ${num(lmin, 3)}`} />
          <Readout label={en ? "Factor per step $\\max_i \\abs{1 - \\eta\\lambda_i}$" : "Factor por paso $\\max_i \\abs{1 - \\eta\\lambda_i}$"} value={num(rho(eta), 3)} />
          <Readout label={en ? "Steps to reduce $\\norm{\\vb{h}}$ by $10^3$" : "Pasos para reducir $\\norm{\\vb{h}}$ por $10^3$"} value={Number.isFinite(nIter) ? String(nIter) : (en ? 'does not converge' : 'no converge')} emphasis />
          {showOpt && <Readout label={en ? "With optimal step $2/(\\lambda_{\\max}+\\lambda_{\\min})$" : "Con el paso óptimo $2/(\\lambda_{\\max}+\\lambda_{\\min})$"} value={`${nIterOpt} ${en ? 'steps' : 'pasos'}, factor ${num((kappa - 1) / (kappa + 1), 3)}`} />}
          <Callout tone={diverges ? 'warn' : flips ? 'info' : 'good'}>
            <RichText
              text={
                diverges
                  ? (en ? 'With $\\eta\\lambda_{\\max} \\ge 2$ the component along $\\vb{u}_1$ grows at every step: descent diverges.' : 'Con $\\eta\\lambda_{\\max} \\ge 2$ la componente en $\\vb{u}_1$ se amplifica en cada paso: el descenso diverge.')
                  : flips
                    ? (en ? 'With $\\eta\\lambda_{\\max} > 1$ the component along $\\vb{u}_1$ changes sign at every step: this is the zigzag across the valley. Meanwhile, the component along $\\vb{u}_2$ barely advances.' : 'Con $\\eta\\lambda_{\\max} > 1$ la componente en $\\vb{u}_1$ cambia de signo en cada paso: es el zigzag a través del valle. La componente en $\\vb{u}_2$, mientras, apenas avanza.')
                    : (en ? 'With $\\eta\\lambda_{\\max} \\le 1$ there is no zigzag, but the component along $\\vb{u}_2$ advances with factor $1 - \\eta\\lambda_{\\min}$, very close to 1 if $\\kappa$ is large.' : 'Con $\\eta\\lambda_{\\max} \\le 1$ no hay zigzag, pero la componente en $\\vb{u}_2$ avanza con el factor $1 - \\eta\\lambda_{\\min}$, muy cercano a 1 si $\\kappa$ es grande.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={grid2}>
        <div style={{ minWidth: 0 }}>
          <div style={titleStyle}>
            <RichText text={en ? "Curvature $\\vb{v}^\\top\\mat{H}\\vb{v}$ in each unit direction $\\vb{v}$ (polar coordinates)" : "Curvatura $\\vb{v}^\\top\\mat{H}\\vb{v}$ en cada dirección unitaria $\\vb{v}$ (polares)"} />
          </div>
          <Plot x={[-1.3, 1.3]} y={[-1.3, 1.3]} height={narrow ? 280 : 320} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 4, bottom: 4 }} ariaLabel={en ? "Directional curvature in polar coordinates" : "Curvatura direccional en coordenadas polares"}>
            <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1} dashed />
            <InfiniteLine point={[0, 0]} direction={v1} color={ROLE.e1} width={1} dashed opacity={0.8} />
            <InfiniteLine point={[0, 0]} direction={v2} color={ROLE.e2} width={1} dashed opacity={0.8} />
            <Parametric f={(t) => [curv(t) * Math.cos(t), curv(t) * Math.sin(t)]} t={[0, 2 * Math.PI]} color={ROLE.model} width={2.5} samples={360} />
            <Segment from={[0, 0]} to={[Math.cos(psi), Math.sin(psi)]} color={ROLE.u} width={1.5} opacity={0.5} />
            <Segment from={[0, 0]} to={[kv * Math.cos(psi), kv * Math.sin(psi)]} color={ROLE.u} width={3.5} />
            <RoundedArrow to={[1.2 * v1[0], 1.2 * v1[1]]} color={ROLE.e1} width={2} label="\vb{u}_1" labelOffset={[8, -10]} />
            <RoundedArrow to={[1.2 * v2[0], 1.2 * v2[1]]} color={ROLE.e2} width={2} label="\vb{u}_2" labelOffset={[8, -10]} />
            <Draggable
              value={[kv * Math.cos(psi), kv * Math.sin(psi)]}
              onChange={(p) => setPsi(Math.atan2(p[1], p[0]))}
              color={ROLE.u}
              r={7}
              name={en ? "direction v on the curvature curve" : "dirección v sobre la curva de curvatura"}
            />
            <PlotText at={[-1.28, -1.2]} anchor="start" style={{ fontWeight: 500, fontSize: 11.5 }}>{en ? 'dashed circle: λmax = 1' : 'circunferencia discontinua: λmax = 1'}</PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={titleStyle}>
            <RichText text={en ? "Gradient descent on $f(\\vb{h}) = \\tfrac12\\vb{h}^\\top\\mat{H}\\vb{h}$" : "Descenso por gradiente sobre $f(\\vb{h}) = \\tfrac12\\vb{h}^\\top\\mat{H}\\vb{h}$"} />
          </div>
          <Plot x={[-2.2, 2.2]} y={[-2.2, 2.2]} height={narrow ? 280 : 320} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 4, bottom: 4 }} ariaLabel={en ? "Gradient descent path on the quadratic form contours" : "Trayectoria del descenso por gradiente sobre los contornos de la forma cuadrática"}>
            <Contours f={q} levels={[0.02, 0.06, 0.15, 0.3, 0.55, 0.9, 1.4]} color="var(--ink-3)" width={1.1} resolution={120} />
            {showOpt && <Curve points={shownOpt} color="var(--ink-2)" width={1.5} dashed opacity={0.9} />}
            <Curve points={shown} color="var(--viz-5)" width={2} />
            {shown.map((p, i) => (i > 0 ? <PathDot key={i} p={p} /> : null))}
            <Draggable value={h0} onChange={(p) => setH0(clamp(p))} color={ROLE.u} r={7} label="\vb{h}_0" labelOffset={[12, -12]} name={en ? "starting point h0" : "punto de partida h0"} />
            <PlotText at={[-2.15, 2.0]} anchor="start" style={{ fontWeight: 500, fontSize: 11.5 }}>{en ? 'minimum at origin' : 'mínimo en el origen'}</PlotText>
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.6rem', minWidth: 0 }}>
        <div style={titleStyle}>
          <RichText text={en ? "$\\log_{10}\\norm{\\vb{h}_k}$ versus number of steps $k$" : "$\\log_{10}\\norm{\\vb{h}_k}$ frente al número de pasos $k$"} />
        </div>
        <Plot x={[0, N_MAX]} y={[yLo, yHi]} equal={false} height={narrow ? 130 : 150} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 6, bottom: 6 }} ariaLabel={en ? "Error norm on a logarithmic scale versus number of steps" : "Norma del error en escala logarítmica frente al número de pasos"}>
          <Segment from={[0, -3 + nh0]} to={[N_MAX, -3 + nh0]} color="var(--ink-3)" width={1} dashed opacity={0.6} />
          {showOpt && <Curve points={curveNorm(pathOpt)} color="var(--ink-2)" width={1.75} dashed />}
          <Curve points={curveNorm(path)} color="var(--viz-5)" width={2.25} />
          <Segment from={[nShow, yLo]} to={[nShow, yHi]} color="var(--ink-2)" width={1} opacity={0.5} />
          <PlotText at={[1, -3 + nh0]} anchor="start" offset={[0, 10]} style={{ fontWeight: 500, fontSize: 11 }}>{en ? 'reduction by 10³' : 'reducción por 10³'}</PlotText>
        </Plot>
        <Legend
          items={[
            { label: en ? 'curvature $\\vb{v}^\\top\\mat{H}\\vb{v}$' : 'curvatura $\\vb{v}^\\top\\mat{H}\\vb{v}$', color: ROLE.model, kind: 'line' },
            { label: en ? 'descent with chosen step' : 'descenso con el paso elegido', color: 'var(--viz-5)', kind: 'line' },
            ...(showOpt ? [{ label: en ? 'optimal step' : 'paso óptimo', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}

function PathDot({ p }: { p: Vec2 }) {
  const { sx, sy, xDomain, yDomain } = usePlot();
  if (p[0] < xDomain[0] || p[0] > xDomain[1] || p[1] < yDomain[0] || p[1] > yDomain[1]) return null;
  return <circle cx={Math.round(sx(p[0]) * 100) / 100} cy={Math.round(sy(p[1]) * 100) / 100} r={2.6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1} />;
}
