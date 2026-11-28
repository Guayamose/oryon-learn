import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Widget,
  Slider,
  Button,
  Toggle,
  Readout,
  LiveTex,
  Legend,
  Callout,
  ControlGroup,
  RichText,
  useThemeTokens,
  ROLE,
  fmt,
  type Vec2,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D } from '@/widgets/kit/Scene3D';
import { add3, sub3, scale3, dot3, norm3, unit3, lerp3, projectOntoPlane, planeFrame, texCol, useElementWidth, animate01, chipStyle } from './lib';
import { DragHandle, Dot3D, Seg3D, Poly3D, Circle3D, PlanePatch, GlassSphere, RightAngle3D, WheelZoomWithModifier, OrbitTarget, clipToSquare } from './lib3d';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  La sombra más cercana.
  Pregunta: ¿qué punto del plano C(A) está más cerca de b y cómo se reconoce?
  El usuario mueve el candidato Ax por el plano (o b, o las columnas). Una esfera centrada en b con radio
  ‖b − Ax‖ corta el plano en un círculo que pasa por Ax; el círculo se encoge hasta el punto p cuando Ax → p,
  y entonces la esfera es tangente al plano. Las lecturas muestran Pitágoras y Aᵀ(b − Ax), que se anula en x̂.
*/

const A1: Vec3 = [2.0, 0.0, 0.4];
const A2: Vec3 = [0.4, 1.8, 0.3];
const B0: Vec3 = [0.3, 0.5, 1.7];
const X0: Vec2 = [0.75, 0.75];
const L = 2.4; // semilado del trozo de plano dibujado (coordenadas ortonormales del plano)
const XMAX = 2.5;
const BOX = 3; // límite de las coordenadas de b y de las columnas

const clampBox = (p: Vec3): Vec3 => p.map((c) => Math.max(-BOX, Math.min(BOX, Math.round(c * 100) / 100))) as Vec3;

const CAM_WIDE: { position: Vec3; target: Vec3 } = { position: [5.5, -5.6, 4.0], target: [0.55, 0.45, 1.05] };
const CAM_NARROW: { position: Vec3; target: Vec3 } = { position: [6.8, -7.0, 5.0], target: [0.55, 0.45, 1.05] };

