import { useCallback, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Curve,
  TransformedGrid,
  Slider,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  Segmented,
  Toggle,
  ControlGroup,
  useThemeTokens,
  useTween,
  fmt,
  type Mat2,
  type Vec2,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, Curve3D, Label3D } from '@/widgets/kit/Scene3D';
import { PolarSurface } from './lib3d';
import { useMounted, useElementWidth, symFromSpectral, diverging, mix, tx, circlePts } from './lib';

/*
  Cuencos, sillas y canales.
  Pregunta: ¿qué aspecto tiene z = xᵀAx y cómo lo deciden los signos de λ₁ y λ₂?
  La superficie se construye en los ejes propios (z = λ₁y₁² + λ₂y₂²) y se gira el ángulo θ de Q. Las parábolas
  coloreadas son los cortes por las direcciones propias, z = λᵢt². El panel 2D descompone A = QΛQᵀ en
  girar (Qᵀ), escalar por ejes (Λ) y deshacer el giro (Q), aplicado al círculo unidad.
*/

const DEF = { l1: 1.2, l2: 0.5, th: 30 };
const RAD = 1.4;
type Stage = '0' | '1' | '2' | '3';
const STAGES: { value: Stage; label: string }[] = [
  { value: '0', label: '$\\vb{x}$' },
  { value: '1', label: '$\\mat{Q}\\T\\vb{x}$' },
  { value: '2', label: '$\\mat{\\Lambda}\\mat{Q}\\T\\vb{x}$' },
  { value: '3', label: '$\\mat{A}\\vb{x}$' },
];

const rot = (a: number): Mat2 => [
  [Math.cos(a), -Math.sin(a)],
  [Math.sin(a), Math.cos(a)],
];
const mul = (A: Mat2, B: Mat2): Mat2 => [
  [A[0][0] * B[0][0] + A[0][1] * B[1][0], A[0][0] * B[0][1] + A[0][1] * B[1][1]],
  [A[1][0] * B[0][0] + A[1][1] * B[1][0], A[1][0] * B[0][1] + A[1][1] * B[1][1]],
];
const mv = (M: Mat2, v: Vec2): Vec2 => [M[0][0] * v[0] + M[0][1] * v[1], M[1][0] * v[0] + M[1][1] * v[1]];

/** Matriz del recorrido x → Qᵀx → ΛQᵀx → QΛQᵀx en el instante s ∈ [0, 3]. */
function pathMatrix(s: number, th: number, l1: number, l2: number): Mat2 {
  if (s <= 1) return rot(-th * s);
  if (s <= 2) {
    const u = s - 1;
    return mul(
      [
        [1 + (l1 - 1) * u, 0],
        [0, 1 + (l2 - 1) * u],
      ],
      rot(-th),
    );
  }
  return mul(
    mul(rot(th * (s - 2)), [
      [l1, 0],
      [0, l2],
    ]),
    rot(-th),
  );
}

/**
 * Interactivo de m02-l12: superficies z = xᵀAx (cuenco, cúpula, silla, canal) controladas por λ₁, λ₂ y el giro de Q,
 * con la factorización QΛQᵀ animada como girar, escalar y deshacer el giro.
 */
