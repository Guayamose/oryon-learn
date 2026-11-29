import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Polygon,
  Segment,
  InfiniteLine,
  PointMark,
  Slider,
  Segmented,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  ControlGroup,
  ROLE,
  num,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { steepest, unitBall, PlotText, type NormKind, type NormSpec } from './lib';

/*
  Interactivo 1 de m06-l26: la bola de la norma decide la dirección.
  Pregunta: si «más pronunciado» depende de cómo se mide la longitud del paso, ¿qué dirección elige cada norma?
  El lector arrastra el gradiente g y elige la norma. Se dibuja la bola unidad, las rectas de nivel del modelo
  lineal ⟨g, d⟩ y el punto de la bola donde ese modelo es mínimo (donde la recta de nivel −‖g‖_* la toca).
  ℓ2 da −g/‖g‖, ℓ∞ da −sign(g), ℓ1 mueve una sola coordenada y la elíptica da el gradiente precondicionado.
*/

const G0: Vec2 = [1.5, 0.6];
const R = 2.5;
const DEG = 180 / Math.PI;

const OPTIONS: { value: NormKind; label: string }[] = [
  { value: 'l2', label: 'ℓ2' },
  { value: 'linf', label: 'ℓ∞' },
  { value: 'l1', label: 'ℓ1' },
  { value: 'lp', label: 'ℓp' },
  { value: 'ell', label: 'Elíptica' },
];

const NAME: Record<NormKind, string> = {
  l2: 'Descenso por gradiente: $-\\vb{g}/\\norm{\\vb{g}}_2$',
  linf: 'Descenso por signo: $-\\operatorname{sign}(\\vb{g})$',
  l1: 'Coordenada voraz: solo se mueve la de mayor $\\abs{g_i}$',
  lp: 'Intermedio: $d_i \\propto -\\operatorname{sign}(g_i)\\abs{g_i}^{q-1}$',
  ell: 'Gradiente precondicionado: $-\\mat{P}\\inv\\vb{g}/\\norm{\\vb{g}}_{\\mat{P}\\inv}$',
};

const DUAL_TEX: Record<NormKind, string> = {
  l2: '\\norm{\\vb{g}}_* = \\norm{\\vb{g}}_2',
  linf: '\\norm{\\vb{g}}_* = \\norm{\\vb{g}}_1 = \\abs{g_1} + \\abs{g_2}',
  l1: '\\norm{\\vb{g}}_* = \\norm{\\vb{g}}_\\infty = \\max_i \\abs{g_i}',
  lp: '\\norm{\\vb{g}}_* = \\norm{\\vb{g}}_q,\\ \\tfrac1p + \\tfrac1q = 1',
  ell: '\\norm{\\vb{g}}_* = \\sqrt{\\vb{g}\\T\\mat{P}\\inv\\vb{g}}',
};

