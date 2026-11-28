import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useId, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  FunctionGraph,
  PointMark,
  Select,
  Button,
  Readout,
  Callout,
  Legend,
  LiveTex,
  RichText,
  Player,
  useStepper,
  ROLE,
  rng,
} from '@/widgets/kit';
import {
  Bars,
  PlotText,
  useNarrow,
  num,
  binomPmf,
  poisPmf,
  negbinPmf,
  hyperPmf,
  gammaPdf,
  chi2Pdf,
  betaPdf,
  laplacePdf,
  tPdf,
  tSf,
  cauchyPdf,
  lognormPdf,
  paretoPdf,
  normPdf,
  sampleExp,
  sampleGamma,
  samplePareto,
  unif1,
  freqTable,
  histDensity,
  tvDistance,
  type Gen,
} from './lib';

/*
  Interactivo 1 de m04-l09: mapa de relaciones entre distribuciones.
  Pregunta: ¿cómo se obtienen unas leyes a partir de otras (sumas, límites, cocientes, transformaciones), y se ve?
  Cada arista es una construcción. Al elegirla, la animación recorre sus parámetros: o bien una simulación hecha con la
  operación (histograma) frente a la ley de llegada exacta (curva o círculos), o bien dos leyes exactas cuyo parecido se
  mide con la distancia de variación total. Inspirado en Leemis y McQueston (2008).
*/

/* ------------------------------------------------------------------ */
/* Nodos y aristas                                                     */
/* ------------------------------------------------------------------ */

type Fam = 'ens' | 'esp' | 'prop' | 'norm' | 'cola';
const FAM: Record<Fam, { name: string; color: string }> = {
  ens: { name: 'ensayos de Bernoulli', color: 'var(--viz-1)' },
  esp: { name: 'conteos y esperas', color: 'var(--viz-2)' },
  prop: { name: 'proporciones', color: 'var(--viz-3)' },
  norm: { name: 'normal y derivadas', color: 'var(--viz-7)' },
  cola: { name: 'colas pesadas', color: 'var(--viz-8)' },
};

const NODES = {
  bern: { label: 'Bernoulli', fam: 'ens' as Fam, at: [62, 116] },
  binom: { label: 'Binomial', fam: 'ens' as Fam, at: [222, 76] },
  hyper: { label: 'Hipergeométrica', fam: 'ens' as Fam, at: [62, 36] },
  geom: { label: 'Geométrica', fam: 'ens' as Fam, at: [62, 260] },
  negbin: { label: 'Binomial negativa', fam: 'ens' as Fam, at: [222, 340] },
  pois: { label: 'Poisson', fam: 'esp' as Fam, at: [392, 36] },
  exp: { label: 'Exponencial', fam: 'esp' as Fam, at: [392, 196] },
  gamma: { label: 'Gamma', fam: 'esp' as Fam, at: [572, 196] },
  lap: { label: 'Laplace', fam: 'esp' as Fam, at: [392, 340] },
  beta: { label: 'Beta', fam: 'prop' as Fam, at: [782, 196] },
  dir: { label: 'Dirichlet', fam: 'prop' as Fam, at: [782, 276] },
  norm: { label: 'Normal', fam: 'norm' as Fam, at: [572, 76] },
  chi2: { label: 'Chi-cuadrado', fam: 'norm' as Fam, at: [782, 36] },
  t: { label: 't de Student', fam: 'norm' as Fam, at: [782, 82] },
  cauchy: { label: 'Cauchy', fam: 'cola' as Fam, at: [782, 128] },
  logn: { label: 'Log-normal', fam: 'cola' as Fam, at: [572, 136] },
  par: { label: 'Pareto', fam: 'cola' as Fam, at: [572, 340] },
};
type NodeId = keyof typeof NODES;
const NW = 112;
const NH = 26;

interface Demo {
  /** ley discreta (barras centradas en enteros) o continua */
  discrete: boolean;
  x: [number, number];
  bars: { x0: number; x1: number; h: number }[];
  tgt: (x: number) => number;
  /** puntos enteros donde se dibuja la pmf objetivo (leyes discretas) */
  ks?: number[];
  ref?: (x: number) => number;
  yMax: number;
  reads: [string, string][];
  srcLabel: string;
  tgtLabel: string;
}
interface Edge {
  id: string;
  from: NodeId;
  to: NodeId;
  /** operación: suma, límite, cociente, transformación, conteo, marginal */
  op: string;
  chip: string;
  /** posición de la etiqueta a lo largo de la flecha (0 a 1; por defecto, el punto medio) */
  chipAt?: number;
  tex: string;
  story: string;
  states: { label: string; args: number[] }[];
  init: number;
  build: (a: number[], g: Gen) => Demo;
}

const NS = 4000;
const col = (xs: number[]) => xs.map((v) => ({ label: `$${v}$`, args: [v] }));

const meanVar = (xs: number[]) => {
  const n = xs.length;
  const m = xs.reduce((s, v) => s + v, 0) / n;
  const v = xs.reduce((s, u) => s + (u - m) ** 2, 0) / (n - 1);
  return [m, v];
};
const f3 = (v: number) => (Number.isFinite(v) ? num(v, 3) : '∞');

function sampledDiscrete(samples: number[], pmf: (k: number) => number, lo: number, hi: number, mean: number, variance: number, srcLabel: string, tgtLabel: string): Demo {
  const fr = freqTable(samples);
  const ks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const [m, v] = meanVar(samples);
  return {
    discrete: true,
    x: [lo - 0.8, hi + 0.8],
    bars: ks.map((k) => ({ x0: k - 0.4, x1: k + 0.4, h: fr.get(k) ?? 0 })),
    tgt: pmf,
    ks,
    yMax: Math.max(...ks.map((k) => Math.max(pmf(k), fr.get(k) ?? 0))) * 1.22,
    reads: [
      ['Media: simulada y exacta', `${f3(m)}  y  ${f3(mean)}`],
      ['Varianza: simulada y exacta', `${f3(v)}  y  ${f3(variance)}`],
    ],
    srcLabel,
    tgtLabel,
  };
}

