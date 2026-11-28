import { useState } from 'react';
import {
  Widget,
  Plot,
  TransformedGrid,
  DraggableVector,
  Polygon,
  Parametric,
  MatrixInput,
  Readout,
  LiveTex,
  Toggle,
  Segmented,
  Callout,
  ROLE,
  det2,
  matVec2,
  lerpMat2,
  identity2,
  texMatrix,
  fmt,
  useTween,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';

const PRESETS: Record<string, Mat2> = {
  identidad: [
    [1, 0],
    [0, 1],
  ],
  cizalla: [
    [1, 1],
    [0, 1],
  ],
  rotación: [
    [0.71, -0.71],
    [0.71, 0.71],
  ],
  singular: [
    [1, 2],
    [0.5, 1],
  ],
};

/**
 * Una matriz 2x2 como transformación del plano: sus columnas son las imágenes de e1 y e2.
 * El usuario arrastra las columnas o edita la matriz y ve la cuadrícula deformada, el área (determinante)
 * y el cambio de orientación.
 */
export default function LinearMapDemo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [m, setM] = useState<Mat2>([
    [2, 1],
    [0.5, 1.5],
  ]);
  const [showCircle, setShowCircle] = useState(true);
  const [animate, setAnimate] = useState<'final' | 'identidad'>('final');
  const t = useTween(animate === 'final' ? 1 : 0, 700);
  const shown = lerpMat2(identity2(), m, t);
  const c1: Vec2 = [shown[0][0], shown[1][0]];
  const c2: Vec2 = [shown[0][1], shown[1][1]];
  const d = det2(m);
  const setCol = (j: 0 | 1, v: Vec2) => {
    const next: Mat2 = [
      [...m[0]] as [number, number],
      [...m[1]] as [number, number],
    ];
    next[0][j] = Math.round(v[0] * 10) / 10;
    next[1][j] = Math.round(v[1] * 10) / 10;
    setM(next);
  };
  const square: Vec2[] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].map((p) => matVec2(shown, p as Vec2));

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the vector tips or edit the matrix (you can also drag the numbers)." : "Arrastra las puntas de los vectores o edita la matriz (también puedes arrastrar los números)."}
      onReset={() => setM([
        [2, 1],
        [0.5, 1.5],
      ])}
      controls={
        <>
          <MatrixInput value={m} onChange={(v) => setM(v as Mat2)} columnColors={[ROLE.e1, ROLE.e2]} name="A" />
          <Segmented
            label={en ? "Show" : "Mostrar"}
            value={animate}
            onChange={setAnimate}
            options={[
              { value: 'identidad', label: en ? 'Before' : 'Antes' },
              { value: 'final', label: en ? 'After' : 'Después' },
            ]}
          />
          <Toggle label={en ? "Unit circle" : "Círculo unidad"} checked={showCircle} onChange={setShowCircle} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {Object.entries(PRESETS).map(([k, v]) => (
              <button key={k} type="button" onClick={() => setM(v)} style={{ fontSize: 12, padding: '2px 8px', borderRadius: 6, border: '1px solid var(--line-strong)', background: 'var(--viz-surface)' }}>
                {en ? ({ identidad: 'identity', cizalla: 'shear', rotación: 'rotation', singular: 'singular' } as Record<string, string>)[k] : k}
              </button>
            ))}
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{A} = ${texMatrix(m, 1)}`} />
          <Readout label={en ? "$\\det \\mat{A}$ (signed area)" : "$\\det \\mat{A}$ (área con signo)"} value={fmt(d, 2)} emphasis />
          {Math.abs(d) < 1e-9 ? (
            <Callout tone="warn">{en ? 'Singular matrix: the plane is flattened onto a line.' : 'Matriz singular: el plano se aplasta sobre una recta.'}</Callout>
          ) : d < 0 ? (
            <Callout tone="info">{en ? 'Negative determinant: the orientation is reversed.' : 'Determinante negativo: la orientación se invierte.'}</Callout>
          ) : null}
        </>
      }
    >
      <Plot x={[-4, 4]} y={[-3, 3]} ariaLabel={en ? "Plane transformed by matrix A" : "Plano transformado por la matriz A"}>
        <TransformedGrid matrix={shown} color="var(--viz-1)" opacity={0.28} />
        <Polygon points={square} fill={d >= 0 ? 'var(--viz-4)' : 'var(--viz-8)'} fillOpacity={0.22} width={1.5} />
        {showCircle && <Parametric f={(s) => matVec2(shown, [Math.cos(s), Math.sin(s)])} color="var(--viz-7)" width={2} />}
        <DraggableVector value={c1} onChange={(v) => setCol(0, v)} color={ROLE.e1} label="\mat{A}\vb{e}_1" snap={0.1} name={en ? "first column" : "primera columna"} />
        <DraggableVector value={c2} onChange={(v) => setCol(1, v)} color={ROLE.e2} label="\mat{A}\vb{e}_2" snap={0.1} name={en ? "second column" : "segunda columna"} />
      </Plot>
    </Widget>
  );
}
