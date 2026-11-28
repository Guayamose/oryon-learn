import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  Draggable,
  Contours,
  Parametric,
  FunctionGraph,
  PointMark,
  Readout,
  Segmented,
  Slider,
  Legend,
  LiveTex,
  Callout,
  RichText,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, useElementWidth, dir, dot, nrm, perp, DEG } from './lib';

/*
  Interactivo 2 de m03-l06: el dial de la derivada direccional.
  Pregunta: ¿cómo depende la pendiente D_u f de la dirección u?
  El lector gira u alrededor de p. El punto magenta es (D_u f)·u: si f tiene parciales continuas, D_u f = ∇f·u y ese
  punto es la proyección de ∇f sobre la recta de u, así que recorre el círculo de diámetro [p, p + ∇f] (Tales). La
  gráfica inferior es ‖∇f‖ cos α: máximo alineado con ∇f, cero tangente a la curva de nivel, mínimo en −∇f.
  Con x²y/(x² + y²) en el origen todas las derivadas direccionales existen, pero la curva deja de ser un círculo:
  D_u f no es lineal en u y no hay gradiente que la represente.
*/

type Key = 'smooth' | 'nondiff';
const OPTS: { value: Key; label: string }[] = [
  { value: 'smooth', label: 'Suave' },
  { value: 'nondiff', label: 'No diferenciable' },
];

const fSmooth = (x: number, y: number) => 0.5 * (x * x + 3 * y * y) + Math.sin(x + y);
const gSmooth = (x: number, y: number): Vec2 => [x + Math.cos(x + y), 3 * y + Math.cos(x + y)];
const fND = (x: number, y: number) => {
  const r2 = x * x + y * y;
  return r2 === 0 ? 0 : (x * x * y) / r2;
};

const VIEW: Record<Key, { x: [number, number]; y: [number, number]; levels: number[]; kappa: number; R: number }> = {
  smooth: { x: [-1.9, 2.5], y: [-1.9, 2.1], levels: Array.from({ length: 40 }, (_, i) => -0.4 + 0.35 * i), kappa: 0.55, R: 1 },
  nondiff: { x: [-2, 2], y: [-2, 2], levels: [-0.9, -0.7, -0.5, -0.3, -0.15, 0.15, 0.3, 0.5, 0.7, 0.9], kappa: 3, R: 1.25 },
};
const P0: Vec2 = [0.35, 0.2];
const TH0 = 0.35;

