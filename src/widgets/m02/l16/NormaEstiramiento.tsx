import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  DraggableVector,
  Draggable,
  Curve,
  Polygon,
  PointMark,
  Label,
  Segment,
  FunctionGraph,
  Segmented,
  Select,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  ROLE,
  type Vec2,
  type LegendItem,
} from '@/widgets/kit';
import { apply2, fromCols2, opNorm2, svd2x2, unitBall, ballPoint, vnorm, nf, tx, r2, useMounted, useElementWidth, type NormKind } from './lib';

/*
  La norma de operador como máximo estiramiento.
  Pregunta: ¿qué número mide cuánto puede alargar A un vector, si la longitud se mide en ℓ1, ℓ2 o ℓ∞?
  El lector elige p y arrastra las columnas de A. Se dibuja la bola unidad B_p, su imagen A(B_p) y la menor bola
  ‖A‖_p · B_p que la contiene; el punto de contacto marca dónde se alcanza el máximo. Debajo, el cociente
  ‖Ax‖_p / ‖x‖_p al recorrer la frontera de B_p: en ℓ1 los máximos caen en los vértices ±e_j (máxima suma de columna),
  en ℓ∞ en las esquinas (±1, ±1) (máxima suma de fila) y en ℓ2 en ±v₁ (σ₁).
*/

const NORM_COLOR = 'var(--viz-5)';
const IMG_COLOR = 'var(--viz-1)';
const LIM = 1.3;

type PresetKey = 'general' | 'shear' | 'rot' | 'diag';
const PRESETS: Record<PresetKey, { label: string; cols: [Vec2, Vec2] }> = {
  general: { label: 'Las tres normas distintas', cols: [[1.2, -0.2], [0.6, 1.0]] },
  shear: { label: 'Cizalla [[1, 1], [0, 1]]', cols: [[1, 0], [1, 1]] },
  rot: { label: 'Giro de 45°', cols: [[Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, Math.SQRT1_2]] },
  diag: { label: 'Diagonal diag(1.5, 0.5)', cols: [[1.5, 0], [0, 0.5]] },
};

const P_OPTIONS: { value: NormKind; label: string }[] = [
  { value: '1', label: '$\\ell_1$' },
  { value: '2', label: '$\\ell_2$' },
  { value: 'inf', label: '$\\ell_\\infty$' },
];
const P_TEX: Record<NormKind, string> = { '1': '1', '2': '2', inf: '\\infty' };