function sampledCont(samples: number[], pdf: (x: number) => number, x: [number, number], bins: number, mean: number | null, variance: number | null, srcLabel: string, tgtLabel: string, opts: { yCap?: number; ref?: (x: number) => number; extra?: [string, string][] } = {}): Demo {
  const bars = histDensity(samples, x[0], x[1], bins);
  let ymax = 0;
  for (let i = 1; i < 120; i++) ymax = Math.max(ymax, pdf(x[0] + ((x[1] - x[0]) * i) / 120));
  ymax = Math.max(ymax, ...bars.map((b) => b.h));
  const [m, v] = meanVar(samples);
  const reads: [string, string][] = [];
  if (mean !== null) reads.push(['Media: simulada y exacta', `${f3(m)}  y  ${f3(mean)}`]);
  if (variance !== null) reads.push(['Varianza: simulada y exacta', `${f3(v)}  y  ${f3(variance)}`]);
  if (opts.extra) reads.push(...opts.extra);
  return { discrete: false, x, bars, tgt: pdf, ref: opts.ref, yMax: Math.min(opts.yCap ?? 1e9, ymax * 1.2), reads, srcLabel, tgtLabel };
}

const sumOf = (g: Gen, n: number, draw: () => number) => {
  let s = 0;
  for (let i = 0; i < n; i++) s += draw();
  return s;
};
const geomFail = (g: Gen, p: number) => Math.floor(Math.log(unif1(g)) / Math.log1p(-p));
const chiSq = (g: Gen, k: number) => 2 * sampleGamma(g, k / 2);

