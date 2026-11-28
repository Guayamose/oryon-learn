import {
  Widget,
  Plot,
  Arrow,
  Polygon,
  Curve,
  InfiniteLine,
  PointMark,
  Label,
  Legend,
  Select,
  Slider,
  Segmented,
  Readout,
  LiveTex,
  Callout,
  RichText,
  ROLE,
  useThemeName,
  matMul2,
  lerpMat2,
  det2,
  inv2,
  transpose2,
  fmt,
  type Mat2,
  type Vec2,
  type LegendItem,
} from '@/widgets/kit';
import { useState } from 'react';
import { F_SHAPE, CIRCLE, I2, KINDS, KIND_ORDER, applyPts, col, sub2m, fro2, texM, pairOffsets, useMatTween, lerpMatPolar, useNarrow, LinearGrid, type Kind } from './lib';

type Mode = 'T' | 'T2' | 'inv';

const PROPS: Record<Kind, { T: string; T2: string; inv: string }> = {
  rotation: {
    T: 'Gira todo el plano un ángulo $\\theta$: conserva longitudes, ángulos y orientación.',
    T2: 'Girar dos veces suma los ángulos: $\\mat{R}_\\theta^2 = \\mat{R}_{2\\theta}$.',
    inv: 'Se deshace girando hacia atrás: $\\mat{R}_\\theta\\inv = \\mat{R}_{-\\theta} = \\mat{R}_\\theta\\T$.',
  },
  shear: {
    T: 'Desliza cada recta horizontal en proporción a su altura: conserva áreas, no ángulos.',
    T2: 'Dos cizallas de parámetro $k$ son una cizalla de parámetro $2k$.',
    inv: 'Se deshace con la cizalla de parámetro $-k$.',
  },
  shearV: {
    T: 'Desliza cada recta vertical en proporción a su abscisa: conserva áreas, no ángulos.',
    T2: 'Dos cizallas de parámetro $k$ son una cizalla de parámetro $2k$.',
    inv: 'Se deshace con la cizalla de parámetro $-k$.',
  },
  scale: {
    T: 'Estira (o encoge) solo la dirección horizontal; con $a < 0$ además refleja.',
    T2: 'Aplicarlo dos veces escala por $a^2$.',
    inv: 'Se deshace escalando por $1/a$, que solo existe si $a \\neq 0$.',
  },
  uniform: {
    T: 'Multiplica todo por $c$: es $c\\,\\mat{I}$, que conmuta con cualquier matriz.',
    T2: 'Aplicarlo dos veces escala por $c^2$.',
    inv: 'Se deshace con $\\tfrac{1}{c}\\mat{I}$, que solo existe si $c \\neq 0$.',
  },
  reflection: {
    T: 'Refleja respecto a la recta de ángulo $\\varphi$: conserva longitudes pero invierte la orientación (la F sale del revés).',
    T2: 'Reflejar dos veces devuelve cada punto a su sitio: $\\mat{H}^2 = \\mat{I}$.',
    inv: 'Es su propia inversa: $\\mat{H}\\inv = \\mat{H}$.',
  },
  projection: {
    T: 'Aplasta el plano sobre la recta de ángulo $\\varphi$: cada recta discontinua (perpendicular a ella) cae entera en su punto relleno.',
    T2: 'Proyectar lo ya proyectado no cambia nada: $\\mat{P}^2 = \\mat{P}$ (idempotente).',
    inv: 'No hay vuelta atrás: cada recta discontinua cae entera en un mismo punto, y viendo el resultado no se sabe de cuál de sus puntos venía. $\\mat{P}$ no tiene inversa.',
  },
};

/** posiciones (a lo largo de la imagen) de las rectas del núcleo que se dibujan: lejos de las puntas de Te₁ y Te₂ */
const FIBER_T = [-1.2, 1.3, 2.4];

/**
 * Interactivo (galería) de m02-l03: escalados, cizallas, rotaciones, reflexiones y proyecciones.
 * Para cada una, el lector la aplica, la aplica dos veces y trata de deshacerla. Descubre R² = R(2θ), H² = I,
 * P² = P y que solo las proyecciones (y los escalados por 0) no se pueden deshacer: rectas enteras (traslaciones
 * del núcleo) van a un único punto.
 */
