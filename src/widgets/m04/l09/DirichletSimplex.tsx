import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useCallback, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  Curve,
  FunctionGraph,
  HeatmapImage,
  PointMark,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  rng,
  useThemeTokens,
  type Vec2,
} from '@/widgets/kit';
import { Bars, PlotText, PointCloud, panelTitle, twoCols, useNarrow, num, lgamma, betaPdf, betaInc, sampleGamma, histDensity } from './lib';

/*
  Interactivo 4 de m04-l09: Dirichlet en el triángulo.
  Pregunta: ¿qué hacen los parámetros α con la masa sobre el símplex, y por qué «normalizar gammas» produce esa ley?
  Izquierda: el 2-símplex como triángulo equilátero con la densidad (mapa de calor en escala logarítmica robusta) y
  muestras coloreadas por su componente dominante. Derecha: una muestra paso a paso (tres gammas independientes y su
  normalización) y la marginal de X₁, que es Beta(α₁, α₀ − α₁), contra el histograma de las muestras.
*/

const S3 = Math.sqrt(3) / 2;
const V: Vec2[] = [
  [0, 0],
  [1, 0],
  [0.5, S3],
];
const toXY = (x: number[]): Vec2 => [x[0] * V[0][0] + x[1] * V[1][0] + x[2] * V[2][0], x[0] * V[0][1] + x[1] * V[1][1] + x[2] * V[2][1]];
const toBary = (px: number, py: number): number[] => {
  const x3 = py / S3;
  const x2 = px - 0.5 * x3;
  return [1 - x2 - x3, x2, x3];
};
const LA = (a: number[]) => lgamma(a[0] + a[1] + a[2]) - lgamma(a[0]) - lgamma(a[1]) - lgamma(a[2]);
const logDens = (a: number[], x: number[]) => LA(a) + (a[0] - 1) * Math.log(x[0]) + (a[1] - 1) * Math.log(x[1]) + (a[2] - 1) * Math.log(x[2]);

const PRESETS: { value: string; label: string; a: [number, number, number] }[] = [
  { value: 'sparse', label: 'Dispersa', a: [0.5, 0.5, 0.5] },
  { value: 'unif', label: 'Uniforme', a: [1, 1, 1] },
  { value: 'conc', label: 'Concentrada', a: [8, 8, 8] },
  { value: 'asym', label: 'Asimétrica', a: [6, 2, 2] },
  { value: 'edge', label: 'Aristas', a: [0.5, 0.5, 3] },
];
const COMP = [ROLE.e1, ROLE.e2, ROLE.e3];
const N = 700;

