import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  InfiniteLine,
  PointMark,
  Curve,
  Polygon,
  Segment,
  VectorField,
  Draggable,
  Label,
  Segmented,
  Slider,
  Toggle,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  ROLE,
  clamp,
  matVec2,
  norm2,
  type Vec2,
  type Mat2,
} from '@/widgets/kit';
import { companion, expm2, circle, texG, fmtG, useMounted, useElementWidth, I2, addM, scaleM } from './lib';

/*
  Flujo continuo y discretización exacta.
  Pregunta: ¿qué decide la estabilidad de x' = Ax y cómo se pasa a pasos discretos sin estropearla?
  El sistema es x'' = tr·x' − det·x en el plano (posición, velocidad), con autovalores que el lector arrastra.
  La frontera ahora es el eje imaginario. Con paso Δt, la discretización exacta x_{k+1} = e^{ΔtA} x_k cae
  justo sobre la curva continua y su autovalor e^{Δtλ} está dentro del disco unidad si y solo si Re λ < 0.
  Euler explícito usa 1 + Δtλ, que solo es estable dentro de un disco de radio 1/Δt: para un oscilador poco
  amortiguado y Δt moderado, escapa.
*/

type Mode = 'real' | 'complex';
const T_MAX = 60;
const X0: Vec2 = [2.6, 0];

