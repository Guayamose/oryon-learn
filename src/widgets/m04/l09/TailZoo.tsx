import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  Curve,
  FunctionGraph,
  PointMark,
  Region,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  rng,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, panelTitle, twoCols, useNarrow, num, normSf, tSf, lognormSf, paretoSf, pow10Label, sampleCauchy, samplePareto, sampleGamma } from './lib';

/*
  Interactivo 3 de m04-l09: zoo de colas en escala logarítmica.
  Pregunta: ¿cómo se reconoce una cola pesada, y qué le pasa a la media muestral cuando el momento no existe?
  Vista «Colas»: la función de supervivencia S(x) = Pr(X > x) de cinco leyes, en ejes log-lineal (la exponencial es una
  recta) y log-log (la Pareto es una recta de pendiente −α), con razones de cola en vivo. Vista «Adivinar»: una muestra
  de una ley oculta y el usuario decide cuál es mirando la forma. Vista «Media acumulada»: las medias de varias
  trayectorias y la fracción que aporta el mayor sumando; con Cauchy o Pareto con α ≤ 1 la media nunca se estabiliza.
*/

type LawKey = 'norm' | 'exp' | 'logn' | 'par' | 't';
const LAWS: { key: LawKey; name: string; color: string }[] = [
  { key: 'norm', name: 'Normal', color: 'var(--viz-1)' },
  { key: 'exp', name: 'Exponencial', color: 'var(--viz-2)' },
  { key: 'logn', name: 'Log-normal', color: 'var(--viz-3)' },
  { key: 'par', name: 'Pareto', color: 'var(--viz-8)' },
  { key: 't', name: 't de Student', color: 'var(--viz-7)' },
];
/** nombre de cada ley dentro de una frase (los nombres propios conservan la mayúscula) */
const IN_TEXT: Record<LawKey, string> = { norm: 'normal', exp: 'exponencial', logn: 'log-normal', par: 'Pareto', t: '$t$ de Student' };
const COLOR = Object.fromEntries(LAWS.map((l) => [l.key, l.color])) as Record<LawKey, string>;

interface Params {
  lam: number;
  sg: number;
  alpha: number;
  nu: number;
}
const sfOf = (k: LawKey, p: Params) => {
  switch (k) {
    case 'norm':
      return (x: number) => normSf(x);
    case 'exp':
      return (x: number) => Math.exp(-p.lam * x);
    case 'logn':
      return (x: number) => lognormSf(p.sg, x);
    case 'par':
      return (x: number) => paretoSf(p.alpha, x);
    case 't':
      return (x: number) => tSf(p.nu, x);
  }
};
const LOGMIN = -12.5;
const lg = (v: number) => (v > 1e-13 ? Math.log10(v) : NaN);

/* Rondas del modo «Adivinar»: ley oculta y parámetros. */
const ROUNDS: { key: LawKey; p: Partial<Params>; why: string }[] = [
  { key: 'par', p: { alpha: 1.3 }, why: 'Los puntos siguen una recta en log-log con pendiente cercana a $-1.3$: es una Pareto con $\\alpha \\approx 1.3$ (cola de potencia).' },
  { key: 'exp', p: { lam: 0.7 }, why: 'Son una recta en el gráfico log-lineal (pendiente $-\\lambda\\log_{10}e$) y se hunden en el log-log: cola exponencial.' },
  { key: 'norm', p: {}, why: 'La curva es cóncava incluso en el log-lineal, y cae a $10^{-3}$ antes de $x = 3.5$: cola gaussiana, mucho más ligera que una exponencial.' },
  { key: 't', p: { nu: 2.5 }, why: 'Parece una recta en log-log, pero con pendiente $-\\nu = -2.5$ y precedida de un tramo curvo cerca de $0$: es una $t$ de Student.' },
  { key: 'logn', p: { sg: 1.5 }, why: 'Se curva suavemente en log-log (la pendiente local sigue creciendo): log-normal. Una Pareto tendría pendiente constante.' },
  { key: 'par', p: { alpha: 2.2 }, why: 'Recta en log-log de pendiente $-2.2$: Pareto con $\\alpha \\approx 2.2$, que tiene varianza finita pero cola de potencia.' },
  { key: 'logn', p: { sg: 0.9 }, why: 'Se curva en log-log y, a diferencia de la exponencial, no es recta en el log-lineal: log-normal de $\\sigma \\approx 0.9$.' },
  { key: 't', p: { nu: 4 }, why: 'La $t_4$ se parece a una normal cerca de $0$ pero acaba en una recta de pendiente $-4$ en log-log.' },
];
const DEFAULTS: Params = { lam: 1, sg: 1.2, alpha: 1.5, nu: 3 };

