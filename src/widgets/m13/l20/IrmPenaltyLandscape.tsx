import { useCallback, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Plot, Contours, HeatmapImage, Curve, PointMark, Draggable, LineChart, Legend, useThemeTokens, num, useNarrow, type Vec2 } from '@/widgets/kit';
import { arjErm, arjIrmMin, arjObjective, arjPenalty, arjRisk, arjScaleGrad, arjDescent, ramp, type W2 } from './lib';

/*
  Interactivo 4 de m13-l20: el paisaje de la penalización IRMv1.
  Modelo: el ejemplo 1 de Arjovsky et al. (2019), X₁ ~ N(0, σ_e²), Y = X₁ + N(0, σ_e²), X₂ = Y + N(0, 1), con dos
  entornos de entrenamiento (σ₁² = 10 y σ₂² = 20 en el artículo). Predictor lineal f(x) = α₁x₁ + α₂x₂ y pérdida
  cuadrática; todo en forma cerrada (lib.ts). La penalización de cada entorno es G_e(α)² con
  G_e(α) = d/dw R^e(w·f)|_{w=1} = 2(αᵀΣ_eα − αᵀc_e); su conjunto de ceros es una elipse que pasa por el origen.
*/

const C_E1 = 'var(--viz-2)';
const C_E2 = 'var(--viz-3)';
const C_INV = 'var(--ink)';
const C_ERM = 'var(--viz-4)';
const C_MIN = 'var(--viz-5)';
const C_GD = 'var(--viz-1)';
const BOX: [number, number, number, number] = [-1.0, 1.5, -0.6, 1.2];
const LAMS = Array.from({ length: 29 }, (_, i) => 10 ** (-2 + (7 * i) / 28));

type View = 'pen' | 'obj';
type Cut = 'h' | 'v';

