import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Polygon,
  PointMark,
  InfiniteLine,
  VectorField,
  Draggable,
  Label,
  Slider,
  Toggle,
  ControlGroup,
  Readout,
  Legend,
  Callout,
  RichText,
  useNarrow,
  usePlot,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { trajectory, rate, eigC, cfmt, num, px, csqrt, cabs, type Cx } from './lib';

/*
  Interactivo 2 de m06-l25: potencial frente a rotación.
  Pregunta: ¿qué parte de un juego hace fallar al descenso-ascenso?
  f_α(x, y) = (1 − α)(x²/2 − y²/8) + α·xy. Su campo F(z) = M_α z tiene parte simétrica (1 − α)·diag(1, 1/4), que es el
  gradiente de un potencial, y parte antisimétrica α·[[0, 1], [−1, 0]], una rotación pura. Al subir α los autovalores
  de M_α chocan en el eje real (α* = 3/11) y salen como par complejo. A la derecha, ηλ en el plano complejo junto a las
  regiones de estabilidad: GDA converge si |1 − ηλ| < 1 (disco) y el extragradiente si |1 − ηλ + η²λ²| < 1.
*/

const S1 = 1;
const S2 = 0.25;
const ALPHA_STAR = (S1 - S2) / (2 + S1 - S2);
const Mof = (a: number): Mat2 => [
  [(1 - a) * S1, a],
  [-a, (1 - a) * S2],
];
const STEPS = 40;
const Z0: Vec2 = [1.6, 1.3];
const A0 = 0.6;
const E0 = 0.5;
const C_GDA = 'var(--viz-8)';
const C_EG = 'var(--viz-3)';
const C_EIG = 'var(--viz-1)';

/** Frontera de la región de estabilidad del extragradiente: 1 − w + w² = e^{iθ}, w = (1 ± √(4e^{iθ} − 3))/2. */
const EG_BOUNDARY: Vec2[] = (() => {
  const pts: Vec2[] = [];
  let prev: Cx | null = null;
  const n = 720;
  for (let i = 0; i <= n; i++) {
    const th = (4 * Math.PI * i) / n;
    let s = csqrt([4 * Math.cos(th) - 3, 4 * Math.sin(th)]);
    if (prev && cabs([s[0] - prev[0], s[1] - prev[1]]) > cabs([s[0] + prev[0], s[1] + prev[1]])) s = [-s[0], -s[1]];
    prev = s;
    pts.push([px((1 + s[0]) / 2), px(s[1] / 2)]);
  }
  return pts;
})();
const GDA_DISK: Vec2[] = Array.from({ length: 181 }, (_, i) => [px(1 + Math.cos((2 * Math.PI * i) / 180)), px(Math.sin((2 * Math.PI * i) / 180))] as Vec2);

function Dots({ pts, color }: { pts: Vec2[]; color: string }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((p, i) =>
        Math.abs(p[0]) < 6 && Math.abs(p[1]) < 6 ? <circle key={i} cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={i === pts.length - 1 ? 4.5 : 2.3} fill={color} stroke="var(--viz-surface)" strokeWidth={0.8} /> : null,
      )}
    </g>
  );
}

