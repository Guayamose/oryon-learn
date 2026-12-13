import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  pct,
  rng,
  intFmt,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  histBars,
  binCounts,
  linearTicks,
  logTicks,
  lnGamma,
  quantileSorted,
  jlK,
  jlKSklearn,
  jlEps,
  jlEpsSklearn,
} from './lib';

/*
  Interactivo 3 de m04-l22: proyecciones aleatorias con garantía.
  Pregunta: ¿cuántas filas k necesita una proyección aleatoria f(x) = Rx/√k para conservar todas las distancias de n
  puntos con distorsión ε, y de qué depende? Se generan 1024 filas de R una a una (gaussiana, signos ±1, Achlioptas
  con 2/3 de ceros o muy dispersa con densidad 1/√d) y se acumulan las distancias proyectadas de los n(n − 1)/2 pares,
  guardando la distorsión ρ = ‖f(xᵢ) − f(xⱼ)‖² / ‖xᵢ − xⱼ‖² − 1 en 17 valores de k. Izquierda: histograma de ρ en el k
  elegido con la ley exacta χ²_k/k − 1 de la proyección gaussiana. Derecha (log-log): la distorsión máxima observada
  frente a k, con la ε que garantiza el teorema (δ = 0.05) y la de la fórmula de sklearn.
*/

type Kind = 'gauss' | 'signs' | 'sparse' | 'vsparse';
type PSet = 'cloud' | 'basis' | 'clusters';
const K_LIST = [4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384, 512, 768, 1024];
const K_MAX = 1024;
const START_K = K_LIST.indexOf(128);
const DELTA = 0.05;

interface Result {
  key: string;
  ratios: Float32Array[]; // por punto de control
  maxAbs: number[];
  medAbs: number[];
}

function simulate(kind: Kind, pset: PSet, n: number, d: number, seed: number): Result {
  const key = `${kind}-${pset}-${n}-${d}-${seed}`;
  const r = rng(7919 * seed + 31 * n + d);
  // puntos
  let X: Float64Array | null = null;
  if (pset !== 'basis') {
    X = new Float64Array(n * d);
    if (pset === 'cloud') for (let i = 0; i < n * d; i++) X[i] = r.normal();
    else {
      const C = new Float64Array(5 * d);
      for (let i = 0; i < 5 * d; i++) C[i] = r.normal();
      for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) X[i * d + j] = C[(i % 5) * d + j] + 0.05 * r.normal();
    }
  }
  const P = (n * (n - 1)) / 2;
  const D0 = new Float64Array(P);
  {
    let q = 0;
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        if (!X) D0[q++] = 2;
        else {
          let s = 0;
          for (let j = 0; j < d; j++) {
            const t = X[a * d + j] - X[b * d + j];
            s += t * t;
          }
          D0[q++] = s;
        }
      }
  }
  const S = new Float64Array(P);
  const p = new Float64Array(n);
  const g = new Float64Array(d);
  const nz = new Int32Array(d);
  const sq3 = Math.sqrt(3);
  const s = Math.sqrt(d);
  const sqs = Math.sqrt(s);
  const ratios: Float32Array[] = [];
  const maxAbs: number[] = [];
  const medAbs: number[] = [];
  let ci = 0;
  for (let row = 1; row <= K_MAX; row++) {
    // una fila de R
    let m = 0;
    if (kind === 'gauss') for (let j = 0; j < d; j++) g[j] = r.normal();
    else if (kind === 'signs') for (let j = 0; j < d; j++) g[j] = r.uniform() < 0.5 ? -1 : 1;
    else {
      const dens = kind === 'sparse' ? 1 / 3 : 1 / s;
      const amp = kind === 'sparse' ? sq3 : sqs;
      for (let j = 0; j < d; j++) {
        const u = r.uniform();
        if (u < dens) {
          g[j] = u < dens / 2 ? -amp : amp;
          nz[m++] = j;
        } else g[j] = 0;
      }
    }
    // proyección de los n puntos sobre esa fila
    const dense = kind === 'gauss' || kind === 'signs';
    for (let i = 0; i < n; i++) {
      if (!X) p[i] = g[i];
      else if (dense) {
        let acc = 0;
        const o = i * d;
        for (let j = 0; j < d; j++) acc += X[o + j] * g[j];
        p[i] = acc;
      } else {
        let acc = 0;
        const o = i * d;
        for (let q = 0; q < m; q++) acc += X[o + nz[q]] * g[nz[q]];
        p[i] = acc;
      }
    }
    let q = 0;
    for (let a = 0; a < n; a++) {
      const pa = p[a];
      for (let b = a + 1; b < n; b++) {
        const t = pa - p[b];
        S[q++] += t * t;
      }
    }
    if (row === K_LIST[ci]) {
      const rat = new Float32Array(P);
      const abs = new Float64Array(P);
      let mx = 0;
      for (let i = 0; i < P; i++) {
        const v = S[i] / (row * D0[i]) - 1;
        rat[i] = v;
        abs[i] = Math.abs(v);
        if (abs[i] > mx) mx = abs[i];
      }
      abs.sort();
      ratios.push(rat);
      maxAbs.push(mx);
      medAbs.push(quantileSorted(abs, 0.5));
      ci++;
    }
  }
  return { key, ratios, maxAbs, medAbs };
}

