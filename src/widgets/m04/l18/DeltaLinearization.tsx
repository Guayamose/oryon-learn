import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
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
  linearTicks,
  rng,
  phi,
  gammaSample,
} from './lib';

/*
  Interactivo 5 de m04-l18: el método delta como linealización.
  Pregunta: ¿por qué g(X̄ₙ) es aproximadamente normal con varianza g'(μ)²σ²/n, y cuándo falla?
  Xᵢ ~ Exponencial de media μ (σ = μ), de modo que X̄ₙ ~ Gamma(n, μ/n) se muestrea exactamente. Izquierda: la curva g, su tangente
  en μ y 150 puntos (X̄ₙ, g(X̄ₙ)): la nube vive en un entorno de anchura σ/√n donde la curva y la tangente casi coinciden.
  Derecha: histograma de g(X̄ₙ) (4000 réplicas) frente a la normal del método delta, el sesgo de segundo orden y la cobertura
  del intervalo g(X̄) ± 1.96 |g'(X̄)| X̄ /√n.
*/

type GKey = 'inv' | 'sq' | 'ln' | 'sqrt' | 'xe';
interface G {
  label: string;
  tex: string;
  g: (x: number) => number;
  d: (x: number) => number;
  d2: (x: number) => number;
}
const GS: Record<GKey, G> = {
  inv: { label: '1/x', tex: '1/x', g: (x) => 1 / x, d: (x) => -1 / (x * x), d2: (x) => 2 / x ** 3 },
  sq: { label: 'x²', tex: 'x^2', g: (x) => x * x, d: (x) => 2 * x, d2: () => 2 },
  ln: { label: 'ln x (estabiliza la varianza)', tex: '\\ln x', g: Math.log, d: (x) => 1 / x, d2: (x) => -1 / (x * x) },
  sqrt: { label: '√x', tex: '\\sqrt{x}', g: Math.sqrt, d: (x) => 0.5 / Math.sqrt(x), d2: (x) => -0.25 / x ** 1.5 },
  xe: { label: 'x·e^(−x) (g′(1) = 0)', tex: 'x e^{-x}', g: (x) => x * Math.exp(-x), d: (x) => (1 - x) * Math.exp(-x), d2: (x) => (x - 2) * Math.exp(-x) },
};
const OPTIONS = (['sq', 'inv', 'ln', 'sqrt', 'xe'] as GKey[]).map((k) => ({ value: k, label: GS[k].label }));

const R = 4000;
const SHOW = 150;
const NBIN = 48;