const panelTitle = { font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' } as const;

export default function FieldMix({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [alpha, setAlpha] = useState(A0);
  const [eta, setEta] = useState(E0);
  const [z0, setZ0] = useState<Vec2>(Z0);
  const [showG, setShowG] = useState(true);
  const [showE, setShowE] = useState(true);
  const narrow = useNarrow();

  const M = useMemo(() => Mof(alpha), [alpha]);
  const lams = eigC(M);
  const complex = Math.abs(lams[0][1]) > 1e-9;
  const rG = rate(M, eta, 'sim');
  const rE = rate(M, eta, 'eg');
  const etaMax = Math.min(...lams.map((l) => (l[0] <= 0 ? 0 : (2 * l[0]) / (l[0] * l[0] + l[1] * l[1]))));
  const trG = useMemo(() => trajectory(M, eta, z0, STEPS, 'sim'), [M, eta, z0]);
  const trE = useMemo(() => trajectory(M, eta, z0, STEPS, 'eg'), [M, eta, z0]);

  // lugar geométrico de ηλ(α) para α ∈ [0, 1]
  const locus = useMemo(() => {
    const up: Vec2[] = [];
    const lo: Vec2[] = [];
    for (let i = 0; i <= 200; i++) {
      const [l1, l2] = eigC(Mof(i / 200));
      up.push([px(eta * l1[0]), px(eta * l1[1])]);
      lo.push([px(eta * l2[0]), px(eta * l2[1])]);
    }
    return { up, lo };
  }, [eta]);

  // direcciones propias reales (solo si los autovalores son reales)
  const eigDirs: Vec2[] = complex
    ? []
    : lams.map((l) => {
        const v: Vec2 = Math.abs(M[0][1]) > 1e-9 ? [M[0][1], l[0] - M[0][0]] : Math.abs(l[0] - M[0][0]) < 1e-9 ? [1, 0] : [0, 1];
        return v;
      });

  const R = 2.4;
  const h = narrow ? 300 : 340;
  const statusEn = complex
    ? `Complex eigenvalues: trajectories rotate. GDA converges only if $\\eta < ${num(etaMax, 3)}$.`
    : alpha === 0
      ? 'Pure potential game: $F = \\grad\\phi$ with $\\phi = \\tfrac12 x^2 + \\tfrac18 y^2$. GDA is gradient descent.'
      : `Real eigenvalues: the potential part dominates. Dashed lines show nonrotating directions.`;
  const status = complex
    ? `Autovalores complejos: las trayectorias giran. GDA solo converge si $\\eta < ${num(etaMax, 3)}$.`
    : alpha === 0
      ? 'Juego potencial puro: $F = \\grad\\phi$ con $\\phi = \\tfrac12 x^2 + \\tfrac18 y^2$. GDA es descenso por gradiente.'
      : `Autovalores reales: la parte potencial domina. Las rectas discontinuas son direcciones sin giro.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setAlpha(A0);
        setEta(E0);
        setZ0(Z0);
        setShowG(true);
        setShowE(true);
      }}
      hint={en ? "Increase $\\alpha$ from 0 and watch when eigenvalues leave the real axis. Then change $\\eta$ until a point leaves its stability region." : "Sube $\\alpha$ desde 0 y mira cuándo se separan del eje real los autovalores. Después mueve $\\eta$ hasta que un punto salga de su región."}
      controls={
        <>
          <Slider label={en ? "Rotation weight $\\alpha$" : "Peso de la rotación $\\alpha$"} value={alpha} min={0} max={1} step={0.005} onChange={setAlpha} format={(v) => num(v, 3)} />
          <Slider label={en ? "Step $\\eta$" : "Paso $\\eta$"} value={eta} min={0.05} max={2} step={0.01} onChange={setEta} format={(v) => num(v, 2)} />
          <ControlGroup title={en ? "Trajectories" : "Trayectorias"}>
            <Toggle label={en ? "Simultaneous GDA" : "GDA simultáneo"} checked={showG} color={C_GDA} onChange={setShowG} />
            <Toggle label={en ? "Extragradient" : "Extragradiente"} checked={showE} color={C_EG} onChange={setShowE} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Eigenvalues of $\\mat{M}_\\alpha$" : "Autovalores de $\\mat{M}_\\alpha$"} value={`${cfmt(lams[0], 3)},  ${cfmt(lams[1], 3)}`} color={C_EIG} />
          <Readout label={en ? "GDA per-step factor" : "Factor por paso de GDA"} value={num(rG, 4)} color={C_GDA} emphasis={rG >= 1} />
          <Readout label={en ? "Extragradient per-step factor" : "Factor por paso del extragradiente"} value={num(rE, 4)} color={C_EG} emphasis={rE >= 1} />
          <Readout label={en ? "Largest stable $\\eta$ for GDA" : "Mayor $\\eta$ estable para GDA"} value={num(etaMax, 3)} />
          <Readout label={en ? "Eigenvalue collision at" : "Choque de autovalores en"} value={`α* = ${num(ALPHA_STAR, 4)}`} />
          <Callout tone={complex ? 'warn' : 'info'}>
            <RichText text={en ? statusEn : status} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'Game plane: field and trajectories' : 'Plano del juego: campo y trayectorias'}</div>
          <Plot x={[-R, R]} y={[-R, R]} height={h} grid="major" ticks={false} xStep={1} yStep={1} ariaLabel={en ? "Mixed game field and GDA and extragradient trajectories" : "Campo del juego mezclado y trayectorias de GDA y extragradiente"}>
            <VectorField f={(p) => {
              const F = [M[0][0] * p[0] + M[0][1] * p[1], M[1][0] * p[0] + M[1][1] * p[1]];
              return [-F[0], -F[1]];
            }} step={0.6} scale={0.45} normalize color="var(--ink-3)" />
            {eigDirs.map((v, i) => (
              <InfiniteLine key={i} point={[0, 0]} direction={v} color={C_EIG} width={1.4} dashed opacity={0.7} />
            ))}
            {showG && (
              <>
                <Curve points={trG.map((p) => (Math.abs(p[0]) < 6 && Math.abs(p[1]) < 6 ? p : ([NaN, NaN] as Vec2)))} color={C_GDA} width={1.5} opacity={0.75} />
                <Dots pts={trG} color={C_GDA} />
              </>
            )}
            {showE && (
              <>
                <Curve points={trE} color={C_EG} width={1.5} opacity={0.75} />
                <Dots pts={trE} color={C_EG} />
              </>
            )}
            <PointMark at={[0, 0]} color="var(--ink-2)" r={4.5} hollow />
            <Draggable value={z0} onChange={(p) => setZ0([Math.max(-2.2, Math.min(2.2, p[0])), Math.max(-2.2, Math.min(2.2, p[1]))])} color="var(--ink-2)" r={7} label="\vb{z}_0" labelOffset={[10, -22]} name={en ? "starting point z0" : "punto inicial z0"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Complex plane: $\\eta\\lambda$ and stability regions" : "Plano complejo: $\\eta\\lambda$ y regiones de estabilidad"} />
          </div>
          <Plot x={[-0.7, 2.5]} y={[-1.6, 1.6]} height={h} grid="major" ticks={!narrow} xStep={0.5} yStep={0.5} ariaLabel={en ? "Step-scaled eigenvalues against the GDA and extragradient stability regions" : "Autovalores escalados por el paso frente a las regiones de estabilidad de GDA y extragradiente"}>
            <Polygon points={GDA_DISK} fill={C_GDA} fillOpacity={0.1} stroke={C_GDA} width={1.4} />
            <Polygon points={EG_BOUNDARY} fill={C_EG} fillOpacity={0.12} stroke={C_EG} width={1.4} />
            <Curve points={locus.up} color="var(--ink-3)" width={1.1} dashed />
            <Curve points={locus.lo} color="var(--ink-3)" width={1.1} dashed />
            {lams.map((l, i) => (
              <PointMark key={i} at={[px(eta * l[0]), px(eta * l[1])]} color={C_EIG} r={6} />
            ))}
            <Label at={[px(eta * lams[0][0]), px(eta * lams[0][1])]} tex="\eta\lambda" offset={complex ? [8, -24] : [-14, -30]} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'GDA: region $|1 - \\eta\\lambda| < 1$' : 'GDA: región $|1 - \\eta\\lambda| < 1$', color: C_GDA, kind: 'area' },
            { label: en ? 'extragradient: $|1 - \\eta\\lambda + \\eta^2\\lambda^2| < 1$' : 'extragradiente: $|1 - \\eta\\lambda + \\eta^2\\lambda^2| < 1$', color: C_EG, kind: 'area' },
            { label: en ? '$\\eta\\lambda$ for $\\alpha \\in [0, 1]$' : '$\\eta\\lambda$ para $\\alpha \\in [0, 1]$', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'current eigenvalues' : 'autovalores actuales', color: C_EIG, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
