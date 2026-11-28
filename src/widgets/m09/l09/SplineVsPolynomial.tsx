import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, Segment, Draggable, Select, Toggle, Readout, Callout, RichText, Legend, useNarrow, clamp, type Vec2 } from '@/widgets/kit';
import { baryWeights, baryEval, splineMoments, splineEval, pchipSlopes, hermiteEval, PlotText, sci, sup } from './lib';

/*
  Interactivo 3 de m09-l09: spline frente a polinomio global.
  Pregunta: si mueves un solo dato, ¿qué parte de la curva cambia con cada método y cuál respeta la forma de los datos?
  Ocho puntos en x = 0, 1, ..., 7, arrastrables en vertical. Pasan por ellos a la vez el polinomio de grado 7
  (baricéntrico), el spline cúbico natural, el not-a-knot (momentos resolviendo el sistema de la lección) y PCHIP
  (pendientes de Fritsch-Butland como en scipy). Abajo, en escala logarítmica, la influencia del último punto movido
  en cada intervalo: max |∂s/∂y_k| (para PCHIP, que no es lineal en los datos, cociente incremental con δ = 1e−7).
  El polinomio no decae; el spline decae un factor ≈ 2 − √3 ≈ 0.27 por intervalo; PCHIP es exactamente 0 a más de
  dos intervalos. Las lecturas miden cuánto se sale cada curva del rango de los datos de cada intervalo.
*/

const XS = [0, 1, 2, 3, 4, 5, 6, 7];
type Method = 'poly' | 'nat' | 'nak' | 'pchip';
const META: Record<Method, { label: string; color: string }> = {
  poly: { label: 'polinomio de grado 7', color: 'var(--viz-8)' },
  nat: { label: 'spline natural', color: 'var(--viz-1)' },
  nak: { label: 'spline not-a-knot', color: 'var(--viz-3)' },
  pchip: { label: 'PCHIP', color: 'var(--viz-2)' },
};
const METHODS: Method[] = ['poly', 'nat', 'nak', 'pchip'];

type PresetKey = 'cdf' | 'step' | 'smooth' | 'peak';
const PRESETS: Record<PresetKey, { label: string; y: number[] }> = {
  cdf: { label: 'Tabla monótona con un salto', y: [0, 0.02, 0.05, 0.1, 0.85, 0.95, 0.98, 1] },
  step: { label: 'Escalón', y: [0, 0, 0, 0, 1, 1, 1, 1] },
  smooth: { label: 'Datos suaves', y: [0.5, 0.79, 0.9, 0.77, 0.45, 0.17, 0.12, 0.31] },
  peak: { label: 'Un pico aislado', y: [0.1, 0.1, 0.12, 1, 0.15, 0.1, 0.1, 0.1] },
};

const W = baryWeights(XS, 'equi');
const DOM: [number, number] = [-0.6, 7.6];
const SAMPLES = 420;
const TS = Array.from({ length: SAMPLES + 1 }, (_, i) => DOM[0] + ((DOM[1] - DOM[0]) * i) / SAMPLES);

function evaluator(method: Method, y: number[]): (t: number) => number {
  if (method === 'poly') return (t) => baryEval(XS, W, y, t);
  if (method === 'pchip') {
    const d = pchipSlopes(XS, y);
    return (t) => hermiteEval(XS, y, d, t);
  }
  const M = splineMoments(XS, y, method === 'nat' ? 'natural' : 'not-a-knot');
  return (t) => splineEval(XS, y, M, t);
}

/** max_{t ∈ intervalo i} |∂s/∂y_k| para cada intervalo de datos. */
function influence(method: Method, y: number[], k: number): number[] {
  const out: number[] = [];
  let g: (t: number) => number;
  if (method === 'pchip') {
    const delta = 1e-7;
    const y2 = y.slice();
    y2[k] += delta;
    const a = evaluator('pchip', y);
    const b = evaluator('pchip', y2);
    g = (t) => (b(t) - a(t)) / delta;
  } else {
    const e = XS.map((_, j) => (j === k ? 1 : 0));
    g = evaluator(method, e);
  }
  for (let i = 0; i < XS.length - 1; i++) {
    let mx = 0;
    for (let s = 0; s <= 24; s++) mx = Math.max(mx, Math.abs(g(XS[i] + s / 24)));
    out.push(mx);
  }
  return out;
}

