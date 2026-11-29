import { useMemo, useState } from 'react';
import { Widget, Plot, Contours, Curve, PointMark, Slider, Readout, Callout, RichText, LineChart, Player, useStepper, Toggle, Legend, num, rng, useNarrow } from '@/widgets/kit';
import { useMounted } from './lib';

/*
  Interactivo 4 de m06-l27: sin programa de tasa.
  Pregunta: ¿puede un método sin horizonte igualar, en cada instante, a un coseno ajustado para acabar justo ahí?
  Cuadrática ruidosa f(w) = ½(h₁ w₁² + h₂ w₂²), gradiente con ruido gaussiano de desviación σ por coordenada.
  Schedule-free SGD (Defazio et al., 2024):
     y_t = (1 − β) z_t + β x_t,   z_{t+1} = z_t − γ ∇f(y_t; ξ_t),   x_{t+1} = (1 − c_{t+1}) x_t + c_{t+1} z_{t+1},  c = 1/(t+1).
  Las curvas de E[f(x_t)] − f* son exactas: la dinámica es lineal y gaussiana por coordenada, así que media y
  covarianza de (z, x) se propagan sin muestrear. Los cosenos con horizonte T usan su mejor η₀ (rejilla) para acabar
  en T. La trayectoria del plano es una sola realización con semilla fija.
*/

const H = [1, 0.04];
const W0 = [2, 6];
const SIG = 0.5;
const TMAX = 1000;
const HORIZONS = [100, 300, 1000];
const HCOL = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];

function sfExpected(gamma: number, beta: number): number[] {
  const out = new Array(TMAX + 1).fill(0);
  H.forEach((h, idx) => {
    let mz = W0[idx];
    let mx = W0[idx];
    let szz = 0;
    let szx = 0;
    let sxx = 0;
    out[0] += 0.5 * h * W0[idx] * W0[idx];
    for (let t = 1; t <= TMAX; t++) {
      const c = 1 / (t + 1);
      const a = 1 - gamma * h * (1 - beta);
      const b = -gamma * h * beta;
      // z' = a z + b x − γ ξ ;  x' = (1 − c) x + c z' = c a z + ((1 − c) + c b) x − c γ ξ
      const m00 = a;
      const m01 = b;
      const m10 = c * a;
      const m11 = 1 - c + c * b;
      const n0 = -gamma;
      const n1 = -c * gamma;
      const nz = m00 * mz + m01 * mx;
      const nx = m10 * mz + m11 * mx;
      const s00 = m00 * m00 * szz + 2 * m00 * m01 * szx + m01 * m01 * sxx + SIG * SIG * n0 * n0;
      const s01 = m00 * m10 * szz + (m00 * m11 + m01 * m10) * szx + m01 * m11 * sxx + SIG * SIG * n0 * n1;
      const s11 = m10 * m10 * szz + 2 * m10 * m11 * szx + m11 * m11 * sxx + SIG * SIG * n1 * n1;
      mz = nz;
      mx = nx;
      szz = s00;
      szx = s01;
      sxx = s11;
      out[t] += 0.5 * h * (mx * mx + sxx);
    }
  });
  return out;
}

const cosEta = (eta0: number, t: number, T: number) => (t <= T ? eta0 * 0.5 * (1 + Math.cos((Math.PI * (t - 1)) / T)) : 0);

function sgdExpected(etaAt: (t: number) => number): number[] {
  const out = new Array(TMAX + 1).fill(0);
  H.forEach((h, idx) => {
    let m = W0[idx];
    let v = 0;
    out[0] += 0.5 * h * m * m;
    for (let t = 1; t <= TMAX; t++) {
      const e = etaAt(t);
      m = (1 - e * h) * m;
      v = (1 - e * h) * (1 - e * h) * v + e * e * SIG * SIG;
      out[t] += 0.5 * h * (m * m + v);
    }
  });
  return out;
}

function tunedCosines() {
  return HORIZONS.map((T) => {
    let best = { eta: 0.1, f: Infinity, curve: [] as number[] };
    for (let le = -1.5; le <= 0.31; le += 0.05) {
      const eta = Math.pow(10, le);
      const c = sgdExpected((t) => cosEta(eta, t, T));
      if (c[T] < best.f) best = { eta, f: c[T], curve: c };
    }
    return { T, eta: best.eta, curve: best.curve };
  });
}