function drawSample(key: LawKey, p: Params, n: number, seed: number): number[] {
  const g = rng(seed);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    switch (key) {
      case 'norm':
        out.push(g.normal());
        break;
      case 'exp':
        out.push(-Math.log(1 - g.uniform()) / p.lam);
        break;
      case 'logn':
        out.push(Math.exp(p.sg * g.normal()));
        break;
      case 'par':
        out.push(samplePareto(g, p.alpha));
        break;
      case 't':
        out.push(g.normal() / Math.sqrt((2 * sampleGamma(g, p.nu / 2)) / p.nu));
        break;
    }
  }
  return out;
}

const survivalPoints = (sorted: number[], xs: number[]): Vec2[] => {
  const n = sorted.length;
  const out: Vec2[] = [];
  for (const x of xs) {
    // número de muestras > x por búsqueda binaria
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] > x) hi = mid;
      else lo = mid + 1;
    }
    const c = n - lo;
    if (c >= 3) out.push([x, Math.log10(c / n)]);
  }
  return out;
};

const EN_TEXT: Record<string, string> = {
  "Exponencial": "Exponential",
  "exponencial": "exponential",
  "t de Student": "Student's t",
  "$t$ de Student": "Student's $t$",
  "Los puntos siguen una recta en log-log con pendiente cercana a $-1.3$: es una Pareto con $\\alpha \\approx 1.3$ (cola de potencia).": "The points follow a straight line on log-log axes with slope near $-1.3$: a Pareto with $\\alpha \\approx 1.3$ (power tail).",
  "Son una recta en el gráfico log-lineal (pendiente $-\\lambda\\log_{10}e$) y se hunden en el log-log: cola exponencial.": "They form a straight line on the log-linear plot (slope $-\\lambda\\log_{10}e$) and plunge on the log-log plot: an exponential tail.",
  "La curva es cóncava incluso en el log-lineal, y cae a $10^{-3}$ antes de $x = 3.5$: cola gaussiana, mucho más ligera que una exponencial.": "The curve is concave even on the log-linear plot and falls to $10^{-3}$ before $x = 3.5$: a Gaussian tail, much lighter than an exponential.",
  "Parece una recta en log-log, pero con pendiente $-\\nu = -2.5$ y precedida de un tramo curvo cerca de $0$: es una $t$ de Student.": "It looks linear on log-log axes, but with slope $-\\nu = -2.5$ and a curved region near $0$: it is Student's $t$.",
  "Se curva suavemente en log-log (la pendiente local sigue creciendo): log-normal. Una Pareto tendría pendiente constante.": "It curves gently on log-log axes (the local slope keeps growing): lognormal. A Pareto would have constant slope.",
  "Recta en log-log de pendiente $-2.2$: Pareto con $\\alpha \\approx 2.2$, que tiene varianza finita pero cola de potencia.": "Straight line on log-log axes with slope $-2.2$: Pareto with $\\alpha \\approx 2.2$, finite variance and a power tail.",
  "Se curva en log-log y, a diferencia de la exponencial, no es recta en el log-lineal: log-normal de $\\sigma \\approx 0.9$.": "It curves on log-log axes and, unlike the exponential, is not straight on log-linear axes: lognormal with $\\sigma \\approx 0.9$.",
  "La $t_4$ se parece a una normal cerca de $0$ pero acaba en una recta de pendiente $-4$ en log-log.": "The $t_4$ resembles a normal near $0$ but ends in a straight line of slope $-4$ on log-log axes.",
  "Normal: media y varianza finitas; el error de la media decae como $1/\\sqrt{k}$.": "Normal: finite mean and variance; mean error falls like $1/\\sqrt{k}$.",
  "Cauchy: no existe ni la media. La media de $k$ datos tiene la misma ley que un solo dato: no converge nunca.": "Cauchy: even the mean does not exist. The mean of $k$ observations has the same law as one observation: it never converges.",
  "$t$ con $\\nu = 1$ es la Cauchy: no hay media.": "$t$ with $\\nu = 1$ is Cauchy: there is no mean.",
  "Pareto con $\\alpha = 1$: la media es infinita y la media muestral crece sin parar, a saltos, aunque despacio, como $\\ln k$.": "Pareto with $\\alpha = 1$: the mean is infinite and the sample mean grows without bound in jumps, though slowly, like $\\ln k$.",
  "$\\log_{10} S(x)$ frente a $x$ (log-lineal)": "$\\log_{10} S(x)$ versus $x$ (log-linear)",
  "Función de supervivencia en escala log-lineal": "Survival function on log-linear scale",
  "$\\log_{10} S(x)$ frente a $\\log_{10} x$ (log-log)": "$\\log_{10} S(x)$ versus $\\log_{10} x$ (log-log)",
  "Función de supervivencia en escala log-log": "Survival function on log-log scale",
  "Medias acumuladas": "Running means",
  "Fracción de la suma que aporta el mayor sumando, $\\max_i \\abs{X_i} / \\sum_i \\abs{X_i}$": "Fraction of the sum contributed by the largest term, $\\max_i \\abs{X_i} / \\sum_i \\abs{X_i}$",
  "Fracción del mayor sumando": "Fraction of the largest term",
  "La log-normal es la gran impostora: en log-log se curva, pero con $\\sigma$ grande se parece a una recta en varias décadas. Una recta corta en log-log no prueba una ley de potencias.": "The lognormal is the great impostor: it curves on log-log axes, but with large $\\sigma$ it resembles a straight line over several decades. A short straight section on log-log axes does not prove a power law.",
  "Cambia la ley en foco y mueve $x$: una cola exponencial tiene razón $S(x+1)/S(x)$ constante; una de potencia, razón $S(2x)/S(x)$ constante.": "Change the focused law and move $x$: an exponential tail has constant ratio $S(x+1)/S(x)$; a power tail has constant ratio $S(2x)/S(x)$.",
  "Mira solo la forma de los puntos (una muestra de 4000 datos de una ley oculta) y decide de qué cola se trata.": "Look only at the shape of the points (4000 samples from a hidden law) and decide which tail it is.",
  "Con Cauchy o con Pareto de $\\alpha \\le 1$, un solo dato puede aportar casi toda la suma incluso con $k = 20000$.": "With Cauchy or Pareto with $\\alpha \\le 1$, one observation can contribute almost the whole sum even at $k = 20000$.",
  "Vista": "View",
  "Colas": "Tails",
  "Adivinar la ley": "Guess the law",
  "Media acumulada": "Running mean",
  "Ley en foco": "Focused law",
  "Posición $x$ (escala log)": "Position $x$ (log scale)",
  "Exponencial: tasa $\\lambda$": "Exponential: rate $\\lambda$",
  "Pareto: índice $\\alpha$": "Pareto: index $\\alpha$",
  "$t$ de Student: grados $\\nu$": "Student's $t$: degrees $\\nu$",
  "Creo que la ley oculta es...": "I think the hidden law is...",
  "Siguiente ronda": "Next round",
  "Ley de los datos": "Data distribution",
  "Grados $\\nu$": "Degrees $\\nu$",
  "Nuevas trayectorias": "New paths",
  "Razón $S(x + 1)/S(x)$": "Ratio $S(x + 1)/S(x)$",
  "Razón $S(2x)/S(x)$": "Ratio $S(2x)/S(x)$",
  "Pendiente en log-lineal": "Log-linear slope",
  "Pendiente en log-log": "Log-log slope",
  "Aciertos": "Correct guesses",
  "Ronda": "Round",
  "Pista: en el gráfico log-log una Pareto o una $t$ dibujan una recta; en el log-lineal, una exponencial. La normal cae mucho más deprisa que las dos.": "Hint: Pareto or $t$ forms a straight line on log-log axes; an exponential does so on log-linear axes. The normal falls much faster than either.",
  "Último valor de cada media": "Final value of each mean",
  "Mayor sumando, fracción final": "Largest term, final fraction",
  "frecuencia de la muestra oculta": "hidden sample frequency",
  "ley verdadera": "true law"
};

