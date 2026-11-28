import { useEffect, useMemo, useRef, useState } from 'react';
import { rng, Widget, Slider, Segmented, Button, Readout, Legend, Callout, RichText, Toggle } from '@/widgets/kit';
import { Chart, binDensity, curvePath, densityBars, haloStyle, mpDensity, mpEdges, niceTicks, num, px, runChunked, symEig, useNarrow } from './lib';

/*
  Interactivo 4 de m02-l24: limpiar una matriz de correlación.
  Pregunta: si el ruido de una correlación muestral tiene la forma de Marchenko-Pastur, ¿qué ganamos al recortar
  los autovalores que caen dentro del bulto? Rentabilidades sintéticas con tres sectores y un factor de mercado
  (la correlación verdadera C es conocida), T observaciones de p activos. Se construye la cartera de mínima
  varianza con la correlación cruda y con la limpia, y se mide su riesgo realizado con la C verdadera, sin ruido
  de test. El barrido de T/p muestra cómo el riesgo de la cartera cruda se dispara cuando p/T se acerca a 1.
*/

const K = 3; // sectores
const M_SHARE = 0.12; // varianza común de mercado (por unidad de intensidad)
const S_SHARE = 0.18; // varianza común de sector
const ACCENT = 'var(--viz-2)';
const COL_RAW = 'var(--viz-8)';
const COL_CLEAN = 'var(--viz-3)';

type Method = 'raw' | 'mp' | 'manual';

/* ------------------------------ numérica ------------------------------ */

function trueCorrelation(p: number, strength: number): Float64Array {
  const m = M_SHARE * strength;
  const c = S_SHARE * strength;
  const C = new Float64Array(p * p);
  for (let i = 0; i < p; i++)
    for (let j = 0; j < p; j++) C[i * p + j] = i === j ? 1 : m + (Math.floor((K * i) / p) === Math.floor((K * j) / p) ? c : 0);
  return C;
}

function cholesky(A: Float64Array, p: number): Float64Array | null {
  const L = new Float64Array(p * p);
  for (let i = 0; i < p; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * p + j];
      for (let k = 0; k < j; k++) s -= L[i * p + k] * L[j * p + k];
      if (i === j) {
        if (s <= 1e-12) return null;
        L[i * p + i] = Math.sqrt(s);
      } else L[i * p + j] = s / L[j * p + j];
    }
  }
  return L;
}

function solveChol(L: Float64Array, p: number, b: Float64Array): Float64Array {
  const y = new Float64Array(p);
  for (let i = 0; i < p; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i * p + k] * y[k];
    y[i] = s / L[i * p + i];
  }
  const x = new Float64Array(p);
  for (let i = p - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < p; k++) s -= L[k * p + i] * x[k];
    x[i] = s / L[i * p + i];
  }
  return x;
}

/** Cartera de mínima varianza w = A⁻¹1 / (1ᵀA⁻¹1). */
function minVarWeights(A: Float64Array, p: number): Float64Array | null {
  const L = cholesky(A, p);
  if (!L) return null;
  const y = solveChol(L, p, new Float64Array(p).fill(1));
  const s = y.reduce((a, b) => a + b, 0);
  return y.map((v) => v / s) as Float64Array;
}

function quad(w: Float64Array, A: Float64Array, p: number): number {
  let s = 0;
  for (let i = 0; i < p; i++) {
    let t = 0;
    for (let j = 0; j < p; j++) t += A[i * p + j] * w[j];
    s += w[i] * t;
  }
  return s;
}

