import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  Polygon,
  Curve,
  Contours,
  DraggableVector,
  Draggable,
  PointMark,
  MatrixInput,
  Readout,
  Segmented,
  Select,
  ControlGroup,
  Legend,
  LiveTex,
  Callout,
  RichText,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { ClientOnly, useElementWidth, steepest, dualNorm, unitBall, chol2, solve2, dot, nrm, perp, tn, DEG, type NormKey, type Sym2 } from './lib';

/*
  Interactivo 4 de m03-l06: máximo descenso según la norma.
  Pregunta: ¿«la dirección de máximo descenso» es −∇f siempre?
  Izquierda: el gradiente g (arrastrable) define la función lineal d ↦ g·d, cuyas rectas de nivel son perpendiculares
  a g. La dirección de máximo descenso para una norma es el punto de su bola unidad que alcanza el valor más bajo:
  el punto donde la bola toca el semiplano g·d ≤ −‖g‖_*. Con ℓ2 sale −g/‖g‖; con ℓ∞, −sign(g) (signSGD); con ℓ1, una
  sola coordenada (descenso por coordenadas); con la norma de Mahalanobis de P, −P⁻¹g normalizado (precondicionado).
  Derecha: máximo descenso con búsqueda lineal exacta en una cuadrática mal condicionada, con la norma elegida.
*/

const NORMS: { value: NormKey; label: string }[] = [
  { value: 'l2', label: '$\\ell_2$' },
  { value: 'linf', label: '$\\ell_\\infty$' },
  { value: 'l1', label: '$\\ell_1$' },
  { value: 'P', label: 'Mahalanobis' },
];

// cuadrática de la derecha: A = R(30°) diag(1, 12) R(30°)ᵀ
const TH = Math.PI / 6;
const A: Sym2 = (() => {
  const c = Math.cos(TH);
  const s = Math.sin(TH);
  const l1 = 1;
  const l2 = 12;
  return [
    [l1 * c * c + l2 * s * s, (l1 - l2) * c * s],
    [(l1 - l2) * c * s, l1 * s * s + l2 * c * c],
  ];
})();
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const A_R: Sym2 = [
  [r3(A[0][0]), r3(A[0][1])],
  [r3(A[1][0]), r3(A[1][1])],
];

type PKey = 'A' | 'diagA' | 'diag14' | 'custom';
const P_PRESETS: Record<Exclude<PKey, 'custom'>, { label: string; P: Sym2 }> = {
  A: { label: 'P = A (la curvatura)', P: A_R },
  diagA: { label: 'P = diag(A)', P: [[A_R[0][0], 0], [0, A_R[1][1]]] },
  diag14: { label: 'P = diag(1, 4)', P: [[1, 0], [0, 4]] },
};

const fq = (x: Vec2) => 0.5 * (A[0][0] * x[0] * x[0] + 2 * A[0][1] * x[0] * x[1] + A[1][1] * x[1] * x[1]);
const gq = (x: Vec2): Vec2 => [A[0][0] * x[0] + A[0][1] * x[1], A[1][0] * x[0] + A[1][1] * x[1]];
const qd = (d: Vec2) => d[0] * (A[0][0] * d[0] + A[0][1] * d[1]) + d[1] * (A[1][0] * d[0] + A[1][1] * d[1]);
const QLEVELS = Array.from({ length: 14 }, (_, i) => 0.01 * 2 ** i);

const G0: Vec2 = [1.3, 0.55];
const X0: Vec2 = [2, 2];

function trajectory(key: NormKey, P: Sym2, x0: Vec2, maxSteps = 80) {
  const pts: Vec2[] = [x0];
  let x = x0;
  const f0 = fq(x0);
  let steps: number | null = null;
  for (let k = 0; k < maxSteps; k++) {
    if (fq(x) <= 1e-6 * f0) {
      steps = k;
      break;
    }
    const g = gq(x);
    const d = steepest(key, g, P);
    const curv = qd(d);
    if (!(curv > 0)) break;
    const t = -dot(g, d) / curv; // búsqueda lineal exacta
    x = [x[0] + t * d[0], x[1] + t * d[1]];
    pts.push(x);
  }
  if (steps === null && fq(x) <= 1e-6 * f0) steps = pts.length - 1;
  return { pts, steps };
}