function hexToRgb(c: string): [number, number, number] {
  const m = c.trim();
  if (m.startsWith('#')) {
    const h = m.length === 4 ? m.slice(1).split('').map((d) => d + d).join('') : m.slice(1, 7);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const nums = m.match(/[\d.]+/g)?.map(Number) ?? [42, 120, 214];
  return [nums[0], nums[1], nums[2]];
}

export default function DirichletSimplex({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const tokens = useThemeTokens();
  const [a, setA] = useState<[number, number, number]>([0.5, 0.5, 0.5]);
  const [preset, setPreset] = useState('sparse');
  const [showDens, setShowDens] = useState(true);
  const [showPts, setShowPts] = useState(true);
  const [seed, setSeed] = useState(7);
  const [probe, setProbe] = useState<Vec2>(toXY([0.5, 0.3, 0.2]));
  const [one, setOne] = useState(1);

  const alpha0 = a[0] + a[1] + a[2];
  const sample = useMemo(() => {
    const g = rng(seed);
    const out: number[][] = [];
    for (let i = 0; i < N; i++) {
      const gs = a.map((ai) => sampleGamma(g, ai));
      const s = gs[0] + gs[1] + gs[2];
      out.push(gs.map((v) => v / s));
    }
    return out;
  }, [a, seed]);

  // escala robusta del mapa de calor: percentiles 4 y 99 de la log-densidad en una rejilla interior
  const scale = useMemo(() => {
    const vals: number[] = [];
    for (let i = 1; i < 40; i++)
      for (let j = 1; j < 40 - i; j++) {
        const x = [i / 40, j / 40, 1 - i / 40 - j / 40];
        vals.push(logDens(a, x));
      }
    vals.sort((u, v) => u - v);
    const lo = vals[Math.floor(0.04 * vals.length)];
    const hi = vals[Math.floor(0.99 * vals.length)];
    return { lo, hi: Math.max(hi, lo + 1e-3) };
  }, [a]);

  const ramp = useMemo(() => tokens.seq.map(hexToRgb), [tokens.seq]);
  const heatF = useCallback(
    (px: number, py: number) => {
      const x = toBary(px, py);
      if (x[0] < 0 || x[1] < 0 || x[2] < 0) return NaN;
      return (logDens(a, [Math.max(x[0], 1e-9), Math.max(x[1], 1e-9), Math.max(x[2], 1e-9)]) - scale.lo) / (scale.hi - scale.lo);
    },
    [a, scale],
  );
  const heatColor = useCallback(
    (v: number) => {
      if (!Number.isFinite(v)) return 'rgba(0,0,0,0)';
      const t = Math.min(1, Math.max(0, v)) * (ramp.length - 1);
      const i = Math.min(ramp.length - 2, Math.floor(t));
      const f = t - i;
      const c = ramp[i].map((u, k) => Math.round(u + (ramp[i + 1][k] - u) * f));
      return `rgba(${c[0]},${c[1]},${c[2]},${0.2 + 0.8 * Math.min(1, Math.max(0, v))})`;
    },
    [ramp],
  );

  // una muestra paso a paso
  const walk = useMemo(() => {
    const g = rng(1000 + one);
    const gs = a.map((ai) => sampleGamma(g, ai));
    const s = gs[0] + gs[1] + gs[2];
    return { gs, s, x: gs.map((v) => v / s) };
  }, [a, one]);

  const mean = a.map((v) => v / alpha0);
  const sampMean = [0, 1, 2].map((i) => sample.reduce((s, x) => s + x[i], 0) / N);
  const pVertexExact = a.reduce((s, ai) => s + (1 - betaInc(ai, alpha0 - ai, 0.9)), 0);
  const pVertexSamp = sample.filter((x) => Math.max(...x) > 0.9).length / N;
  const pb = toBary(probe[0], probe[1]);
  const inside = pb.every((v) => v > 0);
  const dens = inside ? Math.exp(logDens(a, pb)) : NaN;
  const mode = a.every((v) => v > 1) ? a.map((v) => (v - 1) / (alpha0 - 3)) : null;

  const regime = (() => {
    if (a.every((v) => v < 1)) return { tone: 'warn' as const, text: (en ? "With every $\\alpha_i < 1$, density diverges near each edge (where some $x_i = 0$), and even more at the vertices. Mass accumulates at corners and edges: samples place almost all weight on one or two categories (sparse distributions)." : 'Con todos los $\\alpha_i < 1$ la densidad diverge al acercarse a cada arista (donde alguna $x_i = 0$), y más aún en los vértices. La masa se acumula en esquinas y aristas: las muestras reparten casi todo el peso en una o dos categorías (distribuciones dispersas).') };
    if (a.every((v) => Math.abs(v - 1) < 1e-9)) return { tone: 'info' as const, text: (en ? "With $\\alpha = (1,1,1)$ the density is constant: uniform Dirichlet on the simplex." : 'Con $\\alpha = (1,1,1)$ la densidad es constante: Dirichlet uniforme sobre el símplex.') };
    if (a.every((v) => v > 1)) return { tone: 'good' as const, text: en ? `All $\\alpha_i > 1$: unimodal density, with mode at $(\\alpha_i - 1)/(\\alpha_0 - 3)$. The larger $\\alpha_0 = ${num(alpha0, 1)}$, the more concentrated around the mean.` : `Todos los $\\alpha_i > 1$: densidad unimodal, con moda en $(\\alpha_i - 1)/(\\alpha_0 - 3)$. Cuanto mayor es $\\alpha_0 = ${num(alpha0, 1)}$, más se concentra alrededor de la media.` };
    return { tone: 'info' as const, text: (en ? "Mixing $\\alpha_i$ above and below $1$: mass accumulates on edges or corners where $\\alpha_i < 1$ and there is no interior mode." : 'Mezcla de $\\alpha_i$ mayores y menores que $1$: la masa se acumula en las aristas o esquinas donde $\\alpha_i < 1$ y no hay moda interior.') };
  })();

  const setAlpha = (i: number, v: number) => {
    const n = [...a] as [number, number, number];
    n[i] = Math.round(Math.pow(10, v) * 100) / 100;
    setA(n);
    setPreset('custom');
  };
  const logv = (x: number) => Math.log10(x);
  const bins = histDensity(sample.map((x) => x[0]), 0, 1, 20);
  const b1 = a[0];
  const b2 = alpha0 - a[0];
  const hmax = Math.min(8, Math.max(1.2, ...bins.map((b) => b.h), (() => { let m = 0; for (let i = 1; i < 99; i++) m = Math.max(m, betaPdf(b1, b2, i / 100)); return m; })()) * 1.1);
  const plotH = narrow ? 300 : 340;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setA([0.5, 0.5, 0.5]);
        setPreset('sparse');
        setShowDens(true);
        setShowPts(true);
        setSeed(7);
        setOne(1);
        setProbe(toXY([0.5, 0.3, 0.2]));
      }}
      hint={en ? "Try $\\alpha = 0.3$ and then $8$ for all three components. Click the triangle to read the density at a point, and press “Another sample” to see a point arise from three gamma variables." : "Prueba $\\alpha = 0.3$ y luego $8$ en las tres componentes. Haz clic en el triángulo para leer la densidad en un punto, y pulsa «Otra muestra» para ver nacer un punto de tres gammas."}
      controls={
        <>
          <Segmented
            label={en ? "Typical cases" : "Casos típicos"}
            value={preset}
            options={PRESETS.map((p) => ({ value: p.value, label: en ? ({ sparse: "Sparse", unif: "Uniform", conc: "Concentrated", asym: "Asymmetric", edge: "Edges" } as Record<string, string>)[p.value] : p.label }))}
            onChange={(v) => {
              const p = PRESETS.find((q) => q.value === v);
              if (p) {
                setA(p.a);
                setPreset(v);
              }
            }}
          />
          <Slider label="$\alpha_1$" value={logv(a[0])} min={-1} max={1.3} step={0.02} onChange={(v) => setAlpha(0, v)} format={() => num(a[0], 2)} color={ROLE.e1} />
          <Slider label="$\alpha_2$" value={logv(a[1])} min={-1} max={1.3} step={0.02} onChange={(v) => setAlpha(1, v)} format={() => num(a[1], 2)} color={ROLE.e2} />
          <Slider label="$\alpha_3$" value={logv(a[2])} min={-1} max={1.3} step={0.02} onChange={(v) => setAlpha(2, v)} format={() => num(a[2], 2)} color={ROLE.e3} />
          <Toggle label={en ? "Density" : "Densidad"} checked={showDens} onChange={setShowDens} />
          <Toggle label={en ? "Samples" : "Muestras"} checked={showPts} onChange={setShowPts} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New samples" : "Otras muestras"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Concentration $\\alpha_0 = \\sum_i \\alpha_i$" : "Concentración $\\alpha_0 = \\sum_i \\alpha_i$"} value={num(alpha0, 2)} emphasis />
          <Readout label={en ? "Mean $\\alpha_i/\\alpha_0$" : "Media $\\alpha_i/\\alpha_0$"} value={mean.map((v) => num(v, 3)).join('  ')} color={ROLE.u} />
          <Readout label={`${en ? "Mean of" : "Media de"} ${N} ${en ? "samples" : "muestras"}`} value={sampMean.map((v) => num(v, 3)).join('  ')} color={ROLE.w} />
          <Readout label={en ? "$\\Pr(\\max_i X_i > 0.9)$: exact and sample" : "$\\Pr(\\max_i X_i > 0.9)$: exacta y muestral"} value={`${num(pVertexExact, 3)}  ${en ? "and" : "y"}  ${num(pVertexSamp, 3)}`} />
          <Readout label={en ? "Mode" : "Moda"} value={mode ? mode.map((v) => num(v, 3)).join('  ') : (en ? "no interior mode" : 'no hay moda interior')} />
          <Readout label={en ? "Selected point $(x_1, x_2, x_3)$" : "Punto marcado $(x_1, x_2, x_3)$"} value={inside ? pb.map((v) => num(v, 2)).join('  ') : (en ? "outside" : 'fuera')} />
          <Readout label={en ? "Density at the point (with respect to $\\mathrm{d}x_1\\mathrm{d}x_2$)" : "Densidad en el punto (respecto de $\\mathrm{d}x_1\\mathrm{d}x_2$)"} value={inside ? num(dens, dens < 0.01 || dens > 1e3 ? 4 : 3) : '-'} />
          <Callout tone={regime.tone}>
            <RichText text={regime.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Dirichlet$(\\alpha_1, \\alpha_2, \\alpha_3)$ density and samples on the simplex" : "Densidad y muestras de Dirichlet$(\\alpha_1, \\alpha_2, \\alpha_3)$ en el símplex"} />
          </div>
          <Plot
            x={[-0.1, 1.1]}
            y={[-0.1, 0.97]}
            height={plotH}
            grid={false}
            axes={false}
            ticks={false}
            margin={{ left: 4, bottom: 4, top: 4, right: 4 }}
            ariaLabel={en ? "Three-component simplex with Dirichlet density" : "Símplex de tres componentes con la densidad de Dirichlet"}
            onClick={(p) => setProbe(p)}
          >
            {showDens && <HeatmapImage f={heatF} color={heatColor} resolution={190} />}
            <Curve points={[V[0], V[1], V[2]]} closed color="var(--ink-2)" width={1.5} />
            {[0.25, 0.5, 0.75].map((t) => (
              <g key={t}>
                <Segment from={toXY([t, 1 - t, 0])} to={toXY([t, 0, 1 - t])} color="var(--viz-grid)" width={1} opacity={0.7} />
                <Segment from={toXY([1 - t, t, 0])} to={toXY([0, t, 1 - t])} color="var(--viz-grid)" width={1} opacity={0.7} />
                <Segment from={toXY([1 - t, 0, t])} to={toXY([0, 1 - t, t])} color="var(--viz-grid)" width={1} opacity={0.7} />
              </g>
            ))}
            {showPts &&
              [0, 1, 2].map((c) => (
                <PointCloud key={c} points={sample.filter((x) => x.indexOf(Math.max(...x)) === c).map((x) => toXY(x))} color={COMP[c]} r={2.8} opacity={showDens ? 0.85 : 0.7} />
              ))}
            {inside && <PointMark at={probe} color="var(--ink)" r={5} hollow />}
            {walk.x.every((v) => v > 0) && <PointMark at={toXY(walk.x)} color="var(--ink)" r={6.5} />}
            <PlotText at={[0, -0.045]} style={{ fontSize: 13, fill: ROLE.e1 }}>{'x₁ = 1'}</PlotText>
            <PlotText at={[1, -0.045]} style={{ fontSize: 13, fill: ROLE.e2 }}>{'x₂ = 1'}</PlotText>
            <PlotText at={[0.5, S3 + 0.045]} style={{ fontSize: 13, fill: ROLE.e3 }}>{'x₃ = 1'}</PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.3rem', alignContent: 'start' }}>
          <div style={{ ...panelTitle, display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <span>
              <RichText text={en ? "One sample: $G_i \\sim \\operatorname{Gam}(\\alpha_i, 1)$ and $X_i = G_i / \\sum_j G_j$ (the large filled point in the triangle)" : "Una muestra: $G_i \\sim \\operatorname{Gam}(\\alpha_i, 1)$ y $X_i = G_i / \\sum_j G_j$ (el punto grande relleno del triángulo)"} />
            </span>
            <Button onClick={() => setOne((s) => s + 1)}>{en ? "Another sample" : "Otra muestra"}</Button>
          </div>
          <Plot x={[0, 10]} y={[0, 3.2]} equal={false} height={narrow ? 150 : 150} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 4, top: 4, right: 8 }} ariaLabel={en ? "Independent gammas and their normalization" : "Gammas independientes y su normalización"}>
            {(() => {
              const gmax = Math.max(...walk.gs, walk.s / 3);
              const sc = (v: number) => (v / gmax) * 6.6;
              let acc = 0;
              return (
                <>
                  {walk.gs.map((g, i) => (
                    <g key={i}>
                      <Segment from={[0.2, 2.75 - 0.55 * i]} to={[0.2 + sc(g), 2.75 - 0.55 * i]} color={COMP[i]} width={11} />
                      <PlotText at={[0.3 + sc(g), 2.75 - 0.55 * i]} anchor="start" offset={[8, 0]} style={{ fontWeight: 400, fontSize: 11 }}>
                        {`G${i + 1} = ${num(g, 3)}`}
                      </PlotText>
                    </g>
                  ))}
                  <PlotText at={[0.2, 0.95]} anchor="start" style={{ fontWeight: 400, fontSize: 11, fill: 'var(--ink-3)' }}>
                    {`${en ? "sum" : "suma"} ${num(walk.s, 3)}  ⇒  ${en ? "divide by the sum" : "dividir entre la suma"}`}
                  </PlotText>
                  {walk.x.map((x, i) => {
                    const x0 = 0.2 + acc * 9.6;
                    acc += x;
                    return (
                      <g key={`b${i}`}>
                        <Segment from={[x0, 0.35]} to={[0.2 + acc * 9.6, 0.35]} color={COMP[i]} width={16} />
                        {x > 0.09 && (
                          <PlotText at={[(x0 + 0.2 + acc * 9.6) / 2, 0.35]} style={{ fontSize: 11, fill: 'var(--viz-surface)', stroke: 'none', fontWeight: 700 }}>
                            {num(x, 2)}
                          </PlotText>
                        )}
                      </g>
                    );
                  })}
                </>
              );
            })()}
          </Plot>
          <div style={panelTitle}>
            <RichText text={`${en ? "Marginal of" : "Marginal de"} $X_1$ ${en ? "in" : "en"} ${N} ${en ? "samples versus" : "muestras frente a"} Beta$(\\alpha_1, \\alpha_0 - \\alpha_1)$ = Beta$(${num(b1, 2)}, ${num(b2, 2)})$`} />
          </div>
          <Plot x={[0, 1]} y={[-0.16 * hmax, hmax]} equal={false} height={narrow ? 150 : 150} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 4, top: 4, right: 8 }} ariaLabel={en ? "Marginal of the first component" : "Marginal de la primera componente"}>
            <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-axis)" width={1.25} />
            {[0, 0.5, 1].map((t) => (
              <PlotText key={t} at={[t, -0.09 * hmax]} anchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                {String(t)}
              </PlotText>
            ))}
            <Bars bars={bins} color={ROLE.e1} opacity={0.45} ymax={hmax} />
            <FunctionGraph f={(x) => betaPdf(b1, b2, x)} domain={[0.002, 0.998]} color={ROLE.u} width={2.5} samples={300} />
          </Plot>
          <Legend
            items={[
              { label: (en ? "histogram of $X_1$" : 'histograma de $X_1$'), color: ROLE.e1, kind: 'area' },
              { label: (en ? "exact Beta density" : 'densidad Beta exacta'), color: ROLE.u, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
