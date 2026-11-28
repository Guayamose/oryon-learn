import { useEffect, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Polygon,
  Curve,
  InfiniteLine,
  Label,
  Segmented,
  Slider,
  Button,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  ROLE,
  matVec2,
  matMul2,
  type Mat2,
  type Vec2,
  type LegendItem,
} from '@/widgets/kit';
import { HAND, UNIT_CIRCLE, tx, useElementWidth } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Rotar o reflejar.
  Pregunta: ¿qué distingue a las dos familias de matrices ortogonales 2x2 y qué sale al componer reflexiones?
  Una mano (asimétrica) se transforma con R_θ o con F_θ. Las columnas Qe₁ y Qe₂ son siempre unitarias y
  perpendiculares; en una rotación Qe₂ va 90° por delante de Qe₁ (det = +1) y en una reflexión 90° por detrás
  (det = -1), y la mano derecha sale izquierda. «Animar desde I» muestra que a una reflexión no se llega girando:
  el camino recto pasa por det = 0. En el modo «Dos reflexiones», F_β F_α es la rotación de ángulo 2(β - α).
*/

const deg = Math.PI / 180;
const R = (t: number): Mat2 => [
  [Math.cos(t), -Math.sin(t)],
  [Math.sin(t), Math.cos(t)],
];
/** Reflexión respecto a la recta que forma un ángulo φ con el eje x (en la notación del texto, F_θ con θ = 2φ). */
const Fline = (phi: number): Mat2 => [
  [Math.cos(2 * phi), Math.sin(2 * phi)],
  [Math.sin(2 * phi), -Math.cos(2 * phi)],
];
const I2: Mat2 = [
  [1, 0],
  [0, 1],
];
const lerpM = (a: Mat2, b: Mat2, t: number): Mat2 => [
  [a[0][0] + (b[0][0] - a[0][0]) * t, a[0][1] + (b[0][1] - a[0][1]) * t],
  [a[1][0] + (b[1][0] - a[1][0]) * t, a[1][1] + (b[1][1] - a[1][1]) * t],
];
const det = (m: Mat2) => m[0][0] * m[1][1] - m[0][1] * m[1][0];
const isOrth = (m: Mat2) => {
  const a = m[0][0] * m[0][0] + m[1][0] * m[1][0] - 1;
  const b = m[0][1] * m[0][1] + m[1][1] * m[1][1] - 1;
  const c = m[0][0] * m[0][1] + m[1][0] * m[1][1];
  return Math.hypot(a, b, c) < 1e-9;
};

/** La mano, reducida y desplazada lejos del origen: así la rotación se ve como un giro alrededor de 0. */
const HAND_C: Vec2 = [1.45, -0.25];
const SHAPE: Vec2[] = HAND.map(([x, y]) => [HAND_C[0] + 0.6 * x, HAND_C[1] + 0.6 * y] as Vec2);
const apply = (m: Mat2, pts: Vec2[]) => pts.map((p) => matVec2(m, p));

/** Arco de radio r entre los ángulos a0 y a1 (radianes), con punta de flecha al final. */
function ArcArrow({ r, a0, a1, color, width = 1.5 }: { r: number; a0: number; a1: number; color: string; width?: number }) {
  if (Math.abs(a1 - a0) < 0.02) return null;
  const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) / 0.05));
  const pts: Vec2[] = Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [r * Math.cos(a), r * Math.sin(a)] as Vec2;
  });
  const end = pts[pts.length - 1];
  const prev = pts[Math.max(0, pts.length - 3)];
  return (
    <g>
      <Curve points={pts.slice(0, -1)} color={color} width={width} />
      <Arrow from={prev} to={end} color={color} width={width} headSize={7} />
    </g>
  );
}

/**
 * Interactivo de m02-l09: rotaciones y reflexiones del plano aplicadas a una mano, el signo del determinante,
 * el camino imposible de I a una reflexión y la composición de dos reflexiones.
 */
