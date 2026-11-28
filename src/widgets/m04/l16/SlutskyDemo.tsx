import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Histogram, LineChart, Slider, Segmented, Button, Readout, Callout, RichText } from '@/widgets/kit';
import { normCdf, normPdf, kolmogorov, panelTitle, num, rng, useNarrow } from './lib';

/*
  Interactivo 4 de m04-l16: Slutsky en acción.
  Con una población asimétrica se comparan, para el mismo conjunto de muestras (M = 2500 réplicas),
    T_n = sqrt(n)(media - mu)/sigma    (sigma conocida: el CLT directo)
    t_n = sqrt(n)(media - mu)/S_n      (sigma estimada: Slutsky, porque S_n -> sigma en probabilidad).
  Ambas tienden a N(0, 1); la segunda, más despacio. Se leen distancias de Kolmogorov, colas y la dispersión de S_n/sigma.
*/

const M = 2500;
const NS = [3, 5, 8, 12, 20, 30, 50, 80, 120, 200, 350, 600];
const NMAX = NS[NS.length - 1];

type Pop = 'exp' | 'lognormal' | 'chi2' | 'unif';
interface PopDef {
  label: string;
  mu: number;
  sigma: number;
  skew: string;
  draw: (r: ReturnType<typeof rng>) => number;
}
const E1 = Math.E;
const POPS: Record<Pop, PopDef> = {
  exp: { label: 'Exponencial(1)', mu: 1, sigma: 1, skew: '2', draw: (r) => -Math.log(1 - r.uniform()) },
  chi2: { label: 'Chi-cuadrado(1)', mu: 1, sigma: Math.SQRT2, skew: '2.83', draw: (r) => r.normal() ** 2 },
  lognormal: { label: 'Log-normal(0, 1)', mu: Math.exp(0.5), sigma: Math.sqrt((E1 - 1) * E1), skew: '6.18', draw: (r) => Math.exp(r.normal()) },
  unif: { label: 'Uniforme(0, 1)', mu: 0.5, sigma: Math.sqrt(1 / 12), skew: '0', draw: (r) => r.uniform() },
};

const COL_T = 'var(--viz-1)';
const COL_S = 'var(--viz-2)';

function simulatePop(pop: Pop, seed: number) {
  const d = POPS[pop];
  const r = rng(seed * 7919 + pop.length * 131);
  const T: number[][] = NS.map(() => new Array(M));
  const t: number[][] = NS.map(() => new Array(M));
  const ratio: number[][] = NS.map(() => new Array(M));
  for (let m = 0; m < M; m++) {
    let s = 0;
    let q = 0;
    let g = 0;
    for (let k = 1; k <= NMAX; k++) {
      const x = d.draw(r);
      s += x;
      q += x * x;
      if (k === NS[g]) {
        const mean = s / k;
        const S = Math.sqrt(Math.max(1e-300, (q - k * mean * mean) / (k - 1)));
        const z = Math.sqrt(k) * (mean - d.mu);
        T[g][m] = z / d.sigma;
        t[g][m] = z / S;
        ratio[g][m] = S / d.sigma;
        g++;
      }
    }
  }
  const dT = T.map((a) => kolmogorov(a, normCdf));
  const dt = t.map((a) => kolmogorov(a, normCdf));
  return { T, t, ratio, dT, dt };
}

const frac = (a: number[], f: (v: number) => boolean) => a.filter(f).length / a.length;
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const sd = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length);
};