/** Interactivo de m02-l16: la norma inducida ‖A‖_p como menor dilatación de la bola B_p que contiene a A(B_p). */
export default function NormaEstiramiento({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState<NormKind>('1');
  const [preset, setPreset] = useState<PresetKey | 'custom'>('general');
  const [cols, setCols] = useState<[Vec2, Vec2]>(PRESETS.general.cols);
  const [alpha, setAlpha] = useState(2.3);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const narrow = width < 520;

  const A = fromCols2(cols[0], cols[1]);
  const key = `${A[0][0]},${A[0][1]},${A[1][0]},${A[1][1]}`;
  const all = useMemo(() => ({ one: opNorm2(A, '1'), two: opNorm2(A, '2'), inf: opNorm2(A, 'inf') }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = p === '1' ? all.one : p === '2' ? all.two : all.inf;
  const N = cur.value;
  const ball = unitBall(p);
  const image = ball.map((q) => apply2(A, q));
  const big = ball.map((q) => [q[0] * N, q[1] * N] as Vec2);
  const xStar = cur.argmax;
  const AxStar = apply2(A, xStar);
  const x = ballPoint(p, alpha);
  const Ax = apply2(A, x);
  const ratio = vnorm(Ax, p);

  // cociente ‖A x(α)‖_p / ‖x(α)‖_p sobre la frontera de B_p
  const f = (a: number) => vnorm(apply2(A, ballPoint(p, a)), p);
  const vertexAngles = p === '1' ? [0, 0.5, 1, 1.5, 2].map((k) => k * Math.PI) : p === 'inf' ? [0.25, 0.75, 1.25, 1.75].map((k) => k * Math.PI) : [];
  const S = svd2x2(A);
  const aV1 = ((Math.atan2(S.v1[1], S.v1[0]) % Math.PI) + Math.PI) % Math.PI;
  const maxAngles = p === '2' ? [aV1, aV1 + Math.PI] : vertexAngles.filter((a) => Math.abs(f(a) - N) < 1e-9);
  const aX = ((alpha % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const yTop = Math.max(2, N * 1.15);

  const span = narrow ? 2.3 : 2.7;

  const legend: LegendItem[] = [
    { label: (en ? `unit ball $B_{${P_TEX[p]}}$` : `bola unidad $B_{${P_TEX[p]}}$`), color: 'var(--ink-3)', kind: 'dash' },
    { label: (en ? `image $\\mat{A}(B_{${P_TEX[p]}})$` : `imagen $\\mat{A}(B_{${P_TEX[p]}})$`), color: IMG_COLOR, kind: 'area' },
    { label: `$\\norm{\\mat{A}}_{${P_TEX[p]}}\\,B_{${P_TEX[p]}}$`, color: NORM_COLOR, kind: 'line' },
    { label: '$\\vb{a}_1$', color: ROLE.e1, kind: 'arrow' },
    { label: '$\\vb{a}_2$', color: ROLE.e2, kind: 'arrow' },
  ];

  const a = A[0][0];
  const b = A[0][1];
  const c = A[1][0];
  const d = A[1][1];
  let explain: string;
  if (p === '1') {
    const j = cur.which;
    explain = `En $\\ell_1$ la bola es un rombo y su imagen es el paralelogramo de vértices $\\pm\\vb{a}_1, \\pm\\vb{a}_2$. Lo más lejano (en $\\ell_1$) es un vértice: el máximo se alcanza en $\\vb{e}_${j + 1}$ y vale la suma de la columna ${j + 1}: $${j === 0 ? `|${tx(a)}| + |${tx(c)}|` : `|${tx(b)}| + |${tx(d)}|`} = ${tx(N)}$.`;
  } else if (p === 'inf') {
    const i = cur.which;
    const s = xStar.map((v) => (v > 0 ? '+1' : '-1'));
    explain = `En $\\ell_\\infty$ la bola es un cuadrado; su imagen tiene vértices $\\pm\\vb{a}_1 \\pm \\vb{a}_2$. El máximo está en la esquina $(${s[0]}, ${s[1]})$, cuyos signos copian los de la fila ${i + 1}, y vale su suma de valores absolutos: $${tx(N)}$.`;
  } else {
    explain = `En $\\ell_2$ la imagen de la circunferencia es una elipse y el punto más lejano es el extremo del semieje mayor, $\\sigma_1\\vb{u}_1$: el máximo se alcanza en $\\vb{v}_1$ y vale $\\sigma_1 = ${tx(N)}$.`;
  }


  if (en) {
    if (p === '1') {
      const j = cur.which;
      explain = `In $\\ell_1$ the ball is a diamond and its image is the parallelogram with vertices $\\pm\\vb{a}_1, \\pm\\vb{a}_2$. The farthest point (in $\\ell_1$) is a vertex: the maximum occurs at $\\vb{e}_${j + 1}$ and equals column ${j + 1}'s sum: $${j === 0 ? `|${tx(a)}| + |${tx(c)}|` : `|${tx(b)}| + |${tx(d)}|`} = ${tx(N)}$.`;
    } else if (p === 'inf') {
      const i = cur.which;
      const sign = xStar.map((v) => (v > 0 ? '+1' : '-1'));
      explain = `In $\\ell_\\infty$ the ball is a square; its image has vertices $\\pm\\vb{a}_1 \\pm \\vb{a}_2$. The maximum is at corner $(${sign[0]}, ${sign[1]})$, whose signs match row ${i + 1}, and equals its absolute sum: $${tx(N)}$.`;
    } else explain = `In $\\ell_2$ the image of the circle is an ellipse and its farthest point is the tip of the major semiaxis, $\\sigma_1\\vb{u}_1$: the maximum occurs at $\\vb{v}_1$ and equals $\\sigma_1 = ${tx(N)}$.`;
  }

  return (
    <Widget
      locale={locale}
      hint={en ? "Choose the norm and drag the columns of $\\mat{A}$ (orange and aqua) and the point $\\vb{x}$ along the ball boundary." : "Elige la norma y arrastra las columnas de $\\mat{A}$ (naranja y aguamarina) y el punto $\\vb{x}$ sobre la frontera de la bola."}
      onReset={() => {
        setP('1');
        setPreset('general');
        setCols(PRESETS.general.cols);
        setAlpha(2.3);
      }}
      controls={
        <>
          <Segmented label={en ? "Vector norm" : "Norma vectorial"} value={p} onChange={setP} options={P_OPTIONS} />
          <Select
            label={en ? "Example matrix" : "Matriz de ejemplo"}
            value={preset}
            onChange={(k) => {
              setPreset(k);
              if (k !== 'custom') setCols(PRESETS[k].cols);
            }}
            options={[...(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k as PresetKey | 'custom', label: en ? ({ general: 'Three distinct norms', shear: 'Shear [[1, 1], [0, 1]]', rot: '45° rotation', diag: 'Diagonal diag(1.5, 0.5)' } as const)[k] : PRESETS[k].label })), { value: 'custom', label: en ? 'Custom' : 'Personalizada' }]}
          />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{A} = \\begin{bmatrix} ${tx(a)} & ${tx(b)} \\\\ ${tx(c)} & ${tx(d)} \\end{bmatrix}`} />
          <Readout label={(en ? `$\\norm{\\mat{A}}_{${P_TEX[p]}}$ (maximum stretch)` : `$\\norm{\\mat{A}}_{${P_TEX[p]}}$ (máximo estiramiento)`)} value={nf(N, 3)} color={NORM_COLOR} emphasis />
          <Readout label={en ? "$\\norm{\\mat{A}\\vb{x}}_p / \\norm{\\vb{x}}_p$ at $\\vb{x}$" : "$\\norm{\\mat{A}\\vb{x}}_p / \\norm{\\vb{x}}_p$ en el punto $\\vb{x}$"} value={nf(ratio, 3)} />
          <Readout label={en ? "$\\norm{\\mat{A}}_1$ (maximum column sum)" : "$\\norm{\\mat{A}}_1$ (máx. suma de columna)"} value={nf(all.one.value, 3)} />
          <Readout label="$\norm{\mat{A}}_2 = \sigma_1$" value={nf(all.two.value, 3)} />
          <Readout label={en ? "$\\norm{\\mat{A}}_\\infty$ (maximum row sum)" : "$\\norm{\\mat{A}}_\\infty$ (máx. suma de fila)"} value={nf(all.inf.value, 3)} />
          <Callout tone="info">
            <RichText text={explain} />
          </Callout>
        </>
      }
    >
      <div ref={ref}>
        <div style={{ padding: '0 2px 6px' }}>
          <Legend items={legend} />
        </div>
        <Plot x={[-span, span]} y={[-2.25, 2.25]} height={narrow ? 330 : 400} ticks={false} grid="major" xStep={1} yStep={1} ariaLabel={en ? "Unit ball, its image under A and the smallest ball containing it" : "Bola unidad, su imagen por A y la menor bola que la contiene"}>
          <Polygon points={ball} fill="var(--ink-3)" fillOpacity={0.06} stroke="none" />
          <Curve points={ball} color="var(--ink-3)" width={1.3} dashed />
          <Polygon points={image} fill={IMG_COLOR} fillOpacity={0.13} stroke={IMG_COLOR} width={1.8} />
          <Curve points={big} color={NORM_COLOR} width={2} />
          {/* máximo: x* y su imagen */}
          <Segment from={xStar} to={AxStar} color={NORM_COLOR} width={1.2} dashed />
          <PointMark at={xStar} r={4.5} color={NORM_COLOR} hollow />
          <PointMark at={AxStar} r={5.5} color={NORM_COLOR} />
          <Label at={AxStar} tex="\mat{A}\vb{x}^\star" offset={outward(AxStar, 40)} size={13} />
          <Label at={xStar} tex="\vb{x}^\star" offset={outward(xStar, 20, AxStar)} size={13} />
          {/* punto de prueba */}
          <Segment from={x} to={Ax} color="var(--ink-3)" width={1} dashed />
          <PointMark at={Ax} r={4} color="var(--ink)" />
          <DraggableVector
            value={cols[0]}
            onChange={(v) => {
              setCols([v, cols[1]]);
              setPreset('custom');
            }}
            constrain={(v) => clampLen(v)}
            color={ROLE.e1}
            name={en ? "first column of A" : "primera columna de A"}
            width={2.4}
          />
          <DraggableVector
            value={cols[1]}
            onChange={(v) => {
              setCols([cols[0], v]);
              setPreset('custom');
            }}
            constrain={(v) => clampLen(v)}
            color={ROLE.e2}
            name={en ? "second column of A" : "segunda columna de A"}
            width={2.4}
          />
          <Draggable value={x} onChange={(q) => setAlpha(Math.atan2(q[1], q[0]))} constrain={(q) => ballPoint(p, Math.atan2(q[1], q[0]))} color="var(--ink)" r={5.5} name={en ? "test point x on the ball boundary" : "punto de prueba x en la frontera de la bola"} />
          <Label at={x} tex="\vb{x}" offset={outward(x, 12)} size={13} />
        </Plot>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', padding: '10px 4px 2px' }}>
          <RichText text={(en ? `Stretch $\\norm{\\mat{A}\\vb{x}}_{${P_TEX[p]}}$ along the boundary of $B_{${P_TEX[p]}}$ (angle of $\\vb{x}$ from $0$ to $2\\pi$)` : `Estiramiento $\\norm{\\mat{A}\\vb{x}}_{${P_TEX[p]}}$ al recorrer la frontera de $B_{${P_TEX[p]}}$ (ángulo de $\\vb{x}$ de $0$ a $2\\pi$)`)} />
        </div>
        <Plot x={[0, 2 * Math.PI]} y={[0, yTop]} equal={false} height={narrow ? 120 : 130} grid="major" xStep={Math.PI / 2} yStep={1} ticks={false} margin={{ left: 8, bottom: 22, top: 8, right: 8 }} ariaLabel={en ? "Stretch ratio versus angle" : "Cociente de estiramiento en función del ángulo"}>
          <Segment from={[0, N]} to={[2 * Math.PI, N]} color={NORM_COLOR} width={1.2} dashed />
          {maxAngles.map((ang) => (
            <Segment key={`m${r2(ang)}`} from={[ang, 0]} to={[ang, N]} color={NORM_COLOR} width={1} opacity={0.6} />
          ))}
          <FunctionGraph f={f} color={IMG_COLOR} width={2} samples={360} />
          <PointMark at={[aX, f(aX)]} r={4.5} color="var(--ink)" />
          {['0', String.raw`\tfrac{\pi}{2}`, String.raw`\pi`, String.raw`\tfrac{3\pi}{2}`, String.raw`2\pi`].map((l, i) => (
            <Label key={l} at={[(i * Math.PI) / 2, 0]} tex={l} offset={[i === 0 ? 4 : i === 4 ? -12 : -4, 12]} size={11} color="var(--ink-3)" />
          ))}
          <Label at={[2 * Math.PI, N]} tex={`\\norm{\\mat{A}}_{${P_TEX[p]}}`} offset={[-52, -22]} size={12} />
        </Plot>
      </div>
    </Widget>
  );
}

/** Desplazamiento en píxeles de una etiqueta centrada: hacia fuera del origen, o lejos de `away` si se da. */
function outward(pt: Vec2, w: number, away?: Vec2): Vec2 {
  let d: Vec2 = away ? [pt[0] - away[0], pt[1] - away[1]] : pt;
  let n = Math.hypot(d[0], d[1]);
  if (n < 1e-6) {
    d = pt;
    n = Math.hypot(d[0], d[1]);
  }
  if (n < 1e-6) return [w / 2 + 8, -16];
  return [r2((d[0] / n) * (w / 2 + 10)), r2((-d[1] / n) * 20)];
}

function clampLen(v: Vec2): Vec2 {
  const n = Math.hypot(v[0], v[1]);
  return n > LIM ? [(v[0] * LIM) / n, (v[1] * LIM) / n] : v;
}