export default function DeltaLinearization({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"ln x (estabiliza la varianza)":"ln x (stabilizes variance)"};
  const narrow = useNarrow();
  const [gk, setGk] = useState<GKey>('sq');
  const [mu, setMu] = useState(1);
  const [ln, setLn] = useState(1.4);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(430, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const G_ = GS[gk];
  const n = Math.max(1, Math.round(10 ** ln));
  const sigma = mu; // exponencial: σ = μ
  const gm = G_.g(mu);
  const dm = G_.d(mu);
  const seDelta = (Math.abs(dm) * sigma) / Math.sqrt(n);
  const degenerate = Math.abs(dm) < 1e-6;

  const draws = useMemo(() => {
    const r = rng(seed * 7717 + 5);
    const xs = new Float64Array(R);
    for (let i = 0; i < R; i++) xs[i] = (gammaSample(n, r) * mu) / n;
    return xs;
  }, [n, mu, seed]);
  const ys = useMemo(() => Float64Array.from(draws, G_.g), [draws, G_]);

  const stats = useMemo(() => {
    let m = 0;
    for (const y of ys) m += y;
    m /= R;
    let v = 0;
    for (const y of ys) v += (y - m) ** 2;
    const sd = Math.sqrt(v / (R - 1));
    let cover = 0;
    for (let i = 0; i < R; i++) {
      const half = (1.96 * Math.abs(G_.d(draws[i])) * draws[i]) / Math.sqrt(n);
      if (Math.abs(ys[i] - gm) <= half) cover++;
    }
    return { mean: m, sd, cover: cover / R };
  }, [ys, draws, G_, gm, n]);
  const biasPred = (G_.d2(mu) * sigma * sigma) / (2 * n);

  /* ---------- panel A ---------- */
  const hA = narrow ? 270 : 320;
  const mA = { l: 44, r: 10, t: 22, b: 36 };
  const x0 = 0.15;
  const x1 = 3.6;
  const gridX = useMemo(() => Array.from({ length: 200 }, (_, i) => x0 + ((x1 - x0) * i) / 199), []);
  const gridY = gridX.map(G_.g);
  let yLo = Infinity;
  let yHi = -Infinity;
  for (const v of gridY) {
    yLo = Math.min(yLo, v);
    yHi = Math.max(yHi, v);
  }
  // si la curva explota (1/x), se limita a un rango razonable alrededor de g(μ)
  yHi = Math.min(yHi, Math.max(gm * 3, gm + 3));
  yLo = Math.max(yLo, Math.min(gm - 2.5 * Math.abs(gm), gm - 1.5));
  if (gk === 'ln') yLo = Math.min(yLo, -2);
  const pad = (yHi - yLo) * 0.06;
  const sxA = scaleOf(x0, x1, mA.l, wA - mA.r);
  const syA = scaleOf(yLo - pad, yHi + pad, hA - mA.b, mA.t);
  const tangent = gridX.map((x) => gm + dm * (x - mu));
  const bandX = [mu - (1.96 * sigma) / Math.sqrt(n), mu + (1.96 * sigma) / Math.sqrt(n)];

  /* ---------- panel B ---------- */
  const hB = narrow ? 250 : 320;
  const mB = { l: 44, r: 10, t: 22, b: 36 };
  const sorted = useMemo(() => Float64Array.from(ys).sort(), [ys]);
  const q = (p: number) => sorted[Math.min(R - 1, Math.floor(p * R))];
  const dsd = degenerate ? stats.sd : seDelta;
  const wLo = Math.min(q(0.01), gm - 3.5 * dsd);
  const wHi = Math.max(q(0.99), gm + 3.5 * dsd);
  const bw = (wHi - wLo) / NBIN;
  const hist = useMemo(() => {
    const c = new Float64Array(NBIN);
    for (const y of ys) if (y >= wLo && y < wHi) c[Math.floor((y - wLo) / bw)]++;
    return Array.from(c, (k) => k / (R * bw));
  }, [ys, wLo, wHi, bw]);
  const gridB = Array.from({ length: 160 }, (_, i) => wLo + ((wHi - wLo) * i) / 159);
  const normD = degenerate ? null : gridB.map((y) => phi((y - gm) / seDelta) / seDelta);
  let yMaxB = 0;
  for (const v of hist) yMaxB = Math.max(yMaxB, v);
  if (normD) for (const v of normD) yMaxB = Math.max(yMaxB, v);
  yMaxB *= 1.1;
  const sxB = scaleOf(wLo, wHi, mB.l, wB - mB.r);
  const syB = scaleOf(0, yMaxB, hB - mB.b, mB.t);

  const reset = () => {
    setGk('sq');
    setMu(1);
    setLn(1.4);
    setSeed(1);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("La nube de $\\bar X_n$ cabe en un entorno donde la curva casi es su tangente. Baja $n$ y la curvatura se nota (sesgo, cola); prueba $g = x e^{-x}$ con $\\mu = 1$, donde la tangente es horizontal.", "The $\\bar X_n$ cloud fits in a neighborhood where the curve nearly matches its tangent. Lower $n$ and curvature becomes visible (bias, tail); try $g = x e^{-x}$ with $\\mu = 1$, where the tangent is horizontal.")}
      controls={
        <>
          <Select label={tr("Función $g$", "Function $g$")} value={gk} options={OPTIONS.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={(v) => setGk(v)} />
          <Slider label={tr("Media $\\mu$ de la exponencial", "Exponential mean $\\mu$")} value={mu} min={0.4} max={3} step={0.05} onChange={setMu} format={(v) => num(v, 2)} />
          <Slider label="$n$" value={ln} min={0} max={3} step={0.02} onChange={setLn} format={() => String(n)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Otra tanda de ", "Another set of ")}{R}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="$g'(\mu)$" value={num(dm, 3)} />
          <Readout label={tr("Desv. típica del método delta $|g'(\\mu)|\\sigma/\\sqrt{n}$", "Delta-method standard deviation $|g'(\\mu)|\\sigma/\\sqrt{n}$")} value={degenerate ? tr("degenera (0)", "degenerates (0)") : num(seDelta, 4)} />
          <Readout label={tr("Desv. típica simulada de $g(\\bar X_n)$", "Simulated standard deviation of $g(\\bar X_n)$")} value={num(stats.sd, 4)} emphasis />
          <Readout label={tr("Sesgo simulado", "Simulated bias")} value={num(stats.mean - gm, 4)} />
          <Readout label={tr("Sesgo de 2.º orden $g''(\\mu)\\sigma^2/(2n)$", "Second-order bias $g''(\\mu)\\sigma^2/(2n)$")} value={num(biasPred, 4)} />
          <Readout label={tr("Cobertura del IC al 95 %", "95% CI coverage")} value={degenerate ? tr("no aplica", "not applicable") : `${num(100 * stats.cover, 1)} %`} emphasis />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `$g(x) = ${G_.tex}$, its tangent at $\\mu = ${num(mu, 2)}$ and ${SHOW} replicas of $(\\bar X_n, g(\\bar X_n))$, $n = ${n}$` : `$g(x) = ${G_.tex}$, su tangente en $\\mu = ${num(mu, 2)}$ y ${SHOW} réplicas de $(\\bar X_n, g(\\bar X_n))$, $n = ${n}$`)} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(x0, x1, 6)} yTicks={linearTicks(yLo - pad, yHi + pad, 5)} xLabel="x" yLabel="g(x)" ariaLabel={tr("Curva g, su tangente y la nube de réplicas", "Curve g, its tangent and the replica cloud")}>
              <rect x={sxA(bandX[0])} y={mA.t} width={Math.max(1.5, sxA(bandX[1]) - sxA(bandX[0]))} height={hA - mA.t - mA.b} fill="var(--viz-1)" fillOpacity={0.12} />
              <path d={linePath(gridX, tangent, sxA, syA)} fill="none" stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="6 4" />
              <path d={linePath(gridX, gridY, sxA, syA)} fill="none" stroke="var(--ink)" strokeWidth={2.2} />
              {Array.from(draws.slice(0, SHOW)).map((x, i) => (
                <circle key={i} cx={sxA(x)} cy={syA(ys[i])} r={2.1} fill="var(--viz-1)" fillOpacity={0.55} />
              ))}
              <circle cx={sxA(mu)} cy={syA(gm)} r={4.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={sxA(mu) + 8} y={syA(gm) < mA.t + 22 ? syA(gm) + 18 : syA(gm) - 8} color="var(--viz-2)">
                {`(μ, g(μ))`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$g$', color: 'var(--ink)', kind: 'line' },
                { label: tr("tangente (linealización)", "tangent (linearization)"), color: 'var(--viz-2)', kind: 'dash' },
                { label: '$(\\bar X_n, g(\\bar X_n))$', color: 'var(--viz-1)', kind: 'dot' },
                { label: '$\\mu \\pm 1.96\\,\\sigma/\\sqrt{n}$', color: 'var(--viz-1)', kind: 'area' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Distribución de $g(\\bar X_n)$ frente a la normal del método delta", "Distribution of $g(\\bar X_n)$ versus the delta-method normal")} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(wLo, wHi, 5)} yTicks={linearTicks(0, yMaxB, 4)} xLabel="g(X̄)" yLabel={tr("densidad", "density")} ariaLabel={tr("Histograma de g de la media muestral", "Histogram of g of the sample mean")}>
              {hist.map((d, i) => (
                <rect key={i} x={sxB(wLo + i * bw)} y={syB(d)} width={Math.max(0.5, sxB(wLo + (i + 1) * bw) - sxB(wLo + i * bw) - 0.6)} height={Math.max(0, syB(0) - syB(d))} fill="var(--viz-1)" fillOpacity={0.42} />
              ))}
              {normD && <path d={linePath(gridB, normD, sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />}
              <line x1={sxB(gm)} x2={sxB(gm)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="3 3" />
              {degenerate && (
                <SvgText x={mB.l + 8} y={mB.t + 14} color="var(--ink-2)">
                  {tr(" g′(μ) = 0: el límite no es normal ", " g′(μ) = 0: the limit is not normal ")}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (locale === 'en' ? `histogram of ${R} replicas` : `histograma de ${R} réplicas`), color: 'var(--viz-1)', kind: 'area' },
                ...(normD ? [{ label: '$\\Normal(g(\\mu),\\, g\'(\\mu)^2\\sigma^2/n)$', color: 'var(--viz-2)', kind: 'line' as const }] : []),
                { label: '$g(\\mu)$', color: 'var(--ink)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
