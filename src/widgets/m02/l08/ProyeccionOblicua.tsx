import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  InfiniteLine,
  PointMark,
  Draggable,
  DraggableVector,
  Curve,
  Label,
  Slider,
  Toggle,
  Button,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  ROLE,
  fmt,
  svd2,
  type Vec2,
  type Mat2,
} from '@/widgets/kit';
import { RightAngleMark, MathCircle, texMat } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Proyección oblicua frente a ortogonal.
  Pregunta: ¿basta con P² = P para que la sombra sea el punto más cercano?
  P proyecta sobre la recta S = col(P) a lo largo de la dirección d = null(P): la "luz" cae con inclinación φ
  respecto a la perpendicular. Siempre P² = P, pero solo con φ = 0 es P simétrica y la sombra es la más cercana.
  El círculo centrado en b que pasa por la sombra corta la recta en un segundo punto: lo que hay entre ambos
  está más cerca de b. Además ‖P‖₂ = 1/cos φ: una proyección oblicua puede alargar vectores.
*/

const R_HANDLE = 2.7;
const THETA0 = (20 * Math.PI) / 180;
const PHI0 = -35;
const B0: Vec2 = [0.25, 2.0];

export default function ProyeccionOblicua({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [theta, setTheta] = useState(THETA0);
  const [phiDeg, setPhiDeg] = useState(PHI0);
  const [b, setB] = useState<Vec2>(B0);
  const [rays, setRays] = useState(true);
  const [circle, setCircle] = useState(true);
  const [ortho, setOrtho] = useState(true);

  const phi = (phiDeg * Math.PI) / 180;
  const geo = useMemo(() => {
    const s: Vec2 = [Math.cos(theta), Math.sin(theta)];
    const n: Vec2 = [-Math.sin(theta), Math.cos(theta)];
    // dirección de la luz (núcleo de P): inclinada φ respecto a la normal
    const d: Vec2 = [Math.cos(phi) * n[0] + Math.sin(phi) * s[0], Math.cos(phi) * n[1] + Math.sin(phi) * s[1]];
    // w ⟂ d: P = s wᵀ / (wᵀ s)
    const w: Vec2 = [-d[1], d[0]];
    const ws = w[0] * s[0] + w[1] * s[1];
    const P: Mat2 = [
      [(s[0] * w[0]) / ws, (s[0] * w[1]) / ws],
      [(s[1] * w[0]) / ws, (s[1] * w[1]) / ws],
    ];
    return { s, n, d, w, ws, P };
  }, [theta, phi]);
  const { s, n, d, P } = geo;

  const Pb: Vec2 = [P[0][0] * b[0] + P[0][1] * b[1], P[1][0] * b[0] + P[1][1] * b[1]];
  const sb = s[0] * b[0] + s[1] * b[1];
  const p: Vec2 = [s[0] * sb, s[1] * sb];
  const eObl = Math.hypot(b[0] - Pb[0], b[1] - Pb[1]);
  const eMin = Math.hypot(b[0] - p[0], b[1] - p[1]);
  const mirror: Vec2 = [2 * p[0] - Pb[0], 2 * p[1] - Pb[1]];
  const P2: Mat2 = [
    [P[0][0] * P[0][0] + P[0][1] * P[1][0], P[0][0] * P[0][1] + P[0][1] * P[1][1]],
    [P[1][0] * P[0][0] + P[1][1] * P[1][0], P[1][0] * P[0][1] + P[1][1] * P[1][1]],
  ];
  const idem = Math.hypot(P2[0][0] - P[0][0], P2[0][1] - P[0][1], P2[1][0] - P[1][0], P2[1][1] - P[1][1]);
  const asym = Math.hypot(P[0][1] - P[1][0], P[1][0] - P[0][1]);
  const opNorm = svd2(P).s[0];
  const isOrtho = Math.abs(phiDeg) < 0.5;
  const longer = Math.hypot(Pb[0], Pb[1]) > Math.hypot(b[0], b[1]) + 0.01;

  // familia de rayos paralelos a d
  const rayLines = useMemo(() => {
    const wn: Vec2 = [-d[1], d[0]];
    return Array.from({ length: 25 }, (_, i) => {
      const k = (i - 12) * 0.55;
      return [wn[0] * k, wn[1] * k] as Vec2;
    });
  }, [d]);

  // arco del ángulo φ en la sombra, entre la normal (hacia b) y la dirección de la luz (hacia b)
  const side = n[0] * (b[0] - Pb[0]) + n[1] * (b[1] - Pb[1]) >= 0 ? 1 : -1;
  const nb: Vec2 = [n[0] * side, n[1] * side];
  const db: Vec2 = eObl > 1e-6 ? [(b[0] - Pb[0]) / eObl, (b[1] - Pb[1]) / eObl] : nb;
  const arcR = Math.min(0.55, eObl * 0.45);
  const a0 = Math.atan2(nb[1], nb[0]);
  let a1 = Math.atan2(db[1], db[0]);
  while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
  while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI;
  const arc: Vec2[] = Array.from({ length: 25 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / 24;
    return [Pb[0] + arcR * Math.cos(a), Pb[1] + arcR * Math.sin(a)];
  });
  const am = (a0 + a1) / 2;

  const reset = () => {
    setTheta(THETA0);
    setPhiDeg(PHI0);
    setB(B0);
    setRays(true);
    setCircle(true);
    setOrtho(true);
  };

  return (
    <Widget
      locale={locale}
      hint={english ? 'Move the light angle $\\varphi$ to $0$. Drag $\\vb{b}$ and the gray handle on the line.' : 'Mueve la inclinación $\\varphi$ de la luz hasta $0$. Arrastra $\\vb{b}$ y el asa gris de la recta.'}
      onReset={reset}
      controls={
        <>
          <Slider label={english ? 'Light angle $\\varphi$' : 'Inclinación de la luz $\\varphi$'} value={phiDeg} min={-75} max={75} step={1} onChange={setPhiDeg} format={(v) => `${fmt(v, 0)}°`} color="var(--viz-7)" />
          <Button variant="primary" onClick={() => setPhiDeg(0)} disabled={isOrtho}>
            {english ? 'Perpendicular light (φ = 0)' : 'Luz perpendicular (φ = 0)'}
          </Button>
          <Toggle label={english ? 'Light rays' : 'Rayos de luz'} checked={rays} onChange={setRays} />
          <Toggle label={english ? 'Circle centered at $\\vb{b}$' : 'Círculo centrado en $\\vb{b}$'} checked={circle} onChange={setCircle} />
          <Toggle label={english ? 'Orthogonal projection $\\vb{p}$' : 'Proyección ortogonal $\\vb{p}$'} checked={ortho} onChange={setOrtho} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{P} = ${texMat(P, 2)}`} />
          <Readout label="$\norm{\mat{P}^2 - \mat{P}}_F$" value={fmt(idem, 3)} />
          <Readout label="$\norm{\mat{P} - \mat{P}\T}_F$" value={fmt(asym, 3)} emphasis />
          <Readout label={english ? 'Distance to shadow $\\norm{\\vb{b} - \\mat{P}\\vb{b}}$' : 'Distancia a la sombra $\\norm{\\vb{b} - \\mat{P}\\vb{b}}$'} value={fmt(eObl, 3)} color={ROLE.v} />
          <Readout label={english ? 'Minimum distance $\\norm{\\vb{b} - \\vb{p}}$' : 'Distancia mínima $\\norm{\\vb{b} - \\vb{p}}$'} value={fmt(eMin, 3)} color="var(--ink-2)" />
          <Readout label="$\norm{\mat{P}}_2 = 1/\cos\varphi$" value={fmt(opNorm, 3)} />
          {isOrtho ? (
            <Callout tone="good">
              <RichText text={english ? '$\\mat{P} = \\mat{P}\\T$: light falls perpendicularly, the shadow is the orthogonal projection, and the circle is tangent to the line.' : '$\\mat{P} = \\mat{P}\\T$: la luz cae perpendicular, la sombra es la proyección ortogonal y el círculo es tangente a la recta.'} />
            </Callout>
          ) : (
            <Callout tone="warn">
              <RichText
                text={english ? `$\\mat{P}^2 = \\mat{P}$, but $\\mat{P} \\neq \\mat{P}\\T$: oblique projection. Points on the line inside the circle are closer to $\\vb{b}$ than its shadow.${longer ? ' Also $\\norm{\\mat{P}\\vb{b}} > \\norm{\\vb{b}}$: the shadow is longer than the vector.' : ''}` : `$\\mat{P}^2 = \\mat{P}$, pero $\\mat{P} \\neq \\mat{P}\\T$: proyección oblicua. Los puntos de la recta dentro del círculo están más cerca de $\\vb{b}$ que su sombra.${longer ? ' Además $\\norm{\\mat{P}\\vb{b}} > \\norm{\\vb{b}}$: la sombra es más larga que el vector.' : ''}`}
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '2px 4px 8px' }}>
        <Legend
          items={[
            { label: '$\\vb{b}$', color: ROLE.u, kind: 'arrow' },
            { label: english ? 'shadow $\\mat{P}\\vb{b}$' : 'sombra $\\mat{P}\\vb{b}$', color: ROLE.w, kind: 'arrow' },
            { label: '$\\vb{b} - \\mat{P}\\vb{b}$', color: ROLE.v, kind: 'line' },
            { label: english ? 'line $\\col(\\mat{P})$' : 'recta $\\col(\\mat{P})$', color: 'var(--ink-2)', kind: 'line' },
            { label: english ? 'light direction $\\nullsp(\\mat{P})$' : 'dirección de la luz $\\nullsp(\\mat{P})$', color: 'var(--viz-7)', kind: 'dash' },
            { label: english ? 'orthogonal projection $\\vb{p}$' : 'proyección ortogonal $\\vb{p}$', color: 'var(--ink-2)', kind: 'dot' },
          ]}
        />
      </div>
      <Plot x={[-2.6, 4.4]} y={[-1.5, 4.4]} grid="major" ariaLabel={english ? 'Projection of b onto a line along an oblique direction' : 'Proyección de b sobre una recta a lo largo de una dirección inclinada'}>
        {rays && rayLines.map((pt, i) => <InfiniteLine key={i} point={pt} direction={d} color="var(--viz-7)" width={1} opacity={0.16} />)}
        <InfiniteLine point={[0, 0]} direction={d} color="var(--viz-7)" width={1.5} dashed opacity={0.9} />
        <InfiniteLine point={[0, 0]} direction={s} color="var(--ink-2)" width={2} />
        {circle && eObl > 1e-3 && <MathCircle center={b} r={eObl} color="var(--viz-1)" width={1.25} dashed fill="var(--viz-1)" fillOpacity={0.05} />}
        {circle && !isOrtho && eObl > 1e-3 && <Segment from={Pb} to={mirror} color="var(--viz-1)" width={7} opacity={0.28} />}
        {ortho && !isOrtho && (
          <>
            <Segment from={b} to={p} color="var(--ink-2)" width={1.5} dashed />
            <RightAngleMark at={p} u={s} v={[b[0] - p[0], b[1] - p[1]]} />
            <PointMark at={p} color="var(--ink-2)" r={4.5} hollow label="\vb{p}" labelOffset={[side * n[0] * -10 + 14, side * n[1] * 10 + 4]} />
          </>
        )}
        {!isOrtho && eObl > 0.3 && (
          <Segment from={Pb} to={[Pb[0] + nb[0] * arcR * 1.9, Pb[1] + nb[1] * arcR * 1.9]} color="var(--ink-3)" width={1.25} dashed />
        )}
        {!isOrtho && eObl > 0.3 && <Curve points={arc} color="var(--viz-7)" width={1.5} />}
        {!isOrtho && eObl > 0.3 && <Label at={[Pb[0] + (arcR + 0.22) * Math.cos(am), Pb[1] + (arcR + 0.22) * Math.sin(am)]} tex="\varphi" />}
        <Segment from={Pb} to={b} color="var(--viz-8)" width={2.5} />
        <Arrow to={Pb} color={ROLE.w} width={2.5} label="\mat{P}\vb{b}" labelOffset={[side * n[0] * -16 + 4, side * n[1] * 16 + 6]} />
        <Label at={[Math.cos(theta) * 3.75, Math.sin(theta) * 3.75 + 0.28]} tex="\col(\mat{P})" />
        <DraggableVector value={b} onChange={setB} color={ROLE.u} label="\vb{b}" snap={0.05} name="vector b" />
        <Draggable
          value={[R_HANDLE * s[0], R_HANDLE * s[1]]}
          onChange={(q) => setTheta(Math.atan2(q[1], q[0]))}
          constrain={(q) => {
            const r = Math.hypot(q[0], q[1]) || 1;
            return [(q[0] / r) * R_HANDLE, (q[1] / r) * R_HANDLE];
          }}
          color="var(--ink-2)"
          r={6}
          name={english ? 'line direction' : 'dirección de la recta'}
        />
      </Plot>
    </Widget>
  );
}