const EDGES: Edge[] = [
  {
    id: 'bern-binom',
    from: 'bern',
    to: 'binom',
    op: 'suma',
    chip: 'Σ de n',
    tex: String.raw`X_1 + \cdots + X_n \sim \operatorname{Bin}(n, p), \quad X_i \iid \operatorname{Bern}(p),\ p = 0.3`,
    story: 'La suma de $n$ ensayos de Bernoulli independientes cuenta los éxitos: la binomial. Las barras son la frecuencia de $4000$ sumas simuladas; los círculos, la pmf exacta.',
    states: col([1, 2, 3, 5, 8, 12, 20, 30]).map((s) => ({ ...s, label: `$n = ${s.args[0]}$` })),
    init: 4,
    build: ([n], g) => {
      const p = 0.3;
      const samples = Array.from({ length: NS }, () => sumOf(g, n, () => (g.uniform() < p ? 1 : 0)));
      const mu = n * p;
      const sd = Math.sqrt(n * p * (1 - p));
      const lo = Math.max(0, Math.floor(mu - 4.2 * sd));
      const hi = Math.min(n, Math.ceil(mu + 4.2 * sd));
      return sampledDiscrete(samples, (k) => binomPmf(n, p, k), lo, hi, mu, n * p * (1 - p), 'suma simulada', 'Binomial exacta');
    },
  },
  {
    id: 'hyper-binom',
    from: 'hyper',
    to: 'binom',
    op: 'límite',
    chip: 'N → ∞',
    tex: String.raw`\operatorname{Hyp}(N, K = 0.4N, n = 10) \xrightarrow[N \to \infty]{} \operatorname{Bin}(10, 0.4)`,
    story: 'Sacar $10$ bolas sin reemplazo de una urna con $N$ bolas y una fracción $0.4$ de éxitos. Cuando la urna es enorme, reponer o no da igual y la hipergeométrica se vuelve binomial. La varianza difiere en el factor $(N - n)/(N - 1)$.',
    states: [10, 15, 20, 30, 50, 100, 300, 1000, 3000].map((N) => ({ label: `$N = ${N}$`, args: [N] })),
    init: 2,
    build: ([N]) => {
      const n = 10;
      const K = Math.round(0.4 * N);
      const ks = Array.from({ length: n + 1 }, (_, i) => i);
      const tv = tvDistance((k) => hyperPmf(N, K, n, k), (k) => binomPmf(n, 0.4, k), n);
      const ymax = Math.max(...ks.map((k) => Math.max(hyperPmf(N, K, n, k), binomPmf(n, 0.4, k)))) * 1.22;
      return {
        discrete: true,
        x: [-0.8, n + 0.8],
        bars: ks.map((k) => ({ x0: k - 0.4, x1: k + 0.4, h: hyperPmf(N, K, n, k) })),
        tgt: (k) => binomPmf(n, 0.4, k),
        ks,
        yMax: ymax,
        reads: [
          ['Distancia de variación total', num(tv, tv < 1e-3 ? 5 : 4)],
          ['Cociente de varianzas $(N - n)/(N - 1)$', num((N - n) / (N - 1), 4)],
        ],
        srcLabel: 'Hipergeométrica exacta',
        tgtLabel: 'Binomial(10, 0.4)',
      };
    },
  },
  {
    id: 'binom-pois',
    from: 'binom',
    to: 'pois',
    op: 'límite',
    chip: 'n → ∞, np = λ',
    tex: String.raw`\operatorname{Bin}(n, \lambda/n) \xrightarrow[n \to \infty]{} \operatorname{Pois}(\lambda), \quad \lambda = 3`,
    story: 'Muchísimos ensayos, cada uno con probabilidad minúscula, y un número medio de éxitos $\\lambda = np$ fijo: los sucesos raros se cuentan con Poisson. La lección dedica una figura entera a la velocidad de esta convergencia.',
    states: [3, 4, 5, 6, 8, 12, 20, 50, 200, 1000].map((n) => ({ label: `$n = ${n}$`, args: [n] })),
    init: 4,
    build: ([n]) => {
      const lam = 3;
      const p = lam / n;
      const ks = Array.from({ length: 14 }, (_, i) => i);
      const tv = tvDistance((k) => binomPmf(n, p, k), (k) => poisPmf(lam, k), 80);
      return {
        discrete: true,
        x: [-0.8, 13.8],
        bars: ks.map((k) => ({ x0: k - 0.4, x1: k + 0.4, h: binomPmf(n, p, k) })),
        tgt: (k) => poisPmf(lam, k),
        ks,
        yMax: 0.34,
        reads: [
          ['Distancia de variación total', num(tv, tv < 1e-3 ? 5 : 4)],
          ['Cota de Le Cam $\\lambda^2/n$', num(Math.min(1, (lam * lam) / n), 4)],
        ],
        srcLabel: 'Binomial exacta',
        tgtLabel: 'Poisson(3)',
      };
    },
  },
  {
    id: 'binom-norm',
    from: 'binom',
    to: 'norm',
    op: 'límite',
    chip: 'n → ∞',
    chipAt: 0.7,
    tex: String.raw`\frac{X - np}{\sqrt{np(1-p)}} \xrightarrow[n \to \infty]{d} \Normal(0, 1), \quad X \sim \operatorname{Bin}(n, 0.3)`,
    story: 'Es el caso más sencillo del teorema central del límite (de Moivre-Laplace). La pmf binomial se aproxima a la campana con la misma media y varianza; la asimetría $(1 - 2p)/\\sqrt{np(1-p)}$ decae como $1/\\sqrt{n}$.',
    states: [2, 4, 8, 16, 32, 64, 128, 256].map((n) => ({ label: `$n = ${n}$`, args: [n] })),
    init: 3,
    build: ([n]) => {
      const p = 0.3;
      const mu = n * p;
      const sd = Math.sqrt(n * p * (1 - p));
      const lo = Math.max(0, Math.floor(mu - 4.2 * sd));
      const hi = Math.min(n, Math.ceil(mu + 4.2 * sd));
      const ks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
      return {
        discrete: false,
        x: [lo - 0.8, hi + 0.8],
        bars: ks.map((k) => ({ x0: k - 0.5, x1: k + 0.5, h: binomPmf(n, p, k) })),
        tgt: (x) => normPdf(x, mu, sd),
        yMax: Math.max(...ks.map((k) => binomPmf(n, p, k)), 1 / (sd * Math.sqrt(2 * Math.PI))) * 1.22,
        reads: [
          ['Asimetría de la binomial', num((1 - 2 * p) / sd, 3)],
          ['Máximo de la pmf frente a $1/(\\sigma\\sqrt{2\\pi})$', `${num(Math.max(...ks.map((k) => binomPmf(n, p, k))), 4)}  y  ${num(1 / (sd * Math.sqrt(2 * Math.PI)), 4)}`],
        ],
        srcLabel: 'Binomial exacta',
        tgtLabel: 'Normal con la misma media y varianza',
      };
    },
  },
  {
    id: 'geom-negbin',
    from: 'geom',
    to: 'negbin',
    op: 'suma',
    chip: 'Σ de r',
    tex: String.raw`G_1 + \cdots + G_r \sim \operatorname{NB}(r, p), \quad G_i \iid \operatorname{Geom}(p),\ p = 0.4`,
    story: 'La geométrica cuenta los fracasos hasta el primer éxito; esperar $r$ éxitos es repetir esa espera $r$ veces, de modo que los fracasos totales son la suma de $r$ geométricas independientes.',
    states: [1, 2, 3, 4, 6, 8, 12, 16].map((r) => ({ label: `$r = ${r}$`, args: [r] })),
    init: 2,
    build: ([r], g) => {
      const p = 0.4;
      const samples = Array.from({ length: NS }, () => sumOf(g, r, () => geomFail(g, p)));
      const mu = (r * (1 - p)) / p;
      const sd = Math.sqrt(r * (1 - p)) / p;
      const lo = Math.max(0, Math.floor(mu - 3.5 * sd));
      const hi = Math.ceil(mu + 4.6 * sd) + 1;
      return sampledDiscrete(samples, (k) => negbinPmf(r, p, k), lo, hi, mu, (r * (1 - p)) / (p * p), 'suma simulada', 'Binomial negativa exacta');
    },
  },
  {
    id: 'geom-exp',
    from: 'geom',
    to: 'exp',
    op: 'límite',
    chip: 'tiempo continuo',
    tex: String.raw`\tfrac{1}{n}\,G_n \xrightarrow[n \to \infty]{d} \operatorname{Exp}(\lambda), \quad G_n \sim \operatorname{Geom}(\lambda/n)\ \text{(ensayos)}, \ \lambda = 1`,
    story: 'Se parte cada unidad de tiempo en $n$ ensayos de probabilidad $\\lambda/n$ y se mide el tiempo hasta el primer éxito en unidades de tiempo. Al afinar la malla, la espera discreta se vuelve la exponencial, y con ella la falta de memoria. Las barras son la masa por unidad de tiempo.',
    states: [1, 2, 3, 4, 8, 16, 32, 64].map((n) => ({ label: `$n = ${n}$`, args: [n] })),
    init: 3,
    build: ([n]) => {
      const lam = 1;
      const p = lam / n;
      const K = Math.ceil(6 * n);
      const bars = Array.from({ length: K }, (_, i) => {
        const k = i + 1;
        return { x0: (k - 1) / n, x1: k / n, h: n * p * Math.pow(1 - p, k - 1) };
      });
      return {
        discrete: false,
        x: [0, 5],
        bars,
        tgt: (x) => (x < 0 ? 0 : lam * Math.exp(-lam * x)),
        yMax: 1.25,
        reads: [
          ['$\\Pr(T > 1) = (1 - \\lambda/n)^n$', num(Math.pow(1 - p, n), 4)],
          ['Límite $e^{-\\lambda}$', num(Math.exp(-lam), 4)],
        ],
        srcLabel: 'espera discreta $G_n/n$ (exacta)',
        tgtLabel: 'Exponencial(1)',
      };
    },
  },
  {
    id: 'exp-gamma',
    from: 'exp',
    to: 'gamma',
    op: 'suma',
    chip: 'Σ de k',
    tex: String.raw`E_1 + \cdots + E_k \sim \operatorname{Gam}(k, 1), \quad E_i \iid \operatorname{Exp}(1)`,
    story: 'Esperar la $k$-ésima llegada de un proceso cuyas esperas son exponenciales independientes: la suma de $k$ exponenciales es una gamma (Erlang) de forma $k$. Con $k$ grande empieza a parecerse a una campana: es el teorema central del límite en acción.',
    states: [1, 2, 3, 4, 6, 9, 14, 20].map((k) => ({ label: `$k = ${k}$`, args: [k] })),
    init: 2,
    build: ([k], g) => {
      const samples = Array.from({ length: NS }, () => sumOf(g, k, () => sampleExp(g)));
      return sampledCont(samples, (x) => gammaPdf(k, 1, x), [0, Math.max(7, k + 4.8 * Math.sqrt(k) + 1)], 36, k, k, 'suma simulada', `Gamma(${k}, 1) exacta`);
    },
  },
  {
    id: 'norm-chi2',
    from: 'norm',
    to: 'chi2',
    op: 'suma',
    chip: 'Σ de Z²',
    tex: String.raw`Z_1^2 + \cdots + Z_k^2 \sim \chi^2_k = \operatorname{Gam}(k/2,\, 1/2), \quad Z_i \iid \Normal(0, 1)`,
    story: 'El cuadrado de una normal estándar es una gamma de forma $1/2$ y tasa $1/2$; sumar $k$ cuadrados independientes sube la forma a $k/2$. Es la ley de la suma de errores al cuadrado y de las varianzas muestrales.',
    states: [1, 2, 3, 4, 6, 8, 12, 16].map((k) => ({ label: `$k = ${k}$`, args: [k] })),
    init: 3,
    build: ([k], g) => {
      const samples = Array.from({ length: NS }, () => sumOf(g, k, () => g.normal() ** 2));
      return sampledCont(samples, (x) => chi2Pdf(k, x), [0, Math.max(7, k + 4.6 * Math.sqrt(2 * k) + 1)], 36, k, 2 * k, 'suma simulada', `$\\chi^2_{${k}}$ exacta`, { yCap: 1.1 });
    },
  },
  {
    id: 'gamma-beta',
    from: 'gamma',
    to: 'beta',
    op: 'cociente',
    chip: 'X/(X+Y)',
    tex: String.raw`\frac{X}{X + Y} \sim \operatorname{Beta}(a, b), \quad X \sim \operatorname{Gam}(a, 1) \indep Y \sim \operatorname{Gam}(b, 1)`,
    story: 'Si $X$ e $Y$ son gammas independientes con la misma tasa, la proporción que $X$ aporta a la suma es beta, y además es independiente de la suma $X + Y$. Es el corazón de la lección: la beta es una gamma normalizada.',
    states: [
      [1, 1],
      [2, 2],
      [2, 5],
      [5, 2],
      [0.5, 0.5],
      [5, 5],
      [1, 4],
      [10, 3],
    ].map((a) => ({ label: `$a = ${a[0]},\\ b = ${a[1]}$`, args: a })),
    init: 2,
    build: ([a, b], g) => {
      const samples = Array.from({ length: NS }, () => {
        const x = sampleGamma(g, a);
        const y = sampleGamma(g, b);
        return x / (x + y);
      });
      return sampledCont(samples, (x) => betaPdf(a, b, x), [0, 1], 40, a / (a + b), (a * b) / ((a + b) ** 2 * (a + b + 1)), 'cociente simulado', `Beta(${a}, ${b}) exacta`, { yCap: 5 });
    },
  },
  {
    id: 'gamma-dir',
    from: 'gamma',
    to: 'dir',
    op: 'cociente',
    chip: 'normalizar',
    tex: String.raw`\Big(\frac{G_i}{G_1 + G_2 + G_3}\Big)_{i} \sim \operatorname{Dir}(\alpha), \quad \frac{G_1 + G_2}{G_1 + G_2 + G_3} \sim \operatorname{Beta}(\alpha_1 + \alpha_2, \alpha_3)`,
    story: 'Se normaliza un vector de gammas independientes con la misma tasa y sale una Dirichlet. Aquí se comprueba una de sus propiedades, la agregación: sumar dos componentes da una beta con los parámetros sumados.',
    states: [
      [1, 1, 1],
      [2, 1, 3],
      [0.5, 0.5, 2],
      [3, 2, 1],
      [4, 4, 4],
      [0.3, 0.3, 0.3],
    ].map((a) => ({ label: `$\\alpha = (${a.join(', ')})$`, args: a })),
    init: 1,
    build: ([a1, a2, a3], g) => {
      const samples = Array.from({ length: NS }, () => {
        const x = sampleGamma(g, a1);
        const y = sampleGamma(g, a2);
        const z = sampleGamma(g, a3);
        return (x + y) / (x + y + z);
      });
      const A = a1 + a2;
      return sampledCont(samples, (x) => betaPdf(A, a3, x), [0, 1], 40, A / (A + a3), (A * a3) / ((A + a3) ** 2 * (A + a3 + 1)), 'agregación simulada', `Beta(${num(A, 2)}, ${a3}) exacta`, { yCap: 5 });
    },
  },
  {
    id: 'dir-beta',
    from: 'dir',
    to: 'beta',
    op: 'marginal',
    chip: 'una componente',
    tex: String.raw`X \sim \operatorname{Dir}(\alpha_1, \alpha_2, \alpha_3) \ \Rightarrow\ X_1 \sim \operatorname{Beta}(\alpha_1, \alpha_2 + \alpha_3)`,
    story: 'Cada marginal de una Dirichlet es una beta: $X_1$ contra «todo lo demás junto». La beta es la Dirichlet de dos categorías.',
    states: [
      [1, 1, 1],
      [2, 3, 5],
      [0.5, 1, 1],
      [6, 2, 2],
      [0.4, 0.4, 0.4],
    ].map((a) => ({ label: `$\\alpha = (${a.join(', ')})$`, args: a })),
    init: 1,
    build: ([a1, a2, a3], g) => {
      const samples = Array.from({ length: NS }, () => {
        const x = sampleGamma(g, a1);
        const y = sampleGamma(g, a2);
        const z = sampleGamma(g, a3);
        return x / (x + y + z);
      });
      const B = a2 + a3;
      return sampledCont(samples, (x) => betaPdf(a1, B, x), [0, 1], 40, a1 / (a1 + B), (a1 * B) / ((a1 + B) ** 2 * (a1 + B + 1)), '$X_1$ simulada', `Beta(${a1}, ${num(B, 2)}) exacta`, { yCap: 5 });
    },
  },
  {
    id: 'exp-lap',
    from: 'exp',
    to: 'lap',
    op: 'suma',
    chip: 'E₁ − E₂',
    tex: String.raw`E_1 - E_2 \sim \operatorname{Lap}(0, b), \quad E_i \iid \operatorname{Exp}(\text{tasa } 1/b)`,
    story: 'La diferencia de dos exponenciales independientes de la misma tasa tiene cola exponencial a ambos lados y un pico en el origen: la Laplace. Su varianza es $2b^2$ y su curtosis, $6$.',
    states: [0.5, 1, 1.5, 2, 3].map((b) => ({ label: `$b = ${b}$`, args: [b] })),
    init: 1,
    build: ([b], g) => {
      const samples = Array.from({ length: NS }, () => sampleExp(g, 1 / b) - sampleExp(g, 1 / b));
      return sampledCont(samples, (x) => laplacePdf(b, x), [-8, 8], 48, 0, 2 * b * b, 'diferencia simulada', `Laplace(0, ${b}) exacta`);
    },
  },
  {
    id: 'norm-logn',
    from: 'norm',
    to: 'logn',
    op: 'transformación',
    chip: 'exp(·)',
    tex: String.raw`e^{\sigma Z} \sim \operatorname{LogNormal}(0, \sigma^2), \quad Z \sim \Normal(0, 1)`,
    story: 'La exponencial de una normal es log-normal: la ley de los productos de muchos factores positivos independientes. Todos sus momentos son finitos, pero su cola es mucho más pesada que la de la normal.',
    states: [0.25, 0.5, 0.75, 1, 1.25, 1.5].map((s) => ({ label: `$\\sigma = ${s}$`, args: [s] })),
    init: 3,
    build: ([s], g) => {
      const samples = Array.from({ length: NS }, () => Math.exp(s * g.normal()));
      return sampledCont(samples, (x) => lognormPdf(s, x), [0, 6], 48, Math.exp((s * s) / 2), (Math.exp(s * s) - 1) * Math.exp(s * s), 'transformación simulada', `Log-normal(0, ${s}²) exacta`, { yCap: 4 });
    },
  },
  {
    id: 'norm-t',
    from: 'norm',
    to: 't',
    op: 'cociente',
    chip: 'Z/√(χ²/ν)',
    tex: String.raw`\frac{Z}{\sqrt{V/\nu}} \sim t_\nu, \quad Z \sim \Normal(0, 1) \indep V \sim \chi^2_\nu`,
    story: 'Una normal dividida por la raíz de una chi-cuadrado independiente (normalizada por sus grados de libertad) es una $t$ de Student: es la normal con la varianza desconocida. Con $\\nu = 1$ es la Cauchy y con $\\nu \\to \\infty$ recupera la normal (línea de puntos).',
    states: [1, 2, 3, 5, 10, 30].map((v) => ({ label: `$\\nu = ${v}$`, args: [v] })),
    init: 2,
    build: ([nu], g) => {
      const samples = Array.from({ length: NS }, () => g.normal() / Math.sqrt(chiSq(g, nu) / nu));
      const out = samples.filter((v) => Math.abs(v) > 6).length / NS;
      return sampledCont(samples, (x) => tPdf(nu, x), [-6, 6], 48, nu > 1 ? 0 : null, nu > 2 ? nu / (nu - 2) : null, 'cociente simulado', `$t_{${nu}}$ exacta`, {
        ref: (x) => normPdf(x),
        extra: [['Masa fuera de $[-6, 6]$: simulada y exacta', `${num(out, 4)}  y  ${num(2 * tSf(nu, 6), 4)}`]],
      });
    },
  },
  {
    id: 'norm-cauchy',
    from: 'norm',
    to: 'cauchy',
    op: 'cociente',
    chip: 'Z₁/Z₂',
    tex: String.raw`\frac{s\,Z_1}{Z_2} \sim \operatorname{Cauchy}(0, s), \quad Z_1, Z_2 \iid \Normal(0, 1)`,
    story: 'El cociente de dos normales independientes centradas es una Cauchy: no tiene media ni varianza, y sus extremos (cuando $Z_2$ casi vale $0$) dominan cualquier resumen.',
    states: [1, 2, 0.5].map((s) => ({ label: `$s = ${s}$`, args: [s] })),
    init: 0,
    build: ([s], g) => {
      const samples = Array.from({ length: NS }, () => (s * g.normal()) / g.normal());
      const out = samples.filter((v) => Math.abs(v) > 8).length / NS;
      return sampledCont(samples, (x) => cauchyPdf(s, x), [-8, 8], 48, null, null, 'cociente simulado', `Cauchy(0, ${s}) exacta`, {
        extra: [['Masa fuera de $[-8, 8]$: simulada y exacta', `${num(out, 4)}  y  ${num(1 - (2 / Math.PI) * Math.atan(8 / s), 4)}`]],
      });
    },
  },
  {
    id: 'exp-par',
    from: 'exp',
    to: 'par',
    op: 'transformación',
    chip: 'exp(E/α)',
    tex: String.raw`e^{E/\alpha} \sim \operatorname{Pareto}(\alpha, 1), \quad E \sim \operatorname{Exp}(1)`,
    story: 'La exponencial de una exponencial es una ley de potencias: una Pareto de índice $\\alpha$. Sus momentos de orden $p \\ge \\alpha$ no existen. Es lo contrario de pasar al logaritmo, que convierte una cola pesada en una ligera.',
    states: [0.8, 1, 1.5, 2, 3, 5].map((a) => ({ label: `$\\alpha = ${a}$`, args: [a] })),
    init: 2,
    build: ([a], g) => {
      const samples = Array.from({ length: NS }, () => samplePareto(g, a));
      const out = samples.filter((v) => v > 6).length / NS;
      return sampledCont(samples, (x) => paretoPdf(a, x), [1, 6], 40, a > 1 ? a / (a - 1) : null, a > 2 ? a / ((a - 1) ** 2 * (a - 2)) : null, 'transformación simulada', `Pareto(${a}) exacta`, {
        yCap: 5,
        extra: [['$\\Pr(X > 6)$: simulada y exacta', `${num(out, 4)}  y  ${num(Math.pow(6, -a), 4)}`]],
      });
    },
  },
  {
    id: 'exp-pois',
    from: 'exp',
    to: 'pois',
    op: 'conteo',
    chip: 'contar llegadas',
    tex: String.raw`N = \#\{k : E_1 + \cdots + E_k \le 1\} \sim \operatorname{Pois}(\lambda), \quad E_i \iid \operatorname{Exp}(\lambda)`,
    story: 'Si las esperas entre llegadas son exponenciales independientes de tasa $\\lambda$, el número de llegadas en una unidad de tiempo es Poisson de media $\\lambda$. Es el proceso de Poisson: esperas exponenciales por un lado, recuentos de Poisson por el otro.',
    states: [0.5, 1, 2, 3, 5, 8].map((l) => ({ label: `$\\lambda = ${l}$`, args: [l] })),
    init: 3,
    build: ([lam], g) => {
      const samples = Array.from({ length: NS }, () => {
        let t = sampleExp(g, lam);
        let c = 0;
        while (t <= 1) {
          c++;
          t += sampleExp(g, lam);
        }
        return c;
      });
      const hi = Math.ceil(lam + 4.6 * Math.sqrt(lam)) + 2;
      return sampledDiscrete(samples, (k) => poisPmf(lam, k), 0, hi, lam, lam, 'recuento simulado', `Poisson(${lam}) exacta`);
    },
  },
];

