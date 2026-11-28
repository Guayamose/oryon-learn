import { useMemo, useState, type ReactNode } from 'react';
import {
  Widget,
  MatrixInput,
  Segmented,
  Button,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  ControlGroup,
  useThemeTokens,
  fmt,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D } from '@/widgets/kit/Scene3D';
import { TipHandle, WheelZoomWithModifier, OrbitTarget, SubspaceShape, RightAngle, Seg, Dot } from './parts3d';
import { fourSubspaces3, projectOnto, matVec3, add3, sub3, scale3, norm3, dot3, texCol, SUB, SUB_IDX, useElementWidth, type Mat } from './lib';

/*
  El gran cuadro de los cuatro subespacios para una matriz 3×3 editable.
  Pregunta: ¿qué parte de x decide Ax? Dos escenas: a la izquierda el dominio, con el espacio fila col(Aᵀ) y el
  núcleo null(A), perpendiculares; a la derecha el codominio, con el espacio columna col(A) y el núcleo izquierdo
  null(Aᵀ). Al arrastrar x se dibuja x = x_r + x_n y se ve que Ax = A x_r: la parte núcleo no llega a la salida.
*/

const PRESETS: { name: string; A: Mat }[] = [
  {
    name: 'Rango 2',
    A: [
      [1, 0, 1],
      [2, 1, 0],
      [0, -1, 2],
    ],
  },
  {
    name: 'Rango 1',
    A: [
      [1, -1, -1],
      [2, -2, -2],
      [-1, 1, 1],
    ],
  },
  {
    name: 'Invertible',
    A: [
      [1, 1, 0],
      [0, 1, 1],
      [1, 0, 1],
    ],
  },
  {
    name: 'Nula',
    A: [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
  },
];
// x inicial: partes fila y núcleo bien visibles desde la cámara, Ax dentro de la escena y etiquetas sin
// solaparse con las de los ejes
const X0: Vec3 = [-1.6, 0.8, 1.4];
const CAM: Vec3 = [5.3, -6.25, 4.2];
const TARGET: Vec3 = [0, 0, 0];
const LIMIT = 2.6; // límite de las coordenadas de x

type Mode = 'libre' | 'fijaR' | 'fijaN';

/** Posición de la etiqueta: un poco más allá de la punta del vector. */
const tipLabel = (v: Vec3, extra = 0.34): Vec3 => {
  const n = norm3(v);
  return n > 1e-6 ? add3(v, scale3(v, extra / n)) : v;
};

function SceneHead({ title, items }: { title: string; items: { label: string; color: string; kind: 'area' | 'line' | 'arrow' }[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '2px 4px 6px' }}>
      <div style={{ fontWeight: 650, color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>
        <RichText text={title} />
      </div>
      <Legend items={items} />
    </div>
  );
}

export default function FourSubspaces3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const [A, setA] = useState<Mat>(PRESETS[0].A);
  const [x, setX] = useState<Vec3>(X0);
  const [mode, setMode] = useState<Mode>('libre');
  const [wrapRef, wrapW] = useElementWidth<HTMLDivElement>(900);
  const narrow = wrapW < 620;

  const S = useMemo(() => fourSubspaces3(A), [A]);
  const xr = projectOnto(x, S.row);
  const xn = sub3(x, xr);
  const Ax = matVec3(A, x);
  const Axr = matVec3(A, xr);
  const Axn = matVec3(A, xn);
  const r = S.r;

  const c = {
    row: t.viz[SUB_IDX.row],
    null: t.viz[SUB_IDX.null],
    col: t.viz[SUB_IDX.col],
    left: t.viz[SUB_IDX.leftNull],
    res: t.viz[SUB_IDX.result],
  };

  // restricciones del arrastre: mover solo la parte núcleo (x_r fija) o solo la parte fila (x_n fija)
  const constrain =
    mode === 'fijaR'
      ? (p: Vec3) => add3(xr, projectOnto(p, S.null))
      : mode === 'fijaN'
        ? (p: Vec3) => add3(projectOnto(p, S.row), xn)
        : undefined;

  const reset = () => {
    setA(PRESETS[0].A);
    setX(X0);
    setMode('libre');
  };

  const showXr = norm3(xr) > 0.04;
  const showXn = norm3(xn) > 0.04;

  let status: ReactNode = null;
  if (r === 3)
    status = (
      <Callout tone="info">
        <RichText text={en ? "$\\mat{A}$ is invertible: $\\nullsp(\\mat{A}) = \\{\\vb{0}\\}$, so $\\vb{x}_n = \\vb{0}$ and the output determines the input." : "$\\mat{A}$ es invertible: $\\nullsp(\\mat{A}) = \\{\\vb{0}\\}$, así que $\\vb{x}_n = \\vb{0}$ y la salida determina la entrada."} />
      </Callout>
    );
  else if (r === 0)
    status = (
      <Callout tone="info">
        <RichText text={en ? "The zero matrix: all of $\\R^3$ is null space and the only possible output is $\\vb{0}$." : "La matriz nula: todo $\\R^3$ es núcleo y la única salida posible es $\\vb{0}$."} />
      </Callout>
    );
  else if (mode === 'fijaR')
    status = (
      <Callout tone="good">
        <RichText text={en ? "Only $\\vb{x}_n$ changes: drag $\\vb{x}$ and check that $\\mat{A}\\vb{x}$ does not move." : "Solo cambia $\\vb{x}_n$: arrastra $\\vb{x}$ y comprueba que $\\mat{A}\\vb{x}$ no se mueve."} />
      </Callout>
    );
  else if (mode === 'fijaN')
    status = (
      <Callout tone="info">
        <RichText text={en ? "Only $\\vb{x}_r$ changes: every distinct position of $\\vb{x}_r$ gives a distinct output." : "Solo cambia $\\vb{x}_r$: cada posición distinta de $\\vb{x}_r$ da una salida distinta."} />
      </Callout>
    );

  const sceneH = narrow ? 300 : 340;
  const scene = (children: ReactNode, label: string) => (
    <Scene3D height={sceneH} extent={3} camera={CAM} ariaLabel={label}>
      <WheelZoomWithModifier />
      <OrbitTarget target={TARGET} />
      {children}
    </Scene3D>
  );

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Drag the tip of $\\vb{x}$ in the left scene; rotate each scene by dragging the background. Edit $\\mat{A}$ or choose an example." : "Arrastra la punta de $\\vb{x}$ en la escena de la izquierda; gira cada escena arrastrando el fondo. Edita $\\mat{A}$ o elige un ejemplo."}
      onReset={reset}
      controls={
        <>
          <ControlGroup title={en ? "Matrix $\\mat{A}$" : "Matriz $\\mat{A}$"}>
            <MatrixInput value={A} onChange={(m) => setA(m)} step={0.5} min={-5} max={5} name="A" />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {PRESETS.map((p) => (
                <Button key={en ? ({ 'Rango 2': 'Rank 2', 'Rango 1': 'Rank 1', 'Invertible': 'Invertible', 'Nula': 'Zero' } as Record<string, string>)[p.name] : p.name} onClick={() => setA(p.A)}>
                  {p.name}
                </Button>
              ))}
            </div>
          </ControlGroup>
          <Segmented
            label={en ? "When dragging $\\vb{x}$" : "Al arrastrar $\\vb{x}$"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'libre', label: (en ? 'Free' : 'Libre') },
              { value: 'fijaR', label: (en ? 'Fix $\\vb{x}_r$' : 'Fija $\\vb{x}_r$') },
              { value: 'fijaN', label: (en ? 'Fix $\\vb{x}_n$' : 'Fija $\\vb{x}_n$') },
            ]}
          />
        </>
      }
      readouts={
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: '12.5rem' }}>
            <Readout label={en ? "Rank $r$" : "Rango $r$"} value={String(r)} emphasis />
            <Readout label="$\dim\col(\mat{A}\T) = r$" value={String(r)} color={SUB.row} />
            <Readout label="$\dim\nullsp(\mat{A}) = 3 - r$" value={String(3 - r)} color={SUB.null} />
            <Readout label="$\dim\col(\mat{A}) = r$" value={String(r)} color={SUB.col} />
            <Readout label="$\dim\nullsp(\mat{A}\T) = 3 - r$" value={String(3 - r)} color={SUB.leftNull} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: '1 1 18rem' }}>
            <LiveTex tex={`\\mat{A}\\vb{x} = \\underbrace{${texCol(Axr)}}_{\\mat{A}\\vb{x}_r} + \\underbrace{${texCol(Axn)}}_{\\mat{A}\\vb{x}_n} = ${texCol(Ax)}`} />
            <Readout label={en ? "$\\vb{x}_r\\T\\vb{x}_n$ (perpendicular)" : "$\\vb{x}_r\\T\\vb{x}_n$ (perpendiculares)"} value={fmt(dot3(xr, xn), 2)} />
            {status}
          </div>
        </>
      }
    >
      <div
        ref={wrapRef}
        style={{
          display: 'grid',
          gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) auto minmax(0, 1fr)',
          alignItems: 'stretch',
          gap: narrow ? 10 : 4,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <SceneHead
            title={en ? "Input: $\\R^3 = \\col(\\mat{A}\\T) \\oplus \\nullsp(\\mat{A})$" : "Entrada: $\\R^3 = \\col(\\mat{A}\\T) \\oplus \\nullsp(\\mat{A})$"}
            items={[
              { label: (en ? 'row space $\\col(\\mat{A}\\T)$' : 'espacio fila $\\col(\\mat{A}\\T)$'), color: SUB.row, kind: 'area' },
              { label: (en ? 'null space $\\nullsp(\\mat{A})$' : 'núcleo $\\nullsp(\\mat{A})$'), color: SUB.null, kind: 'area' },
              { label: '$\\vb{x}$', color: 'var(--ink)', kind: 'arrow' },
            ]}
          />
          {scene(
            <>
              <SubspaceShape basis={S.row} color={c.row} size={2.6} />
              <SubspaceShape basis={S.null} color={c.null} size={2.6} />
              {showXr && <Arrow3D to={xr} color={c.row} width={0.04} />}
              {showXr && showXn && <Arrow3D from={xr} to={x} color={c.null} width={0.04} />}
              {showXr && showXn && (
                <>
                  <Seg from={[0, 0, 0]} to={xn} color={c.null} dashed width={1.3} opacity={0.8} />
                  <Seg from={xn} to={x} color={c.row} dashed width={1.3} opacity={0.8} />
                  <RightAngle corner={xr} d1={scale3(xr, -1)} d2={xn} color={t.ink2} size={Math.min(0.24, 0.3 * Math.min(norm3(xr), norm3(xn)))} />
                </>
              )}
              {!showXr && showXn && <Arrow3D to={xn} color={c.null} width={0.04} />}
              <Arrow3D to={x} color={t.ink} width={0.05} />
              <TipHandle pos={x} color={t.ink} onChange={setX} constrain={constrain} limit={LIMIT} />
              <Label3D at={tipLabel(x, 0.42)} tex="\vb{x}" />
              {showXr && showXn && <Label3D at={tipLabel(xr, 0.3)} tex="\vb{x}_r" />}
              {showXr && showXn && <Label3D at={add3(add3(xr, scale3(xn, 0.5)), scale3(xr, 0.28 / Math.max(norm3(xr), 1e-6)))} tex="\vb{x}_n" />}
            </>,
            (en ? 'Domain: row space, null space and the decomposition of x' : 'Dominio: espacio fila, núcleo y la descomposición de x'),
          )}
        </div>
        {!narrow && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, color: 'var(--ink-3)', padding: '0 2px' }}>
            <RichText text="$\mat{A}$" />
            <svg width="28" height="14" viewBox="0 0 28 14" aria-hidden="true">
              <path d="M1 7 H24 M18 2 L25 7 L18 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          <SceneHead
            title={en ? "Output: $\\R^3 = \\col(\\mat{A}) \\oplus \\nullsp(\\mat{A}\\T)$" : "Salida: $\\R^3 = \\col(\\mat{A}) \\oplus \\nullsp(\\mat{A}\\T)$"}
            items={[
              { label: (en ? 'column space $\\col(\\mat{A})$' : 'espacio columna $\\col(\\mat{A})$'), color: SUB.col, kind: 'area' },
              { label: (en ? 'left null space $\\nullsp(\\mat{A}\\T)$' : 'núcleo izquierdo $\\nullsp(\\mat{A}\\T)$'), color: SUB.leftNull, kind: 'area' },
              { label: '$\\mat{A}\\vb{x}$', color: SUB.result, kind: 'arrow' },
            ]}
          />
          {scene(
            <>
              <SubspaceShape basis={S.col} color={c.col} size={2.6} />
              <SubspaceShape basis={S.leftNull} color={c.left} size={2.6} />
              {norm3(Ax) > 0.04 ? <Arrow3D to={Ax} color={c.res} width={0.05} /> : <Dot at={[0, 0, 0]} color={c.res} r={0.09} />}
              {norm3(Ax) > 0.04 && <Label3D at={tipLabel(Ax, 0.42)} tex="\mat{A}\vb{x}" />}
            </>,
            (en ? 'Codomain: column space, left null space and the image Ax' : 'Codominio: espacio columna, núcleo izquierdo y la imagen Ax'),
          )}
        </div>
      </div>
    </Widget>
  );
}