export default function TransformationGallery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [kind, setKind] = useState<Kind>('reflection');
  const [p, setP] = useState(30);
  const [mode, setMode] = useState<Mode>('T');
  const theme = useThemeName();
  // en móvil se acerca el plano: el dominio sigue cubriendo la F girada en cualquier ángulo (radio ≈ 2.3)
  const narrow = useNarrow();

  const spec = KINDS[kind];
  const T = spec.mat(p);
  const d = det2(T);
  const Tinv = Math.abs(d) < 1e-9 ? null : inv2(T);
  const T2 = matMul2(T, T);
  const target: Mat2 = mode === 'T' ? T : mode === 'T2' ? T2 : Tinv ? I2 : T;
  // las rotaciones se animan girando; el resto, en línea recta (una reflexión se ve como un volteo)
  const M = useMatTween(target, 620, kind === 'rotation' ? lerpMatPolar : lerpMat2);
  const colLabel = (j: number) => {
    if (mode === 'T2') return `\\mat{T}^2\\vb{e}_${j}`;
    if (mode === 'inv' && Tinv) return `\\vb{e}_${j}`;
    return `\\mat{T}\\vb{e}_${j}`;
  };
  const c1 = col(M, 0);
  const c2 = col(M, 1);
  const [off1, off2] = pairOffsets(c1, c2, 22);
  const isometry = fro2(sub2m(matMul2(transpose2(T), T), I2)) < 1e-9;
  const phi = (p * Math.PI) / 180;
  const lineDir: Vec2 = [Math.cos(phi), Math.sin(phi)];
  const hasLine = kind === 'reflection' || kind === 'projection';

  // rectas que van enteras a un punto: traslaciones del núcleo (dirección kDir) por puntos q = t·imDir de la imagen
  const fiberDirs: { kDir: Vec2; imDir: Vec2 } | null =
    kind === 'projection'
      ? { kDir: [-Math.sin(phi), Math.cos(phi)], imDir: lineDir }
      : kind === 'scale' && Math.abs(p) < 1e-9
        ? { kDir: [1, 0], imDir: [0, 1] }
        : null;
  const showFibers = fiberDirs !== null && mode !== 'T2';
  const stuck = mode === 'inv' && !Tinv;
  const fiberQ: Vec2[] = fiberDirs ? FIBER_T.map((t) => [t * fiberDirs.imDir[0], t * fiberDirs.imDir[1]] as Vec2) : [];
  // etiqueta «¿de cuál vino?» junto al punto relleno central, sobre la bisectriz entre la recta imagen (dirección u)
  // y la recta del núcleo: en píxeles, u girado 45°, así nunca cae encima de ninguna de las dos
  const imAng = kind === 'projection' ? p : 90;
  const fr = (imAng * Math.PI) / 180;
  const askDist = narrow ? 52 : 64;
  const askOffset: Vec2 = [(askDist * (Math.cos(fr) + Math.sin(fr))) / Math.SQRT2, (askDist * (Math.cos(fr) - Math.sin(fr))) / Math.SQRT2];
  const once = applyPts(T, F_SHAPE);

  const matrixTex =
    mode === 'T'
      ? `\\mat{T} = ${texM(T)}`
      : mode === 'T2'
        ? `\\mat{T}^2 = ${texM(T2)}`
        : Tinv
          ? `\\mat{T}\\inv = ${texM(Tinv)}`
          : (en ? `\\mat{T}\\inv \\text{ does not exist}` : `\\mat{T}\\inv \\text{ no existe}`);

  const legend: LegendItem[] = [
    { label: 'F original', color: 'var(--ink-3)', kind: 'line' },
    ...(mode === 'T2' ? [{ label: (en ? 'F after applying $\\mat{T}$ once' : 'F tras aplicar $\\mat{T}$ una vez'), color: 'var(--viz-7)', kind: 'dash' as const }] : []),
    { label: mode === 'T2' ? (en ? 'F after applying $\\mat{T}$ twice' : 'F tras aplicar $\\mat{T}$ dos veces') : mode === 'inv' && Tinv ? (en ? 'F after undoing' : 'F tras deshacer') : (en ? 'Transformed F' : 'F transformada'), color: 'var(--viz-7)', kind: 'area' },
    { label: (en ? 'image of the unit circle' : 'imagen del círculo unidad'), color: 'var(--ink-2)', kind: 'line' },
    ...(hasLine ? [{ label: (en ? 'line at angle $\\varphi$' : 'recta de ángulo $\\varphi$'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
    ...(showFibers ? [{ label: (en ? 'lines mapping entirely to one point' : 'rectas que caen enteras en un punto'), color: 'var(--viz-5)', kind: 'dash' as const }] : []),
  ];

  return (
    <Widget
      locale={locale}
      hint={en ? "Choose a transformation and press Twice and Undo. Which cannot be undone?" : "Elige una transformación y pulsa «Dos veces» y «Deshacer». ¿Cuál no se deja deshacer?"}
      onReset={() => {
        setKind('reflection');
        setP(30);
        setMode('T');
      }}
      controls={
        <>
          <Select
            label={en ? "Transformation" : "Transformación"}
            value={kind}
            onChange={(k) => {
              setKind(k);
              setP(KINDS[k].def);
            }}
            options={KIND_ORDER.map((k) => ({ value: k, label: en ? ({ rotation: 'Rotation', shear: 'Horizontal shear', shearV: 'Vertical shear', scale: 'Horizontal scaling', uniform: 'Uniform scaling', reflection: 'Reflection', projection: 'Projection' } as const)[k] : KINDS[k].label }))}
          />
          <Slider label={(en ? `Parameter $${spec.param}$` : `Parámetro $${spec.param}$`)} value={p} min={spec.min} max={spec.max} step={spec.step} format={spec.fmt} onChange={setP} />
          <Segmented
            label={en ? "View" : "Ver"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'T', label: '$\\mat{T}$' },
              { value: 'T2', label: (en ? 'Twice' : 'Dos veces') },
              { value: 'inv', label: (en ? 'Undo' : 'Deshacer') },
            ]}
          />
        </>
      }
      readouts={
        <>
          <LiveTex tex={matrixTex} />
          <Readout label="$\det \mat{T}$" value={fmt(d, 2)} />
          <Readout label={en ? "Invertible?" : "¿Invertible?"} value={Tinv ? (en ? 'yes' : 'sí') : 'no'} emphasis />
          <Readout label={en ? "Preserves lengths?" : "¿Conserva longitudes?"} value={isometry ? (en ? 'yes' : 'sí') : 'no'} />
          <Callout tone={stuck ? 'warn' : 'info'}>
            <RichText
              text={
                !Tinv && kind === 'scale'
                  ? mode === 'inv'
                    ? (en ? 'With $a = 0$ each horizontal line maps entirely to a point on the $y$ axis: the result does not reveal its origin, and there is no inverse.' : 'Con $a = 0$ cada recta horizontal cae entera en un punto del eje $y$: viendo el resultado no se sabe de dónde venía, y no hay inversa.')
                    : mode === 'T'
                      ? (en ? 'With $a = 0$ the whole plane maps to the $y$ axis: each horizontal line maps to one point.' : 'Con $a = 0$ todo el plano cae sobre el eje $y$: cada recta horizontal va a un único punto.')
                      : (en ? ({
rotation: { T: 'Rotates the whole plane by $\\theta$: lengths, angles and orientation are preserved.', T2: 'Rotating twice adds angles: $\\mat{R}_\\theta^2 = \\mat{R}_{2\\theta}$.', inv: 'Undo by rotating backward: $\\mat{R}_\\theta\\inv = \\mat{R}_{-\\theta} = \\mat{R}_\\theta\\T$.' },
shear: { T: 'Slides each horizontal line in proportion to height: area is preserved, angles are not.', T2: 'Two shears of parameter $k$ form a shear of parameter $2k$.', inv: 'Undo with a shear of parameter $-k$.' },
shearV: { T: 'Slides each vertical line in proportion to its horizontal coordinate: area is preserved, angles are not.', T2: 'Two shears of parameter $k$ form a shear of parameter $2k$.', inv: 'Undo with a shear of parameter $-k$.' },
scale: { T: 'Stretches or shrinks only horizontally; $a < 0$ also reflects.', T2: 'Applying twice scales by $a^2$.', inv: 'Undo by scaling by $1/a$, which exists only if $a \\neq 0$.' },
uniform: { T: 'Multiplies everything by $c$: this is $c\\,\\mat{I}$, which commutes with any matrix.', T2: 'Applying twice scales by $c^2$.', inv: 'Undo with $\\tfrac{1}{c}\\mat{I}$, which exists only if $c \\neq 0$.' },
reflection: { T: 'Reflects across the line at angle $\\varphi$: lengths are preserved but orientation reverses (the F is mirrored).', T2: 'Reflecting twice returns every point: $\\mat{H}^2 = \\mat{I}$.', inv: 'It is its own inverse: $\\mat{H}\\inv = \\mat{H}$.' },
projection: { T: 'Flattens the plane onto the line at angle $\\varphi$: every dashed perpendicular line maps entirely to its filled point.', T2: 'Projecting an already projected point changes nothing: $\\mat{P}^2 = \\mat{P}$ (idempotent).', inv: 'There is no way back: each dashed line maps to one point, so the result does not reveal which point it came from. $\\mat{P}$ has no inverse.' },
})[kind][mode] : PROPS[kind][mode])
                  : !Tinv && kind === 'uniform'
                    ? mode === 'inv'
                      ? (en ? 'With $c = 0$ the whole plane maps to the origin and there is no inverse.' : 'Con $c = 0$ todo el plano va al origen y no hay inversa.')
                      : (en ? 'With $c = 0$ the whole plane maps to the origin: this is the zero map.' : 'Con $c = 0$ todo el plano va al origen: es la aplicación nula.')
                    : (en ? ({
rotation: { T: 'Rotates the whole plane by $\\theta$: lengths, angles and orientation are preserved.', T2: 'Rotating twice adds angles: $\\mat{R}_\\theta^2 = \\mat{R}_{2\\theta}$.', inv: 'Undo by rotating backward: $\\mat{R}_\\theta\\inv = \\mat{R}_{-\\theta} = \\mat{R}_\\theta\\T$.' },
shear: { T: 'Slides each horizontal line in proportion to height: area is preserved, angles are not.', T2: 'Two shears of parameter $k$ form a shear of parameter $2k$.', inv: 'Undo with a shear of parameter $-k$.' },
shearV: { T: 'Slides each vertical line in proportion to its horizontal coordinate: area is preserved, angles are not.', T2: 'Two shears of parameter $k$ form a shear of parameter $2k$.', inv: 'Undo with a shear of parameter $-k$.' },
scale: { T: 'Stretches or shrinks only horizontally; $a < 0$ also reflects.', T2: 'Applying twice scales by $a^2$.', inv: 'Undo by scaling by $1/a$, which exists only if $a \\neq 0$.' },
uniform: { T: 'Multiplies everything by $c$: this is $c\\,\\mat{I}$, which commutes with any matrix.', T2: 'Applying twice scales by $c^2$.', inv: 'Undo with $\\tfrac{1}{c}\\mat{I}$, which exists only if $c \\neq 0$.' },
reflection: { T: 'Reflects across the line at angle $\\varphi$: lengths are preserved but orientation reverses (the F is mirrored).', T2: 'Reflecting twice returns every point: $\\mat{H}^2 = \\mat{I}$.', inv: 'It is its own inverse: $\\mat{H}\\inv = \\mat{H}$.' },
projection: { T: 'Flattens the plane onto the line at angle $\\varphi$: every dashed perpendicular line maps entirely to its filled point.', T2: 'Projecting an already projected point changes nothing: $\\mat{P}^2 = \\mat{P}$ (idempotent).', inv: 'There is no way back: each dashed line maps to one point, so the result does not reveal which point it came from. $\\mat{P}$ has no inverse.' },
})[kind][mode] : PROPS[kind][mode])
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.4rem' }}>
        <Legend items={legend} />
      </div>
      <Plot x={narrow ? [-2.5, 2.5] : [-3.4, 3.4]} y={narrow ? [-2.4, 2.5] : [-2.6, 2.9]} xStep={1} yStep={1} ariaLabel={en ? "Gallery of plane transformations applied to a letter F" : "Galería de transformaciones del plano aplicadas a una letra F"}>
        <LinearGrid matrix={M} color="var(--viz-1)" opacity={theme === 'dark' ? 0.42 : 0.24} />
        {hasLine && <InfiniteLine point={[0, 0]} direction={lineDir} color="var(--ink-2)" width={1.5} dashed />}
        {showFibers &&
          fiberQ.map((q, i) => (
            <g key={i}>
              <InfiniteLine point={q} direction={fiberDirs!.kDir} color="var(--viz-5)" width={stuck ? 2 : 1.25} dashed opacity={stuck ? 1 : 0.7} />
              {[-1, 1].map((s) => (
                <PointMark key={s} at={[q[0] + s * fiberDirs!.kDir[0], q[1] + s * fiberDirs!.kDir[1]]} r={3} color="var(--viz-5)" hollow />
              ))}
            </g>
          ))}
        <Curve points={applyPts(M, CIRCLE)} color="var(--ink-2)" width={1.25} />
        <Polygon points={F_SHAPE} fill="none" fillOpacity={0} stroke="var(--ink-3)" width={1.1} />
        {mode === 'T2' && <Curve points={[...once, once[0]]} color="var(--viz-7)" width={1.5} dashed opacity={0.9} />}
        <Polygon points={applyPts(M, F_SHAPE)} fill="var(--viz-7)" fillOpacity={0.22} stroke="var(--viz-7)" width={1.75} />
        {showFibers && fiberQ.map((q, i) => <PointMark key={`q${i}`} at={q} r={4} color="var(--viz-5)" />)}
        {showFibers && stuck && <Label at={fiberQ[1]} text={en ? "which did it come from?" : "¿de cuál vino?"} offset={askOffset} size={12} color="var(--viz-5)" />}
        <Arrow to={c1} color={ROLE.e1} width={2.5} label={Math.hypot(...c1) > 0.05 ? colLabel(1) : undefined} labelOffset={off1} />
        <Arrow to={c2} color={ROLE.e2} width={2.5} label={Math.hypot(...c2) > 0.05 ? colLabel(2) : undefined} labelOffset={off2} />
      </Plot>
    </Widget>
  );
}