export default function TailZoo({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const tr = (value: string) => en ? (EN_TEXT[value] ?? value) : value;
  const narrow = useNarrow();
  const [view, setView] = useState<'explore' | 'guess' | 'mean'>('explore');
  const [par, setPar] = useState<Params>(DEFAULTS);
  const [focus, setFocus] = useState<LawKey>('par');
  const [u0, setU0] = useState(0.7);
  const [round, setRound] = useState(0);
  const [guess, setGuess] = useState<LawKey | null>(null);
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const [meanLaw, setMeanLaw] = useState<'norm' | 't' | 'cauchy' | 'par'>('cauchy');
  const [seed, setSeed] = useState(5);

  const set = (k: keyof Params, v: number) => setPar((p) => ({ ...p, [k]: v }));
  const x0 = Math.pow(10, u0);
  const sf = useMemo(() => Object.fromEntries(LAWS.map((l) => [l.key, sfOf(l.key, par)])) as Record<LawKey, (x: number) => number>, [par]);

  /* ---------- modo adivinar ---------- */
  const R = ROUNDS[round % ROUNDS.length];
  const hiddenPar = { ...DEFAULTS, ...R.p };
  const hiddenSample = useMemo(() => drawSample(R.key, hiddenPar, 4000, 300 + round).sort((a, b) => a - b), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const gridLin = useMemo(() => Array.from({ length: 49 }, (_, i) => 0.25 + (i * (12 - 0.25)) / 48), []);
  const gridLog = useMemo(() => Array.from({ length: 51 }, (_, i) => Math.pow(10, (3 * i) / 50)), []);
  const empLin = useMemo(() => survivalPoints(hiddenSample, gridLin), [hiddenSample, gridLin]);
  const empLog = useMemo(() => survivalPoints(hiddenSample, gridLog).map(([x, y]) => [Math.log10(x), y] as Vec2), [hiddenSample, gridLog]);
  const trueSf = sfOf(R.key, hiddenPar);

  /* ---------- modo media acumulada ---------- */
  const PATHS = 6;
  const NK = 20000;
  const kGrid = useMemo(() => {
    const ks: number[] = [];
    for (let e = 0; e <= Math.log10(NK) + 1e-9; e += 0.03) ks.push(Math.max(1, Math.round(Math.pow(10, e))));
    return Array.from(new Set(ks));
  }, []);
  const walks = useMemo(() => {
    const out: { mean: Vec2[]; share: Vec2[] }[] = [];
    for (let r = 0; r < PATHS; r++) {
      const g = rng(seed * 100 + r);
      let s = 0;
      let mx = 0;
      let sa = 0;
      const mean: Vec2[] = [];
      const share: Vec2[] = [];
      let gi = 0;
      for (let k = 1; k <= NK; k++) {
        let x: number;
        if (meanLaw === 'norm') x = g.normal();
        else if (meanLaw === 'cauchy') x = sampleCauchy(g);
        else if (meanLaw === 'par') x = samplePareto(g, par.alpha);
        else x = g.normal() / Math.sqrt((2 * sampleGamma(g, par.nu / 2)) / par.nu);
        s += x;
        sa += Math.abs(x);
        mx = Math.max(mx, Math.abs(x));
        if (k === kGrid[gi]) {
          mean.push([Math.log10(k), s / k]);
          share.push([Math.log10(k), mx / sa]);
          gi++;
        }
      }
      out.push({ mean, share });
    }
    return out;
  }, [meanLaw, par.alpha, par.nu, seed, kGrid]);

  const nuR = par.nu;
  const meanInfo = (() => {
    if (meanLaw === 'norm') return { mean: 0 as number | null, varFinite: true, text: (en ? "Normal: finite mean and variance; mean error falls like $1/\\sqrt{k}$." : 'Normal: media y varianza finitas; el error de la media decae como $1/\\sqrt{k}$.'), tone: 'good' as const };
    if (meanLaw === 'cauchy') return { mean: null, varFinite: false, text: (en ? "Cauchy: even the mean does not exist. The mean of $k$ observations has the same law as one observation: it never converges." : 'Cauchy: no existe ni la media. La media de $k$ datos tiene la misma ley que un solo dato: no converge nunca.'), tone: 'warn' as const };
    if (meanLaw === 't') {
      if (nuR <= 1.01) return { mean: null, varFinite: false, text: (en ? "$t$ with $\\nu = 1$ is Cauchy: there is no mean." : '$t$ con $\\nu = 1$ es la Cauchy: no hay media.'), tone: 'warn' as const };
      if (nuR <= 2) return { mean: 0, varFinite: false, text: (en ? `$t_{${num(nuR, 1)}}$: the mean exists (it is $0$) but variance is infinite; convergence is slow and irregular, without rate $1/\\sqrt{k}$.` : `$t_{${num(nuR, 1)}}$: la media existe (es $0$) pero la varianza es infinita; la convergencia es lenta e irregular, sin ritmo $1/\\sqrt{k}$.`), tone: 'warn' as const };
      return { mean: 0, varFinite: true, text: (en ? `$t_{${num(nuR, 1)}}$: finite mean and variance (variance $\\nu/(\\nu - 2) = ${num(nuR / (nuR - 2), 2)}$). Converges, though with occasional jumps.` : `$t_{${num(nuR, 1)}}$: media y varianza finitas (varianza $\\nu/(\\nu - 2) = ${num(nuR / (nuR - 2), 2)}$). Converge, aunque con saltos ocasionales.`), tone: 'info' as const };
    }
    const a = par.alpha;
    if (a <= 1) return { mean: null, varFinite: false, text: a > 0.99 ? (en ? "Pareto with $\\alpha = 1$: the mean is infinite and the sample mean grows without bound in jumps, though slowly, like $\\ln k$." : 'Pareto con $\\alpha = 1$: la media es infinita y la media muestral crece sin parar, a saltos, aunque despacio, como $\\ln k$.') : (en ? `Pareto with $\\alpha = ${num(a, 2)} < 1$: the mean is infinite and the sample mean grows without bound in jumps, like $k^{1/\\alpha - 1}$.` : `Pareto con $\\alpha = ${num(a, 2)} < 1$: la media es infinita y la media muestral crece sin parar, a saltos, como $k^{1/\\alpha - 1}$.`), tone: 'warn' as const };
    if (a <= 2) return { mean: a / (a - 1), varFinite: false, text: (en ? `Pareto with $\\alpha = ${num(a, 2)}$: finite mean $\\alpha/(\\alpha - 1) = ${num(a / (a - 1), 2)}$, infinite variance. The sample mean converges, but very slowly and with large jumps.` : `Pareto con $\\alpha = ${num(a, 2)}$: media finita $\\alpha/(\\alpha - 1) = ${num(a / (a - 1), 2)}$, varianza infinita. La media muestral converge, pero muy despacio y con saltos grandes.`), tone: 'warn' as const };
    return { mean: a / (a - 1), varFinite: true, text: (en ? `Pareto with $\\alpha = ${num(a, 2)} > 2$: finite mean and variance.` : `Pareto con $\\alpha = ${num(a, 2)} > 2$: media y varianza finitas.`), tone: 'info' as const };
  })();

  /* ---------- lecturas de colas ---------- */
  const S0 = sf[focus](x0);
  const h = 1e-3;
  const sLin = (lg(sf[focus](x0 + h)) - lg(sf[focus](x0 - h))) / (2 * h);
  const sLog = (lg(sf[focus](x0 * (1 + h))) - lg(sf[focus](x0 * (1 - h)))) / (Math.log10(1 + h) - Math.log10(1 - h));
  const r1 = sf[focus](x0 + 1) / S0;
  const r2 = sf[focus](2 * x0) / S0;

  const plotH = narrow ? 250 : 290;
  const yTicks = [0, -3, -6, -9, -12];
  const doGuess = (k: LawKey) => {
    if (guess) return;
    setGuess(k);
    setScore(([a, b]) => [a + (k === R.key ? 1 : 0), b + 1]);
  };

  const tailPanelA = (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={en ? "$\\log_{10} S(x)$ versus $x$ (log-linear)" : "$\\log_{10} S(x)$ frente a $x$ (log-lineal)"} />
      </div>
      <Plot x={[-0.5, 12.3]} y={[LOGMIN - 0.5, 1.2]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Survival function on log-linear scale" : "Función de supervivencia en escala log-lineal"}>
        {[0, 2, 4, 6, 8, 10, 12].map((e) => (
          <g key={e}>
            <Segment from={[e, LOGMIN]} to={[e, 0.2]} color="var(--viz-grid)" width={1} />
            <PlotText at={[e, LOGMIN - 0.3]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              {String(e)}
            </PlotText>
          </g>
        ))}
        {yTicks.map((e) => (
          <g key={e}>
            <Segment from={[-0.5, e]} to={[12.3, e]} color="var(--viz-grid)" width={1} />
            <PlotText at={[-0.45, e]} anchor="start" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              {pow10Label(e)}
            </PlotText>
          </g>
        ))}
        {view === 'explore' &&
          LAWS.map((l) => (
            <FunctionGraph key={l.key} f={(x) => lg(sf[l.key](Math.max(x, 1e-9)))} domain={[0.001, 12]} color={l.color} width={l.key === focus ? 3.2 : 1.8} opacity={l.key === focus ? 1 : 0.8} samples={240} />
          ))}
        {view === 'explore' && x0 <= 12 && <Segment from={[x0, LOGMIN]} to={[x0, 0.2]} color="var(--ink-3)" width={1.25} dashed />}
        {view === 'explore' && x0 <= 12 && lg(S0) > LOGMIN && <PointMark at={[x0, lg(S0)]} color={COLOR[focus]} r={5.5} />}
        {view === 'guess' && empLin.map((pt, i) => <PointMark key={i} at={pt} color="var(--ink-2)" r={3.2} />)}
        {view === 'guess' && guess && <FunctionGraph f={(x) => lg(trueSf(Math.max(x, 1e-9)))} domain={[0.001, 12]} color={COLOR[R.key]} width={2.5} samples={240} />}
      </Plot>
    </div>
  );
  const tailPanelB = (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={en ? "$\\log_{10} S(x)$ versus $\\log_{10} x$ (log-log)" : "$\\log_{10} S(x)$ frente a $\\log_{10} x$ (log-log)"} />
      </div>
      <Plot x={[-0.1, 3.12]} y={[LOGMIN - 0.5, 1.2]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Survival function on log-log scale" : "Función de supervivencia en escala log-log"}>
        {[0, 1, 2, 3].map((e) => (
          <g key={e}>
            <Segment from={[e, LOGMIN]} to={[e, 0.2]} color="var(--viz-grid)" width={1} />
            <PlotText at={[e, LOGMIN - 0.3]} anchor={e === 3 ? 'end' : 'middle'} offset={[e === 3 ? 6 : 0, 0]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              {String(Math.round(Math.pow(10, e)))}
            </PlotText>
          </g>
        ))}
        {yTicks.map((e) => (
          <g key={e}>
            <Segment from={[-0.1, e]} to={[3.12, e]} color="var(--viz-grid)" width={1} />
            <PlotText at={[-0.08, e]} anchor="start" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              {pow10Label(e)}
            </PlotText>
          </g>
        ))}
        {view === 'explore' &&
          LAWS.map((l) => (
            <FunctionGraph key={l.key} f={(u) => lg(sf[l.key](Math.pow(10, u)))} domain={[0, 3]} color={l.color} width={l.key === focus ? 3.2 : 1.8} opacity={l.key === focus ? 1 : 0.8} samples={240} />
          ))}
        {view === 'explore' && <Segment from={[u0, LOGMIN]} to={[u0, 0.2]} color="var(--ink-3)" width={1.25} dashed />}
        {view === 'explore' && lg(S0) > LOGMIN && <PointMark at={[u0, lg(S0)]} color={COLOR[focus]} r={5.5} />}
        {view === 'guess' && empLog.map((pt, i) => <PointMark key={i} at={pt} color="var(--ink-2)" r={3.2} />)}
        {view === 'guess' && guess && <FunctionGraph f={(u) => lg(trueSf(Math.pow(10, u)))} domain={[0, 3]} color={COLOR[R.key]} width={2.5} samples={240} />}
      </Plot>
    </div>
  );

  const yMeanRange: [number, number] = meanLaw === 'par' ? [-0.3, par.alpha <= 1 ? 40 : Math.max(6, 2.2 * (par.alpha / (par.alpha - 1)))] : [-3, 3];
  const meanPanels = (
    <div style={twoCols(narrow)}>
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={(en ? `Running mean $\\bar X_k$ of ${PATHS} paths (horizontal: $k$ on log scale)` : `Media acumulada $\\bar X_k$ de ${PATHS} trayectorias (horizontal: $k$ en log)`)} />
        </div>
        <Plot x={[-0.1, Math.log10(NK) + 0.15]} y={yMeanRange} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Running means" : "Medias acumuladas"}>
          {[0, 1, 2, 3, 4].map((e) => (
            <g key={e}>
              <Segment from={[e, yMeanRange[0]]} to={[e, yMeanRange[1]]} color="var(--viz-grid)" width={1} />
              <PlotText at={[e, yMeanRange[0] + (yMeanRange[1] - yMeanRange[0]) * -0.0]} offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                {String(Math.round(Math.pow(10, e)))}
              </PlotText>
            </g>
          ))}
          {(meanLaw === 'par' ? [0, 2, 4, 6] : [-2, 0, 2]).filter((v) => v >= yMeanRange[0] && v <= yMeanRange[1]).map((e) => (
            <g key={e}>
              <Segment from={[-0.1, e]} to={[Math.log10(NK) + 0.15, e]} color={e === 0 && meanLaw !== 'par' ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={1} />
              <PlotText at={[-0.08, e]} anchor="start" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                {e < 0 ? `−${-e}` : String(e)}
              </PlotText>
            </g>
          ))}
          {meanInfo.varFinite && meanLaw !== 'par' && (
            <Region
              f={(x) => 2 * Math.sqrt((meanLaw === 't' ? nuR / (nuR - 2) : 1) / Math.pow(10, x))}
              g={(x) => -2 * Math.sqrt((meanLaw === 't' ? nuR / (nuR - 2) : 1) / Math.pow(10, x))}
              a={0}
              b={Math.log10(NK)}
              color={ROLE.u}
              opacity={0.12}
              samples={100}
            />
          )}
          {meanInfo.mean !== null && <Segment from={[-0.1, meanInfo.mean]} to={[Math.log10(NK) + 0.15, meanInfo.mean]} color="var(--ink)" width={1.5} dashed />}
          {walks.map((w, i) => (
            <Curve key={i} points={w.mean} color={ROLE.u} width={1.5} opacity={0.75} />
          ))}
        </Plot>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Fraction of the sum contributed by the largest term, $\\max_i \\abs{X_i} / \\sum_i \\abs{X_i}$" : "Fracción de la suma que aporta el mayor sumando, $\\max_i \\abs{X_i} / \\sum_i \\abs{X_i}$"} />
        </div>
        <Plot x={[-0.1, Math.log10(NK) + 0.15]} y={[-0.05, 1.05]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Fraction of the largest term" : "Fracción del mayor sumando"}>
          {[0, 1, 2, 3, 4].map((e) => (
            <g key={e}>
              <Segment from={[e, -0.05]} to={[e, 1.05]} color="var(--viz-grid)" width={1} />
              <PlotText at={[e, 0.03]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                {String(Math.round(Math.pow(10, e)))}
              </PlotText>
            </g>
          ))}
          {[0.25, 0.5, 0.75, 1].map((e) => (
            <g key={e}>
              <Segment from={[-0.1, e]} to={[Math.log10(NK) + 0.15, e]} color="var(--viz-grid)" width={1} />
              <PlotText at={[-0.08, e]} anchor="start" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                {String(e)}
              </PlotText>
            </g>
          ))}
          {walks.map((w, i) => (
            <Curve key={i} points={w.share} color={ROLE.w} width={1.5} opacity={0.75} />
          ))}
        </Plot>
      </div>
    </div>
  );

  const lawFocusOpts = LAWS.map((l) => ({ value: l.key, label: tr(l.name) }));
  const status = (() => {
    if (view !== 'explore') return null;
    if (focus === 'logn') return { tone: 'info' as const, text: (en ? "The lognormal is the great impostor: it curves on log-log axes, but with large $\\sigma$ it resembles a straight line over several decades. A short straight section on log-log axes does not prove a power law." : 'La log-normal es la gran impostora: en log-log se curva, pero con $\\sigma$ grande se parece a una recta en varias décadas. Una recta corta en log-log no prueba una ley de potencias.') };
    if (focus === 'par') return { tone: 'info' as const, text: (en ? `Pareto: $\\log S = -\\alpha\\log x$ is a straight line of slope $-\\alpha = ${num(-par.alpha, 2)}$ on log-log axes, and $S(2x)/S(x) = 2^{-\\alpha} = ${num(Math.pow(2, -par.alpha), 3)}$ does not depend on $x$.` : `Pareto: $\\log S = -\\alpha\\log x$ es una recta de pendiente $-\\alpha = ${num(-par.alpha, 2)}$ en log-log, y $S(2x)/S(x) = 2^{-\\alpha} = ${num(Math.pow(2, -par.alpha), 3)}$ no depende de $x$.`) };
    if (focus === 'exp') return { tone: 'info' as const, text: (en ? `Exponential: $\\log S = -\\lambda x\\log e$ is a straight line on log-linear axes, and $S(x + 1)/S(x) = e^{-\\lambda} = ${num(Math.exp(-par.lam), 3)}$ does not depend on $x$.` : `Exponencial: $\\log S = -\\lambda x\\log e$ es una recta en log-lineal, y $S(x + 1)/S(x) = e^{-\\lambda} = ${num(Math.exp(-par.lam), 3)}$ no depende de $x$.`) };
    return null;
  })();

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setView('explore');
        setPar(DEFAULTS);
        setFocus('par');
        setU0(0.7);
        setRound(0);
        setGuess(null);
        setScore([0, 0]);
        setMeanLaw('cauchy');
        setSeed(5);
      }}
      hint={
        view === 'explore'
          ? (en ? "Change the focused law and move $x$: an exponential tail has constant ratio $S(x+1)/S(x)$; a power tail has constant ratio $S(2x)/S(x)$." : 'Cambia la ley en foco y mueve $x$: una cola exponencial tiene razón $S(x+1)/S(x)$ constante; una de potencia, razón $S(2x)/S(x)$ constante.')
          : view === 'guess'
            ? (en ? "Look only at the shape of the points (4000 samples from a hidden law) and decide which tail it is." : 'Mira solo la forma de los puntos (una muestra de 4000 datos de una ley oculta) y decide de qué cola se trata.')
            : (en ? "With Cauchy or Pareto with $\\alpha \\le 1$, one observation can contribute almost the whole sum even at $k = 20000$." : 'Con Cauchy o con Pareto de $\\alpha \\le 1$, un solo dato puede aportar casi toda la suma incluso con $k = 20000$.')
      }
      controls={
        <>
          <Segmented
            label={en ? "View" : "Vista"}
            value={view}
            options={[
              { value: 'explore', label: (en ? "Tails" : 'Colas') },
              { value: 'guess', label: (en ? "Guess the law" : 'Adivinar la ley') },
              { value: 'mean', label: (en ? "Running mean" : 'Media acumulada') },
            ]}
            onChange={setView}
          />
          {view === 'explore' && (
            <>
              <Segmented label={en ? "Focused law" : "Ley en foco"} value={focus} options={lawFocusOpts} onChange={setFocus} />
              <Slider label={en ? "Position $x$ (log scale)" : "Posición $x$ (escala log)"} value={u0} min={0} max={2.5} step={0.02} onChange={setU0} format={() => num(x0, x0 < 10 ? 2 : 1)} />
              <Slider label={en ? "Exponential: rate $\\lambda$" : "Exponencial: tasa $\\lambda$"} value={par.lam} min={0.2} max={2.5} step={0.05} onChange={(v) => set('lam', v)} color={LAWS[1].color} />
              <Slider label="Log-normal: $\sigma$" value={par.sg} min={0.3} max={2.5} step={0.05} onChange={(v) => set('sg', v)} color={LAWS[2].color} />
              <Slider label={en ? "Pareto: index $\\alpha$" : "Pareto: índice $\\alpha$"} value={par.alpha} min={0.5} max={4} step={0.05} onChange={(v) => set('alpha', v)} color={LAWS[3].color} />
              <Slider label={en ? "Student's $t$: degrees $\\nu$" : "$t$ de Student: grados $\\nu$"} value={par.nu} min={1} max={10} step={0.5} onChange={(v) => set('nu', v)} color={LAWS[4].color} />
            </>
          )}
          {view === 'guess' && (
            <>
              <Segmented label={en ? "I think the hidden law is..." : "Creo que la ley oculta es..."} value={(guess ?? 'none') as string} options={lawFocusOpts.map((o) => ({ value: o.value as string, label: o.label }))} onChange={(v) => doGuess(v as LawKey)} />
              <Button
                onClick={() => {
                  setRound((r) => r + 1);
                  setGuess(null);
                }}
                variant="primary"
              >{en ? "Next round" : "\n                Siguiente ronda\n              "}</Button>
            </>
          )}
          {view === 'mean' && (
            <>
              <Segmented
                label={en ? "Data distribution" : "Ley de los datos"}
                value={meanLaw}
                options={[
                  { value: 'norm', label: 'Normal' },
                  { value: 't', label: (en ? "Student's t" : 't de Student') },
                  { value: 'cauchy', label: 'Cauchy' },
                  { value: 'par', label: 'Pareto' },
                ]}
                onChange={setMeanLaw}
              />
              {meanLaw === 't' && <Slider label={en ? "Degrees $\\nu$" : "Grados $\\nu$"} value={par.nu} min={1} max={10} step={0.5} onChange={(v) => set('nu', v)} color={LAWS[4].color} />}
              {meanLaw === 'par' && <Slider label={en ? "Pareto: index $\\alpha$" : "Pareto: índice $\\alpha$"} value={par.alpha} min={0.5} max={4} step={0.05} onChange={(v) => set('alpha', v)} color={LAWS[3].color} />}
              <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New paths" : "Nuevas trayectorias"}</Button>
            </>
          )}
        </>
      }
      readouts={
        view === 'explore' ? (
          <>
            <Readout label={`$S(x)$ ${en ? "for" : "de la"} ${tr(IN_TEXT[focus])}`} value={S0 >= 1e-3 ? num(S0, 4) : S0.toExponential(2)} emphasis color={COLOR[focus]} />
            <Readout label={en ? "Ratio $S(x + 1)/S(x)$" : "Razón $S(x + 1)/S(x)$"} value={S0 > 0 ? num(r1, 4) : '-'} />
            <Readout label={en ? "Ratio $S(2x)/S(x)$" : "Razón $S(2x)/S(x)$"} value={S0 > 0 ? num(r2, 4) : '-'} />
            <Readout label={en ? "Log-linear slope" : "Pendiente en log-lineal"} value={Number.isFinite(sLin) ? num(sLin, 3) : '-'} />
            <Readout label={en ? "Log-log slope" : "Pendiente en log-log"} value={Number.isFinite(sLog) ? num(sLog, 3) : '-'} />
            {status && (
              <Callout tone={status.tone}>
                <RichText text={status.text} />
              </Callout>
            )}
          </>
        ) : view === 'guess' ? (
          <>
            <Readout label={en ? "Correct guesses" : "Aciertos"} value={`${score[0]} ${en ? "of" : "de"} ${score[1]}`} emphasis />
            <Readout label={en ? "Round" : "Ronda"} value={String((round % ROUNDS.length) + 1)} />
            {guess ? (
              <Callout tone={guess === R.key ? 'good' : 'warn'}>
                <RichText text={`${guess === R.key ? (en ? 'Correct.' : 'Acertaste.') : `${en ? 'No: it was' : 'No: era'} ${tr(LAWS.find((l) => l.key === R.key)!.name)}.`} ${tr(R.why)}`} />
              </Callout>
            ) : (
              <Callout tone="info">
                <RichText text={en ? "Hint: Pareto or $t$ forms a straight line on log-log axes; an exponential does so on log-linear axes. The normal falls much faster than either." : "Pista: en el gráfico log-log una Pareto o una $t$ dibujan una recta; en el log-lineal, una exponencial. La normal cae mucho más deprisa que las dos."} />
              </Callout>
            )}
          </>
        ) : (
          <>
            <Readout label={en ? "Final value of each mean" : "Último valor de cada media"} value={walks.map((w) => num(w.mean[w.mean.length - 1][1], 2)).join('  ')} emphasis color={ROLE.u} />
            <Readout label={en ? "Largest term, final fraction" : "Mayor sumando, fracción final"} value={walks.map((w) => num(w.share[w.share.length - 1][1], 2)).join('  ')} color={ROLE.w} />
            <Callout tone={meanInfo.tone}>
              <RichText text={meanInfo.text} />
            </Callout>
          </>
        )
      }
    >
      {view === 'mean' ? meanPanels : <div style={twoCols(narrow)}>{tailPanelA}{tailPanelB}</div>}
      {view === 'explore' && (
        <div style={{ marginTop: '0.3rem' }}>
          <Legend items={LAWS.map((l) => ({ label: l.name, color: l.color, kind: 'line' as const }))} />
        </div>
      )}
      {view === 'guess' && (
        <div style={{ marginTop: '0.3rem' }}>
          <Legend items={[{ label: (en ? "hidden sample frequency" : 'frecuencia de la muestra oculta'), color: 'var(--ink-2)', kind: 'dot' }, ...(guess ? [{ label: (en ? "true law" : 'ley verdadera'), color: COLOR[R.key], kind: 'line' as const }] : [])]} />
        </div>
      )}
    </Widget>
  );
}
