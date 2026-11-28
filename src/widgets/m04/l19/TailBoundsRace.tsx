import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  logTicks,
  linearTicks,
  sci,
  COL,
  klBern,
  binomLogTail,
  poisLogTail,
  erlangLogTail,
  logNormSf,
  type Tick,
} from './lib';

/*
  Interactivo 1 de m04-l19: carrera de cotas de cola.
  Pregunta: ¿cuánto valen Markov, Chebyshev y Chernoff frente a la cola exacta, y dónde falla el TCL?
  Para la ley elegida se dibujan, en escala logarítmica y en función del umbral z (en desviaciones típicas sobre la
  media), la cola exacta, Markov, Chebyshev, Chernoff y la aproximación normal. Debajo, el error de cada una como
  log10(aproximación / exacta). Con las leyes de cola ligera, Chernoff va paralela a la exacta y las cotas
  polinómicas se separan; el TCL subestima las colas lejanas de leyes asimétricas. Con Pareto no hay Chernoff.
*/

type LawKey = 'bern' | 'pois' | 'exp' | 'norm' | 'pareto';
const OPTIONS: { value: LawKey; label: string }[] = [
  { value: 'bern', label: 'Suma de Bernoulli (binomial)' },
  { value: 'pois', label: 'Suma de Poisson(1)' },
  { value: 'exp', label: 'Suma de exponenciales(1)' },
  { value: 'norm', label: 'Normal' },
  { value: 'pareto', label: 'Pareto (una sola variable)' },
];

const ZMAX = 8;
const NZ = 161;
const YMIN = -16;
const LN10 = Math.LN10;

interface Curves {
  mu: number;
  sigma: number;
  tOf: (z: number) => number;
  /** ln de cada cantidad en cada z de la rejilla (NaN si no se aplica) */
  exact: Float64Array;
  markov: Float64Array;
  cheb: Float64Array;
  chernoff: Float64Array;
  clt: Float64Array;
  markovK: Float64Array;
  zMaxExact: number;
  name: string;
}

const Z = Array.from({ length: NZ }, (_, i) => (ZMAX * i) / (NZ - 1));

function build(law: LawKey, n: number, p: number, alpha: number): Curves {
  const mk = () => new Float64Array(NZ).fill(NaN);
  const c: Curves = { mu: 0, sigma: 1, tOf: (z) => z, exact: mk(), markov: mk(), cheb: mk(), chernoff: mk(), clt: mk(), markovK: mk(), zMaxExact: ZMAX, name: '' };
  const nonneg = law !== 'norm';
  if (law === 'bern') {
    const mu = n * p;
    const sigma = Math.sqrt(n * p * (1 - p));
    c.mu = mu;
    c.sigma = sigma;
    c.name = `Bin(${n}, ${p})`;
    const tail = binomLogTail(n, p);
    Z.forEach((z, i) => {
      const t = mu + z * sigma;
      const k = Math.ceil(t - 1e-9);
      c.exact[i] = k > n ? -Infinity : tail[Math.max(0, k)];
      if (t <= n) c.chernoff[i] = -n * klBern(t / n, p);
    });
  } else if (law === 'pois') {
    const mu = n;
    const sigma = Math.sqrt(n);
    c.mu = mu;
    c.sigma = sigma;
    c.name = `Poisson(${n})`;
    const K = Math.ceil(mu + (ZMAX + 2) * sigma + 30);
    const tail = poisLogTail(mu, K);
    Z.forEach((z, i) => {
      const t = mu + z * sigma;
      const k = Math.ceil(t - 1e-9);
      c.exact[i] = tail[Math.min(K, Math.max(0, k))];
      c.chernoff[i] = z === 0 ? 0 : -mu + t * (1 + Math.log(mu) - Math.log(t));
    });
  } else if (law === 'exp') {
    const mu = n;
    const sigma = Math.sqrt(n);
    c.mu = mu;
    c.sigma = sigma;
    c.name = `Gamma(${n}, 1)`;
    Z.forEach((z, i) => {
      const t = mu + z * sigma;
      c.exact[i] = erlangLogTail(n, t);
      c.chernoff[i] = z === 0 ? 0 : -(t - n - n * Math.log(t / n));
    });
  } else if (law === 'norm') {
    c.mu = 0;
    c.sigma = 1;
    c.name = 'Normal(0, 1)';
    Z.forEach((z, i) => {
      c.exact[i] = logNormSf(z);
      c.chernoff[i] = -z * z * 0.5;
    });
  } else {
    const mu = alpha / (alpha - 1);
    const sigma = Math.sqrt(alpha / ((alpha - 1) ** 2 * (alpha - 2)));
    c.mu = mu;
    c.sigma = sigma;
    c.name = `Pareto(${alpha})`;
    Z.forEach((z, i) => {
      const t = mu + z * sigma;
      c.exact[i] = -alpha * Math.log(t);
      // mejor cota de Markov de orden k < α: E[X^k]/t^k con E[X^k] = α/(α − k)
      let best = 0;
      for (let j = 1; j < 400; j++) {
        const k = (alpha * j) / 400;
        if (k >= alpha - 1e-9) break;
        const v = Math.log(alpha / (alpha - k)) - k * Math.log(t);
        if (v < best) best = v;
      }
      c.markovK[i] = best;
    });
  }
  Z.forEach((z, i) => {
    const t = c.mu + z * c.sigma;
    if (nonneg && t > 0) c.markov[i] = Math.min(0, Math.log(c.mu) - Math.log(t));
    c.cheb[i] = z <= 1 ? 0 : -2 * Math.log(z);
    if (law !== 'pareto') c.clt[i] = logNormSf(z);
  });
  return c;
}

