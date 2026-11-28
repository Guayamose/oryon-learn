import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  InfiniteLine,
  Segment,
  Curve,
  Polygon,
  Label,
  Slider,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  ControlGroup,
  Button,
  eig2,
  svd2,
  fmt,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { useMounted, useElementWidth, eigSym2, tx, deg, circlePts } from './lib';

/*
  ¿Qué tiene de especial la simetría?
  A = S + K con S = [[a, s], [s, d]] simétrica y K = [[0, k], [−k, 0]] antisimétrica. El lector ve la imagen del
  círculo unidad (una elipse), las rectas de autovectores y los ejes de la elipse. Con k = 0 los autovectores son
  perpendiculares y coinciden con los ejes de la elipse; al subir |k| se inclinan uno hacia otro, se funden (matriz
  defectiva) y desaparecen (autovalores complejos). Un vector x en el círculo permite comprobar que Ax ∥ x solo
  en las rectas propias.
*/

const DEF = { a: 2, d: 1, s: 0.6, k: 0 };

/**
 * Interactivo de m02-l12: la parte simétrica frente a la antisimétrica de una 2x2. Los autovectores de una simétrica
 * son perpendiculares y son los ejes de la elipse imagen; una pizca de antisimetría rompe las dos cosas.
 */
export default function SimetriaOrtogonal({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState(DEF.a);
  const [d, setD] = useState(DEF.d);
  const [s, setS] = useState(DEF.s);
  const [k, setK] = useState(DEF.k);
  const [t, setT] = useState(1.4); // x a medio camino entre las rectas propias, con Ax lejos de la etiqueta de λ₁
  const [ref, w] = useElementWidth<HTMLDivElement>(560);
  const narrow = w < 470;

  const A: Mat2 = [
    [a, s + k],
    [s - k, d],
  ];
  const ev = eig2(A);
  const sv = svd2(A);
  const x: Vec2 = [Math.cos(t), Math.sin(t)];
  const Ax: Vec2 = [A[0][0] * x[0] + A[0][1] * x[1], A[1][0] * x[0] + A[1][1] * x[1]];
  const nAx = Math.hypot(Ax[0], Ax[1]);
  const cross = x[0] * Ax[1] - x[1] * Ax[0];
  const angXAx = nAx < 1e-9 ? 0 : Math.acos(Math.max(-1, Math.min(1, (x[0] * Ax[0] + x[1] * Ax[1]) / nAx)));

  const image = useMemo(() => circlePts(1, 180).map(([u, v]) => [a * u + (s + k) * v, (s - k) * u + d * v] as Vec2), [a, d, s, k]);
  const circle = useMemo(() => circlePts(1, 180), []);

  const disc = (a - d) * (a - d) + 4 * (s + k) * (s - k);
  const real = ev.real;
  // con k = 0 se usan las fórmulas de las simétricas: siguen dando una base ortonormal con un autovalor doble
  // (eig2 devolvería dos veces el mismo vector y un κ(V) infinito)
  const symEig = k === 0 ? eigSym2(a, s, d) : null;
  const v1 = symEig ? symEig.q1 : ev.vectors?.[0];
  const v2 = symEig ? symEig.q2 : ev.vectors?.[1];
  const cosAng = v1 && v2 ? Math.abs(v1[0] * v2[0] + v1[1] * v2[1]) : 1;
  const angEig = Math.acos(Math.min(1, cosAng));
  const kappaV = cosAng >= 1 - 1e-12 ? Infinity : Math.sqrt((1 + cosAng) / (1 - cosAng));
  const defective = real && Math.abs(disc) < 0.02 && Math.abs(k) > 1e-9;
  // ¿coinciden autovectores y ejes de la elipse? ángulo máximo entre cada autovector y el eje más cercano
  // con k = 0 los ejes son los autovectores, con semiejes |λᵢ| (también cuando |λ₁| = |λ₂| y la SVD no los fija)
  const axes: Vec2[] = symEig
    ? [symEig.q1, symEig.q2]
    : [
        [sv.U[0][0], sv.U[1][0]],
        [sv.U[0][1], sv.U[1][1]],
      ];
  const semiaxes: [number, number] = symEig ? [Math.abs(symEig.l1), Math.abs(symEig.l2)] : [sv.s[0], sv.s[1]];
  const misalign =
    v1 && v2
      ? Math.max(
          ...[v1, v2].map((v) => Math.min(...axes.map((u) => Math.acos(Math.min(1, Math.abs(u[0] * v[0] + u[1] * v[1])))))),
        )
      : NaN;

  const reset = () => {
    setA(DEF.a);
    setD(DEF.d);
    setS(DEF.s);
    setK(DEF.k);
    setT(1.4);
  };

  // etiquetas de las rectas propias, en el borde visible
  const R = narrow ? 2.2 : 2.45;
  const lab = (v: Vec2): Vec2 => [v[0] * R * (v[0] >= 0 ? 1 : -1), v[1] * R * (v[0] >= 0 ? 1 : -1)];

  return (
    <Widget
      locale={locale}
      hint={en ? "Move $k$, the antisymmetric part. Drag $\\vb{x}$ around the circle and find directions where $\\mat{A}\\vb{x}$ is parallel to $\\vb{x}$." : "Mueve $k$, la parte antisimétrica. Arrastra $\\vb{x}$ por el círculo y busca las direcciones en las que $\\mat{A}\\vb{x}$ es paralelo a $\\vb{x}$."}
      onReset={reset}
      controls={
        <>
          <ControlGroup title={en ? "Symmetric part" : "Parte simétrica"}>
            <Slider label="$a$" value={a} min={-2} max={2.5} step={0.05} onChange={setA} />
            <Slider label="$d$" value={d} min={-2} max={2.5} step={0.05} onChange={setD} />
            <Slider label="$s$" value={s} min={-2} max={2} step={0.05} onChange={setS} />
          </ControlGroup>
          <ControlGroup title={en ? "Antisymmetric part" : "Parte antisimétrica"}>
            <Slider label="$k$" value={k} min={-1.5} max={1.5} step={0.01} onChange={setK} color="var(--viz-8)" />
            <Button onClick={() => setK(0)} disabled={k === 0}>
              <RichText text={en ? "Symmetrize ($k = 0$)" : "Simetrizar ($k = 0$)"} />
            </Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{A} = \\begin{bmatrix} ${tx(a)} & ${tx(s + k)} \\\\ ${tx(s - k)} & ${tx(d)} \\end{bmatrix}`} />
          {real ? (
            <>
              <Readout label="$\lambda_1$" value={fmt(ev.values[0], 3)} color="var(--viz-2)" />
              <Readout label="$\lambda_2$" value={fmt(ev.values[1], 3)} color="var(--viz-3)" />
              <Readout label={en ? "Angle between eigenvectors" : "Ángulo entre autovectores"} value={deg(angEig)} emphasis />
              <Readout label={en ? "$\\kappa(\\mat{V})$ of the eigenbasis" : "$\\kappa(\\mat{V})$ de la base propia"} value={Number.isFinite(kappaV) ? fmt(kappaV, 2) : '∞'} />
              <Readout label={en ? "Eigenvector / ellipse axis deviation" : "Desvío autovector / eje de la elipse"} value={deg(misalign)} />
            </>
          ) : (
            <Readout label="$\lambda_{1,2}$" value={`${fmt(ev.values[0], 3)} ± ${fmt(ev.imag, 3)} i`} emphasis />
          )}
          <Readout label={en ? "Angle between $\\vb{x}$ and $\\mat{A}\\vb{x}$" : "Ángulo entre $\\vb{x}$ y $\\mat{A}\\vb{x}$"} value={deg(angXAx)} />
          {k === 0 ? (
            <Callout tone="good">
              <RichText text={en ? "Symmetric: eigenvectors are perpendicular ($\\kappa(\\mat{V}) = 1$) and aligned with the ellipse axes." : "Simétrica: autovectores perpendiculares ($\\kappa(\\mat{V}) = 1$) y alineados con los ejes de la elipse."} />
            </Callout>
          ) : !real ? (
            <Callout tone="warn">
              <RichText text={en ? "Complex eigenvalues: no real direction is preserved; $\\mat{A}$ rotates every vector." : "Autovalores complejos: ninguna dirección real se conserva, $\\mat{A}$ gira todos los vectores."} />
            </Callout>
          ) : defective ? (
            <Callout tone="warn">
              <RichText text={en ? "The two eigenvectors nearly merge: the matrix is on the verge of being non-diagonalizable." : "Los dos autovectores casi se funden: la matriz está al borde de no ser diagonalizable."} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? "With $k \\ne 0$ the eigenvectors are no longer perpendicular and no longer coincide with the ellipse axes." : "Con $k \\ne 0$ los autovectores ya no son perpendiculares ni coinciden con los ejes de la elipse."} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref}>
        <div style={{ padding: '0 2px 6px' }}>
          <Legend
            items={[
              { label: (en ? 'unit circle' : 'círculo unidad'), color: 'var(--ink-3)', kind: 'dash' },
              { label: (en ? 'its image $\\mat{A}\\cdot$circle' : 'su imagen $\\mat{A}\\cdot$círculo'), color: 'var(--ink-2)', kind: 'area' },
              { label: (en ? 'ellipse axes' : 'ejes de la elipse'), color: 'var(--ink-3)', kind: 'line' },
              { label: (en ? 'eigenline of $\\lambda_1$' : 'recta propia de $\\lambda_1$'), color: 'var(--viz-2)', kind: 'dash' },
              { label: (en ? 'eigenline of $\\lambda_2$' : 'recta propia de $\\lambda_2$'), color: 'var(--viz-3)', kind: 'dash' },
              { label: (en ? '$\\vb{x}$ and $\\mat{A}\\vb{x}$' : '$\\vb{x}$ y $\\mat{A}\\vb{x}$'), color: 'var(--viz-5)', kind: 'arrow' },
            ]}
          />
        </div>
        <Plot x={[-2.7, 2.7]} y={[-2.7, 2.7]} height={narrow ? 340 : 420} xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Image of the unit circle under A, eigenlines, and ellipse axes" : "Imagen del círculo unidad por A, rectas propias y ejes de la elipse"}>
          <Polygon points={image} fill="var(--ink-2)" fillOpacity={0.08} stroke="var(--ink-2)" width={1.5} />
          <Curve points={circle} color="var(--ink-3)" width={1.2} dashed />
          <Segment from={[-semiaxes[0] * axes[0][0], -semiaxes[0] * axes[0][1]]} to={[semiaxes[0] * axes[0][0], semiaxes[0] * axes[0][1]]} color="var(--ink-3)" width={1.2} />
          <Segment from={[-semiaxes[1] * axes[1][0], -semiaxes[1] * axes[1][1]]} to={[semiaxes[1] * axes[1][0], semiaxes[1] * axes[1][1]]} color="var(--ink-3)" width={1.2} />
          {real && v1 && <InfiniteLine point={[0, 0]} direction={v1} color="var(--viz-2)" width={2} dashed />}
          {real && v2 && <InfiniteLine point={[0, 0]} direction={v2} color="var(--viz-3)" width={2} dashed />}
          {real && v1 && <Label at={lab(v1)} tex="\lambda_1" offset={[-8, -14]} size={13} />}
          {real && v2 && !defective && <Label at={lab(v2)} tex="\lambda_2" offset={[-8, -14]} size={13} />}
          <Arrow to={Ax} color="var(--viz-5)" width={2.5} label="\mat{A}\vb{x}" labelOffset={cross >= 0 ? [8, -16] : [8, 8]} />
          <Arrow to={x} color="var(--viz-5)" width={2} opacity={0.55} />
          <Draggable
            value={x}
            onChange={(p) => setT(Math.atan2(p[1], p[0]))}
            constrain={(p) => {
              const n = Math.hypot(p[0], p[1]) || 1;
              return [p[0] / n, p[1] / n];
            }}
            color="var(--viz-5)"
            label="\vb{x}"
            labelOffset={cross >= 0 ? [10, 10] : [10, -18]}
            name={en ? "vector x on the unit circle" : "vector x sobre el círculo unidad"}
          />
        </Plot>
      </div>
    </Widget>
  );
}
