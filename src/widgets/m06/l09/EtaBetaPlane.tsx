import { useCallback, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  HeatmapImage,
  Curve,
  Parametric,
  Draggable,
  PointMark,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  useNarrow,
  usePlot,
  num,
  type Vec2,
} from '@/widgets/kit';
import { COL, PlotText, px, clamp, specRho, roots, mod, itersFor, hbRegime, REGIME_TEXT, polyak, nesterovSC, nesterovQuadOpt, type Spec } from './lib';

/*
  Interactivo 2 de m06-l09: el plano (η, β) de convergencia.
  Pregunta: ¿qué pares (η, β) hacen rápida a la bola pesada en un espectro [μ, L] y qué ocurre con los autovalores de la
  matriz de iteración cuando se mueve el cursor?
  Mapa de calor: log₁₀ de la estimación exponencial para reducir el error 10⁶ veces; el máximo espectral sobre [μ, L]
  es exacto para bola pesada y muestreado para Nesterov. Con L = 1 y μ = 1/κ. El cursor (η, β) es arrastrable; a la derecha, las raíces de cada autodirección frente al
  círculo unidad. Las dos curvas discontinuas son los bordes de la zona subamortiguada en λ = μ y en λ = L: se cortan en
  el punto óptimo de Polyak. Un conmutador cambia a Nesterov con momentum constante para comparar.
*/

type M = 'hb' | 'nag';
const ETA_MAX = 4;
const EPS = 1e-6;

// rampa de color: rápido = claro, lento = oscuro (legible en claro y en oscuro)
const STOPS: [number, [number, number, number]][] = [
  [0, [253, 231, 37]],
  [0.25, [94, 201, 98]],
  [0.5, [33, 145, 140]],
  [0.75, [59, 82, 139]],
  [1, [68, 1, 84]],
];
function ramp(v: number): string {
  if (!Number.isFinite(v)) return 'rgba(0,0,0,0)';
  const t = clamp((v - 1) / 4, 0, 1);
  for (let i = 1; i < STOPS.length; i++) {
    if (t <= STOPS[i][0]) {
      const [t0, c0] = STOPS[i - 1];
      const [t1, c1] = STOPS[i];
      const u = (t - t0) / (t1 - t0);
      return `rgb(${Math.round(c0[0] + u * (c1[0] - c0[0]))},${Math.round(c0[1] + u * (c1[1] - c0[1]))},${Math.round(c0[2] + u * (c1[2] - c0[2]))})`;
    }
  }
  return 'rgb(68,1,84)';
}

// raíces de los extremos del espectro: colores distintos de los de los métodos
const ROOT_MU = 'var(--viz-5)';
const ROOT_L = 'var(--viz-4)';

const fmtN = (n: number) => (Number.isFinite(n) ? String(Math.ceil(n)) : '∞');

