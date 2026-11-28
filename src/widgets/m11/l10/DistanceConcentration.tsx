import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, makeRng, num, pct, Frame, SvgText, scaleOf, logScaleOf, linearTicks, panelTitle, log10BallFraction, fmtFraction, r2 } from './lib';

/*
  Interactivo 4 de m11-l10: todas las distancias se parecen.
  Pregunta: ¿qué les pasa a las distancias desde un punto de consulta cuando sube la dimensión?
  Modelo explícito: n = 500 puntos uniformes en [0, 1]^d y un punto de consulta uniforme (o el centro del cubo).
  Se genera una matriz 500 × 1000 con semilla fija y para cada d se usan sus d primeras coordenadas, así que al subir
  d solo se añaden coordenadas. El lector mueve d de 1 a 1000 y ve el histograma de las 500 distancias (en escala
  relativa, dividido por la media, o absoluta) estrecharse alrededor de su media, mientras el contraste relativo
  (d_max − d_min)/d_min cae hacia 0. El segundo panel muestra la fracción del volumen del cubo [0, 1]^d dentro de la
  bola inscrita de radio 1/2, V_d(1/2) = π^{d/2} / (Γ(d/2 + 1) 2^d), calculada exactamente.
*/

const N = 500;
const DMAX = 1000;
const D_LIST = [1, 2, 3, 5, 10, 20, 50, 100, 200, 500, 1000];
const BINS = 40;

const POINTS = (() => {
  const g = makeRng(2024);
  const a = new Float64Array(N * DMAX);
  for (let i = 0; i < a.length; i++) a[i] = g.uniform();
  return a;
})();
const QUERY = (() => {
  const g = makeRng(99);
  const q = new Float64Array(DMAX);
  for (let j = 0; j < DMAX; j++) q[j] = g.uniform();
  return q;
})();

type Query = 'rand' | 'center';
type Metric = 'l2' | 'l1';
type ScaleMode = 'rel' | 'abs';

/** Distancias de los N puntos (sus d primeras coordenadas) a la consulta. */
function distances(d: number, query: Query, metric: Metric): Float64Array {
  const out = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let s = 0;
    const base = i * DMAX;
    for (let j = 0; j < d; j++) {
      const q = query === 'center' ? 0.5 : QUERY[j];
      const t = POINTS[base + j] - q;
      s += metric === 'l2' ? t * t : Math.abs(t);
    }
    out[i] = metric === 'l2' ? Math.sqrt(s) : s;
  }
  return out;
}

/** Histograma de x / media (si rel) en BINS cajas sobre [lo, hi]; lo que cae a la derecha va a la última. */
function histogram(xs: Float64Array, rel: boolean, lo: number, hi: number): number[] {
  let mean = 0;
  for (const x of xs) mean += x / xs.length;
  const counts = new Array(BINS).fill(0);
  for (const x0 of xs) {
    const x = rel ? x0 / mean : x0;
    const b = Math.floor(((x - lo) / (hi - lo)) * BINS);
    if (b >= 0 && b < BINS) counts[b]++;
    else if (b >= BINS) counts[BINS - 1]++;
  }
  return counts;
}

