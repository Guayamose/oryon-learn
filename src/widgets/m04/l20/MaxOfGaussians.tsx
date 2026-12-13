import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  intFmt,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  bandPath,
  logTicks,
  linearTicks,
  quantileSorted,
  simulateMax,
  expectedMaxIid,
  MAX_CPS,
  MAX_REPS,
  type Tick,
} from './lib';

/*
  Interactivo 3 de m04-l20: el máximo de n gaussianas.
  Pregunta: ¿cuánto crece el máximo de n variables N(0, 1) y qué le hace la dependencia?
  100 réplicas de n = 1 a 10⁵ variables. Izquierda: media y banda del 10 al 90 % del máximo frente a n (escala
  logarítmica), con la cota √(2 log n) de la esperanza, sin suponer independencia, y una aproximación por cuadratura
  e interpolación de la esperanza para independientes.
  Derecha: histograma del máximo en el n elegido. Con equicorrelación ρ el máximo es √ρ Z₀ + √(1 − ρ) máx Zᵢ; con medias
  móviles de ventana w las variables vecinas están correlacionadas; n/w es una comparación heurística para el número
  efectivo de variables independientes, no una identidad garantizada.
*/

type Mode = 'iid' | 'equi' | 'window';
const WINDOWS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const LOGN = MAX_CPS.map((n) => Math.log10(n));
const X_TICKS: Tick[] = logTicks(0, 5);
const START = MAX_CPS.indexOf(1000);
const TABLE_LOG = Array.from({ length: 121 }, (_, i) => i * 0.05);

interface SimState {
  key: string;
  max: Float64Array[];
  z0: Float64Array;
}