const niceStep = (span: number) => {
  const raw = span / 6;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
};

/* ------------------------------------------------------------------ */
/* Geometría del grafo                                                 */
/* ------------------------------------------------------------------ */

function endpoints(a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const k = (w: number, h: number) => Math.min(Math.abs(dx) > 1e-6 ? w / 2 / Math.abs(dx) : 1e9, Math.abs(dy) > 1e-6 ? h / 2 / Math.abs(dy) : 1e9);
  const t1 = k(NW + 6, NH + 6);
  const t2 = k(NW + 12, NH + 12);
  const r = (v: number) => Math.round(v * 100) / 100;
  return { p1: [r(a[0] + dx * t1), r(a[1] + dy * t1)] as [number, number], p2: [r(b[0] - dx * t2), r(b[1] - dy * t2)] as [number, number] };
}

const EN_TEXT: Record<string, string> = {
  "ensayos de Bernoulli": "Bernoulli trials",
  "conteos y esperas": "counts and waiting times",
  "proporciones": "proportions",
  "normal y derivadas": "normal and derived laws",
  "colas pesadas": "heavy tails",
  "Hipergeométrica": "Hypergeometric",
  "Geométrica": "Geometric",
  "Binomial negativa": "Negative binomial",
  "Exponencial": "Exponential",
  "Chi-cuadrado": "Chi-squared",
  "t de Student": "Student's t",
  "Media: simulada y exacta": "Mean: simulated and exact",
  "Varianza: simulada y exacta": "Variance: simulated and exact",
  "Σ de n": "sum of n",
  "Σ de r": "sum of r",
  "Σ de k": "sum of k",
  "Σ de Z²": "sum of Z²",
  "suma": "sum",
  "límite": "limit",
  "cociente": "ratio",
  "transformación": "transformation",
  "conteo": "counting",
  "tiempo continuo": "continuous time",
  "normalizar": "normalize",
  "una componente": "one component",
  "contar llegadas": "count arrivals",
  "La suma de $n$ ensayos de Bernoulli independientes cuenta los éxitos: la binomial. Las barras son la frecuencia de $4000$ sumas simuladas; los círculos, la pmf exacta.": "The sum of $n$ independent Bernoulli trials counts successes: the binomial. Bars show frequencies of $4000$ simulated sums; circles show the exact pmf.",
  "Sacar $10$ bolas sin reemplazo de una urna con $N$ bolas y una fracción $0.4$ de éxitos. Cuando la urna es enorme, reponer o no da igual y la hipergeométrica se vuelve binomial. La varianza difiere en el factor $(N - n)/(N - 1)$.": "Draw $10$ balls without replacement from an urn of $N$ balls with success fraction $0.4$. When the urn is huge, replacement hardly matters and the hypergeometric becomes binomial. The variance differs by the factor $(N - n)/(N - 1)$.",
  "Distancia de variación total": "Total variation distance",
  "Cociente de varianzas $(N - n)/(N - 1)$": "Variance ratio $(N - n)/(N - 1)$",
  "Hipergeométrica exacta": "Exact hypergeometric",
  "Binomial exacta": "Exact binomial",
  "Muchísimos ensayos, cada uno con probabilidad minúscula, y un número medio de éxitos $\\lambda = np$ fijo: los sucesos raros se cuentan con Poisson. La lección dedica una figura entera a la velocidad de esta convergencia.": "Very many trials, each with tiny probability, and a fixed mean number of successes $\\lambda = np$: rare events are counted by Poisson. A whole figure in the lesson examines this convergence rate.",
  "Cota de Le Cam $\\lambda^2/n$": "Le Cam bound $\\lambda^2/n$",
  "Es el caso más sencillo del teorema central del límite (de Moivre-Laplace). La pmf binomial se aproxima a la campana con la misma media y varianza; la asimetría $(1 - 2p)/\\sqrt{np(1-p)}$ decae como $1/\\sqrt{n}$.": "This is the simplest central limit theorem case (de Moivre–Laplace). The binomial pmf approaches a bell with the same mean and variance; skewness $(1 - 2p)/\\sqrt{np(1-p)}$ falls like $1/\\sqrt{n}$.",
  "Asimetría de la binomial": "Binomial skewness",
  "Máximo de la pmf frente a $1/(\\sigma\\sqrt{2\\pi})$": "Maximum pmf versus $1/(\\sigma\\sqrt{2\\pi})$",
  "Normal con la misma media y varianza": "Normal with the same mean and variance",
  "La geométrica cuenta los fracasos hasta el primer éxito; esperar $r$ éxitos es repetir esa espera $r$ veces, de modo que los fracasos totales son la suma de $r$ geométricas independientes.": "The geometric counts failures until the first success; waiting for $r$ successes repeats that wait $r$ times, so total failures are the sum of $r$ independent geometric variables.",
  "Se parte cada unidad de tiempo en $n$ ensayos de probabilidad $\\lambda/n$ y se mide el tiempo hasta el primer éxito en unidades de tiempo. Al afinar la malla, la espera discreta se vuelve la exponencial, y con ella la falta de memoria. Las barras son la masa por unidad de tiempo.": "Divide each time unit into $n$ trials with probability $\\lambda/n$ and measure time until the first success. As the grid is refined, the discrete wait becomes exponential, with its memorylessness. Bars show mass per unit time.",
  "espera discreta $G_n/n$ (exacta)": "discrete wait $G_n/n$ (exact)",
  "Exponencial(1)": "Exponential(1)",
  "Límite $e^{-\\lambda}$": "Limit $e^{-\\lambda}$",
  "Esperar la $k$-ésima llegada de un proceso cuyas esperas son exponenciales independientes: la suma de $k$ exponenciales es una gamma (Erlang) de forma $k$. Con $k$ grande empieza a parecerse a una campana: es el teorema central del límite en acción.": "Wait for the $k$-th arrival in a process with independent exponential waits: the sum of $k$ exponentials is gamma (Erlang) with shape $k$. For large $k$ it begins to look like a bell: the central limit theorem in action.",
  "El cuadrado de una normal estándar es una gamma de forma $1/2$ y tasa $1/2$; sumar $k$ cuadrados independientes sube la forma a $k/2$. Es la ley de la suma de errores al cuadrado y de las varianzas muestrales.": "A standard normal squared is gamma with shape $1/2$ and rate $1/2$; adding $k$ independent squares raises the shape to $k/2$. This is the law of squared-error sums and sample variances.",
  "Si $X$ e $Y$ son gammas independientes con la misma tasa, la proporción que $X$ aporta a la suma es beta, y además es independiente de la suma $X + Y$. Es el corazón de la lección: la beta es una gamma normalizada.": "If $X$ and $Y$ are independent gammas with the same rate, the proportion $X$ contributes to their sum is beta and independent of the sum $X + Y$. This is the heart of the lesson: beta is a normalized gamma.",
  "Se normaliza un vector de gammas independientes con la misma tasa y sale una Dirichlet. Aquí se comprueba una de sus propiedades, la agregación: sumar dos componentes da una beta con los parámetros sumados.": "Normalize a vector of independent gammas with the same rate to obtain a Dirichlet. Here one property, aggregation, is checked: adding two components gives a beta with summed parameters.",
  "agregación simulada": "simulated aggregation",
  "Cada marginal de una Dirichlet es una beta: $X_1$ contra «todo lo demás junto». La beta es la Dirichlet de dos categorías.": "Each Dirichlet marginal is beta: $X_1$ versus everything else together. Beta is the two-category Dirichlet.",
  "La diferencia de dos exponenciales independientes de la misma tasa tiene cola exponencial a ambos lados y un pico en el origen: la Laplace. Su varianza es $2b^2$ y su curtosis, $6$.": "The difference of two independent exponentials with the same rate has exponential tails on both sides and a peak at zero: the Laplace. Its variance is $2b^2$ and kurtosis $6$.",
  "La exponencial de una normal es log-normal: la ley de los productos de muchos factores positivos independientes. Todos sus momentos son finitos, pero su cola es mucho más pesada que la de la normal.": "A normal exponentiated is lognormal: the law of products of many independent positive factors. All its moments are finite, but its tail is much heavier than the normal's.",
  "transformación simulada": "simulated transformation",
  "Una normal dividida por la raíz de una chi-cuadrado independiente (normalizada por sus grados de libertad) es una $t$ de Student: es la normal con la varianza desconocida. Con $\\nu = 1$ es la Cauchy y con $\\nu \\to \\infty$ recupera la normal (línea de puntos).": "A normal divided by the square root of an independent chi-squared variable (normalized by its degrees of freedom) is Student's $t$: a normal with unknown variance. With $\\nu = 1$ it is Cauchy and as $\\nu \\to \\infty$ it returns to the normal (dotted line).",
  "Masa fuera de $[-6, 6]$: simulada y exacta": "Mass outside $[-6, 6]$: simulated and exact",
  "El cociente de dos normales independientes centradas es una Cauchy: no tiene media ni varianza, y sus extremos (cuando $Z_2$ casi vale $0$) dominan cualquier resumen.": "The ratio of two independent centered normals is Cauchy: it has neither mean nor variance, and its extremes (when $Z_2$ is near $0$) dominate any summary.",
  "Masa fuera de $[-8, 8]$: simulada y exacta": "Mass outside $[-8, 8]$: simulated and exact",
  "La exponencial de una exponencial es una ley de potencias: una Pareto de índice $\\alpha$. Sus momentos de orden $p \\ge \\alpha$ no existen. Es lo contrario de pasar al logaritmo, que convierte una cola pesada en una ligera.": "The exponential of an exponential is a power law: a Pareto with index $\\alpha$. Its moments of order $p \\ge \\alpha$ do not exist. This reverses taking a logarithm, which turns a heavy tail into a light one.",
  "$\\Pr(X > 6)$: simulada y exacta": "$\\Pr(X > 6)$: simulated and exact",
  "Si las esperas entre llegadas son exponenciales independientes de tasa $\\lambda$, el número de llegadas en una unidad de tiempo es Poisson de media $\\lambda$. Es el proceso de Poisson: esperas exponenciales por un lado, recuentos de Poisson por el otro.": "If interarrival waits are independent exponentials with rate $\\lambda$, the number of arrivals in one unit of time is Poisson with mean $\\lambda$. This is the Poisson process: exponential waits on one side, Poisson counts on the other.",
  "suma simulada": "simulated sum",
  "Binomial negativa exacta": "Exact negative binomial",
  "cociente simulado": "simulated ratio",
  "$X_1$ simulada": "simulated $X_1$",
  "diferencia simulada": "simulated difference",
  "recuento simulado": "simulated count"
};