export default function NormBallSteepest({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [g, setG] = useState<Vec2>(G0);
  const [kind, setKind] = useState<NormKind>('linf');
  const [p, setP] = useState(3);
  const [kappa, setKappa] = useState(4);
  const [angDeg, setAngDeg] = useState(30);
  const narrow = useNarrow();

  const spec: NormSpec = { kind, p, kappa, angle: angDeg / DEG };
  const ball = useMemo(() => unitBall(spec), [kind, p, kappa, angDeg]); // eslint-disable-line react-hooks/exhaustive-deps
  const st = steepest(g, spec);
  const ng = Math.hypot(g[0], g[1]);
  const gu: Vec2 = ng > 1e-9 ? [g[0] / ng, g[1] / ng] : [1, 0];
  const perp: Vec2 = [-gu[1], gu[0]];
  const eu: Vec2 = [-gu[0], -gu[1]];
  // ángulo entre d* y −g
  const dn = Math.hypot(st.d[0], st.d[1]);
  const cosA = dn > 1e-9 ? (st.d[0] * eu[0] + st.d[1] * eu[1]) / dn : 1;
  const angle = Math.acos(Math.max(-1, Math.min(1, cosA))) * DEG;
  // rectas de nivel ⟨g, d⟩ = c: puntos de la recta perpendicular a g a distancia c/‖g‖ del origen
  const levels = [-2, -1, 0, 1, 2].map((t) => t * 0.75);
  const tangentAt: Vec2 = [(-st.dual / ng) * gu[0], (-st.dual / ng) * gu[1]];

  // imán: cerca de un empate (ℓ1) o de un eje (ℓ∞), se coloca exactamente encima para ver la arista óptima
  const snap = (q: Vec2): Vec2 => {
    const n = Math.hypot(q[0], q[1]);
    if (n < 0.15) return q;
    if (kind === 'linf') {
      if (Math.abs(q[0]) < 0.05 * n) return [0, q[1]];
      if (Math.abs(q[1]) < 0.05 * n) return [q[0], 0];
    }
    if (kind === 'l1' && Math.abs(Math.abs(q[0]) - Math.abs(q[1])) < 0.05 * n) {
      const m = (Math.abs(q[0]) + Math.abs(q[1])) / 2;
      return [Math.sign(q[0]) * m, Math.sign(q[1]) * m];
    }
    return q;
  };

  const ballColor = 'var(--viz-7)';
  const dColor = ROLE.w;
  const plotH = narrow ? 330 : 430;

  const status = st.face
    ? {
        tone: 'info' as const,
        text:
          kind === 'l1'
            ? (en ? "Tie $\\abs{g_1} = \\abs{g_2}$: the entire highlighted edge is optimal. The level line touches a whole side of the ball, not a vertex." : 'Empate $\\abs{g_1} = \\abs{g_2}$: toda la arista resaltada es óptima. La recta de nivel se apoya en un lado entero de la bola, no en un vértice.')
            : (en ? "One gradient coordinate is zero: its sign is undefined and the entire highlighted edge is optimal." : 'Una coordenada del gradiente es nula: su signo no está definido y toda la arista resaltada es óptima.'),
      }
    : kind === 'linf'
      ? { tone: 'good' as const, text: (en ? "The optimum is always a vertex $(\\pm1, \\pm1)$: only the sign of each coordinate matters, not its magnitude." : 'El óptimo es siempre un vértice $(\\pm1, \\pm1)$: solo importa el signo de cada coordenada, no su tamaño.') }
      : kind === 'l1'
        ? { tone: 'good' as const, text: (en ? "The optimum is a vertex $\\pm\\vb{e}_i$: the step moves only the coordinate with largest $\\abs{g_i}$." : 'El óptimo es un vértice $\\pm\\vb{e}_i$: el paso mueve una sola coordenada, la de mayor $\\abs{g_i}$.') }
        : null;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setG(G0);
        setKind('linf');
        setP(3);
        setKappa(4);
        setAngDeg(30);
      }}
      hint={en ? "Drag the tip of $\\vb{g}$ and change the norm. The optimal direction is the ball point first touched by the lowest level line of $\\inner{\\vb{g}}{\\vb{d}}$." : String.raw`Arrastra la punta de $\vb{g}$ y cambia de norma. La dirección óptima es el punto de la bola que toca primero la recta de nivel más baja de $\inner{\vb{g}}{\vb{d}}$.`}
      controls={
        <>
          <Segmented label={en ? "Step norm" : "Norma del paso"} value={kind} options={en ? OPTIONS.map(option => ({ ...option, label: option.value === 'ell' ? 'Elliptical' : option.label })) : OPTIONS} onChange={setKind} />
          {kind === 'lp' && <Slider label={en ? "Exponent $p$" : "Exponente $p$"} value={p} min={1.1} max={12} step={0.1} onChange={setP} format={(v) => num(v, 1)} color={ballColor} />}
          {kind === 'ell' && (
            <ControlGroup title={en ? "Ellipse shape" : "Forma de la elipse"}>
              <Slider label={en ? "Elongation $\\kappa$" : String.raw`Alargamiento $\kappa$`} value={kappa} min={1} max={6} step={0.1} onChange={setKappa} format={(v) => num(v, 1)} color={ballColor} />
              <Slider label={en ? "Long-axis rotation" : "Giro del eje largo"} value={angDeg} min={0} max={180} step={1} onChange={setAngDeg} format={(v) => `${num(v, 0)}°`} color={ballColor} />
            </ControlGroup>
          )}
          <LiveTex tex={DUAL_TEX[kind]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Dual norm $\\norm{\\vb{g}}_*$" : String.raw`Norma dual $\norm{\vb{g}}_*$`} value={num(st.dual, 3)} emphasis />
          <Readout label="$\min_{\norm{\vb{d}} \le 1}\inner{\vb{g}}{\vb{d}}$" value={num(-st.dual, 3)} />
          <Readout label={en ? "Direction $\\vb{d}^\\star$" : String.raw`Dirección $\vb{d}^\star$`} value={`(${num(st.d[0], 2)}, ${num(st.d[1], 2)})`} color={dColor} />
          <Readout label={en ? "Angle between $\\vb{d}^\\star$ and $-\\vb{g}$" : String.raw`Ángulo entre $\vb{d}^\star$ y $-\vb{g}$`} value={`${num(angle, 1)}°`} />
          <Readout label={en ? "$\\norm{\\vb{g}}_2$, for comparison" : String.raw`$\norm{\vb{g}}_2$, para comparar`} value={num(ng, 3)} />
          <Callout tone="info">
            <RichText text={en ? NAME[kind].replace('Descenso por gradiente:', 'Gradient descent:').replace('Descenso por signo:', 'Sign descent:').replace('Coordenada voraz: solo se mueve la de mayor', 'Greedy coordinate: move only the largest').replace('Intermedio:', 'Intermediate:').replace('Gradiente precondicionado:', 'Preconditioned gradient:') : NAME[kind]} />
          </Callout>
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-R, R]} y={[-R, R]} height={plotH} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Unit ball of selected norm, gradient, and steepest descent direction" : "Bola unidad de la norma elegida, gradiente y dirección de descenso más pronunciado"}>
        {/* rectas de nivel del modelo lineal ⟨g, d⟩ = c */}
        {ng > 1e-6 &&
          levels.map((c) => (
            <InfiniteLine key={c} point={[(c / ng) * gu[0] * ng, (c / ng) * gu[1] * ng]} direction={perp} color="var(--ink-3)" width={1} opacity={0.35} dashed />
          ))}
        <Polygon points={ball} fill={ballColor} fillOpacity={0.1} stroke={ballColor} width={2} />
        {/* recta de nivel tangente: ⟨g, d⟩ = −‖g‖_* */}
        {ng > 1e-6 && <InfiniteLine point={tangentAt} direction={perp} color={dColor} width={1.75} opacity={0.75} />}
        {st.face && <Segment from={st.face[0]} to={st.face[1]} color={dColor} width={6} opacity={0.45} />}
        {/* dirección euclídea para comparar */}
        <Arrow to={eu} color="var(--ink-3)" width={1.75} dashed />
        <Arrow to={st.d} color={dColor} width={3.25} label="\vb{d}^\star" labelOffset={st.d[0] >= 0 ? [8, -18] : [-34, -18]} />
        <PointMark at={st.d} color={dColor} r={4} />
        <Arrow to={g} color={ROLE.u} width={2.75} />
        <Draggable value={g} onChange={(q) => setG(snap(q))} color={ROLE.u} r={7} label="\vb{g}" labelOffset={g[0] >= 0 ? [10, -16] : [-26, -16]} name={en ? "gradient g" : "gradiente g"} constrain={(q) => [Math.max(-R + 0.1, Math.min(R - 0.1, q[0])), Math.max(-R + 0.1, Math.min(R - 0.1, q[1]))]} />
        {!narrow && ng > 1e-6 && (
          <PlotText at={[tangentAt[0] + perp[0] * 1.55, tangentAt[1] + perp[1] * 1.55]} offset={[0, -10]} style={{ fill: 'var(--viz-5)' }}>
            {`⟨g, d⟩ = −${num(st.dual, 2)}`}
          </PlotText>
        )}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: (en ? "unit ball $\\{\\norm{\\vb{d}} \\le 1\\}$" : 'bola unidad $\\{\\norm{\\vb{d}} \\le 1\\}$'), color: ballColor, kind: 'area' },
            { label: (en ? "gradient $\\vb{g}$" : 'gradiente $\\vb{g}$'), color: ROLE.u, kind: 'arrow' },
            { label: (en ? "optimal step $\\vb{d}^\\star$ and its level line" : 'paso óptimo $\\vb{d}^\\star$ y su recta de nivel'), color: dColor, kind: 'arrow' },
            { label: (en ? "Euclidean direction $-\\vb{g}/\\norm{\\vb{g}}_2$" : 'dirección euclídea $-\\vb{g}/\\norm{\\vb{g}}_2$'), color: 'var(--ink-3)', kind: 'arrow' },
            { label: (en ? "level lines of $\\inner{\\vb{g}}{\\vb{d}}$" : 'rectas de nivel de $\\inner{\\vb{g}}{\\vb{d}}$'), color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
