import { useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Curve,
  InfiniteLine,
  Segment,
  MatrixInput,
  Readout,
  Toggle,
  Button,
  Callout,
  RichText,
  Tex,
  ROLE,
  det2,
  cross2,
  dot2,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import {
  SIGN,
  signColor,
  col2,
  fromCols2,
  num,
  signedNum,
  tn,
  OrientationArc,
  RightAngleMark,
  PlotText,
  pairOffsets,
  useNarrow,
  useElementWidth,
  labelStyle,
  UNIT_SQUARE,
  RoundPolygon,
} from './lib';

/*
  Interactivo 1 de m02-l06: el determinante 2×2 como área con signo.
  Pregunta: ¿qué mide det A y qué significa su signo?
  El lector arrastra las columnas a₁ y a₂; el paralelogramo que generan se colorea según el signo (rojo si el giro
  corto de a₁ a a₂ es antihorario, azul si es horario) y se da la vuelta cuando a₂ cruza la recta de a₁.
  Con la cizalla activada cada columna solo puede deslizarse en paralelo a la otra: base y altura no cambian,
  y el determinante tampoco. Lecturas: det A, |det A| = base × altura y una recta numérica con el signo.
*/

const INITIAL: Mat2 = [
  [2, 0.5],
  [1, 1.5],
];

const snapTo = (v: Vec2, g: number): Vec2 => [Math.round(v[0] / g) * g, Math.round(v[1] / g) * g].map((c) => Number(c.toFixed(4))) as Vec2;
/** |sen| del ángulo entre dos vectores (0 si son paralelos). */
const sinAngle = (a: Vec2, b: Vec2) => {
  const na = Math.hypot(...a);
  const nb = Math.hypot(...b);
  return na < 1e-9 || nb < 1e-9 ? 1 : Math.abs(cross2(a, b)) / (na * nb);
};

/** Recta numérica del determinante: barra desde 0 hasta det A con el color del signo. */
function SignMeter({ d, locale }: { d: number; locale: 'es' | 'en' }) {
  const [ref, w] = useElementWidth<HTMLDivElement>();
  const R = 8;
  const left = 46;
  const right = 18;
  const W = Math.max(240, w);
  const x = (v: number) => left + ((Math.max(-R, Math.min(R, v)) + R) / (2 * R)) * (W - left - right);
  const y0 = 24;
  const color = signColor(d);
  const over = Math.abs(d) > R;
  const x0 = x(0);
  const x1 = x(d);
  const ticks = [-8, -6, -4, -2, 0, 2, 4, 6, 8];
  return (
    <div ref={ref} style={{ width: '100%', padding: '0.4rem 0.25rem 0' }}>
      <svg width={W} height={50} viewBox={`0 0 ${W} 50`} style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={locale === 'en' ? `det A = ${num(d)} on the number line` : `det A = ${num(d)} en la recta numérica`}>
        <text x={4} y={y0 + 4} fontSize={12} fontWeight={600} fill="var(--ink-2)" fontFamily="var(--font-sans)">
          det A
        </text>
        <line x1={x(-R)} x2={x(R)} y1={y0} y2={y0} stroke="var(--viz-axis)" strokeWidth={1.25} />
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={y0 - (t === 0 ? 9 : 4)} y2={y0 + (t === 0 ? 9 : 4)} stroke={t === 0 ? 'var(--ink-2)' : 'var(--viz-axis)'} strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={x(t)} y={y0 + 21} textAnchor="middle" fontSize={11} fill="var(--viz-text)" fontFamily="var(--font-sans)">
              {String(t).replace('-', '−')}
            </text>
          </g>
        ))}
        {Math.abs(x1 - x0) > 0.5 && <rect x={Math.min(x0, x1)} y={y0 - 5} width={Math.abs(x1 - x0)} height={10} rx={3} fill={color} opacity={0.85} />}
        <circle cx={x1} cy={y0} r={5} fill={color} stroke="var(--viz-surface)" strokeWidth={2} />
        {over && <text x={x1 + (d > 0 ? 8 : -8)} y={y0 + 4} textAnchor={d > 0 ? 'start' : 'end'} fontSize={12} fill="var(--ink-2)">…</text>}
        <text x={Math.max(left + 14, Math.min(W - right - 14, x1))} y={y0 - 11} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--ink)" fontFamily="var(--font-mono)">
          {signedNum(d)}
        </text>
      </svg>
    </div>
  );
}

/**
 * Área con signo: arrastrar las columnas de A muestra que |det A| es el área del paralelogramo que generan y que el
 * signo de det A es la orientación del par (a₁, a₂).
 */
