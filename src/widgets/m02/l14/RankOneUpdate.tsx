import { useState } from 'react';
import { Widget, Plot, DraggableVector, Draggable, Arrow, Segment, InfiniteLine, Polygon, TransformedGrid, Readout, Legend, LiveTex, Callout, RichText, Button, matVec2, det2, fmt, type Mat2, type Vec2 } from '@/widgets/kit';

/*
  Una actualización de rango uno, vista: M = I + u vᵀ.
  Pregunta: ¿qué hace geométricamente sumar u vᵀ a la identidad, y de dónde salen la fórmula de
  Sherman-Morrison y el lema del determinante? M x = x + (vᵀx) u: cada punto se desliza en la dirección
  de u tanto como mida vᵀx. La recta vᵀx = 0 queda fija, u se estira por 1 + vᵀu, y por eso
  det M = 1 + vᵀu y M⁻¹ = I − u vᵀ/(1 + vᵀu): deshacer el deslizamiento.
*/

const C = {
  u: 'var(--viz-1)',
  v: 'var(--viz-8)',
  x: 'var(--viz-2)',
  Mx: 'var(--viz-5)',
  sq: 'var(--viz-3)',
};

const U0: Vec2 = [1.2, 0.4];
const V0: Vec2 = [0.5, 0.8];
const X0: Vec2 = [-0.6, 1.6];

/**
 * I + u vᵀ como deslizamiento a lo largo de u controlado por vᵀx: recta fija, autovalor 1 + vᵀu,
 * determinante e inversa de Sherman-Morrison en vivo.
 */