export default function IrmPenaltyLandscape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const tk = useThemeTokens();
  const [s1, setS1] = useState(1);
  const [s2, setS2] = useState(4);
  const [logLam, setLogLam] = useState(2);
  const [view, setView] = useState<View>('pen');
  const [cut, setCut] = useState<Cut>('h');
  const [start, setStart] = useState<Vec2>([-0.7, 0.9]);

  const lam = 10 ** logLam;
  const s2s = useMemo(() => [s1, s2], [s1, s2]);
  const same = Math.abs(s1 - s2) < 1e-9;
  const erm = useMemo(() => arjErm(s2s), [s2s]);
  const amin = useMemo(() => arjIrmMin(s2s, lam, BOX), [s2s, lam]);
  const lamPath = useMemo(() => LAMS.map((l) => arjIrmMin(s2s, l, BOX) as Vec2), [s2s]);
  const path = useMemo(() => arjDescent(start as W2, s2s, lam, 2000) as Vec2[], [start, s2s, lam]);
  const end = path[path.length - 1];

  const f = useCallback(
    (x: number, y: number) => (view === 'pen' ? Math.log10(1e-3 + arjPenalty([x, y], s2s)) : Math.log10(arjObjective([x, y], s2s, lam))),
    [view, s2s, lam],
  );
  const corners: W2[] = [[BOX[0], BOX[2]], [BOX[0], BOX[3]], [BOX[1], BOX[2]], [BOX[1], BOX[3]]];
  const top = Math.log10(Math.max(...corners.map((c) => (view === 'pen' ? 1e-3 + arjPenalty(c, s2s) : arjObjective(c, s2s, lam)))));
  const range = view === 'pen' ? [-2, top] : [Math.log10(arjObjective(amin, s2s, lam)), top];
  // rampa clara: de la superficie a un azul medio, para que las curvas y los ejes se lean encima
  const heat = useCallback((v: number) => ramp([tk.surface, tk.seq[0], tk.seq[1], tk.seq[2], tk.seq[3]], Math.max(0, (v - range[0]) / (range[1] - range[0]))), [tk.seq, tk.surface, range[0], range[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const g1 = useCallback((x: number, y: number) => arjScaleGrad([x, y], s1), [s1]);
  const g2 = useCallback((x: number, y: number) => arjScaleGrad([x, y], s2), [s2]);

  const ts = Array.from({ length: 161 }, (_, i) => -0.6 + (2.0 * i) / 160);
  const slice = cut === 'h'
    ? [{ name: en ? 'penalty P(α₁, 0)' : 'penalización P(α₁, 0)', points: ts.map((t) => [t, arjPenalty([t, 0], s2s)] as [number, number]), color: C_MIN }]
    : [{ name: en ? 'penalty P(1, α₂)' : 'penalización P(1, α₂)', points: ts.map((t) => [t, arjPenalty([1, t], s2s)] as [number, number]), color: C_MIN }];
  const ymax = cut === 'h' ? Math.max(...slice[0].points.filter((p) => p[0] >= -0.2 && p[0] <= 1.2).map((p) => p[1])) * 1.15 : arjPenalty([1, 0.6], s2s) * 1.1;

  const sumRisk = (a: W2) => arjRisk(a, s1) + arjRisk(a, s2);
  const endName = Math.hypot(end[0] - 1, end[1]) < 0.15 ? (en ? 'near the invariant' : 'cerca del invariante') : Math.hypot(end[0], end[1]) < 0.35 ? (en ? 'near the degenerate solution' : 'cerca de la solución degenerada') : (en ? 'in another region' : 'en otra zona');

  let status: { tone: 'info' | 'warn' | 'good'; text: string };
  if (same) status = { tone: 'warn', text: 'Entornos idénticos: las dos elipses coinciden y la penalización se anula en toda una curva que contiene el óptimo de ERM. IRMv1 devuelve ERM: sin variación entre entornos no hay nada que distinga el rasgo espurio.' };
  else status = { tone: 'info', text: `Las elipses solo se cortan en el origen (degenerado) y en el invariante $(1, 0)$, donde además son tangentes: por eso la penalización crece como $\\alpha_2^4$ en la dirección espuria y el mínimo de IRMv1 conserva $\\alpha_2 = ${num(amin[1], 3)}$ con $\\lambda = 10^{${num(logLam, 1)}}$.` };
  if (en) {
    if (same) status = { tone: 'warn', text: 'Identical environments: both ellipses coincide and the penalty vanishes along a curve containing the ERM optimum. IRMv1 returns ERM: without variation between environments nothing distinguishes the spurious feature.' };
    else status = { tone: 'info', text: `The ellipses intersect only at the origin (degenerate) and the invariant $(1, 0)$, where they are tangent: the penalty therefore grows as $\\alpha_2^4$ in the spurious direction and the IRMv1 minimum retains $\\alpha_2 = ${num(amin[1], 3)}$ with $\\lambda = 10^{${num(logLam, 1)}}$.` };
  }

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setS1(1);
        setS2(4);
        setLogLam(2);
        setView('pen');
        setCut('h');
        setStart([-0.7, 0.9]);
      }}
      hint={en ? "Drag the gradient-descent starting point (blue) and increase $\\lambda$. Set $\\sigma_1^2 = \\sigma_2^2$ to see what happens with identical environments." : "Arrastra el punto de salida del descenso por gradiente (azul) y sube $\\lambda$. Pon $\\sigma_1^2 = \\sigma_2^2$ para ver qué pasa con entornos idénticos."}
      controls={
        <>
          <Segmented label={en ? "Heatmap (log scale)" : "Mapa de calor (escala log)"} value={view} onChange={setView} options={[{ value: 'pen', label: en ? 'Penalty' : 'Penalización' }, { value: 'obj', label: en ? 'IRMv1 objective' : 'Objetivo IRMv1' }]} />
          <Slider label={en ? "Weight $\\lambda$ (log)" : "Peso $\\lambda$ (log)"} value={logLam} min={-2} max={5} step={0.25} onChange={setLogLam} format={(v) => `λ = 10^${num(v, 2)}`} color={C_MIN} />
          <Slider label={en ? "Environment 1: $\\sigma_1^2$" : "Entorno 1: $\\sigma_1^2$"} value={s1} min={1} max={30} step={1} onChange={setS1} format={(v) => num(v, 0)} color={C_E1} />
          <Slider label={en ? "Environment 2: $\\sigma_2^2$" : "Entorno 2: $\\sigma_2^2$"} value={s2} min={1} max={30} step={1} onChange={setS2} format={(v) => num(v, 0)} color={C_E2} />
          <Segmented label={en ? "Penalty slice" : "Corte de la penalización"} value={cut} onChange={setCut} options={[{ value: 'h', label: 'α₂ = 0' }, { value: 'v', label: 'α₁ = 1' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "ERM (pooled least squares)" : "ERM (mínimos cuadrados conjuntos)"} value={`(${num(erm[0], 3)}, ${num(erm[1], 3)})  ·  ${en ? 'risk' : 'riesgo'} ${num(sumRisk(erm), 2)}`} color={C_ERM} />
          <Readout label={en ? "Invariant $(1, 0)$" : "Invariante $(1, 0)$"} value={`${en ? 'risk' : 'riesgo'} ${num(sumRisk([1, 0]), 2)}  ·  ${en ? 'penalty' : 'penalización'} 0`} color={C_INV} />
          <Readout label={en ? "Global IRMv1 minimum at this $\\lambda$" : "Mínimo global de IRMv1 con este $\\lambda$"} value={`(${num(amin[0], 3)}, ${num(amin[1], 3)})`} color={C_MIN} emphasis />
          <Readout label={en ? "Gradient descent (2000 steps)" : "Descenso por gradiente (2000 pasos)"} value={`(${num(end[0], 3)}, ${num(end[1], 3)}), ${endName}`} color={C_GD} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.35fr) minmax(0, 1fr)', gap: '1rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[BOX[0], BOX[1]]} y={[BOX[2], BOX[3]]} equal height={narrow ? 300 : 340} ticks xLabel={en ? "α₁ (weight of X₁, causal)" : "α₁ (peso de X₁, causal)"} yLabel={en ? "α₂ (weight of X₂, spurious)" : "α₂ (peso de X₂, espurio)"} ariaLabel={en ? "IRMv1 penalty landscape" : "Paisaje de la penalización IRMv1"}>
            <HeatmapImage f={f} color={heat} resolution={narrow ? 90 : 130} opacity={0.7} />
            <Contours f={g1} levels={[0]} color={C_E1} width={2} />
            <Contours f={g2} levels={[0]} color={C_E2} width={2} />
            <Curve points={lamPath} color={C_MIN} width={1.5} dashed opacity={0.8} />
            <Curve points={path} color={C_GD} width={2} />
            <PointMark at={[0, 0]} color="var(--ink-2)" r={4.5} hollow />
            <PointMark at={[1, 0]} color={C_INV} r={5} />
            <PointMark at={erm as Vec2} color={C_ERM} r={5} />
            <PointMark at={amin as Vec2} color={C_MIN} r={5} />
            <PointMark at={end} color={C_GD} r={4} hollow />
            <Draggable value={start} onChange={(v) => setStart([Math.max(BOX[0], Math.min(BOX[1], v[0])), Math.max(BOX[2], Math.min(BOX[3], v[1]))])} color={C_GD} name={en ? "Gradient descent starting point" : "Punto de salida del descenso por gradiente"} />
          </Plot>
          <Legend
            items={[
              { label: en ? 'zeros of $G_1$ (environment 1)' : 'ceros de $G_1$ (entorno 1)', color: C_E1, kind: 'line' },
              { label: en ? 'zeros of $G_2$ (environment 2)' : 'ceros de $G_2$ (entorno 2)', color: C_E2, kind: 'line' },
              { label: en ? 'invariant $(1, 0)$; hollow: degenerate $(0, 0)$' : 'invariante $(1, 0)$; hueco: degenerado $(0, 0)$', color: C_INV, kind: 'dot' },
              { label: 'ERM', color: C_ERM, kind: 'dot' },
              { label: en ? 'IRMv1 minimum and its path as $\\lambda$ varies' : 'mínimo de IRMv1 y su camino al variar $\\lambda$', color: C_MIN, kind: 'dash' },
              { label: en ? 'gradient descent' : 'descenso por gradiente', color: C_GD, kind: 'line' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            key={cut + (narrow ? 'n' : 'w') + s1 + '-' + s2}
            height={narrow ? 220 : 280}
            endDots={false}
            series={slice}
            x={{ label: cut === 'h' ? (en ? 'α₁ (with α₂ = 0)' : 'α₁ (con α₂ = 0)') : (en ? 'α₂ (with α₁ = 1)' : 'α₂ (con α₁ = 1)'), domain: [-0.6, 1.4] }}
            y={{ label: en ? 'penalty Σ_e G_e²' : 'penalización Σ_e G_e²', domain: [0, ymax] }}
          />
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)' }}>
            <RichText text={en ? (cut === 'h' ? 'On $\\alpha_2 = 0$ the penalty vanishes at $\\alpha_1 = 0$ and $\\alpha_1 = 1$, with a hump between: it is not convex.' : 'On $\\alpha_1 = 1$ the penalty is $\\sum_e 4(2\\sigma_e^2 + 1)^2\\alpha_2^4$: flat near invariance.') : (cut === 'h' ? 'Sobre el eje $\\alpha_2 = 0$ la penalización se anula en $\\alpha_1 = 0$ y en $\\alpha_1 = 1$ con una joroba entre ambos: no es convexa.' : 'Sobre la recta $\\alpha_1 = 1$ la penalización vale $\\sum_e 4(2\\sigma_e^2 + 1)^2\\alpha_2^4$: plana cerca de la invariancia.')} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
