import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  DraggableVector,
  Draggable,
  Curve,
  Polygon,
  PointMark,
  Label,
  Segment,
  FunctionGraph,
  Select,
  Segmented,
  Slider,
  Button,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  ROLE,
  clamp,
  lerp,
  type Vec2,
  type Mat2,
  type LegendItem,
} from '@/widgets/kit';
import { svd2, rot, diag2, mul2, apply2, fromCols2, tx, nf, deg, useMounted, useElementWidth, useAnimatedValue } from './lib';

/*
  La SVD como rotación, estiramiento y rotación.
  Pregunta: ¿qué hace una matriz 2x2 cualquiera con la circunferencia unidad, y por qué basta con girar, estirar por ejes y girar?
  El lector arrastra las columnas de A. La circunferencia va a una elipse; las direcciones perpendiculares v₁, v₂ que van a sus
  semiejes se dibujan por parejas con sus imágenes σ₁u₁, σ₂u₂. El recorrido x → Vᵀx → ΣVᵀx → UΣVᵀx se anima con dos rotaciones
  propias y un escalado con signo (si det A < 0, la inversión de orientación ocurre en el escalado). Un punto de prueba x en la
  circunferencia y la curva ‖Ax‖ en función de su ángulo muestran que σ₁ y σ₂ son el máximo y el mínimo del estiramiento.
*/

const PAIR1 = 'var(--viz-1)';
const PAIR2 = 'var(--viz-5)';
const LIM = 1.8;

type PresetKey = 'shear' | 'rank1' | 'flip' | 'conformal' | 'sym';
const PRESETS: Record<PresetKey, { label: string; cols: [Vec2, Vec2] }> = {
  shear: { label: 'Cizalla [[1, 1], [0, 1]]', cols: [[1, 0], [1, 1]] },
  sym: { label: 'Simétrica definida positiva', cols: [[1.6, 0.6], [0.6, 0.9]] },
  flip: { label: 'Determinante negativo', cols: [[1.2, 0.9], [0.8, -0.7]] },
  rank1: { label: 'Rango 1', cols: [[1, 0.5], [1.6, 0.8]] },
  conformal: { label: 'Rotación por escalar', cols: [[1.2, 0.7], [-0.7, 1.2]] },
};

const STAGES = [
  { value: '0', label: '$\\vb{x}$' },
  { value: '1', label: '$\\mat{V}\\T\\vb{x}$' },
  { value: '2', label: '$\\mat{\\Sigma}\\mat{V}\\T\\vb{x}$' },
  { value: '3', label: '$\\mat{A}\\vb{x}$' },
];
const STAGE_TEXT = [
  'Punto de partida: la circunferencia unidad y las direcciones $\\vb{v}_1 \\perp \\vb{v}_2$.',
  '$\\mat{V}\\T$ gira el plano hasta que $\\vb{v}_1, \\vb{v}_2$ caen sobre los ejes: $\\mat{V}\\T\\vb{v}_i = \\vb{e}_i$.',
  '$\\mat{\\Sigma}$ estira cada eje por separado: $\\sigma_1$ en horizontal, $\\sigma_2$ en vertical. Sale una elipse con los ejes alineados.',
  '$\\mat{U}$ gira la elipse a su sitio: los semiejes son $\\sigma_1\\vb{u}_1$ y $\\sigma_2\\vb{u}_2$.',
];

const N_CIRCLE = 181;
const CIRCLE: Vec2[] = Array.from({ length: N_CIRCLE }, (_, i) => [Math.cos((2 * Math.PI * i) / (N_CIRCLE - 1)), Math.sin((2 * Math.PI * i) / (N_CIRCLE - 1))]);
const DOTS: Vec2[] = Array.from({ length: 16 }, (_, i) => [Math.cos((2 * Math.PI * i) / 16), Math.sin((2 * Math.PI * i) / 16)]);