export default function DirectionalDial({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('smooth');
  const [p, setP] = useState<Vec2>(P0);
  const [theta, setTheta] = useState(TH0);
  const [ref, w] = useElementWidth<HTMLDivElement>(640);
  const narrow = w < 560;
  const V = VIEW[key];
  const pc: Vec2 = key === 'smooth' ? p : [0, 0];
  const f = key === 'smooth' ? fSmooth : fND;
  const g: Vec2 = key === 'smooth' ? gSmooth(pc[0], pc[1]) : [0, 0];
  const gn = nrm(g);
  const u = dir(theta);

  // derivada direccional por el cociente incremental centrado, sin usar el gradiente
  const h = 1e-6;
  const Du = (t: number) => {
    const v = dir(t);
    return (f(pc[0] + h * v[0], pc[1] + h * v[1]) - f(pc[0] - h * v[0], pc[1] - h * v[1])) / (2 * h);
  };
  const du = Du(theta);
  const gu = dot(g, u);
  const alpha = gn > 1e-9 ? Math.acos(Math.max(-1, Math.min(1, gu / gn))) * DEG : null;
  const thetaG = Math.atan2(g[1], g[0]);

  const locusMax = useMemo(() => {
    let m = 0;
    for (let i = 0; i < 360; i++) m = Math.max(m, Math.abs(Du((i * Math.PI) / 180)));
    return Math.max(m, 0.1);
  }, [key, pc[0], pc[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const K = V.kappa;
  const tipG: Vec2 = [pc[0] + K * g[0], pc[1] + K * g[1]];
  const proj: Vec2 = [pc[0] + K * du * u[0], pc[1] + K * du * u[1]];
  const tang = gn > 1e-9 ? perp([g[0] / gn, g[1] / gn]) : ([1, 0] as Vec2);
  const deg = ((theta * DEG) % 360 + 360) % 360;

  const status = (() => {
    if (key === 'nondiff')
      return {
        tone: 'warn' as const,
        text: en ? 'Here $\\grad f(\\vb{0}) = \\vb{0}$, so $\\grad f \\cdot \\vb{u} = 0$ in every direction, but $D_{\\vb{u}} f(\\vb{0}) = u_1^2 u_2$ is not zero. The magenta curve is not a circle: $D_{\\vb{u}} f$ is not linear in $\\vb{u}$.' : 'Aquí $\\grad f(\\vb{0}) = \\vb{0}$, así que $\\grad f \\cdot \\vb{u} = 0$ en todas las direcciones, pero $D_{\\vb{u}} f(\\vb{0}) = u_1^2 u_2$ no es cero. La curva magenta no es un círculo: $D_{\\vb{u}} f$ no es lineal en $\\vb{u}$.',
      };
    if (alpha !== null && Math.abs(alpha - 90) < 1.2) return { tone: 'info' as const, text: en ? '$\\vb{u}$ is tangent to the level curve: $D_{\\vb{u}} f = 0$.' : '$\\vb{u}$ es tangente a la curva de nivel: $D_{\\vb{u}} f = 0$.' };
    if (alpha !== null && alpha < 1.2) return { tone: 'good' as const, text: en ? '$\\vb{u}$ points along $\\grad f$: slope is maximal, $\\norm{\\grad f}$.' : '$\\vb{u}$ apunta como $\\grad f$: la pendiente es la máxima, $\\norm{\\grad f}$.' };
    if (alpha !== null && alpha > 178.8) return { tone: 'good' as const, text: en ? '$\\vb{u}$ points along $-\\grad f$: slope is minimal, $-\\norm{\\grad f}$.' : '$\\vb{u}$ apunta como $-\\grad f$: la pendiente es la mínima, $-\\norm{\\grad f}$.' };
    return null;
  })();

  const snap = (t: number) => {
    if (gn < 1e-9) return t;
    for (const target of [thetaG, thetaG + Math.PI, thetaG + Math.PI / 2, thetaG - Math.PI / 2]) {
      const d = Math.atan2(Math.sin(t - target), Math.cos(t - target));
      if (Math.abs(d) < 0.03) return target;
    }
    return t;
  };

  const yMax = Math.max(locusMax, gn) * 1.25;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setP(P0);
        setTheta(TH0);
      }}
      hint={en ? 'Rotate $\\vb{u}$ by dragging its tip around the dial (or with the slider). For the smooth function you can also move $\\vb{p}$.' : 'Gira $\\vb{u}$ arrastrando su punta por el dial (o con el deslizador). En la función suave también puedes mover $\\vb{p}$.'}
      controls={
        <>
          <Segmented
            label={en ? 'Function' : 'Función'}
            options={en ? OPTS.map((o) => ({ ...o, label: o.value === 'smooth' ? 'Smooth' : 'Nondifferentiable' })) : OPTS}
            value={key}
            onChange={(k) => {
              setKey(k);
              setTheta(TH0);
            }}
          />
          <Slider label={en ? 'Angle of $\\vb{u}$' : 'Ángulo de $\\vb{u}$'} value={deg} min={0} max={359} step={1} onChange={(v) => setTheta(snap(v / DEG))} format={(v) => `${v.toFixed(0)}°`} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={key === 'smooth' ? 'f(x, y) = \\tfrac12(x^2 + 3y^2) + \\sin(x + y)' : 'f(x, y) = \\dfrac{x^2 y}{x^2 + y^2},\\ f(\\vb{0}) = 0'} />
          <Readout label={en ? '$D_{\\vb{u}} f$ (difference quotient)' : '$D_{\\vb{u}} f$ (cociente incremental)'} value={num(du, 4)} color={ROLE.w} emphasis />
          <Readout label="$\grad f \cdot \vb{u}$" value={num(gu, 4)} color={ROLE.u} />
          <Readout label="$\norm{\grad f}$" value={num(gn, 4)} />
          {alpha !== null && <Readout label={en ? 'Angle $\\alpha$ between $\\vb{u}$ and $\\grad f$' : 'Ángulo $\\alpha$ entre $\\vb{u}$ y $\\grad f$'} value={`${num(alpha, 1)}°`} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref}>
        <Plot x={V.x} y={V.y} height={narrow ? 320 : 380} grid={false} ticks={!narrow} ariaLabel={en ? 'Direction dial around p with directional-derivative curve' : 'Dial de direcciones alrededor de p con la curva de las derivadas direccionales'}>
          <Contours f={f} levels={V.levels} color="var(--ink-3)" width={0.85} resolution={130} />
          {gn > 1e-9 && <Segment from={[pc[0] - 1.6 * tang[0], pc[1] - 1.6 * tang[1]]} to={[pc[0] + 1.6 * tang[0], pc[1] + 1.6 * tang[1]]} color="var(--accent)" width={1.5} dashed />}
          <Parametric f={(t) => [pc[0] + V.R * Math.cos(t), pc[1] + V.R * Math.sin(t)]} color="var(--ink-3)" width={1} dashed />
          <Parametric f={(t) => { const d = Du(t); return [pc[0] + K * d * Math.cos(t), pc[1] + K * d * Math.sin(t)]; }} t={[0, Math.PI]} samples={360} color={ROLE.w} width={2.2} />
          {gn > 1e-9 && <Arrow from={pc} to={tipG} color={ROLE.u} width={2.6} label="\grad f" labelOffset={[6, -18]} />}
          {gn > 1e-9 && <Segment from={tipG} to={proj} color="var(--ink-3)" width={1} dashed />}
          <Arrow from={pc} to={[pc[0] + V.R * u[0], pc[1] + V.R * u[1]]} color={ROLE.v} width={2.4} />
          <Segment from={pc} to={proj} color={ROLE.w} width={4} opacity={0.35} />
          <PointMark at={proj} color={ROLE.w} r={5.5} />
          {key === 'smooth' && <Draggable value={p} onChange={(q) => setP([Math.max(-1.2, Math.min(1.6, q[0])), Math.max(-1.2, Math.min(1.4, q[1]))])} color="var(--ink)" r={6} label="\vb{p}" labelOffset={[-22, 14]} name={en ? 'point p' : 'punto p'} />}
          {key === 'nondiff' && <PointMark at={[0, 0]} color="var(--ink)" r={5} />}
          <Draggable
            value={[pc[0] + V.R * u[0], pc[1] + V.R * u[1]]}
            onChange={(q) => setTheta(snap(Math.atan2(q[1] - pc[1], q[0] - pc[0])))}
            constrain={(q) => {
              const d: Vec2 = [q[0] - pc[0], q[1] - pc[1]];
              const n = nrm(d) || 1;
              return [pc[0] + (V.R * d[0]) / n, pc[1] + (V.R * d[1]) / n];
            }}
            color={ROLE.v}
            r={7}
            label="\vb{u}"
            labelOffset={u[0] >= 0 ? [10, -12] : [-26, -12]}
            name={en ? 'direction u' : 'dirección u'}
          />
        </Plot>
        <div style={{ marginTop: 6 }}>
          <Legend
            items={[
              { label: en ? 'unit direction $\\vb{u}$' : 'dirección unitaria $\\vb{u}$', color: ROLE.v, kind: 'arrow' },
              { label: `$${K}\\,\\grad f$`, color: ROLE.u, kind: 'arrow' },
              { label: en ? `$${K}\\,(D_{\\vb{u}} f)\\,\\vb{u}$ as $\\vb{u}$ rotates` : `$${K}\\,(D_{\\vb{u}} f)\\,\\vb{u}$ al girar $\\vb{u}$`, color: ROLE.w, kind: 'line' },
              { label: en ? 'tangent to level curve' : 'tangente a la curva de nivel', color: 'var(--accent)', kind: 'dash' },
            ]}
          />
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? '$D_{\\vb{u}} f$ (magenta) and $\\grad f \\cdot \\vb{u}$ (blue dashed) versus angle of $\\vb{u}$' : '$D_{\\vb{u}} f$ (magenta) y $\\grad f \\cdot \\vb{u}$ (azul, discontinua) según el ángulo de $\\vb{u}$'} />
        </div>
        <Plot x={[0, 360]} y={[-yMax, yMax]} equal={false} height={narrow ? 130 : 150} grid={false} axes={false} ticks={false} margin={{ left: 10, right: 10, top: 6, bottom: 4 }} ariaLabel={en ? 'Directional derivative versus angle' : 'Derivada direccional en función del ángulo'}>
          {[0, 90, 180, 270, 360].map((d) => (
            <g key={d}>
              <Segment from={[d, -yMax * 0.82]} to={[d, yMax]} color="var(--viz-grid)" width={1} />
              <PlotText at={[d, -yMax * 0.92]} anchor={d === 0 ? 'start' : d === 360 ? 'end' : 'middle'} offset={[d === 0 ? 3 : d === 360 ? -3 : 0, 0]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                {`${d}°`}
              </PlotText>
            </g>
          ))}
          <Segment from={[0, 0]} to={[360, 0]} color="var(--viz-axis)" width={1.25} />
          <FunctionGraph f={(d) => dot(g, dir(d / DEG))} color={ROLE.u} width={1.6} dashed />
          <FunctionGraph f={(d) => Du(d / DEG)} color={ROLE.w} width={2.2} />
          <PointMark at={[deg, du]} color={ROLE.w} r={5} />
        </Plot>
      </div>
    </Widget>
  );
}