export default function RotationVsReflection({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [mode, setMode] = useState<'one' | 'two'>('one');
  const [kind, setKind] = useState<'rot' | 'ref'>('ref');
  const [theta, setTheta] = useState(100);
  const [alpha, setAlpha] = useState(10);
  const [beta, setBeta] = useState(70);
  const [t, setT] = useState(1);
  const raf = useRef(0);
  const [stageRef, stageW] = useElementWidth<HTMLDivElement>(600);
  const narrow = stageW < 480;

  const play = () => {
    cancelAnimationFrame(raf.current);
    const start = performance.now();
    const dur = 1800;
    const tick = (now: number) => {
      const s = Math.min(1, (now - start) / dur);
      setT(s);
      if (s < 1) raf.current = requestAnimationFrame(tick);
    };
    setT(0);
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  // cualquier cambio de parámetros muestra el estado final
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    setT(1);
  }, [mode, kind, theta, alpha, beta]);

  const th = theta * deg;
  let Q: Mat2;
  let shown: Mat2;
  let Fa: Mat2 | null = null;
  if (mode === 'one') {
    Q = kind === 'rot' ? R(th) : Fline(th / 2);
    shown = kind === 'rot' ? R(t * th) : lerpM(I2, Q, t);
  } else {
    Fa = Fline(alpha * deg);
    Q = matMul2(Fline(beta * deg), Fa);
    shown = Q;
  }
  const d = det(shown);
  const orth = isOrth(shown);
  const c1: Vec2 = [shown[0][0], shown[1][0]];
  const c2: Vec2 = [shown[0][1], shown[1][1]];
  const ang1 = Math.atan2(c1[1], c1[0]);
  const flipped = det(Q) < 0;
  const animating = t < 1;
  const midCollapse = mode === 'one' && kind === 'ref' && animating && Math.abs(d) < 0.12;
  const rotAngle = mode === 'two' ? 2 * (beta - alpha) : theta;
  const wrapDeg = (x: number) => {
    let y = ((x + 180) % 360 + 360) % 360 - 180;
    if (y === -180) y = 180;
    return y;
  };

  const handImg = apply(shown, SHAPE);
  const handMid = apply(Fa ?? I2, SHAPE);
  // Etiqueta «derecha/izquierda» fuera de la mano: bajo su caja (o encima si no cabe), en coordenadas de pantalla.
  const imgCenter: Vec2 = (() => {
    const xs = handImg.map((p) => p[0]);
    const ys = handImg.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    // Del lado de la mano que mira hacia fuera del origen, para no pisar las columnas Qe₁, Qe₂.
    const above = Math.max(...ys) + 0.2;
    const below = Math.min(...ys) - 0.2;
    const outwardUp = (Math.min(...ys) + Math.max(...ys)) / 2 >= 0;
    if (outwardUp) return [cx, above < 2.15 ? above : below];
    return [cx, below > -2.05 ? below : above];
  })();

  const legend: LegendItem[] = [
    { label: english ? 'original hand' : 'mano original', color: 'var(--ink-3)', kind: 'line' },
    ...(mode === 'two' ? [{ label: english ? 'after mirror 1' : 'tras el espejo 1', color: 'var(--viz-8)', kind: 'dash' as const }] : []),
    { label: mode === 'two' ? (english ? 'after both mirrors' : 'tras los dos espejos') : (english ? 'transformed hand' : 'mano transformada'), color: 'var(--viz-1)', kind: 'area' },
    { label: '$\\mat{Q}\\vb{e}_1$', color: ROLE.e1, kind: 'arrow' },
    { label: '$\\mat{Q}\\vb{e}_2$', color: ROLE.e2, kind: 'arrow' },
    ...((mode === 'one' && kind === 'ref') || mode === 'two' ? [{ label: mode === 'two' ? (english ? 'mirrors 1 and 2' : 'espejos 1 y 2') : (english ? 'mirror' : 'espejo'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
  ];

  let callout: { tone: 'info' | 'good' | 'warn'; text: string };
  if (midCollapse) callout = { tone: 'warn', text: english ? 'Halfway along the path $\\det = 0$: the hand collapses onto the mirror. A reflection cannot be reached from $\\mat{I}$ by rotating.' : 'A mitad del camino $\\det = 0$: la mano se aplasta sobre el espejo. De $\\mat{I}$ a una reflexión no se llega girando.' };
  else if (animating && mode === 'one' && kind === 'ref')
    callout = { tone: 'info', text: english ? 'Straight path $(1 - t)\\mat{I} + t\\mat{F}$: intermediate matrices are not orthogonal and the determinant goes from $1$ to $-1$.' : 'Camino recto $(1 - t)\\mat{I} + t\\mat{F}$: las matrices intermedias no son ortogonales y el determinante pasa de $1$ a $-1$.' };
  else if (animating) callout = { tone: 'good', text: english ? 'Rotation path $\\mat{R}_{t\\theta}$: all are orthogonal, with $\\det = 1$ throughout.' : 'Camino por rotaciones $\\mat{R}_{t\\theta}$: todas ortogonales, con $\\det = 1$ en todo momento.' };
  else if (mode === 'two')
    callout = { tone: 'info', text: english ? `Two reflections compose a rotation through $2(\\beta - \\alpha) = ${wrapDeg(rotAngle)}°$: twice the angle between mirrors. The hand is right-handed again.` : `Dos reflexiones componen una rotación de ángulo $2(\\beta - \\alpha) = ${wrapDeg(rotAngle)}°$: el doble del ángulo entre los espejos. La mano vuelve a ser derecha.` };
  else if (kind === 'rot') callout = { tone: 'good', text: english ? '$\\mat{Q}\\vb{e}_2$ is $90°$ ahead of $\\mat{Q}\\vb{e}_1$, like $\\vb{e}_2$ relative to $\\vb{e}_1$: orientation is preserved.' : '$\\mat{Q}\\vb{e}_2$ va $90°$ por delante de $\\mat{Q}\\vb{e}_1$, como $\\vb{e}_2$ respecto a $\\vb{e}_1$: se conserva la orientación.' };
  else callout = { tone: 'info', text: english ? '$\\mat{Q}\\vb{e}_2$ is $90°$ behind $\\mat{Q}\\vb{e}_1$: orientation reverses and the right hand becomes a left hand. No rotation of the plane restores its shape.' : '$\\mat{Q}\\vb{e}_2$ va $90°$ por detrás de $\\mat{Q}\\vb{e}_1$: la orientación se invierte y la mano derecha sale izquierda. Ningún giro del plano la devuelve a su forma.' };

  const typeText =
    mode === 'two'
      ? `${english ? 'rotation by' : 'rotación de'} ${wrapDeg(rotAngle)}°`
      : kind === 'rot'
        ? `${english ? 'rotation by' : 'rotación de'} ${theta}°`
        : `${english ? 'reflection (mirror at' : 'reflexión (espejo a'} ${(theta / 2).toFixed(theta % 2 ? 1 : 0)}°)`;

  return (
    <Widget
      locale={locale}
      hint={english ? 'Switch between rotation and reflection, change the angle, and click “Animate from I”. Then try “Two reflections”.' : 'Cambia entre rotación y reflexión, mueve el ángulo y pulsa «Animar desde I». Después prueba «Dos reflexiones».'}
      onReset={() => {
        setMode('one');
        setKind('ref');
        setTheta(100);
        setAlpha(10);
        setBeta(70);
      }}
      controls={
        <>
          <Segmented
            label={english ? 'Mode' : 'Modo'}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'one', label: english ? 'One matrix' : 'Una matriz' },
              { value: 'two', label: english ? 'Two reflections' : 'Dos reflexiones' },
            ]}
          />
          {mode === 'one' ? (
            <>
              <Segmented
                label={english ? 'Orthogonal matrix' : 'Matriz ortogonal'}
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'rot', label: english ? 'Rotation $\\mat{R}_\\theta$' : 'Rotación $\\mat{R}_\\theta$' },
                  { value: 'ref', label: english ? 'Reflection $\\mat{F}_\\theta$' : 'Reflexión $\\mat{F}_\\theta$' },
                ]}
              />
              <Slider label={english ? 'Angle $\\theta$' : 'Ángulo $\\theta$'} value={theta} min={-180} max={180} step={1} onChange={setTheta} format={(v) => `${v}°`} />
              <div>
                <Button onClick={play} variant="primary">
                  {english ? 'Animate from I' : 'Animar desde I'}
                </Button>
              </div>
            </>
          ) : (
            <>
              <Slider label={english ? 'Mirror 1: angle $\\alpha$' : 'Espejo 1: ángulo $\\alpha$'} value={alpha} min={0} max={180} step={1} onChange={setAlpha} format={(v) => `${v}°`} />
              <Slider label={english ? 'Mirror 2: angle $\\beta$' : 'Espejo 2: ángulo $\\beta$'} value={beta} min={0} max={180} step={1} onChange={setBeta} format={(v) => `${v}°`} />
            </>
          )}
        </>
      }
      readouts={
        <>
          <LiveTex
            tex={
              mode === 'two'
                ? `\\mat{F}_{2\\beta}\\mat{F}_{2\\alpha} = \\begin{bmatrix} ${tx(Q[0][0])} & ${tx(Q[0][1])} \\\\ ${tx(Q[1][0])} & ${tx(Q[1][1])} \\end{bmatrix}`
                : `${animating ? '\\mat{M}(t)' : '\\mat{Q}'} = \\begin{bmatrix} ${tx(shown[0][0])} & ${tx(shown[0][1])} \\\\ ${tx(shown[1][0])} & ${tx(shown[1][1])} \\end{bmatrix}`
            }
          />
          <Readout label={english ? 'Type' : 'Tipo'} value={animating ? (kind === 'rot' ? (english ? 'rotating…' : 'girando…') : (english ? 'straight path…' : 'camino recto…')) : typeText} />
          <Readout label={animating ? '$\\det \\mat{M}(t)$' : '$\\det \\mat{Q}$'} value={tx(d, 2).replace('-', '−')} emphasis />
          <Readout label={animating ? `${english ? '' : '¿'}$\\mat{M}(t)\\T\\mat{M}(t) = \\mat{I}$?` : `${english ? '' : '¿'}$\\mat{Q}\\T\\mat{Q} = \\mat{I}$?`} value={orth ? (english ? 'yes' : 'sí') : 'no'} />
          <Readout label={english ? 'Orientation' : 'Orientación'} value={animating ? '·' : flipped ? (english ? 'reversed' : 'invertida') : (english ? 'preserved' : 'conservada')} />
          <Callout tone={callout.tone}>
            <RichText text={callout.text} />
          </Callout>
        </>
      }
    >
      <div ref={stageRef}>
        <div style={{ padding: '0 2px 4px' }}>
          <Legend items={legend} />
        </div>
        <Plot x={narrow ? [-2.25, 2.25] : [-2.7, 2.7]} y={[-2.2, 2.3]} height={narrow ? 380 : 430} ticks={false} grid="major" xStep={1} yStep={1} ariaLabel={english ? 'A hand transformed by a rotation or reflection' : 'Una mano transformada por una rotación o una reflexión'}>
          <Curve points={UNIT_CIRCLE} color="var(--ink-3)" width={1} opacity={0.6} />
          {mode === 'one' && kind === 'ref' && <InfiniteLine point={[0, 0]} direction={[Math.cos(th / 2), Math.sin(th / 2)]} color="var(--ink-2)" width={1.6} dashed />}
          {mode === 'two' && (
            <>
              <InfiniteLine point={[0, 0]} direction={[Math.cos(alpha * deg), Math.sin(alpha * deg)]} color="var(--ink-2)" width={1.4} dashed />
              <InfiniteLine point={[0, 0]} direction={[Math.cos(beta * deg), Math.sin(beta * deg)]} color="var(--ink-2)" width={1.4} dashed />
              <Label at={[2.0 * Math.cos(alpha * deg), 2.0 * Math.sin(alpha * deg)]} text={english ? 'mirror 1' : 'espejo 1'} offset={[0, -12]} size={12} color="var(--ink-2)" />
              <Label at={[2.0 * Math.cos(beta * deg), 2.0 * Math.sin(beta * deg)]} text={english ? 'mirror 2' : 'espejo 2'} offset={[0, -12]} size={12} color="var(--ink-2)" />
              <ArcArrow r={0.55} a0={alpha * deg} a1={beta * deg} color="var(--ink-2)" width={1.25} />
              <Label at={[0.75 * Math.cos(((alpha + beta) / 2) * deg), 0.75 * Math.sin(((alpha + beta) / 2) * deg)]} tex="\beta - \alpha" size={12} />
            </>
          )}
          <Polygon points={SHAPE} fill="none" fillOpacity={0} stroke="var(--ink-3)" width={1.2} />
          {mode === 'two' && <Polygon points={handMid} fill="var(--viz-8)" fillOpacity={0.06} stroke="var(--viz-8)" width={1.2} />}
          <Polygon points={handImg} fill="var(--viz-1)" fillOpacity={0.2} stroke="var(--viz-1)" width={1.6} />
          {!animating && (mode === 'two' || kind === 'rot') && Math.abs(wrapDeg(rotAngle)) > 3 && (
            <ArcArrow r={Math.hypot(HAND_C[0], HAND_C[1])} a0={Math.atan2(HAND_C[1], HAND_C[0])} a1={Math.atan2(HAND_C[1], HAND_C[0]) + wrapDeg(rotAngle) * deg} color="var(--viz-1)" width={1.2} />
          )}
          {!animating && <Label at={imgCenter} text={flipped ? (english ? 'left' : 'izquierda') : (english ? 'right' : 'derecha')} offset={[0, 0]} size={11.5} color="var(--ink-2)" />}
          {Math.hypot(...c1) > 0.05 && Math.hypot(...c2) > 0.05 && <ArcArrow r={0.3} a0={ang1} a1={ang1 + (d >= 0 ? 1 : -1) * (Math.PI / 2)} color="var(--ink-2)" width={1.2} />}
          <Arrow to={c1} color={ROLE.e1} width={2.5} />
          <Arrow to={c2} color={ROLE.e2} width={2.5} />
          {/* etiquetas a media flecha, por fuera del ángulo recto (lejos de la otra columna y de las manos) */}
          {[
            { c: c1, o: c2, tex: '\\mat{Q}\\vb{e}_1' },
            { c: c2, o: c1, tex: '\\mat{Q}\\vb{e}_2' },
          ].map(({ c, o, tex }) => {
            const no = Math.hypot(o[0], o[1]) || 1;
            return Math.hypot(c[0], c[1]) > 0.2 ? <Label key={tex} at={[0.62 * c[0], 0.62 * c[1]]} tex={tex} offset={[(-o[0] / no) * 22, (o[1] / no) * 22]} size={13} /> : null;
          })}
        </Plot>
      </div>
    </Widget>
  );
}
