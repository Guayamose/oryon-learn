import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import {
  Widget,
  Plot,
  Polygon,
  Segment,
  PointMark,
  Draggable,
  Label,
  Slider,
  Toggle,
  Readout,
  Legend,
  Callout,
  RichText,
  num,
  useNarrow,
  ROLE,
} from '@/widgets/kit';
import type { Vec2 } from '@/widgets/kit';
import { fromAxes, ellipsePoints, inv2s, add2s, mulSV, quadS, eigSym2, scale2s, type Sym2 } from './lib';
import { EllipseHandles, type EllParams } from './parts';

/*
  Interactivo 2 de m14-l01: fusión de dos sensores.
  Pregunta: ¿qué hereda la posterior de cada sensor, y por qué se suman las precisiones y no las covarianzas?
  Dos medidas gaussianas z_A, z_B de la misma posición 2D, con covarianzas R_A, R_B que el lector rota y estira. Con prior plano,
  la posterior es N(Λ⁻¹(Λ_A z_A + Λ_B z_B), Λ⁻¹) con Λ = Λ_A + Λ_B. Todo sale de esa fórmula; no hay datos aleatorios.
*/

type Sensor = { z: Vec2; e: EllParams };
const INIT_A: Sensor = { z: [-0.7, 0.55], e: { theta: 0, r1: 1.7, r2: 0.35 } }; // preciso en y, impreciso en x
const INIT_B: Sensor = { z: [0.55, -0.4], e: { theta: Math.PI / 2, r1: 1.7, r2: 0.35 } }; // preciso en x, impreciso en y
const covOf = (s: Sensor): Sym2 => fromAxes(s.e.theta, s.e.r1 ** 2, s.e.r2 ** 2);

