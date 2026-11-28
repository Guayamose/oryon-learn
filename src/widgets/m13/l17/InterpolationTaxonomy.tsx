import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Plot, Curve, LineChart, num, useNarrow, usePlot, r2 } from '@/widgets/kit';
import { data1D, fStar, nn1, laplaceInterp, nwSingular, gaussCoefs, gaussEval } from './lib';

/*
  Interactivo 3 de m13-l17: benigno, templado o catastrófico.
  Modelo explícito: x ~ U[0, 1], y = sen(2 pi x) + sigma * N(0, 1). Cuatro interpoladores:
   - 1-NN;
   - Nadaraya-Watson con núcleo singular K(u) = |u|^{-a} 1{|u| <= 1}, a = 0.45 < d/2 y ventana h = n^{-1/3}
     (Belkin, Rakhlin y Tsybakov, 2019);
   - kernel ridge sin regularizar con núcleo de Laplace e^{-|s-t|/0.2}: en 1D es un spline exponencial (forma cerrada);
   - kernel ridge sin regularizar con núcleo gaussiano e^{-(s-t)^2/(2 * 0.05^2)}, por Cholesky, solo mientras la
     matriz de Gram admite Cholesky y n / min(L_ii^2) no pasa de 1e13 (indicador de mal condicionamiento).
  El riesgo en exceso es la media de (f_n - f*)^2 sobre 600 puntos equiespaciados, promediada en 12 semillas
  (para el gaussiano, mediana de 60 semillas calculables, y solo si lo son al menos 30).
*/

type Method = 'nn' | 'nw' | 'lap' | 'gau';
const N_GRID = [8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384, 512, 768, 1024];
const SEEDS = 12;
const GAU_SEEDS = 60;
const TEST = Array.from({ length: 600 }, (_, i) => (i + 0.5) / 600);
const L_LAP = 0.2;
const L_GAU = 0.05;
const A_NW = 0.45;
const COND_MAX = 1e13;

const methodMetadata = (en: boolean): Record<Method, { name: string; color: string }> => ({
  nn: { name: '1-NN', color: 'var(--viz-2)' },
  nw: { name: (en ? "Singular Nadaraya–Watson" : 'Nadaraya-Watson singular'), color: 'var(--viz-3)' },
  lap: { name: (en ? "Unregularized Laplace" : 'Laplace sin regularizar'), color: 'var(--viz-1)' },
  gau: { name: (en ? "Unregularized Gaussian" : 'gaussiano sin regularizar'), color: 'var(--viz-8)' },
});

type Pred = ((t: number) => number) | null;

function predictor(m: Method, x: Float64Array, y: Float64Array): Pred {
  const n = x.length;
  if (m === 'nn') return (t) => nn1(x, y, t);
  if (m === 'nw') {
    const h = n ** (-1 / 3);
    return (t) => nwSingular(x, y, t, A_NW, h);
  }
  if (m === 'lap') return (t) => laplaceInterp(x, y, t, L_LAP);
  const g = gaussCoefs(x, y, L_GAU);
  if (!g || g.cond > COND_MAX) return null;
  return (t) => gaussEval(x, g.alpha, t, L_GAU);
}

function excess(pred: (t: number) => number): number {
  let s = 0;
  for (const t of TEST) s += (pred(t) - fStar(t)) ** 2;
  return s / TEST.length;
}

function Dots({ x, y }: { x: Float64Array; y: Float64Array }) {
  const { sx, sy } = usePlot();
  const r = x.length > 300 ? 1.6 : x.length > 100 ? 2.4 : 3.4;
  return (
    <g>
      {Array.from(x, (xi, i) => (
        <circle key={i} cx={r2(sx(xi))} cy={r2(sy(Math.max(-2.6, Math.min(2.6, y[i]))))} r={r} fill="var(--ink-3)" opacity={0.75} />
      ))}
    </g>
  );
}