/** Muestra el plano C(A), b, su proyección p, el error y la esfera de radio ‖b − Ax‖ alrededor de b. */
export default function SombraMasCercana({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const t = useThemeTokens();
  const [sceneRef, sceneW] = useElementWidth<HTMLDivElement>();
  const narrow = sceneW < 520;
  const [a1, setA1] = useState<Vec3>(A1);
  const [a2, setA2] = useState<Vec3>(A2);
  const [b, setB] = useState<Vec3>(B0);
  const [x, setX] = useState<Vec2>(X0);
  const [showSphere, setShowSphere] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const stopAnim = useRef<null | (() => void)>(null);
  useEffect(() => () => stopAnim.current?.(), []);

  const proj = useMemo(() => projectOntoPlane(a1, a2, b), [a1, a2, b]);
  const frame = useMemo(() => planeFrame(a1, a2), [a1, a2]);
  const Ax = add3(scale3(a1, x[0]), scale3(a2, x[1]));
  const r = norm3(sub3(b, Ax));
  const p = proj?.p ?? Ax;
  const d = proj ? norm3(proj.e) : NaN;
  const s = norm3(sub3(p, Ax));
  const g: Vec2 = [dot3(a1, sub3(b, Ax)), dot3(a2, sub3(b, Ax))];
  const atMin = proj !== null && s < 0.03;

  // rejilla de coordenadas x1, x2 sobre el plano, recortada al cuadrado dibujado
  const gridLines = useMemo(() => {
    if (!proj) return [] as { pts: Vec3[]; axis: boolean }[];
    const { u, v } = frame;
    const c1: [number, number] = [dot3(a1, u), dot3(a1, v)];
    const c2: [number, number] = [dot3(a2, u), dot3(a2, v)];
    const out: { pts: Vec3[]; axis: boolean }[] = [];
    const to3 = (q: [number, number]): Vec3 => add3(scale3(u, q[0]), scale3(v, q[1]));
    for (let k = -4; k <= 4; k++) {
      for (const [base, dir] of [
        [c1, c2],
        [c2, c1],
      ] as const) {
        const p0: [number, number] = [k * base[0], k * base[1]];
        const seg = clipToSquare(p0, [dir[0], dir[1]], L);
        if (!seg) continue;
        const qa: [number, number] = [p0[0] + seg[0] * dir[0], p0[1] + seg[0] * dir[1]];
        const qb: [number, number] = [p0[0] + seg[1] * dir[0], p0[1] + seg[1] * dir[1]];
        out.push({ pts: [to3(qa), to3(qb)], axis: k === 0 });
      }
    }
    return out;
  }, [a1, a2, frame, proj]);

  /** Coordenadas x del punto del plano más cercano a q (q ya está en el plano al arrastrar). */
  const xOf = (q: Vec3): Vec2 | null => {
    const pr = projectOntoPlane(a1, a2, q);
    return pr ? pr.xh : null;
  };
  const onDragAx = (q: Vec3) => {
    stopAnim.current?.();
    // recorte al trozo de plano visible
    const cu = Math.max(-L, Math.min(L, dot3(q, frame.u)));
    const cv = Math.max(-L, Math.min(L, dot3(q, frame.v)));
    const xx = xOf(add3(scale3(frame.u, cu), scale3(frame.v, cv)));
    if (xx) setX([Math.max(-XMAX, Math.min(XMAX, xx[0])), Math.max(-XMAX, Math.min(XMAX, xx[1]))]);
  };
  const goToMin = () => {
    if (!proj) return;
    stopAnim.current?.();
    const from = x;
    const to = proj.xh;
    stopAnim.current = animate01(900, (k) => setX([from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]));
  };
  const reset = () => {
    stopAnim.current?.();
    setA1(A1);
    setA2(A2);
    setB(B0);
    setX(X0);
    setShowSphere(true);
    setShowGrid(true);
  };
  const setBInPlane = () => {
    stopAnim.current?.();
    setB(add3(scale3(a1, 0.6), scale3(a2, 0.7)).map((c) => Math.round(c * 100) / 100) as Vec3);
  };
  const setBPerp = () => {
    stopAnim.current?.();
    setB(scale3(frame.n[2] >= 0 ? frame.n : scale3(frame.n, -1), 1.8).map((c) => Math.round(c * 100) / 100) as Vec3);
  };

  const cam = narrow ? CAM_NARROW : CAM_WIDE;
  const blue = t.viz[0];
  const red = t.viz[7];
  const magenta = t.viz[4];
  const planeColor = t.ink3;
  // dirección auxiliar para el ángulo recto cuando Ax coincide con p
  const inPlaneDir = s > 0.05 ? sub3(Ax, p) : frame.u;

  let status = null;
  if (!proj)
    status = (
      <Callout tone="warn">
        <RichText text={english ? 'The columns are (nearly) parallel: they span a line rather than a plane, and $\\mat{A}\\T\\mat{A}$ is (nearly) singular.' : 'Las columnas son (casi) paralelas: generan una recta, no un plano, y $\\mat{A}\\T\\mat{A}$ es (casi) singular.'} />
      </Callout>
    );
  else if (d < 0.02)
    status = (
      <Callout tone="info">
        <RichText text={english ? '$\\vb{b}$ is in the plane: $\\mat{A}\\vb{x} = \\vb{b}$ has an exact solution and minimum distance is $0$.' : '$\\vb{b}$ está en el plano: el sistema $\\mat{A}\\vb{x} = \\vb{b}$ tiene solución exacta y la distancia mínima es $0$.'} />
      </Callout>
    );
  else if (atMin)
    status = (
      <Callout tone="good">
        <RichText text={english ? 'Minimum: the sphere touches the plane only at $\\vb{p}$. The error is perpendicular to both columns, so $\\mat{A}\\T(\\vb{b} - \\mat{A}\\hat{\\vb{x}}) = \\vb{0}$.' : 'Mínimo: la esfera solo toca el plano en $\\vb{p}$. El error es perpendicular a las dos columnas, así que $\\mat{A}\\T(\\vb{b} - \\mat{A}\\hat{\\vb{x}}) = \\vb{0}$.'} />
      </Callout>
    );
  else
    status = (
      <Callout tone="info">
        <RichText text={english ? 'The sphere intersects the plane in a circle through $\\mat{A}\\vb{x}$: points inside are closer to $\\vb{b}$. The circle is always centered at $\\vb{p}$.' : 'La esfera corta el plano en un círculo que pasa por $\\mat{A}\\vb{x}$: los puntos de dentro están más cerca de $\\vb{b}$. El centro del círculo es siempre $\\vb{p}$.'} />
      </Callout>
    );

  const labelOff = (v: Vec3, k = 0.32): Vec3 => add3(v, scale3(unit3(v), k));

  return (
    <Widget
      locale={locale}
      hint={english ? 'Drag $\\mat{A}\\vb{x}$ across the plane (or use the sliders), the tip of $\\vb{b}$, or the column tips. Drag the background to rotate; Ctrl + wheel zooms.' : 'Arrastra el punto $\\mat{A}\\vb{x}$ por el plano (o usa los deslizadores), la punta de $\\vb{b}$ o las de las columnas. Gira la escena arrastrando el fondo; Ctrl + rueda acerca.'}
      onReset={reset}
      controls={
        <>
          <ControlGroup title={english ? 'Candidate' : 'Candidato'}>
            <Slider label="$x_1$" value={x[0]} min={-XMAX} max={XMAX} step={0.01} color={ROLE.e1} onChange={(v) => { stopAnim.current?.(); setX([v, x[1]]); }} format={(v) => fmt(v, 2)} />
            <Slider label="$x_2$" value={x[1]} min={-XMAX} max={XMAX} step={0.01} color={ROLE.e2} onChange={(v) => { stopAnim.current?.(); setX([x[0], v]); }} format={(v) => fmt(v, 2)} />
          </ControlGroup>
          <Button variant="primary" onClick={goToMin} disabled={!proj || atMin}>
            {english ? 'Go to minimum' : 'Ir al mínimo'}
          </Button>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" style={chipStyle} onClick={setBInPlane}>
              {english ? 'b in the plane' : 'b en el plano'}
            </button>
            <button type="button" style={chipStyle} onClick={setBPerp}>
              {english ? 'b perpendicular to the plane' : 'b perpendicular al plano'}
            </button>
          </div>
          <Toggle label={english ? 'Sphere of radius $\\norm{\\vb{b} - \\mat{A}\\vb{x}}$' : 'Esfera de radio $\\norm{\\vb{b} - \\mat{A}\\vb{x}}$'} checked={showSphere} onChange={setShowSphere} />
          <Toggle label={english ? 'Plane grid $x_1, x_2$' : 'Rejilla $x_1, x_2$ del plano'} checked={showGrid} onChange={setShowGrid} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Radius $\\norm{\\vb{b} - \\mat{A}\\vb{x}}$' : 'Radio $\\norm{\\vb{b} - \\mat{A}\\vb{x}}$'} value={fmt(r, 3)} emphasis />
          <Readout label={english ? 'Minimum $\\norm{\\vb{b} - \\vb{p}}$' : 'Mínimo $\\norm{\\vb{b} - \\vb{p}}$'} value={proj ? fmt(d, 3) : (english ? 'n/a' : 'n/d')} color={ROLE.v} />
          <Readout label="$\norm{\vb{p} - \mat{A}\vb{x}}$" value={proj ? fmt(s, 3) : (english ? 'n/a' : 'n/d')} />
          {proj && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              <RichText text={`${english ? 'Pythagoras' : 'Pitágoras'}: $${fmt(r * r, 2).replace('−', '-')} = ${fmt(d * d, 2)} + ${fmt(s * s, 2)}$`} />
            </div>
          )}
          <LiveTex tex={`\\mat{A}\\T(\\vb{b} - \\mat{A}\\vb{x}) = ${texCol(g, 2)}`} />
          {proj && <Readout label={english ? '$\\hat{\\vb{x}}$ (the minimum)' : '$\\hat{\\vb{x}}$ (el mínimo)'} value={`(${fmt(proj.xh[0], 2)}, ${fmt(proj.xh[1], 2)})`} />}
          {status}
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: '$\\vb{b}$', color: ROLE.u, kind: 'arrow' },
            { label: '$\\vb{a}_1$', color: ROLE.e1, kind: 'arrow' },
            { label: '$\\vb{a}_2$', color: ROLE.e2, kind: 'arrow' },
            { label: english ? 'plane $\\col(\\mat{A})$' : 'plano $\\col(\\mat{A})$', color: 'var(--ink-3)', kind: 'area' },
            { label: english ? '$\\vb{p}$, projection of $\\vb{b}$' : '$\\vb{p}$, proyección de $\\vb{b}$', color: ROLE.w, kind: 'arrow' },
            { label: 'error $\\vb{e} = \\vb{b} - \\vb{p}$', color: ROLE.v, kind: 'line' },
            { label: english ? 'candidate $\\mat{A}\\vb{x}$' : 'candidato $\\mat{A}\\vb{x}$', color: 'var(--ink)', kind: 'dot' },
          ]}
        />
      </div>
      <div ref={sceneRef}>
        <Scene3D key={narrow ? 'n' : 'w'} height={narrow ? 380 : 500} extent={3} grid={false} camera={cam.position} ariaLabel={english ? 'Plane spanned by two columns, vector b, its projection p, and a sphere centered at b' : 'Plano generado por dos columnas, el vector b, su proyección p y una esfera centrada en b'}>
          <WheelZoomWithModifier />
          <OrbitTarget target={cam.target} />
          {proj && <PlanePatch center={[0, 0, 0]} u={frame.u} v={frame.v} hu={L} hv={L} color={planeColor} opacity={0.13} />}
          {proj && showGrid && gridLines.map((gl, i) => <Seg3D key={i} from={gl.pts[0]} to={gl.pts[1]} color={planeColor} width={gl.axis ? 1.4 : 1} opacity={gl.axis ? 0.75 : 0.35} />)}
          {/* columnas */}
          <Arrow3D to={a1} color={t.viz[1]} />
          <Arrow3D to={a2} color={t.viz[2]} />
          <Label3D at={labelOff(a1)} tex="\vb{a}_1" />
          <Label3D at={labelOff(a2)} tex="\vb{a}_2" />
          {/* b y su proyección */}
          <Arrow3D to={b} color={blue} />
          <Label3D at={labelOff(b, 0.3)} tex="\vb{b}" />
          {proj && norm3(p) > 0.05 && <Arrow3D to={p} color={magenta} width={0.035} />}
          {proj && d > 0.05 && <Arrow3D from={p} to={b} color={red} width={0.03} />}
          {proj && <Dot3D at={p} color={magenta} r={0.07} />}
          {proj && <Label3D at={add3(p, [-0.12, 0.1, -0.3])} tex="\vb{p}" />}
          {proj && d > 0.2 && <Label3D at={add3(lerp3(p, b, 0.38), scale3(unit3(s > 0.05 ? sub3(p, Ax) : frame.v), 0.2))} tex="\vb{e}" />}
          {/* triángulo de Pitágoras */}
          {proj && s > 0.05 && <Seg3D from={Ax} to={b} color={t.ink} width={1.6} dashed />}
          {proj && s > 0.05 && <Seg3D from={p} to={Ax} color={magenta} width={1.6} dashed opacity={0.9} />}
          {proj && d > 0.12 && <RightAngle3D at={p} u={sub3(b, p)} v={inPlaneDir} size={Math.min(0.24, d * 0.4)} color={t.ink2} />}
          {/* esfera de radio ‖b − Ax‖ y su corte con el plano (un círculo de centro p que pasa por Ax) */}
          {showSphere && r > 0.02 && <GlassSphere center={b} r={r} color={blue} opacity={t.theme === 'dark' ? 0.13 : 0.1} />}
          {showSphere && proj && s > 0.02 && <Circle3D center={p} u={frame.u} v={frame.v} r={s} color={blue} width={2.2} />}
          {/* candidato arrastrable sobre el plano */}
          {proj && <DragHandle pos={Ax} color={t.ink} planeNormal={frame.n} onChange={onDragAx} radius={0.1} />}
          {(!atMin || !proj) && <Label3D at={add3(Ax, [0.12, -0.12, -0.32])} tex="\mat{A}\vb{x}" />}
          {/* asas de b y de las columnas */}
          <DragHandle pos={b} color={blue} onChange={(q) => { stopAnim.current?.(); setB(clampBox(q)); }} radius={0.1} />
          <DragHandle pos={a1} color={t.viz[1]} onChange={(q) => setA1(clampBox(q))} radius={0.09} />
          <DragHandle pos={a2} color={t.viz[2]} onChange={(q) => setA2(clampBox(q))} radius={0.09} />
          {!proj && <Poly3D points={[scale3(unit3(a1), -3), scale3(unit3(a1), 3)]} color={planeColor} width={2} />}
        </Scene3D>
      </div>
    </Widget>
  );
}
