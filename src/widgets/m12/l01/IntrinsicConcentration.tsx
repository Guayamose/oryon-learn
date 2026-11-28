import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, makeRng, num, r2, Frame, SvgText, scaleOf, logScaleOf, linearTicks, panelTitle } from './lib';
import { pairwiseDist, mean, sd, median, chiPdf, chiMean } from './core';

/*
  Interactivo 1 de m12-l01: la dimensión que importa es la intrínseca.
  Pregunta: ¿de qué depende que todas las distancias se parezcan: de la dimensión ambiente d o de la intrínseca m?
  Modelo explícito. n = 200 puntos. Variedad de dimensión m: o bien un subespacio con coordenadas N(0, 1), o bien la
  esfera S^m (m + 1 coordenadas normalizadas). Se incrusta en R^d con una rotación; como una rotación ortogonal no
  cambia ninguna distancia, no se aplica: la variedad ocupa las primeras coordenadas y el resto son ceros (más el
  ruido). El ruido es gaussiano isótropo N(0, sigma^2) en las d coordenadas, y es lo único que hace que d importe.
  Panel 1: histograma de las 19 900 distancias por pares, divididas por su media, con la curva exacta de
  sqrt(2 chi^2_m) cuando no hay ruido ni esfera. Panel 2: contraste relativo mediano (d_max - d_min)/d_min desde cada punto
  de consulta frente a d, para la nube que llena el espacio, la variedad actual y la variedad con el ruido actual.
*/

const N = 200;
const DMAX = 1000;
const LIST = [2, 3, 5, 10, 20, 50, 100, 200, 500, 1000];
const BINS = 44;
const HI = 2.6;

const G = (() => {
  const g = makeRng(1201);
  const a = new Float64Array(N * (DMAX + 1));
  for (let i = 0; i < a.length; i++) a[i] = g.normal();
  return a;
})();
const E = (() => {
  const g = makeRng(1202);
  const a = new Float64Array(N * DMAX);
  for (let i = 0; i < a.length; i++) a[i] = g.normal();
  return a;
})();

type Mode = 'subspace' | 'sphere' | 'full';

/** Nube de n puntos en R^dd: variedad en las primeras coordenadas más ruido N(0, sigma^2) en todas. */
function build(n: number, d: number, m: number, mode: Mode, sigma: number): { X: Float64Array; dd: number } {
  const mm = mode === 'full' ? d : m;
  const lat = mode === 'sphere' ? m + 1 : mm;
  const dd = sigma > 0 ? d : lat;
  const X = new Float64Array(n * dd);
  for (let i = 0; i < n; i++) {
    let s = 1;
    if (mode === 'sphere') {
      let q = 0;
      for (let j = 0; j < lat; j++) q += G[i * (DMAX + 1) + j] ** 2;
      s = 1 / Math.sqrt(q);
    }
    for (let j = 0; j < dd; j++) {
      let v = j < lat ? G[i * (DMAX + 1) + j] * s : 0;
      if (sigma > 0) v += sigma * E[i * DMAX + j];
      X[i * dd + j] = v;
    }
  }
  return { X, dd };
}

/** Mediana, sobre los puntos de consulta, de (d_max - d_min) / d_min. */
function medianContrast(D: Float64Array, n: number): number {
  const c: number[] = [];
  for (let i = 0; i < n; i++) {
    let mn = Infinity;
    let mx = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const v = D[i * n + j];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    c.push((mx - mn) / mn);
  }
  return median(c);
}

