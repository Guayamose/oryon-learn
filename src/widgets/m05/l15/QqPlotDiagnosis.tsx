import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout, Button } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, rng, f2, pfmt, PhiInv, phi, mean, variance, quantileSorted, skewKurt, shapiroWilk, andersonDarlingNormal } from './lib';

/*
  Interactivo 2 de m05-l15: leer un gráfico QQ.
  Pregunta: ¿cómo se ve en un gráfico QQ normal una cola pesada, una asimetría, una cola ligera o una mezcla de dos poblaciones, y qué dicen los tests?
  Familia: Z ~ ½N(−μ/2, 1) + ½N(μ/2, 1) y X = sinh(δ·asinh Z + ε) (sinh-arcsinh de Jones y Pewsey): ε da asimetría,
  δ > 1 colas más pesadas que la normal y δ < 1 más ligeras, μ > 0 bimodalidad. Con ε = 0, δ = 1, μ = 0 la muestra es normal.
  Panel izquierdo: QQ normal con la muestra estandarizada de forma robusta (mediana y IQR/1.349), de modo que la recta por los cuartiles es y = x,
  con una banda de variación esperada bajo normalidad (199 muestras simuladas del mismo tamaño).
  Panel derecho: histograma con la normal de media y varianza muestrales. Lecturas: asimetría, curtosis, Shapiro-Wilk y Anderson-Darling.
*/

const NS = [30, 100, 400, 1000];
/** Semilla inicial: con ella la muestra inicial (colas pesadas, n = 100) es simétrica, con curtosis en exceso cercana a la poblacional (1.7), y Shapiro-Wilk la rechaza. */
const SEED0 = 9;
const C_PTS = 'var(--viz-1)';
const C_BAND = 'var(--viz-5)';
const C_REF = 'var(--ink-2)';

type PresetKey = 'normal' | 'pesadas' | 'ligeras' | 'asim' | 'bimodal';
const PRESETS: Record<PresetKey, { eps: number; del: number; mu: number; label: string }> = {
  normal: { eps: 0, del: 1, mu: 0, label: 'Normal' },
  pesadas: { eps: 0, del: 1.5, mu: 0, label: 'Colas pesadas' },
  ligeras: { eps: 0, del: 0.7, mu: 0, label: 'Colas ligeras' },
  asim: { eps: 0.7, del: 1, mu: 0, label: 'Asimétrica' },
  bimodal: { eps: 0, del: 1, mu: 3.2, label: 'Dos poblaciones' },
};

const robust = (s: Float64Array) => {
  const med = quantileSorted(s, 0.5);
  const sc = (quantileSorted(s, 0.75) - quantileSorted(s, 0.25)) / 1.34898;
  const out = new Float64Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = (s[i] - med) / sc;
  return out;
};

const envCache = new Map<number, { lo: Float64Array; hi: Float64Array }>();
/** Banda del 95 % de cada estadístico de orden de una muestra normal del mismo tamaño, con la misma estandarización robusta. */
function envelope(n: number) {
  const hit = envCache.get(n);
  if (hit) return hit;
  const R = 199;
  const g = rng(2024 + n);
  const mat = new Float64Array(R * n);
  for (let r = 0; r < R; r++) {
    const s = Float64Array.from({ length: n }, () => g.normal()).sort();
    mat.set(robust(s), r * n);
  }
  const lo = new Float64Array(n);
  const hi = new Float64Array(n);
  const col = new Float64Array(R);
  for (let i = 0; i < n; i++) {
    for (let r = 0; r < R; r++) col[r] = mat[r * n + i];
    col.sort();
    lo[i] = col[Math.round(0.025 * (R - 1))];
    hi[i] = col[Math.round(0.975 * (R - 1))];
  }
  const e = { lo, hi };
  envCache.set(n, e);
  return e;
}

