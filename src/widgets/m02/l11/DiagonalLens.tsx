import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  InfiniteLine,
  PointMark,
  Curve,
  Draggable,
  TransformedGrid,
  Label,
  Slider,
  Readout,
  LiveTex,
  Legend,
  RichText,
  Player,
  useStepper,
  ROLE,
  matVec2,
  type Vec2,
} from '@/widgets/kit';
import { fromEigen, cols, useMounted, texG, fmtG } from './lib';

/*
  La lente de la diagonalización.
  Pregunta: ¿por qué aplicar A muchas veces es trivial en la base de autovectores?
  A la izquierda, x_k = A^k x_0 en la base canónica: la trayectoria gira y se curva.
  A la derecha, las mismas iteraciones en coordenadas c = V⁻¹x: cada coordenada se multiplica por su
  autovalor, sin mezclarse con la otra. Las flechas naranja y aguamarina son los dos sumandos de
  x_k = c₁λ₁ᵏ v₁ + c₂λ₂ᵏ v₂, en las dos vistas.
*/

const K = 12;
const v1: Vec2 = [2, 1];
const v2: Vec2 = [-1, 1];
const V = cols(v1, v2);
const X0: Vec2 = [-1, 1.5];

/** V⁻¹ = (1/3)[[1, 1], [−1, 2]] */
const toC = (x: Vec2): Vec2 => [(x[0] + x[1]) / 3, (-x[0] + 2 * x[1]) / 3];
const toX = (c: Vec2): Vec2 => [2 * c[0] - c[1], c[0] + c[1]];