/** Cociente legible: sin separadores de miles (el punto es decimal) y en notación científica fuera de [0.01, 10⁴). */
const fmtRatio = (r: number) => (r >= 1e4 || r < 0.01 ? sci(r) : r >= 100 ? String(Math.round(r)) : r >= 10 ? r.toFixed(0) : r.toPrecision(2));

const l10 = (v: Float64Array) => Array.from(v, (x) => x / LN10);

export default function TailBoundsRace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Suma de Bernoulli (binomial)":"Sum of Bernoulli (binomial)","Suma de Poisson(1)":"Sum of Poisson(1)","Suma de exponenciales(1)":"Sum of exponential(1)","Pareto (una sola variable)":"Pareto (one variable)"};
  const narrow = useNarrow();
  const [law, setLaw] = useState<LawKey>('bern');
  const [n, setN] = useState(1000);
  const [p, setP] = useState(0.01);
  const [alpha, setAlpha] = useState(3);
  const [z, setZ] = useState(6);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const nEff = law === 'norm' || law === 'pareto' ? 1 : n;
  const C = useMemo(() => build(law, nEff, p, alpha), [law, nEff, p, alpha]);
  const iz = Math.round((z / ZMAX) * (NZ - 1));
  const t = C.mu + z * C.sigma;

  const ex = useMemo(() => l10(C.exact), [C]);
  const mk = useMemo(() => l10(C.markov), [C]);
  const mkK = useMemo(() => l10(C.markovK), [C]);
  const ch = useMemo(() => l10(C.cheb), [C]);
  const cr = useMemo(() => l10(C.chernoff), [C]);
  const cl = useMemo(() => l10(C.clt), [C]);
  const diff = (a: number[]) => a.map((v, i) => (Number.isFinite(ex[i]) && Number.isFinite(v) ? v - ex[i] : NaN));
  const dMk = useMemo(() => diff(law === 'pareto' ? mkK : mk), [ex, mk, mkK, law]); // eslint-disable-line react-hooks/exhaustive-deps
  const dCh = useMemo(() => diff(ch), [ex, ch]); // eslint-disable-line react-hooks/exhaustive-deps
  const dCr = useMemo(() => diff(cr), [ex, cr]); // eslint-disable-line react-hooks/exhaustive-deps
  const dCl = useMemo(() => diff(cl), [ex, cl]); // eslint-disable-line react-hooks/exhaustive-deps

  const lastFinite = (a: number[]) => {
    let k = -1;
    for (let i = 0; i < a.length; i++) if (Number.isFinite(a[i])) k = i;
    return k;
  };
  const zEnd = Z[Math.max(0, lastFinite(ex))];

  const hA = narrow ? 290 : 330;
  const mA = { l: 50, r: 12, t: 22, b: 36 };
  const sxA = scaleOf(0, ZMAX, mA.l, wA - mA.r);
  const syA = scaleOf(0, YMIN, mA.t, hA - mA.b);
  const xTicks: Tick[] = linearTicks(0, ZMAX, 4).map((tk) => ({ ...tk, label: tk.label }));
  const yTicksA: Tick[] = logTicks(YMIN, 0, 2);

  const hB = narrow ? 240 : 330;
  const mB = { l: 40, r: 12, t: 22, b: 36 };
  const sxB = scaleOf(0, ZMAX, mB.l, wB - mB.r);
  const dMax = 6;
  const syB = scaleOf(-4, dMax, hB - mB.b, mB.t);
  const yTicksB: Tick[] = [-4, -2, 0, 2, 4, 6].map((v) => ({ v, label: v === 0 ? '0' : v < 0 ? `−${-v}` : String(v) }));

  const cur = (a: Float64Array | number[]) => a[iz];
  const val = (lnv: number) => (Number.isFinite(lnv) ? sci(Math.exp(lnv)) : '');
  const exactNow = C.exact[iz];
  const ratio = (a: Float64Array) => (Number.isFinite(a[iz]) && Number.isFinite(exactNow) ? Math.exp(a[iz] - exactNow) : NaN);
  const ratioTxt = (r: number) => (Number.isFinite(r) ? `×${fmtRatio(r)}` : '');

  const rClt = ratio(C.clt);
  const cltWarn = law !== 'pareto' && Number.isFinite(rClt) && rClt < 0.2;
  const ended = exactNow === -Infinity;

  const reset = () => {
    setLaw('bern');
    setN(1000);
    setP(0.01);
    setAlpha(3);
    setZ(6);
  };

  const zLabel = `$z = (t - \\mu)/\\sigma$`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Sube $z$ para ir a las colas lejanas. Con la binomial ($n = 1000$, $p = 0.01$), la cola exacta (negro) y Chernoff (azul) bajan casi en paralelo; Chebyshev se queda atrás y la normal se despega por debajo. Cambia a Pareto y busca la curva azul.", "Increase $z$ to reach distant tails. For the binomial ($n = 1000$, $p = 0.01$), exact tail (black) and Chernoff (blue) fall almost in parallel; Chebyshev lags and the normal drops below. Switch to Pareto and look for the blue curve.")}
      controls={
        <>
          <Select label={tr("Ley", "Law")} value={law} options={OPTIONS.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={(v) => { setLaw(v); if (v === 'exp') setN((m) => Math.min(m, 400)); }} />
          {(law === 'bern' || law === 'pois' || law === 'exp') && <Slider label={tr("Sumandos $n$", "Summands $n$")} value={n} min={5} max={law === 'exp' ? 400 : 2000} step={5} onChange={(v) => setN(Math.min(v, law === 'exp' ? 400 : 2000))} format={(v) => String(v)} />}
          {law === 'bern' && <Slider label="$p$" value={p} min={0.01} max={0.5} step={0.01} onChange={setP} format={(v) => v.toFixed(2)} />}
          {law === 'pareto' && <Slider label="$\alpha$" value={alpha} min={2.2} max={6} step={0.1} onChange={setAlpha} format={(v) => v.toFixed(1)} />}
          <Slider label={zLabel} value={z} min={0} max={ZMAX} step={0.05} onChange={setZ} format={(v) => v.toFixed(2)} />
        </>
      }
      readouts={
        <>
          <Readout label={(locale === 'en' ? `Threshold $t$ (${C.name})` : `Umbral $t$ (${C.name})`)} value={Number(t.toPrecision(4)).toString()} />
          <Readout label={tr("Cola exacta $\\Pr(X \\ge t)$", "Exact tail $\\Pr(X \\ge t)$")} value={ended ? tr("0 (más allá del máximo)", "0 (beyond maximum)") : sci(Math.exp(exactNow))} emphasis />
          {Number.isFinite(C.markov[iz]) && <Readout label="Markov" value={`${val(C.markov[iz])}  ${ratioTxt(ratio(C.markov))}`} color={COL.markov} />}
          {law === 'pareto' && <Readout label={tr("Markov de orden $k$ óptimo", "Optimal order-$k$ Markov")} value={`${val(C.markovK[iz])}  ${ratioTxt(ratio(C.markovK))}`} color={COL.markov} />}
          <Readout label="Chebyshev" value={`${val(C.cheb[iz])}  ${ratioTxt(ratio(C.cheb))}`} color={COL.cheb} />
          {law !== 'pareto' && Number.isFinite(C.chernoff[iz]) && <Readout label="Chernoff" value={`${val(C.chernoff[iz])}  ${ratioTxt(ratio(C.chernoff))}`} color={COL.chernoff} emphasis />}
          {law !== 'pareto' && law !== 'norm' && Number.isFinite(C.clt[iz]) && <Readout label={tr("Aproximación normal (TCL)", "Normal approximation (CLT)")} value={`${val(C.clt[iz])}  ${ratioTxt(ratio(C.clt))}`} color={COL.clt} emphasis={cltWarn} />}
          {law === 'pareto' && (
            <Callout tone="warn">
              <RichText text={tr("No hay curva de Chernoff: $\\E[e^{\\lambda X}] = \\infty$ para todo $\\lambda > 0$, y la cota $e^{-\\lambda t}M(\\lambda)$ vale $+\\infty$.", "There is no Chernoff curve: $\\E[e^{\\lambda X}] = \\infty$ for all $\\lambda > 0$, so the bound $e^{-\\lambda t}M(\\lambda)$ is $+\\infty$.")} />
            </Callout>
          )}
          {cltWarn && (
            <Callout tone="warn">
              <RichText text={(locale === 'en' ? `The normal underestimates this tail by a factor of ${fmtRatio(1 / rClt)}.` : `La normal subestima esta cola por un factor ${fmtRatio(1 / rClt)}.`)} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `Tail $\\Pr(X \\ge t)$ versus each bound, on a logarithmic scale (${C.name})` : `Cola $\\Pr(X \\ge t)$ frente a cada cota, en escala logarítmica (${C.name})`)} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={xTicks} yTicks={yTicksA} xLabel={tr("z: umbral en desviaciones típicas sobre la media", "z: threshold in standard deviations above the mean")} ariaLabel={(locale === 'en' ? `Tails and bounds for ${C.name}` : `Colas y cotas para ${C.name}`)}>
              {law !== 'pareto' && law !== 'norm' && <path d={linePath(Z, cl, sxA, syA)} fill="none" stroke={COL.clt} strokeWidth={2} strokeLinejoin="round" />}
              <path d={linePath(Z, ch, sxA, syA)} fill="none" stroke={COL.cheb} strokeWidth={2} strokeLinejoin="round" />
              {law !== 'norm' && <path d={linePath(Z, law === 'pareto' ? mk : mk, sxA, syA)} fill="none" stroke={COL.markov} strokeWidth={2} strokeLinejoin="round" />}
              {law === 'pareto' && <path d={linePath(Z, mkK, sxA, syA)} fill="none" stroke={COL.markov} strokeWidth={2} strokeDasharray="6 4" strokeLinejoin="round" />}
              {law !== 'pareto' && <path d={linePath(Z, cr, sxA, syA)} fill="none" stroke={COL.chernoff} strokeWidth={2.6} strokeLinejoin="round" />}
              <path d={linePath(Z, ex, sxA, syA)} fill="none" stroke={COL.exact} strokeWidth={2.4} strokeLinejoin="round" />
              <line x1={sxA(z)} x2={sxA(z)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.65} />
              {[
                [ex, COL.exact],
                [ch, COL.cheb],
                ...(law !== 'norm' ? [[law === 'pareto' ? mkK : mk, COL.markov] as [number[], string]] : []),
                ...(law !== 'pareto' ? [[cr, COL.chernoff] as [number[], string], [cl, COL.clt] as [number[], string]] : []),
              ].map(([a, col], i) => {
                const v = (a as number[])[iz];
                if (!Number.isFinite(v) || v < YMIN - 0.2) return null;
                return <circle key={i} cx={sxA(z)} cy={syA(v)} r={4.2} fill={col as string} stroke="var(--viz-surface)" strokeWidth={1.5} />;
              })}
              {zEnd < ZMAX - 0.05 && (
                <SvgText x={sxA(zEnd) - 4} y={mA.t + 14} anchor="end" color="var(--ink-2)">
                  {tr("t = n: la cola exacta se anula", "t = n: exact tail becomes zero")}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("cola exacta", "exact tail"), color: COL.exact, kind: 'line' },
                { label: law === 'pareto' ? 'Markov ($k=1$)' : 'Markov', color: COL.markov, kind: 'line' },
                ...(law === 'pareto' ? [{ label: tr("Markov de orden $k$ óptimo", "Optimal order-$k$ Markov"), color: COL.markov, kind: 'dash' as const }] : []),
                { label: 'Chebyshev', color: COL.cheb, kind: 'line' },
                ...(law !== 'pareto' ? [{ label: 'Chernoff', color: COL.chernoff, kind: 'line' as const }] : []),
                ...(law !== 'pareto' && law !== 'norm' ? [{ label: tr("normal (TCL)", "normal (CLT)"), color: COL.clt, kind: 'line' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Cuánto se equivoca cada una: $\\log_{10}$(aproximación / exacta)", "Error of each: $\\log_{10}$(approximation / exact)")} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicks} yTicks={yTicksB} xLabel="z" yLabel={tr("dígitos de error (arriba: cota floja; abajo: subestima)", "error digits (above: loose bound; below: underestimate)")} ariaLabel={tr("Error logarítmico relativo de cada cota", "Relative logarithmic error of each bound")}>
              <line x1={mB.l} x2={wB - mB.r} y1={syB(0)} y2={syB(0)} stroke="var(--ink)" strokeWidth={1.5} />
              {law !== 'pareto' && law !== 'norm' && <path d={linePath(Z, dCl, sxB, syB)} fill="none" stroke={COL.clt} strokeWidth={2} strokeLinejoin="round" />}
              {law !== 'norm' && <path d={linePath(Z, dMk, sxB, syB)} fill="none" stroke={COL.markov} strokeWidth={2} strokeLinejoin="round" />}
              <path d={linePath(Z, dCh, sxB, syB)} fill="none" stroke={COL.cheb} strokeWidth={2} strokeLinejoin="round" />
              {law !== 'pareto' && <path d={linePath(Z, dCr, sxB, syB)} fill="none" stroke={COL.chernoff} strokeWidth={2.6} strokeLinejoin="round" />}
              <line x1={sxB(z)} x2={sxB(z)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.65} />
              <SvgText x={wB - mB.r - 4} y={syB(0) + 14} anchor="end" color="var(--ink)">
                {tr(" exacta ", " exact ")}</SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem', fontSize: '0.78rem', color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', lineHeight: 1.4 }}>
            <RichText text={tr("Una cota válida queda siempre por encima de 0. Chernoff crece despacio (el cociente es polinómico en $z$); Chebyshev y Markov, sin parar. La normal no es una cota: puede cruzar el 0 hacia abajo.", "A valid bound always stays above 0. Chernoff grows slowly (the ratio is polynomial in $z$); Chebyshev and Markov grow without stopping. The normal is not a bound and may cross below 0.")} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