export default function DistanceConcentration({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [di, setDi] = useState(7);
  const [query, setQuery] = useState<Query>('rand');
  const [metric, setMetric] = useState<Metric>('l2');
  const [scaleMode, setScaleMode] = useState<ScaleMode>('rel');
  const d = D_LIST[di];

  const dists = useMemo(() => distances(d, query, metric), [d, query, metric]);
  // referencia: las mismas distancias en d = 2, para comparar la anchura del histograma relativo
  const ref2 = useMemo(() => distances(2, query, metric), [query, metric]);

  let mean = 0;
  let mn = Infinity;
  let mx = 0;
  for (let i = 0; i < N; i++) {
    mean += dists[i] / N;
    mn = Math.min(mn, dists[i]);
    mx = Math.max(mx, dists[i]);
  }
  let v = 0;
  for (let i = 0; i < N; i++) v += (dists[i] - mean) ** 2;
  const sd = Math.sqrt(v / (N - 1));
  const contrast = (mx - mn) / mn;

  // histograma
  const lo = 0;
  const hi = scaleMode === 'rel' ? 2 : Math.max(mx * 1.08, 1e-9);
  const counts = histogram(dists, scaleMode === 'rel', lo, hi);
  const showRef = scaleMode === 'rel' && d !== 2;
  const counts2 = showRef ? histogram(ref2, true, lo, hi) : null;
  const cmax = Math.max(...counts, ...(counts2 ?? []), 1);

  const W = Math.max(240, w);
  const H1 = narrow ? 210 : 240;
  const mg = { l: 36, r: 12, t: 14, b: 32 };
  const sx = scaleOf(lo, hi, mg.l, W - mg.r);
  const sy = scaleOf(0, cmax * 1.12, H1 - mg.b, mg.t);
  const bw = (W - mg.l - mg.r) / BINS;
  const xt = scaleMode === 'rel' ? linearTicks(0, 2, 4) : linearTicks(0, hi, 5);
  const fx = (x: number) => (scaleMode === 'rel' ? x / mean : x);

  // panel 2: volumen de la bola inscrita
  const H2 = narrow ? 170 : 190;
  const mg2 = { l: 44, r: 12, t: 12, b: 32 };
  const DV = 30;
  const ballFrac = (dd: number) => 10 ** log10BallFraction(dd);
  const sx2 = scaleOf(1, DV, mg2.l, W - mg2.r);
  const ymin = 1e-14;
  const sy2 = logScaleOf(ymin, 1, H2 - mg2.b, mg2.t);
  const curve = Array.from({ length: DV }, (_, j) => `${j ? 'L' : 'M'}${sx2(j + 1)},${sy2(Math.max(ymin, ballFrac(j + 1)))}`).join('');
  const yt2 = [1, 1e-2, 1e-4, 1e-6, 1e-8, 1e-10, 1e-12, 1e-14].map((v2) => ({ v: v2, label: v2 === 1 ? '1' : `1e−${Math.round(-Math.log10(v2))}` }));

  const reset = () => {
    setDi(7);
    setQuery('rand');
    setMetric('l2');
    setScaleMode('rel');
  };

  const metricTex = metric === 'l2' ? '\\lVert\\cdot\\rVert_2' : '\\lVert\\cdot\\rVert_1';

  return (
    <Widget
      onReset={reset}
      hint={en ? "At $d = 100$ relative distances already form a spike around 1 (the dashed line is $d = 2$). Change $d$ and switch to Manhattan distance." : "Con $d = 100$ las distancias relativas ya son una aguja alrededor de 1 (la línea discontinua es $d = 2$). Mueve $d$ y cambia a la Manhattan."}
      controls={
        <>
          <Slider label={en ? "Dimension $d$" : "Dimensión $d$"} value={di} min={0} max={D_LIST.length - 1} step={1} onChange={setDi} format={(i) => String(D_LIST[i])} />
          <Segmented label={en ? "Horizontal axis" : "Eje horizontal"} value={scaleMode} onChange={setScaleMode} options={[{ value: 'rel', label: en ? "Distance / mean" : "Distancia / media" }, { value: 'abs', label: en ? "Absolute" : "Absoluto" }]} />
          <Segmented label={en ? "Query" : "Consulta"} value={query} onChange={setQuery} options={[{ value: 'rand', label: en ? "Random point" : "Punto al azar" }, { value: 'center', label: en ? "Cube center" : "Centro del cubo" }]} />
          <Segmented label={en ? "Metric" : "Métrica"} value={metric} onChange={setMetric} options={[{ value: 'l2', label: en ? "Euclidean" : "Euclídea" }, { value: 'l1', label: 'Manhattan' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean and standard deviation of distance" : "Media y desviación típica de la distancia"} value={`${num(mean, 3)} ${en ? 'and' : 'y'} ${num(sd, 3)}`} />
          <Readout label={en ? "Coefficient of variation $\\sigma/\\mu$" : "Coeficiente de variación $\\sigma/\\mu$"} value={num(sd / mean, 4)} />
          <Readout label={en ? "$d_{\\min}$ and $d_{\\max}$" : "$d_{\\min}$ y $d_{\\max}$"} value={`${num(mn, 3)} ${en ? 'and' : 'y'} ${num(mx, 3)}`} />
          <Readout label={en ? "Relative contrast $(d_{\\max} - d_{\\min})/d_{\\min}$" : "Contraste relativo $(d_{\\max} - d_{\\min})/d_{\\min}$"} value={num(contrast, 3)} emphasis color="var(--viz-5)" />
          <Readout label={en ? "Cube volume within the inscribed ball" : "Volumen del cubo dentro de la bola inscrita"} value={fmtFraction(log10BallFraction(d))} />
          <Readout label={en ? "Side of subcube containing 1% of the data" : "Lado del subcubo con el 1 % de los datos"} value={num(0.01 ** (1 / d), 3)} />
          <Callout tone={d >= 100 ? 'warn' : 'info'}>
            <RichText
              text={
                d >= 100
                  ? (en ? `At $d = ${d}$ the farthest point is only ${pct(contrast, 0)} farther than the nearest: the “nearest neighbor” is barely distinguishable from the rest.` : `Con $d = ${d}$ el más lejano está solo un ${pct(contrast, 0)} más lejos que el más cercano: «el vecino más próximo» apenas se distingue del resto.`)
                  : (en ? `At $d = ${d}$ the farthest point is ${num(mx / mn, 1)} times farther away than the nearest.` : `Con $d = ${d}$ el más lejano está ${num(mx / mn, 1)} veces más lejos que el más cercano.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Histogram of the ${N} distances $${metricTex}$ from the query in $[0, 1]^{${d}}$${scaleMode === 'rel' ? ', divided by their mean' : ''}` : `Histograma de las ${N} distancias $${metricTex}$ desde la consulta en $[0, 1]^{${d}}$${scaleMode === 'rel' ? ', divididas por su media' : ''}`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy} xTicks={xt} yTicks={linearTicks(0, cmax * 1.1, 3)} xLabel={scaleMode === 'rel' ? (en ? 'distance / mean distance' : 'distancia / distancia media') : (en ? 'distance' : 'distancia')} ariaLabel={en ? "Distance histogram" : "Histograma de distancias"}>
          {counts.map((c, b) => (
            <rect key={b} x={r2(mg.l + b * bw + 0.5)} y={sy(c)} width={r2(Math.max(0.5, bw - 1))} height={r2(Math.max(0, H1 - mg.b - sy(c)))} fill="var(--viz-1)" opacity={0.75} />
          ))}
          {counts2 && (
            <path
              d={counts2.map((c, b) => `${b ? 'L' : 'M'}${r2(mg.l + b * bw)},${sy(c)}L${r2(mg.l + (b + 1) * bw)},${sy(c)}`).join('')}
              fill="none"
              stroke="var(--ink-2)"
              strokeWidth={1.6}
              strokeDasharray="4 3"
            />
          )}
          <line x1={sx(fx(mn))} x2={sx(fx(mn))} y1={mg.t} y2={H1 - mg.b} stroke="var(--viz-3)" strokeWidth={2} />
          <line x1={sx(fx(mx))} x2={sx(fx(mx))} y1={mg.t} y2={H1 - mg.b} stroke="var(--viz-8)" strokeWidth={2} />
          <SvgText x={sx(fx(mn)) - 4} y={mg.t + 10} anchor="end" color="var(--viz-3)" size={10.5}>
            {en ? 'min' : 'mín'}
          </SvgText>
          <SvgText x={sx(fx(mx)) + 4} y={mg.t + 10} color="var(--viz-8)" size={10.5}>
            {en ? 'max' : 'máx'}
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: en ? `distances to 500 points in d = ${d}` : `distancias a los 500 puntos en d = ${d}`, color: 'var(--viz-1)', kind: 'area' },
          ...(showRef ? [{ label: en ? "same distances at d = 2, for reference" : "las mismas en d = 2, como referencia", color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          { label: en ? "nearest neighbor" : "vecino más próximo", color: 'var(--viz-3)', kind: 'line' },
          { label: en ? "farthest point" : "punto más lejano", color: 'var(--viz-8)', kind: 'line' },
        ]}
      />
      <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
        <RichText text={en ? "Fraction of $[0, 1]^d$ volume inside the inscribed ball of radius $1/2$ (log scale)" : "Fracción del volumen de $[0, 1]^d$ dentro de la bola inscrita de radio $1/2$ (escala logarítmica)"} />
      </div>
      <Frame width={W} height={H2} m={mg2} sx={sx2} sy={sy2} xTicks={linearTicks(1, DV, 6).filter((t) => t.v >= 1)} yTicks={yt2} xLabel={en ? "dimension d" : "dimensión d"} ariaLabel={en ? "Fraction of cube volume in the inscribed ball" : "Fracción del volumen del cubo en la bola inscrita"}>
        <path d={curve} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} />
        {Array.from({ length: DV }, (_, j) => (
          <circle key={j} cx={sx2(j + 1)} cy={sy2(Math.max(ymin, ballFrac(j + 1)))} r={d === j + 1 ? 6 : 2.4} fill={d === j + 1 ? 'var(--viz-5)' : 'var(--viz-2)'} stroke="var(--viz-surface)" strokeWidth={d === j + 1 ? 2 : 0} />
        ))}
        {d <= DV && (
          <SvgText x={Math.min(W - mg2.r - 4, sx2(d) + 9)} y={sy2(Math.max(ymin, ballFrac(d))) - 8} anchor={sx2(d) > W - 140 ? 'end' : 'start'} color="var(--viz-5)">
            {`d = ${d}: ${fmtFraction(log10BallFraction(d))}`}
          </SvgText>
        )}
        {d > DV && (
          <SvgText x={W - mg2.r - 4} y={mg2.t + 12} anchor="end" color="var(--viz-5)">
            {`d = ${d}: ${fmtFraction(log10BallFraction(d))}, ${en ? 'off scale' : 'fuera de la escala'}`}
          </SvgText>
        )}
      </Frame>
    </Widget>
  );
}
