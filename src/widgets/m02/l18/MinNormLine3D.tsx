import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Legend, ControlGroup, Player, useStepper, useThemeTokens, fmt, type Vec3 } from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D } from '@/widgets/kit/Scene3D';
import { TipHandle, WheelZoomWithModifier, OrbitTarget, Seg, Poly, RightAngle, Disk, Ball } from './parts3d';
import { add3, sub3, scale3, dot3, norm3, normalize3, cross3 } from './lib';
import { Chart, ChartTitle, Dot, Note, pathFrom, useElementWidth } from './charts';

/**
 * La solución más corta.
 * Pregunta: de las infinitas soluciones de un sistema 2×3, ¿cuál elige la pseudoinversa y cuál el descenso por gradiente?
 * La recta de soluciones x⁺ + t·n no pasa por el origen; su punto más cercano al origen es x⁺ = A⁺b, el único que está en
 * el espacio fila (el disco azul), perpendicular al núcleo. El descenso por gradiente solo se mueve en direcciones del
 * espacio fila: desde 0 aterriza en x⁺; desde x₀ conserva la componente de x₀ en el núcleo y aterriza en x⁺ + (nᵀx₀) n.
 */

const A: [Vec3, Vec3] = [
  [1, 1, 0.5],
  [-0.5, 1, 1],
];
const B: [number, number] = [2, 1];
const X0_DEFAULT: Vec3 = [1.5, -1, 1.2];
const T_DEFAULT = 1.3;
const STEPS = 40;
const CAM: Vec3 = [6.6, 1.2, 4.2];

/** Datos del sistema, calculados a mano con la SVD de 2×3 (vía AAᵀ, que es 2×2). */
function system() {
  const [a1, a2] = A;
  // A Aᵀ (2×2) y su inversa: A⁺ = Aᵀ (A Aᵀ)⁻¹ porque A tiene rango de filas completo
  const g11 = dot3(a1, a1);
  const g12 = dot3(a1, a2);
  const g22 = dot3(a2, a2);
  const det = g11 * g22 - g12 * g12;
  const c1 = (g22 * B[0] - g12 * B[1]) / det;
  const c2 = (-g12 * B[0] + g11 * B[1]) / det;
  const xPlus = add3(scale3(a1, c1), scale3(a2, c2));
  const nHat = normalize3(cross3(a1, a2));
  // valores singulares: raíces de los autovalores de A Aᵀ
  const tr = g11 + g22;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const s1 = Math.sqrt(tr / 2 + disc);
  const s2 = Math.sqrt(tr / 2 - disc);
  return { xPlus, nHat, s1, s2 };
}

const Ax = (x: Vec3): [number, number] => [dot3(A[0], x), dot3(A[1], x)];
const grad = (x: Vec3): Vec3 => {
  const r = Ax(x);
  const e: [number, number] = [r[0] - B[0], r[1] - B[1]];
  return add3(scale3(A[0], e[0]), scale3(A[1], e[1]));
};