export default function SensorFusion({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [A, setA] = useState<Sensor>(INIT_A);
  const [B, setB] = useState<Sensor>(INIT_B);
  const [phiDeg, setPhiDeg] = useState(0);
  const [showAvg, setShowAvg] = useState(false);
  const narrow = useNarrow();

  const RA = covOf(A);
  const RB = covOf(B);
  const LA = inv2s(RA);
  const LB = inv2s(RB);
  const L = add2s(LA, LB);
  const Sig = inv2s(L);
  const rhs: Vec2 = [mulSV(LA, A.z)[0] + mulSV(LB, B.z)[0], mulSV(LA, A.z)[1] + mulSV(LB, B.z)[1]];
  const mu: Vec2 = mulSV(Sig, rhs);
  const avg: Sym2 = scale2s(add2s(RA, RB), 0.5);
  const phi = (phiDeg * Math.PI) / 180;
  const u: Vec2 = [Math.cos(phi), Math.sin(phi)];
  const pA = quadS(LA, u);
  const pB = quadS(LB, u);
  const pP = quadS(L, u);
  // varianzas en la dirección u: uᵀ R u (no 1/(uᵀ Λ u), que es la varianza condicionada a la componente ortogonal)
  const vA = quadS(RA, u);
  const vB = quadS(RB, u);
  const vP = quadS(Sig, u);
  const ePost = eigSym2(Sig);
  const eA = eigSym2(RA);
  const eB = eigSym2(RB);
  const dirLen = 2.4;

  return (
    <Widget locale={localeOverride}
      onReset={() => {
        setA(INIT_A);
        setB(INIT_B);
        setPhiDeg(0);
        setShowAvg(false);
      }}
      hint={en ? "Drag each sensor center and its axis points (the first rotates and stretches, the second stretches). Stretch one in a direction and see what the posterior inherits." : "Arrastra el centro de cada sensor y los puntos de sus ejes (el primero gira y estira, el segundo estira). Estira uno solo en una dirección y mira qué hereda la posterior."}
      controls={
        <>
          <Slider label={en ? "Direction $\\varphi$ for measuring precisions" : "Dirección $\\varphi$ para medir precisiones"} value={phiDeg} min={0} max={180} step={1} onChange={setPhiDeg} format={(v) => `${v.toFixed(0)}°`} color="var(--ink-2)" />
          <Toggle label={en ? "Compare with averaging covariances (incorrect)" : "Comparar con promediar las covarianzas (incorrecto)"} checked={showAvg} onChange={setShowAvg} color="var(--ink-3)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Posterior mean" : "Media posterior"} value={`(${num(mu[0], 2)}, ${num(mu[1], 2)})`} color={ROLE.w} emphasis />
          <Readout label={en ? "Posterior standard deviations (axes)" : "Desviaciones posteriores (ejes)"} value={`${num(Math.sqrt(ePost.l1), 2)} ${en ? 'and' : 'y'} ${num(Math.sqrt(ePost.l2), 2)}`} color={ROLE.w} />
          <Readout label={en ? "Sensor A standard deviations (axes)" : "Desv. sensor A (ejes)"} value={`${num(Math.sqrt(eA.l1), 2)} ${en ? 'and' : 'y'} ${num(Math.sqrt(eA.l2), 2)}`} color={ROLE.u} />
          <Readout label={en ? "Sensor B standard deviations (axes)" : "Desv. sensor B (ejes)"} value={`${num(Math.sqrt(eB.l1), 2)} ${en ? 'and' : 'y'} ${num(Math.sqrt(eB.l2), 2)}`} color={ROLE.e1} />
          <Readout label={en ? "Precision of A in $\\varphi$: $\\vb{u}\\T\\mat{\\Lambda}_A\\vb{u}$" : "Precisión de A en $\\varphi$: $\\vb{u}\\T\\mat{\\Lambda}_A\\vb{u}$"} value={num(pA, 2)} color={ROLE.u} />
          <Readout label={en ? "Precision of B in $\\varphi$: $\\vb{u}\\T\\mat{\\Lambda}_B\\vb{u}$" : "Precisión de B en $\\varphi$: $\\vb{u}\\T\\mat{\\Lambda}_B\\vb{u}$"} value={num(pB, 2)} color={ROLE.e1} />
          <Readout label={en ? "Posterior precision in $\\varphi$" : "Precisión posterior en $\\varphi$"} value={num(pP, 2)} color={ROLE.w} emphasis />
          <Callout tone="info">
            <RichText text={en ? `In direction $\\varphi$, ${num(pA, 2)} + ${num(pB, 2)} = ${num(pA + pB, 2)}: precisions add. Variances do not: in that direction, $\\vb{u}\\T\\mat{\\Sigma}\\vb{u} = ${num(vP, 3)}$, compared with ${num(vA, 3)} (A) and ${num(vB, 3)} (B); never larger than the smaller of the two.` : `En la dirección $\\varphi$, ${num(pA, 2)} + ${num(pB, 2)} = ${num(pA + pB, 2)}: las precisiones se suman. Las varianzas no: en esa dirección, $\\vb{u}\\T\\mat{\\Sigma}\\vb{u} = ${num(vP, 3)}$, frente a ${num(vA, 3)} (A) y ${num(vB, 3)} (B); nunca mayor que la menor de las dos.`} />
          </Callout>
        </>
      }
    >
      <Plot x={[-3.4, 3.4]} y={[-2.4, 2.4]} height={narrow ? 300 : 440} grid="major" xStep={1} yStep={1} ariaLabel={en ? "Covariance ellipses of two sensors and the fused posterior" : "Elipses de covarianza de dos sensores y de la posterior fusionada"}>
        <Polygon points={ellipsePoints(A.z, RA, 1)} fill={ROLE.u} fillOpacity={0.14} stroke={ROLE.u} width={1.75} />
        <Polygon points={ellipsePoints(B.z, RB, 1)} fill={ROLE.e1} fillOpacity={0.14} stroke={ROLE.e1} width={1.75} />
        {showAvg && <Polygon points={ellipsePoints(mu, avg, 1)} fill="var(--ink-3)" fillOpacity={0.04} stroke="var(--ink-3)" width={1.5} />}
        <Segment from={[mu[0] - dirLen * u[0], mu[1] - dirLen * u[1]]} to={[mu[0] + dirLen * u[0], mu[1] + dirLen * u[1]]} color="var(--ink-3)" width={1} dashed />
        <Polygon points={ellipsePoints(mu, Sig, 1)} fill={ROLE.w} fillOpacity={0.28} stroke={ROLE.w} width={2.5} />
        <PointMark at={mu} color={ROLE.w} r={4} />
        <Draggable value={A.z} onChange={(z) => setA({ ...A, z })} color={ROLE.u} r={7} name={en ? "Sensor A measurement" : "Medida del sensor A"} />
        <Draggable value={B.z} onChange={(z) => setB({ ...B, z })} color={ROLE.e1} r={7} name={en ? "Sensor B measurement" : "Medida del sensor B"} />
        <EllipseHandles center={A.z} p={A.e} onChange={(e) => setA({ ...A, e })} color={ROLE.u} rmin={0.15} rmax={2.0} name="Sensor A" />
        <EllipseHandles center={B.z} p={B.e} onChange={(e) => setB({ ...B, e })} color={ROLE.e1} rmin={0.15} rmax={2.0} name="Sensor B" />
        <Label at={A.z} text="A" offset={[-16, -14]} />
        <Label at={B.z} text="B" offset={[-16, -14]} />
        <Label at={mu} text="posterior" offset={[10, 14]} />
      </Plot>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: 'sensor A: $\\mat{R}_A$', color: ROLE.u, kind: 'area' },
            { label: 'sensor B: $\\mat{R}_B$', color: ROLE.e1, kind: 'area' },
            { label: 'posterior: $\\mat{\\Lambda}=\\mat{\\Lambda}_A+\\mat{\\Lambda}_B$', color: ROLE.w, kind: 'area' },
            { label: (en ? "direction $\\varphi$" : "dirección $\\varphi$"), color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
