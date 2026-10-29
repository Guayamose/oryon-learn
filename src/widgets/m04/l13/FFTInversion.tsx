import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Segmented, Readout, Callout, Legend, RichText, type Vec2 } from '@/widgets/kit';
import { AxisTicks, PlotRect, num, sci, linspace, range, useNarrow } from './lib';

/*
  Interactivo 5 de m04-l13: invertir una función característica con una malla (lo que hace la FFT).
  Pregunta: ¿qué se rompe si discretizas f(x) = (1/2π) ∫ φ(t) e^{−itx} dt con un paso Δt y un corte T?
  La regla de los trapecios f̂(x) = (Δt/2π) Σ_{|t_k| ≤ T} φ(t_k) e^{−i t_k x}, con t_k = kΔt, es lo que calcula np.fft.ifft en los nodos.
  Es periódica en x de periodo L = 2π/Δt (aliasing: las colas fuera de la ventana vuelven por el otro lado) y, al cortar en T,
  convoluciona la densidad con un núcleo de resolución π/T y rizado tipo Gibbs si f tiene saltos. Multiplicar φ por e^{−ε²t²/2}
  equivale a sumar un ruido N(0, ε²): suaviza el rizado a cambio de sesgo.
*/

type TargetId = 'normal' | 'exp' | 'uniforme' | 'cauchy';
type Cx2 = [number, number];

interface Target {
  plain: string;
  phi: (t: number) => Cx2;
  f: (x: number) => number;
  view: [number, number];
  y: [number, number];
  exact: Vec2[];
}

const gauss = (x: number) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
const TARGETS: Record<TargetId, Target> = {
  normal: {
    plain: 'Normal',
    phi: (t) => [Math.exp((-t * t) / 2), 0],
    f: gauss,
    view: [-4, 4],
    y: [-0.12, 0.5],
    exact: linspace(-4, 4, 160).map((x) => [x, gauss(x)] as Vec2),
  },
  exp: {
    plain: 'Exponencial',
    phi: (t) => [1 / (1 + t * t), t / (1 + t * t)],
    f: (x) => (x >= 0 ? Math.exp(-x) : 0),
    view: [-3, 7],
    y: [-0.3, 1.35],
    exact: [[-3, 0], [0, 0], [0, 1], ...linspace(0, 7, 140).map((x) => [x, Math.exp(-x)] as Vec2)],
  },
  uniforme: {
    plain: 'Uniforme',
    phi: (t) => [Math.abs(t) < 1e-9 ? 1 : Math.sin(t) / t, 0],
    f: (x) => (Math.abs(x) <= 1 ? 0.5 : 0),
    view: [-3, 3],
    y: [-0.18, 0.75],
    exact: [[-3, 0], [-1, 0], [-1, 0.5], [1, 0.5], [1, 0], [3, 0]],
  },
  cauchy: {
    plain: 'Cauchy',
    phi: (t) => [Math.exp(-Math.abs(t)), 0],
    f: (x) => 1 / (Math.PI * (1 + x * x)),
    view: [-8, 8],
    y: [-0.06, 0.42],
    exact: linspace(-8, 8, 200).map((x) => [x, 1 / (Math.PI * (1 + x * x))] as Vec2),
  },
};

type Scenario = 'gibbs' | 'aliasing' | 'suave' | 'bien';
const SCEN: Record<Scenario, { label: string; target: TargetId; dt: number; T: number; eps: number }> = {
  gibbs: { label: 'Rizado de Gibbs', target: 'exp', dt: 0.25, T: 10, eps: 0 },
  aliasing: { label: 'Aliasing', target: 'cauchy', dt: 1.1, T: 40, eps: 0 },
  suave: { label: 'Suavizado gaussiano', target: 'exp', dt: 0.25, T: 40, eps: 0.12 },
  bien: { label: 'Bien elegida', target: 'normal', dt: 0.5, T: 8, eps: 0 },
};

const COL_FFT = 'var(--viz-5)';
const T_VIEW = 40;

