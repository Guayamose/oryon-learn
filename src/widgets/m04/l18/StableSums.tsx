import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  areaPath,
  logTicks,
  linearTicks,
  rng,
  phi,
  Phi,
  paretoStableScale,
  stableDensity,
  stableTailConst,
  type Tick,
} from './lib';

/*
  Interactivo 4 de m04-l18: sumas de colas pesadas.
  Pregunta: ¿qué reemplaza a la campana cuando la varianza es infinita, y qué hace el mayor sumando?
  X_i = ±Pareto(α) (signo aleatorio; |X| tiene cola x^{-α}), o Cauchy, o Pareto con α = 3 (varianza finita, para contrastar).
  Se simulan 2400 sumas S_n con n hasta 1200. Cuerpo: histograma de S_n/n^{1/α} frente a la densidad estable límite
  (e^{-c|t|^α}) y a la mejor normal. Colas: P(|S_n/n^{1/α}| > x) en doble escala logarítmica, con su asíntota x^{-α}.
  Derecha: la fracción de Σ|X_k| que aporta el mayor sumando, que no tiende a 0 si α < 1.
*/

type Law = 'pareto' | 'cauchy' | 'p3';
const R = 2400;
const CPS = [1, 2, 3, 5, 8, 12, 20, 30, 50, 80, 120, 200, 300, 500, 800, 1200];
const NMAX = CPS[CPS.length - 1];
const LAWS: { value: Law; label: string }[] = [
  { value: 'pareto', label: 'Pareto ±α' },
  { value: 'cauchy', label: 'Cauchy' },
  { value: 'p3', label: 'Pareto ±3' },
];

interface Sim {
  Z: Float32Array[]; // Z[c][r] = S_n/a_n de la réplica r en el punto de control c
  share: Float32Array[]; // share[c][r] = máx|X|/Σ|X|
}

function simulate(law: Law, alpha: number, seed: number): Sim {
  const g = rng(seed * 104729 + 17);
  const a = law === 'cauchy' ? 1 : alpha;
  const Z = CPS.map(() => new Float32Array(R));
  const share = CPS.map(() => new Float32Array(R));
  for (let r = 0; r < R; r++) {
    let s = 0;
    let sa = 0;
    let mx = 0;
    let c = 0;
    for (let i = 1; i <= NMAX; i++) {
      const u = Math.min(1 - 1e-12, Math.max(1e-12, g.uniform()));
      const mag = law === 'cauchy' ? Math.abs(Math.tan(Math.PI * (u - 0.5))) : u ** (-1 / a);
      const x = g.uniform() < 0.5 ? -mag : mag;
      s += x;
      sa += mag;
      if (mag > mx) mx = mag;
      if (i === CPS[c]) {
        const an = law === 'p3' ? Math.sqrt(3 * i) : i ** (1 / a);
        Z[c][r] = s / an;
        share[c][r] = mx / sa;
        c++;
      }
    }
  }
  return { Z, share };
}

const quantile = (sorted: ArrayLike<number>, p: number) => {
  const pos = p * (sorted.length - 1);
  const i = Math.floor(pos);
  const f = pos - i;
  return i + 1 < sorted.length ? sorted[i] * (1 - f) + sorted[i + 1] * f : sorted[sorted.length - 1];
};

const SURV_X = Array.from({ length: 91 }, (_, i) => -1.2 + (4.2 * i) / 90);
const SURV_Y: Tick[] = [-3, -2, -1, 0].map((v) => ({ v, label: v === 0 ? '1' : v === -1 ? '0.1' : v === -2 ? '0.01' : '0.001' }));
const SHARE_Y: Tick[] = [-2, -1, 0].map((v) => ({ v, label: v === 0 ? '1' : v === -1 ? '0.1' : '0.01' }));
const SHARE_X: Tick[] = [0, 1, 2, 3].map((v) => ({ v, label: String(10 ** v) }));

