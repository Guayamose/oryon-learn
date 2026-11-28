import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Segment,
  InfiniteLine,
  PointMark,
  Label,
  Toggle,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  useThemeTokens,
  ROLE,
  fmt,
  type Vec2,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D } from '@/widgets/kit/Scene3D';
import { add3, sub3, scale3, norm3, unit3, dot3, fitLine, texCol, useElementWidth, chipStyle } from './lib';
import { Seg3D, Poly3D, PlanePatch, RightAngle3D, Dot3D, WheelZoomWithModifier, OrbitTarget } from './lib3d';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Dos imágenes de la regresión.
  Pregunta: ¿qué tienen que ver tres puntos y una recta con un vector y un plano en R³?
  A la izquierda, tres puntos (t_i, y_i) y la recta de mínimos cuadrados con sus residuos verticales.
  A la derecha, el mismo problema en R³ (un eje por observación): b = (y_1, y_2, y_3), el plano col(A)
  generado por 1 = (1, 1, 1) y t = (t_1, t_2, t_3), la proyección p y el error e. Mover un punto mueve
  a la vez b, el plano y p. Los tres residuos de la izquierda son las tres componentes de e.
*/

const PTS0: Vec2[] = [
  [0.8, 0.8],
  [2.0, 3.2],
  [3.2, 2.0],
];
const EXAMPLE: Vec2[] = [
  [1, 1],
  [2, 2],
  [3, 2],
];

/*
  La escena dibuja R³ girado: una rotación fija (determinante +1, conserva longitudes y ángulos) lleva el plano
  de los datos iniciales a la horizontal, con 1 a lo largo del eje x de la pantalla y el error hacia arriba.
  Los tres ejes de observación se dibujan rotulados en su posición girada.
*/
const R1: Vec3 = [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)];
const R2: Vec3 = [1 / Math.sqrt(2), 0, -1 / Math.sqrt(2)];
const R3: Vec3 = [-1 / Math.sqrt(6), 2 / Math.sqrt(6), -1 / Math.sqrt(6)];
const S = (v: Vec3): Vec3 => [dot3(R1, v), dot3(R2, v), dot3(R3, v)];

const CAM_WIDE: { position: Vec3; target: Vec3 } = { position: [1.5, -4.6, 5.3], target: [2.2, -0.6, 0.45] };
const CAM_NARROW: { position: Vec3; target: Vec3 } = { position: [1.3, -5.6, 6.5], target: [2.2, -0.6, 0.45] };
const E3: Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