export default function SignedArea({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [A, setA] = useState<Mat2>(INITIAL);
  const [shear, setShear] = useState(false);
  const [guides, setGuides] = useState(true);
  const dragging = useRef(false);
  const anchor = useRef<Vec2 | null>(null);
  const narrow = useNarrow();

  const a1 = col2(A, 0);
  const a2 = col2(A, 1);
  const d = det2(A);
  const flat = Math.abs(d) < 1e-9;
  const color = signColor(d);
  const n1 = Math.hypot(...a1);
  const h = n1 > 1e-9 ? Math.abs(d) / n1 : 0;
  const foot: Vec2 = n1 > 1e-9 ? [(dot2(a2, a1) / (n1 * n1)) * a1[0], (dot2(a2, a1) / (n1 * n1)) * a1[1]] : [0, 0];

  const setCol = (j: 0 | 1, p: Vec2) => {
    const other = col2(A, j === 0 ? 1 : 0);
    const prev = col2(A, j);
    let w: Vec2;
    const no = Math.hypot(...other);
    if (shear && no > 1e-6) {
      // cizalla: la columna solo se desliza por la recta paralela a la otra que pasa por su posición inicial
      const base = dragging.current && anchor.current ? anchor.current : prev;
      let s = ((p[0] - base[0]) * other[0] + (p[1] - base[1]) * other[1]) / (no * no);
      s = Math.round(s / (dragging.current ? 0.05 : 0.01)) * (dragging.current ? 0.05 : 0.01);
      w = [Number((base[0] + s * other[0]).toFixed(6)), Number((base[1] + s * other[1]).toFixed(6))];
    } else {
      w = snapTo(p, dragging.current ? 0.1 : 0.01);
      // imán: cerca de la recta de la otra columna, se coloca exactamente sobre ella (det = 0)
      const nw = Math.hypot(...w);
      if (no > 0.2 && nw > 0.2 && sinAngle(other, w) < 0.04 && (dragging.current || sinAngle(other, w) < sinAngle(other, prev))) {
        const s = dot2(w, other) / (no * no);
        w = [s * other[0], s * other[1]];
      }
    }
    setA(j === 0 ? fromCols2(w, other) : fromCols2(other, w));
  };

  const startDrag = (j: 0 | 1) => () => {
    dragging.current = true;
    anchor.current = col2(A, j);
  };
  const endDrag = () => {
    dragging.current = false;
    anchor.current = null;
  };

  const [off1, off2] = pairOffsets(a1, a2, 24);
  const square: Vec2[] = [[0, 0], a1, [a1[0] + a2[0], a1[1] + a2[1]], a2];
  const centroid: Vec2 = [(a1[0] + a2[0]) / 2, (a1[1] + a2[1]) / 2];
  const showArea = Math.abs(d) > 0.45 && h > 0.35;
  const showHeight = guides && n1 > 0.25 && h > 0.12;
  const hDir: Vec2 = [a2[0] - foot[0], a2[1] - foot[1]];
  const hLen = Math.hypot(...hDir);
  // la etiqueta h va al lado de fuera del segmento de altura (lejos del paralelogramo)
  const hLabelAt: Vec2 = [(a2[0] + foot[0]) / 2, (a2[1] + foot[1]) / 2];
  const away: Vec2 = n1 > 1e-9 ? [(-a1[0] / n1) * 12, (a1[1] / n1) * 12] : [10, 0];

  const orientation = flat ? (en ? 'none: flattened' : 'ninguna: está aplastado') : d > 0 ? (en ? 'counterclockwise (+)' : 'antihoraria (+)') : (en ? 'clockwise (−)' : 'horaria (−)');
  const entry = (v: number) => `(${tn(v)})`;

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the tips of $\\vb{a}_1$ and $\\vb{a}_2$. Move $\\vb{a}_2$ across the line through $\\vb{a}_1$; then enable the shear." : "Arrastra las puntas de $\\vb{a}_1$ y $\\vb{a}_2$. Lleva $\\vb{a}_2$ al otro lado de la recta de $\\vb{a}_1$; después activa la cizalla."}
      onReset={() => {
        setA(INITIAL);
        setShear(false);
        setGuides(true);
      }}
      controls={
        <>
          <div>
            <span style={labelStyle}>
              <RichText text={en ? "Matrix $\\mat{A} = [\\,\\vb{a}_1\\;\\; \\vb{a}_2\\,]$" : "Matriz $\\mat{A} = [\\,\\vb{a}_1\\;\\; \\vb{a}_2\\,]$"} />
            </span>
            <MatrixInput value={A} onChange={(m) => setA(m as Mat2)} columnColors={[ROLE.e1, ROLE.e2]} name="A" />
          </div>
          <Toggle label={en ? "Shear: slide in parallel" : "Cizalla: deslizar en paralelo"} checked={shear} onChange={setShear} />
          <Toggle label={en ? "Height and line through $\\vb{a}_1$" : "Altura y recta de $\\vb{a}_1$"} checked={guides} onChange={setGuides} color="var(--ink-2)" />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Button onClick={() => setA(fromCols2(a2, a1))} title={en ? "Swap the two columns" : "Intercambiar las dos columnas"}>
              <RichText text="$\vb{a}_1 \leftrightarrow \vb{a}_2$" />
            </Button>
            <Button onClick={() => setA(fromCols2([-a1[0], -a1[1]], a2))} title={en ? "Change the sign of the first column" : "Cambiar el signo de la primera columna"}>
              <RichText text="$\vb{a}_1 \to -\vb{a}_1$" />
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\det \mat{A}$" value={signedNum(d)} emphasis color={color} />
          <Readout label={en ? "Area $= \\abs{\\det \\mat{A}}$" : "Área $= \\abs{\\det \\mat{A}}$"} value={num(Math.abs(d))} />
          <Readout label={en ? "Base × height" : "Base × altura"} value={`${num(n1)} × ${num(h)}`} />
          <Readout label={en ? "Rotation $\\vb{a}_1 \\to \\vb{a}_2$" : "Giro $\\vb{a}_1 \\to \\vb{a}_2$"} value={orientation} />
          {flat ? (
            <Callout tone="warn">
              <RichText text={en ? "$\\vb{a}_2$ lies on the line through $\\vb{a}_1$: the parallelogram collapses, $\\det \\mat{A} = 0$ and $\\mat{A}$ is not invertible." : "$\\vb{a}_2$ está sobre la recta de $\\vb{a}_1$: el paralelogramo se aplasta, $\\det \\mat{A} = 0$ y $\\mat{A}$ no es invertible."} />
            </Callout>
          ) : d < 0 ? (
            <Callout tone="info">
              <RichText text={en ? "Reversed orientation: the shortest turn from $\\vb{a}_1$ to $\\vb{a}_2$ is clockwise, opposite to the turn from $\\vb{e}_1$ to $\\vb{e}_2$." : "Orientación invertida: para ir de $\\vb{a}_1$ a $\\vb{a}_2$ por el camino corto se gira en sentido horario, al revés que de $\\vb{e}_1$ a $\\vb{e}_2$."} />
            </Callout>
          ) : shear ? (
            <Callout tone="good">
              <RichText text={en ? "Slide a column: base and height stay fixed, so area and sign do too." : "Desliza una columna: la base y la altura no cambian, así que el área y el signo tampoco."} />
            </Callout>
          ) : null}
        </>
      }
    >
      <Plot x={narrow ? [-2.3, 3.3] : [-3.2, 3.9]} y={narrow ? [-1.5, 3.1] : [-1.75, 3.15]} ariaLabel={en ? "Parallelogram generated by the columns of A" : "Paralelogramo generado por las columnas de A"}>
        {/* cuadrado unidad de referencia (área 1) */}
        <Curve points={[...UNIT_SQUARE, UNIT_SQUARE[0]]} color="var(--ink-3)" width={1.1} dashed opacity={0.8} />
        {guides && n1 > 1e-6 && <InfiniteLine point={[0, 0]} direction={a1} color="var(--ink-3)" width={1.1} dashed opacity={0.7} />}
        {shear && (
          <>
            {n1 > 1e-6 && <InfiniteLine point={a2} direction={a1} color={ROLE.e2} width={1.4} dashed opacity={0.55} />}
            {Math.hypot(...a2) > 1e-6 && <InfiniteLine point={a1} direction={a2} color={ROLE.e1} width={1.4} dashed opacity={0.55} />}
          </>
        )}
        <RoundPolygon points={square} fill={color} fillOpacity={0.17} stroke={color} width={1.6} />
        {showHeight && (
          <>
            <Segment from={a2} to={foot} color="var(--ink-2)" width={1.4} dashed />
            {hLen > 0.2 && <RightAngleMark at={foot} u={[a2[0] - foot[0], a2[1] - foot[1]]} v={Math.hypot(foot[0], foot[1]) > 1e-6 ? [-foot[0], -foot[1]] : a1} />}
            {hLen > 0.35 && <PlotText at={hLabelAt} offset={away}>h</PlotText>}
          </>
        )}
        {showArea && <PlotText at={centroid} style={{ fontSize: 13, fill: 'var(--ink)' }}>{signedNum(d)}</PlotText>}
        <OrientationArc from={a1} to={a2} r={34} color={flat ? SIGN.zero : color} />
        <Arrow to={a1} color={ROLE.e1} width={2.75} />
        <Arrow to={a2} color={ROLE.e2} width={2.75} />
        <Draggable value={a1} onChange={(p) => setCol(0, p)} onDragStart={startDrag(0)} onDragEnd={endDrag} color={ROLE.e1} r={6} label="\vb{a}_1" labelOffset={off1} name={en ? "column a1" : "columna a1"} />
        <Draggable value={a2} onChange={(p) => setCol(1, p)} onDragStart={startDrag(1)} onDragEnd={endDrag} color={ROLE.e2} r={6} label="\vb{a}_2" labelOffset={off2} name={en ? "column a2" : "columna a2"} />
      </Plot>
      <SignMeter d={d} locale={locale} />
      <div style={{ padding: '0.35rem 0.25rem 0.1rem', overflowX: 'auto', overflowY: 'hidden', textAlign: 'center' }}>
        <Tex>{`\\det\\mat{A} = a_{11}a_{22} - a_{12}a_{21} = ${entry(A[0][0])}${entry(A[1][1])} - ${entry(A[0][1])}${entry(A[1][0])} = ${tn(d)}`}</Tex>
      </div>
    </Widget>
  );
}
