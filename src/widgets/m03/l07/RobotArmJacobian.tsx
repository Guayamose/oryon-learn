import { useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  Curve,
  Polygon,
  PointMark,
  Draggable,
  Legend,
  Slider,
  Readout,
  LiveTex,
  Callout,
  LineChart,
  RichText,
  ROLE,
  svd2,
  useNarrow,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { ellipse, det, texM, pair, fmtSigned } from './lib';

/*
  Interactivo 3 de m03-l07: jacobiano de un brazo plano de dos eslabones.
  Pregunta: ¿qué velocidades puede producir la pinza y por qué hay posturas en las que algunas son imposibles?
  J(θ) lleva velocidades articulares θ̇ a velocidades de la pinza ṗ = J θ̇. Sus columnas son las velocidades que
  produce cada articulación sola (perpendiculares al tramo que mueve); la imagen del círculo ‖θ̇‖ = 1 es la elipse
  de manipulabilidad. det J = L₁L₂ sin θ₂ no depende de θ₁: con el brazo estirado o plegado la elipse degenera
  en un segmento y pedir una velocidad radial exige velocidades articulares que explotan.
*/

const L1 = 2;
const L2 = 1.5;
const S = 0.42; // escala visual: 1 unidad de velocidad se dibuja como S unidades de longitud
const C1 = 'var(--viz-1)';
const C2 = 'var(--viz-7)';
const CEND = 'var(--viz-5)';
const CV = ROLE.v;
const rad = (d: number) => (d * Math.PI) / 180;
const wrapDeg = (d: number) => {
  let x = d;
  while (x > 180) x -= 360;
  while (x <= -180) x += 360;
  return x;
};
const DEF = { th1: 35, th2: 70, v: [0.9, 0.5] as Vec2 };

function jac(t1: number, t2: number): Mat2 {
  const s1 = Math.sin(t1);
  const c1 = Math.cos(t1);
  const s12 = Math.sin(t1 + t2);
  const c12 = Math.cos(t1 + t2);
  return [
    [-L1 * s1 - L2 * s12, -L2 * s12],
    [L1 * c1 + L2 * c12, L2 * c12],
  ];
}

const DET_CURVE: [number, number][] = Array.from({ length: 181 }, (_, i) => {
  const d = -180 + 2 * i;
  return [d, L1 * L2 * Math.sin(rad(d))];
});

export default function RobotArmJacobian({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [th1, setTh1] = useState(DEF.th1);
  const [th2, setTh2] = useState(DEF.th2);
  const [v, setV] = useState<Vec2>(DEF.v);
  const narrow = useNarrow();

  const t1 = rad(th1);
  const t2 = rad(th2);
  const elbow: Vec2 = [L1 * Math.cos(t1), L1 * Math.sin(t1)];
  const p: Vec2 = [elbow[0] + L2 * Math.cos(t1 + t2), elbow[1] + L2 * Math.sin(t1 + t2)];
  const J = jac(t1, t2);
  const dJ = det(J);
  const { U, s } = svd2(J);
  const u1: Vec2 = [U[0][0], U[1][0]];
  const u2: Vec2 = [U[0][1], U[1][1]];
  const c1: Vec2 = [J[0][0], J[1][0]];
  const c2: Vec2 = [J[0][1], J[1][1]];
  const at = (w: Vec2, k = S): Vec2 => [p[0] + k * w[0], p[1] + k * w[1]];
  const E = ellipse(J, p, S);
  const singular = Math.abs(dJ) < 0.03;
  // velocidad articular necesaria para la velocidad pedida: θ̇ = J⁻¹ v
  const thd: Vec2 | null = singular ? null : [(J[1][1] * v[0] - J[0][1] * v[1]) / dJ, (-J[1][0] * v[0] + J[0][0] * v[1]) / dJ];
  const nthd = thd ? Math.hypot(thd[0], thd[1]) : Infinity;

  const dragEnd = (q: Vec2) => {
    const rmin = Math.abs(L1 - L2) + 1e-3;
    const rmax = L1 + L2 - 1e-3;
    let r = Math.hypot(q[0], q[1]);
    const ang = r > 1e-9 ? Math.atan2(q[1], q[0]) : t1;
    r = Math.min(rmax, Math.max(rmin, r));
    const cc = Math.min(1, Math.max(-1, (r * r - L1 * L1 - L2 * L2) / (2 * L1 * L2)));
    const sign = th2 < 0 ? -1 : 1;
    const nt2 = sign * Math.acos(cc);
    const nt1 = ang - Math.atan2(L2 * Math.sin(nt2), L1 + L2 * Math.cos(nt2));
    setTh1(Math.round(wrapDeg((nt1 * 180) / Math.PI) * 10) / 10);
    setTh2(Math.round(wrapDeg((nt2 * 180) / Math.PI) * 10) / 10);
  };

  const fmtDeg = (d: number) => `${d.toFixed(0)}°`;

  return (
    <Widget
      locale={locale}
      hint={en ? 'Drag the gripper or move $\\theta_2$ toward 0°. Also drag the red tip: it is the requested gripper velocity.' : 'Arrastra la pinza o mueve $\\theta_2$ hacia 0°. Arrastra también la punta roja: es la velocidad que pides a la pinza.'}
      onReset={() => {
        setTh1(DEF.th1);
        setTh2(DEF.th2);
        setV(DEF.v);
      }}
      controls={
        <>
          <Slider label={en ? 'Angle $\\theta_1$' : 'Ángulo $\\theta_1$'} value={th1} min={-180} max={180} step={1} onChange={setTh1} format={fmtDeg} color={C1} />
          <Slider label={en ? 'Angle $\\theta_2$' : 'Ángulo $\\theta_2$'} value={th2} min={-180} max={180} step={1} onChange={setTh2} format={fmtDeg} color={C2} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: 4 }}>
              <RichText text={en ? '$\\det \\mat{J} = L_1 L_2 \\sin\\theta_2$ versus $\\theta_2$' : '$\\det \\mat{J} = L_1 L_2 \\sin\\theta_2$ frente a $\\theta_2$'} />
            </div>
            <LineChart
              height={130}
              series={[{ name: 'det J', points: DET_CURVE, color: CEND }]}
              x={{ domain: [-180, 180], ticks: 5, format: (d) => `${d.toFixed(0)}°`.replace('-', '−') }}
              y={{ domain: [-3.2, 3.2], ticks: 3 }}
              marker={th2}
              endDots={false}
              hover={false}
            />
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{J}(\\theta) = ${texM(J)}`} />
          <Readout label="$\det \mat{J} = L_1L_2\sin\theta_2$" value={fmtSigned(dJ, 3)} emphasis color={CEND} />
          <Readout label={en ? 'semiaxes $\\sigma_1, \\sigma_2$' : 'semiejes $\\sigma_1, \\sigma_2$'} value={`${s[0].toFixed(2)}, ${s[1].toFixed(3)}`} />
          <Readout label={en ? 'requested velocity $\\dot{\\vb{p}}$' : 'velocidad pedida $\\dot{\\vb{p}}$'} value={pair(v)} color={CV} />
          <Readout label="$\dot{\theta} = \mat{J}^{-1}\dot{\vb{p}}$ (rad/s)" value={thd ? pair(thd) : (en ? 'does not exist' : 'no existe')} />
          <Readout label="$\norm{\dot{\theta}}$" value={Number.isFinite(nthd) ? nthd.toFixed(2) : '∞'} emphasis />
          {singular ? (
            <Callout tone="warn">
              <RichText text={en ? 'Singularity: $\\det \\mat{J} \\approx 0$ and the ellipse is a segment. Gripper velocities along the arm are impossible, and near here require enormous joint velocities.' : 'Singularidad: $\\det \\mat{J} \\approx 0$ y la elipse es un segmento. Las velocidades de la pinza en la dirección del brazo son imposibles, y cerca de aquí piden velocidades articulares enormes.'} />
            </Callout>
          ) : nthd > 4 ? (
            <Callout tone="info">
              <RichText text={en ? 'Requested velocity lies far outside the ellipse: $\\norm{\\dot{\\theta}} > 4$ rad/s is needed. Near a singularity even modest velocity along the minor semiaxis suffices, because cost grows as $1/\\sigma_2$.' : 'La velocidad pedida queda muy fuera de la elipse: hace falta $\\norm{\\dot{\\theta}} > 4$ rad/s. Cerca de una singularidad basta una velocidad modesta en la dirección del semieje menor, porque el coste crece como $1/\\sigma_2$.'} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'link 1' : 'eslabón 1', color: C1, kind: 'line' },
            { label: en ? 'link 2' : 'eslabón 2', color: C2, kind: 'line' },
            { label: '$\\partial\\vb{p}/\\partial\\theta_1$', color: ROLE.e1, kind: 'arrow' },
            { label: '$\\partial\\vb{p}/\\partial\\theta_2$', color: ROLE.e2, kind: 'arrow' },
            { label: en ? 'ellipse $\\{\\mat{J}\\dot\\theta : \\norm{\\dot\\theta} = 1\\}$' : 'elipse $\\{\\mat{J}\\dot\\theta : \\norm{\\dot\\theta} = 1\\}$', color: CEND, kind: 'area' },
            { label: en ? 'requested velocity' : 'velocidad pedida', color: CV, kind: 'arrow' },
          ]}
        />
      </div>
      <Plot x={narrow ? [-3.7, 3.7] : [-4.3, 4.3]} y={narrow ? [-2.6, 4.4] : [-2.9, 4.5]} ariaLabel={en ? 'Two-link arm with manipulability ellipse' : 'Brazo de dos eslabones con su elipse de manipulabilidad'}>
        <Curve
          points={Array.from({ length: 121 }, (_, i) => [(L1 + L2) * Math.cos((2 * Math.PI * i) / 120), (L1 + L2) * Math.sin((2 * Math.PI * i) / 120)] as Vec2)}
          color="var(--ink-3)"
          width={1}
          dashed
          opacity={0.6}
        />
        <Curve
          points={Array.from({ length: 61 }, (_, i) => [(L1 - L2) * Math.cos((2 * Math.PI * i) / 60), (L1 - L2) * Math.sin((2 * Math.PI * i) / 60)] as Vec2)}
          color="var(--ink-3)"
          width={1}
          dashed
          opacity={0.6}
        />
        <Curve
          points={[
            [-0.45, -0.32],
            [0.45, -0.32],
          ]}
          color="var(--ink-2)"
          width={3}
        />
        <Curve
          points={[
            [-0.25, -0.32],
            [0, 0],
            [0.25, -0.32],
          ]}
          color="var(--ink-2)"
          width={1.5}
        />
        <Segment from={[0, 0]} to={elbow} color={C1} width={12} opacity={0.2} />
        <Segment from={[0, 0]} to={elbow} color={C1} width={2.5} />
        <Segment from={elbow} to={p} color={C2} width={12} opacity={0.2} />
        <Segment from={elbow} to={p} color={C2} width={2.5} />
        <PointMark at={[0, 0]} r={5} color="var(--ink-2)" hollow />
        <PointMark at={elbow} r={5} color={C1} hollow />
        <Polygon points={E} fill={CEND} fillOpacity={0.16} stroke={CEND} width={1.75} />
        <Segment from={at(u1, -S * s[0])} to={at(u1, S * s[0])} color={CEND} width={1} dashed opacity={0.8} />
        {s[1] > 1e-3 && <Segment from={at(u2, -S * s[1])} to={at(u2, S * s[1])} color={CEND} width={1} dashed opacity={0.8} />}
        <Arrow from={p} to={at(c1)} color={ROLE.e1} width={2.25} headSize={8} />
        <Arrow from={p} to={at(c2)} color={ROLE.e2} width={2.25} headSize={8} />
        <Arrow from={p} to={at(v)} color={CV} width={2.5} headSize={9} />
        <Draggable value={p} onChange={dragEnd} color={CEND} r={6} label="\vb{p}" labelOffset={[-22, 8]} name={en ? 'gripper (end effector)' : 'pinza (efector final)'} />
        <Draggable
          value={at(v)}
          onChange={(q) => setV([Math.round(((q[0] - p[0]) / S) * 100) / 100, Math.round(((q[1] - p[1]) / S) * 100) / 100])}
          color={CV}
          r={5}
          label="\dot{\vb{p}}"
          labelOffset={[8, -18]}
          name={en ? 'requested gripper velocity' : 'velocidad pedida a la pinza'}
        />
      </Plot>
    </Widget>
  );
}