export default function EtaBetaPlane({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logK, setLogK] = useState(2);
  const [method, setMethod] = useState<M>('hb');
  const [cur, setCur] = useState<Vec2>([1, 0.82]);
  const [showEdges, setShowEdges] = useState(true);
  const narrow = useNarrow();

  const kappa = Math.pow(10, logK);
  const L = 1;
  const mu = 1 / kappa;
  const sk = Math.sqrt(kappa);
  const q = (sk - 1) / (sk + 1);
  const spec: Spec = method;

  const heat = useCallback((e: number, b: number) => Math.log10(itersFor(specRho(spec, e / L, b, mu, L), EPS)), [spec, mu]);

  const [etaL, beta] = cur;
  const rho = specRho(spec, etaL / L, beta, mu, L);
  const N = itersFor(rho, EPS);
  const opt = polyak(mu, L);
  const gdBest = (kappa - 1) / (kappa + 1);
  const nagQ = nesterovQuadOpt(mu, L);
  const nagC = nesterovSC(mu, L);

  // raíces en el plano complejo: λ geométricamente repartidos en [μ, L]
  const lamList = useMemo(() => Array.from({ length: 36 }, (_, i) => mu * Math.pow(L / mu, i / 35)), [mu]);
  const rootDots = useMemo(
    () => lamList.flatMap((lam) => roots(spec, etaL / L, beta, lam)),
    [lamList, spec, etaL, beta],
  );
  const rMu = roots(spec, etaL / L, beta, mu);
  const rL = roots(spec, etaL / L, beta, L);

  // curvas de los bordes de la zona subamortiguada
  const edges = useMemo(() => {
    const bs = Array.from({ length: 101 }, (_, i) => i / 100);
    return {
      stab: bs.map((b) => [2 * (1 + b), b] as Vec2),
      muEdge: bs.map((b) => [kappa * (1 - Math.sqrt(b)) ** 2, b] as Vec2).filter((p) => p[0] <= ETA_MAX),
      LEdge: bs.map((b) => [(1 + Math.sqrt(b)) ** 2, b] as Vec2),
    };
  }, [kappa]);

  const regMu = hbRegime(etaL / L, beta, mu);
  const regL = hbRegime(etaL / L, beta, L);
  const clampCur = (p: Vec2): Vec2 => [clamp(p[0], 0.02, ETA_MAX - 0.02), clamp(p[1], 0, 0.995)];

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (en) {
  if (!(rho < 1)) {
    status = { tone: 'warn', text: 'A root lies outside (or on) the unit circle: convergence to zero for all initial errors is not guaranteed for this pair. It lies in the blank region of the map.' };
  } else if (method === 'hb' && regMu !== 'over' && regL !== 'over') {
    status = { tone: 'good', text: `All roots are complex (or repeated at critical damping) and lie on the circle of radius $\\sqrt{\\beta} = ${num(Math.sqrt(beta), 3)}$: $\\rho$ depends only on $\\beta$.` };
  } else if (method === 'hb') {
    status = { tone: 'info', text: `For this pair, $\\lambda = \\mu$ is ${{under: 'underdamped', critical: 'critical', over: 'overdamped', unstable: 'unstable'}[regMu]} and $\\lambda = L$, ${{under: 'underdamped', critical: 'critical', over: 'overdamped', unstable: 'unstable'}[regL]}. The largest real root limits the rate.` };
  } else {
    status = { tone: 'info', text: 'Nesterov with constant momentum: the product of the roots is $\\beta(1 - \\eta\\lambda)$, which changes with $\\lambda$, so there is no longer a common circle.' };
  }
  } else {
  if (!(rho < 1)) {
    status = { tone: 'warn', text: 'Hay una raíz fuera del círculo unidad (o sobre él): no se garantiza que el error tienda a cero para todas las condiciones iniciales. Está en la zona en blanco del mapa.' };
  } else if (method === 'hb' && regMu !== 'over' && regL !== 'over') {
    status = { tone: 'good', text: `Todas las raíces son complejas (o dobles, en amortiguamiento crítico) y caen sobre el círculo de radio $\\sqrt{\\beta} = ${num(Math.sqrt(beta), 3)}$: $\\rho$ depende solo de $\\beta$.` };
  } else if (method === 'hb') {
    status = { tone: 'info', text: `Con este par, $\\lambda = \\mu$ está ${REGIME_TEXT[regMu]} y $\\lambda = L$, ${REGIME_TEXT[regL]}. La raíz real más grande es la que limita la velocidad.` };
  } else {
    status = { tone: 'info', text: 'Nesterov con momentum constante: el producto de las raíces es $\\beta(1 - \\eta\\lambda)$, que cambia con $\\lambda$, así que ya no hay un círculo común.' };
  }
  }

  const goOpt = () => setCur(method === 'hb' ? [opt.eta * L, opt.beta] : [nagQ.eta * L, nagQ.beta]);
  const goStd = () => setCur(method === 'hb' ? [1, opt.beta] : [nagC.eta * L, nagC.beta]);

  const h = narrow ? 260 : 340;
  return (
    <Widget
      locale={locale}
      onReset={() => {
        setLogK(2);
        setMethod('hb');
        setCur([1, 0.82]);
        setShowEdges(true);
      }}
      hint={en ? "Drag the cursor in the left plane: on the right see where the roots of each eigendirection fall. Try moving it to the vertex where the curves cross." : "Arrastra el cursor del plano de la izquierda: a la derecha ves dónde caen las raíces de cada dirección propia. Prueba a llevarlo al vértice donde se cruzan las curvas."}
      controls={
        <>
          <Segmented<M>
            label={en ? "Method" : "Método"}
            value={method}
            onChange={setMethod}
            options={[
              { value: 'hb', label: en ? 'Heavy ball' : 'Bola pesada' },
              { value: 'nag', label: 'Nesterov' },
            ]}
          />
          <Slider label="$\kappa = L/\mu$" value={logK} min={0.7} max={4} step={0.01} onChange={setLogK} format={(v) => num(Math.pow(10, v), 0)} />
          <Slider label={en ? "Step $\\eta L$" : "Paso $\\eta L$"} value={etaL} min={0.02} max={ETA_MAX - 0.02} step={0.005} onChange={(v) => setCur([v, beta])} format={(v) => num(v, 3)} color={COL.gd} />
          <Slider label={en ? "Momentum $\\beta$" : "Inercia $\\beta$"} value={beta} min={0} max={0.995} step={0.005} onChange={(v) => setCur([etaL, v])} format={(v) => num(v, 3)} color={COL.hb} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={goOpt} variant="primary">{method === 'hb' ? (en ? 'Go to Polyak optimum' : 'Ir al óptimo de Polyak') : (en ? 'Go to quadratic optimum' : 'Ir al ajuste para cuadráticas')}</Button>
            <Button onClick={goStd}>{method === 'hb' ? (en ? 'Step 1/L' : 'Paso 1/L') : (en ? 'Step 1/L, Nesterov β' : 'Paso 1/L, β de Nesterov')}</Button>
          </div>
          {method === 'hb' && (
            <Segmented<'on' | 'off'>
              label={en ? "Underdamped region boundaries" : "Bordes de la zona subamortiguada"}
              value={showEdges ? 'on' : 'off'}
              onChange={(v) => setShowEdges(v === 'on')}
              options={[
                { value: 'on', label: en ? 'Show' : 'Ver' },
                { value: 'off', label: en ? 'Hide' : 'Ocultar' },
              ]}
            />
          )}
        </>
      }
      readouts={
        <>
          <Readout label={method === 'hb' ? (en ? "$\\rho$ at cursor (exact interval maximum)" : "$\\rho$ en el cursor (máximo exacto del intervalo)") : (en ? "$\\rho$ at cursor (sampled interval)" : "$\\rho$ en el cursor (intervalo muestreado)")} value={num(rho, 4)} emphasis />
          <Readout label={en ? "Exponential iteration estimate for a $10^{6}$ reduction" : "Estimación exponencial de iteraciones para reducir $10^{6}$ veces"} value={fmtN(N)} emphasis />
          <Readout label={en ? "Best GD: $\\rho = (\\kappa-1)/(\\kappa+1)$ and estimate" : "Mejor GD: $\\rho = (\\kappa-1)/(\\kappa+1)$ y estimación"} value={`${num(gdBest, 4)}, ${fmtN(itersFor(gdBest, EPS))} it.`} color={COL.gd} />
          <Readout label={en ? "Best heavy ball: $\\rho = (\\sqrt\\kappa-1)/(\\sqrt\\kappa+1)$ and estimate" : "Mejor bola pesada: $\\rho = (\\sqrt\\kappa-1)/(\\sqrt\\kappa+1)$ y estimación"} value={`${num(q, 4)}, ${fmtN(itersFor(q, EPS))} it.`} color={COL.hb} />
          {method === 'nag' && <Readout label={en ? "Best Nesterov on quadratics: $1 - 2/\\sqrt{3\\kappa+1}$" : "Mejor Nesterov en cuadráticas: $1 - 2/\\sqrt{3\\kappa+1}$"} value={`${num(1 - 2 / Math.sqrt(3 * kappa + 1), 4)}`} color={COL.nag} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <p>{en ? "The estimate uses the spectral exponential factor alone; it omits coefficients and repeated-root factors and is not a measured iteration count." : "La estimación usa solo el factor espectral exponencial; omite coeficientes y factores de raíces dobles y no es un recuento medido."}</p>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[0, ETA_MAX]} y={[0, 1]} equal={false} height={h} xStep={1} yStep={0.25} xLabel={en ? "step η·L" : "paso η·L"} yLabel={en ? "momentum β" : "inercia β"} margin={{ left: 34, bottom: 30 }} ariaLabel={en ? "Heatmap of exponential iteration estimates by step and momentum" : "Mapa de calor de estimaciones exponenciales de iteraciones según paso e inercia"}>
            <HeatmapImage f={heat} color={ramp} resolution={300} />
            {method === 'hb' && showEdges && (
              <>
                <Curve points={edges.stab} color="var(--ink)" width={1.75} />
                <Curve points={edges.muEdge} color="var(--viz-8)" width={1.75} dashed />
                <Curve points={edges.LEdge} color="var(--viz-8)" width={1.75} dashed />
              </>
            )}
            <PlotText at={[3.45, 0.12]} size={11}>{en ? 'not stable for all starts' : 'sin estabilidad para todo inicio'}</PlotText>
            <PlotText at={[0.08, 0.94]} anchor="start" size={11} color="var(--ink)">{en ? 'momentum β' : 'inercia β'}</PlotText>
            <PointMark at={[2 / (1 + 1 / kappa), 0]} color={COL.gd} r={5} />
            {method === 'hb' ? (
              <PointMark at={[opt.eta * L, opt.beta]} color="var(--ink)" r={6} hollow />
            ) : (
              <>
                <PointMark at={[nagC.eta * L, nagC.beta]} color="var(--ink)" r={5} hollow />
                <PointMark at={[nagQ.eta * L, nagQ.beta]} color="var(--ink)" r={6} />
              </>
            )}
            <Draggable value={cur} onChange={(p) => setCur(clampCur(p))} constrain={clampCur} color={COL.restart} r={8} name={en ? "step and momentum" : "paso y inercia"} />
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? 'color: exponential estimate (light = faster)' : 'color: estimación exponencial (claro = más rápido)', color: 'var(--viz-3)', kind: 'area' },
                { label: 'cursor $(\\eta, \\beta)$', color: COL.restart, kind: 'dot' },
                { label: en ? 'best GD' : 'mejor GD', color: COL.gd, kind: 'dot' },
                ...(method === 'hb'
                  ? [
                      { label: en ? 'Polyak optimum (hollow)' : 'óptimo de Polyak (hueco)', color: 'var(--ink)', kind: 'dot' as const },
                      { label: en ? 'underdamped region boundaries' : 'bordes de la zona subamortiguada', color: 'var(--viz-8)', kind: 'dash' as const },
                      { label: en ? 'stability limit $\\eta L = 2(1 + \\beta)$' : 'límite de estabilidad $\\eta L = 2(1 + \\beta)$', color: 'var(--ink)', kind: 'line' as const },
                    ]
                  : [
                      { label: en ? 'step $1/L$ and Nesterov $\\beta$ (hollow)' : 'paso $1/L$ y $\\beta$ de Nesterov (hueco)', color: 'var(--ink)', kind: 'dot' as const },
                      { label: en ? 'quadratic optimum (filled)' : 'ajuste para cuadráticas (relleno)', color: 'var(--ink)', kind: 'dot' as const },
                    ]),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-1.25, 1.25]} y={[-1.25, 1.25]} height={h} grid={false} ticks={false} ariaLabel={en ? "Iteration matrix roots for each eigendirection in the complex plane" : "Raíces de la matriz de iteración de cada autodirección en el plano complejo"}>
            <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.5} />
            {method === 'hb' && <Parametric f={(t) => [Math.sqrt(beta) * Math.cos(t), Math.sqrt(beta) * Math.sin(t)]} t={[0, 2 * Math.PI]} color={COL.hb} width={1.5} dashed />}
            <RootDots pts={rootDots} color="var(--ink-3)" r={2.6} />
            <RootDots pts={rL} color={ROOT_L} r={6} />
            <RootDots pts={rMu} color={ROOT_MU} r={6} />
            <PlotText at={[1.2, -1.15]} anchor="end" size={11}>{en ? 'unit circle' : 'círculo unidad'}</PlotText>
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? 'roots at $\\lambda = \\mu$' : 'raíces en $\\lambda = \\mu$', color: ROOT_MU, kind: 'dot' },
                { label: en ? 'roots at $\\lambda = L$' : 'raíces en $\\lambda = L$', color: ROOT_L, kind: 'dot' },
                ...(method === 'hb' ? [{ label: en ? 'circle of radius $\\sqrt{\\beta}$' : 'círculo de radio $\\sqrt{\\beta}$', color: COL.hb, kind: 'dash' as const }] : []),
                { label: en ? 'intermediate roots' : 'raíces intermedias', color: 'var(--ink-3)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}

/** Puntos del plano complejo (parte real en x, imaginaria en y). */
function RootDots({ pts, color, r }: { pts: [number, number][]; color: string; r: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((z, i) => (
        <circle key={i} cx={px(sx(z[0]))} cy={px(sy(z[1]))} r={r} fill={color} stroke="var(--viz-surface)" strokeWidth={1.25} opacity={mod(z) >= 1 ? 1 : 0.9} />
      ))}
    </g>
  );
}
