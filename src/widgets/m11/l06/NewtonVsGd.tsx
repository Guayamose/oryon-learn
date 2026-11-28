import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  Draggable,
  PointMark,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  num,
  rng,
} from '@/widgets/kit';
import { sigmoid, logLoss, sci, type Pt } from './lib';

/*
  Interactivo 3 de m11-l06: Newton frente a gradiente.
  Pregunta: ¿por qué Newton (IRLS) converge en un puñado de iteraciones y el gradiente necesita miles?
  Modelo explícito: n = 50, xᵢ = 5 + 1.3·N(0, 1), yᵢ ~ Bern(σ(−7.5 + 1.5 xᵢ)), generado con rng(7). Parámetros θ = (b, w)
  de σ(b + w x). Curvas de nivel de la pérdida media f(θ) y trayectorias de: descenso por gradiente con η = 1/L,
  L = λmax(AᵀA)/(4n); Newton puro o con búsqueda lineal hacia atrás (Armijo); y SGD de un ejemplo por paso con
  ηₜ = η₀/(1 + t/n), η₀ = 1/maxᵢ(‖aᵢ‖²/4), dibujado una vez por época (n pasos). Con «estandarizar x» se usa
  (x − x̄)/s y las curvas de nivel se vuelven casi circulares. f* se obtiene con 60 iteraciones de Newton amortiguado.
*/

const N = 50;
const T_MAX = 20000;
const FLOOR = 1e-14;
/** Iteraciones que se muestran: 0..12 una a una y después espaciadas logarítmicamente hasta T_MAX. */
const KS: number[] = (() => {
  const s = new Set<number>();
  for (let k = 0; k <= 12; k++) s.add(k);
  for (let j = 0; j <= 40; j++) s.add(Math.round(12 * (T_MAX / 12) ** (j / 40)));
  return [...s].sort((a, b) => a - b);
})();
const K = KS.length - 1;

const DATA = (() => {
  const r = rng(7);
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < N; i++) {
    const xi = 5 + 1.3 * r.normal();
    x.push(xi);
    y.push(r.uniform() < sigmoid(-7.5 + 1.5 * xi) ? 1 : 0);
  }
  const mean = x.reduce((a, b) => a + b, 0) / N;
  const sd = Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / N);
  return { x, y, mean, sd };
})();

type Th = Pt; // (b, w)

function makeProblem(standardize: boolean) {
  const xs = DATA.x.map((v) => (standardize ? (v - DATA.mean) / DATA.sd : v));
  const y = DATA.y;
  const f = (t: Th) => {
    let s = 0;
    for (let i = 0; i < N; i++) s += logLoss(t[0] + t[1] * xs[i], y[i]);
    return s / N;
  };
  const gradHess = (t: Th) => {
    let g0 = 0, g1 = 0, h00 = 0, h01 = 0, h11 = 0;
    for (let i = 0; i < N; i++) {
      const p = sigmoid(t[0] + t[1] * xs[i]);
      const r = p - y[i];
      const wt = p * (1 - p);
      g0 += r / N;
      g1 += (r * xs[i]) / N;
      h00 += wt / N;
      h01 += (wt * xs[i]) / N;
      h11 += (wt * xs[i] * xs[i]) / N;
    }
    return { g: [g0, g1] as Th, H: [h00, h01, h11] };
  };
  // L = λmax(AᵀA / n) / 4
  let a = 0, bb = 0, c = 0, lmaxI = 0;
  for (const v of xs) {
    a += 1 / N;
    bb += v / N;
    c += (v * v) / N;
    lmaxI = Math.max(lmaxI, (1 + v * v) / 4);
  }
  const L = ((a + c) / 2 + Math.sqrt(((a - c) / 2) ** 2 + bb * bb)) / 4;
  const newtonStep = (t: Th, damped: boolean): Th => {
    const { g, H } = gradHess(t);
    const det = H[0] * H[2] - H[1] * H[1];
    if (!(det > 1e-300)) return [NaN, NaN];
    const d: Th = [(H[2] * g[0] - H[1] * g[1]) / det, (-H[1] * g[0] + H[0] * g[1]) / det];
    if (!damped) return [t[0] - d[0], t[1] - d[1]];
    const f0 = f(t);
    const slope = g[0] * d[0] + g[1] * d[1];
    let s = 1;
    while (s > 1e-10 && f([t[0] - s * d[0], t[1] - s * d[1]]) > f0 - 1e-4 * s * slope) s /= 2;
    return [t[0] - s * d[0], t[1] - s * d[1]];
  };
  // óptimo
  let opt: Th = [0, 0];
  for (let k = 0; k < 60; k++) opt = newtonStep(opt, true);
  const fStar = f(opt);
  return { xs, f, gradHess, L, lmaxI, newtonStep, opt, fStar };
}

