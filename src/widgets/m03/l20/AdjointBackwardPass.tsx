import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Arrow,
  Slider,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { rk4N, Dots, Dot, PlotText, clipPath, sci, fixed } from './lib';

/*
  Interactivo 2 de m03-l20: el pase hacia atrás del adjunto.
  Pregunta: ¿cómo obtiene el método adjunto dL/dθ sin guardar la trayectoria, y cuándo falla?
  Modelo: z' = A(θ)(z − c) con A = [[−k, −θ], [θ, −k]] (espiral que cae hacia c), pérdida L = ½‖z(T) − z*‖².
  Fase 1: RK4 hacia delante. Backprop a través del integrador guarda cada estado; el adjunto solo z(T).
  Fase 2: el sistema aumentado (z, a, g) se integra de T a 0: z se reconstruye hacia atrás, a(t) = ∂L/∂z(t)
  y g acumula ∫ aᵀ ∂f/∂θ. Con k grande la dinámica contrae hacia delante y expande hacia atrás: los errores de
  redondeo de z(T) se amplifican por e^{kT} y el gradiente se estropea (sobre todo en float32, como en PyTorch).
*/

const T = 3;
const C: Vec2 = [0.5, 0.25];
const Z0: Vec2 = [2.3, 0.1];
const ZSTAR: Vec2 = [0.75, -0.2];
const FRAMES = 60; // 30 hacia delante y 30 hacia atrás

type Prec = 'f32' | 'f64';

interface Run {
  fwd: Vec2[]; // estados hacia delante (float de la precisión elegida)
  rec: Vec2[]; // estados reconstruidos hacia atrás, rec[i] ≈ z(t_i)
  adj: Vec2[]; // adjunto a(t_i)
  g: number[]; // gradiente acumulado g(t_i) = ∫_{t_i}^T aᵀ ∂f/∂θ
  gDisc: number; // gradiente exacto del modelo discretizado (backprop a través de RK4, en float64)
  gCont: number; // gradiente exacto de la EDO (fórmula cerrada)
}

function simulate(k: number, theta: number, N: number, prec: Prec): Run {
  const R = prec === 'f32' ? Math.fround : (x: number) => x;
  const h = T / N;
  // z' = A (z − c)
  const F = (u: number[]) => {
    const dx = R(u[0] - C[0]);
    const dy = R(u[1] - C[1]);
    return [R(R(-k * dx) - R(theta * dy)), R(R(theta * dx) - R(k * dy))];
  };
  const fwd: Vec2[] = [[R(Z0[0]), R(Z0[1])]];
  let u = [R(Z0[0]), R(Z0[1])];
  for (let i = 0; i < N; i++) {
    u = rk4N(F, u, R(h), R);
    fwd.push([u[0], u[1]]);
  }
  // sistema aumentado hacia atrás: z' = A(z − c), a' = −Aᵀ a, g' = −aᵀ J (z − c), J = [[0, −1], [1, 0]]
  const G = (v: number[]) => {
    const dx = R(v[0] - C[0]);
    const dy = R(v[1] - C[1]);
    const ax = v[2];
    const ay = v[3];
    return [
      R(R(-k * dx) - R(theta * dy)),
      R(R(theta * dx) - R(k * dy)),
      // −Aᵀ a con Aᵀ = [[−k, θ], [−θ, −k]]
      R(R(k * ax) - R(theta * ay)),
      R(R(theta * ax) + R(k * ay)),
      // −aᵀ J (z − c) = −(ax·(−dy) + ay·dx)
      R(R(ax * dy) - R(ay * dx)),
    ];
  };
  const zT = fwd[N];
  let v = [zT[0], zT[1], R(zT[0] - ZSTAR[0]), R(zT[1] - ZSTAR[1]), 0];
  const rec: Vec2[] = new Array(N + 1);
  const adj: Vec2[] = new Array(N + 1);
  const g: number[] = new Array(N + 1);
  rec[N] = [v[0], v[1]];
  adj[N] = [v[2], v[3]];
  g[N] = 0;
  for (let i = N; i > 0; i--) {
    v = rk4N(G, v, R(-h), R);
    rec[i - 1] = [v[0], v[1]];
    adj[i - 1] = [v[2], v[3]];
    g[i - 1] = v[4];
  }
  // gradiente exacto del integrador: RK4 sobre (z, ż) en float64 da la derivada exacta del esquema discreto
  const H = (w: number[]) => {
    const dx = w[0] - C[0];
    const dy = w[1] - C[1];
    return [-k * dx - theta * dy, theta * dx - k * dy, -k * w[2] - theta * w[3] - dy, theta * w[2] - k * w[3] + dx];
  };
  let w = [Z0[0], Z0[1], 0, 0];
  for (let i = 0; i < N; i++) w = rk4N(H, w, h);
  const gDisc = (w[0] - ZSTAR[0]) * w[2] + (w[1] - ZSTAR[1]) * w[3];
  // gradiente exacto de la EDO: z(T) − c = e^{−kT} R(θT)(z0 − c), dz(T)/dθ = T e^{−kT} J R(θT)(z0 − c)
  const e = Math.exp(-k * T);
  const cs = Math.cos(theta * T);
  const sn = Math.sin(theta * T);
  const d0: Vec2 = [Z0[0] - C[0], Z0[1] - C[1]];
  const rz: Vec2 = [cs * d0[0] - sn * d0[1], sn * d0[0] + cs * d0[1]];
  const zTe: Vec2 = [C[0] + e * rz[0], C[1] + e * rz[1]];
  const dz: Vec2 = [-T * e * rz[1], T * e * rz[0]];
  const gCont = (zTe[0] - ZSTAR[0]) * dz[0] + (zTe[1] - ZSTAR[1]) * dz[1];
  return { fwd, rec, adj, g, gDisc, gCont };
}