export default function InterpolationTaxonomy({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [method, setMethod] = useState<Method>('nn');
  const [ni, setNi] = useState(6);
  const [sigma, setSigma] = useState(0.5);
  const s2 = sigma * sigma;

  const curves = useMemo(() => {
    const out: Record<Method, [number, number][]> = { nn: [], nw: [], lap: [], gau: [] };
    for (const n of N_GRID) {
      const acc: Record<Method, number[]> = { nn: [], nw: [], lap: [], gau: [] };
      for (let s = 0; s < SEEDS; s++) {
        const { x, y } = data1D(n, sigma, 1000 * n + s);
        for (const m of ['nn', 'nw', 'lap'] as Method[]) acc[m].push(excess(predictor(m, x, y) as (t: number) => number));
      }
      // el gaussiano tiene colas enormes: mediana de GAU_SEEDS muestras, solo hasta n = 48
      if (n <= 48)
        for (let s = 0; s < GAU_SEEDS; s++) {
          const { x, y } = data1D(n, sigma, 500000 + 1000 * n + s);
          const p = predictor('gau', x, y);
          if (p) acc.gau.push(excess(p));
        }
      for (const m of ['nn', 'nw', 'lap', 'gau'] as Method[]) {
        // el gaussiano se dibuja solo si al menos la mitad de sus muestras son calculables en doble precisión
        const v = acc[m];
        if (m === 'gau') {
          if (v.length >= GAU_SEEDS / 2) {
            const s = [...v].sort((a, b) => a - b);
            const h = s.length >> 1;
            out[m].push([n, s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2]);
          }
        } else if (v.length === SEEDS) out[m].push([n, v.reduce((a, b) => a + b, 0) / SEEDS]);
      }
    }
    return out;
  }, [sigma]);

  const n = N_GRID[ni];
  const sample = useMemo(() => data1D(n, sigma, 1000 * n), [n, sigma]);
  const pred = useMemo(() => predictor(method, sample.x, sample.y), [method, sample]);
  const fitPts = useMemo(() => {
    if (!pred) return [];
    const pts: [number, number][] = [];
    const M = 900;
    for (let i = 0; i <= M; i++) {
      const t = i / M;
      pts.push([t, Math.max(-2.8, Math.min(2.8, pred(t)))]);
    }
    return pts;
  }, [pred]);
  const truth = useMemo(() => Array.from({ length: 301 }, (_, i) => [i / 300, fStar(i / 300)] as [number, number]), []);
  const cur = curves[method].find((p) => p[0] === n);
  const lastGau = curves.gau.length ? curves.gau[curves.gau.length - 1] : null;

  // los valores por encima de 10^6 (el gaussiano) se dibujan en el borde superior del eje
  const meta = methodMetadata(en);
  const series = (['nn', 'nw', 'lap', 'gau'] as Method[]).map((m) => ({ name: meta[m].name, points: curves[m].map(([a, b]) => [a, Math.min(b, 1e6)] as [number, number]), color: meta[m].color }));
  series.push({ name: 'σ²', points: [[8, s2], [1024, s2]], color: 'var(--ink-2)', dashed: true } as (typeof series)[number]);
  series.push({ name: '2σ²/3', points: [[8, (2 * s2) / 3], [1024, (2 * s2) / 3]], color: 'var(--ink-3)', dashed: true } as (typeof series)[number]);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setMethod('nn');
        setNi(6);
        setSigma(0.5);
      }}
      hint={en ? "Select a method and vary $n$. Compare the fit above with excess risk below." : "Elige un método y recorre $n$: arriba ves cómo interpola los datos; abajo, si su riesgo en exceso baja a cero, se estanca o se dispara."}
      controls={
        <>
          <Segmented
            value={method}
            options={(['nn', 'nw', 'lap', 'gau'] as Method[]).map((m) => ({ value: m, label: meta[m].name }))}
            onChange={(v) => setMethod(v as Method)}
          />
          <Slider label={en ? "Sample count $n$" : "Muestras $n$"} value={ni} min={0} max={N_GRID.length - 1} step={1} onChange={(v) => setNi(Math.round(v))} format={(v) => String(N_GRID[Math.round(v)])} />
          <Slider label={en ? "Noise $\\sigma$" : "Ruido $\\sigma$"} value={sigma} min={0.1} max={1} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={(en ? `Excess risk (${method === 'gau' ? 'median' : 'mean'}), ${meta[method].name}, n = ${n}` : `Riesgo en exceso (${method === 'gau' ? 'mediana' : 'media'}), ${meta[method].name}, n = ${n}`)} value={cur ? num(cur[1], 4) : (en ? "unavailable" : 'no calculable')} color={meta[method].color} emphasis />
          <Readout label={en ? "Excess risk divided by σ²" : "El mismo, dividido por σ²"} value={cur ? num(cur[1] / s2, 3) : (en ? "unavailable" : 'no calculable')} />
          {lastGau && <Readout label={en ? "Gaussian: largest n computable in double precision" : "Gaussiano: mayor n calculable en doble precisión"} value={String(lastGau[0])} color={meta.gau.color} />}
          <Callout tone="info">
            <RichText text={en ? "Dashed lines mark $\\sigma^2$ and $2\\sigma^2/3$. Benign risk approaches zero, tempered risk plateaus in proportion to $\\sigma^2$, and catastrophic risk grows without bound." : "Las líneas discontinuas marcan $\\sigma^2$ y $2\\sigma^2/3$. Un método benigno baja hacia 0; uno templado se queda en una meseta proporcional a $\\sigma^2$; uno catastrófico crece sin límite."} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[0, 1]} y={[-2.8, 2.8]} equal={false} height={narrow ? 240 : 300} xLabel="x" margin={{ left: 30, bottom: 26 }} ariaLabel={en ? "Data and fitted function" : "Datos y función ajustada"}>
            <Dots x={sample.x} y={sample.y} />
            <Curve points={truth} color="var(--ink-2)" dashed width={1.6} />
            {pred && <Curve points={fitPts} color={meta[method].color} width={1.8} />}
          </Plot>
          {!pred && (
            <div style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>
              {en ? "At this n, the Gaussian Gram matrix loses positive definiteness in double precision, so the interpolant cannot be computed." : "Con este n, la matriz de Gram gaussiana ya no es definida positiva en doble precisión: el interpolante no se puede calcular."}
            </div>
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 260 : 300}
            series={series}
            marker={n}
            x={{ label: 'n (log)', log: true, domain: [8, 1024] }}
            y={{ label: (en ? "excess risk (log)" : 'riesgo en exceso (log)'), log: true, domain: [0.003, 1e6] }}
          />
        </div>
      </div>
    </Widget>
  );
}