/** Interactivo de m02-l11: x' = Ax, e^{tA} y la discretización exacta frente a Euler. */
export default function ContinuousFlow({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Flow locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Flow({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('complex');
  const [lr, setLr] = useState<Vec2>([-0.3, -1.4]);
  const [lc, setLc] = useState<Vec2>([-0.1, 1]);
  const [dt, setDt] = useState(0.5);
  const [euler, setEuler] = useState(true);
  const [x0, setX0] = useState<Vec2>(X0);
  const [phaseRef, phaseW] = useElementWidth<HTMLDivElement>(600);
  const [rowRef, rowW] = useElementWidth<HTMLDivElement>(900);

  const lambdas: { re: number; im: number }[] =
    mode === 'real'
      ? [
          { re: lr[0], im: 0 },
          { re: lr[1], im: 0 },
        ]
      : [
          { re: lc[0], im: lc[1] },
          { re: lc[0], im: -lc[1] },
        ];
  const tr = lambdas[0].re + lambdas[1].re;
  const det = mode === 'real' ? lr[0] * lr[1] : lc[0] * lc[0] + lc[1] * lc[1];
  const A = useMemo<Mat2>(() => companion(tr, det), [tr, det]);

  const curve = useMemo(() => {
    const pts: Vec2[] = [];
    const n = 900;
    for (let i = 0; i <= n; i++) {
      const p = matVec2(expm2(A, (T_MAX * i) / n), x0);
      pts.push(p);
      if (norm2(p) > 30) break;
    }
    return pts;
  }, [A, x0]);

  const steps = Math.min(400, Math.floor(T_MAX / dt));
  const Ed = useMemo(() => expm2(A, dt), [A, dt]);
  const Ee = useMemo(() => addM(I2, scaleM(A, dt)), [A, dt]);
  const run = (M: Mat2) => {
    const out: Vec2[] = [x0];
    for (let k = 0; k < steps; k++) {
      const p = matVec2(M, out[k]);
      out.push(p);
      if (norm2(p) > 30) break;
    }
    return out;
  };
  const exact = useMemo(() => run(Ed), [Ed, x0, steps]); // eslint-disable-line react-hooks/exhaustive-deps
  const eul = useMemo(() => run(Ee), [Ee, x0, steps]); // eslint-disable-line react-hooks/exhaustive-deps

  // autovalores discretos
  const muExact = lambdas.map(({ re, im }) => [Math.exp(dt * re) * Math.cos(dt * im), Math.exp(dt * re) * Math.sin(dt * im)] as Vec2);
  const muEuler = lambdas.map(({ re, im }) => [1 + dt * re, dt * im] as Vec2);
  const rhoExact = Math.max(...muExact.map(norm2));
  const rhoEuler = Math.max(...muEuler.map(norm2));
  const maxRe = Math.max(lambdas[0].re, lambdas[1].re);
  // Euler estable si |1 + Δtλ| < 1  ⇔  Δt < −2 Re λ / |λ|²
  const dtEuler = Math.min(...lambdas.map(({ re, im }) => (re < 0 ? (-2 * re) / (re * re + im * im) : 0)));

  const constrainReal = (p: Vec2): Vec2 => [clamp(p[0], -2.4, 0.6), 0];
  const constrainCx = (p: Vec2): Vec2 => [clamp(p[0], -2.4, 0.6), clamp(p[1], 0.05, 1.6)];

  // imagen por μ = e^{Δtλ} de la rejilla del semiplano izquierdo: círculos (Re λ fija) y rayos (Im λ fija)
  const gridCircles = [-0.25, -0.5, -1, -2].map((s) => circle(Math.exp(dt * s)));
  const gridRays = [-1.5, -1, -0.5, 0.5, 1, 1.5].map((w) => {
    const a = dt * w;
    return [
      [Math.exp(-2.5 * dt) * Math.cos(a), Math.exp(-2.5 * dt) * Math.sin(a)],
      [Math.cos(a), Math.sin(a)],
    ] as [Vec2, Vec2];
  });

  const stableC = maxRe < -1e-9;
  const lambdaTex =
    mode === 'real'
      ? `\\lambda_1 = ${texG(lr[0], 3)},\\ \\lambda_2 = ${texG(lr[1], 3)}`
      : `\\lambda = ${texG(lc[0], 3)} \\pm ${texG(lc[1], 3)}i`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Drag the eigenvalues in the $\\lambda$ plane and change $\\Delta t$: blue points never leave the curve; red Euler points can." : "Arrastra los autovalores en el plano $\\lambda$ y mueve $\\Delta t$: los puntos azules nunca se separan de la curva; los rojos de Euler sí."}
      onReset={() => {
        setMode('complex');
        setLr([-0.3, -1.4]);
        setLc([-0.1, 1]);
        setDt(0.5);
        setEuler(true);
        setX0(X0);
      }}
      controls={
        <>
          <Slider label={en ? "Step $\\Delta t$" : "Paso $\\Delta t$"} value={dt} min={0.05} max={2.5} step={0.05} onChange={setDt} format={(v) => v.toFixed(2)} />
          <Segmented<Mode>
            label={en ? "Eigenvalues" : "Autovalores"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'complex', label: (en ? 'Complex' : 'Complejos') },
              { value: 'real', label: (en ? 'Real' : 'Reales') },
            ]}
          />
          <Toggle label={en ? "Show explicit Euler" : "Mostrar Euler explícito"} checked={euler} onChange={setEuler} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={lambdaTex} />
          <Readout label={en ? "Exact: $\\max\\abs{e^{\\Delta t\\lambda}}$" : "Exacta: $\\max\\abs{e^{\\Delta t\\lambda}}$"} value={fmtG(rhoExact, 4)} color={ROLE.u} emphasis />
          {euler && <Readout label="Euler: $\max\abs{1 + \Delta t\lambda}$" value={fmtG(rhoEuler, 4)} color={ROLE.v} emphasis />}
          {euler && stableC && <Readout label={en ? "Euler stable if $\\Delta t <$" : "Euler estable si $\\Delta t <$"} value={fmtG(dtEuler, 3)} />}
          <Callout tone={stableC ? (euler && rhoEuler >= 1 ? 'warn' : 'good') : 'warn'}>
            <RichText
              text={
                !stableC
                  ? (en ? 'An eigenvalue has $\\operatorname{Re}\\lambda \\ge 0$: the continuous system is not stable, and the exact discretization preserves this.' : 'Hay un autovalor con $\\operatorname{Re}\\lambda \\ge 0$: el sistema continuo no es estable, y la discretización exacta lo respeta.')
                  : euler && rhoEuler >= 1
                    ? (en ? `Stable continuous system and exact discretization ($\\rho = ${texG(rhoExact, 3)}$), but Euler diverges: $\\abs{1 + \\Delta t\\lambda} = ${texG(rhoEuler, 3)} > 1$.` : `Sistema continuo estable y discretización exacta estable ($\\rho = ${texG(rhoExact, 3)}$), pero Euler diverge: $\\abs{1 + \\Delta t\\lambda} = ${texG(rhoEuler, 3)} > 1$.`)
                    : (en ? `Stable system: $\\operatorname{Re}\\lambda < 0$ implies $\\abs{e^{\\Delta t\\lambda}} = e^{\\Delta t\\operatorname{Re}\\lambda} < 1$ for every $\\Delta t$.` : `Sistema estable: $\\operatorname{Re}\\lambda < 0$ lleva a $\\abs{e^{\\Delta t\\lambda}} = e^{\\Delta t\\operatorname{Re}\\lambda} < 1$ para todo $\\Delta t$.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: (en ? 'exact solution $e^{t\\mat{A}}\\vb{x}_0$' : 'solución exacta $e^{t\\mat{A}}\\vb{x}_0$'), color: ROLE.truth, kind: 'line' },
            { label: (en ? 'exact discretization $(e^{\\Delta t\\mat{A}})^k\\vb{x}_0$' : 'discretización exacta $(e^{\\Delta t\\mat{A}})^k\\vb{x}_0$'), color: ROLE.u, kind: 'dot' },
            ...(euler ? [{ label: 'Euler $(\\mat{I} + \\Delta t\\mat{A})^k\\vb{x}_0$', color: ROLE.v, kind: 'dot' as const }] : []),
          ]}
        />
      </div>
      <div ref={rowRef} style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
        <div ref={phaseRef} style={{ flex: '1 1 340px', minWidth: 0 }}>
          <PanelTitle text={en ? "Phase plane: position $x_1$, velocity $x_2$" : "Plano de fases: posición $x_1$, velocidad $x_2$"} />
          <Plot x={[-4, 4]} y={[-3, 3]} xStep={1} yStep={1} ariaLabel={en ? "Phase plane of the continuous system" : "Plano de fases del sistema continuo"}>
            <VectorField f={(p) => matVec2(A, p)} step={phaseW < 460 ? 0.8 : 0.5} scale={phaseW < 460 ? 0.5 : 0.34} normalize color="var(--ink-3)" />
            {mode === 'real' && (
              <>
                <InfiniteLine point={[0, 0]} direction={[1, lr[0]]} color={ROLE.e1} width={1.25} dashed opacity={0.8} />
                <InfiniteLine point={[0, 0]} direction={[1, lr[1]]} color={ROLE.e2} width={1.25} dashed opacity={0.8} />
              </>
            )}
            <Curve points={curve} color={ROLE.truth} width={1.75} />
            {euler && (
              <>
                <Curve points={eul} color={ROLE.v} width={1} opacity={0.4} />
                {eul.slice(1).map((p, i) => (
                  <PointMark key={`e${i}`} at={p} r={2.8} color={ROLE.v} />
                ))}
              </>
            )}
            {exact.slice(1).map((p, i) => (
              <PointMark key={`x${i}`} at={p} r={3.2} color={ROLE.u} />
            ))}
            <Draggable value={x0} onChange={setX0} color={ROLE.u} r={6} snap={0.05} label="\vb{x}_0" name={en ? "Initial state x0" : "Estado inicial x0"} />
          </Plot>
        </div>
        <div style={{ flex: rowW < 620 ? '1 1 100%' : '0 1 250px', minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: 12, alignContent: 'flex-start' }}>
          <div style={{ flex: '1 1 150px', minWidth: 0 }}>
            <PanelTitle text={en ? "Continuous eigenvalues $\\lambda$" : "Autovalores continuos $\\lambda$"} />
            <Plot x={[-2.6, 0.9]} y={[-1.75, 1.75]} xStep={1} yStep={1} ariaLabel={en ? "Eigenvalues of A in the complex plane" : "Autovalores de A en el plano complejo"}>
              <Polygon points={[[-5, -5], [0, -5], [0, 5], [-5, 5]]} fill="var(--viz-6)" fillOpacity={0.08} />
              <Segment from={[0, -5]} to={[0, 5]} color="var(--ink-2)" width={1.5} />
              {euler && dt > 0 && <Curve points={circle(1 / dt, [-1 / dt, 0])} color={ROLE.v} width={1.25} dashed />}
              <Label at={[-1.3, -1.45]} text={en ? "stable" : "estable"} size={11} color="var(--ink-3)" />
              {mode === 'real' ? (
                <>
                  <Draggable value={[lr[0], 0]} onChange={(p) => setLr([p[0], lr[1]])} constrain={constrainReal} snap={0.01} color={ROLE.e1} r={6} label="\lambda_1" labelOffset={[-6, -26]} name={en ? "Eigenvalue lambda 1" : "Autovalor lambda 1"} />
                  <Draggable value={[lr[1], 0]} onChange={(p) => setLr([lr[0], p[0]])} constrain={constrainReal} snap={0.01} color={ROLE.e2} r={6} label="\lambda_2" labelOffset={[-6, 10]} name={en ? "Eigenvalue lambda 2" : "Autovalor lambda 2"} />
                </>
              ) : (
                <>
                  <PointMark at={[lc[0], -lc[1]]} color="var(--viz-5)" r={5} hollow />
                  <Draggable value={lc} onChange={setLc} constrain={constrainCx} snap={0.01} color="var(--viz-5)" r={6} label="\lambda" name={en ? "Complex eigenvalue lambda" : "Autovalor complejo lambda"} />
                </>
              )}
            </Plot>
            {euler && (
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', margin: '4px 0 0 4px' }}>
                <RichText text={en ? "Red dashed line: Euler is stable inside, where $\\abs{1 + \\Delta t\\lambda} < 1$." : "Discontinua roja: Euler es estable dentro, donde $\\abs{1 + \\Delta t\\lambda} < 1$."} />
              </div>
            )}
          </div>
          <div style={{ flex: '1 1 150px', minWidth: 0 }}>
            <PanelTitle text={en ? "Discrete eigenvalues $\\mu$" : "Autovalores discretos $\\mu$"} />
            <Plot x={[-1.6, 1.6]} y={[-1.6, 1.6]} xStep={1} yStep={1} ariaLabel={en ? "Eigenvalues of the discrete matrix" : "Autovalores de la matriz discreta"}>
              <Polygon points={circle(1)} fill="var(--viz-6)" fillOpacity={0.08} />
              {gridCircles.map((c, i) => (
                <Curve key={`c${i}`} points={c} color="var(--ink-3)" width={0.8} opacity={0.5} />
              ))}
              {gridRays.map(([a, b], i) => (
                <Segment key={`r${i}`} from={a} to={b} color="var(--ink-3)" width={0.8} opacity={0.5} />
              ))}
              <Curve points={circle(1)} color="var(--ink-2)" width={1.5} />
              {euler && <Segment from={[1, -5]} to={[1, 5]} color={ROLE.v} width={1.25} dashed />}
              {euler && muEuler.map((m, i) => <PointMark key={`me${i}`} at={m} r={5} color={ROLE.v} />)}
              {muExact.map((m, i) => (
                <PointMark key={`mx${i}`} at={m} r={5} color={ROLE.u} />
              ))}
            </Plot>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', margin: '4px 0 0 4px' }}>
              <RichText text={euler ? (en ? 'Blue $e^{\\Delta t\\lambda}$, red $1 + \\Delta t\\lambda$. Gray: image of the half-plane grid. Red dashed: $\\operatorname{Re}\\mu = 1$, image of the imaginary axis under Euler, outside the disk.' : 'Azul $e^{\\Delta t\\lambda}$, rojo $1 + \\Delta t\\lambda$. Gris: imagen de la rejilla del semiplano. Discontinua roja: $\\operatorname{Re}\\mu = 1$, imagen del eje imaginario por Euler, fuera del disco.') : (en ? 'Blue $e^{\\Delta t\\lambda}$. Gray: image of the half-plane grid.' : 'Azul $e^{\\Delta t\\lambda}$. Gris: imagen de la rejilla del semiplano.')} />
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}

function PanelTitle({ text }: { text: string }) {
  return (
    <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 4px 4px' }}>
      <RichText text={text} />
    </div>
  );
}