/** Correlación muestral de T observaciones de p activos con correlación verdadera de factor cholesky L. */
function sampleCorrelation(L: Float64Array, p: number, T: number, seed: number): Float64Array {
  const r = rng(seed);
  const R = new Float64Array(T * p);
  const z = new Float64Array(p);
  for (let t = 0; t < T; t++) {
    for (let i = 0; i < p; i++) z[i] = r.normal();
    for (let i = 0; i < p; i++) {
      let s = 0;
      for (let k = 0; k <= i; k++) s += L[i * p + k] * z[k];
      R[t * p + i] = s;
    }
  }
  const mean = new Float64Array(p);
  for (let t = 0; t < T; t++) for (let i = 0; i < p; i++) mean[i] += R[t * p + i] / T;
  for (let t = 0; t < T; t++) for (let i = 0; i < p; i++) R[t * p + i] -= mean[i];
  const S = new Float64Array(p * p);
  for (let t = 0; t < T; t++) {
    const o = t * p;
    for (let i = 0; i < p; i++) {
      const ri = R[o + i];
      for (let j = 0; j <= i; j++) S[i * p + j] += ri * R[o + j];
    }
  }
  const sd = new Float64Array(p);
  for (let i = 0; i < p; i++) sd[i] = Math.sqrt(S[i * p + i] / (T - 1));
  const E = new Float64Array(p * p);
  for (let i = 0; i < p; i++)
    for (let j = 0; j <= i; j++) {
      const v = S[i * p + j] / (T - 1) / (sd[i] * sd[j]);
      E[i * p + j] = v;
      E[j * p + i] = v;
    }
  return E;
}

interface Spectral {
  vals: Float64Array; // ascendentes
  V: Float64Array;
}

const spectral = (E: Float64Array, p: number): Spectral => {
  const e = symEig(E, p, true);
  return { vals: e.values, V: e.V! };
};

/** Recorte: los autovalores por debajo del umbral se sustituyen por su media (conserva la traza). */
function clipSpectrum(vals: Float64Array, keepFrom: number): Float64Array {
  const p = vals.length;
  const out = Float64Array.from(vals);
  let s = 0;
  for (let i = 0; i < keepFrom; i++) s += vals[i];
  const avg = keepFrom > 0 ? s / keepFrom : 0;
  for (let i = 0; i < keepFrom; i++) out[i] = avg;
  return out;
}

/** Ajuste de Laloux et al.: σ² del ruido tal que los autovalores no conservados promedian σ² (la traza es p). */
function fitNoise(vals: Float64Array, q: number): { sigma2: number; keepFrom: number } {
  const p = vals.length;
  let sigma2 = 1;
  let keepFrom = 0;
  for (let it = 0; it < 30; it++) {
    const edge = sigma2 * (1 + Math.sqrt(q)) ** 2;
    keepFrom = 0;
    while (keepFrom < p && vals[keepFrom] <= edge) keepFrom++;
    let kept = 0;
    for (let i = keepFrom; i < p; i++) kept += vals[i];
    const next = keepFrom > 0 ? (p - kept) / keepFrom : sigma2;
    if (Math.abs(next - sigma2) < 1e-9) {
      sigma2 = next;
      break;
    }
    sigma2 = Math.max(next, 1e-3);
  }
  return { sigma2, keepFrom };
}

function rebuild(S: Spectral, newVals: Float64Array, p: number): Float64Array {
  const A = new Float64Array(p * p);
  for (let i = 0; i < p; i++)
    for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let k = 0; k < p; k++) s += S.V[i * p + k] * newVals[k] * S.V[j * p + k];
      A[i * p + j] = s;
      A[j * p + i] = s;
    }
  // vuelve a poner la diagonal en 1
  const d = new Float64Array(p);
  for (let i = 0; i < p; i++) d[i] = Math.sqrt(A[i * p + i]);
  for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) A[i * p + j] /= d[i] * d[j];
  return A;
}

interface Risks {
  promised: number;
  rawReal: number;
  cleanReal: number;
  oracle: number;
}

function risks(C: Float64Array, Lc: Float64Array, E: Float64Array, spec: Spectral, p: number, q: number, method: Method, threshold: number): Risks & { keepFrom: number; sigma2: number; cleaned: Float64Array } {
  const ones = new Float64Array(p).fill(1);
  const yOr = solveChol(Lc, p, ones);
  const oracle = 1 / Math.sqrt(yOr.reduce((a, b) => a + b, 0));
  const wRaw = minVarWeights(E, p);
  const rawReal = wRaw ? Math.sqrt(quad(wRaw, C, p)) : NaN;
  const promised = wRaw ? Math.sqrt(quad(wRaw, E, p)) : NaN;
  let keepFrom = 0;
  let sigma2 = 1;
  if (method === 'mp') ({ keepFrom, sigma2 } = fitNoise(spec.vals, q));
  else if (method === 'manual') {
    while (keepFrom < p && spec.vals[keepFrom] <= threshold) keepFrom++;
    sigma2 = keepFrom > 0 ? spec.vals.slice(0, keepFrom).reduce((a, b) => a + b, 0) / keepFrom : 1;
  }
  const cleanedVals = method === 'raw' ? spec.vals : clipSpectrum(spec.vals, keepFrom);
  const Ac = method === 'raw' ? E : rebuild(spec, cleanedVals, p);
  const wC = minVarWeights(Ac, p);
  const cleanReal = wC ? Math.sqrt(quad(wC, C, p)) : NaN;
  return { promised, rawReal, cleanReal, oracle, keepFrom, sigma2, cleaned: cleanedVals };
}

