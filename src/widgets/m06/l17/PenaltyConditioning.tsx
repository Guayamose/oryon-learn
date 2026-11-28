import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Contours,
  InfiniteLine,
  Curve,
  PointMark,
  Label,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { add, dot, eigSym, fmtRho, logspace, mv, scl, sci, solve2, sub, texSci } from './lib';

/*
  Interactivo 1 de m06-l17: el precio de penalizar.
  Pregunta: ¿por qué no basta con sustituir la restricción por (ρ/2)‖h(x)‖² y subir ρ?
  Problema: min ½(x − c)ᵀQ(x − c) s.a. aᵀx = b, con Q = diag(1, 3), c = (2, 1.5), a = (1, 1), b = 1.
  Modo «Penalización»: curvas de nivel de Q_ρ, su minimizador x_ρ (que recorre una curva desde c hasta x*), la
  trayectoria de descenso por gradiente con paso 1/L y, a la derecha, κ(∇²Q_ρ), las iteraciones de GD y la
  infactibilidad frente a ρ en escala log-log. Modo «Lagrangiano aumentado»: con ρ fijo, el método de multiplicadores
  desplaza el centro de las curvas de nivel hasta x* sin que κ cambie.
*/

const Q: Mat2 = [
  [1, 0],
  [0, 3],
];
const C: Vec2 = [2, 1.5];
const A: Vec2 = [1, 1];
const B = 1;
const QI_A: Vec2 = [1, 1 / 3]; // Q⁻¹a
const S = dot(A, QI_A); // aᵀQ⁻¹a = 4/3
const NU_STAR = (dot(A, C) - B) / S; // 1.875
const X_STAR: Vec2 = sub(C, scl(QI_A, NU_STAR)); // (0.125, 0.875)
const X0: Vec2 = [-1, -0.6];
const GD_STEPS = 80;
const TOL = 1e-6;
const AL_K = 8;

const hessian = (rho: number): Mat2 => [
  [Q[0][0] + rho * A[0] * A[0], Q[0][1] + rho * A[0] * A[1]],
  [Q[1][0] + rho * A[1] * A[0], Q[1][1] + rho * A[1] * A[1]],
];

/** minimizador de L_ρ(x, ν) = ½(x−c)ᵀQ(x−c) + ν(aᵀx − b) + (ρ/2)(aᵀx − b)² */
const argminAL = (rho: number, nu: number): Vec2 => solve2(hessian(rho), add(mv(Q, C), scl(A, rho * B - nu)));

const objective = (rho: number, nu: number) => (x: number, y: number) => {
  const d0 = x - C[0];
  const d1 = y - C[1];
  const h = x + y - B;
  return 0.5 * (d0 * d0 + 3 * d1 * d1) + nu * h + 0.5 * rho * h * h;
};

/** iteraciones de GD con paso 1/L hasta ‖x − x_ρ‖ ≤ TOL desde X0 (cerrado: GD en una cuadrática) */
function gdIterations(rho: number): number {
  const H = hessian(rho);
  const { l1, l2, v1, v2 } = eigSym(H);
  const e0 = sub(X0, argminAL(rho, 0));
  const c1 = Math.abs(dot(e0, v1));
  const c2 = Math.abs(dot(e0, v2));
  const f = 1 - l1 / l2;
  // la componente de v₂ desaparece en el primer paso (factor 1 − l2/l2 = 0)
  if (c1 <= TOL) return c2 <= TOL ? 0 : 1;
  return Math.max(1, Math.ceil(Math.log(TOL / c1) / Math.log(f)));
}

const RHO_GRID = logspace(-1, 4, 61);
const CURVE_PTS: Vec2[] = logspace(-3, 5, 120).map((r) => argminAL(r, 0));

