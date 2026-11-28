import { useMemo, useState, type ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Contours,
  Polygon,
  Curve,
  PointMark,
  Arrow,
  Segment,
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
import { add, clip, fmtRho, logspace, mv, nrm, scl, sci, soft, solve2, sub } from './lib';

/*
  Interactivo 2 de m06-l17: ADMM en dos bloques.
  Pregunta: ¿qué hace cada una de las tres actualizaciones de ADMM y cómo reparte ρ el trabajo entre los residuos?
  Problema: min f(x) + g(z) s.a. x − z = 0, con f(x) = ½(x − p)ᵀQ(x − p) y g la indicadora de la caja [−1, 1]²
  (paso z = proyección) o g(z) = λ‖z‖₁ (paso z = umbral suave). El reproductor avanza por subpasos: x, z, u.
  A la derecha, ‖r‖ y ‖s‖ por iteración y las iteraciones hasta 10⁻⁶ en función de ρ (con y sin ajuste adaptativo).
*/

const Qm: Mat2 = [
  [1.6, -0.6],
  [-0.6, 1.0],
];
const P: Vec2 = [2.4, 1.2];
const LAM = 1.5;
const Z0: Vec2 = [-1, -1];
const K = 40;
const TOL = 1e-6;
const MAXIT = 3000;
const MU = 10;
const TAU = 2;

type G = 'box' | 'l1';

const fval = (x: Vec2) => {
  const d = sub(x, P);
  return 0.5 * (d[0] * (Qm[0][0] * d[0] + Qm[0][1] * d[1]) + d[1] * (Qm[1][0] * d[0] + Qm[1][1] * d[1]));
};
const gval = (g: G, z: Vec2) => (g === 'box' ? 0 : LAM * (Math.abs(z[0]) + Math.abs(z[1])));

function xStep(rho: number, z: Vec2, u: Vec2): Vec2 {
  const M: Mat2 = [
    [Qm[0][0] + rho, Qm[0][1]],
    [Qm[1][0], Qm[1][1] + rho],
  ];
  return solve2(M, add(mv(Qm, P), scl(sub(z, u), rho)));
}
function zStep(g: G, rho: number, v: Vec2): Vec2 {
  return g === 'box' ? [clip(v[0], -1, 1), clip(v[1], -1, 1)] : [soft(v[0], LAM / rho), soft(v[1], LAM / rho)];
}

interface Run {
  xs: Vec2[];
  zs: Vec2[];
  us: Vec2[];
  rhos: number[];
  r: number[];
  s: number[];
  /** iteraciones hasta ‖r‖, ‖s‖ ≤ TOL (MAXIT si no llega) */
  iters: number;
}

function run(g: G, rho0: number, adaptive: boolean, maxit: number, stopAtTol: boolean): Run {
  let rho = rho0;
  let z = Z0;
  let u: Vec2 = [0, 0];
  const out: Run = { xs: [Z0], zs: [Z0], us: [u], rhos: [rho], r: [NaN], s: [NaN], iters: maxit };
  for (let k = 1; k <= maxit; k++) {
    const x = xStep(rho, z, u);
    const zn = zStep(g, rho, add(x, u));
    u = add(u, sub(x, zn));
    const r = nrm(sub(x, zn));
    const s = rho * nrm(sub(zn, z));
    z = zn;
    out.xs.push(x);
    out.zs.push(z);
    out.r.push(r);
    out.s.push(s);
    if (adaptive) {
      if (r > MU * s) {
        rho *= TAU;
        u = scl(u, 1 / TAU);
      } else if (s > MU * r) {
        rho /= TAU;
        u = scl(u, TAU);
      }
    }
    out.us.push(u);
    out.rhos.push(rho);
    if (r <= TOL && s <= TOL && out.iters === maxit) {
      out.iters = k;
      if (stopAtTol) break;
    }
  }
  return out;
}

const RHO_GRID = logspace(-2, 2, 41);
const SOL: Record<G, Vec2> = {
  box: run('box', 1, true, 4000, false).zs[4000],
  l1: run('l1', 1, true, 4000, false).zs[4000],
};
const PSTAR: Record<G, number> = { box: fval(SOL.box), l1: fval(SOL.l1) + gval('l1', SOL.l1) };
const SWEEP: Record<G, { fixed: [number, number][]; adapt: [number, number][] }> = {
  box: {
    fixed: RHO_GRID.map((r) => [r, run('box', r, false, MAXIT, true).iters]),
    adapt: RHO_GRID.map((r) => [r, run('box', r, true, MAXIT, true).iters]),
  },
  l1: {
    fixed: RHO_GRID.map((r) => [r, run('l1', r, false, MAXIT, true).iters]),
    adapt: RHO_GRID.map((r) => [r, run('l1', r, true, MAXIT, true).iters]),
  },
};

const PHASE_TEXT = [
  'Paso $\\vb{x}$: $\\vb{x}^{k+1} = \\operatorname{prox}_{f/\\rho}(\\vb{z}^k - \\vb{u}^k)$, un compromiso entre bajar $f$ y quedarse cerca de $\\vb{z}^k - \\vb{u}^k$.',
  'Paso $\\vb{z}$: $\\vb{z}^{k+1} = \\operatorname{prox}_{g/\\rho}(\\vb{x}^{k+1} + \\vb{u}^k)$.',
  'Paso $\\vb{u}$: $\\vb{u}^{k+1} = \\vb{u}^k + \\vb{x}^{k+1} - \\vb{z}^{k+1}$ acumula el desacuerdo.',
];

export default function AdmmTwoBlocks({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const phaseEn = ['Step $\\vb{x}$: $\\vb{x}^{k+1} = \\operatorname{prox}_{f/\\rho}(\\vb{z}^k - \\vb{u}^k)$ balances reducing $f$ with staying near $\\vb{z}^k - \\vb{u}^k$.', 'Step $\\vb{z}$: $\\vb{z}^{k+1} = \\operatorname{prox}_{g/\\rho}(\\vb{x}^{k+1} + \\vb{u}^k)$.', 'Step $\\vb{u}$: $\\vb{u}^{k+1} = \\vb{u}^k + \\vb{x}^{k+1} - \\vb{z}^{k+1}$ accumulates disagreement.'];
  const [g, setG] = useState<G>('box');
  const [logRho, setLogRho] = useState(-1);
  const [adaptive, setAdaptive] = useState(false);
  const stepper = useStepper(3 * K + 1, { interval: 420 });
  const narrow = useNarrow();
  const rho0 = 10 ** logRho;

  const traj = useMemo(() => run(g, rho0, adaptive, K, false), [g, rho0, adaptive]);
  const full = useMemo(() => run(g, rho0, adaptive, MAXIT, true), [g, rho0, adaptive]);

  const s = stepper.step;
  const it = s === 0 ? 0 : Math.ceil(s / 3);
  const phase = s === 0 ? -1 : (s - 1) % 3;
  const x = traj.xs[it];
  const z = phase === 0 ? traj.zs[it - 1] : traj.zs[it];
  const uPrev = it > 0 ? traj.us[it - 1] : traj.us[0];
  const u = phase === 2 || phase === -1 ? traj.us[it] : uPrev;
  const rhoNow = traj.rhos[Math.max(0, it - 1)];

  const F = useMemo(() => (a: number, b: number) => fval([a, b]), []);
  const levels = useMemo(() => {
    const m = 0;
    return Array.from({ length: 12 }, (_, i) => m + 0.05 * 1.9 ** i);
  }, []);

  const rSeries: [number, number][] = [];
  const sSeries: [number, number][] = [];
  for (let k = 1; k <= K; k++) {
    rSeries.push([k, Math.max(1e-8, traj.r[k])]);
    sSeries.push([k, Math.max(1e-8, traj.s[k])]);
  }
  const gap = Math.abs(fval(x) + gval(g, z) - PSTAR[g]);
  const rk = it > 0 ? traj.r[it] : NaN;
  const sk = it > 0 ? traj.s[it] : NaN;
  const bestFixed = SWEEP[g].fixed.reduce((a, b) => (b[1] < a[1] ? b : a));

  const status = (() => {
    if (it < 3) return null;
    if (!adaptive && rk > MU * sk) return { tone: 'warn' as const, text: en ? '$\\|\\vb{r}\\| \\gg \\|\\vb{s}\\|$: $\\vb{x}$ and $\\vb{z}$ remain far apart. Increasing $\\rho$ pushes them toward agreement.' : '$\\|\\vb{r}\\| \\gg \\|\\vb{s}\\|$: $\\vb{x}$ y $\\vb{z}$ siguen lejos uno de otro. Subir $\\rho$ los obliga a ponerse de acuerdo.' };
    if (!adaptive && sk > MU * rk) return { tone: 'warn' as const, text: en ? '$\\|\\vb{s}\\| \\gg \\|\\vb{r}\\|$: $\\vb{x}$ and $\\vb{z}$ agree but move slowly toward the optimum. Lowering $\\rho$ frees them.' : '$\\|\\vb{s}\\| \\gg \\|\\vb{r}\\|$: $\\vb{x}$ y $\\vb{z}$ coinciden pero avanzan a pasitos hacia el óptimo. Bajar $\\rho$ los suelta.' };
    return null;
  })();

  // construcción geométrica del subpaso actual
  let construction: ReactNode = null;
  if (phase === 0) {
    const w = sub(traj.zs[it - 1], uPrev);
    construction = (
      <>
        <PointMark at={w} color="var(--ink-3)" r={4.5} hollow />
        <Label at={w} tex="\vb{z}^k - \vb{u}^k" offset={[-14, 8]} color="var(--ink-3)" size={12} />
        <Arrow from={w} to={x} color={ROLE.u} width={1.75} dashed />
      </>
    );
  } else if (phase === 1) {
    const v = add(x, uPrev);
    construction = (
      <>
        <PointMark at={v} color="var(--ink-3)" r={4.5} hollow />
        <Label at={v} tex="\vb{x}^{k+1} + \vb{u}^k" offset={[8, -24]} color="var(--ink-3)" size={12} />
        <Arrow from={v} to={z} color={ROLE.e1} width={1.75} dashed />
      </>
    );
  } else if (phase === 2) {
    construction = <Arrow from={z} to={x} color={ROLE.w} width={2} />;
  }

  const boxPoly: Vec2[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const l1Level = Math.abs(SOL.l1[0]) + Math.abs(SOL.l1[1]);
  const diamond: Vec2[] = [
    [l1Level, 0],
    [0, l1Level],
    [-l1Level, 0],
    [0, -l1Level],
    [l1Level, 0],
  ];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setG('box');
        setLogRho(-1);
        setAdaptive(false);
        stepper.reset();
      }}
      hint={en ? "Advance one substep at a time and see what each update moves. Then vary $\\rho$ and compare the residual curves." : "Avanza subpaso a subpaso y mira qué mueve cada actualización. Después barre $\\rho$ y compara las dos curvas de residuos."}
      controls={
        <>
          <Segmented
            label={en ? "Term g" : "Término g"}
            value={g}
            options={[
              { value: 'box', label: en ? 'Box [−1, 1]²' : 'Caja [−1, 1]²' },
              { value: 'l1', label: 'λ‖z‖₁' },
            ]}
            onChange={(v) => {
              setG(v);
              stepper.reset();
            }}
          />
          <Slider label={en ? "Initial $\\rho$ (logarithmic scale)" : "$\\rho$ inicial (escala logarítmica)"} value={logRho} min={-2} max={2} step={0.05} onChange={setLogRho} format={(v) => fmtRho(10 ** v)} color={ROLE.v} />
          <Toggle label={en ? "Adaptive $\\rho$ (residual balancing)" : "$\\rho$ adaptativo (balance de residuos)"} checked={adaptive} onChange={setAdaptive} color={ROLE.v} />
          <Player locale={locale} stepper={stepper} label={(st) => (st === 0 ? (en ? 'start' : 'inicio') : `k = ${Math.ceil(st / 3)}, ${['x', 'z', 'u'][(st - 1) % 3]}`)} />
        </>
      }
      readouts={
        <>
          {phase >= 0 ? (
            <Callout tone="info">
              <RichText text={en ? phaseEn[phase] : PHASE_TEXT[phase]} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? "Start: $\\vb{z}^0 = (-1, -1)$ and $\\vb{u}^0 = \\vb{0}$. Press play or advance one substep." : "Inicio: $\\vb{z}^0 = (-1, -1)$ y $\\vb{u}^0 = \\vb{0}$. Pulsa reproducir o avanza un subpaso."} />
            </Callout>
          )}
          <Readout label={en ? "$\\rho$ on this iteration" : "$\\rho$ en esta iteración"} value={fmtRho(rhoNow)} />
          <Readout label={en ? "Primal residual $\\|\\vb{x}^k - \\vb{z}^k\\|$" : "Residuo primal $\\|\\vb{x}^k - \\vb{z}^k\\|$"} value={Number.isFinite(rk) ? sci(rk, 2) : '·'} color={ROLE.w} />
          <Readout label={en ? "Dual residual $\\rho\\|\\vb{z}^k - \\vb{z}^{k-1}\\|$" : "Residuo dual $\\rho\\|\\vb{z}^k - \\vb{z}^{k-1}\\|$"} value={Number.isFinite(sk) ? sci(sk, 2) : '·'} color={ROLE.e2} />
          <Readout label="$f(\vb{x}) + g(\vb{z}) - p^\star$" value={sci(gap, 2)} />
          <Readout label={en ? "Iterations to $10^{-6}$" : "Iteraciones hasta $10^{-6}$"} value={full.iters >= MAXIT ? `> ${MAXIT}` : String(full.iters)} emphasis />
          <Readout label={en ? "Best fixed $\\rho$ on chart" : "Mejor $\\rho$ fijo de la gráfica"} value={`${fmtRho(bestFixed[0])} (${bestFixed[1]} it.)`} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-2.1, 2.9]} y={[-1.7, 2.4]} height={narrow ? 300 : 380} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "ADMM iterates over contours of f" : "Iterados de ADMM sobre las curvas de nivel de f"}>
            <Contours f={F} levels={levels} color="var(--seq-300)" width={1} resolution={narrow ? 100 : 140} />
            {g === 'box' ? <Polygon points={boxPoly} fill={ROLE.e1} fillOpacity={0.1} stroke={ROLE.e1} width={1.5} /> : <Curve points={diamond} color={ROLE.e1} width={1.25} dashed opacity={0.8} />}
            <PointMark at={P} color="var(--ink-3)" r={3.5} hollow />
            <Label at={P} tex="\vb{p}" offset={[8, -22]} color="var(--ink-3)" />
            <Curve points={traj.xs.slice(1, it + 1)} color={ROLE.u} width={1} opacity={0.45} />
            <Curve points={traj.zs.slice(0, phase === 0 ? it : it + 1)} color={ROLE.e1} width={1} opacity={0.45} />
            {construction}
            <PointMark at={SOL[g]} color="var(--ink)" r={6} hollow />
            {it > 0 && <Segment from={x} to={z} color={ROLE.w} width={1} dashed opacity={0.7} />}
            {it > 0 && <PointMark at={x} color={ROLE.u} r={5.5} />}
            <PointMark at={z} color={ROLE.e1} r={5.5} />
            {it > 0 && <Label at={x} tex="\vb{x}" offset={[8, -24]} color={ROLE.u} />}
            <Label at={z} tex="\vb{z}" offset={[-18, 4]} color={ROLE.e1} />
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? '$\\vb{x}^k$ ($f$ block)' : '$\\vb{x}^k$ (bloque de $f$)', color: ROLE.u, kind: 'dot' },
                { label: en ? '$\\vb{z}^k$ ($g$ block)' : '$\\vb{z}^k$ (bloque de $g$)', color: ROLE.e1, kind: 'dot' },
                { label: en ? 'optimum' : 'óptimo', color: 'var(--ink)', kind: 'dot' },
                { label: g === 'box' ? (en ? 'box $[-1, 1]^2$' : 'caja $[-1, 1]^2$') : (en ? 'diamond $\\|\\vb{z}\\|_1 = \\|\\vb{z}^\\star\\|_1$' : 'rombo $\\|\\vb{z}\\|_1 = \\|\\vb{z}^\\star\\|_1$'), color: ROLE.e1, kind: g === 'box' ? 'area' : 'dash' },
                { label: en ? 'contours of $f$' : 'curvas de nivel de $f$', color: 'var(--seq-300)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.5rem' }}>
          <LineChart
            height={narrow ? 200 : 210}
            marker={it > 0 ? it : undefined}
            series={[
              { name: 'primal ‖r‖', points: rSeries, color: ROLE.w },
              { name: 'dual ‖s‖', points: sSeries, color: ROLE.e2 },
            ]}
            x={{ label: en ? 'iteration k' : 'iteración k', domain: [1, K] }}
            y={{ log: true, domain: [1e-8, 10] }}
          />
          <LineChart
            height={narrow ? 200 : 210}
            marker={rho0}
            series={[
              { name: en ? 'fixed ρ' : 'ρ fijo', points: SWEEP[g].fixed, color: ROLE.v },
              { name: en ? 'adaptive ρ' : 'ρ adaptativo', points: SWEEP[g].adapt, color: 'var(--ink-3)', dashed: true },
            ]}
            x={{ label: en ? 'ρ (initial)' : 'ρ (inicial)', log: true, domain: [0.01, 100] }}
            y={{ label: en ? 'iterations to 10⁻⁶' : 'iteraciones hasta 10⁻⁶', log: true, domain: [5, MAXIT] }}
          />
        </div>
      </div>
    </Widget>
  );
}