/** Densidad de χ²_k/k − 1 en ρ (ley exacta de la distorsión de un par con proyección gaussiana). */
const chi2RatioPdf = (rho: number, k: number) => {
  const x = k * (1 + rho);
  if (x <= 0) return 0;
  return k * Math.exp((k / 2 - 1) * Math.log(x) - x / 2 - (k / 2) * Math.LN2 - lnGamma(k / 2));
};

export default function JLPlayground({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [kind, setKind] = useState<Kind>('gauss');
  const [pset, setPset] = useState<PSet>('cloud');
  const [n, setN] = useState(50);
  const [d, setD] = useState(2000);
  const [ki, setKi] = useState(START_K);
  const [eps, setEps] = useState(0.2);
  const [seed, setSeed] = useState(1);
  const [res, setRes] = useState<Result | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 220);
  const key = `${kind}-${pset}-${n}-${d}-${seed}`;
  const k = K_LIST[ki];

  // la simulación (hasta 3·10⁸ multiplicaciones) se hace en el cliente, fuera del renderizado
  useEffect(() => {
    if (res?.key === key) return;
    const id = window.setTimeout(() => setRes(simulate(kind, pset, n, d, seed)), 30);
    return () => window.clearTimeout(id);
  }, [key, res, kind, pset, n, d, seed]);
  const data = res?.key === key ? res : null;

  const P = (n * (n - 1)) / 2;
  const cur = data ? data.ratios[ki] : null;
  const mx = data ? data.maxAbs[ki] : NaN;
  const inside = useMemo(() => {
    if (!cur) return NaN;
    let c = 0;
    for (const v of cur) if (Math.abs(v) <= eps) c++;
    return c / cur.length;
  }, [cur, eps]);
  const kEmp = data ? K_LIST.find((_, i) => data.maxAbs[i] <= eps) : undefined;
  const kThm = Math.ceil(jlK(n, eps, DELTA));
  const kSk = Math.ceil(jlKSklearn(n, eps));

  /* ---------- panel A: histograma de la distorsión ---------- */
  const R = Math.min(3, Math.max(0.12, Number.isFinite(mx) ? mx * 1.15 : 0.5, eps * 1.25));
  const lo = Math.max(-1, -R);
  const hi = R;
  const BINS = 56;
  const counts = useMemo(() => (cur ? binCounts(cur, lo, hi, BINS) : new Float64Array(BINS)), [cur, lo, hi]);
  const rGrid = useMemo(() => Array.from({ length: 401 }, (_, i) => lo + ((hi - lo) * i) / 400), [lo, hi]);
  const ref = useMemo(() => rGrid.map((x) => chi2RatioPdf(x, k)), [rGrid, k]);
  let histMax = 0;
  const bw = (hi - lo) / BINS;
  for (const c of counts) histMax = Math.max(histMax, c / (P * bw));
  const yTop = Math.max(histMax, Math.max(...ref)) * 1.12 || 1;
  const hA = narrow ? 240 : 290;
  const mA = { l: 40, r: 12, t: 16, b: 36 };
  const sxA = scaleOf(lo, hi, mA.l, wA - mA.r);
  const syA = scaleOf(0, yTop, hA - mA.b, mA.t);
  const bars = histBars(counts, lo, hi, P, sxA, syA);

  /* ---------- panel B: distorsión frente a k ---------- */
  const lk = K_LIST.map((v) => Math.log10(v));
  const kGrid = useMemo(() => Array.from({ length: 121 }, (_, i) => Math.log10(4) + ((Math.log10(K_MAX) - Math.log10(4)) * i) / 120), []);
  const thm = useMemo(() => kGrid.map((l) => Math.log10(jlEps(n, 10 ** l, DELTA))), [kGrid, n]);
  const skl = useMemo(() => kGrid.map((l) => Math.log10(jlEpsSklearn(n, 10 ** l))), [kGrid, n]);
  const hB = narrow ? 230 : 290;
  const mB = { l: 40, r: 12, t: 16, b: 36 };
  const yLo = -2.2;
  const yHi = Math.log10(4);
  const sxB = scaleOf(Math.log10(4), Math.log10(K_MAX), mB.l, wB - mB.r);
  const syB = scaleOf(yLo, yHi, hB - mB.b, mB.t);
  const sparseWarn = kind === 'vsparse' && pset === 'basis';
  // Var⟨r, x⟩² = 2‖x‖⁴ + (s − 3)Σx_i⁴ con x = e_i − e_j: (s + 1)/4 veces la varianza gaussiana, 2‖x‖⁴
  const varRatio = (Math.sqrt(d) + 1) / 4;

  const reset = () => {
    setKind('gauss');
    setPset('cloud');
    setN(50);
    setD(2000);
    setKi(START_K);
    setEps(0.2);
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Move $k$ and compare observed distortion with the probabilistic Gaussian bound. Change $d$ and $n$, then try the very sparse matrix with the canonical basis. Results depend on the draw and matrix; the bound does not hold for every realization." : "Mueve $k$ y compara la distorsión observada con la cota probabilística gaussiana. Cambia $d$ y $n$, y prueba la matriz muy dispersa con la base canónica. El resultado depende del sorteo y la matriz; la cota no se cumple en todas las realizaciones."}
      controls={
        <>
          <Segmented
            label={en ? "Random matrix $\\mat{R}$" : "Matriz aleatoria $\\mat{R}$"}
            value={kind}
            options={[
              { value: 'gauss', label: (en ? "Gaussian" : 'Gaussiana') },
              { value: 'signs', label: (en ? "Signs ±1" : 'Signos ±1') },
              { value: 'sparse', label: 'Achlioptas' },
              { value: 'vsparse', label: (en ? "Very sparse" : 'Muy dispersa') },
            ]}
            onChange={setKind}
          />
          <Segmented
            label={en ? "Points" : "Puntos"}
            value={pset}
            options={[
              { value: 'cloud', label: (en ? "Gaussian cloud" : 'Nube gaussiana') },
              { value: 'basis', label: (en ? "Canonical basis" : 'Base canónica') },
              { value: 'clusters', label: (en ? "5 clusters" : '5 grupos') },
            ]}
            onChange={setPset}
          />
          <Segmented
            label={en ? "Number of points $n$" : "Número de puntos $n$"}
            value={String(n)}
            options={[
              { value: '20', label: '20' },
              { value: '50', label: '50' },
              { value: '150', label: '150' },
            ]}
            onChange={(v) => setN(Number(v))}
          />
          <Segmented
            label={en ? "Original dimension $d$" : "Dimensión original $d$"}
            value={String(d)}
            options={[
              { value: '200', label: '200' },
              { value: '2000', label: '2000' },
            ]}
            onChange={(v) => setD(Number(v))}
          />
          <Slider label={en ? "Projected dimension $k$" : "Dimensión proyectada $k$"} value={ki} min={0} max={K_LIST.length - 1} step={1} onChange={setKi} format={() => intFmt(k)} color="var(--viz-1)" />
          <Slider label={en ? "Target distortion $\\eps$" : "Distorsión objetivo $\\eps$"} value={eps} min={0.05} max={0.5} step={0.01} onChange={setEps} format={(v) => num(v, 2)} color="var(--viz-8)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New matrix and points" : "Otra matriz y otros puntos"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? "Maximum distortion among" : "Distorsión máxima entre los"} ${intFmt(P)} ${en ? "pairs" : "pares"}`} value={data ? num(mx, 3) : (en ? "projecting…" : 'proyectando…')} emphasis color="var(--viz-1)" />
          <Readout label={en ? "Pairs with $\\abs{\\rho} \\le \\eps$" : "Pares con $\\abs{\\rho} \\le \\eps$"} value={data ? pct(inside, 1) : '…'} />
          <Readout label={en ? "Smallest tested $k$ with all pairs inside" : "Menor $k$ probado con todos los pares dentro"} value={data ? (kEmp ? intFmt(kEmp) : '> 1024') : '…'} />
          <Readout label={`$k$ ${en ? "from the theorem" : "del teorema"} ($\\delta = ${DELTA}$)`} value={intFmt(kThm)} color="var(--ink-2)" />
          <Readout label={en ? "sklearn $k$ (johnson_lindenstrauss_min_dim)" : "$k$ de sklearn (johnson_lindenstrauss_min_dim)"} value={intFmt(kSk)} />
          <Readout label={en ? "Compression $d/k$" : "Compresión $d/k$"} value={k >= d ? (en ? "none (k ≥ d)" : 'ninguna (k ≥ d)') : `${num(d / k, 1)}×`} />
          {sparseWarn && (
            <Callout tone="warn">
              <RichText text={en ? `Sparse inputs and very sparse $\\mat{R}$: each row sees $\\vb{e}_i - \\vb{e}_j$ with variance $(s + 1)/4 \\approx ${num(varRatio, 1)}$ times the Gaussian variance ($s = \\sqrt d$): typical distortion is multiplied by $${num(Math.sqrt(varRatio), 1)}$.` : `Entradas dispersas y $\\mat{R}$ muy dispersa: cada fila ve $\\vb{e}_i - \\vb{e}_j$ con varianza $(s + 1)/4 \\approx ${num(varRatio, 1)}$ veces la gaussiana ($s = \\sqrt d$): la distorsión típica se multiplica por $${num(Math.sqrt(varRatio), 1)}$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow, 1.15)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`${en ? "Distortion" : "Distorsión"} $\\rho$ ${en ? "of" : "de los"} ${intFmt(P)} ${en ? "pairs with" : "pares con"} $k = ${k}$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(lo, hi, 6)} yTicks={linearTicks(0, yTop, 4)} xLabel="ρ = ‖f(xᵢ) − f(xⱼ)‖² / ‖xᵢ − xⱼ‖² − 1" ariaLabel={en ? "Histogram of pairwise-distance distortion" : "Histograma de la distorsión de las distancias por pares"}>
              <rect x={sxA(Math.max(lo, -eps))} y={mA.t} width={Math.max(1, sxA(Math.min(hi, eps)) - sxA(Math.max(lo, -eps)))} height={hA - mA.b - mA.t} fill="var(--viz-8)" fillOpacity={0.07} />
              {bars.map((b, i) => (
                <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill="var(--viz-1)" opacity={0.6} />
              ))}
              <path d={linePath(rGrid, ref, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.7} />
              {[-eps, eps].map((e) =>
                e >= lo && e <= hi ? <line key={e} x1={sxA(e)} x2={sxA(e)} y1={mA.t} y2={hA - mA.b} stroke="var(--viz-8)" strokeWidth={1.6} strokeDasharray="5 3" /> : null,
              )}
              {!data && (
                <SvgText x={(mA.l + wA - mA.r) / 2} y={hA / 2} anchor="middle" color="var(--ink-3)">{en ? "projecting…" : "\n                  proyectando…\n                "}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "simulated pairs" : 'pares simulados'), color: 'var(--viz-1)', kind: 'area' },
                { label: (en ? "exact law with Gaussian $\\mat{R}$: $\\chi^2_k/k - 1$" : 'ley exacta con $\\mat{R}$ gaussiana: $\\chi^2_k/k - 1$'), color: 'var(--ink-2)', kind: 'line' },
                { label: (en ? "target $\\pm\\eps$" : 'objetivo $\\pm\\eps$'), color: 'var(--viz-8)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Distortion versus $k$ (logarithmic scales)" : "Distorsión frente a $k$ (escalas logarítmicas)"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={logTicks(Math.log10(4), Math.log10(K_MAX))} yTicks={logTicks(yLo, yHi)} xLabel={en ? "k (projection rows)" : "k (filas de la proyección)"} ariaLabel={en ? "Observed and guaranteed maximum distortion versus k" : "Distorsión máxima observada y garantizada frente a k"}>
              <path d={linePath(kGrid, thm, sxB, syB)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
              <path d={linePath(kGrid, skl, sxB, syB)} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="6 4" />
              <line x1={mB.l} x2={wB - mB.r} y1={syB(Math.log10(eps))} y2={syB(Math.log10(eps))} stroke="var(--viz-8)" strokeWidth={1.4} strokeDasharray="5 3" />
              {data && <path d={linePath(lk, data.medAbs.map((v) => Math.log10(v)), sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={1.5} strokeDasharray="3 3" />}
              {data && <path d={linePath(lk, data.maxAbs.map((v) => Math.log10(v)), sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />}
              {data && data.maxAbs.map((v, i) => <circle key={i} cx={sxB(lk[i])} cy={syB(Math.log10(v))} r={i === ki ? 5 : 2.6} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={i === ki ? 1.5 : 0.8} />)}
              <line x1={sxB(Math.log10(k))} x2={sxB(Math.log10(k))} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.1} strokeOpacity={0.5} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "observed maximum" : 'máxima observada'), color: 'var(--viz-1)', kind: 'line' },
                { label: (en ? "observed median" : 'mediana observada'), color: 'var(--viz-1)', kind: 'dash' },
                { label: `${en ? "theorem guarantee" : "garantía del teorema"} ($\\delta = ${DELTA}$)`, color: 'var(--ink-2)', kind: 'line' },
                { label: (en ? "sklearn formula" : 'fórmula de sklearn'), color: 'var(--ink-3)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