const NS = [20, 30, 45, 60, 90, 120, 180];

export default function AdjointBackwardPass({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [k, setK] = useState(1);
  const [theta, setTheta] = useState(2);
  const [ni, setNi] = useState(3);
  const [prec, setPrec] = useState<Prec>('f32');
  const stepper = useStepper(FRAMES + 1, { interval: 120, startAtEnd: true });
  const narrow = useNarrow();
  const N = NS[ni];

  const run = useMemo(() => simulate(k, theta, N, prec), [k, theta, N, prec]);

  const fr = stepper.step;
  const half = FRAMES / 2;
  const forward = fr <= half;
  // índice del paso del integrador que se muestra
  const iFwd = forward ? Math.round((fr / half) * N) : N;
  const iBwd = forward ? N : Math.round(N - ((fr - half) / half) * N);
  const zCur = forward ? run.fwd[iFwd] : run.rec[iBwd];
  const aCur = run.adj[iBwd];
  const recErr = Math.hypot(run.rec[iBwd][0] - run.fwd[iBwd][0], run.rec[iBwd][1] - run.fwd[iBwd][1]);
  const recErr0 = Math.hypot(run.rec[0][0] - run.fwd[0][0], run.rec[0][1] - run.fwd[0][1]);
  const gAdj = run.g[0];
  const relErr = Math.abs(gAdj - run.gDisc) / Math.max(1e-300, Math.abs(run.gDisc));
  const bad = !Number.isFinite(gAdj) || relErr > 0.05;
  const stored = forward ? iFwd + 1 : N + 1;

  const box: [number, number, number, number] = [-1.0, 2.9, -1.0, 1.7];
  const recShown = clipPath(run.rec.slice(iBwd), box);
  const aLen = Math.hypot(aCur[0], aCur[1]);
  const aScale = aLen > 0 ? Math.min(1.1, 0.55 + 0.25 * Math.log10(1 + aLen)) / aLen : 0;
  const aTip: Vec2 = [zCur[0] + aCur[0] * aScale, zCur[1] + aCur[1] * aScale];
  const inBox = (p: Vec2) => p[0] >= box[0] && p[0] <= box[1] && p[1] >= box[2] && p[1] <= box[3];

  // gradiente acumulado frente al tiempo (solo lo ya recorrido hacia atrás)
  const gSeries: [number, number][] = [];
  for (let i = N; i >= iBwd; i--) {
    const v = run.g[i];
    if (Number.isFinite(v) && Math.abs(v) < 1e6) gSeries.push([(T * i) / N, v]);
  }
  gSeries.reverse();
  const yAbs = Math.max(0.05, Math.abs(run.gDisc) * 1.6);

  const reset = () => {
    setK(1);
    setTheta(2);
    setNi(3);
    setPrec('f32');
    stepper.setPlaying(false);
    stepper.setStep(FRAMES);
  };

  const ampl = Math.exp(k * T);
  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Play: first the forward pass, then the backward adjoint. Increase contraction $k$ until reconstruction breaks." : "Reproduce: primero el pase hacia delante, después el adjunto hacia atrás. Sube la contracción $k$ hasta que la reconstrucción se rompa."}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => (s <= half ? `${en ? 'forward: step' : 'adelante: paso'} ${Math.round((s / half) * N)}` : `${en ? 'backward' : 'atrás'}: t = ${fixed(T - ((s - half) / half) * T, 2)}`)} />
          <Slider label={en ? "Contraction $k$" : "Contracción $k$"} value={k} min={0} max={12} step={0.1} onChange={setK} format={(v) => fixed(v, 1)} color={ROLE.v} />
          <Slider label={en ? "Parameter $\\theta$ (rotation)" : "Parámetro $\\theta$ (giro)"} value={theta} min={0.5} max={3} step={0.05} onChange={setTheta} format={(v) => fixed(v, 2)} color={ROLE.u} />
          <Slider label={`${en ? 'RK4 steps' : 'Pasos de RK4'} $N = ${N}$`} value={ni} min={0} max={NS.length - 1} step={1} onChange={(v) => setNi(Math.round(v))} format={() => `h = ${fixed(T / N, 3)}`} />
          <Segmented
            label={en ? "Precision" : "Precisión"}
            value={prec}
            options={[
              { value: 'f32', label: 'float32' },
              { value: 'f64', label: 'float64' },
            ]}
            onChange={setPrec}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Memory: backprop through integrator" : "Memoria: backprop por el integrador"} value={`${stored} ${en ? 'states' : 'estados'}`} />
          <Readout label={en ? "Memory: adjoint method" : "Memoria: método adjunto"} value={en ? "1 state" : "1 estado"} />
          <Readout label={en ? "Reconstruction error $\\|\\tilde{\\vb{z}}(t) - \\vb{z}(t)\\|$" : "Error de reconstrucción $\\|\\tilde{\\vb{z}}(t) - \\vb{z}(t)\\|$"} value={forward ? (en ? 'not yet' : 'aún no') : sci(recErr, 1)} emphasis={!forward && recErr > 1e-3} />
          <Readout label={en ? "$\\partial L/\\partial\\theta$, adjoint" : "$\\partial L/\\partial\\theta$, adjunto"} value={sci(gAdj, 6)} />
          <Readout label={en ? "$\\partial L/\\partial\\theta$, backprop through RK4" : "$\\partial L/\\partial\\theta$, backprop por RK4"} value={sci(run.gDisc, 6)} />
          <Readout label={en ? "$\\partial L/\\partial\\theta$, exact ODE" : "$\\partial L/\\partial\\theta$, EDO exacta"} value={sci(run.gCont, 6)} />
          <Readout label={en ? "Adjoint relative error" : "Error relativo del adjunto"} value={sci(relErr, 1)} emphasis />
          <Readout label={en ? "Backward amplification $e^{kT}$" : "Amplificación hacia atrás $e^{kT}$"} value={sci(ampl, 1)} />
          {bad ? (
            <Callout tone="warn">
              <RichText text={en ? `Forward dynamics contracts as $e^{-kt}$; backward it expands as $e^{kt}$. Rounding of $\\vb{z}(T)$ (about $${prec === 'f32' ? '10^{-7}' : '10^{-16}'}$ relative) is multiplied by $e^{kT} \\approx 10^{${Math.round((k * T) / Math.LN10)}}$ and the reconstructed trajectory no longer matches the true one: the gradient is wrong.` : `Hacia delante la dinámica contrae como $e^{-kt}$; hacia atrás expande como $e^{kt}$. El redondeo de $\\vb{z}(T)$ (unos $${prec === 'f32' ? '10^{-7}' : '10^{-16}'}$ relativos) se multiplica por $e^{kT} \\approx 10^{${Math.round((k * T) / Math.LN10)}}$ y la trayectoria reconstruida ya no es la real: el gradiente sale mal.`} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={en ? `Reliable reconstruction (error at $t = 0$: ${sci(recErr0, 0)}). The adjoint agrees with backprop up to RK4 discretization error, without storing the trajectory.` : `Reconstrucción fiable (error en $t = 0$: ${sci(recErr0, 0)}). El adjunto coincide con el backprop hasta el error de discretización de RK4, sin guardar la trayectoria.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[box[0], box[1]]} y={[box[2], box[3]]} height={narrow ? 320 : 380} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel={en ? "Forward trajectory, backward reconstruction and adjoint" : "Trayectoria hacia delante, reconstrucción hacia atrás y adjunto"}>
            <Curve points={run.fwd.slice(0, iFwd + 1)} color={ROLE.u} width={2.25} />
            {forward && <Dots points={run.fwd.slice(0, iFwd + 1)} color={ROLE.u} r={2} opacity={0.6} stroke={false} />}
            {!forward && <Curve points={recShown} color={ROLE.w} width={2.25} dashed />}
            <Dot at={C} color="var(--ink-2)" r={3.5} hollow />
            <PlotText at={C} offset={[0, 16]} style={{ fontSize: 11 }}>
              c
            </PlotText>
            <Dot at={ZSTAR} color={ROLE.e2} r={5} />
            <PlotText at={ZSTAR} offset={[18, 10]} style={{ fontSize: 11 }}>
              z*
            </PlotText>
            <Dot at={Z0} color="var(--ink-2)" r={4} />
            <PlotText at={Z0} offset={[4, 17]} style={{ fontSize: 11 }}>
              z(0)
            </PlotText>
            {!forward && inBox(zCur) && aLen > 0 && Number.isFinite(aTip[0]) && <Arrow from={zCur} to={aTip} color={ROLE.e1} width={2.5} />}
            {inBox(zCur) && <Dot at={zCur} color={forward ? ROLE.u : ROLE.w} r={5.5} />}
          </Plot>
          <Legend
            items={[
              { label: en ? 'z(t) forward' : 'z(t) hacia delante', color: ROLE.u, kind: 'line' },
              { label: en ? 'z reconstructed backward' : 'z reconstruido hacia atrás', color: ROLE.w, kind: 'dash' },
              { label: en ? 'adjoint a(t), direction' : 'adjunto a(t), dirección', color: ROLE.e1, kind: 'arrow' },
              { label: en ? 'target z*' : 'objetivo z*', color: ROLE.e2, kind: 'dot' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.6rem' }}>
          <MemoryBars stored={stored} N={N} locale={locale} />
          <LineChart
            height={narrow ? 190 : 210}
            marker={(T * iBwd) / N}
            series={[
              { name: 'g(t) = ∫ₜᵀ aᵀ ∂f/∂θ', points: gSeries, color: ROLE.e1 },
              { name: en ? 'exact integrator gradient' : 'gradiente exacto del integrador', points: [[0, run.gDisc], [T, run.gDisc]], color: 'var(--ink-2)', dashed: true },
            ]}
            x={{ label: 't', domain: [0, T] }}
            y={{ label: en ? 'accumulated' : 'acumulado', domain: [Math.min(-yAbs * 0.15, -yAbs), yAbs] }}
          />
        </div>
      </div>
    </Widget>
  );
}

function MemoryBars({ stored, N, locale }: { stored: number; N: number; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const max = 181;
  const row = (label: string, n: number, color: string) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.15rem' }}>
      <div style={{ font: '500 0.78rem var(--font-sans)', color: 'var(--ink-2)', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
        <span>{label}</span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{n}</span>
      </div>
      <div style={{ height: 10, borderRadius: 5, background: 'var(--viz-grid)', overflow: 'hidden' }}>
        <div style={{ width: `${Math.max(1.2, (100 * n) / max).toFixed(2)}%`, height: '100%', background: color, borderRadius: 5, transition: 'width 120ms linear' }} />
      </div>
    </div>
  );
  return (
    <div style={{ display: 'grid', gap: '0.45rem', padding: '0.25rem 0.25rem 0' }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'States stored for the gradient (of ' : 'Estados guardados para el gradiente (de '}{N + 1}{en ? ' possible)' : ' posibles)'}</div>
      {row(en ? 'Backprop through integrator' : 'Backprop por el integrador', stored, ROLE.u)}
      {row(en ? 'Adjoint method' : 'Método adjunto', 1, ROLE.e1)}
    </div>
  );
}