function overshoot(f: (t: number) => number, y: number[]): number {
  let ex = 0;
  for (let i = 0; i < XS.length - 1; i++) {
    const lo = Math.min(y[i], y[i + 1]);
    const hi = Math.max(y[i], y[i + 1]);
    for (let s = 1; s < 40; s++) {
      const v = f(XS[i] + s / 40);
      ex = Math.max(ex, v - hi, lo - v);
    }
  }
  return Math.max(0, ex);
}

const FLOOR = -5;

export default function SplineVsPolynomial({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const methodLabel = (m: Method) => locale === 'en' && m === 'poly' ? 'degree 7 polynomial' : META[m].label;
  const [preset, setPreset] = useState<PresetKey>('cdf');
  const [y, setY] = useState<number[]>(PRESETS.cdf.y);
  const [k, setK] = useState(4);
  const [show, setShow] = useState<Record<Method, boolean>>({ poly: true, nat: true, nak: true, pchip: true });
  const narrow = useNarrow();

  const fs = useMemo(() => Object.fromEntries(METHODS.map((m) => [m, evaluator(m, y)])) as Record<Method, (t: number) => number>, [y]);
  const curves = useMemo(() => Object.fromEntries(METHODS.map((m) => [m, TS.map((t) => [t, clamp(fs[m](t), -9, 9)] as Vec2)])) as Record<Method, Vec2[]>, [fs]);
  const infl = useMemo(() => Object.fromEntries(METHODS.map((m) => [m, influence(m, y, k)])) as Record<Method, number[]>, [y, k]);
  const over = useMemo(() => Object.fromEntries(METHODS.map((m) => [m, overshoot(fs[m], y)])) as Record<Method, number>, [fs, y]);

  // influencia a tres intervalos del punto movido (hacia el lado con más intervalos)
  const far = k + 3 <= XS.length - 2 ? k + 3 : k - 4;
  const farLabel = far >= 0 ? `[${XS[far]}, ${XS[far + 1]}]` : '';

  const yMin = Math.min(-0.45, Math.min(...y) - 0.25);
  const yMax = Math.max(1.45, Math.max(...y) + 0.25);
  const visible = METHODS.filter((m) => show[m]);

  return (
    <Widget locale={locale}
      onReset={() => {
        setPreset('cdf');
        setY(PRESETS.cdf.y);
        setK(4);
        setShow({ poly: true, nat: true, nak: true, pchip: true });
      }}
      hint={tr("Arrastra un punto en vertical y mira abajo hasta dónde llega su influencia con cada método. Prueba el escalón y el pico.", "Drag a point vertically and see below how far its influence reaches for each method. Try the step and the peak.")}
      controls={
        <>
          <Select
            label={tr("Datos", "Data")}
            value={preset}
            options={(Object.keys(PRESETS) as PresetKey[]).map((p) => ({ value: p, label: locale === 'en' ? ({ cdf: 'Monotone table with a jump', step: 'Step', smooth: 'Smooth data', peak: 'Isolated peak' })[p] : PRESETS[p].label }))}
            onChange={(p) => {
              setPreset(p);
              setY(PRESETS[p].y);
            }}
          />
          {METHODS.map((m) => (
            <Toggle key={m} label={methodLabel(m)} checked={show[m]} onChange={(v) => setShow((s) => ({ ...s, [m]: v }))} color={META[m].color} />
          ))}
        </>
      }
      readouts={
        <>
          {visible.map((m) => (
            <Readout key={m} label={`${tr('Sobrepaso', 'Overshoot')}: ${methodLabel(m)}`} value={over[m] < 1e-12 ? '0' : over[m].toFixed(3)} color={META[m].color} />
          ))}
          {far >= 0 &&
            visible.map((m) => (
              <Readout key={`f${m}`} label={`${tr('Influencia de', 'Influence of')} $y_{${k}}$ ${tr('en', 'on')} ${farLabel}: ${methodLabel(m)}`} value={infl[m][far] < 1e-12 ? '0' : sci(infl[m][far], 2)} color={META[m].color} />
            ))}
          <Callout tone="info">
            <RichText text={tr("El sobrepaso es cuánto se sale la curva del intervalo $[\\min(y_i, y_{i+1}), \\max(y_i, y_{i+1})]$ de cada tramo. PCHIP da siempre 0.", "Overshoot measures how far the curve leaves $[\\min(y_i, y_{i+1}), \\max(y_i, y_{i+1})]$ on each segment. PCHIP always gives 0.")} />
          </Callout>
        </>
      }
    >
      <Plot x={DOM} y={[yMin, yMax]} equal={false} height={narrow ? 250 : 320} grid ticks={!narrow} xStep={1} yStep={0.5} ariaLabel={tr("Ocho puntos arrastrables y cuatro interpolantes", "Eight draggable points and four interpolants")}>
        <Polygon points={[[DOM[0], yMin], [0, yMin], [0, yMax], [DOM[0], yMax]]} fill="var(--ink-3)" fillOpacity={0.08} width={0} stroke="none" />
        <Polygon points={[[7, yMin], [DOM[1], yMin], [DOM[1], yMax], [7, yMax]]} fill="var(--ink-3)" fillOpacity={0.08} width={0} stroke="none" />
        {visible.map((m) => (
          <Curve key={m} points={curves[m]} color={META[m].color} width={m === 'poly' ? 1.75 : 2.25} />
        ))}
        {XS.map((x, j) => (
          <Draggable
            key={j}
            value={[x, y[j]]}
            onChange={(p) => {
              const next = y.slice();
              next[j] = clamp(Math.round(p[1] * 100) / 100, -0.3, 1.3);
              setY(next);
              setK(j);
            }}
            onDragStart={() => setK(j)}
            constrain={(p) => [x, clamp(p[1], -0.3, 1.3)]}
            snap={0.01}
            color={j === k ? 'var(--ink)' : 'var(--ink-2)'}
            r={j === k ? 7 : 6}
            name={`${tr('dato', 'data point')} y${j}`}
          />
        ))}
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
        <RichText text={`${tr('Influencia de', 'Influence of')} $y_{${k}}$ ${tr('en cada intervalo', 'on each interval')}: $\\max |\\partial s / \\partial y_{${k}}|$ (${tr('escala logarítmica', 'log scale')})`} />
      </div>
      <Plot x={DOM} y={[FLOOR - 0.9, 0.6]} equal={false} height={narrow ? 160 : 180} grid={false} axes={false} ticks={false} ariaLabel={tr("Influencia del punto movido en cada intervalo", "Influence of the moved point on each interval")}>
        {[0, -1, -2, -3, -4].map((e) => (
          <g key={e}>
            <Segment from={[0, e]} to={[7, e]} color="var(--viz-grid)" width={1} />
            <PlotText at={[-0.08, e]} anchor="end" style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              {`10${sup(e)}`}
            </PlotText>
          </g>
        ))}
        <PlotText at={[-0.08, FLOOR]} anchor="end" style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
          0
        </PlotText>
        <Segment from={[XS[k], FLOOR - 0.3]} to={[XS[k], 0.6]} color="var(--ink-3)" width={1} dashed />
        {visible.map((m, mi) =>
          infl[m].map((v, i) => {
            const lv = v < 1e-12 ? FLOOR : Math.min(0.5, Math.max(FLOOR + 0.3, Math.log10(v)));
            const off = (mi - 1.5) * 0.035;
            return <Segment key={`${m}${i}`} from={[XS[i] + 0.08, lv + off]} to={[XS[i + 1] - 0.08, lv + off]} color={META[m].color} width={3} />;
          }),
        )}
        {XS.map((x) => (
          <PlotText key={x} at={[x, FLOOR - 0.6]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
            {String(x)}
          </PlotText>
        ))}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend items={visible.map((m) => ({ label: methodLabel(m), color: META[m].color, kind: 'line' as const }))} />
      </div>
    </Widget>
  );
}