export default function QqPlotDiagnosis({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [eps, setEps] = useState(PRESETS.pesadas.eps);
  const [del, setDel] = useState(PRESETS.pesadas.del);
  const [mu, setMu] = useState(PRESETS.pesadas.mu);
  const [preset, setPreset] = useState<PresetKey | 'libre'>('pesadas');
  const [nIdx, setNIdx] = useState(1);
  const [seed, setSeed] = useState(SEED0);
  const [refA, wA] = useWidth<HTMLDivElement>(400, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const n = NS[nIdx];

  const sample = useMemo(() => {
    const g = rng(seed * 1009 + n);
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const z = g.normal() + (g.uniform() < 0.5 ? -mu / 2 : mu / 2);
      x[i] = Math.sinh(del * Math.asinh(z) + eps);
    }
    return x.sort();
  }, [n, seed, eps, del, mu]);

  const std = useMemo(() => robust(sample), [sample]);
  const env = useMemo(() => envelope(n), [n]);
  const sk = useMemo(() => skewKurt(sample), [sample]);
  const sw = useMemo(() => shapiroWilk(sample), [sample]);
  const ad = useMemo(() => andersonDarlingNormal(sample), [sample]);
  const th = useMemo(() => Float64Array.from({ length: n }, (_, i) => PhiInv((i + 0.5) / n)), [n]);

  /* panel QQ */
  const hA = narrow ? 290 : 340;
  const mA = { l: 38, r: 12, t: 14, b: 40 };
  let ymax = 0;
  for (let i = 0; i < n; i++) ymax = Math.max(ymax, Math.abs(std[i]));
  const yl = Math.min(8, Math.max(3.5, Math.ceil(ymax + 0.2)));
  const sxA = scaleOf(-3.6, 3.6, mA.l, wA - mA.r);
  const syA = scaleOf(-yl, yl, hA - mA.b, mA.t);
  const band = `${linePath(th, env.hi, sxA, syA)}L${[...Array(n).keys()]
    .reverse()
    .map((i) => `${sxA(th[i])},${syA(env.lo[i])}`)
    .join('L')}Z`;
  const rad = n <= 100 ? 3.2 : n <= 400 ? 2.3 : 1.7;

  /* histograma */
  const hB = narrow ? 290 : 340;
  const mB = { l: 30, r: 12, t: 14, b: 40 };
  const mu0 = mean(sample);
  const sd0 = Math.sqrt(variance(sample));
  const NB = n <= 30 ? 12 : n <= 100 ? 18 : n <= 400 ? 26 : 32;
  const lim = 4;
  const counts = new Float64Array(NB);
  for (let i = 0; i < n; i++) {
    const z = (sample[i] - mu0) / sd0;
    if (z < -lim || z >= lim) continue;
    counts[Math.floor(((z + lim) / (2 * lim)) * NB)]++;
  }
  const bw = (2 * lim) / NB;
  const dens = Array.from(counts, (c) => c / (n * bw));
  const dmax = Math.max(0.45, ...dens) * 1.08;
  const sxB = scaleOf(-lim, lim, mB.l, wB - mB.r);
  const syB = scaleOf(0, dmax, hB - mB.b, mB.t);
  const curveX = Array.from({ length: 121 }, (_, i) => -lim + (2 * lim * i) / 120);
  const curveY = curveX.map((x) => phi(x));

  const load = (k: PresetKey) => {
    setPreset(k);
    setEps(PRESETS[k].eps);
    setDel(PRESETS[k].del);
    setMu(PRESETS[k].mu);
  };

  const rejSW = sw.p < 0.05;
  const rejAD = ad.p < 0.05;
  let diag: string;
  if (mu >= 2) diag = (en ? "A central step and gentle slopes on either side: two mixed populations (bimodality). This signals a mixture, not tails." : 'Escalón en el centro y pendiente suave a los lados: dos poblaciones mezcladas (bimodalidad). Es la firma de una mezcla, no de unas colas.');
  else if (Math.abs(eps) >= 0.3) diag = en ? `Arched curve: ${eps > 0 ? 'positive skew (long right tail: points rise above the line on the right and fall short on the left)' : 'negative skew (long left tail)'}.` : `Curva en forma de arco: asimetría ${eps > 0 ? 'positiva (cola larga a la derecha: los puntos suben por encima de la recta a la derecha y se quedan cortos a la izquierda)' : 'negativa (cola larga a la izquierda)'}.`;
  else if (del >= 1.1) diag = (en ? "S shape: the ends deviate outward from the line (upper right and lower left). Tails are heavier than normal." : 'Forma de S: los extremos se despegan de la recta hacia fuera (arriba a la derecha y abajo a la izquierda). Colas más pesadas que la normal.');
  else if (del <= 0.9) diag = (en ? "Inverted S: the ends remain inside the line. Tails are lighter than normal (closer to uniform)." : 'Forma de S invertida: los extremos se quedan dentro de la recta. Colas más ligeras que la normal (más cerca de una uniforme).');
  else diag = rejSW || rejAD ? (en ? "By eye, points follow the line: any deviation is subtle." : 'A ojo, los puntos siguen la recta: si hay desviación, es sutil.') : (en ? "Points follow the line and fall within the band: these data give no objection to normality." : 'Los puntos siguen la recta y caen dentro de la banda: nada que objetar a la normalidad con estos datos.');
  const small = Math.abs(eps) <= 0.2 && Math.abs(del - 1) <= 0.15 && mu < 1;
  let verdict: string;
  if (!rejSW && !rejAD) verdict = n <= 30 ? (en ? "Neither test rejects, but with $n = 30$ hardly any test rejects: failure to reject does not prove normality." : 'Ningún test rechaza, pero con $n = 30$ casi ninguno rechaza nada: la ausencia de rechazo no prueba normalidad.') : (en ? "Neither test rejects at 5%." : 'Ningún test rechaza al 5 %.');
  else if (small && n >= 400) verdict = (en ? "The tests reject a deviation barely visible in the figure: with large $n$ they detect the immaterial. Look at the plot, not only the $p$-value." : 'Los tests rechazan una desviación que en la figura apenas se ve: con $n$ grande detectan lo irrelevante. Mira el gráfico, no solo el valor $p$.');
  else if (rejAD !== rejSW) verdict = en ? `${rejAD ? 'Anderson-Darling' : 'Shapiro-Wilk'} rejects and ${rejAD ? 'Shapiro-Wilk' : 'Anderson-Darling'} does not: near the threshold, tests can disagree on the same sample.` : `${rejAD ? 'Anderson-Darling' : 'Shapiro-Wilk'} rechaza y ${rejAD ? 'Shapiro-Wilk' : 'Anderson-Darling'} no: cerca del umbral, dos tests distintos pueden discrepar con la misma muestra.`;
  else verdict = (en ? "Both tests reject: deviation from normality is real. The plot shows its type." : 'Los dos tests rechazan: la desviación de la normalidad es real. El gráfico dice de qué tipo.');

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        load('pesadas');
        setNIdx(1);
        setSeed(SEED0);
      }}
      hint={en ? "Try each shape with $n = 100$, then return to “Normal” with $n = 1000$ and move $\\varepsilon$ or $\\delta$ slightly: the QQ plot still looks straight, but tests begin to reject." : "Prueba cada forma con $n = 100$, y después vuelve a «Normal» con $n = 1000$ y mueve $\\varepsilon$ o $\\delta$ muy poco: el QQ sigue pareciendo una recta, pero los tests empiezan a rechazar."}
      controls={
        <>
          <Segmented label={en ? "Population shape" : "Forma de la población"} value={preset === 'libre' ? 'normal' : preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ normal: "Normal", pesadas: "Heavy tails", ligeras: "Light tails", asim: "Skewed", bimodal: "Two populations" } as Record<PresetKey, string>)[k] : PRESETS[k].label }))} onChange={(v) => load(v as PresetKey)} />
          <Slider label={en ? "Skewness $\\varepsilon$" : "Asimetría $\\varepsilon$"} value={eps} min={-1.2} max={1.2} step={0.05} onChange={(v) => { setEps(v); setPreset('libre'); }} format={(v) => f2(v, 2)} />
          <Slider label={en ? "Tail weight $\\delta$ (1 = normal)" : "Peso de las colas $\\delta$ (1 = normal)"} value={del} min={0.55} max={1.7} step={0.05} onChange={(v) => { setDel(v); setPreset('libre'); }} format={(v) => f2(v, 2)} />
          <Slider label={en ? "Mixture separation $\\mu$" : "Separación de la mezcla $\\mu$"} value={mu} min={0} max={5} step={0.1} onChange={(v) => { setMu(v); setPreset('libre'); }} format={(v) => f2(v, 1)} />
          <Segmented label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={String(nIdx)} options={NS.map((v, i) => ({ value: String(i), label: String(v) }))} onChange={(v) => setNIdx(Number(v))} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New sample" : "Otra muestra"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Skewness | excess kurtosis (sample)" : "Asimetría | curtosis en exceso (muestrales)"} value={`${f2(sk.skew, 2)} | ${f2(sk.exKurt, 2)}`} />
          <Readout label="Shapiro-Wilk: $W$ | $p$" value={`${f2(sw.W, 4)} | ${pfmt(sw.p)}`} emphasis color={rejSW ? 'var(--viz-8)' : 'var(--viz-3)'} />
          <Readout label="Anderson-Darling: $A^{*2}$ | $p$" value={`${f2(ad.A2s, 3)} | ${pfmt(ad.p)}`} emphasis color={rejAD ? 'var(--viz-8)' : 'var(--viz-3)'} />
          <Callout tone={rejSW || rejAD ? 'warn' : 'good'}>
            <RichText text={`${diag} ${verdict}`} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.25)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Normal QQ plot (sample standardized by median and IQR)" : "Gráfico QQ normal (muestra estandarizada con mediana y IQR)"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-3, 3, 6)} yTicks={linearTicks(-yl, yl, 6)} xLabel={en ? "theoretical standard-normal quantiles" : "cuantiles teóricos de la normal estándar"} ariaLabel={en ? "Normal QQ plot of the sample with quartile line and expected variation band under normality" : "Gráfico QQ normal de la muestra con la recta por los cuartiles y la banda de variación esperada bajo normalidad"}>
              <path d={band} fill={C_BAND} fillOpacity={0.18} />
              <line x1={sxA(-3.6)} x2={sxA(3.6)} y1={syA(-3.6)} y2={syA(3.6)} stroke={C_REF} strokeWidth={1.6} strokeDasharray="5 3" />
              {Array.from({ length: n }, (_, i) => (
                <circle key={i} cx={sxA(th[i])} cy={syA(std[i])} r={rad} fill={C_PTS} fillOpacity={n > 400 ? 0.7 : 0.85} />
              ))}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "ordered sample" : 'muestra ordenada'), color: C_PTS, kind: 'dot' },
                { label: (en ? "line through quartiles" : 'recta por los cuartiles'), color: C_REF, kind: 'dash' },
                { label: (en ? "expected variation under normality (95%)" : 'variación esperada bajo normalidad (95 %)'), color: C_BAND, kind: 'area' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "The same sample in a histogram with fitted normal" : "La misma muestra en un histograma, con la normal ajustada"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(-lim, lim, 4)} yTicks={linearTicks(0, dmax, 4)} xLabel={en ? "standardized value (mean 0, standard deviation 1)" : "valor estandarizado (media 0, desviación 1)"} ariaLabel={en ? "Sample histogram with normal density of the same mean and variance" : "Histograma de la muestra con la densidad normal de igual media y varianza"}>
              {dens.map((d, b) => (
                <rect key={b} x={sxB(-lim + b * bw) + 0.6} y={syB(d)} width={Math.max(0.5, sxB(-lim + bw) - sxB(-lim) - 1.2)} height={Math.max(0, syB(0) - syB(d))} fill={C_PTS} fillOpacity={0.55} />
              ))}
              <path d={linePath(curveX, curveY, sxB, syB)} fill="none" stroke={C_REF} strokeWidth={2.2} />
              <SvgText x={sxB(2.2)} y={syB(phi(2.2)) - 16} color={C_REF} size={10.5}>
                normal
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "histogram" : 'histograma'), color: C_PTS, kind: 'area' },
                { label: (en ? "normal with the same mean and variance" : 'normal con la misma media y varianza'), color: C_REF, kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