export default function NewtonVsGd({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [std, setStd] = useState(false);
  const [damped, setDamped] = useState(true);
  const [start, setStart] = useState<Th>([0, 0]);
  const stepper = useStepper(K + 1, { interval: 260, startAtEnd: true });
  const k = stepper.step;

  const P = useMemo(() => makeProblem(std), [std]);
  const dom = std ? { x: [-3.5, 3.5] as Pt, y: [-1.5, 4.5] as Pt } : { x: [-13, 3] as Pt, y: [-0.8, 2.8] as Pt };

  const runs = useMemo(() => {
    const err = (t: Th) => {
      const v = P.f(t) - P.fStar;
      return Number.isFinite(v) ? Math.max(FLOOR, v) : NaN;
    };
    // gradiente: instantáneas en las iteraciones KS
    const gd: Th[] = [start];
    let t = start;
    let gdHit = P.f(start) - P.fStar < 1e-6 ? 0 : -1;
    const eta = 1 / P.L;
    let j = 1;
    for (let i = 1; i <= T_MAX; i++) {
      const { g } = P.gradHess(t);
      t = [t[0] - eta * g[0], t[1] - eta * g[1]];
      if (i === KS[j]) {
        gd.push(t);
        j++;
      }
      if (gdHit < 0 && P.f(t) - P.fStar < 1e-6) gdHit = i;
    }
    // Newton (después de 12 pasos ya no cambia nada que se vea)
    const nt: Th[] = [start];
    t = start;
    let ntHit = P.f(start) - P.fStar < 1e-6 ? 0 : -1;
    let diverged = false;
    for (let i = 1; i <= K; i++) {
      for (let s = KS[i - 1]; s < KS[i] && s < 40; s++) {
        if (diverged) break;
        t = P.newtonStep(t, damped);
        if (!Number.isFinite(t[0]) || Math.hypot(t[0], t[1]) > 1e4) diverged = true;
        if (!diverged && ntHit < 0 && P.f(t) - P.fStar < 1e-6) ntHit = s + 1;
      }
      nt.push(t);
    }
    // SGD: épocas de N pasos; instantánea al final de las épocas KS
    const r = rng(11);
    const sg: Th[] = [start];
    t = start;
    const eta0 = 1 / P.lmaxI;
    let step = 0;
    j = 1;
    for (let e = 1; e <= T_MAX; e++) {
      for (let q = 0; q < N; q++) {
        const i = Math.floor(r.uniform() * N);
        const p = sigmoid(t[0] + t[1] * P.xs[i]);
        const res = p - DATA.y[i];
        const et = eta0 / (1 + step / N);
        t = [t[0] - et * res, t[1] - et * res * P.xs[i]];
        step++;
      }
      if (e === KS[j]) {
        sg.push(t);
        j++;
      }
    }
    const series = (pts: Th[]) =>
      pts
        .map((q, i) => [KS[i], err(q)] as [number, number])
        .filter((q) => q[0] >= 1 && Number.isFinite(q[1]));
    return { gd, nt, sg, gdHit, ntHit, diverged, errGd: series(gd), errNt: series(nt), errSg: series(sg) };
  }, [P, start, damped]);

  const levels = useMemo(() => {
    const out: number[] = [];
    for (let e = -4; e <= 1.5; e += 0.5) out.push(P.fStar + 10 ** e);
    return out;
  }, [P]);

  const clip = (pts: Th[]) => pts.filter((q) => Number.isFinite(q[0]) && Math.abs(q[0]) < 200 && Math.abs(q[1]) < 200);
  const cur = (pts: Th[]) => pts[Math.min(k, pts.length - 1)];
  const errAt = (pts: Th[]) => {
    const q = cur(pts);
    const v = P.f(q) - P.fStar;
    if (!Number.isFinite(v)) return '∞';
    return v < FLOOR ? '< 1e−14' : sci(v);
  };
  const H0 = P.gradHess(P.opt).H;
  const ev1 = (H0[0] + H0[2]) / 2 + Math.sqrt(((H0[0] - H0[2]) / 2) ** 2 + H0[1] ** 2);
  const ev2 = (H0[0] + H0[2]) / 2 - Math.sqrt(((H0[0] - H0[2]) / 2) ** 2 + H0[1] ** 2);

  const C_GD = 'var(--viz-1)';
  const C_NT = 'var(--viz-5)';
  const C_SG = 'var(--viz-4)';
  const label = std ? ["b'", "w'"] : ['b', 'w'];

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setStd(false);
        setDamped(true);
        setStart([0, 0]);
        stepper.setPlaying(false);
        stepper.setStep(K);
      }}
      hint={en ? "Play the iterations and drag the starting point. Standardize x and disable Newton line search from a distant point." : "Reproduce las iteraciones y arrastra el punto de partida. Estandariza x y quita la búsqueda lineal a Newton desde un punto lejano."}
      controls={
        <>
          <Player stepper={stepper} label={(s) => `k = ${KS[s].toLocaleString(en ? 'en-US' : 'es-ES')}`} />
          <Toggle
            label={en ? "Standardize $x$" : "Estandarizar $x$"}
            checked={std}
            onChange={(v) => {
              setStd(v);
              setStart([0, 0]);
            }}
            color="var(--viz-3)"
          />
          <Toggle label={en ? "Newton with line search" : "Newton con búsqueda lineal"} checked={damped} onChange={setDamped} color={C_NT} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration $k$" : "Iteración $k$"} value={KS[k].toLocaleString(en ? 'en-US' : 'es-ES')} />
          <Readout label={en ? "$f - f^\\star$: gradient descent" : "$f - f^\\star$: gradiente"} value={errAt(runs.gd)} color={C_GD} />
          <Readout label="$f - f^\star$: Newton" value={runs.diverged ? (en ? 'diverges' : 'diverge') : errAt(runs.nt)} color={C_NT} emphasis />
          <Readout label={en ? "$f - f^\\star$: SGD (epochs)" : "$f - f^\\star$: SGD (épocas)"} value={errAt(runs.sg)} color={C_SG} />
          <Readout label={en ? "Iterations to $10^{-6}$ (gradient and Newton)" : "Iteraciones hasta $10^{-6}$ (gradiente y Newton)"} value={`${runs.gdHit < 0 ? '> 20 000' : runs.gdHit.toLocaleString(en ? 'en-US' : 'es-ES')} ${en ? 'and' : 'y'} ${runs.ntHit < 0 ? (en ? 'never' : 'nunca') : runs.ntHit}`} />
          <Readout label={en ? "Hessian $\\kappa$ at the optimum" : "$\\kappa$ de la hessiana en el óptimo"} value={num(ev1 / ev2, 0)} />
          {runs.diverged && (
            <Callout tone="warn">
              <RichText text={en ? "Pure Newton diverges: far from the optimum, $p_i$ saturate, $\\mat{W} \\approx \\mat{0}$ and the step is huge. Line search prevents this." : "Newton puro diverge: lejos del óptimo las $p_i$ están saturadas, $\\mat{W} \\approx \\mat{0}$ y el paso es enorme. La búsqueda lineal lo evita."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.05fr) minmax(0, 0.95fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={dom.x} y={dom.y} equal={false} height={narrow ? 280 : 320} grid="major" ticks xLabel={label[0]} yLabel={label[1]} margin={{ left: 34, bottom: 30 }} ariaLabel={en ? "Logistic loss contours in parameter space and paths of the three methods" : "Curvas de nivel de la pérdida logística en el plano de parámetros y trayectorias de los tres métodos"}>
            <Contours f={(b, w) => P.f([b, w])} levels={levels} color="var(--ink-3)" width={0.9} resolution={110} />
            <Curve points={clip(runs.sg.slice(0, k + 1))} color={C_SG} width={1.6} />
            <Curve points={clip(runs.gd.slice(0, k + 1))} color={C_GD} width={2} />
            <Curve points={clip(runs.nt.slice(0, k + 1))} color={C_NT} width={2.2} />
            {clip(runs.nt.slice(0, k + 1)).map((q, i) => (
              <PointMark key={i} at={q} color={C_NT} r={3} />
            ))}
            <PointMark at={P.opt} color="var(--ink)" r={4} hollow />
            <Draggable
              value={start}
              onChange={(p) => {
                setStart([Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]);
                stepper.setPlaying(false);
              }}
              constrain={(p) => [Math.min(dom.x[1], Math.max(dom.x[0], p[0])), Math.min(dom.y[1], Math.max(dom.y[0], p[1]))]}
              color="var(--ink-2)"
              r={6}
              label="\theta_0"
              labelOffset={[8, -16]}
              name={en ? "starting point" : "punto de partida"}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 220 : 300}
            marker={Math.max(1, KS[k])}
            series={[
              { name: (en ? 'gradient descent' : 'gradiente'), points: runs.errGd, color: C_GD },
              { name: runs.diverged ? 'Newton (diverge)' : 'Newton', points: runs.diverged ? [] : runs.errNt, color: C_NT },
              { name: (en ? 'SGD (per epoch)' : 'SGD (por época)'), points: runs.errSg, color: C_SG },
            ]}
            x={{ label: (en ? 'iteration k (SGD: epochs of n steps)' : 'iteración k (SGD: épocas de n pasos)'), log: true, domain: [1, T_MAX] }}
            y={{ label: 'f(θ_k) − f*', log: true, domain: [FLOOR, 10] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: (en ? 'gradient descent, $\\eta = 1/L$' : 'gradiente, $\\eta = 1/L$'), color: C_GD, kind: 'line' },
            { label: damped ? (en ? 'Newton (IRLS) with line search' : 'Newton (IRLS) con búsqueda lineal') : (en ? 'Pure Newton (IRLS)' : 'Newton (IRLS) puro'), color: C_NT, kind: 'line' },
            { label: (en ? 'SGD, one sample per step' : 'SGD, una muestra por paso'), color: C_SG, kind: 'line' },
            { label: (en ? 'optimum $\\hat\\theta$ (hollow circle); draggable $\\theta_0$' : 'óptimo $\\hat\\theta$ (círculo hueco); $\\theta_0$, arrastrable'), color: 'var(--ink)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