export default function DosImagenes({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const th = useThemeTokens();
  const [pts, setPts] = useState<Vec2[]>(PTS0);
  const [active, setActive] = useState<number | null>(null);
  const [showDecomp, setShowDecomp] = useState(true);
  const [showLegs, setShowLegs] = useState(false);
  const [wrapRef, wrapW] = useElementWidth<HTMLDivElement>();
  const twoCols = wrapW >= 620;

  const fit = useMemo(() => fitLine(pts), [pts]);
  // vectores de R³ en coordenadas de observación
  const b: Vec3 = [pts[0][1], pts[1][1], pts[2][1]];
  const tv: Vec3 = [pts[0][0], pts[1][0], pts[2][0]];
  const one: Vec3 = [1, 1, 1];
  const p: Vec3 | null = fit ? add3(scale3(one, fit.C), scale3(tv, fit.D)) : null;
  const e: Vec3 | null = p ? sub3(b, p) : null;
  const resid = fit ? pts.map(([t, y]) => y - fit.C - fit.D * t) : [0, 0, 0];

  // base ortonormal del plano (1/√3 y la parte centrada de t) y trozo de plano que contiene todo lo dibujado
  const plane = useMemo(() => {
    const q1 = unit3(one);
    const tc = sub3(tv, scale3(q1, dot3(tv, q1)));
    if (norm3(tc) < 1e-9) return null;
    const q2 = unit3(tc);
    const items = [[0, 0, 0] as Vec3, one, tv, ...(p ? [p] : [])];
    const c1 = items.map((v) => dot3(v, q1));
    const c2 = items.map((v) => dot3(v, q2));
    const lo1 = Math.min(...c1) - 0.35;
    const hi1 = Math.max(...c1) + 0.45;
    const lo2 = Math.min(...c2) - 0.45;
    const hi2 = Math.max(...c2) + 0.45;
    const center = add3(scale3(q1, (lo1 + hi1) / 2), scale3(q2, (lo2 + hi2) / 2));
    return { q1, q2, center, hu: (hi1 - lo1) / 2, hv: (hi2 - lo2) / 2 };
  }, [tv[0], tv[1], tv[2], p?.[0], p?.[1], p?.[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPt = (i: number, q: Vec2) => setPts((cur) => cur.map((c, j) => (j === i ? ([Math.max(0, Math.min(4.2, q[0])), Math.max(0, Math.min(3.9, q[1]))] as Vec2) : c)));
  const reset = () => {
    setPts(PTS0);
    setShowDecomp(true);
    setShowLegs(false);
  };

  const cam = twoCols ? CAM_WIDE : CAM_NARROW;
  const axisEnd = 2.3;
  // recorrido de p a b eje a eje: tramos de longitud e_1, e_2, e_3 (los residuos)
  const legs: Vec3[] = [];
  if (p && e) {
    let cur = p;
    legs.push(S(cur));
    for (let i = 0; i < 3; i++) {
      cur = add3(cur, scale3(E3[i], e[i]));
      legs.push(S(cur));
    }
  }
  const eN = e ? norm3(e) : 0;

  return (
    <Widget
      layout="bottom"
      locale={locale}
      hint={english ? 'Drag the three points on the left vertically and horizontally. Rotate the scene on the right by dragging the background.' : 'Arrastra los tres puntos de la izquierda, en vertical y en horizontal. Gira la escena de la derecha arrastrando el fondo.'}
      onReset={reset}
      controls={
        <>
          <Toggle label={english ? 'Decompose $\\vb{p} = \\hat C\\,\\vb{1} + \\hat D\\,\\vb{t}$' : 'Descomponer $\\vb{p} = \\hat C\\,\\vb{1} + \\hat D\\,\\vb{t}$'} checked={showDecomp} onChange={setShowDecomp} />
          <Toggle label={english ? 'Go from $\\vb{p}$ to $\\vb{b}$ along the axes: $e_1, e_2, e_3$' : 'Ir de $\\vb{p}$ a $\\vb{b}$ por los ejes: $e_1, e_2, e_3$'} checked={showLegs} onChange={setShowLegs} />
          <div>
            <button type="button" style={chipStyle} onClick={() => setPts(EXAMPLE)}>
              {english ? 'Example from the text' : 'Ejemplo del texto'}
            </button>
          </div>
        </>
      }
      readouts={
        <>
          <div style={{ flexBasis: '100%', overflowX: 'auto' }}>
            {fit && p && e ? (
              <LiveTex tex={`\\vb{b} = ${texCol(b, 2)}, \\quad \\vb{p} = ${texCol(p, 2)}, \\quad \\vb{e} = ${texCol(e, 2)}`} />
            ) : (
              <LiveTex tex={`\\vb{b} = ${texCol(b, 2)}`} />
            )}
          </div>
          {fit && e && (
            <>
              <Readout label="$\hat C$" value={fmt(fit.C, 3)} />
              <Readout label="$\hat D$" value={fmt(fit.D, 3)} />
              <Readout label="$\norm{\vb{e}}^2 = e_1^2 + e_2^2 + e_3^2$" value={fmt(dot3(e, e), 3)} emphasis color={ROLE.v} />
              <Readout label="$\vb{1}\T\vb{e}$" value={fmt(dot3(one, e), 3)} />
              <Readout label="$\vb{t}\T\vb{e}$" value={fmt(dot3(tv, e), 3)} />
            </>
          )}
          {!fit && (
            <div style={{ flexBasis: '100%' }}>
              <Callout tone="warn">
                <RichText text={english ? 'All three $t_i$ coincide: $\\vb{t}$ is parallel to $\\vb{1}$, $\\col(\\mat{A})$ is a line, and there are infinitely many optimal lines.' : 'Las tres $t_i$ coinciden: $\\vb{t}$ es paralelo a $\\vb{1}$, $\\col(\\mat{A})$ es una recta y hay infinitas rectas óptimas.'} />
              </Callout>
            </div>
          )}
        </>
      }
    >
      <div style={{ padding: '2px 4px 8px' }}>
        <Legend
          items={[
            { label: english ? 'data: $\\vb{b} = (y_1, y_2, y_3)$' : 'datos: $\\vb{b} = (y_1, y_2, y_3)$', color: ROLE.data, kind: 'dot' },
            { label: english ? 'fit: $\\vb{p} = \\mat{A}\\hat{\\vb{x}}$' : 'ajuste: $\\vb{p} = \\mat{A}\\hat{\\vb{x}}$', color: ROLE.w, kind: 'line' },
            { label: english ? 'residuals: $\\vb{e} = \\vb{b} - \\vb{p}$' : 'residuos: $\\vb{e} = \\vb{b} - \\vb{p}$', color: ROLE.v, kind: 'line' },
            { label: english ? 'column $\\vb{1}$' : 'columna $\\vb{1}$', color: ROLE.e1, kind: 'arrow' },
            { label: english ? 'column $\\vb{t}$' : 'columna $\\vb{t}$', color: ROLE.e2, kind: 'arrow' },
          ]}
        />
      </div>
      <div ref={wrapRef} style={{ display: 'grid', gridTemplateColumns: twoCols ? 'minmax(0, 1fr) minmax(0, 1.08fr)' : 'minmax(0, 1fr)', gap: twoCols ? 14 : 10, alignItems: 'start' }}>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, margin: '0 0 4px 6px' }}>
            <RichText text={english ? 'Data space: three points and a line' : 'Espacio de los datos: tres puntos y una recta'} />
          </div>
          <Plot x={[-0.4, 4.4]} y={[-0.35, 4.0]} xLabel="t" yLabel="y" ariaLabel={english ? 'Three points, the least-squares line, and residuals' : 'Tres puntos, la recta de mínimos cuadrados y los residuos'}>
            {fit && <InfiniteLine point={[0, fit.C]} direction={[1, fit.D]} color={ROLE.w} width={2.25} />}
            {fit &&
              pts.map(([t, y], i) => (
                <g key={`r${i}`}>
                  <Segment from={[t, fit.C + fit.D * t]} to={[t, y]} color="var(--viz-8)" width={active === i ? 3.5 : 2.25} />
                  {Math.abs(resid[i]) > 0.22 && <Label at={[t, (y + fit.C + fit.D * t) / 2]} tex={`e_${i + 1}`} offset={[t > 3.7 ? -14 : 14, 0]} />}
                  <PointMark at={[t, fit.C + fit.D * t]} color={ROLE.w} r={4} hollow />
                </g>
              ))}
            {pts.map((pt, i) => (
              <Draggable
                key={`p${i}`}
                value={pt}
                onChange={(q) => setPt(i, q)}
                onDragStart={() => setActive(i)}
                onDragEnd={() => setActive(null)}
                color={ROLE.data}
                r={7}
                snap={0.05}
                label={`(t_${i + 1}, y_${i + 1})`}
                labelOffset={[0, resid[i] >= 0 ? (pt[1] > 3.55 ? 22 : -22) : pt[1] < 0.4 ? -22 : 22]}
                name={`${english ? 'point' : 'punto'} ${i + 1}`}
              />
            ))}
          </Plot>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, margin: '0 0 4px 6px' }}>
            <RichText text={english ? 'The same problem in $\\R^3$: one axis per observation' : 'El mismo problema en $\\R^3$: un eje por observación'} />
          </div>
          <Scene3D key={twoCols ? 'w' : 'n'} height={twoCols ? 400 : 360} extent={4} grid={false} axes={false} camera={cam.position} ariaLabel={english ? 'Vector b, the plane spanned by 1 and t, projection p, and error e in R3' : 'El vector b, el plano generado por 1 y t, la proyección p y el error e en R3'}>
            <WheelZoomWithModifier />
            <OrbitTarget target={cam.target} />
            {/* ejes positivos: uno por observación */}
            {E3.map((a, k) => {
              const on = active === k;
              const dir = S(a);
              return (
                <group key={k}>
                  <Seg3D from={[0, 0, 0]} to={scale3(dir, axisEnd)} color={on ? th.viz[0] : th.axis} width={on ? 3 : 1.5} />
                  <Seg3D from={[0, 0, 0]} to={scale3(dir, -0.4)} color={th.axis} width={1} opacity={0.6} />
                  <Label3D at={scale3(dir, axisEnd + 0.42)} text={`obs. ${k + 1}`} color={on ? th.ink : th.ink2} />
                </group>
              );
            })}
            {plane && <PlanePatch center={S(plane.center)} u={S(plane.q1)} v={S(plane.q2)} hu={plane.hu} hv={plane.hv} color={th.ink3} opacity={0.15} />}
            <Arrow3D to={S(one)} color={th.viz[1]} width={0.04} />
            <Label3D at={add3(S(one), [-0.15, 0.32, 0.08])} tex="\vb{1}" />
            <Arrow3D to={S(tv)} color={th.viz[2]} width={0.04} />
            <Label3D at={S(add3(tv, scale3(unit3(tv), 0.32)))} tex="\vb{t}" />
            <Arrow3D to={S(b)} color={th.viz[0]} width={0.045} />
            <Label3D at={S(add3(b, scale3(unit3(b), 0.34)))} tex="\vb{b}" />
            {p && e && fit && (
              <>
                {showDecomp && (
                  <>
                    <Seg3D from={[0, 0, 0]} to={S(scale3(one, fit.C))} color={th.viz[1]} width={3} dashed />
                    <Seg3D from={S(scale3(one, fit.C))} to={S(p)} color={th.viz[2]} width={3} dashed />
                  </>
                )}
                <Arrow3D to={S(p)} color={th.viz[4]} width={0.04} />
                <Dot3D at={S(p)} color={th.viz[4]} r={0.06} />
                <Label3D at={S(add3(p, eN > 1e-6 ? scale3(e, -0.32 / eN) : [0, 0, -0.3]))} tex="\vb{p}" />
                {eN > 0.06 && <Arrow3D from={S(p)} to={S(b)} color={th.viz[7]} width={0.03} />}
                {eN > 0.3 && plane && <Label3D at={S(add3(scale3(add3(p, b), 0.5), scale3(plane.q2, -0.24)))} tex="\vb{e}" />}
                {eN > 0.12 && plane && <RightAngle3D at={S(p)} u={S(e)} v={S(plane.q1)} size={Math.min(0.22, eN * 0.45)} color={th.ink2} />}
                {showLegs && eN > 0.05 && <Poly3D points={legs} color={th.viz[7]} width={1.5} dashed opacity={0.9} />}
              </>
            )}
          </Scene3D>
        </div>
      </div>
    </Widget>
  );
}
