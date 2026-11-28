import { useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Arrow,
  Segment,
  InfiniteLine,
  Polygon,
  Curve,
  PointMark,
  MatrixInput,
  Readout,
  Toggle,
  Segmented,
  Select,
  Callout,
  Tex,
  RichText,
  ROLE,
  det2,
  matVec2,
  cross2,
  dot2,
  fmt,
  useThemeName,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { F_SHAPE, CIRCLE, I2, applyPts, col, fromCols, useMatTween, texM, tn, pair, rot, reflect, project, tipOffset, sideOffset, pairOffsets, useNarrow, LinearGrid } from './lib';

/** el vector de entrada vive en el plano original (neutro); su imagen es el resultado (magenta) */
const XCOL = 'var(--ink-2)';

type Preset = 'custom' | 'inicial' | 'identidad' | 'escalado' | 'rotacion' | 'cizalla' | 'reflexion' | 'proyeccion' | 'alineadas';

const INITIAL: Mat2 = [
  [1.5, -0.5],
  [0.5, 1],
];
const X0: Vec2 = [1.5, 1];

const clean = (m: Mat2): Mat2 => m.map((r) => r.map((v) => (Math.abs(v) < 1e-12 ? 0 : v))) as Mat2;
/** redondeo a una rejilla: 0.1 al arrastrar con el puntero, 0.01 con el teclado (Mayús + flecha da pasos de 0.01) */
const roundTo = (v: Vec2, g: number): Vec2 => [Math.round(v[0] / g) * g, Math.round(v[1] / g) * g].map((c) => Number(c.toFixed(4))) as Vec2;
const align = (a: Vec2, b: Vec2) => {
  const na = Math.hypot(...a);
  const nb = Math.hypot(...b);
  return na < 1e-9 || nb < 1e-9 ? 1 : Math.abs(cross2(a, b)) / (na * nb);
};
/** número con signo para encadenar sumas en TeX: "+ 1.00" o "- 0.50" */
const signed = (v: number) => `${v < -0.005 ? '-' : '+'}\\; ${tn(Math.abs(v))}`;

const PRESETS: Record<Exclude<Preset, 'custom'>, { label: string; m: Mat2 }> = {
  inicial: { label: 'La del principio', m: INITIAL },
  identidad: { label: 'Identidad', m: I2 },
  escalado: { label: 'Escalado (2, 0.5)', m: [[2, 0], [0, 0.5]] },
  rotacion: { label: 'Rotación de 30°', m: clean(rot(Math.PI / 6)) },
  cizalla: { label: 'Cizalla', m: [[1, 1], [0, 1]] },
  reflexion: { label: 'Reflexión en la diagonal', m: clean(reflect(Math.PI / 4)) },
  proyeccion: { label: 'Proyección sobre el eje x', m: clean(project(0)) },
  // T(e₂) = −1.5·T(e₁): el plano colapsa sobre una recta y el x inicial, (1.5, 1), está justo en el núcleo
  alineadas: { label: 'Columnas alineadas', m: [[1, -1.5], [-0.4, 0.6]] },
};

/**
 * Interactivo 1 de m02-l03: dos flechas determinan una aplicación lineal del plano.
 * El lector arrastra T(e₁) y T(e₂) (las columnas de A) y ve deformarse la cuadrícula, la letra F y el círculo unidad.
 * Un vector de prueba x muestra que T(x) = x₁T(e₁) + x₂T(e₂): las mismas coordenadas, leídas en la cuadrícula deformada.
 * Si las columnas se alinean, todo el plano colapsa sobre una recta y aparece el núcleo.
 */
export default function GridTransformer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [A, setA] = useState<Mat2>(INITIAL);
  const [preset, setPreset] = useState<Preset>('inicial');
  const [view, setView] = useState<'antes' | 'despues'>('despues');
  const [x, setX] = useState<Vec2>(X0);
  const [showF, setShowF] = useState(true);
  const [showCircle, setShowCircle] = useState(true);
  const [showProbe, setShowProbe] = useState(true);
  const [showSquare, setShowSquare] = useState(false);
  // la manipulación directa (arrastrar, teclear) es instantánea; solo se animan los cambios discretos
  const [instant, setInstant] = useState(false);
  const dragging = useRef(false);
  const theme = useThemeName();
  const narrow = useNarrow();

  const target = view === 'despues' ? A : I2;
  const tween = useMatTween(target, instant ? 0 : 650);
  const M = instant ? target : tween;
  const c1 = col(M, 0);
  const c2 = col(M, 1);
  const d = det2(A);
  const singular = Math.abs(d) < 1e-9;
  const Ax = matVec2(A, x);
  const Tx = matVec2(M, x);
  const p1: Vec2 = [x[0] * c1[0], x[0] * c1[1]];
  // núcleo de A cuando es singular (y no nula): la recta de vectores que van a 0
  const kernel: Vec2 | null = (() => {
    if (!singular) return null;
    const r1: Vec2 = [A[0][0], A[0][1]];
    const r2: Vec2 = [A[1][0], A[1][1]];
    const r = Math.hypot(...r1) >= Math.hypot(...r2) ? r1 : r2;
    return Math.hypot(...r) < 1e-9 ? null : ([-r[1], r[0]] as Vec2);
  })();
  const square: Vec2[] = [[0, 0], c1, [c1[0] + c2[0], c1[1] + c2[1]], c2];

  const update = (m: Mat2) => {
    setA(m);
    setPreset('custom');
    setView('despues');
  };

  // arrastrar una columna: con imán hacia la recta de la otra para poder alinearlas exactamente.
  // Con el teclado el imán solo actúa si el paso acerca la columna a la alineación: así se puede salir de ella.
  const setCol = (j: 0 | 1, v: Vec2) => {
    setInstant(true);
    const other = col(A, j === 0 ? 1 : 0);
    const prev = col(A, j);
    let w = roundTo(v, dragging.current ? 0.1 : 0.01);
    const no = Math.hypot(...other);
    const nw = Math.hypot(...w);
    const close = no > 0.2 && nw > 0.2 && align(other, w) < 0.045;
    if (close && (dragging.current || align(other, w) < align(other, prev) - 1e-9)) {
      const s = dot2(w, other) / (no * no);
      w = [Math.round(s * other[0] * 1000) / 1000, Math.round(s * other[1] * 1000) / 1000];
      // que el determinante sea exactamente 0 aunque haya redondeo
      if (Math.abs(cross2(other, w)) > 1e-12) w = [s * other[0], s * other[1]];
    }
    update(j === 0 ? fromCols(w, other) : fromCols(other, w));
  };

  // etiquetas: las de las columnas no se tapan entre sí ni con el camino x₁T(e₁) + x₂T(e₂)
  const sgn = Math.sign(cross2(c1, c2)) || 1;
  let [off1, off2] = pairOffsets(c1, c2, 28);
  if (showProbe && view === 'despues' && x[0] > 1.05) off1 = sideOffset(c1, -sgn * 26);
  if (showProbe && view === 'despues' && Math.abs(x[0]) < 0.05 && x[1] > 1.05) off2 = sideOffset(c2, sgn * 26);
  const nTx = Math.hypot(...Tx);
  const nearCol = [c1, c2].find((c) => Math.hypot(Tx[0] - c[0], Tx[1] - c[1]) < 0.35 && nTx > 0.2);
  const offTx: Vec2 = nTx < 1e-6 ? [8, 27] : nearCol ? sideOffset(Tx, -(Math.sign(cross2(Tx, nearCol)) || 1) * 24) : tipOffset(Tx, 24);

  const colTex = (j: 0 | 1, color: string) => (
    <span style={{ borderBottom: `2px solid ${color}`, paddingBottom: 2, lineHeight: 1 }}>
      <Tex>{texM([[A[0][j]], [A[1][j]]])}</Tex>
    </span>
  );

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the tips of $T(\\vb{e}_1)$ and $T(\\vb{e}_2)$, or vector $\\vb{x}$. Try aligning the two columns." : "Arrastra las puntas de $T(\\vb{e}_1)$ y $T(\\vb{e}_2)$, o el vector $\\vb{x}$. Prueba a alinear las dos columnas."}
      onReset={() => {
        setInstant(false);
        setA(INITIAL);
        setPreset('inicial');
        setView('despues');
        setX(X0);
        setShowF(true);
        setShowCircle(true);
        setShowProbe(true);
        setShowSquare(false);
      }}
      controls={
        <>
          <div>
            <span style={{ display: 'block', marginBottom: '0.35rem', color: 'var(--ink-2)', fontWeight: 560 }}>
              <RichText text={en ? "Matrix $\\mat{A} = [\\,T(\\vb{e}_1)\\;\\; T(\\vb{e}_2)\\,]$" : "Matriz $\\mat{A} = [\\,T(\\vb{e}_1)\\;\\; T(\\vb{e}_2)\\,]$"} />
            </span>
            <MatrixInput
              value={A}
              onChange={(m) => {
                setInstant(true);
                update(m as Mat2);
              }}
              columnColors={[ROLE.e1, ROLE.e2]}
              name="A"
            />
          </div>
          <Select
            label={en ? "Examples" : "Ejemplos"}
            value={preset}
            onChange={(p) => {
              if (p === 'custom') return;
              setInstant(false);
              setA(PRESETS[p].m);
              setPreset(p);
              setView('despues');
              // en el ejemplo singular, x vuelve al núcleo para que se vea que T(x) = 0
              if (p === 'alineadas') setX(X0);
            }}
            options={[
              ...(preset === 'custom' ? [{ value: 'custom' as Preset, label: en ? 'Custom' : 'Personalizada' }] : []),
              ...(Object.keys(PRESETS) as Exclude<Preset, 'custom'>[]).map((k) => ({ value: k as Preset, label: en ? ({ inicial: 'Initial matrix', identidad: 'Identity', escalado: 'Scaling (2, 0.5)', rotacion: 'Rotation by 30°', cizalla: 'Shear', reflexion: 'Reflection across diagonal', proyeccion: 'Projection onto x axis', alineadas: 'Aligned columns' } as const)[k] : PRESETS[k].label })),
            ]}
          />
          <Segmented
            label={en ? "Plane" : "Plano"}
            value={view}
            onChange={(v) => {
              setInstant(false);
              setView(v);
            }}
            options={[
              { value: 'antes', label: (en ? 'Before' : 'Antes') },
              { value: 'despues', label: (en ? 'After $T$' : 'Después de $T$') },
            ]}
          />
          <Toggle label={en ? "Letter F" : "Letra F"} checked={showF} onChange={setShowF} color="var(--viz-7)" />
          <Toggle label={en ? "Unit circle" : "Círculo unidad"} checked={showCircle} onChange={setShowCircle} color="var(--ink-2)" />
          <Toggle label={en ? "Vectors $\\vb{x}$ and $T(\\vb{x})$" : "Vectores $\\vb{x}$ y $T(\\vb{x})$"} checked={showProbe} onChange={setShowProbe} color={ROLE.w} />
          <Toggle label={en ? "Unit square" : "Cuadrado unidad"} checked={showSquare} onChange={setShowSquare} color="var(--viz-4)" />
        </>
      }
      readouts={
        <>
          {showProbe && <Readout label="$\vb{x}$" value={pair(x)} color={XCOL} />}
          {showProbe && <Readout label="$T(\vb{x}) = \mat{A}\vb{x}$" value={pair(Ax)} color={ROLE.w} />}
          <Readout label={en ? "$\\det \\mat{A}$ (signed area)" : "$\\det \\mat{A}$ (área con signo)"} value={fmt(d, 2)} emphasis color={showSquare ? 'var(--viz-4)' : undefined} />
          {singular ? (
            <Callout tone="warn">
              <RichText
                text={
                  kernel
                    ? (en ? 'Aligned columns: the whole plane maps to a line. The dashed red line (the null space) maps entirely to $\\vb{0}$, so $T$ can no longer be undone.' : 'Columnas alineadas: todo el plano cae sobre una recta. La recta roja discontinua (el núcleo) va entera a $\\vb{0}$, así que $T$ ya no se puede deshacer.')
                    : (en ? 'The zero matrix: the whole plane maps to $\\vb{0}$.' : 'La matriz nula: todo el plano va a $\\vb{0}$.')
                }
              />
            </Callout>
          ) : d < 0 ? (
            <Callout tone="info">
              <RichText text={en ? "$\\det \\mat{A} < 0$: the F is reflected (orientation reverses)." : "$\\det \\mat{A} < 0$: la F sale reflejada (cambia la orientación)."} />
            </Callout>
          ) : null}
        </>
      }
    >
      <Plot x={narrow ? [-2.6, 3.2] : [-4.5, 4.5]} y={narrow ? [-2, 3.2] : [-2.9, 3.4]} ariaLabel={en ? "Plane deformed by the linear map T" : "Plano deformado por la aplicación lineal T"}>
        <LinearGrid matrix={M} color="var(--viz-1)" opacity={theme === 'dark' ? 0.5 : 0.3} />
        {showProbe && view === 'despues' && <Segment from={[0, 0]} to={p1} color={ROLE.e1} width={7} opacity={0.22} />}
        {showSquare && <Polygon points={square} fill="var(--viz-4)" fillOpacity={0.28} stroke="var(--viz-4)" width={1.5} />}
        {kernel && <InfiniteLine point={[0, 0]} direction={kernel} color={ROLE.v} width={2} dashed />}
        {showCircle && view === 'despues' && <Curve points={CIRCLE} color="var(--ink-3)" width={1.25} dashed opacity={0.75} />}
        {showF && view === 'despues' && <Polygon points={F_SHAPE} fill="none" stroke="var(--ink-3)" width={1.25} fillOpacity={0} />}
        {showCircle && <Curve points={applyPts(M, CIRCLE)} color="var(--ink-2)" width={1.75} />}
        {showF && <Polygon points={applyPts(M, F_SHAPE)} fill="var(--viz-7)" fillOpacity={0.2} stroke="var(--viz-7)" width={1.75} />}
        {showProbe && (
          <>
            <Segment from={[0, 0]} to={p1} color={ROLE.e1} width={1.5} dashed opacity={0.9} />
            <Segment from={p1} to={Tx} color={ROLE.e2} width={1.5} dashed opacity={0.9} />
            {view === 'despues' && Math.hypot(...p1) > 0.05 && <PointMark at={p1} r={3.5} color={ROLE.e1} />}
            <Arrow to={Tx} color={ROLE.w} width={2.5} label={view === 'despues' ? (nTx < 1e-6 ? 'T(\\vb{x}) = \\vb{0}' : 'T(\\vb{x})') : undefined} labelOffset={offTx} />
            <Arrow to={x} color={XCOL} width={2} opacity={view === 'despues' ? 0.9 : 1} />
            <Draggable
              value={x}
              onChange={(p) => setX(roundTo(p, dragging.current ? 0.1 : 0.01))}
              onDragStart={() => (dragging.current = true)}
              onDragEnd={() => (dragging.current = false)}
              color={XCOL}
              r={6}
              label="\vb{x}"
              labelOffset={tipOffset(x, 20)}
              name="vector x"
            />
          </>
        )}
        {view === 'despues' ? (
          <>
            <Arrow to={c1} color={ROLE.e1} width={2.75} />
            <Arrow to={c2} color={ROLE.e2} width={2.75} />
            <Draggable
              value={col(A, 0)}
              onChange={(v) => setCol(0, v)}
              onDragStart={() => (dragging.current = true)}
              onDragEnd={() => (dragging.current = false)}
              color={ROLE.e1}
              r={6}
              label="T(\vb{e}_1)"
              labelOffset={off1}
              name={en ? "image of e1 (first column)" : "imagen de e1 (primera columna)"}
            />
            <Draggable
              value={col(A, 1)}
              onChange={(v) => setCol(1, v)}
              onDragStart={() => (dragging.current = true)}
              onDragEnd={() => (dragging.current = false)}
              color={ROLE.e2}
              r={6}
              label="T(\vb{e}_2)"
              labelOffset={off2}
              name={en ? "image of e2 (second column)" : "imagen de e2 (segunda columna)"}
            />
          </>
        ) : (
          <>
            <Arrow to={c1} color={ROLE.e1} width={2.75} label="\vb{e}_1" labelOffset={tipOffset(c1, 16)} />
            <Arrow to={c2} color={ROLE.e2} width={2.75} label="\vb{e}_2" labelOffset={tipOffset(c2, 16)} />
          </>
        )}
      </Plot>
      <div style={{ padding: '0.75rem 0.25rem 0.1rem', overflowX: 'auto', overflowY: 'hidden', fontSize: '1.08em' }}>
        {view === 'despues' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', width: 'max-content', margin: '0 auto' }}>
            <Tex>{`T(\\vb{x}) = ${tn(x[0])}`}</Tex>
            {colTex(0, ROLE.e1)}
            <Tex>{signed(x[1])}</Tex>
            {colTex(1, ROLE.e2)}
            <Tex>{`= ${texM([[Ax[0]], [Ax[1]]])}`}</Tex>
          </div>
        ) : (
          <div style={{ textAlign: 'center' }}>
            <Tex>{`\\vb{x} = ${tn(x[0])}\\,\\vb{e}_1 ${signed(x[1])}\\,\\vb{e}_2 = ${texM([[x[0]], [x[1]]])}`}</Tex>
          </div>
        )}
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: '0.2rem', textAlign: 'center' }}>
          <RichText
            text={
              view === 'despues'
                ? (en ? 'The same coordinates $(x_1, x_2)$, now read on the transformed grid: each column is underlined in its arrow color.' : 'Las mismas coordenadas $(x_1, x_2)$, leídas ahora sobre la cuadrícula deformada: cada columna, subrayada con el color de su flecha.')
                : (en ? 'Coordinates of $\\vb{x}$ in the standard basis.' : 'Coordenadas de $\\vb{x}$ en la base canónica.')
            }
          />
        </div>
      </div>
    </Widget>
  );
}