export default function DistributionMap({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const tr = (value: string) => en ? (EN_TEXT[value] ?? value.replace(/\bexacta\b/g, 'exact')) : value;
  const narrow = useNarrow();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [edgeId, setEdgeId] = useState('exp-gamma');
  const [seed, setSeed] = useState(1);
  const edge = EDGES.find((e) => e.id === edgeId)!;
  const stepper = useStepper(edge.states.length, { interval: 900 });
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(edge.init);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edgeId]);
  const state = edge.states[Math.min(stepper.step, edge.states.length - 1)];
  const demo = useMemo(() => edge.build(state.args, rng(seed * 7919 + edge.id.length * 31 + Math.round(state.args[0] * 100))), [edge, state, seed]);

  const sel = NODES[edge.from];
  const selTo = NODES[edge.to];
  const incident = (id: NodeId) => edge.from === id || edge.to === id;

  const xs = demo.x;
  const step = niceStep(xs[1] - xs[0]);
  const ticks: number[] = [];
  for (let v = Math.ceil(xs[0] / step) * step; v <= xs[1] + 1e-9; v += step) ticks.push(Math.round(v * 1000) / 1000);
  const ym = demo.yMax;
  const plotH = narrow ? 230 : 250;
  const tickFmt = (v: number) => (v < 0 ? `−${Math.abs(v)}` : String(v));

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setEdgeId('exp-gamma');
        setSeed(1);
      }}
      hint={en ? "Choose a relationship (on the graph or in the list) and explore its parameters on the timeline: the simulation built from the operation approaches the exact target law." : "Elige una relación (en el grafo o en la lista) y recorre sus parámetros con la línea de tiempo: la simulación construida con la operación se acerca a la ley exacta de llegada."}
      controls={
        <>
          <Select label={en ? "Relationship" : "Relación"} value={edgeId} options={EDGES.map((e) => ({ value: e.id, label: `${tr(NODES[e.from].label)} → ${tr(NODES[e.to].label)} (${tr(e.op)})` }))} onChange={setEdgeId} />
          <Player locale={localeOverride} stepper={stepper} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New simulation" : "Nueva simulación"}</Button>
        </>
      }
      readouts={
        <>
          <LiveTex tex={edge.tex} caption={`${en ? "Current parameter" : "Parámetro actual"}: ${state.label}`} />
          {demo.reads.map(([l, v], i) => (
            <Readout key={i} label={tr(l)} value={en ? v.replaceAll("  y  ", "  and  ") : v} emphasis={i === 0} />
          ))}
          <Callout tone="info">
            <RichText text={tr(edge.story)} />
          </Callout>
        </>
      }
    >
      {!narrow ? (
        <svg viewBox="0 0 844 392" style={{ width: '100%', height: 'auto', display: 'block' }} role="group" aria-label={en ? "Map of relationships between distributions" : "Mapa de relaciones entre distribuciones"}>
          <defs>
            <marker id={`${uid}a`} markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0,0.8 L8,4.5 L0,8.2 z" fill="var(--ink-3)" />
            </marker>
            <marker id={`${uid}b`} markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0,0.8 L8,4.5 L0,8.2 z" fill="var(--accent)" />
            </marker>
          </defs>
          {EDGES.map((e) => {
            const { p1, p2 } = endpoints(NODES[e.from].at as [number, number], NODES[e.to].at as [number, number]);
            const on = e.id === edgeId;
            const ct = e.chipAt ?? 0.5;
            const mx = Math.round((p1[0] + (p2[0] - p1[0]) * ct) * 100) / 100;
            const my = Math.round((p1[1] + (p2[1] - p1[1]) * ct) * 100) / 100;
            const w = Math.round((tr(e.chip).length * 5.4 + 12) * 100) / 100;
            return (
              <g
                key={e.id}
                role="button"
                tabIndex={0}
                aria-label={`${tr(NODES[e.from].label)} ${en ? "to" : "a"} ${tr(NODES[e.to].label)}: ${tr(e.op)}`}
                aria-pressed={on}
                style={{ cursor: 'pointer', outline: 'none' }}
                onClick={() => setEdgeId(e.id)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    setEdgeId(e.id);
                  }
                }}
              >
                <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="transparent" strokeWidth={14} />
                <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={on ? 'var(--accent)' : 'var(--ink-3)'} strokeWidth={on ? 2.75 : 1.25} opacity={on ? 1 : 0.6} markerEnd={`url(#${uid}${on ? 'b' : 'a'})`} />
                <rect x={mx - w / 2} y={my - 8} width={w} height={16} rx={8} fill={on ? 'var(--accent)' : 'var(--viz-surface)'} stroke={on ? 'var(--accent)' : 'var(--viz-axis)'} strokeWidth={1} />
                <text x={mx} y={my + 0.5} textAnchor="middle" dominantBaseline="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10, fontWeight: 600, fill: on ? 'var(--viz-surface)' : 'var(--ink-2)', pointerEvents: 'none' }}>
                  {tr(e.chip)}
                </text>
              </g>
            );
          })}
          {(Object.keys(NODES) as NodeId[]).map((id) => {
            const n = NODES[id];
            const hot = incident(id);
            return (
              <g key={id} style={{ cursor: 'pointer' }} onClick={() => {
                if (!hot) {
                  const first = EDGES.find((e) => e.from === id || e.to === id);
                  if (first) setEdgeId(first.id);
                }
              }}>
                <rect x={n.at[0] - NW / 2} y={n.at[1] - NH / 2} width={NW} height={NH} rx={9} fill="var(--viz-surface)" stroke={FAM[n.fam].color} strokeWidth={hot ? 3.2 : 1.75} />
                <text x={n.at[0]} y={n.at[1] + 0.5} textAnchor="middle" dominantBaseline="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: hot ? 700 : 600, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {tr(n.label)}
                </text>
              </g>
            );
          })}
        </svg>
      ) : (
        <svg viewBox="0 0 360 64" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`${tr(sel.label)} ${en ? "to" : "a"} ${tr(selTo.label)}`}>
          <defs>
            <marker id={`${uid}n`} markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0,0.8 L8,4.5 L0,8.2 z" fill="var(--accent)" />
            </marker>
          </defs>
          <rect x={6} y={18} width={118} height={28} rx={9} fill="var(--viz-surface)" stroke={FAM[sel.fam].color} strokeWidth={3} />
          <text x={65} y={32.5} textAnchor="middle" dominantBaseline="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 700, fill: 'var(--ink)' }}>{tr(sel.label)}</text>
          <line x1={130} y1={32} x2={228} y2={32} stroke="var(--accent)" strokeWidth={2.75} markerEnd={`url(#${uid}n)`} />
          <text x={179} y={22} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 600, fill: 'var(--accent)' }}>{tr(edge.chip)}</text>
          <rect x={236} y={18} width={118} height={28} rx={9} fill="var(--viz-surface)" stroke={FAM[selTo.fam].color} strokeWidth={3} />
          <text x={295} y={32.5} textAnchor="middle" dominantBaseline="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 700, fill: 'var(--ink)' }}>{tr(selTo.label)}</text>
        </svg>
      )}
      <div style={{ marginTop: '0.35rem' }}>
        <Legend items={(Object.keys(FAM) as Fam[]).map((f) => ({ label: tr(FAM[f].name), color: FAM[f].color, kind: 'area' as const }))} />
      </div>
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
        <RichText text={`${tr(sel.label)} → ${tr(selTo.label)}: ${tr(demo.srcLabel)} (${en ? "bars" : "barras"}) ${en ? "versus" : "frente a"} ${tr(demo.tgtLabel)} (${demo.discrete ? (en ? "circles" : "círculos") : (en ? "curve" : "curva")})`} />
      </div>
      <Plot x={[xs[0] - 0.03 * (xs[1] - xs[0]), xs[1] + 0.02 * (xs[1] - xs[0])]} y={[-0.13 * ym, ym]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 16, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Simulation versus exact law" : "Simulación frente a ley exacta"}>
        {ticks.map((v) => (
          <g key={v}>
            <Segment from={[v, 0]} to={[v, ym]} color="var(--viz-grid)" width={1} />
            <PlotText at={[v, -0.07 * ym]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              {tickFmt(v)}
            </PlotText>
          </g>
        ))}
        <Segment from={[xs[0], 0]} to={[xs[1], 0]} color="var(--viz-axis)" width={1.25} />
        <Bars bars={demo.bars} color={ROLE.u} opacity={0.45} ymax={ym} stroke={demo.bars.length < 80} />
        {demo.ref && <FunctionGraph f={demo.ref} domain={xs} color="var(--ink-3)" width={1.75} dashed samples={240} />}
        {demo.discrete && demo.ks
          ? demo.ks.map((k) => <PointMark key={k} at={[k, demo.tgt(k)]} color={ROLE.w} r={4.2} hollow />)
          : <FunctionGraph f={demo.tgt} domain={xs} color={ROLE.w} width={2.75} samples={300} />}
      </Plot>
    </Widget>
  );
}