/** Interactivo de m02-l15: el círculo unidad, su elipse imagen y la descomposición del recorrido en Vᵀ, Σ y U. */
export default function SvdCircle({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey | 'custom'>('shear');
  const [cols, setCols] = useState<[Vec2, Vec2]>(PRESETS.shear.cols);
  const [alpha, setAlpha] = useState(1.75);
  const [t, setT, animateT] = useAnimatedValue(3);
  const [playing, setPlaying] = useState(false);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const narrow = width < 520;

  const A: Mat2 = fromCols2(cols[0], cols[1]);
  const S = useMemo(() => svd2(A), [A[0][0], A[0][1], A[1][0], A[1][1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const { theta, phi, s2signed } = S;
  const [s1, s2] = S.s;

  // M(t): matriz acumulada en el instante t del recorrido
  const tt = clamp(t, 0, 3);
  let M: Mat2;
  if (tt <= 1) M = rot(tt * theta);
  else if (tt <= 2) {
    const tau = tt - 1;
    M = mul2(diag2(lerp(1, s1, tau), lerp(1, s2signed, tau)), rot(theta));
  } else {
    const tau = tt - 2;
    M = mul2(mul2(rot(tau * phi), diag2(s1, s2signed)), rot(theta));
  }
  const final = tt > 2.995;
  const stage = Math.round(tt);
  const nearStage = Math.abs(tt - stage) < 0.04;

  const shape = CIRCLE.map((p) => apply2(M, p));
  const dots = DOTS.map((p) => apply2(M, p));
  const mv1 = apply2(M, S.v[0]);
  const mv2 = apply2(M, S.v[1]);
  const me1 = apply2(M, [1, 0]);
  const me2 = apply2(M, [0, 1]);
  const x: Vec2 = [Math.cos(alpha), Math.sin(alpha)];
  const mx = apply2(M, x);
  const Ax = apply2(A, x);
  const nAx = Math.hypot(Ax[0], Ax[1]);

  const pairLabels: [string, string][] = [
    ['\\vb{v}_1', '\\vb{v}_2'],
    ['\\vb{e}_1', '\\vb{e}_2'],
    ['\\sigma_1\\vb{e}_1', s2signed < 0 ? '-\\sigma_2\\vb{e}_2' : '\\sigma_2\\vb{e}_2'],
    ['\\sigma_1\\vb{u}_1', '\\sigma_2\\vb{u}_2'],
  ];

  const play = () => {
    setPlaying(true);
    setT(0);
    const chain = (k: number) => {
      if (k > 3) {
        setPlaying(false);
        return;
      }
      animateT(k, 1100, () => window.setTimeout(() => chain(k + 1), 250));
    };
    window.setTimeout(() => chain(1), 300);
  };

  const choosePreset = (k: PresetKey | 'custom') => {
    setPreset(k);
    if (k === 'custom') return;
    setCols(PRESETS[k].cols);
    animateT(3, 400);
  };

  const constrainCol = (v: Vec2): Vec2 => {
    const n = Math.hypot(v[0], v[1]);
    return n > LIM ? [(v[0] * LIM) / n, (v[1] * LIM) / n] : v;
  };

  // etiquetas de la pareja: a media flecha, desplazadas hacia fuera del otro vector
  const labelFor = (tip: Vec2, other: Vec2, tex: string) => {
    const n = Math.hypot(tip[0], tip[1]);
    if (n < 0.25) return null;
    const no = Math.hypot(other[0], other[1]) || 1;
    const off: Vec2 = [(-other[0] / no) * 16 + (tip[0] / n) * 10, (other[1] / no) * 16 - (tip[1] / n) * 10];
    return <Label key={tex} at={[tip[0], tip[1]]} tex={tex} offset={off} size={13} />;
  };

  const legend: LegendItem[] = [
    { label: (en ? "unit circle" : "circunferencia unidad"), color: 'var(--ink-3)', kind: 'dash' },
    { label: (en ? "current image" : "imagen actual"), color: 'var(--ink-2)', kind: 'area' },
    { label: '$\\vb{v}_1 \\mapsto \\sigma_1\\vb{u}_1$', color: PAIR1, kind: 'arrow' },
    { label: '$\\vb{v}_2 \\mapsto \\sigma_2\\vb{u}_2$', color: PAIR2, kind: 'arrow' },
    { label: '$\\mat{A}\\vb{e}_1$', color: ROLE.e1, kind: 'arrow' },
    { label: '$\\mat{A}\\vb{e}_2$', color: ROLE.e2, kind: 'arrow' },
  ];

  let callout: { tone: 'info' | 'good' | 'warn'; text: string };
  if (s2 < 0.03)
    callout = { tone: 'warn', text: (en ? 'Rank 1: the ellipse degenerates into a line segment. $\\mat{A}\\vb{v}_2 = \\vb{0}$, so $\\vb{v}_2$ spans the kernel and $\\vb{u}_2$ is no longer fixed by $\\mat{A}$: it can be any unit vector perpendicular to $\\vb{u}_1$.' : 'Rango 1: la elipse degenera en un segmento. $\\mat{A}\\vb{v}_2 = \\vb{0}$, así que $\\vb{v}_2$ genera el núcleo y $\\vb{u}_2$ ya no lo fija $\\mat{A}$: es cualquier unitario perpendicular a $\\vb{u}_1$.') };
  else if (s1 - s2 < 0.02)
    callout = { tone: 'info', text: (en ? '$\\sigma_1 = \\sigma_2$: the image is another circle and $\\mat{A}$ is a multiple of an orthogonal matrix. Any orthonormal pair can be $\\vb{v}_1, \\vb{v}_2$: the SVD is no longer unique.' : '$\\sigma_1 = \\sigma_2$: la imagen es otra circunferencia y $\\mat{A}$ es un múltiplo de una matriz ortogonal. Cualquier par ortonormal sirve como $\\vb{v}_1, \\vb{v}_2$: la SVD deja de ser única.') };
  else if (s2signed < 0)
    callout = { tone: 'info', text: (en ? '$\\det\\mat{A} < 0$: orientation reverses. The animation does this in the $\\mat{\\Sigma}$ step with signed $\\sigma_2$ (notice the flattening); in the standard SVD, with $\\sigma_2 \\ge 0$, that reflection is included in $\\mat{U}$.' : '$\\det\\mat{A} < 0$: la orientación se invierte. La animación lo hace en el paso $\\mat{\\Sigma}$, con $\\sigma_2$ con signo (fíjate en el aplastamiento); en la SVD estándar, con $\\sigma_2 \\ge 0$, esa reflexión va dentro de $\\mat{U}$.') };
  else callout = { tone: 'good', text: (en ? 'Two perpendicular directions, $\\vb{v}_1$ and $\\vb{v}_2$, remain perpendicular: $\\mat{A}\\vb{v}_1 \\perp \\mat{A}\\vb{v}_2$. They form the semiaxes of the ellipse.' : 'Dos direcciones perpendiculares, $\\vb{v}_1$ y $\\vb{v}_2$, salen perpendiculares: $\\mat{A}\\vb{v}_1 \\perp \\mat{A}\\vb{v}_2$. Son los semiejes de la elipse.') };

  const span = narrow ? 2.7 : 3.1;
  const f = (a: number) => Math.hypot(A[0][0] * Math.cos(a) + A[0][1] * Math.sin(a), A[1][0] * Math.cos(a) + A[1][1] * Math.sin(a));
  const aV1 = ((Math.atan2(S.v[0][1], S.v[0][0]) % Math.PI) + Math.PI) % Math.PI;
  const aV2 = ((Math.atan2(S.v[1][1], S.v[1][0]) % Math.PI) + Math.PI) % Math.PI;
  const aX = ((alpha % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const yTop = Math.max(2.6, s1 * 1.1);

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the orange and turquoise tips (the columns of $\\mat{A}$) and the point $\\vb{x}$ on the circle. Press “Play” to see the stages." : "Arrastra las puntas naranja y aguamarina (las columnas de $\\mat{A}$) y el punto $\\vb{x}$ de la circunferencia. Pulsa «Reproducir» para ver el recorrido por etapas."}
      onReset={() => {
        setPreset('shear');
        setCols(PRESETS.shear.cols);
        setAlpha(1.75);
        setT(3);
      }}
      controls={
        <>
          <Select label={en ? "Example matrix" : "Matriz de ejemplo"} value={preset} onChange={choosePreset} options={[...(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k as PresetKey | 'custom', label: en ? ({ shear: 'Shear [[1, 1], [0, 1]]', sym: 'Symmetric positive definite', flip: 'Negative determinant', rank1: 'Rank 1', conformal: 'Scaled rotation' } as Record<PresetKey, string>)[k] : PRESETS[k].label })), { value: 'custom', label: (en ? "Custom" : "Personalizada") }]} />
          <Segmented label={en ? "Stage" : "Etapa"} value={String(nearStage ? stage : -1) as string} onChange={(v) => animateT(Number(v), 700)} options={STAGES} />
          <Slider label={en ? "Path $t$" : "Recorrido $t$"} value={tt} min={0} max={3} step={0.01} onChange={setT} format={(v) => v.toFixed(2)} />
          <div>
            <Button onClick={play} variant="primary" disabled={playing}>
              {en ? "Play" : "Reproducir"}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{A} = \\begin{bmatrix} ${tx(A[0][0])} & ${tx(A[0][1])} \\\\ ${tx(A[1][0])} & ${tx(A[1][1])} \\end{bmatrix}`} />
          <Readout label={en ? "$\\sigma_1$ (major semiaxis)" : "$\\sigma_1$ (semieje mayor)"} value={nf(s1, 3)} color={PAIR1} emphasis />
          <Readout label={en ? "$\\sigma_2$ (minor semiaxis)" : "$\\sigma_2$ (semieje menor)"} value={nf(s2, 3)} color={PAIR2} emphasis />
          <Readout label={en ? "rotation of $\\mat{V}\\T$" : "giro de $\\mat{V}\\T$"} value={`${nf(deg(theta), 1)}°`} />
          <Readout label={en ? "rotation of $\\mat{U}$" : "giro de $\\mat{U}$"} value={`${nf(deg(phi), 1)}°`} />
          <Readout label={en ? "$\\det\\mat{A}$ and $\\pm\\sigma_1\\sigma_2$" : "$\\det\\mat{A}$ y $\\pm\\sigma_1\\sigma_2$"} value={`${nf(A[0][0] * A[1][1] - A[0][1] * A[1][0], 3)} = ${s2signed < 0 ? '−' : '+'}${nf(s1 * s2, 3)}`} />
          <Readout label={en ? "$\\norm{\\mat{A}\\vb{x}}$ for the test point" : "$\\norm{\\mat{A}\\vb{x}}$ del punto de prueba"} value={nf(nAx, 3)} />
          <Callout tone={callout.tone}>
            <RichText text={callout.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref}>
        <div style={{ padding: '0 2px 4px' }}>
          <Legend items={legend} />
        </div>
        <div style={{ minHeight: '3.2em', padding: '2px 4px 6px', fontSize: '0.86rem', color: 'var(--ink-2)', lineHeight: 1.45 }}>
          <RichText text={nearStage ? (en ? ['Starting point: the unit circle and the directions $\\vb{v}_1 \\perp \\vb{v}_2$.', '$\\mat{V}\\T$ rotates the plane until $\\vb{v}_1, \\vb{v}_2$ lie on the axes: $\\mat{V}\\T\\vb{v}_i = \\vb{e}_i$.', '$\\mat{\\Sigma}$ stretches each axis independently: $\\sigma_1$ horizontally, $\\sigma_2$ vertically. This produces an axis-aligned ellipse.', '$\\mat{U}$ rotates the ellipse into place: its semiaxes are $\\sigma_1\\vb{u}_1$ and $\\sigma_2\\vb{u}_2$.'][stage] : STAGE_TEXT[stage]) : (en ? "In motion: drag the slider or choose a stage." : "En movimiento: arrastra el deslizador o elige una etapa.")} />
        </div>
        <Plot x={[-span, span]} y={[-2.7, 2.7]} height={narrow ? 340 : 420} ticks={false} grid="major" xStep={1} yStep={1} ariaLabel={en ? "The unit circle and its image under A" : "La circunferencia unidad y su imagen por A"}>
          <Curve points={CIRCLE} color="var(--ink-3)" width={1.2} dashed />
          <Polygon points={shape} fill="var(--ink-3)" fillOpacity={0.1} stroke="var(--ink-2)" width={1.8} />
          {dots.map((p, i) => (
            <PointMark key={`d${i}`} at={p} r={2.2} color="var(--ink-3)" />
          ))}
          {/* imágenes de e1, e2 durante el recorrido; al final son las columnas arrastrables */}
          {!final && (
            <>
              <Arrow to={me1} color={ROLE.e1} width={1.6} dashed opacity={0.8} />
              <Arrow to={me2} color={ROLE.e2} width={1.6} dashed opacity={0.8} />
            </>
          )}
          {/* punto de prueba */}
          <Segment from={x} to={mx} color="var(--ink-3)" width={1} dashed />
          <PointMark at={mx} r={4.5} color="var(--ink)" />
          {/* parejas singulares */}
          <Arrow to={mv1} color={PAIR1} width={3} />
          <Arrow to={mv2} color={PAIR2} width={3} />
          {nearStage && labelFor(mv1, mv2, pairLabels[stage][0])}
          {nearStage && labelFor(mv2, mv1, pairLabels[stage][1])}
          {final && (
            <>
              <Arrow to={S.v[0]} color={PAIR1} width={1.4} dashed opacity={0.7} />
              <Arrow to={S.v[1]} color={PAIR2} width={1.4} dashed opacity={0.7} />
              <DraggableVector
                value={cols[0]}
                onChange={(v) => {
                  setCols([v, cols[1]]);
                  setPreset('custom');
                }}
                color={ROLE.e1}
                constrain={constrainCol}
                name={en ? "first column of A" : "primera columna de A"}
                width={2}
              />
              <DraggableVector
                value={cols[1]}
                onChange={(v) => {
                  setCols([cols[0], v]);
                  setPreset('custom');
                }}
                color={ROLE.e2}
                constrain={constrainCol}
                name={en ? "second column of A" : "segunda columna de A"}
                width={2}
              />
            </>
          )}
          <Draggable value={x} onChange={(p) => setAlpha(Math.atan2(p[1], p[0]))} constrain={(p) => { const n = Math.hypot(p[0], p[1]) || 1; return [p[0] / n, p[1] / n]; }} color="var(--ink)" r={5.5} name={en ? "test point x on the circle" : "punto de prueba x en la circunferencia"} />
          <Label at={x} tex="\vb{x}" offset={[x[0] * 16, -x[1] * 16]} size={13} />
        </Plot>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', padding: '10px 4px 0' }}>
          <RichText text={en ? "Stretch $\\norm{\\mat{A}\\vb{x}}$ around the circle ($\\vb{x} = (\\cos\\alpha, \\sin\\alpha)$)" : "Estiramiento $\\norm{\\mat{A}\\vb{x}}$ al recorrer la circunferencia ($\\vb{x} = (\\cos\\alpha, \\sin\\alpha)$)"} />
        </div>
        <Plot x={[0, 2 * Math.PI]} y={[0, yTop]} equal={false} height={narrow ? 120 : 130} grid="major" xStep={Math.PI / 2} yStep={1} ticks={false} margin={{ left: 8, bottom: 22, top: 6, right: 8 }} ariaLabel={en ? "Norm of Ax as a function of the angle of x" : "Norma de Ax en función del ángulo de x"}>
          <Segment from={[0, s1]} to={[2 * Math.PI, s1]} color={PAIR1} width={1} dashed />
          <Segment from={[0, s2]} to={[2 * Math.PI, s2]} color={PAIR2} width={1} dashed />
          {[aV1, aV1 + Math.PI].map((a) => (
            <Segment key={`v1${a}`} from={[a, 0]} to={[a, s1]} color={PAIR1} width={1} opacity={0.6} />
          ))}
          {[aV2, aV2 + Math.PI].map((a) => (
            <Segment key={`v2${a}`} from={[a, 0]} to={[a, s2]} color={PAIR2} width={1} opacity={0.6} />
          ))}
          <FunctionGraph f={f} color="var(--ink-2)" width={2} samples={240} />
          <PointMark at={[aX, f(aX)]} r={4.5} color="var(--ink)" />
          {['0', String.raw`\tfrac{\pi}{2}`, String.raw`\pi`, String.raw`\tfrac{3\pi}{2}`, String.raw`2\pi`].map((l, i) => (
            <Label key={l} at={[(i * Math.PI) / 2, 0]} tex={l} offset={[i === 0 ? 4 : i === 4 ? -10 : 0, 12]} size={11} color="var(--ink-3)" />
          ))}
          <Label at={[2 * Math.PI, s1]} tex="\sigma_1" offset={[-12, -10]} size={12} />
          <Label at={[2 * Math.PI, s2]} tex="\sigma_2" offset={[-12, s2 < 0.35 ? -10 : 10]} size={12} />
        </Plot>
      </div>
    </Widget>
  );
}