export default function StableSums({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const narrow = useNarrow();
  const [law, setLaw] = useState<Law>('pareto');
  const [alpha, setAlpha] = useState(0.8);
  const [ci, setCi] = useState(CPS.indexOf(300));
  const [view, setView] = useState<'body' | 'tail'>('body');
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(430, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const a = law === 'cauchy' ? 1 : law === 'p3' ? 3 : alpha;
  const stable = law !== 'p3';
  const c = law === 'cauchy' ? 1 : paretoStableScale(a);
  const scale = stable ? c ** (1 / a) : 1; // escala de la ley estable (para p3, z-scores)
  const n = CPS[ci];

  const sim = useMemo(() => simulate(law, a, seed), [law, a, seed]);
  const zs = useMemo(() => Array.from(sim.Z[ci]), [sim, ci]);
  const sortedAbs = useMemo(() => Float64Array.from(zs, Math.abs).sort(), [zs]);
  const sortedZ = useMemo(() => Float64Array.from(zs).sort(), [zs]);
  const iqr = quantile(sortedZ, 0.75) - quantile(sortedZ, 0.25);
  const sNorm = Math.max(iqr / 1.349, 1e-6);

  /* ---------- panel A: cuerpo ---------- */
  const W = 6 * scale;
  const hA = narrow ? 270 : 320;
  const mA = { l: 44, r: 10, t: 22, b: 36 };
  const NB = 56;
  const hist = useMemo(() => {
    const counts = new Float64Array(NB);
    const bw = (2 * W) / NB;
    for (const z of zs) {
      if (z >= -W && z < W) counts[Math.floor((z + W) / bw)]++;
    }
    return { dens: Array.from(counts, (k) => k / (R * bw)), bw };
  }, [zs, W]);
  const gridX = useMemo(() => Array.from({ length: 121 }, (_, i) => -W + (2 * W * i) / 120), [W]);
  const dens = useMemo(
    () => (stable ? stableDensity(a, c, gridX) : Float64Array.from(gridX, phi)),
    [stable, a, c, gridX],
  );
  const normD = gridX.map((x) => phi(x / sNorm) / sNorm);
  let yMax = 0;
  for (const v of dens) yMax = Math.max(yMax, v);
  for (const v of hist.dens) yMax = Math.max(yMax, v);
  yMax = Math.max(yMax, 0.02) * 1.1;
  const sxA = scaleOf(-W, W, mA.l, wA - mA.r);
  const syA = scaleOf(0, yMax, hA - mA.b, mA.t);
  const outside = zs.reduce((k, z) => k + (Math.abs(z) > W ? 1 : 0), 0) / R;

  /* ---------- panel A: colas (función de supervivencia de |Z|) ---------- */
  const surv = useMemo(() => {
    const out: number[] = [];
    for (const lx of SURV_X) {
      const x = 10 ** lx;
      let lo = 0;
      let hi = sortedAbs.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (sortedAbs[mid] <= x) lo = mid + 1;
        else hi = mid;
      }
      const s = (sortedAbs.length - lo) / sortedAbs.length;
      out.push(s > 0 ? Math.log10(s) : NaN);
    }
    return out;
  }, [sortedAbs]);
  const sxT = scaleOf(-1.2, 3, mA.l, wA - mA.r);
  const syT = scaleOf(-3.4, 0, hA - mA.b, mA.t);
  const asym = SURV_X.map((lx) => (stable ? Math.log10(Math.min(1, stableTailConst(a, c) * 10 ** (-a * lx))) : NaN));
  const gaussTail = SURV_X.map((lx) => Math.log10(Math.max(2 * (1 - Phi(10 ** lx / (law === 'p3' ? 1 : sNorm))), 1e-9)));

  /* ---------- panel B: peso del mayor sumando ---------- */
  const hB = narrow ? 250 : 320;
  const mB = { l: 46, r: 10, t: 22, b: 36 };
  const sxB = scaleOf(0, Math.log10(NMAX), mB.l, wB - mB.r);
  const syB = scaleOf(-2, 0.05, hB - mB.b, mB.t);
  const lcp = CPS.map((k) => Math.log10(k));
  const shareMean = useMemo(() => sim.share.map((arr) => arr.reduce((s, v) => s + v, 0) / R), [sim]);
  const shareMed = useMemo(() => sim.share.map((arr) => quantile(Float64Array.from(arr).sort(), 0.5)), [sim]);
  const lMean = shareMean.map((v) => Math.log10(Math.max(v, 1e-4)));
  const lMed = shareMed.map((v) => Math.log10(Math.max(v, 1e-4)));
  // referencia para a > 1: E[máx]/Σ ≈ Γ(1 − 1/a)(a − 1)/a · n^{1/a − 1}
  const gam = (x: number) => Math.exp(lgam(x));
  const ref = a > 1 ? lcp.map((l) => Math.log10(Math.min(1, ((gam(1 - 1 / a) * (a - 1)) / a) * 10 ** (l * (1 / a - 1))))) : null;

  const reset = () => {
    setLaw('pareto');
    setAlpha(0.8);
    setCi(CPS.indexOf(300));
    setView('body');
    setSeed(1);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Con $\\alpha < 2$, $S_n/n^{1/\\alpha}$ se estabiliza en una ley que no es normal (cuerpo), con cola recta en doble escala logarítmica (colas). Baja $\\alpha$ por debajo de 1 y mira el panel derecho.", "For $\\alpha < 2$, $S_n/n^{1/\\alpha}$ approaches a non-normal law (body), with a straight tail on log-log axes (tails). Lower $\\alpha$ below 1 and inspect the right panel.")}
      controls={
        <>
          <Segmented label={tr("Ley de $X_i$", "Law of $X_i$")} value={law} options={LAWS} onChange={setLaw} />
          <Slider label={tr("Índice $\\alpha$ de la cola", "Tail index $\\alpha$")} value={alpha} min={0.5} max={1.8} step={0.05} onChange={setAlpha} disabled={law !== 'pareto'} format={(v) => num(law === 'pareto' ? v : a, 2)} />
          <Slider label="$n$" value={ci} min={0} max={CPS.length - 1} step={1} onChange={setCi} format={() => String(n)} />
          <Segmented label={tr("Vista", "View")} value={view} options={[{ value: 'body', label: tr("Cuerpo", "Body") }, { value: 'tail', label: tr("Colas", "Tails") }]} onChange={setView} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Otra tanda de ", "Another set of ")}{R}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={law === 'p3' ? tr("Normalización", "Normalization") : tr("Normalización $a_n = n^{1/\\alpha}$", "Normalization $a_n = n^{1/\\alpha}$")} value={law === 'p3' ? `√(3n) = ${num(Math.sqrt(3 * n), 1)}` : num(n ** (1 / a), 1)} />
          <Readout label={tr("Rango intercuartílico de $S_n/a_n$", "Interquartile range of $S_n/a_n$")} value={num(iqr, 2)} emphasis />
          <Readout label={stable ? tr("Rango intercuartílico del límite estable", "Interquartile range of stable limit") : tr("Rango intercuartílico de $\\Normal(0, 1)$", "Interquartile range of $\\Normal(0, 1)$")} value={stable ? num(stableIqr(a, c, scale), 2) : '1.35'} />
          <Readout label={tr("Peso medio del mayor sumando", "Mean share of the largest summand")} value={num(shareMean[ci], 3)} emphasis />
          <Readout label={tr("Peso mediano del mayor sumando", "Median share of the largest summand")} value={num(shareMed[ci], 3)} />
          {view === 'body' && <Readout label={tr("Réplicas fuera de la ventana", "Replicas outside the window")} value={`${num(100 * outside, 1)} %`} />}
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText
              text={
                view === 'body'
                  ? law === 'p3'
                    ? (locale === 'en' ? `Histogram of $S_n/\\sqrt{3n}$ ($n = ${n}$) versus $\\Normal(0, 1)$` : `Histograma de $S_n/\\sqrt{3n}$ ($n = ${n}$) frente a $\\Normal(0, 1)$`)
                    : (locale === 'en' ? `Histogram of $S_n/n^{1/\\alpha}$ ($n = ${n}$, $\\alpha = ${num(a, 2)}$) versus the stable law` : `Histograma de $S_n/n^{1/\\alpha}$ ($n = ${n}$, $\\alpha = ${num(a, 2)}$) frente a la ley estable`)
                  : tr("Cola $\\Pr(|S_n/a_n| > x)$ en doble escala logarítmica", "Tail $\\Pr(|S_n/a_n| > x)$ on log-log axes")
              }
            />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            {view === 'body' ? (
              <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-W, W, 6)} yTicks={linearTicks(0, yMax, 4)} xLabel={law === 'p3' ? 'z' : 'S_n / n^(1/α)'} yLabel={tr("densidad", "density")} ariaLabel={tr("Histograma de la suma normalizada", "Histogram of the normalized sum")}>
                {hist.dens.map((d, i) => (
                  <rect key={i} x={sxA(-W + i * hist.bw)} y={syA(d)} width={Math.max(0.5, sxA(-W + (i + 1) * hist.bw) - sxA(-W + i * hist.bw) - 0.6)} height={Math.max(0, syA(0) - syA(d))} fill="var(--viz-1)" fillOpacity={0.42} />
                ))}
                {stable && <path d={linePath(gridX, normD, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="2 3" />}
                <path d={linePath(gridX, dens, sxA, syA)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
              </Frame>
            ) : (
              <Frame width={wA} height={hA} m={mA} sx={sxT} sy={syT} xTicks={logTicks(-1, 3, true).filter((t) => t.v >= -1.2)} yTicks={SURV_Y} xLabel={tr("x (escala logarítmica)", "x (logarithmic scale)")} ariaLabel={tr("Función de supervivencia de la suma normalizada", "Survival function of the normalized sum")}>
                <path d={linePath(SURV_X, gaussTail, sxT, syT)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="2 3" />
                {stable && <path d={linePath(SURV_X, asym, sxT, syT)} fill="none" stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="6 4" />}
                <path d={linePath(SURV_X, surv, sxT, syT)} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} strokeLinejoin="round" />
                <SvgText x={mA.l + 8} y={hA - mA.b - 8} color="var(--ink-2)">
                  {stable ? (locale === 'en' ? `slope −${num(a, 2)} (stable asymptote)` : `pendiente −${num(a, 2)} (asíntota estable)`) : tr("cae como la normal", "decays like the normal")}
                </SvgText>
              </Frame>
            )}
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: view === 'body' ? (locale === 'en' ? `histogram of ${R} sums` : `histograma de ${R} sumas`) : (locale === 'en' ? `${R} simulated sums` : `${R} sumas simuladas`), color: 'var(--viz-1)', kind: view === 'body' ? 'area' : 'line' },
                ...(view === 'body' ? [{ label: stable ? tr("ley estable límite", "limiting stable law") : '$\\Normal(0, 1)$', color: 'var(--viz-2)', kind: 'line' as const }] : stable ? [{ label: tr("asíntota $C x^{-\\alpha}$", "asymptote $C x^{-\\alpha}$"), color: 'var(--viz-2)', kind: 'dash' as const }] : []),
                ...(law !== 'p3' || view === 'tail' ? [{ label: tr("mejor normal (por cuartiles)", "best normal (by quartiles)"), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Peso del mayor sumando: $\\max_k |X_k| \\big/ \\sum_k |X_k|$", "Largest summand's share: $\\max_k |X_k| \\big/ \\sum_k |X_k|$")} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={SHARE_X} yTicks={SHARE_Y} xLabel={tr("n (escala logarítmica)", "n (logarithmic scale)")} ariaLabel={tr("Fracción de la suma aportada por el mayor sumando", "Share of the sum contributed by the largest summand")}>
              {ref && <path d={linePath(lcp, ref, sxB, syB)} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 4" />}
              <path d={linePath(lcp, lMed, sxB, syB)} fill="none" stroke="var(--viz-7)" strokeWidth={1.8} />
              <path d={linePath(lcp, lMean, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
              <line x1={sxB(lcp[ci])} x2={sxB(lcp[ci])} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.7} />
              <circle cx={sxB(lcp[ci])} cy={syB(lMean[ci])} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={mB.l + 8} y={hB - mB.b - 8} color="var(--ink-2)">
                {a < 1 ? tr("no tiende a 0: una fracción fija", "does not tend to 0: a fixed fraction") : tr("tiende a 0, pero despacio", "tends to 0, but slowly")}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("media", "mean"), color: 'var(--viz-1)', kind: 'line' },
                { label: tr("mediana", "median"), color: 'var(--viz-7)', kind: 'line' },
                ...(ref ? [{ label: tr("referencia $n^{1/\\alpha - 1}$", "reference $n^{1/\\alpha - 1}$"), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}

/** log Γ(x) por Lanczos (x > 0). */
function lgam(x: number): number {
  const co = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += co[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/** Rango intercuartílico de la estable simétrica: se obtiene invirtiendo la distribución numéricamente (cuadratura de la densidad). */
const IQR_MEMO = new Map<string, number>();
function stableIqr(alpha: number, c: number, scale: number): number {
  // la clave incluye c: con α = 1, Cauchy (c = 1) y ±Pareto(1) (c = π/2) comparten α pero no escala
  const key = `${alpha.toFixed(3)}|${c.toFixed(6)}`;
  const hit = IQR_MEMO.get(key);
  if (hit !== undefined) return hit;
  const M = 800;
  const hi = 6 * scale;
  const xs = Array.from({ length: M + 1 }, (_, i) => (hi * i) / M);
  const f = stableDensity(alpha, c, xs);
  // F(x) − 1/2 = ∫₀^x f; buscamos x con ∫₀^x f = 1/4
  let acc = 0;
  let q = NaN;
  for (let i = 1; i <= M; i++) {
    const step = ((f[i] + f[i - 1]) / 2) * (hi / M);
    if (acc + step >= 0.25) {
      q = (hi * (i - 1)) / M + ((0.25 - acc) / step) * (hi / M);
      break;
    }
    acc += step;
  }
  const out = Number.isFinite(q) ? 2 * q : NaN;
  IQR_MEMO.set(key, out);
  return out;
}