export default function SteepestDescentByNorm({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<NormKey>('l2');
  const [g, setG] = useState<Vec2>(G0);
  const [pKey, setPKey] = useState<PKey>('A');
  const [P, setP] = useState<Sym2>(P_PRESETS.A.P);
  const [x0, setX0] = useState<Vec2>(X0);
  const [ref, w] = useElementWidth<HTMLDivElement>(720);
  const narrow = w < 620;

  const PD = chol2(P) !== null;
  const Peff: Sym2 = PD ? P : [[1, 0], [0, 1]];
  const effKey: NormKey = key === 'P' && !PD ? 'l2' : key;

  const gn2 = nrm(g);
  const dstar = gn2 > 1e-9 ? steepest(effKey, g, Peff) : ([0, 0] as Vec2);
  const dual = dualNorm(effKey, g, Peff);
  const slope = dot(g, dstar);
  const ball = useMemo(() => unitBall(effKey, Peff), [effKey, Peff[0][0], Peff[0][1], Peff[1][1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const angle = gn2 > 1e-9 ? Math.acos(Math.max(-1, Math.min(1, -dot(g, dstar) / (gn2 * (nrm(dstar) || 1))))) * DEG : 0;

  // semiplano g·d ≤ −‖g‖_*: punto de la recta frontera más cercano al origen y dirección de la recta
  const ghat: Vec2 = gn2 > 1e-9 ? [g[0] / gn2, g[1] / gn2] : [1, 0];
  const base: Vec2 = [(-dual * ghat[0]) / gn2 || 0, (-dual * ghat[1]) / gn2 || 0];
  const tline = perp(ghat);
  const B = 12;
  const half: Vec2[] = [
    [base[0] + B * tline[0], base[1] + B * tline[1]],
    [base[0] - B * tline[0], base[1] - B * tline[1]],
    [base[0] - B * tline[0] - B * ghat[0], base[1] - B * tline[1] - B * ghat[1]],
    [base[0] + B * tline[0] - B * ghat[0], base[1] + B * tline[1] - B * ghat[1]],
  ];
  // rectas de nivel de d ↦ g·d (valores múltiplos de ‖g‖_*/2)
  const levelLines = gn2 > 1e-9 ? [-1, -0.5, 0, 0.5, 1].map((k) => k * dual) : [];

  const tie =
    gn2 > 1e-9 &&
    ((effKey === 'l1' && Math.abs(Math.abs(g[0]) - Math.abs(g[1])) < 0.02 * gn2) || (effKey === 'linf' && Math.min(Math.abs(g[0]), Math.abs(g[1])) < 0.02 * gn2));

  const traj = useMemo(() => trajectory(effKey, Peff, x0), [effKey, Peff[0][0], Peff[0][1], Peff[1][1], x0[0], x0[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const trajL2 = useMemo(() => trajectory('l2', Peff, x0), [x0[0], x0[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const formula = {
    l2: '\\vb{d}^\\star = -\\grad f/\\norm{\\grad f}_2,\\quad \\norm{\\grad f}_* = \\norm{\\grad f}_2',
    linf: '\\vb{d}^\\star = -\\operatorname{sign}(\\grad f),\\quad \\norm{\\grad f}_* = \\norm{\\grad f}_1',
    l1: '\\vb{d}^\\star = -\\operatorname{sign}(\\partial_i f)\\,\\vb{e}_i,\\ i = \\argmax_j \\abs{\\partial_j f},\\quad \\norm{\\grad f}_* = \\norm{\\grad f}_\\infty',
    P: '\\vb{d}^\\star = -\\frac{\\mat{P}\\inv\\grad f}{\\sqrt{\\grad f\\T\\mat{P}\\inv\\grad f}},\\quad \\norm{\\grad f}_* = \\norm{\\grad f}_{\\mat{P}\\inv}',
  }[effKey];
  const dualName = { l2: '$\\norm{\\grad f}_2$', linf: '$\\norm{\\grad f}_1$', l1: '$\\norm{\\grad f}_\\infty$', P: '$\\sqrt{\\grad f\\T\\mat{P}\\inv\\grad f}$' }[effKey];

  const onMatrix = (m: number[][]) => {
    // simétrica: la entrada fuera de la diagonal que haya cambiado se copia en la otra
    const off = m[0][1] !== P[0][1] ? m[0][1] : m[1][0];
    setP([
      [m[0][0], off],
      [off, m[1][1]],
    ]);
    setPKey('custom');
  };

  const pd = solve2(Peff, g);
  const plotH = narrow ? 300 : 340;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setKey('l2');
        setG(G0);
        setPKey('A');
        setP(P_PRESETS.A.P);
        setX0(X0);
      }}
      hint={en ? 'Drag the tip of $\\grad f$ and change the norm. In the second panel, drag the initial point and compare trajectories.' : 'Arrastra la punta de $\\grad f$ y cambia de norma. En el segundo panel, arrastra el punto inicial y compara las trayectorias.'}
      controls={
        <>
          <Segmented label={en ? 'Norm' : 'Norma'} options={NORMS} value={key} onChange={setKey} />
          {key === 'P' && (
            <ControlGroup title={en ? 'Matrix $\\mat{P}$ (symmetric positive definite)' : 'Matriz $\\mat{P}$ (simétrica, definida positiva)'}>
              <Select
                label={en ? 'Examples' : 'Ejemplos'}
                value={pKey}
                options={[
                  ...(Object.keys(P_PRESETS) as Exclude<PKey, 'custom'>[]).map((k) => ({ value: k as PKey, label: en ? P_PRESETS[k].label.replace('la curvatura', 'curvature') : P_PRESETS[k].label })),
                  { value: 'custom' as PKey, label: en ? 'Custom' : 'Personalizada' },
                ]}
                onChange={(k) => {
                  setPKey(k);
                  if (k !== 'custom') setP(P_PRESETS[k].P);
                }}
              />
              <ClientOnly minHeight={64}>
                <MatrixInput value={P} onChange={onMatrix} step={0.1} name="P" />
              </ClientOnly>
            </ControlGroup>
          )}
        </>
      }
      readouts={
        <>
          <LiveTex tex={formula} />
          <Readout label="$\grad f$" value={`(${num(g[0], 2)}, ${num(g[1], 2)})`} color={ROLE.u} />
          <Readout label="$\vb{d}^\star$" value={`(${num(dstar[0], 3)}, ${num(dstar[1], 3)})`} color={ROLE.w} />
          <Readout label={`${en ? 'Slope' : 'Pendiente'} $\\grad f\\cdot\\vb{d}^\\star = -${dualName.slice(1, -1)}$`} value={num(slope, 3)} emphasis />
          <Readout label={en ? 'Angle between $\\vb{d}^\\star$ and $-\\grad f$' : 'Ángulo entre $\\vb{d}^\\star$ y $-\\grad f$'} value={`${num(angle, 1)}°`} />
          {effKey === 'P' && <Readout label="$\mat{P}\inv\grad f$" value={`(${num(pd[0], 3)}, ${num(pd[1], 3)})`} />}
          <Readout label={en ? 'Steps to $f \\le 10^{-6} f(\\vb{x}_0)$' : 'Pasos hasta $f \\le 10^{-6} f(\\vb{x}_0)$'} value={traj.steps === null ? (en ? 'more than 80' : 'más de 80') : String(traj.steps)} />
          {key === 'P' && !PD && (
            <Callout tone="warn">
              <RichText text={en ? '$\\mat{P}$ is not positive definite: $\\sqrt{\\vb{d}\\T\\mat{P}\\vb{d}}$ is not a norm. Showing $\\ell_2$.' : '$\\mat{P}$ no es definida positiva: $\\sqrt{\\vb{d}\\T\\mat{P}\\vb{d}}$ no es una norma. Se muestra $\\ell_2$.'} />
            </Callout>
          )}
          {tie && (
            <Callout tone="info">
              <RichText text={en ? 'Tie: an entire side of the ball touches the half-plane, and all its points are steepest-descent directions. One is shown.' : 'Empate: un lado entero de la bola toca el semiplano y todos sus puntos son direcciones de máximo descenso. Se dibuja una de ellas.'} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? 'Unit ball and half-plane $\\grad f\\cdot\\vb{d} \\le -\\norm{\\grad f}_*$' : 'Bola unidad y semiplano $\\grad f\\cdot\\vb{d} \\le -\\norm{\\grad f}_*$'} />
          </div>
          <Plot x={[-2.2, 2.2]} y={[-2.2, 2.2]} height={plotH} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? 'Norm unit ball and steepest descent direction' : 'Bola unidad de la norma y dirección de máximo descenso'}>
            {gn2 > 1e-9 && <Polygon points={half} fill="var(--accent)" fillOpacity={0.1} />}
            {levelLines.map((c, i) => {
              const b: Vec2 = [(c * ghat[0]) / gn2, (c * ghat[1]) / gn2];
              return <Segment key={i} from={[b[0] - B * tline[0], b[1] - B * tline[1]]} to={[b[0] + B * tline[0], b[1] + B * tline[1]]} color="var(--ink-3)" width={0.8} dashed opacity={0.6} />;
            })}
            {gn2 > 1e-9 && <Segment from={[base[0] - B * tline[0], base[1] - B * tline[1]]} to={[base[0] + B * tline[0], base[1] + B * tline[1]]} color="var(--accent)" width={1.8} />}
            <Polygon points={ball} fill="var(--ink-3)" fillOpacity={0.14} stroke="var(--ink-2)" width={1.6} />
            {effKey !== 'l2' && gn2 > 1e-9 && <Arrow to={[-ghat[0], -ghat[1]]} color="var(--ink-3)" width={1.6} dashed headSize={7} />}
            {gn2 > 1e-9 && <Arrow to={dstar} color={ROLE.w} width={3} label="\vb{d}^\star" labelOffset={dstar[0] >= 0 ? [6, 10] : [-34, 10]} />}
            {gn2 > 1e-9 && <PointMark at={dstar} color={ROLE.w} r={4.5} />}
            <DraggableVector value={g} onChange={(v) => setG([Math.max(-2.1, Math.min(2.1, v[0])), Math.max(-2.1, Math.min(2.1, v[1]))])} color={ROLE.u} label="\grad f" name={en ? 'gradient' : 'gradiente'} />
          </Plot>
          <div style={{ marginTop: 6 }}>
            <Legend
              items={[
                { label: en ? 'unit ball $\\norm{\\vb{d}} \\le 1$' : 'bola unidad $\\norm{\\vb{d}} \\le 1$', color: 'var(--ink-2)', kind: 'area' },
                { label: en ? 'steepest descent direction' : 'dirección de máximo descenso', color: ROLE.w, kind: 'arrow' },
                ...(effKey !== 'l2' ? [{ label: '$-\\grad f/\\norm{\\grad f}_2$', color: 'var(--ink-3)', kind: 'dash' as const }] : []),
                { label: en ? 'line $\\grad f\\cdot\\vb{d} = -\\norm{\\grad f}_*$' : 'recta $\\grad f\\cdot\\vb{d} = -\\norm{\\grad f}_*$', color: 'var(--accent)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? `Steepest descent with exact line search on $f = \\tfrac12\\vb{x}\\T\\mat{A}\\vb{x}$, $\\kappa(\\mat{A}) = 12$` : `Máximo descenso con búsqueda lineal exacta en $f = \\tfrac12\\vb{x}\\T\\mat{A}\\vb{x}$, $\\kappa(\\mat{A}) = 12$`} />
          </div>
          <Plot x={[-3, 3]} y={[-3, 3]} height={plotH} grid={false} ticks={!narrow} ariaLabel={en ? 'Steepest descent trajectory on a quadratic' : 'Trayectoria del máximo descenso en una cuadrática'}>
            <Contours f={(x, y) => fq([x, y])} levels={QLEVELS} color="var(--ink-3)" width={0.85} resolution={120} />
            {effKey !== 'l2' && <Curve points={trajL2.pts} color="var(--ink-3)" width={1.3} dashed />}
            <Curve points={traj.pts} color={ROLE.w} width={2} />
            {traj.pts.slice(0, 40).map((q, i) => (
              <PointMark key={i} at={q} color={ROLE.w} r={i === 0 ? 0 : 2.6} />
            ))}
            <PointMark at={[0, 0]} color="var(--ink-2)" r={4} hollow />
            <Draggable value={x0} onChange={(q) => setX0([Math.max(-2.8, Math.min(2.8, q[0])), Math.max(-2.8, Math.min(2.8, q[1]))])} color="var(--ink)" r={7} label="\vb{x}_0" labelOffset={[10, -12]} name={en ? 'initial point' : 'punto inicial'} />
          </Plot>
          <div style={{ marginTop: 6 }}>
            <Legend
              items={[
                { label: en ? 'selected norm' : 'norma elegida', color: ROLE.w, kind: 'line' },
                ...(effKey !== 'l2' ? [{ label: en ? '$\\ell_2$ (gradient descent)' : '$\\ell_2$ (descenso por gradiente)', color: 'var(--ink-3)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
          <div style={{ padding: '4px 2px 0', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
            <RichText text={`$\\mat{A} = \\begin{bmatrix} ${tn(A_R[0][0], 2)} & ${tn(A_R[0][1], 2)} \\\\ ${tn(A_R[1][0], 2)} & ${tn(A_R[1][1], 2)} \\end{bmatrix}$, ${en ? 'eigenvalues 1 and 12' : 'autovalores 1 y 12'}.`} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