/* -------------------------------- widget -------------------------------- */

interface SweepPt {
  q: number;
  raw: number;
  clean: number;
}
const QS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const SWEEP_REPS = 4;

export default function CorrelationCleaning({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState(80);
  const [q, setQ] = useState(0.5);
  const [strength, setStrength] = useState(1);
  const [method, setMethod] = useState<Method>('mp');
  const [threshold, setThreshold] = useState(2.2);
  const [showTrue, setShowTrue] = useState(true);
  const [seed, setSeed] = useState(5);
  const [sweep, setSweep] = useState<SweepPt[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  const narrow = useNarrow();

  const T = Math.max(p + 5, Math.round(p / q));
  const qq = p / T;

  // verdad y muestra (no dependen del método de limpieza)
  const base = useMemo(() => {
    const C = trueCorrelation(p, strength);
    const Lc = cholesky(C, p)!;
    const E = sampleCorrelation(Lc, p, T, seed);
    const spec = spectral(E, p);
    const trueVals = symEig(C, p).values;
    return { C, Lc, E, spec, trueVals };
  }, [p, T, strength, seed]);

  const res = useMemo(() => risks(base.C, base.Lc, base.E, base.spec, p, qq, method, threshold), [base, p, qq, method, threshold]);

  useEffect(() => {
    cancel.current?.();
    cancel.current = null;
    setSweep([]);
    setProgress(null);
  }, [p, strength, seed, method, threshold]);
  useEffect(() => () => cancel.current?.(), []);

  const runSweep = () => {
    cancel.current?.();
    setSweep([]);
    setProgress(0);
    const acc: SweepPt[] = [];
    cancel.current = runChunked(
      QS.length,
      (i) => {
        const Tq = Math.max(p + 5, Math.round(p / QS[i]));
        let raw = 0;
        let clean = 0;
        for (let k = 0; k < SWEEP_REPS; k++) {
          const E = sampleCorrelation(base.Lc, p, Tq, seed * 1000 + i * 17 + k);
          const spec = spectral(E, p);
          const r = risks(base.C, base.Lc, E, spec, p, p / Tq, method === 'raw' ? 'mp' : method, threshold);
          raw += r.rawReal / r.oracle / SWEEP_REPS;
          clean += r.cleanReal / r.oracle / SWEEP_REPS;
        }
        acc.push({ q: QS[i], raw, clean });
        setSweep([...acc]);
        setProgress((i + 1) / QS.length);
      },
      () => setProgress(null),
    );
  };

  const reset = () => {
    cancel.current?.();
    setP(80);
    setQ(0.5);
    setStrength(1);
    setMethod('mp');
    setThreshold(2.2);
    setShowTrue(true);
    setSeed(5);
    setSweep([]);
    setProgress(null);
  };

  // --- gráfico del espectro con eje partido ---
  const vals = base.spec.vals;
  const lmax = vals[p - 1];
  const edgeFit = res.sigma2 * (1 + Math.sqrt(qq)) ** 2;
  const edgeShown = method === 'manual' ? threshold : method === 'mp' ? edgeFit : (1 + Math.sqrt(qq)) ** 2;
  const B = Math.max(3.2, (1 + Math.sqrt(qq)) ** 2 * 1.25, edgeShown * 1.2);
  const upper = Math.max(B + 1, lmax * 1.05, base.trueVals[p - 1] * 1.05);
  const frac = 0.8;
  const xScale = (x0: number, x1: number) => (v: number) => (v <= B ? x0 + (v / B) * frac * (x1 - x0) : x0 + frac * (x1 - x0) + 14 + ((v - B) / (upper - B)) * ((1 - frac) * (x1 - x0) - 14));
  const nb = Math.max(14, Math.min(36, Math.round(2 * Math.sqrt(p))));
  const bulkVals = Array.from(vals).filter((v) => v < B);
  const hist = binDensity(bulkVals, 0, B, nb, p);
  const barMax = Math.max(...hist.dens);
  const mpPeak = (() => {
    const sg = method === 'mp' ? res.sigma2 : 1;
    const [a, b] = mpEdges(qq, sg);
    let m = 0;
    for (let i = 1; i < 160; i++) m = Math.max(m, mpDensity(a + ((b - a) * i) / 160, qq, sg));
    return m;
  })();
  const ymax = Math.max(barMax, Math.min(mpPeak, barMax * 1.5), 0.5) * 1.12;
  const bigVals = (arr: ArrayLike<number>) => Array.from(arr).filter((v) => v >= B);
  const tickVals = [...niceTicks(0, B, 4).filter((t) => t <= B * 0.97), ...[Math.round(lmax)].filter((v) => v > B + 1)];

  const kept = p - res.keepFrom;
  const trueFactors = strength > 0 ? K : 0; // el mercado y K − 1 contrastes de sector: tres autovalores grandes (ninguno si la intensidad es 0)
  const ratioRaw = res.rawReal / res.oracle;
  const ratioClean = res.cleanReal / res.oracle;

  const bars = [
    { label: (en ? 'Optimal (knowing $\\mat{C}$)' : 'Óptimo (conociendo $\\mat{C}$)'), v: res.oracle, color: 'var(--ink-3)' },
    { label: (en ? 'With cleaned matrix' : 'Con la matriz limpia'), v: res.cleanReal, color: COL_CLEAN },
    { label: (en ? 'With raw matrix' : 'Con la matriz cruda'), v: res.rawReal, color: COL_RAW },
    { label: (en ? 'Raw matrix promise (in sample)' : 'Lo que promete la cruda (en muestra)'), v: res.promised, color: 'var(--viz-5)' },
  ];
  const barMaxV = Math.max(...bars.map((b) => b.v), 1e-9) * 1.08;

  const status = (() => {
    if (method === 'raw') return { tone: 'warn' as const, text: (en ? 'With the raw matrix, the **in-sample** optimum (magenta bar) is much better than realized risk: optimization has exploited noise.' : 'Con la matriz cruda, el óptimo **en muestra** (la barra magenta) es mucho mejor que el realizado: la optimización ha explotado el ruido.') };
    if (kept < trueFactors) return { tone: 'warn' as const, text: en ? `Only ${kept} eigenvalues are retained and there are ${trueFactors} real structures: **signal was clipped** (or was too weak to leave the bulk).` : `Solo se conservan ${kept} autovalores y hay ${trueFactors} estructuras reales: se ha **recortado señal** (o era tan débil que no sale del bulto).` };
    if (kept > trueFactors + 1) return { tone: 'warn' as const, text: en ? `Retained ${kept} eigenvalues but there are only ${trueFactors} real structures: **noise was retained**.` : `Se conservan ${kept} autovalores pero solo hay ${trueFactors} estructuras reales: se ha **conservado ruido**.` };
    return null;
  })();

  const lineOf = (pts: [number, number][], s: { sx: (v: number) => number; sy: (v: number) => number }) => pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${px(s.sx(pt[0]))},${px(s.sy(pt[1]))}`).join('');
  const sweepTop = Math.max(2.2, ...sweep.map((s) => s.raw)) * 1.06;

  return (
    <Widget
      onReset={reset}
      hint={en ? "Compare the realized risk of the minimum-variance portfolio with the raw and cleaned matrices. Move $p/T$ toward 1 and press “Sweep $T$”: raw risk shoots up while cleaned risk holds." : "Compara el riesgo realizado de la cartera de mínima varianza con la matriz cruda y con la limpia. Acerca $p/T$ a 1 y pulsa «Barrer $T$»: el riesgo de la cruda se dispara y el de la limpia aguanta."}
      controls={
        <>
          <Segmented<Method>
            label={en ? "Matrix used" : "Matriz usada"}
            value={method}
            options={[
              { value: 'raw', label: (en ? 'Raw' : 'Cruda') },
              { value: 'mp', label: (en ? 'MP clipping' : 'Recorte MP') },
              { value: 'manual', label: (en ? 'Manual threshold' : 'Umbral manual') },
            ]}
            onChange={(m) => {
              setMethod(m);
              if (m === 'manual') setThreshold(Number(edgeFit.toFixed(2)));
            }}
          />
          {method === 'manual' && <Slider label={en ? "Clipping threshold $\\lambda_c$" : "Umbral de recorte $\\lambda_c$"} value={threshold} min={0.8} max={Math.max(6, B)} step={0.05} onChange={setThreshold} format={(v) => num(v, 2)} color={ACCENT} />}
          <Slider label={en ? "Assets $p$" : "Activos $p$"} value={p} min={40} max={120} step={5} onChange={setP} format={(v) => String(v)} color="var(--viz-3)" />
          <Slider label={en ? "Ratio $p/T$" : "Razón $p/T$"} value={q} min={0.1} max={0.9} step={0.05} onChange={setQ} format={(v) => num(v, 2)} color="var(--viz-1)" />
          <Slider label={en ? "Factor strength" : "Intensidad de los factores"} value={strength} min={0} max={2} step={0.1} onChange={setStrength} format={(v) => num(v, 1)} color="var(--viz-7)" />
          <Toggle label={en ? "Show true eigenvalues" : "Mostrar los autovalores verdaderos"} checked={showTrue} onChange={setShowTrue} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={runSweep} disabled={progress !== null}>
              {progress !== null ? `${en ? "Sweeping" : "Barriendo"} ${Math.round(progress * 100)} %` : (en ? 'Sweep T' : 'Barrer T')}
            </Button>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another sample" : "Otra muestra"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Assets and observations" : "Activos y observaciones"} value={`${p} ${en ? "and" : "y"} ${T}`} />
          <Readout label="$q = p/T$" value={num(qq, 3)} />
          <Readout label={en ? "Retained eigenvalues" : "Autovalores conservados"} value={method === 'raw' ? `${p} (${en ? "all" : "todos"})` : String(kept)} emphasis />
          <Readout label={en ? "$\\sigma^2$ of noise (fitted)" : "$\\sigma^2$ del ruido (ajustado)"} value={method === 'mp' ? num(res.sigma2, 3) : (en ? 'n/a' : 'n/d')} />
          <Readout label={en ? "Edge $\\sigma^2(1+\\sqrt q)^2$" : "Borde $\\sigma^2(1+\\sqrt q)^2$"} value={method === 'mp' ? num(edgeFit, 3) : num((1 + Math.sqrt(qq)) ** 2, 3)} />
          <Readout label={en ? "Realized / optimal risk, raw" : "Riesgo realizado / óptimo, cruda"} value={num(ratioRaw, 2)} color={COL_RAW} />
          <Readout label={en ? "Realized / optimal risk, cleaned" : "Riesgo realizado / óptimo, limpia"} value={method === 'raw' ? (en ? 'n/a' : 'n/d') : num(ratioClean, 2)} color={COL_CLEAN} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={en ? "Sample correlation spectrum (broken axis: market and sectors are on the right)" : "Espectro de la correlación muestral (eje partido: el mercado y los sectores quedan a la derecha)"} />
      </div>
      <Chart
        height={narrow ? 230 : 250}
        x={[0, upper]}
        y={[0, ymax]}
        xScale={xScale}
        xTicks={tickVals}
        xLabel={en ? "eigenvalue" : "autovalor"}
        yLabel={en ? "density" : "densidad"}
        ariaLabel={en ? "Histogram of sample correlation eigenvalues with the Marchenko–Pastur edge, retained and true eigenvalues" : "Histograma de los autovalores de la correlación muestral con el borde de Marchenko-Pastur, los autovalores conservados y los verdaderos"}
      >
        {(s) => {
          const [mlo, mhi] = mpEdges(qq, method === 'mp' ? res.sigma2 : 1);
          const edgeX = s.sx(Math.min(edgeShown, B));
          const bx = s.sx(B) + 7;
          return (
            <g>
              {method !== 'raw' && <rect x={px(s.x0)} y={px(s.y1)} width={px(Math.max(0, edgeX - s.x0))} height={px(s.y0 - s.y1)} fill="var(--ink-3)" opacity={0.16} />}
              {densityBars(s, hist)}
              <path d={curvePath(s, (x) => Math.min(mpDensity(x, qq, method === 'mp' ? res.sigma2 : 1), ymax), mlo, Math.min(mhi, B), 300)} fill="none" stroke="var(--ink)" strokeWidth={2.25} />
              <line x1={px(edgeX)} x2={px(edgeX)} y1={px(s.y1)} y2={px(s.y0)} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
              <text x={px(edgeX - 4)} y={px(s.y1 + 12)} textAnchor="end" style={haloStyle}>
                {method === 'manual' ? `λc = ${num(threshold, 2)}` : `λ₊ = ${num(edgeShown, 2)}`}
              </text>
              {/* marca de eje partido */}
              <g stroke="var(--viz-axis)" strokeWidth={1.5}>
                <line x1={px(bx - 12)} x2={px(bx - 5)} y1={px(s.y0 + 5)} y2={px(s.y0 - 5)} />
                <line x1={px(bx - 7)} x2={px(bx)} y1={px(s.y0 + 5)} y2={px(s.y0 - 5)} />
              </g>
              {/* autovalores de la muestra por encima del corte */}
              {bigVals(vals).map((v, i) => {
                const k = v > edgeShown;
                return <line key={`b${i}`} x1={px(s.sx(v))} x2={px(s.sx(v))} y1={px(s.y0)} y2={px(s.y0 - 46)} stroke={k && method !== 'raw' ? ACCENT : 'var(--viz-1)'} strokeWidth={3.5} strokeLinecap="round" />;
              })}
              {/* autovalores de la muestra por encima del umbral pero dentro del tramo lineal */}
              {Array.from(vals)
                .filter((v) => v < B && v > edgeShown && method !== 'raw')
                .map((v, i) => (
                  <line key={`m${i}`} x1={px(s.sx(v))} x2={px(s.sx(v))} y1={px(s.y0)} y2={px(s.y0 - 46)} stroke={ACCENT} strokeWidth={3.5} strokeLinecap="round" />
                ))}
              {/* verdaderos */}
              {showTrue &&
                Array.from(base.trueVals)
                  .slice(-K)
                  .filter((v) => v > 1.5)
                  .map((v, i) => <path key={`t${i}`} d={`M${px(s.sx(v))},${px(s.y0 - 52)}l-5.5,-9.5h11z`} fill="var(--ink)" />)}
            </g>
          );
        }}
      </Chart>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: (en ? 'sample correlation eigenvalues' : 'autovalores de la correlación muestral'), color: 'var(--viz-1)', kind: 'area' },
            { label: method === 'mp' ? (en ? 'MP density with fitted $\\sigma^2$' : 'densidad de MP con el $\\sigma^2$ ajustado') : (en ? 'MP density with $\\sigma^2 = 1$' : 'densidad de MP con $\\sigma^2 = 1$'), color: 'var(--ink)', kind: 'line' },
            ...(method !== 'raw' ? [{ label: (en ? 'retained eigenvalues' : 'autovalores conservados'), color: ACCENT, kind: 'line' as const }] : []),
            ...(method !== 'raw' ? [{ label: (en ? 'clipped region (replaced by its mean)' : 'zona recortada (se sustituye por su media)'), color: 'var(--ink-3)', kind: 'area' as const }] : []),
            ...(showTrue ? [{ label: (en ? 'true eigenvalues of $\\mat{C}$ (large ones)' : 'autovalores verdaderos de $\\mat{C}$ (los grandes)'), color: 'var(--ink)', kind: 'dot' as const }] : []),
          ]}
        />
      </div>

      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.9rem 0 0.35rem 0.25rem' }}>
        <RichText text={en ? "Minimum-variance portfolio risk (volatility in units of one asset; lower is better)" : "Riesgo de la cartera de mínima varianza (volatilidad en unidades de la de un activo; menos es mejor)"} />
      </div>
      <div style={{ display: 'grid', gap: '0.4rem' }}>
        {bars.map((b) => (
          <div key={b.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 11rem) minmax(0, 1fr) 3.4rem', gap: '0.6rem', alignItems: 'center' }}>
            <div style={{ font: '500 0.8rem/1.25 var(--font-sans)', color: 'var(--ink-2)' }}>
              <RichText text={b.label} />
            </div>
            <div style={{ height: 16, background: 'var(--viz-grid)', borderRadius: 4, overflow: 'hidden', opacity: 1 }}>
              <div style={{ width: `${Math.min(100, (b.v / barMaxV) * 100).toFixed(1)}%`, height: '100%', background: b.color, borderRadius: 4 }} />
            </div>
            <div style={{ font: '600 0.82rem var(--font-sans)', fontVariantNumeric: 'tabular-nums', color: 'var(--ink)', textAlign: 'right' }}>{Number.isFinite(b.v) ? num(b.v, 3) : (en ? 'n/a' : 'n/d')}</div>
          </div>
        ))}
      </div>

      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.9rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? "Realized risk relative to optimal versus $q = p/T$ (mean of several samples)" : "Riesgo realizado relativo al óptimo según $q = p/T$ (media de varias muestras)"} />
      </div>
      <Chart
        height={narrow ? 210 : 230}
        x={[0, 1]}
        y={[1, sweepTop]}
        xTicks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
        yTicks={niceTicks(1, sweepTop, 4)}
        xLabel={en ? "q = p / T (further right, fewer data per asset)" : "q = p / T (más a la derecha, menos datos por activo)"}
        yLabel={en ? "realized / optimal" : "realizado / óptimo"}
        ariaLabel={en ? "Realized portfolio risk relative to optimal with raw and cleaned matrices versus p over T" : "Riesgo realizado relativo al óptimo de la cartera con la matriz cruda y con la limpia, frente a la razón p sobre T"}
      >
        {(s) => (
          <g>
            <line x1={px(s.x0)} x2={px(s.x1)} y1={px(s.sy(1))} y2={px(s.sy(1))} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
            <path d={curvePath(s, (x) => 1 / Math.sqrt(1 - x), 0, Math.min(0.93, 1 - 1 / (sweepTop * sweepTop)), 120)} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="1.5 4" strokeLinecap="round" />
            {sweep.length > 1 && <path d={lineOf(sweep.map((v) => [v.q, v.raw]), s)} fill="none" stroke={COL_RAW} strokeWidth={2} />}
            {sweep.length > 1 && <path d={lineOf(sweep.map((v) => [v.q, v.clean]), s)} fill="none" stroke={COL_CLEAN} strokeWidth={2} />}
            {sweep.map((v, i) => (
              <g key={i}>
                <circle cx={px(s.sx(v.q))} cy={px(s.sy(v.raw))} r={3.6} fill={COL_RAW} stroke="var(--viz-surface)" strokeWidth={1.25} />
                <circle cx={px(s.sx(v.q))} cy={px(s.sy(v.clean))} r={3.6} fill={COL_CLEAN} stroke="var(--viz-surface)" strokeWidth={1.25} />
              </g>
            ))}
            <circle cx={px(s.sx(qq))} cy={px(s.sy(Math.min(ratioRaw, sweepTop)))} r={6} fill="none" stroke={COL_RAW} strokeWidth={2.5} />
            {method !== 'raw' && <circle cx={px(s.sx(qq))} cy={px(s.sy(Math.min(ratioClean, sweepTop)))} r={6} fill="none" stroke={COL_CLEAN} strokeWidth={2.5} />}
          </g>
        )}
      </Chart>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? 'raw matrix' : 'matriz cruda'), color: COL_RAW, kind: 'line' },
            { label: method === 'manual' ? (en ? 'cleaned matrix (manual threshold)' : 'matriz limpia (umbral manual)') : (en ? 'cleaned matrix (MP clipping)' : 'matriz limpia (recorte MP)'), color: COL_CLEAN, kind: 'line' },
            { label: (en ? 'optimal (1)' : 'óptimo (1)'), color: 'var(--ink-3)', kind: 'dash' },
            { label: (en ? 'reference $1/\\sqrt{1-q}$ (limit if $\\mat{C}=\\mat{I}$)' : 'referencia $1/\\sqrt{1-q}$ (límite si $\\mat{C}=\\mat{I}$)'), color: 'var(--ink-3)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