export default function MinNormLine3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const tk = useThemeTokens();
  const S = useMemo(system, []);
  const [t, setT] = useState(T_DEFAULT);
  const [start, setStart] = useState<'cero' | 'x0'>('cero');
  const [x0, setX0] = useState<Vec3>(X0_DEFAULT);
  const [etaRel, setEtaRel] = useState(1);
  const stepper = useStepper(STEPS + 1, { interval: 170 });
  const [wrapRef, wrapW] = useElementWidth<HTMLDivElement>(700);
  const narrow = wrapW < 520;

  const eta = etaRel / (S.s1 * S.s1);
  const xStart: Vec3 = start === 'cero' ? [0, 0, 0] : x0;
  const traj = useMemo(() => {
    const pts: Vec3[] = [xStart];
    let x = xStart;
    for (let k = 0; k < STEPS; k++) {
      x = sub3(x, scale3(grad(x), eta));
      pts.push(x);
    }
    return pts;
  }, [xStart[0], xStart[1], xStart[2], eta]); // eslint-disable-line react-hooks/exhaustive-deps

  const k = stepper.step;
  const xk = traj[k];
  const shown = traj.slice(0, k + 1);
  const firstOut = shown.findIndex((p) => norm3(p) > 3.4);
  const drawn = firstOut >= 0 ? shown.slice(0, firstOut) : shown;
  const nullComp0 = dot3(S.nHat, xStart);
  const xLimit = add3(S.xPlus, scale3(S.nHat, nullComp0));
  const diverges = etaRel >= 2;

  const xt = add3(S.xPlus, scale3(S.nHat, t));
  const normX = norm3(xt);
  const normPlus = norm3(S.xPlus);
  const lineA = add3(S.xPlus, scale3(S.nHat, -2.6));
  const lineB = add3(S.xPlus, scale3(S.nHat, 2.6));
  // base ortonormal del espacio fila (para el disco)
  const r1 = normalize3(A[0]);
  const r2v = normalize3(sub3(A[1], scale3(r1, dot3(A[1], r1))));

  const resid = (() => {
    const r = Ax(xk);
    return Math.hypot(r[0] - B[0], r[1] - B[1]);
  })();

  const c = { row: tk.viz[0], nul: tk.viz[7], res: tk.viz[4], gd: tk.viz[1], ink: tk.ink, ink2: tk.ink2 };

  const reset = () => {
    setT(T_DEFAULT);
    setStart('cero');
    setX0(X0_DEFAULT);
    setEtaRel(1);
    stepper.reset();
  };

  // curva ‖x(t)‖ = sqrt(‖x⁺‖² + t²): hipérbola con mínimo en t = 0
  const curve: [number, number][] = [];
  for (let i = 0; i <= 120; i++) {
    const tt = -2.6 + (5.2 * i) / 120;
    curve.push([tt, Math.hypot(normPlus, tt)]);
  }

  return (
    <Widget
      hint={en ? "Move $t$ along the solutions and press play to start gradient descent. Drag the background to rotate the scene; with “From $\\vb{x}_0$” you can drag the orange point." : "Mueve $t$ para recorrer las soluciones y pulsa reproducir para lanzar el descenso por gradiente. Gira la escena arrastrando el fondo; con «Desde $\\vb{x}_0$» puedes arrastrar el punto naranja."}
      onReset={reset}
      controls={
        <>
          <Slider label={en ? "Move along the solutions: $t$" : "Recorrer las soluciones: $t$"} value={t} min={-2.5} max={2.5} step={0.02} onChange={setT} color="var(--viz-8)" format={(v) => fmt(v, 2)} />
          <Button onClick={() => setT(0)}>{en ? "Go to the shortest" : "Ir a la más corta"}</Button>
          <ControlGroup title={en ? "Gradient descent" : "Descenso por gradiente"}>
            <Segmented
              label={en ? "Starting point" : "Punto de partida"}
              value={start}
              onChange={(v) => {
                setStart(v);
                stepper.reset();
              }}
              options={[
                { value: 'cero', label: (en ? 'From $\\vb{0}$' : 'Desde $\\vb{0}$') },
                { value: 'x0', label: (en ? 'From $\\vb{x}_0$' : 'Desde $\\vb{x}_0$') },
              ]}
            />
            <Slider label={en ? "Step: $\\eta\\,\\sigma_1^2$" : "Paso: $\\eta\\,\\sigma_1^2$"} value={etaRel} min={0.1} max={2.2} step={0.05} onChange={setEtaRel} color="var(--viz-2)" format={(v) => fmt(v, 2)} />
            <Player stepper={stepper} label={(s) => `${en ? "iteration" : "iteración"} ${s} ${en ? "of" : "de"} ${STEPS}`} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$\norm{\vb{x}(t)}$" value={fmt(normX, 3)} />
          <Readout label="$\norm{\vb{x}^+} = \norm{\mat{A}^+\vb{b}}$" value={fmt(normPlus, 3)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "$\\vb{n}\\T\\vb{x}_k$ (null-space component)" : "$\\vb{n}\\T\\vb{x}_k$ (componente en el núcleo)"} value={Number.isFinite(dot3(S.nHat, xk)) ? fmt(dot3(S.nHat, xk), 3) : '∞'} color="var(--viz-8)" />
          <Readout label="$\norm{\mat{A}\vb{x}_k - \vb{b}}$" value={Number.isFinite(resid) ? (resid > 1e4 ? '> 1e4' : fmt(resid, 4)) : '∞'} color="var(--viz-2)" />
          <Readout label="$\norm{\vb{x}_k - \vb{x}^+}$" value={Number.isFinite(norm3(sub3(xk, S.xPlus))) ? (norm3(sub3(xk, S.xPlus)) > 1e4 ? '> 1e4' : fmt(norm3(sub3(xk, S.xPlus)), 3)) : '∞'} />
          {diverges ? (
            <Callout tone="warn">
              <RichText text={en ? "When $\\eta\\,\\sigma_1^2 \\ge 2$, the $\\vb{v}_1$ component is multiplied by $\\abs{1 - \\eta\\sigma_1^2} \\ge 1$ at each step: descent does not converge." : "Con $\\eta\\,\\sigma_1^2 \\ge 2$ la componente de $\\vb{v}_1$ se multiplica por $\\abs{1 - \\eta\\sigma_1^2} \\ge 1$ en cada paso: el descenso no converge."} />
            </Callout>
          ) : start === 'cero' ? (
            <Callout tone="good">
              <RichText text={en ? "Starting from $\\vb{0}$, the null-space component starts at $0 and never changes: the limit is $\\vb{x}^+$." : "Desde $\\vb{0}$, la componente en el núcleo empieza en $0$ y no cambia nunca: el límite es $\\vb{x}^+$."} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? `The null-space component stays at $${fmt(nullComp0, 2).replace('−', '-')}$: the limit is $\\vb{x}^+ + (\\vb{n}\\T\\vb{x}_0)\\,\\vb{n}$, not $\\vb{x}^+$.` : `La componente en el núcleo se queda en $${fmt(nullComp0, 2).replace('−', '-')}$: el límite es $\\vb{x}^+ + (\\vb{n}\\T\\vb{x}_0)\\,\\vb{n}$, no $\\vb{x}^+$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <Legend
          items={[
            { label: (en ? 'row space $\\row(\\mat{A})$' : 'espacio fila $\\row(\\mat{A})$'), color: 'var(--viz-1)', kind: 'area' },
            { label: (en ? 'null space (dashed) and solutions' : 'núcleo (discontinua) y soluciones'), color: 'var(--viz-8)', kind: 'line' },
            { label: '$\\vb{x}^+ = \\mat{A}^+\\vb{b}$', color: 'var(--viz-5)', kind: 'arrow' },
            { label: (en ? 'gradient descent' : 'descenso por gradiente'), color: 'var(--viz-2)', kind: 'line' },
          ]}
        />
        <Scene3D height={narrow ? 300 : 360} extent={3} camera={CAM} ariaLabel={en ? "Solution line of a 2 by 3 system, row space and gradient descent trajectory" : "Recta de soluciones de un sistema 2 por 3, espacio fila y trayectoria del descenso por gradiente"}>
          <WheelZoomWithModifier />
          <OrbitTarget target={[0.4, 0.2, 0.5]} />
          <Disk b1={r1} b2={r2v} radius={2.5} color={c.row} opacity={0.12} />
          <Seg from={scale3(S.nHat, -2.8)} to={scale3(S.nHat, 2.8)} color={c.nul} width={1.6} dashed opacity={0.85} />
          <Seg from={lineA} to={lineB} color={c.nul} width={3.4} />
          <Arrow3D to={S.xPlus} color={c.res} width={0.05} />
          <RightAngle corner={S.xPlus} d1={scale3(S.xPlus, -1)} d2={S.nHat} color={c.ink2} size={0.2} />
          <Label3D at={add3(S.xPlus, [-0.32, 0.1, 0.22])} tex="\vb{x}^+" />
          {Math.abs(t) > 0.04 && (
            <>
              <Seg from={[0, 0, 0]} to={xt} color={c.ink} width={1.4} dashed opacity={0.8} />
              <Ball at={xt} color={c.ink} r={0.075} />
              <Label3D at={add3(xt, [0.16, 0.12, 0.2])} tex="\vb{x}(t)" />
            </>
          )}
          <Poly points={drawn} color={c.gd} width={2.4} />
          {drawn.map((p, i) => (i > 0 && i < drawn.length - 1 ? <Ball key={i} at={p} color={c.gd} r={0.035} /> : null))}
          {drawn.length > 0 && norm3(xk) < 3.4 && <Ball at={xk} color={c.gd} r={0.07} />}
          {start === 'x0' && (
            <>
              <TipHandle
                pos={x0}
                color={c.gd}
                onChange={(v) => {
                  setX0(v);
                  stepper.reset();
                }}
              />
              <Label3D at={add3(x0, [0.2, 0.1, 0.24])} tex="\vb{x}_0" />
              {!diverges && (
                <>
                  <Ball at={xLimit} color={c.gd} r={0.06} />
                  <Seg from={S.xPlus} to={xLimit} color={c.gd} width={1.4} dashed opacity={0.9} />
                  <Label3D at={add3(xLimit, [0.2, 0.05, -0.22])} tex="\vb{x}_\infty" />
                </>
              )}
            </>
          )}
        </Scene3D>
        <ChartTitle>
          <RichText text={en ? "Norm along the line: $\\norm{\\vb{x}(t)} = \\sqrt{\\norm{\\vb{x}^+}^2 + t^2}$" : "Norma a lo largo de la recta: $\\norm{\\vb{x}(t)} = \\sqrt{\\norm{\\vb{x}^+}^2 + t^2}$"} />
        </ChartTitle>
        <Chart
          x={{ domain: [-2.6, 2.6], ticks: [-2, -1, 0, 1, 2], label: (en ? 'position t on the solution line' : 'posición t sobre la recta de soluciones') }}
          y={{ domain: [0, 3.2], ticks: [0, 1, 2, 3] }}
          height={narrow ? 140 : 130}
          onDragX={(v) => setT(Math.round(Math.max(-2.5, Math.min(2.5, v)) * 50) / 50)}
          ariaLabel={en ? "Solution norm as a function of t" : "Norma de la solución en función de t"}
        >
          {(cx) => (
            <>
              <path d={pathFrom(curve, cx)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
              <line x1={cx.sx(0)} x2={cx.sx(0)} y1={cx.y0} y2={cx.sy(normPlus)} stroke="var(--viz-5)" strokeWidth={1.2} strokeDasharray="3 3" />
              <Dot cx={cx.sx(0)} cy={cx.sy(normPlus)} color="var(--viz-5)" r={4.5} />
              <Note x={cx.sx(0) + 8} y={cx.sy(normPlus) + 18}>
                mínimo en t = 0: {fmt(normPlus, 3)}
              </Note>
              {start === 'x0' && !diverges && Math.abs(nullComp0) < 2.6 && <Dot cx={cx.sx(nullComp0)} cy={cx.sy(Math.hypot(normPlus, nullComp0))} color="var(--viz-2)" r={4} hollow />}
              <Dot cx={cx.sx(t)} cy={cx.sy(normX)} color="var(--ink)" r={4.5} />
            </>
          )}
        </Chart>
      </div>
    </Widget>
  );
}