export default function PenaltyConditioning({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [logRho, setLogRho] = useState(1);
  const [mode, setMode] = useState<'pen' | 'al'>('pen');
  const [showGD, setShowGD] = useState(true);
  const stepper = useStepper(AL_K + 1, { interval: 900 });
  const narrow = useNarrow();
  const rho = 10 ** logRho;
  const k = stepper.step;

  const H = hessian(rho);
  const eig = eigSym(H);
  const kappa = eig.l2 / eig.l1;
  const xRho = argminAL(rho, 0);
  const infeas = Math.abs(dot(A, xRho) - B);
  const iters = gdIterations(rho);

  // método de multiplicadores con ρ fijo: ν⁰ = 0
  const al = useMemo(() => {
    const nus = [0];
    const xs: Vec2[] = [];
    for (let i = 0; i <= AL_K; i++) {
      const x = argminAL(rho, nus[i]);
      xs.push(x);
      nus.push(nus[i] + rho * (dot(A, x) - B));
    }
    return { nus, xs };
  }, [rho]);

  const gd = useMemo(() => {
    const L = eigSym(hessian(rho)).l2;
    const pts: Vec2[] = [X0];
    let x = X0;
    for (let i = 0; i < GD_STEPS; i++) {
      const g = add(mv(Q, sub(x, C)), scl(A, rho * (dot(A, x) - B)));
      x = sub(x, scl(g, 1 / L));
      pts.push(x);
    }
    return pts;
  }, [rho]);

  const nuShown = mode === 'pen' ? 0 : al.nus[k];
  const center = mode === 'pen' ? xRho : al.xs[k];
  const F = useMemo(() => objective(rho, nuShown), [rho, nuShown]);
  const levels = useMemo(() => {
    const m = F(center[0], center[1]);
    return Array.from({ length: 24 }, (_, i) => m + 0.03 * 2 ** i);
  }, [F, center]);

  const chartPen = useMemo(
    () => [
      { name: en ? 'Hessian κ' : 'κ del hessiano', points: RHO_GRID.map((r) => [r, eigSym(hessian(r)).l2 / eigSym(hessian(r)).l1] as [number, number]), color: ROLE.e2 },
      { name: en ? 'GD iterations to 10⁻⁶' : 'iteraciones de GD hasta 10⁻⁶', points: RHO_GRID.map((r) => [r, gdIterations(r)] as [number, number]), color: ROLE.e1 },
      { name: en ? 'infeasibility |aᵀxᵨ − b|' : 'infactibilidad |aᵀxᵨ − b|', points: RHO_GRID.map((r) => [r, Math.abs(dot(A, argminAL(r, 0)) - B)] as [number, number]), color: ROLE.w },
    ],
    [en],
  );
  const chartAL = useMemo(() => {
    const hAL = al.xs.map((x, i) => [i + 1, Math.max(1e-14, Math.abs(dot(A, x) - B))] as [number, number]);
    // ρ que haría falta en una penalización pura para la misma infactibilidad
    return [
      { name: en ? 'multipliers, fixed ρ' : 'multiplicadores, ρ fijo', points: hAL, color: ROLE.w },
      { name: en ? 'penalty with same ρ' : 'penalización con el mismo ρ', points: [[1, infeas], [AL_K + 1, infeas]] as [number, number][], color: 'var(--ink-3)', dashed: true },
    ];
  }, [al, infeas, en]);

  const hAfter = Math.abs(dot(A, al.xs[k]) - B);
  const rhoNeeded = (dot(A, C) - B) / hAfter / S; // |h(x_ρ)| = (aᵀc − b)/(1 + ρ S) ⇒ ρ ≈ (aᵀc − b)/(h S)
  const status =
    mode === 'pen'
      ? rho >= 999
        ? { tone: 'warn' as const, text: en ? `With $\\rho = ${fmtRho(rho)}$ infeasibility falls to ${sci(infeas)}, but $\\kappa$ is ${sci(kappa, 2)} and GD needs ${sci(iters, 2)} steps.` : `Con $\\rho = ${fmtRho(rho)}$ la infactibilidad baja a ${sci(infeas)}, pero $\\kappa$ vale ${sci(kappa, 2)} y GD necesita ${sci(iters, 2)} pasos.` }
        : rho <= 1.01
          ? { tone: 'info' as const, text: en ? 'With small $\\rho$ the problem is well conditioned, but $\\vb{x}_\\rho$ remains far from the line: the constraint is barely respected.' : 'Con $\\rho$ pequeño el problema está bien condicionado, pero $\\vb{x}_\\rho$ queda lejos de la recta: la restricción apenas se respeta.' }
          : null
      : k >= 3
        ? { tone: 'good' as const, text: en ? `After ${k + 1} minimizations with $\\rho = ${fmtRho(rho)}$, infeasibility is ${sci(hAfter)}. A pure penalty would need $\\rho \\approx ${texSci(rhoNeeded, 2)}$ for the same result.` : `Tras ${k + 1} minimizaciones con $\\rho = ${fmtRho(rho)}$, la infactibilidad es ${sci(hAfter)}. Una penalización pura necesitaría $\\rho \\approx ${texSci(rhoNeeded, 2)}$ para lo mismo.` }
        : null;

  const plotH = narrow ? 300 : 360;
  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setLogRho(1);
        setMode('pen');
        setShowGD(true);
        stepper.reset();
      }}
      hint={mode === 'pen' ? (en ? 'Increase $\\rho$: the minimizer approaches the line, the valley narrows, and GD crawls along its bottom.' : 'Sube $\\rho$: el minimizador se acerca a la recta, el valle se estrecha y GD se arrastra por su fondo.') : (en ? 'Play the iterations: the contour center moves to $\\vb{x}^\\star$ with fixed $\\rho$.' : 'Reproduce las iteraciones: el centro de las curvas de nivel se desliza hasta $\\vb{x}^\\star$ con $\\rho$ fijo.')}
      controls={
        <>
          <Segmented
            label={en ? "Method" : "Método"}
            value={mode}
            options={[
              { value: 'pen', label: en ? 'Penalty' : 'Penalización' },
              { value: 'al', label: en ? 'Augmented Lagrangian' : 'Lagrangiano aumentado' },
            ]}
            onChange={(v) => {
              setMode(v);
              stepper.reset();
            }}
          />
          <Slider label={en ? "$\\rho$ (logarithmic scale)" : "$\\rho$ (escala logarítmica)"} value={logRho} min={-1} max={4} step={0.05} onChange={setLogRho} format={(v) => fmtRho(10 ** v)} color={ROLE.v} />
          {mode === 'pen' ? (
            <Toggle label={en ? "GD path (80 steps, step size $1/L$)" : "Trayectoria de GD (80 pasos, paso $1/L$)"} checked={showGD} onChange={setShowGD} color={ROLE.e1} />
          ) : (
            <Player locale={locale} stepper={stepper} label={(s) => `k = ${s}`} />
          )}
        </>
      }
      readouts={
        mode === 'pen' ? (
          <>
            <Readout label={en ? "Minimizer $\\vb{x}_\\rho$" : "Minimizador $\\vb{x}_\\rho$"} value={`(${sci(xRho[0], 3)}, ${sci(xRho[1], 3)})`} color={ROLE.w} />
            <Readout label={en ? "Infeasibility $|\\vb{a}\\T\\vb{x}_\\rho - b|$" : "Infactibilidad $|\\vb{a}\\T\\vb{x}_\\rho - b|$"} value={sci(infeas, 3)} emphasis />
            <Readout label={en ? "$\\rho\\,h(\\vb{x}_\\rho)$ versus $\\nu^\\star = 1.875$" : "$\\rho\\,h(\\vb{x}_\\rho)$ frente a $\\nu^\\star = 1.875$"} value={sci(rho * (dot(A, xRho) - B), 4)} />
            <Readout label="$\kappa(\nabla^2 Q_\rho)$" value={sci(kappa, 3)} emphasis />
            <Readout label={en ? "GD steps to error $10^{-6}$" : "Pasos de GD hasta error $10^{-6}$"} value={sci(iters, 3)} />
            {status && (
              <Callout tone={status.tone}>
                <RichText text={status.text} />
              </Callout>
            )}
          </>
        ) : (
          <>
            <Readout label={en ? "Iteration $k$" : "Iteración $k$"} value={String(k)} />
            <Readout label={en ? "Multiplier $\\nu^k$ (target $1.875$)" : "Multiplicador $\\nu^k$ (meta $1.875$)"} value={sci(al.nus[k], 5)} />
            <Readout label={en ? "Infeasibility of $\\vb{x}^{k+1}$" : "Infactibilidad de $\\vb{x}^{k+1}$"} value={sci(hAfter, 3)} emphasis />
            <Readout label={en ? "Contraction per iteration" : "Contracción por iteración"} value={sci(1 / (1 + rho * S), 3)} />
            <Readout label={en ? "$\\kappa$ (same as penalty)" : "$\\kappa$ (el mismo que en la penalización)"} value={sci(kappa, 3)} />
            {status && (
              <Callout tone={status.tone}>
                <RichText text={status.text} />
              </Callout>
            )}
          </>
        )
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.05fr) minmax(0, 0.95fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-1.5, 2.8]} y={[-1.05, 2.2]} height={plotH} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Penalty problem contours and constraint line" : "Curvas de nivel del problema penalizado y la recta de la restricción"}>
            <Contours f={F} levels={levels} color={(_l, i) => (i < 6 ? 'var(--seq-500)' : 'var(--seq-300)')} width={1} resolution={narrow ? 110 : 150} />
            <InfiniteLine point={[B, 0]} direction={[-A[1], A[0]]} color="var(--ink-2)" width={2} />
            <Curve points={CURVE_PTS} color={ROLE.w} width={1.5} dashed opacity={0.6} />
            {mode === 'pen' && showGD && (
              <>
                <Curve points={gd} color={ROLE.e1} width={1.5} opacity={0.9} />
                {gd.filter((_, i) => i % 4 === 0).map((p, i) => (
                  <PointMark key={i} at={p} color={ROLE.e1} r={2.2} />
                ))}
                <PointMark at={gd[GD_STEPS]} color={ROLE.e1} r={4.5} />
              </>
            )}
            {mode === 'al' && (
              <>
                {al.xs.slice(0, k).map((p, i) => (
                  <PointMark key={i} at={p} color={ROLE.w} r={3.2} hollow />
                ))}
                {k > 0 && <Curve points={al.xs.slice(0, k + 1)} color={ROLE.w} width={1.25} opacity={0.7} />}
              </>
            )}
            <PointMark at={C} color="var(--ink-3)" r={3.5} hollow />
            <Label at={C} tex="\vb{c}" offset={[8, -22]} color="var(--ink-3)" />
            <PointMark at={X_STAR} color="var(--ink)" r={5} hollow />
            <Label at={X_STAR} tex="\vb{x}^\star" offset={[-30, -26]} />
            <PointMark at={center} color={ROLE.w} r={5.5} />
            {mode === 'pen' && <Label at={center} tex="\vb{x}_\rho" offset={[10, 2]} color={ROLE.w} />}
            {mode === 'al' && <Label at={center} tex={`\\vb{x}^{${k + 1}}`} offset={[10, 2]} color={ROLE.w} />}
            {mode === 'pen' && showGD && <Label at={X0} tex="\vb{x}_0" offset={[8, 2]} color={ROLE.e1} />}
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? 'constraint $\\vb{a}\\T\\vb{x} = b$' : 'restricción $\\vb{a}\\T\\vb{x} = b$', color: 'var(--ink-2)', kind: 'line' },
                { label: en ? 'path of $\\vb{x}_\\rho$ as $\\rho$ varies' : 'camino de $\\vb{x}_\\rho$ al variar $\\rho$', color: ROLE.w, kind: 'dash' },
                ...(mode === 'al' ? [{ label: en ? 'iterates $\\vb{x}^k$ (same segment)' : 'iterados $\\vb{x}^k$ (mismo segmento)', color: ROLE.w, kind: 'dot' as const }] : []),
                ...(mode === 'pen' && showGD ? [{ label: en ? 'gradient descent' : 'descenso por gradiente', color: ROLE.e1, kind: 'line' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          {mode === 'pen' ? (
            <LineChart
              height={narrow ? 230 : 300}
              marker={rho}
              series={chartPen}
              x={{ label: 'ρ', log: true, domain: [0.1, 1e4] }}
              y={{ log: true, domain: [1e-5, 1e6] }}
            />
          ) : (
            <LineChart
              height={narrow ? 230 : 300}
              marker={k + 1}
              series={chartAL}
              x={{ label: en ? 'minimizations k + 1' : 'minimizaciones k + 1', domain: [1, AL_K + 1] }}
              y={{ label: en ? 'infeasibility' : 'infactibilidad', log: true, domain: [1e-14, 10] }}
            />
          )}
        </div>
      </div>
    </Widget>
  );
}