export default function CuencoSillaCanal3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [l1, setL1] = useState(DEF.l1);
  const [l2, setL2] = useState(DEF.l2);
  const [thDeg, setThDeg] = useState(DEF.th);
  const [align, setAlign] = useState(false);
  const [stage, setStage] = useState<Stage>('0');
  const [ref, w] = useElementWidth<HTMLDivElement>(700);
  const narrow = w < 620;
  const tk = useThemeTokens();

  const th = (thDeg * Math.PI) / 180;
  const pAlign = useTween(align ? 1 : 0, 700);
  const shown = th * (1 - pAlign);
  const s = useTween(Number(stage), 900);
  const { a, b, c } = symFromSpectral(l1, l2, th);

  const zmax = Math.max(Math.abs(l1), Math.abs(l2), 0.2) * RAD * RAD;
  const fEig = useCallback((u: number, v: number) => l1 * u * u + l2 * v * v, [l1, l2]);
  // gris medio en z = 0 (visible en los dos temas) hacia rojo (z > 0) o azul (z < 0)
  const mid = useMemo(() => mix(tk.divMid, tk.ink3, 0.45), [tk.divMid, tk.ink3]);
  const colorZ = useCallback((z: number) => diverging(tk.divNeg, mid, tk.divPos, Math.sign(z) * Math.min(1, Math.abs(z / zmax) * 1.4)), [tk.divNeg, mid, tk.divPos, zmax]);

  const par = (l: number, dir: Vec2): Vec3[] =>
    Array.from({ length: 61 }, (_, i) => {
      const t = -RAD + (2 * RAD * i) / 60;
      return [t * dir[0], t * dir[1], l * t * t + 0.01] as Vec3;
    });
  const curves = useMemo(() => ({ p1: par(l1, [1, 0]), p2: par(l2, [0, 1]) }), [l1, l2]); // eslint-disable-line react-hooks/exhaustive-deps

  const tol = 1e-9;
  const kind =
    l1 > tol && l2 > tol
      ? { name: (en ? 'Bowl: positive definite, the origin is a strict minimum.' : 'Cuenco: definida positiva, el origen es un mínimo estricto.'), tone: 'good' as const }
      : l1 < -tol && l2 < -tol
        ? { name: (en ? 'Dome: negative definite, the origin is a strict maximum.' : 'Cúpula: definida negativa, el origen es un máximo estricto.'), tone: 'good' as const }
        : (l1 > tol && l2 < -tol) || (l1 < -tol && l2 > tol)
          ? { name: (en ? 'Saddle: indefinite. It rises in one eigendirection and falls in the other.' : 'Silla: indefinida. Sube en una dirección propia y baja en la otra.'), tone: 'warn' as const }
          : Math.abs(l1) <= tol && Math.abs(l2) <= tol
            ? { name: (en ? 'Plane: the form is zero.' : 'Plano: la forma es cero.'), tone: 'info' as const }
            : { name: (en ? 'Channel: semidefinite. A whole line consists of minima (or maxima): the origin is not strict.' : 'Canal: semidefinida. Hay una recta entera de mínimos (o máximos): el origen no es estricto.'), tone: 'info' as const };

  // panel 2D: recorrido de la factorización
  const M = pathMatrix(s, th, l1, l2);
  const circ = useMemo(() => circlePts(1, 140), []);
  const img = circ.map((p) => mv(M, p));
  const q1: Vec2 = [Math.cos(th), Math.sin(th)];
  const q2: Vec2 = [-Math.sin(th), Math.cos(th)];
  const x0: Vec2 = [Math.cos(1.9), Math.sin(1.9)];
  const stageTex = ['\\vb{x}', '\\mat{Q}\\T\\vb{x}', '\\mat{\\Lambda}\\mat{Q}\\T\\vb{x}', '\\mat{Q}\\mat{\\Lambda}\\mat{Q}\\T\\vb{x} = \\mat{A}\\vb{x}'][Math.round(s)];
  const ext2 = Math.max(1.6, 1.15 * Math.max(Math.abs(l1), Math.abs(l2), 1));

  const cam: Vec3 = narrow ? [5.4, -6.8, 4.6] : [4.9, -6.1, 4.1];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Drag to rotate the scene. Change the sign of $\\lambda_2$ to move from bowl to channel to saddle; in the flat panel, step through the three factors of $\\mat{Q}\\mat{\\Lambda}\\mat{Q}\\T$." : "Arrastra la escena para girarla. Cambia el signo de $\\lambda_2$ para pasar de cuenco a canal y a silla; en el panel plano, recorre los tres factores de $\\mat{Q}\\mat{\\Lambda}\\mat{Q}\\T$."}
      onReset={() => {
        setL1(DEF.l1);
        setL2(DEF.l2);
        setThDeg(DEF.th);
        setAlign(false);
        setStage('0');
      }}
      controls={
        <>
          <ControlGroup title={en ? "Spectrum and rotation" : "Espectro y giro"}>
            <Slider label="$\lambda_1$" value={l1} min={-1.5} max={1.5} step={0.05} onChange={setL1} color="var(--viz-2)" />
            <Slider label="$\lambda_2$" value={l2} min={-1.5} max={1.5} step={0.05} onChange={setL2} color="var(--viz-3)" />
            <Slider label={en ? "Angle $\\theta$ of $\\mat{Q}$" : "Ángulo $\\theta$ de $\\mat{Q}$"} value={thDeg} min={0} max={180} step={1} onChange={setThDeg} format={(v) => `${v.toFixed(0)}°`} />
          </ControlGroup>
          <ControlGroup title={en ? "Views" : "Vistas"}>
            <Toggle label={en ? "Surface in eigenaxes" : "Superficie en ejes propios"} checked={align} onChange={setAlign} />
            <Segmented label={en ? "Flat panel: apply through" : "Panel plano: aplicar hasta"} options={STAGES} value={stage} onChange={setStage} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{A} = \\begin{bmatrix} ${tx(a)} & ${tx(b)} \\\\ ${tx(b)} & ${tx(c)} \\end{bmatrix}`} />
          <Readout label="$\det\mat{A} = \lambda_1\lambda_2$" value={fmt(l1 * l2, 3)} />
          <Readout label="$\tr\mat{A} = \lambda_1 + \lambda_2$" value={fmt(l1 + l2, 3)} />
          <Callout tone={kind.tone}>
            <RichText text={kind.name} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1.45fr) minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
        <div>
          <div style={{ padding: '0 2px 6px' }}>
            <Legend
              items={[
                { label: (en ? 'section along $\\vb{q}_1$: $z = \\lambda_1 t^2$' : 'corte por $\\vb{q}_1$: $z = \\lambda_1 t^2$'), color: 'var(--viz-2)', kind: 'line' },
                { label: (en ? 'section along $\\vb{q}_2$: $z = \\lambda_2 t^2$' : 'corte por $\\vb{q}_2$: $z = \\lambda_2 t^2$'), color: 'var(--viz-3)', kind: 'line' },
                { label: '$z > 0$ / $z < 0$', color: 'var(--div-pos)', kind: 'area' },
              ]}
            />
          </div>
          <Scene3D height={narrow ? 330 : 400} extent={2} camera={cam} ariaLabel={en ? "Surface z = x transpose A x" : "Superficie z = x transpuesta A x"}>
            <group rotation={[0, 0, shown]}>
              <PolarSurface f={fEig} radius={RAD} color={colorZ} opacity={0.9} />
              <Curve3D points={curves.p1} color={tk.viz[1]} width={3} />
              <Curve3D points={curves.p2} color={tk.viz[2]} width={3} />
              <Arrow3D from={[0, 0, 0.02]} to={[1.85, 0, 0.02]} color={tk.viz[1]} width={0.035} />
              <Arrow3D from={[0, 0, 0.02]} to={[0, 1.85, 0.02]} color={tk.viz[2]} width={0.035} />
              <Label3D at={[2.08, 0, 0.1]} tex="\vb{q}_1" color={tk.ink} />
              <Label3D at={[0, 2.08, 0.1]} tex="\vb{q}_2" color={tk.ink} />
            </group>
          </Scene3D>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center', marginBottom: 4 }}>
            <RichText text={`${en ? "Unit circle after applying" : "Círculo unidad tras aplicar"}: $${stageTex}$`} />
          </div>
          <Plot x={[-ext2, ext2]} y={[-ext2, ext2]} height={narrow ? 300 : 330} grid="major" ticks={false} ariaLabel={en ? "The Q Lambda Q transpose factorization applied to the unit circle" : "La factorización Q Lambda Q transpuesta aplicada al círculo unidad"}>
            <TransformedGrid matrix={M} step={0.5} extent={6} color="var(--ink-3)" opacity={0.22} highlightAxes={false} />
            <Curve points={circ} color="var(--ink-3)" width={1} dashed />
            <Curve points={img} color="var(--ink-2)" width={2} />
            <Arrow to={mv(M, q1)} color="var(--viz-2)" width={2.6} label={s < 0.5 ? '\\vb{q}_1' : undefined} labelOffset={[6, -14]} />
            <Arrow to={mv(M, q2)} color="var(--viz-3)" width={2.6} label={s < 0.5 ? '\\vb{q}_2' : undefined} labelOffset={[6, -14]} />
            <Arrow to={mv(M, x0)} color="var(--viz-1)" width={2} opacity={0.9} />
          </Plot>
          <div style={{ marginTop: 4 }}>
            <Legend
              items={[
                { label: (en ? 'image of $\\vb{q}_1$' : 'imagen de $\\vb{q}_1$'), color: 'var(--viz-2)', kind: 'arrow' },
                { label: (en ? 'image of $\\vb{q}_2$' : 'imagen de $\\vb{q}_2$'), color: 'var(--viz-3)', kind: 'arrow' },
                { label: (en ? 'any vector' : 'un vector cualquiera'), color: 'var(--viz-1)', kind: 'arrow' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