export default function IntrinsicConcentration({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [di, setDi] = useState(8); // d = 500
  const [mi, setMi] = useState(1); // m = 3
  const [mode, setMode] = useState<Mode>('subspace');
  const [sigma, setSigma] = useState(0);

  const d = LIST[di];
  const mReq = LIST[mi];
  const m = mode === 'full' ? d : mode === 'sphere' ? Math.min(mReq, d - 1) : Math.min(mReq, d);
  const exact = sigma === 0 && mode !== 'sphere';

  const stats = useMemo(() => {
    const { X, dd } = build(N, d, m, mode, sigma);
    const D = pairwiseDist(X, N, dd);
    const vals: number[] = [];
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) vals.push(D[i * N + j]);
    const mu = mean(vals);
    const counts = new Array(BINS).fill(0);
    for (const v of vals) counts[Math.min(BINS - 1, Math.floor((v / mu / HI) * BINS))]++;
    return { mu, cv: sd(vals) / mu, counts, pairs: vals.length, contrast: medianContrast(D, N) };
  }, [d, m, mode, sigma]);

  // panel 2: contraste relativo frente a d (100 puntos, para que el barrido sea barato)
  const sweep = useMemo(() => {
    const n = 100;
    const run = (dd: number, mode2: Mode, mm: number, sg: number) => {
      if (mode2 === 'sphere' && dd < mm + 1) return NaN;
      if (mode2 === 'subspace' && dd < mm) return NaN;
      const { X, dd: d2 } = build(n, dd, mm, mode2, sg);
      return medianContrast(pairwiseDist(X, n, d2), n);
    };
    return LIST.map((dd) => ({
      d: dd,
      full: run(dd, 'full', dd, 0),
      mani: mode === 'full' ? NaN : run(dd, mode, mReq, 0),
      noisy: mode === 'full' || sigma === 0 ? NaN : run(dd, mode, mReq, sigma),
    }));
  }, [mode, mReq, sigma]);

  const W = Math.max(240, w);
  // ---- panel 1
  const H1 = narrow ? 210 : 240;
  const mg = { l: 40, r: 12, t: 14, b: 32 };
  const sx = scaleOf(0, HI, mg.l, W - mg.r);
  const bw = (W - mg.l - mg.r) / BINS;
  const binW = HI / BINS;
  // curva exacta: r = D / E[D] con D = sqrt(2) U, U ~ chi_m  =>  r = U / E[U]
  const theory = useMemo(() => {
    if (!exact) return null;
    const eu = chiMean(m);
    const pts: number[] = [];
    for (let b = 0; b < BINS; b++) {
      const r = (b + 0.5) * binW;
      pts.push(stats.pairs * binW * eu * chiPdf(r * eu, m));
    }
    const euCv = Math.sqrt(Math.max(0, m - eu * eu)) / eu;
    return { pts, cv: euCv };
  }, [exact, m, stats.pairs, binW]);
  const cmax = Math.max(...stats.counts, ...(theory?.pts ?? [0]), 1);
  const sy = scaleOf(0, cmax * 1.1, H1 - mg.b, mg.t);

  // ---- panel 2
  const H2 = narrow ? 190 : 210;
  const mg2 = { l: 44, r: 12, t: 14, b: 34 };
  const fin = sweep.flatMap((s) => [s.full, s.mani, s.noisy]).filter((v) => Number.isFinite(v)) as number[];
  const ymax = Math.max(...fin, 0.5);
  const ymin = Math.max(1e-3, Math.min(...fin, 1) * 0.7);
  const sx2 = logScaleOf(2, 1000, mg2.l, W - mg2.r);
  const sy2 = logScaleOf(ymin, ymax * 1.4, H2 - mg2.b, mg2.t);
  const path = (key: 'full' | 'mani' | 'noisy') => {
    let s = '';
    let on = false;
    for (const p of sweep) {
      const v = p[key];
      if (!Number.isFinite(v)) {
        on = false;
        continue;
      }
      s += `${on ? 'L' : 'M'}${sx2(p.d)},${sy2(Math.max(v, ymin))}`;
      on = true;
    }
    return s;
  };
  const yTicks2 = [0.001, 0.01, 0.1, 1, 10, 100].filter((v) => v >= ymin && v <= ymax * 1.4).map((v) => ({ v, label: String(v).replace('0.', '0.') }));
  const curCur = sweep[di];

  const reset = () => {
    setDi(8);
    setMi(1);
    setMode('subspace');
    setSigma(0);
  };

  const modeTex = mode === 'sphere' ? `\\mathbb{S}^{${m}}` : `\\R^{${m}}`;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "At $d = 500$ and $m = 3$, contrast is high. Change $d$ and see that it stays the same. Switch to Fills the space or increase noise to make $d$ matter." : "Con $d = 500$ y $m = 3$ el contraste es alto. Cambia $d$: no se mueve nada. Pasa a «Llena el espacio» o sube el ruido: ahora sí."}
      controls={
        <>
          <Segmented
            label={en ? "Where the data lie" : "Qué ocupan los datos"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'subspace', label: (en ? "Subspace" : 'Subespacio') },
              { value: 'sphere', label: (en ? "Sphere" : 'Esfera') },
              { value: 'full', label: (en ? "Fills the space" : 'Llena el espacio') },
            ]}
          />
          <Slider label={en ? "Ambient dimension $d$" : "Dimensión ambiente $d$"} value={di} min={0} max={LIST.length - 1} step={1} onChange={setDi} format={(i) => String(LIST[i])} />
          <Slider label={en ? "Intrinsic dimension $m$" : "Dimensión intrínseca $m$"} value={mi} min={0} max={LIST.length - 1} step={1} onChange={setMi} format={(i) => (mode === 'full' ? `${d} (= d)` : String(LIST[i]))} disabled={mode === 'full'} />
          <Slider label={en ? "Noise $\\sigma$ across $d$ coordinates" : "Ruido $\\sigma$ en las $d$ coordenadas"} value={sigma} min={0} max={0.3} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Effective $d$ and $m$" : "$d$ y $m$ efectivas"} value={(en ? `${d} and ${m}` : `${d} y ${m}`)} />
          <Readout label={en ? "Coefficient of variation $\\sigma_D/\\mu_D$" : "Coeficiente de variación $\\sigma_D/\\mu_D$"} value={num(stats.cv, 3)} emphasis color="var(--viz-5)" />
          {theory && <Readout label={en ? "Theory from exact $\\sqrt{2\\chi^2_m}$" : "Teórico, $\\sqrt{2\\chi^2_m}$ exacto"} value={num(theory.cv, 3)} />}
          <Readout label={en ? "Median relative contrast" : "Contraste relativo mediano"} value={num(stats.contrast, 3)} emphasis color="var(--viz-5)" />
          <Callout tone={stats.cv < 0.1 ? 'warn' : 'info'}>
            <RichText
              text={
                sigma > 0 && mode !== 'full'
                  ? (en ? `Noise adds a term with mean $2\\sigma^2 d = ${num(2 * sigma * sigma * d, 2)}$ to each squared distance. It grows with $d$ and causes concentration, so ambient dimension now matters.` : `Con ruido, a cada distancia al cuadrado se le suma un término de media $2\\sigma^2 d = ${num(2 * sigma * sigma * d, 2)}$, que crece con $d$ y concentra: ahora la dimensión ambiente sí importa.`)
                  : mode === 'full'
                    ? (en ? `The cloud fills $\\R^{${d}}$. Here $m = d$, and the coefficient of variation falls as $1/\\sqrt{2m}$.` : `La nube llena $\\R^{${d}}$: $m = d$ y el coeficiente de variación baja como $1/\\sqrt{2m}$.`)
                    : (en ? `The data lie in $${modeTex}$. Distances at $d = ${d}$ are the same as at $d = ${m}$, so only $m$ matters.` : `Los datos viven en $${modeTex}$: las distancias son las mismas con $d = ${d}$ que con $d = ${m}$. Solo importa $m$.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={(en ? `Histogram of ${stats.pairs.toLocaleString("en-US")} pairwise distances divided by their mean` : `Histograma de las ${String(stats.pairs).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} distancias por pares, divididas por su media`)} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, HI, 5)} yTicks={linearTicks(0, cmax * 1.1, 3)} xLabel={en ? "distance / mean distance" : "distancia / distancia media"} ariaLabel={en ? "Histogram of relative pairwise distances" : "Histograma de distancias por pares relativas"}>
          {stats.counts.map((c, b) => (
            <rect key={b} x={r2(mg.l + b * bw + 0.5)} y={sy(c)} width={r2(Math.max(0.5, bw - 1))} height={r2(Math.max(0, H1 - mg.b - sy(c)))} fill="var(--viz-1)" opacity={0.75} />
          ))}
          {theory && <path d={theory.pts.map((c, b) => `${b ? 'L' : 'M'}${sx((b + 0.5) * binW)},${sy(c)}`).join('')} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="4 3" />}
          <line x1={sx(1)} x2={sx(1)} y1={mg.t} y2={H1 - mg.b} stroke="var(--viz-5)" strokeWidth={1.5} opacity={0.7} />
        </Frame>
      </div>
      <Legend
        items={[
          { label: (en ? "measured distances" : 'distancias medidas'), color: 'var(--viz-1)', kind: 'area' },
          ...(theory ? [{ label: (en ? "exact density of $\\sqrt{2\\chi^2_m}$" : 'densidad exacta de $\\sqrt{2\\chi^2_m}$'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          { label: (en ? "the mean" : 'la media'), color: 'var(--viz-5)', kind: 'line' },
        ]}
      />
      <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
        <RichText text={en ? "Relative contrast $(d_{\\max} - d_{\\min})/d_{\\min}$ (median over query points) versus $d$, with 100 points" : "Contraste relativo $(d_{\\max} - d_{\\min})/d_{\\min}$ (mediana sobre los puntos de consulta) frente a $d$, con 100 puntos"} />
      </div>
      <Frame width={W} height={H2} m={mg2} sx={sx2} sy={sy2} xTicks={LIST.filter((v) => [2, 10, 100, 1000].includes(v)).map((v) => ({ v, label: String(v) }))} yTicks={yTicks2} xLabel={en ? "ambient dimension d" : "dimensión ambiente d"} ariaLabel={en ? "Relative contrast versus ambient dimension" : "Contraste relativo frente a la dimensión ambiente"}>
        <path d={path('full')} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} />
        {mode !== 'full' && <path d={path('mani')} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />}
        {sigma > 0 && mode !== 'full' && <path d={path('noisy')} fill="none" stroke="var(--viz-8)" strokeWidth={2.2} strokeDasharray="5 3" />}
        {sweep.map((p) => Number.isFinite(p.full) && <circle key={`f${p.d}`} cx={sx2(p.d)} cy={sy2(Math.max(p.full, ymin))} r={p.d === d ? 5.5 : 2.6} fill="var(--viz-2)" />)}
        {mode !== 'full' && sweep.map((p) => Number.isFinite(p.mani) && <circle key={`m${p.d}`} cx={sx2(p.d)} cy={sy2(Math.max(p.mani, ymin))} r={p.d === d ? 5.5 : 2.6} fill="var(--viz-1)" />)}
        {sigma > 0 && mode !== 'full' && sweep.map((p) => Number.isFinite(p.noisy) && <circle key={`n${p.d}`} cx={sx2(p.d)} cy={sy2(Math.max(p.noisy, ymin))} r={p.d === d ? 5.5 : 2.6} fill="var(--viz-8)" />)}
        <line x1={sx2(d)} x2={sx2(d)} y1={mg2.t} y2={H2 - mg2.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
        {curCur && Number.isFinite(curCur.full) && (
          <SvgText x={Math.min(W - mg2.r - 2, sx2(d) + 8)} y={sy2(Math.max(curCur.full, ymin)) - 8} anchor={sx2(d) > W - 120 ? 'end' : 'start'} color="var(--viz-2)" size={10.5}>
            {num(curCur.full, 2)}
          </SvgText>
        )}
      </Frame>
      <Legend
        items={[
          { label: (en ? "space-filling point cloud ($m = d$)" : 'nube que llena el espacio ($m = d$)'), color: 'var(--viz-2)', kind: 'line' },
          ...(mode !== 'full' ? [{ label: (en ? `manifold with $m = ${m}$` : `variedad con $m = ${m}$`), color: 'var(--viz-1)', kind: 'line' as const }] : []),
          ...(sigma > 0 && mode !== 'full' ? [{ label: (en ? `manifold with noise $\\sigma = ${num(sigma, 2)}$` : `variedad con ruido $\\sigma = ${num(sigma, 2)}$`), color: 'var(--viz-8)', kind: 'dash' as const }] : []),
        ]}
      />
    </Widget>
  );
}
