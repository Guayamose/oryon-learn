import { useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  Curve,
  PointMark,
  Draggable,
  Label,
  Legend,
  Slider,
  Toggle,
  Readout,
  LiveTex,
  Callout,
  Tex,
  RichText,
  usePlot,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { joint, mul3, apply3, texM, pair, tipOffset, useNarrow, type Mat3 } from './lib';

const C1 = 'var(--viz-1)'; // eslabón 1 y su matriz
const C2 = 'var(--viz-7)'; // eslabón 2 y su matriz
const CEND = 'var(--viz-5)'; // efector final (resultado)
const CWRONG = 'var(--viz-8)';
const DEF = { th1: 30, th2: 60, L1: 2, L2: 1.5 };
const rad = (d: number) => (d * Math.PI) / 180;
const wrapDeg = (d: number) => {
  let x = d;
  while (x > 180) x -= 360;
  while (x <= -180) x += 360;
  return x;
};

/** Ejes de un sistema de referencia: x en naranja, y en aguamarina (como e₁ y e₂). */
function Frame({ M, name, s = 0.6, labelOffset }: { M: Mat3; name: string; s?: number; labelOffset?: Vec2 }) {
  const o = apply3(M, [0, 0]);
  const ex = apply3(M, [s, 0], 0);
  const ey = apply3(M, [0, s], 0);
  return (
    <g>
      <Arrow from={o} to={[o[0] + ex[0], o[1] + ex[1]]} color={ROLE.e1} width={1.75} headSize={7} />
      <Arrow from={o} to={[o[0] + ey[0], o[1] + ey[1]]} color={ROLE.e2} width={1.75} headSize={7} />
      {name && <Label at={o} text={name} offset={labelOffset ?? [-(ex[0] + ey[0]) * 18 - 4, (ex[1] + ey[1]) * 18 + 4]} size={11} color="var(--ink-3)" />}
    </g>
  );
}

/** Corona circular alcanzable: radios |L1 − L2| y L1 + L2 (relleno con regla par-impar). */
function Workspace({ r0, r1 }: { r0: number; r1: number }) {
  const { sx, sy, unit } = usePlot();
  const cx = sx(0);
  const cy = sy(0);
  const R1 = r1 * unit;
  const R0 = Math.max(0, r0) * unit;
  const circ = (R: number) => `M${cx + R},${cy} A${R},${R} 0 1 0 ${cx - R},${cy} A${R},${R} 0 1 0 ${cx + R},${cy} Z`;
  return (
    <path d={`${circ(R1)} ${R0 > 0.5 ? circ(R0) : ''}`} fillRule="evenodd" fill={CEND} fillOpacity={0.07} stroke={CEND} strokeOpacity={0.5} strokeWidth={1} strokeDasharray="4 4" />
  );
}

/** Eslabón: barra ancha translúcida con línea central. */
function Link({ from, to, color }: { from: Vec2; to: Vec2; color: string }) {
  return (
    <g>
      <Segment from={from} to={to} color={color} width={13} opacity={0.22} />
      <Segment from={from} to={to} color={color} width={2.5} />
    </g>
  );
}

/**
 * Interactivo 4 de m02-l03: cinemática directa de un brazo plano de dos eslabones con matrices homogéneas 3×3.
 * Cada articulación es M_i = [R(θ_i)  R(θ_i)(L_i, 0)ᵀ; 0 0 1] y la pose de la pinza es el producto M₁M₂.
 * La pinza también se puede arrastrar (cinemática inversa analítica) para ver cómo cambian las matrices.
 */
export default function RobotArm({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [th1, setTh1] = useState(DEF.th1);
  const [th2, setTh2] = useState(DEF.th2);
  const [L1, setL1] = useState(DEF.L1);
  const [L2, setL2] = useState(DEF.L2);
  const [frames, setFrames] = useState(true);
  const [work, setWork] = useState(false);
  const [wrong, setWrong] = useState(false);
  const narrow = useNarrow();

  const M1 = joint(rad(th1), L1);
  const M2 = joint(rad(th2), L2);
  const T = mul3(M1, M2);
  const W = mul3(M2, M1);
  const elbow = apply3(M1, [0, 0]);
  const end = apply3(T, [0, 0]);
  const wrongEnd = apply3(W, [0, 0]);
  const wrongElbow = apply3(M2, [0, 0]);
  // etiqueta de la pinza en la bisectriz de +x₂ y −y₂ del sistema {2}: libre del eslabón, de las mordazas y de los ejes
  const phiR = rad(th1 + th2);
  const endLabel: Vec2 = [(Math.cos(phiR) + Math.sin(phiR)) * 34, -(Math.sin(phiR) - Math.cos(phiR)) * 34];
  const phi = wrapDeg(th1 + th2);
  const I3: Mat3 = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  // pinza dibujada en el sistema 2 y llevada a la base con T = M1 M2
  const gripper: Vec2[] = (
    [
      [0.34, -0.2],
      [0, -0.2],
      [0, 0.2],
      [0.34, 0.2],
    ] as Vec2[]
  ).map((p) => apply3(T, p));

  // cinemática inversa analítica al arrastrar la pinza (se conserva el signo del codo)
  const dragEnd = (q: Vec2) => {
    const rmin = Math.abs(L1 - L2) + 1e-3;
    const rmax = L1 + L2 - 1e-3;
    let r = Math.hypot(q[0], q[1]);
    const ang = r > 1e-9 ? Math.atan2(q[1], q[0]) : rad(th1);
    r = Math.min(rmax, Math.max(rmin, r));
    const c2 = Math.min(1, Math.max(-1, (r * r - L1 * L1 - L2 * L2) / (2 * L1 * L2)));
    const sign = th2 < 0 ? -1 : 1;
    const t2 = sign * Math.acos(c2);
    const t1 = ang - Math.atan2(L2 * Math.sin(t2), L1 + L2 * Math.cos(t2));
    // décimas de grado: con grados enteros, Mayús + flecha (paso 0.01) no movía la pinza
    setTh1(Math.round(wrapDeg((t1 * 180) / Math.PI) * 10) / 10);
    setTh2(Math.round(wrapDeg((t2 * 180) / Math.PI) * 10) / 10);
  };

  const fmtDeg = (v: number) => `${Math.round(v)}°`;

  return (
    <Widget
      locale={locale}
      hint={en ? "Move the angles and lengths, or drag the gripper. Enable Wrong order to see what $\\mat{M}_2\\mat{M}_1$ computes." : "Mueve los ángulos y las longitudes, o arrastra la pinza. Activa «Orden equivocado» para ver qué calcula $\\mat{M}_2\\mat{M}_1$."}
      onReset={() => {
        setTh1(DEF.th1);
        setTh2(DEF.th2);
        setL1(DEF.L1);
        setL2(DEF.L2);
        setFrames(true);
        setWork(false);
        setWrong(false);
      }}
      controls={
        <>
          <Slider label={en ? "Angle $\\theta_1$" : "Ángulo $\\theta_1$"} value={th1} min={-180} max={180} step={1} onChange={setTh1} format={fmtDeg} color={C1} />
          <Slider label={en ? "Length $L_1$" : "Longitud $L_1$"} value={L1} min={0.5} max={2.5} step={0.05} onChange={setL1} color={C1} />
          <Slider label={en ? "Angle $\\theta_2$" : "Ángulo $\\theta_2$"} value={th2} min={-180} max={180} step={1} onChange={setTh2} format={fmtDeg} color={C2} />
          <Slider label={en ? "Length $L_2$" : "Longitud $L_2$"} value={L2} min={0.3} max={2} step={0.05} onChange={setL2} color={C2} />
          <Toggle label={en ? "Axes of each joint" : "Ejes de cada articulación"} checked={frames} onChange={setFrames} color="var(--ink-2)" />
          <Toggle label={en ? "Reachable region" : "Zona alcanzable"} checked={work} onChange={setWork} color={CEND} />
          <Toggle label={en ? "Wrong order" : "Orden equivocado"} checked={wrong} onChange={setWrong} color={CWRONG} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Gripper $(x, y)$" : "Pinza $(x, y)$"} value={pair(end)} color={CEND} emphasis />
          <Readout label={en ? "Orientation $\\theta_1 + \\theta_2$" : "Orientación $\\theta_1 + \\theta_2$"} value={fmtDeg(phi)} />
          <LiveTex tex={`\\mat{M}_1\\mat{M}_2 = ${texM(T)}`} />
          {wrong && <LiveTex tex={`\\mat{M}_2\\mat{M}_1 = ${texM(W)}`} />}
          {wrong && (
            <Callout tone="warn">
              <RichText text={(en ? `$\\mat{M}_2\\mat{M}_1$ moves the gripper to $${pair(wrongEnd).replace(/−/g, '-')}$: this is a different arm, with swapped joints (first $\\theta_2, L_2$ and then $\\theta_1, L_1$).` : `$\\mat{M}_2\\mat{M}_1$ lleva la pinza a $${pair(wrongEnd).replace(/−/g, '-')}$: es otro brazo, con las articulaciones intercambiadas (primero $\\theta_2, L_2$ y después $\\theta_1, L_1$).`)} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.4rem' }}>
        <Legend
          items={[
            { label: (en ? 'link 1 ($\\mat{M}_1$)' : 'eslabón 1 ($\\mat{M}_1$)'), color: C1, kind: 'line' },
            { label: (en ? 'link 2 ($\\mat{M}_2$)' : 'eslabón 2 ($\\mat{M}_2$)'), color: C2, kind: 'line' },
            { label: (en ? 'gripper' : 'pinza'), color: CEND, kind: 'dot' },
            ...(frames
              ? [
                  { label: (en ? '$x_i$ axis of each frame' : 'eje $x_i$ de cada sistema'), color: ROLE.e1, kind: 'arrow' as const },
                  { label: (en ? '$y_i$ axis' : 'eje $y_i$'), color: ROLE.e2, kind: 'arrow' as const },
                ]
              : []),
            ...(wrong ? [{ label: (en ? 'arm for $\\mat{M}_2\\mat{M}_1$' : 'brazo de $\\mat{M}_2\\mat{M}_1$'), color: CWRONG, kind: 'dash' as const }] : []),
            ...(work ? [{ label: (en ? 'reachable region' : 'zona alcanzable'), color: CEND, kind: 'area' as const }] : []),
          ]}
        />
      </div>
      <Plot x={narrow ? [-3.9, 3.9] : [-4.6, 4.6]} y={narrow ? [-2.4, 4.3] : [-3, 4.7]} ariaLabel={en ? "Planar two-link robotic arm" : "Brazo robótico plano de dos eslabones"}>
        {work && <Workspace r0={Math.abs(L1 - L2)} r1={L1 + L2} />}
        {/* base */}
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
        <Link from={[0, 0]} to={elbow} color={C1} />
        <Link from={elbow} to={end} color={C2} />
        <Curve points={gripper} color={CEND} width={3} />
        {frames && (
          <>
            {/* en móvil los rótulos {0}, {1}, {2} se montan sobre el codo y la pinza: los ejes de colores bastan */}
            <Frame M={I3} name={narrow ? '' : '{0}'} labelOffset={[-22, -11]} />
            <Frame M={M1} name={narrow ? '' : '{1}'} />
            <Frame M={T} name={narrow ? '' : '{2}'} />
          </>
        )}
        <PointMark at={[0, 0]} r={5} color="var(--ink-2)" hollow />
        <PointMark at={elbow} r={5} color={C1} hollow />
        {wrong && (
          <>
            {/* el brazo que calcula M2 M1: primero el eslabón (θ2, L2) y después el (θ1, L1) */}
            <Segment from={[0, 0]} to={wrongElbow} color={CWRONG} width={2} dashed opacity={0.85} />
            <Segment from={wrongElbow} to={wrongEnd} color={CWRONG} width={2} dashed opacity={0.85} />
            <PointMark at={wrongElbow} r={4} color={CWRONG} hollow />
            <PointMark at={wrongEnd} r={6} color={CWRONG} hollow label="\mat{M}_2\mat{M}_1" labelOffset={tipOffset(wrongEnd, 26)} />
          </>
        )}
        <Draggable value={end} onChange={dragEnd} color={CEND} r={6} label="\mat{M}_1\mat{M}_2" labelOffset={endLabel} name={en ? "gripper (end effector)" : "pinza (efector final)"} />
      </Plot>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.25rem 1.5rem', padding: '0.5rem 0.25rem 0', overflowX: 'auto', overflowY: 'hidden' }}>
        <span style={{ borderBottom: `2px solid ${C1}`, paddingBottom: 2 }}>
          <Tex>{`\\mat{M}_1 = ${texM(M1)}`}</Tex>
        </span>
        <span style={{ borderBottom: `2px solid ${C2}`, paddingBottom: 2 }}>
          <Tex>{`\\mat{M}_2 = ${texM(M2)}`}</Tex>
        </span>
      </div>
    </Widget>
  );
}