export default function FFTInversion() {
  const [scen, setScen] = useState<Scenario | ''>('gibbs');
  const [target, setTarget] = useState<TargetId>(SCEN.gibbs.target);
  const [dt, setDt] = useState(SCEN.gibbs.dt);
  const [T, setT] = useState(SCEN.gibbs.T);
  const [eps, setEps] = useState(SCEN.gibbs.eps);
  const narrow = useNarrow();
  const tg = TARGETS[target];

  const pick = (s: Scenario) => {
    const c = SCEN[s];
    setScen(s);
    setTarget(c.target);
    setDt(c.dt);
    setT(c.T);
    setEps(c.eps);
  };
  const manual = <A,>(set: (v: A) => void) => (v: A) => {
    setScen('');
    set(v);
  };

  const K = Math.floor(T / dt + 1e-9);
  const xs = useMemo(() => linspace(tg.view[0], tg.view[1], 321), [target]); // eslint-disable-line react-hooks/exhaustive-deps

  const fhat = useMemo(() => {
    const coef = range(K + 1).map((k) => {
      const t = k * dt;
      const [re, im] = tg.phi(t);
      const damp = Math.exp((-eps * eps * t * t) / 2);
      return { t, re: re * damp, im: im * damp, w: k === 0 ? 1 : 2 };
    });
    return xs.map((x) => {
      let s = 0;
      for (const c of coef) s += c.w * (c.re * Math.cos(c.t * x) + c.im * Math.sin(c.t * x));
      return (dt / (2 * Math.PI)) * s;
    });
  }, [target, dt, K, eps, xs]); // eslint-disable-line react-hooks/exhaustive-deps

  const dx = xs[1] - xs[0];
  const l1 = fhat.reduce((s, v, i) => s + Math.abs(v - tg.f(xs[i])) * dx, 0);
  const minF = Math.min(...fhat);
  const L = (2 * Math.PI) / dt;
  const phiT = Math.hypot(...tg.phi(T));
  const modCurve = useMemo(() => linspace(0, T_VIEW, 241).map((t) => [t, Math.hypot(...tg.phi(t))] as Vec2), [target]); // eslint-disable-line react-hooks/exhaustive-deps

  const clampedWindow = L / 2 < tg.view[1];
  let status: { tone: 'good' | 'warn' | 'info'; text: string } | null = null;
  if (minF < -0.02 && eps < 0.05) status = { tone: 'warn', text: 'Hay masa negativa: es el rizado de Gibbs del corte en $T$. Una densidad no puede ser negativa; el rizado es un artefacto, no un dato.' };
  else if (clampedWindow) status = { tone: 'warn', text: 'La ventana $[-L/2, L/2]$ es más corta que el rango dibujado: las colas que caen fuera vuelven por el otro lado (aliasing) y levantan la densidad dentro de la ventana.' };
  else if (l1 < 0.02) status = { tone: 'good', text: 'Paso y corte bien elegidos: la malla reproduce la densidad con un error pequeño.' };

  const reset = () => pick('gibbs');

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Elige un escenario y luego toca el paso $\Delta t$, el corte $T$ y la suavización $\varepsilon$. Las líneas verticales finas marcan los bordes $\pm L/2$ de la ventana donde la malla es fiable."
      controls={
        <>
          <Segmented<Scenario> label="Escenarios" value={(scen || '') as Scenario} onChange={pick} options={(Object.keys(SCEN) as Scenario[]).map((k) => ({ value: k, label: SCEN[k].label }))} />
          <Segmented<TargetId>
            label="Ley a recuperar"
            value={target}
            onChange={manual<TargetId>(setTarget)}
            options={(Object.keys(TARGETS) as TargetId[]).map((k) => ({ value: k, label: TARGETS[k].plain }))}
          />
          <Slider label="Paso $\Delta t$ de la malla en $t$" value={dt} min={0.1} max={2} step={0.05} onChange={manual<number>(setDt)} />
          <Slider label="Corte $T$ (se descarta $\abs{t} > T$)" value={T} min={3} max={60} step={1} onChange={manual<number>(setT)} format={(v) => v.toFixed(0)} />
          <Slider label="Suavización $\varepsilon$ (factor $e^{-\varepsilon^2 t^2/2}$)" value={eps} min={0} max={0.5} step={0.01} onChange={manual<number>(setEps)} color="var(--viz-3)" />
        </>
      }
      readouts={
        <>
          <Readout label="error $\int \abs{\hat f - f}\dd x$ en la vista" value={num(l1, 3)} emphasis color={COL_FFT} />
          <Readout label="ventana $L = 2\pi/\Delta t$" value={num(L, 2)} />
          <Readout label="resolución en $x$, $\pi/T$" value={num(Math.PI / T, 3)} />
          <Readout label="términos de la suma, $2T/\Delta t$" value={String(2 * K + 1)} />
          <Readout label="$\abs{\varphi(T)}$, lo que se descarta" value={sci(phiT, 1)} />
          <Readout label="mínimo de $\hat f$" value={num(minF, 3)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.5fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 }}>
            <RichText text="Densidad exacta frente a $\hat f(x) = \frac{\Delta t}{2\pi}\sum_{\abs{t_k} \le T}\varphi(t_k)\,e^{-it_k x}$" />
          </div>
          <Plot x={tg.view} y={tg.y} equal={false} height={narrow ? 250 : 320} grid={false} axes={false} margin={{ bottom: 26, right: 14, left: 12 }} ariaLabel="Densidad exacta y densidad reconstruida con la malla">
            <Segment from={[tg.view[0], 0]} to={[tg.view[1], 0]} color="var(--ink-3)" width={1} />
            {[-L / 2, L / 2].filter((v) => v > tg.view[0] && v < tg.view[1]).map((v) => (
              <Segment key={v} from={[v, tg.y[0]]} to={[v, tg.y[1]]} color="var(--viz-8)" width={1.2} dashed />
            ))}
            <AxisTicks xs={range(Math.floor(tg.view[1] - tg.view[0]) + 1).map((i) => Math.ceil(tg.view[0]) + i).filter((v) => v <= tg.view[1] && (target === 'cauchy' ? v % 4 === 0 : true)).map((v) => [v, v < 0 ? `−${-v}` : String(v)] as [number, string])} />
            <Curve points={tg.exact} color="var(--ink-2)" width={1.8} dashed />
            <Curve points={xs.map((x, i) => [x, fhat[i]] as Vec2)} color={COL_FFT} width={2.3} />
          </Plot>
          <Legend
            items={[
              { label: 'densidad exacta $f$', color: 'var(--ink-2)', kind: 'dash' },
              { label: 'reconstrucción $\\hat f$ con la malla', color: COL_FFT, kind: 'line' },
              { label: 'borde $\\pm L/2$ de la ventana', color: 'var(--viz-8)', kind: 'dash' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 }}>
            <RichText text="Lo que conservas de $\abs{\varphi(t)}$" />
          </div>
          <Plot x={[0, T_VIEW]} y={[-0.06, 1.1]} equal={false} height={narrow ? 200 : 320} grid={false} axes={false} margin={{ bottom: 26, right: 14, left: 12 }} ariaLabel="Módulo de la función característica y zona descartada">
            {T < T_VIEW && <PlotRect x0={T} x1={T_VIEW} y0={-0.06} y1={1.1} fill="var(--viz-8)" opacity={0.1} />}
            <Segment from={[0, 0]} to={[T_VIEW, 0]} color="var(--ink-3)" width={1} />
            <AxisTicks xs={[0, 10, 20, 30, 40].map((v) => [v, String(v)] as [number, string])} />
            <Curve points={modCurve} color="var(--ink-2)" width={1.8} />
            <Curve points={modCurve.map(([t, y]) => [t, y * Math.exp((-eps * eps * t * t) / 2)] as Vec2)} color="var(--viz-3)" width={2.2} />
            {T < T_VIEW && <Segment from={[T, -0.06]} to={[T, 1.1]} color="var(--viz-8)" width={1.4} dashed />}
          </Plot>
          <div style={{ font: '500 0.74rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>
            <RichText text="Gris: $\abs{\varphi}$. Aguamarina: tras multiplicar por $e^{-\varepsilon^2 t^2/2}$. Rojo: la parte que se descarta. Si $\abs{\varphi}$ no ha caído a casi cero en $T$, el corte deja huella." />
          </div>
        </div>
      </div>
    </Widget>
  );
}