export default function RankOneUpdate({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [u, setU] = useState<Vec2>(U0);
  const [v, setV] = useState<Vec2>(V0);
  const [x, setX] = useState<Vec2>(X0);

  const M: Mat2 = [
    [1 + u[0] * v[0], u[0] * v[1]],
    [u[1] * v[0], 1 + u[1] * v[1]],
  ];
  const vu = v[0] * u[0] + v[1] * u[1];
  const vx = v[0] * x[0] + v[1] * x[1];
  const Mx = matVec2(M, x);
  const d = 1 + vu;
  const singular = Math.abs(d) < 0.04;
  const sq: Vec2[] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].map((p) => matVec2(M, p as Vec2));
  const Mu: Vec2 = [u[0] * d, u[1] * d];

  const inv = singular
    ? null
    : [
        [1 - (u[0] * v[0]) / d, -(u[0] * v[1]) / d],
        [-(u[1] * v[0]) / d, 1 - (u[1] * v[1]) / d],
      ];
  const t = (z: number) => fmt(z, 2).replace('−', '-');
  const invTex = inv
    ? `\\mat{M}^{-1} = \\begin{bmatrix} ${t(inv[0][0])} & ${t(inv[0][1])} \\\\ ${t(inv[1][0])} & ${t(inv[1][1])} \\end{bmatrix}`
    : (en ? '\\mat{M}^{-1}\\ \\text{does not exist}' : '\\mat{M}^{-1}\\ \\text{no existe}');

  const reset = () => {
    setU(U0);
    setV(V0);
    setX(X0);
  };
  // lleva vᵀu a −1 conservando la dirección de v (para ver el colapso)
  const collapse = () => {
    const uu = u[0] * u[0] + u[1] * u[1];
    if (uu < 1e-6) return;
    setV([(-1 * u[0]) / uu, (-1 * u[1]) / uu]);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag $\\vb{u}$ (blue), $\\vb{v}$ (red) and the point $\\vb{x}$ (orange)." : "Arrastra $\\vb{u}$ (azul), $\\vb{v}$ (rojo) y el punto $\\vb{x}$ (naranja)."}
      controls={
        <>
          <Button onClick={collapse}>
            <RichText text={en ? "Set $\\vb{v}\\T\\vb{u}$ to $-1$" : "Llevar $\\vb{v}\\T\\vb{u}$ a $-1$"} />
          </Button>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', lineHeight: 1.45 }}>
            <RichText text={en ? "$\\mat{M} = \\mat{I} + \\vb{u}\\vb{v}\\T$ and $\\mat{M}\\vb{x} = \\vb{x} + (\\vb{v}\\T\\vb{x})\\,\\vb{u}$." : "$\\mat{M} = \\mat{I} + \\vb{u}\\vb{v}\\T$ y $\\mat{M}\\vb{x} = \\vb{x} + (\\vb{v}\\T\\vb{x})\\,\\vb{u}$."} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\vb{v}\\T\\vb{x}$: how far $\\vb{x}$ slides" : "$\\vb{v}\\T\\vb{x}$: cuánto se desliza $\\vb{x}$"} value={fmt(vx, 2)} color={C.x} />
          <Readout label="$\vb{v}\T\vb{u}$" value={fmt(vu, 3)} />
          <Readout label={en ? "Eigenvalues of $\\mat{M}$" : "Autovalores de $\\mat{M}$"} value={`1 ${en ? "and" : "y"} ${fmt(d, 3)}`} />
          <Readout label="$1 + \vb{v}\T\vb{u}$" value={fmt(d, 3)} emphasis />
          <Readout label={en ? "$\\det \\mat{M}$ (calculated)" : "$\\det \\mat{M}$ (calculado)"} value={fmt(det2(M), 3)} />
          <LiveTex tex={invTex} caption="Sherman-Morrison: $\mat{I} - \vb{u}\vb{v}\T/(1 + \vb{v}\T\vb{u})$" />
        </>
      }
    >
      <Plot x={[-3.2, 3.2]} y={[-2.6, 2.6]} ticks>
        <TransformedGrid matrix={M} step={0.5} extent={8} color="var(--ink-3)" opacity={0.28} highlightAxes={false} />
        <Polygon points={[[0, 0], [1, 0], [1, 1], [0, 1]]} fill="none" fillOpacity={0} stroke="var(--ink-3)" width={1.2} />
        <Polygon points={sq} fill={C.sq} fillOpacity={0.18} stroke={C.sq} width={1.6} />
        <InfiniteLine point={[0, 0]} direction={[-v[1], v[0]]} color="var(--ink-2)" width={1.6} dashed />
        <InfiniteLine point={[0, 0]} direction={u} color={C.u} width={1} opacity={0.35} />
        <Arrow to={Mu} color={C.u} width={1.6} opacity={0.5} />
        <Segment from={x} to={Mx} color={C.Mx} width={2} dashed />
        <Arrow to={Mx} color={C.Mx} width={2.4} label="\mat{M}\vb{x}" labelOffset={[8, -14]} />
        <DraggableVector value={v} onChange={setV} color={C.v} label="\vb{v}" name="vector v" />
        <DraggableVector value={u} onChange={setU} color={C.u} label="\vb{u}" name="vector u" />
        <Draggable value={x} onChange={setX} color={C.x} label="\vb{x}" name={en ? "point x" : "punto x"} />
      </Plot>
      <div style={{ padding: '6px 4px 2px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <Legend
          items={[
            { label: (en ? 'fixed line ' : 'recta fija ') + '$\\vb{v}\\T\\vb{x} = 0$', color: 'var(--ink-2)', kind: 'dash' },
            { label: '$\\mat{M}\\vb{u} = (1 + \\vb{v}\\T\\vb{u})\\,\\vb{u}$', color: C.u, kind: 'arrow' },
            { label: (en ? 'displacement ' : 'desplazamiento ') + '$(\\vb{v}\\T\\vb{x})\\,\\vb{u}$', color: C.Mx, kind: 'dash' },
            { label: (en ? 'transformed unit square: area ' : 'cuadrado unidad transformado: área ') + '$\\abs{\\det\\mat{M}}$', color: C.sq, kind: 'area' },
          ]}
        />
        {singular && (
          <Callout tone="warn">
            <RichText text={en ? "$1 + \\vb{v}\\T\\vb{u} \\approx 0$: the slide sends $\\vb{u}$ back to the origin, $\\mat{M}\\vb{u} = \\vb{0}$, and the plane collapses onto the fixed line. $\\mat{M}$ is singular and Sherman-Morrison divides by zero." : "$1 + \\vb{v}\\T\\vb{u} \\approx 0$: el deslizamiento devuelve $\\vb{u}$ al origen, $\\mat{M}\\vb{u} = \\vb{0}$ y el plano se aplasta sobre la recta fija. $\\mat{M}$ es singular y Sherman-Morrison divide por cero."} />
          </Callout>
        )}
      </div>
    </Widget>
  );
}