/** Interactivo de m02-l11: la misma dinámica vista en la base canónica y en la de autovectores. */
export default function DiagonalLens({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Lens locale={locale} /> : <div style={{ minHeight: 520 }} aria-busy="true" />;
}

function Lens({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [x0, setX0] = useState<Vec2>(X0);
  const [l1, setL1] = useState(1.2);
  const [l2, setL2] = useState(0.6);
  const stepper = useStepper(K + 1, { interval: 650, startAtEnd: true });
  const k = stepper.step;

  const A = useMemo(() => fromEigen(V, l1, l2), [l1, l2]);
  const c0 = toC(x0);
  const traj = useMemo(() => {
    const xs: Vec2[] = [x0];
    for (let i = 0; i < K; i++) xs.push(matVec2(A, xs[i]));
    return xs;
  }, [A, x0]);
  const ctraj = traj.map(toC);
  const ck: Vec2 = [c0[0] * l1 ** k, c0[1] * l2 ** k];
  const xk = toX(ck);
  const p1 = toX([ck[0], 0]);
  const p2 = toX([0, ck[1]]);

  const fmtL = (v: number) => v.toFixed(2).replace('-', '−');
  const showTraj = traj.slice(0, k + 1);
  const showC = ctraj.slice(0, k + 1);

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag $\\vb{x}_0$ (in either view) and play: on the right each coordinate is simply multiplied by its eigenvalue." : "Arrastra $\\vb{x}_0$ (en cualquiera de las dos vistas) y reproduce: a la derecha cada coordenada solo se multiplica por su autovalor."}
      onReset={() => {
        setX0(X0);
        setL1(1.2);
        setL2(0.6);
        stepper.setPlaying(false);
        stepper.setStep(K);
      }}
      controls={
        <>
          <Slider label={en ? "Eigenvalue $\\lambda_1$ (of $\\vb{v}_1$)" : "Autovalor $\\lambda_1$ (de $\\vb{v}_1$)"} value={l1} min={-1.4} max={1.4} step={0.05} onChange={setL1} format={fmtL} color={ROLE.e1} />
          <Slider label={en ? "Eigenvalue $\\lambda_2$ (of $\\vb{v}_2$)" : "Autovalor $\\lambda_2$ (de $\\vb{v}_2$)"} value={l2} min={-1.4} max={1.4} step={0.05} onChange={setL2} format={fmtL} color={ROLE.e2} />
          <LiveTex tex={`\\mat{A} = \\begin{bmatrix} ${texG(A[0][0], 3)} & ${texG(A[0][1], 3)} \\\\ ${texG(A[1][0], 3)} & ${texG(A[1][1], 3)} \\end{bmatrix}`} caption={en ? "$\\mat{A} = \\mat{V}\\mat{\\Lambda}\\mat{V}^{-1}$ with $\\vb{v}_1 = (2, 1)$, $\\vb{v}_2 = (-1, 1)$" : "$\\mat{A} = \\mat{V}\\mat{\\Lambda}\\mat{V}^{-1}$ con $\\vb{v}_1 = (2, 1)$, $\\vb{v}_2 = (-1, 1)$"} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Step $k$" : "Paso $k$"} value={String(k)} />
          <Readout label="$c_1 \lambda_1^k$" value={fmtSigned(ck[0])} color={ROLE.e1} />
          <Readout label="$c_2 \lambda_2^k$" value={fmtSigned(ck[1])} color={ROLE.e2} />
          <Readout label="$\vb{x}_k$" value={`(${fmtSigned(xk[0])}, ${fmtSigned(xk[1])})`} color={ROLE.u} emphasis />
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: (en ? '$\\vb{x}_k$ and its trajectory' : '$\\vb{x}_k$ y su trayectoria'), color: ROLE.u, kind: 'arrow' },
            { label: '$c_1\\lambda_1^k\\vb{v}_1$', color: ROLE.e1, kind: 'arrow' },
            { label: '$c_2\\lambda_2^k\\vb{v}_2$', color: ROLE.e2, kind: 'arrow' },
          ]}
        />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ flex: '1 1 250px', minWidth: 0 }}>
          <PanelTitle text={en ? "Standard basis: $\\vb{x}_k = \\mat{A}^k\\vb{x}_0$" : "Base canónica: $\\vb{x}_k = \\mat{A}^k\\vb{x}_0$"} />
          <Plot x={[-4.5, 4.5]} y={[-3, 3]} xStep={1} yStep={1} grid={false} ariaLabel={en ? "Iterations of A in the standard basis" : "Iteraciones de A en la base canónica"}>
            <TransformedGrid matrix={V} step={0.5} extent={8} color="var(--ink-3)" opacity={0.3} highlightAxes={false} />
            <InfiniteLine point={[0, 0]} direction={v1} color={ROLE.e1} width={1.25} dashed opacity={0.7} />
            <InfiniteLine point={[0, 0]} direction={v2} color={ROLE.e2} width={1.25} dashed opacity={0.7} />
            <Curve points={showTraj} color={ROLE.u} width={1.25} opacity={0.45} />
            {showTraj.slice(0, -1).map((p, i) => (
              <PointMark key={i} at={p} r={2.6} color={ROLE.u} />
            ))}
            <Segment from={p1} to={xk} color="var(--ink-3)" width={1} dashed />
            <Segment from={p2} to={xk} color="var(--ink-3)" width={1} dashed />
            <Arrow to={p1} color={ROLE.e1} width={2.25} />
            <Arrow to={p2} color={ROLE.e2} width={2.25} />
            <Arrow to={xk} color={ROLE.u} width={2.5} />
            <Label at={[3.6, 1.8]} tex="\vb{v}_1" />
            <Label at={[-2.5, 2.5]} tex="\vb{v}_2" />
            <Draggable value={x0} onChange={setX0} color={ROLE.u} r={6} snap={0.05} label="\vb{x}_0" name={en ? "Initial vector x0" : "Vector inicial x0"} />
          </Plot>
        </div>
        <div style={{ flex: '1 1 250px', minWidth: 0 }}>
          <PanelTitle text={en ? "Eigenvector basis: $\\vb{c}_k = \\mat{V}^{-1}\\vb{x}_k$" : "Base de autovectores: $\\vb{c}_k = \\mat{V}^{-1}\\vb{x}_k$"} />
          <Plot x={[-3, 3]} y={[-2, 2]} xStep={1} yStep={1} ariaLabel={en ? "The same iterations in eigenvector coordinates" : "Las mismas iteraciones en coordenadas de autovectores"}>
            <InfiniteLine point={[0, 0]} direction={[1, 0]} color={ROLE.e1} width={1.25} dashed opacity={0.7} />
            <InfiniteLine point={[0, 0]} direction={[0, 1]} color={ROLE.e2} width={1.25} dashed opacity={0.7} />
            <Curve points={showC} color={ROLE.u} width={1.25} opacity={0.45} />
            {showC.slice(0, -1).map((p, i) => (
              <PointMark key={i} at={p} r={2.6} color={ROLE.u} />
            ))}
            <Segment from={[ck[0], 0]} to={ck} color="var(--ink-3)" width={1} dashed />
            <Segment from={[0, ck[1]]} to={ck} color="var(--ink-3)" width={1} dashed />
            <Arrow to={[ck[0], 0]} color={ROLE.e1} width={2.25} />
            <Arrow to={[0, ck[1]]} color={ROLE.e2} width={2.25} />
            <Arrow to={ck} color={ROLE.u} width={2.5} />
            <Label at={[2.75, 0]} tex="c_1" offset={[0, -16]} />
            <Label at={[0.05, 1.85]} tex="c_2" offset={[6, 0]} />
            <Draggable value={c0} onChange={(c) => setX0(toX(c))} color={ROLE.u} r={6} snap={0.02} label="\vb{c}_0" name={en ? "Initial coordinates c0" : "Coordenadas iniciales c0"} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: 10 }}>
        <Player locale={locale} stepper={stepper} label={(s) => `k = ${s}`} />
      </div>
      <div style={{ marginTop: 6, textAlign: 'center', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', overflowX: 'auto' }}>
        <RichText
          text={`$\\vb{x}_{${k}} = \\underbrace{${texG(c0[0], 3)} \\cdot (${texG(l1, 3)})^{${k}}}_{${texG(ck[0], 3)}}\\,\\vb{v}_1 + \\underbrace{${texG(c0[1], 3)} \\cdot (${texG(l2, 3)})^{${k}}}_{${texG(ck[1], 3)}}\\,\\vb{v}_2$`}
        />
      </div>
    </Widget>
  );
}

const fmtSigned = (v: number) => fmtG(v, 3);

function PanelTitle({ text }: { text: string }) {
  return (
    <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 4px 4px' }}>
      <RichText text={text} />
    </div>
  );
}