export default function SlutskyDemo({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [pop, setPop] = useState<Pop>('exp');
  const [gi, setGi] = useState(3);
  const [seed, setSeed] = useState(1);
  const sim = useMemo(() => simulatePop(pop, seed), [pop, seed]);
  const n = NS[gi];
  const Tn = sim.T[gi];
  const tn = sim.t[gi];
  const rn = sim.ratio[gi];

  const overlay = { f: normPdf, name: 'N(0, 1)', color: 'var(--ink)' };
  const series = useMemo(
    () => [
      { name: (en ? "T_n (σ known)" : 'T_n (σ conocida)'), color: COL_T, points: NS.map((v, i) => [v, sim.dT[i]] as [number, number]) },
      { name: (en ? "t_n (σ estimated)" : 't_n (σ estimada)'), color: COL_S, points: NS.map((v, i) => [v, sim.dt[i]] as [number, number]) },
    ],
    [sim, en],
  );
  const cover = frac(tn, (v) => Math.abs(v) <= 1.96);
  const reset = () => {
    setPop('exp');
    setGi(3);
    setSeed(1);
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Raise $n$ and watch both histograms approach the bell. With highly skewed populations, $t_n$ (orange, using $S_n$) lags behind and its tails remain skewed." : "Sube $n$ y mira cómo ambos histogramas se acercan a la campana. Con poblaciones muy asimétricas, el de $t_n$ (naranja, con $S_n$) va por detrás y sus colas quedan sesgadas."}
      controls={
        <>
          <Segmented<Pop> label={en ? "Population" : "Población"} value={pop} onChange={setPop} options={(Object.keys(POPS) as Pop[]).map((k) => ({ value: k, label: en ? ({ exp: "Exponential(1)", chi2: "Chi-squared(1)", lognormal: "Log-normal(0, 1)", unif: "Uniform(0, 1)" } as Record<Pop, string>)[k] : POPS[k].label }))} />
          <Slider label={en ? "Sample size $n$" : "Tamaño de muestra $n$"} value={gi} min={0} max={NS.length - 1} step={1} onChange={setGi} format={() => String(n)} color="var(--viz-3)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New replicates" : "Otras réplicas"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Kolmogorov distance from $T_n$ to $\\Normal(0,1)$" : "distancia de Kolmogorov de $T_n$ a $\\Normal(0,1)$"} value={num(sim.dT[gi], 3)} color={COL_T} emphasis />
          <Readout label={en ? "Kolmogorov distance from $t_n$ to $\\Normal(0,1)$" : "distancia de Kolmogorov de $t_n$ a $\\Normal(0,1)$"} value={num(sim.dt[gi], 3)} color={COL_S} emphasis />
          <Readout label={en ? "$\\Pr(t_n < -1.96)$ (nominal $0.025$)" : "$\\Pr(t_n < -1.96)$ (nominal $0.025$)"} value={num(frac(tn, (v) => v < -1.96), 3)} />
          <Readout label={en ? "$\\Pr(t_n > 1.96)$ (nominal $0.025$)" : "$\\Pr(t_n > 1.96)$ (nominal $0.025$)"} value={num(frac(tn, (v) => v > 1.96), 3)} />
          <Readout label={en ? "coverage of interval $\\bar X \\pm 1.96\\,S_n/\\sqrt n$" : "cobertura del intervalo $\\bar X \\pm 1.96\\,S_n/\\sqrt n$"} value={`${num(100 * cover, 1)} %`} />
          <Readout label={en ? "$S_n/\\sigma$: mean and standard deviation" : "$S_n/\\sigma$: media y desviación típica"} value={`${num(mean(rn), 3)} ${en ? "and" : "y"} ${num(sd(rn), 3)}`} />
          <Callout tone="info">
            <RichText text={en ? `$S_n \\to \\sigma$ in probability: the standard deviation of $S_n/\\sigma$ is ${num(sd(rn), 2)} at $n = ${n}$ and shrinks like $1/\\sqrt n$. By Slutsky, $t_n$ and $T_n$ share a limit but differ for finite $n$ (population skewness: ${POPS[pop].skew}).` : `$S_n \\to \\sigma$ en probabilidad: la dispersión de $S_n/\\sigma$ es ${num(sd(rn), 2)} con $n = ${n}$ y se encoge como $1/\\sqrt n$. Por Slutsky, $t_n$ y $T_n$ tienen el mismo límite, pero con $n$ finito difieren (asimetría de la población: ${POPS[pop].skew}).`} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.7rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`$T_n = \\sqrt n(\\bar X_n - \\mu)/\\sigma$, ${en ? "with" : "con"} $n = ${n}$`} />
          </div>
          <Histogram values={Tn} bins={36} domain={[-4, 4]} density color={COL_T} overlay={overlay} height={narrow ? 190 : 220} name="T_n" y={{ domain: [0, 0.55] }} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`$t_n = \\sqrt n(\\bar X_n - \\mu)/S_n$, ${en ? "with" : "con"} $n = ${n}$`} />
          </div>
          <Histogram values={tn} bins={36} domain={[-4, 4]} density color={COL_S} overlay={overlay} height={narrow ? 190 : 220} name="t_n" y={{ domain: [0, 0.55] }} />
        </div>
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? "Kolmogorov distance to standard normal versus $n$ (logarithmic scale)" : "Distancia de Kolmogorov a la normal estándar según $n$ (escala logarítmica)"} />
        </div>
        <LineChart series={series} x={{ log: true, domain: [3, NMAX], label: 'n', ticks: 5 }} y={{ domain: [0, Math.max(0.1, ...sim.dT, ...sim.dt) * 1.05], label: (en ? "distance" : 'distancia') }} height={narrow ? 170 : 190} marker={n} />
      </div>
    </Widget>
  );
}