function sample(gamma: number, beta: number) {
  const r = rng(2024);
  const z = W0.slice();
  const x = W0.slice();
  const Z: [number, number][] = [[z[0], z[1]]];
  const X: [number, number][] = [[x[0], x[1]]];
  const Y: [number, number][] = [[x[0], x[1]]];
  for (let t = 1; t <= TMAX; t++) {
    const y = [0, 1].map((i) => (1 - beta) * z[i] + beta * x[i]);
    Y.push([y[0], y[1]]);
    const c = 1 / (t + 1);
    for (let i = 0; i < 2; i++) {
      z[i] -= gamma * (H[i] * y[i] + SIG * r.normal());
      x[i] = (1 - c) * x[i] + c * z[i];
    }
    Z.push([z[0], z[1]]);
    X.push([x[0], x[1]]);
  }
  return { Z, X, Y };
}

const fmt = (v: number) => (v >= 0.01 ? num(v, 4) : v.toExponential(2).replace('-', '−'));
const clampP = (p: [number, number]): [number, number] => [Math.max(-4.5, Math.min(4.5, p[0])), Math.max(-5, Math.min(8, p[1]))];

export default function ScheduleFree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [gamma, setGamma] = useState(1.2);
  const [beta, setBeta] = useState(0.5);
  const [showConst, setShowConst] = useState(true);
  const narrow = useNarrow();
  const mounted = useMounted();

  const cos = useMemo(() => tunedCosines(), []);
  const sf = useMemo(() => sfExpected(gamma, beta), [gamma, beta]);
  const cst = useMemo(() => sgdExpected(() => gamma), [gamma]);
  const traj = useMemo(() => (mounted ? sample(gamma, beta) : null), [mounted, gamma, beta]);

  // pasos en escala logarítmica para el reproductor
  const frames = useMemo(() => {
    const f: number[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = Math.round(Math.pow(TMAX, i / 60));
      if (!f.length || t !== f[f.length - 1]) f.push(t);
    }
    return f;
  }, []);
  const stepper = useStepper(frames.length, { interval: 90, startAtEnd: true });
  const t = frames[Math.min(stepper.step, frames.length - 1)] ?? 1;

  const reset = () => {
    setGamma(1.2);
    setBeta(0.5);
    setShowConst(true);
    stepper.setPlaying(false);
    stepper.setStep(frames.length - 1);
  };

  const pts = (c: number[]) => c.map((v, i) => [i, v] as [number, number]).filter(([i]) => i >= 1);
  const series = [
    { name: 'schedule-free, $x_t$', color: 'var(--viz-5)', points: pts(sf) },
    ...cos.map((c, i) => ({ name: (en ? `cosine, $T = ${c.T}$` : `coseno, $T = ${c.T}$`), color: HCOL[i], dashed: true, points: pts(c.curve) })),
    ...(showConst ? [{ name: (en ? "Constant SGD, $\\eta = \\gamma$" : 'SGD constante, $\\eta = \\gamma$'), color: 'var(--ink-3)', points: pts(cst) }] : []),
  ];

  const bestCos = Math.min(...cos.map((c) => c.curve[t]));
  const ratio = sf[t] / bestCos;
  const status =
    ratio < 1.25
      ? { tone: 'good' as const, text: (en ? `At $t = ${t}$, schedule-free error is $\\times${num(ratio, 2)}$ that of the best of the three cosines, without fixing any horizon.` : `En $t = ${t}$, el error de schedule-free es $\\times${num(ratio, 2)}$ el del mejor de los tres cosenos, sin haber fijado ningún horizonte.`) }
      : { tone: 'warn' as const, text: (en ? `At $t = ${t}$, schedule-free error is $\\times${num(ratio, 2)}$ that of the best cosine. With $\\gamma$ small the average drags the starting point; with $\\beta \\to 1$ the gradient is evaluated near a slowly moving average, $z_t$ overshoots and the average oscillates. On this quadratic, $\\gamma$ large and $\\beta$ moderate work well.` : `En $t = ${t}$, el error de schedule-free es $\\times${num(ratio, 2)}$ el del mejor coseno. Con $\\gamma$ pequeño el promedio arrastra el punto de partida; con $\\beta \\to 1$ el gradiente se evalúa cerca de un promedio que se mueve despacio, $z_t$ se pasa de largo y la media oscila. En esta cuadrática funcionan $\\gamma$ grande y $\\beta$ moderado.`) };

  const k = traj ? t : 0;
  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Play and stop training at any $t$: compare the error of each method in the readouts. Move $\\gamma$ and $\\beta$." : String.raw`Reproduce y detén el entrenamiento en cualquier $t$: compara en las lecturas el error de cada método. Mueve $\gamma$ y $\beta$.`}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={() => `t = ${t}`} />
          <Slider label={en ? "Step size $\\gamma$" : String.raw`Paso $\gamma$`} value={gamma} min={0.1} max={1.6} step={0.05} onChange={setGamma} format={(v) => num(v, 2)} color="var(--viz-5)" />
          <Slider label={en ? "Interpolation $\\beta$" : String.raw`Interpolación $\beta$`} value={beta} min={0} max={0.98} step={0.02} onChange={setBeta} format={(v) => num(v, 2)} color="var(--viz-5)" />
          <Toggle label={en ? "SGD with constant step size" : "SGD con paso constante"} checked={showConst} onChange={setShowConst} />
        </>
      }
      readouts={
        <>
          <Readout label={`Schedule-free: $\\E[f(x_t)] - f^\\star$`} value={fmt(sf[t])} color="var(--viz-5)" emphasis />
          {cos.map((c, i) => (
            <Readout key={c.T} label={(en ? `Cosine $T = ${c.T}$` : `Coseno $T = ${c.T}$`)} value={fmt(c.curve[t])} color={HCOL[i]} />
          ))}
          {showConst && <Readout label={en ? "Constant SGD" : "SGD constante"} value={fmt(cst[t])} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.8fr) minmax(0, 1.2fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text={en ? "One realization: $z_t$ (gradient), $y_t$ (evaluation), $x_t$ (average)" : "Una realización: $z_t$ (gradiente), $y_t$ (evaluación), $x_t$ (promedio)"} />
          </div>
          <Plot x={[-4.5, 4.5]} y={[-5, 8]} equal={false} height={narrow ? 240 : 300} grid={false} ticks={false} ariaLabel={en ? "Quadratic contours and the three schedule-free sequences" : "Curvas de nivel de la cuadrática y las tres sucesiones de schedule-free"}>
            <Contours f={(a, b) => 0.5 * (H[0] * a * a + H[1] * b * b)} levels={[0.05, 0.2, 0.5, 1, 2, 4]} color="var(--ink-3)" width={0.8} />
            {traj && (
              <>
                <Curve points={traj.Z.slice(Math.max(0, k - 40), k + 1).map(clampP)} color="var(--viz-1)" width={1} opacity={0.55} />
                <Curve points={traj.Y.slice(Math.max(0, k - 40), k + 1).map(clampP)} color="var(--viz-4)" width={1.3} opacity={0.8} />
                <Curve points={traj.X.slice(0, k + 1).map(clampP)} color="var(--viz-5)" width={2.4} />
                <PointMark at={clampP(traj.Z[k])} color="var(--viz-1)" r={4} />
                <PointMark at={clampP(traj.Y[k])} color="var(--viz-4)" r={4} />
                <PointMark at={clampP(traj.X[k])} color="var(--viz-5)" r={5.5} />
              </>
            )}
            <PointMark at={[0, 0]} color="var(--ink-2)" r={4} hollow />
          </Plot>
          <Legend
            items={[
              { label: '$z_t$', color: 'var(--viz-1)', kind: 'line' },
              { label: '$y_t$', color: 'var(--viz-4)', kind: 'line' },
              { label: '$x_t$', color: 'var(--viz-5)', kind: 'line' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text={en ? "Expected error $\\E[f] - f^\\star$ (exact), logarithmic scales" : String.raw`Error esperado $\E[f] - f^\star$ (exacto), escalas logarítmicas`} />
          </div>
          <LineChart height={narrow ? 260 : 300} series={series} marker={t} endDots={false} x={{ label: (en ? "step t" : 'paso t'), log: true, domain: [1, TMAX] }} y={{ log: true, domain: [1e-3, 3] }} />
        </div>
      </div>
    </Widget>
  );
}