export default function MaxOfGaussians({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const narrow = useNarrow();
  const [mode, setMode] = useState<Mode>('iid');
  const [ci, setCi] = useState(START); // n = 1000
  const [rho, setRho] = useState(0.5);
  const [wi, setWi] = useState(4); // w = 20
  const [seed, setSeed] = useState(1);
  const [iid, setIid] = useState<SimState | null>(null);
  const [win, setWin] = useState<SimState | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(440, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);
  const w = WINDOWS[wi];

  // la simulación (10⁷ normales) se hace en el cliente, fuera del renderizado
  useEffect(() => {
    const k = `iid-${seed}`;
    if (iid?.key === k) return;
    const id = window.setTimeout(() => setIid({ key: k, ...simulateMax('iid', 1, seed) }), 30);
    return () => window.clearTimeout(id);
  }, [seed, iid]);
  useEffect(() => {
    if (mode !== 'window') return;
    const k = `win-${w}-${seed}`;
    if (win?.key === k) return;
    const id = window.setTimeout(() => setWin({ key: k, ...simulateMax('window', w, seed) }), 30);
    return () => window.clearTimeout(id);
  }, [mode, w, seed, win]);

  // Aproximación de E[máx] para independientes en una tabla de log10 n de 0 a 6 (para la curva y para invertir)
  const table = useMemo(() => TABLE_LOG.map((l) => expectedMaxIid(10 ** l)), []);
  const exactAt = (l: number) => {
    const i = Math.min(TABLE_LOG.length - 2, Math.max(0, Math.floor(l / 0.05)));
    const f = (l - TABLE_LOG[i]) / 0.05;
    return table[i] * (1 - f) + table[i + 1] * f;
  };
  const nEff = (m: number) => {
    if (m <= 0) return 1;
    if (m >= table[table.length - 1]) return 1e6;
    let i = 0;
    while (i < table.length - 1 && table[i + 1] < m) i++;
    const f = (m - table[i]) / (table[i + 1] - table[i]);
    return 10 ** (TABLE_LOG[i] + f * 0.05);
  };

  // máximos de la configuración elegida, por punto de control
  const data = useMemo(() => {
    const src = mode === 'window' ? (win?.key === `win-${w}-${seed}` ? win : null) : iid?.key === `iid-${seed}` ? iid : null;
    if (!src) return null;
    const a = Math.sqrt(rho);
    const c = Math.sqrt(1 - rho);
    const vals = src.max.map((col) => {
      const out = new Float64Array(MAX_REPS);
      for (let r = 0; r < MAX_REPS; r++) out[r] = mode === 'equi' ? a * src.z0[r] + c * col[r] : col[r];
      return out;
    });
    const mean = vals.map((v) => v.reduce((s, x) => s + x, 0) / MAX_REPS);
    const sorted = vals.map((v) => Float64Array.from(v).sort());
    const q10 = sorted.map((s) => quantileSorted(s, 0.1));
    const q90 = sorted.map((s) => quantileSorted(s, 0.9));
    return { vals, mean, q10, q90 };
  }, [mode, iid, win, rho, w, seed]);

  const n = MAX_CPS[ci];
  const bound = Math.sqrt(2 * Math.log(n));
  const exact = exactAt(Math.log10(n));

  /* ---------- panel A ---------- */
  const hA = narrow ? 280 : 320;
  const mA = { l: 40, r: 12, t: 22, b: 36 };
  const yLo = mode === 'equi' && rho > 0.3 ? -2 : -1;
  const yHi = 5.2;
  const sxA = scaleOf(0, 5, mA.l, wA - mA.r);
  const syA = scaleOf(yLo, yHi, hA - mA.b, mA.t);
  const boundCurve = LOGN.map((l) => Math.sqrt(2 * Math.log(10 ** l)));
  const exactCurve = LOGN.map((l) => exactAt(l));
  const equiTheory = mode === 'equi' ? exactCurve.map((e) => Math.sqrt(1 - rho) * e) : null;

  /* ---------- panel B: histograma ---------- */
  const hB = narrow ? 230 : 320;
  const mB = { l: 34, r: 12, t: 22, b: 36 };
  const col = data ? data.vals[ci] : null;
  const hx0 = yLo;
  const hx1 = yHi;
  const BINS = 48;
  const counts = useMemo(() => {
    const c = new Array(BINS).fill(0);
    if (!col) return c;
    for (const v of col) {
      const k = Math.floor(((v - hx0) / (hx1 - hx0)) * BINS);
      if (k >= 0 && k < BINS) c[k]++;
    }
    return c;
  }, [col, hx0, hx1]);
  const cMax = Math.max(8, ...counts);
  const sxB = scaleOf(hx0, hx1, mB.l, wB - mB.r);
  const syB = scaleOf(0, cMax * 1.1, hB - mB.b, mB.t);

  const mean = data ? data.mean[ci] : NaN;
  const sd = col ? Math.sqrt(col.reduce((s, x) => s + (x - mean) ** 2, 0) / (MAX_REPS - 1)) : NaN;
  const neff = data ? nEff(mean) : NaN;

  const reset = () => {
    setMode('iid');
    setCi(START);
    setRho(0.5);
    setWi(4);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Mueve $n$ en escala logarítmica y compara la media simulada del máximo con $\\sqrt{2\\log n}$, una cota para su esperanza. Las réplicas y su media pueden superar la cota. Para variables independientes, la razón entre la esperanza y la cota se acerca lentamente a 1; introduce correlación y observa el «$n$ efectivo» estimado.", "Move $n$ on a logarithmic scale and compare the simulated mean maximum with $\\sqrt{2\\log n}$, a bound on its expectation. Individual replicas and their mean can exceed the bound. For independent variables, the ratio of the expectation to the bound slowly approaches 1; add correlation and observe the estimated effective $n$.")}
      controls={
        <>
          <Slider label={tr("Número de variables $n$", "Number of variables $n$")} value={ci} min={0} max={MAX_CPS.length - 1} step={1} onChange={setCi} format={() => intFmt(n)} />
          <Segmented
            label={tr("Dependencia", "Dependence")}
            value={mode}
            options={[
              { value: 'iid', label: tr("Independientes", "Independent") },
              { value: 'equi', label: tr("Equicorrelación", "Equicorrelation") },
              { value: 'window', label: tr("Medias móviles", "Moving averages") },
            ]}
            onChange={setMode}
          />
          {mode === 'equi' && <Slider label={tr("Correlación $\\rho$", "Correlation $\\rho$")} value={rho} min={0} max={0.99} step={0.01} onChange={setRho} format={(v) => num(v, 2)} />}
          {mode === 'window' && <Slider label={tr("Ventana $w$", "Window $w$")} value={wi} min={0} max={WINDOWS.length - 1} step={1} onChange={setWi} format={() => String(w)} />}
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Otras 100 réplicas", "Another 100 replicas")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Media del máximo (100 réplicas)", "Mean maximum (100 replicas)")} value={data ? num(mean, 3) : tr("simulando…", "simulating…")} emphasis color="var(--viz-1)" />
          <Readout label={tr("Cota de $\\E[\\max]$: $\\sqrt{2\\log n}$", "Bound on $\\E[\\max]$: $\\sqrt{2\\log n}$")} value={num(bound, 3)} />
          <Readout label={tr("$\\E[\\max]$ independiente (cuadratura e interpolación)", "Independent $\\E[\\max]$ (quadrature and interpolation)")} value={num(exact, 3)} />
          <Readout label={tr("Media / cota", "Mean / bound")} value={data && bound > 0 ? num(mean / bound, 3) : '…'} />
          <Readout label={tr("Desviación típica del máximo", "Standard deviation of maximum")} value={data ? num(sd, 3) : '…'} />
          <Readout label={tr("$n$ efectivo (aprox.: independientes con la misma media)", "Effective $n$ (approx.: independent variables with same mean)")} value={data ? (neff >= 1e6 ? '> 10⁶' : intFmt(neff)) : '…'} />
          {mode === 'window' && data && (
            <Callout tone="info">
              <RichText text={(locale === 'en' ? `With window $w = ${w}$, $n/w = ${intFmt(Math.max(1, n / w)).replace(/ /g, '\\,')}$ is a heuristic comparison: nearby variables are correlated, but this is not an exact count of independent variables.` : `Con ventana $w = ${w}$, $n/w = ${intFmt(Math.max(1, n / w)).replace(/ /g, '\\,')}$ es una comparación heurística: las variables cercanas están correlacionadas, pero no es un recuento exacto de variables independientes.`)} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow, 1.3)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Máximo de $X_1, \\dots, X_n$, cada una $\\Normal(0, 1)$", "Maximum of $X_1, \\dots, X_n$, each $\\Normal(0, 1)$")} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={X_TICKS} yTicks={linearTicks(yLo, yHi, 6)} xLabel={tr("n (escala logarítmica)", "n (logarithmic scale)")} ariaLabel={tr("Máximo de n gaussianas frente a la cota raíz de dos log n", "Maximum of n Gaussians versus square root of two log n bound")}>
              {data && <path d={bandPath(LOGN, data.q10, data.q90, sxA, syA)} fill="var(--viz-1)" fillOpacity={0.14} />}
              <path d={linePath(LOGN, boundCurve, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="6 4" />
              <path d={linePath(LOGN, exactCurve, sxA, syA)} fill="none" stroke="var(--ink-3)" strokeWidth={1.3} />
              {equiTheory && <path d={linePath(LOGN, equiTheory, sxA, syA)} fill="none" stroke="var(--viz-2)" strokeWidth={1.6} strokeDasharray="2 3" />}
              {data && <path d={linePath(LOGN, data.mean, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} />}
              <line x1={sxA(Math.log10(n))} x2={sxA(Math.log10(n))} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.6} />
              {data && <circle cx={sxA(Math.log10(n))} cy={syA(mean)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
              <SvgText x={sxA(2.3)} y={syA(Math.sqrt(2 * Math.log(10 ** 2.3))) - 10} anchor="end" color="var(--ink-2)">
                √(2 log n)
              </SvgText>
              {!data && (
                <SvgText x={(mA.l + wA - mA.r) / 2} y={hA / 2} anchor="middle" color="var(--ink-3)">
                  {tr(" simulando 10⁷ normales… ", " simulating 10⁷ normal variables… ")}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("media simulada del máximo", "simulated mean maximum"), color: 'var(--viz-1)', kind: 'line' },
                { label: tr("banda del 10 al 90 %", "10–90% band"), color: 'var(--viz-1)', kind: 'area' },
                { label: tr("cota de $\\E[\\max]$ (sin independencia)", "bound on $\\E[\\max]$ (without independence)"), color: 'var(--ink-2)', kind: 'dash' },
                { label: tr("esperanza independiente aproximada", "approximate independent expectation"), color: 'var(--ink-3)', kind: 'line' },
                ...(equiTheory ? [{ label: tr("$\\sqrt{1-\\rho}$ por la aproximación", "$\\sqrt{1-\\rho}$ times approximation"), color: 'var(--viz-2)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `Distribution of the maximum with $n = ${intFmt(n).replace(/ /g, '\\,')}$ (100 replicas)` : `Distribución del máximo con $n = ${intFmt(n).replace(/ /g, '\\,')}$ (100 réplicas)`)} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(hx0, hx1, 6)} yTicks={linearTicks(0, cMax * 1.1, 4)} xLabel={tr("valor del máximo", "maximum value")} ariaLabel={tr("Histograma del máximo en las réplicas", "Histogram of maximum across replicas")}>
              {counts.map((c, k) => {
                const x0 = sxB(hx0 + ((hx1 - hx0) * k) / BINS);
                const x1 = sxB(hx0 + ((hx1 - hx0) * (k + 1)) / BINS);
                return c > 0 ? <rect key={k} x={x0 + 0.5} y={syB(c)} width={Math.max(0.5, x1 - x0 - 1)} height={Math.max(0, syB(0) - syB(c))} fill="var(--viz-1)" opacity={0.75} /> : null;
              })}
              <line x1={sxB(bound)} x2={sxB(bound)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="6 4" />
              {data && <line x1={sxB(mean)} x2={sxB(mean)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-1)" strokeWidth={2} />}
              <SvgText x={sxB(bound) + 4} y={mB.t + 12} color="var(--ink-2)">
                {tr(" cota ", " bound ")}</SvgText>
            </Frame>
          </div>
        </div>
      </div>
    </Widget>
  );
}
