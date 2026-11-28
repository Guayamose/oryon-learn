import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, rng, hungarian, Frame, SvgText, linePath, logTicks, scaleOf, fx, sig, intFmt, p2, panelTitle, twoCols, cellStyle } from './lib';

/*
  Interactivo 4 de m04-l23: la maldición de la dimensión en Wasserstein.
  Pregunta: ¿cuántas muestras hacen falta para que la medida empírica se parezca, en W₁, a la distribución?
  Para cada dimensión d se sacan dos muestras independientes de tamaño n de la uniforme en [0, 1]^d y se calcula
  W₁ entre sus medidas empíricas de forma exacta (asignación óptima, algoritmo húngaro). En log-log, la pendiente
  es −1/2 en d = 1, algo menos en d = 2 (por el factor log n) y −1/d desde d = 3. A la derecha, las dos muestras
  de tamaño 64 (dos primeras coordenadas) unidas por el emparejamiento óptimo: en dimensión alta las parejas
  quedan lejos aunque las dos nubes vengan de la misma ley. Las lecturas extrapolan cuántas muestras harían falta
  para una precisión ε con la pendiente teórica.
*/

const DIMS = [1, 2, 3, 5, 10] as const;
type DimKey = '1' | '2' | '3' | '5' | '10';
const NS = [8, 16, 32, 64, 128, 256, 512];
const REPS = (n: number) => (n <= 16 ? 32 : n <= 32 ? 16 : n <= 64 ? 8 : n <= 128 ? 4 : n <= 256 ? 3 : 2);
const COLOR: Record<number, string> = { 1: 'var(--viz-1)', 2: 'var(--viz-3)', 3: 'var(--viz-2)', 5: 'var(--viz-7)', 10: 'var(--viz-8)' };
const SHOW_N = 64;

const theorySlope = (d: number) => (d <= 2 ? -0.5 : -1 / d);

function cloud(d: number, n: number, r: ReturnType<typeof rng>) {
  const a = new Float64Array(n * d);
  for (let i = 0; i < a.length; i++) a[i] = r.uniform();
  return a;
}

function w1Pair(d: number, n: number, seed: number) {
  const r = rng(seed);
  const X = cloud(d, n, r);
  const Y = cloud(d, n, r);
  if (d === 1) {
    // en la recta el emparejamiento ordenado es óptimo: O(n log n) en lugar de O(n³)
    const ix = Array.from({ length: n }, (_, i) => i).sort((a, b) => X[a] - X[b]);
    const iy = Array.from({ length: n }, (_, i) => i).sort((a, b) => Y[a] - Y[b]);
    const perm = new Int32Array(n);
    let tot1 = 0;
    for (let k = 0; k < n; k++) {
      perm[ix[k]] = iy[k];
      tot1 += Math.abs(X[ix[k]] - Y[iy[k]]);
    }
    return { w: tot1 / n, X, Y, perm };
  }
  const C = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < d; k++) {
        const t = X[i * d + k] - Y[j * d + k];
        s += t * t;
      }
      C[i * n + j] = Math.sqrt(s);
    }
  const perm = hungarian(C, n);
  let tot = 0;
  for (let i = 0; i < n; i++) tot += C[i * n + perm[i]];
  return { w: tot / n, X, Y, perm };
}

/** Pendiente por mínimos cuadrados de log W frente a log n (desde n = 32). */
function slope(vals: number[]) {
  const pts = NS.map((n, i) => [Math.log(n), Math.log(vals[i])]).filter((q, i) => NS[i] >= 32 && Number.isFinite(q[1]));
  if (pts.length < 2) return NaN;
  const mx = pts.reduce((a, q) => a + q[0], 0) / pts.length;
  const my = pts.reduce((a, q) => a + q[1], 0) / pts.length;
  let sxy = 0;
  let sxx = 0;
  for (const q of pts) {
    sxy += (q[0] - mx) * (q[1] - my);
    sxx += (q[0] - mx) ** 2;
  }
  return sxy / sxx;
}

export default function EmpiricalRate({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [dk, setDk] = useState<DimKey>('3');
  const [eps, setEps] = useState(0.05);
  const [data, setData] = useState<Record<number, (number | null)[]>>({});
  const narrow = useNarrow();
  const [refL, WL] = useWidth<HTMLDivElement>(420);
  const [refR, WR] = useWidth<HTMLDivElement>(260);
  const d = Number(dk);

  // cálculo por trozos (un tamaño n por tarea) para no bloquear la página: primero la dimensión elegida, después
  // las demás, de modo que la gráfica acaba mostrando todas las pendientes a la vez
  const dRef = useRef(d);
  dRef.current = d;
  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const store: Record<number, (number | null)[]> = {};
    for (const dd of DIMS) store[dd] = NS.map(() => null);
    const next = (): [number, number] | null => {
      const order = [dRef.current, ...DIMS.filter((x) => x !== dRef.current)];
      for (const dd of order) {
        const i = store[dd].findIndex((v) => v === null);
        if (i >= 0) return [dd, i];
      }
      return null;
    };
    const run = () => {
      if (cancelled) return;
      const job = next();
      if (!job) return;
      const [dd, i] = job;
      const n = NS[i];
      let s = 0;
      // en d = 1 cada réplica cuesta poco (ordenar), así que se promedian muchas y la pendiente sale limpia
      const reps = dd === 1 ? 64 : REPS(n);
      for (let r = 0; r < reps; r++) s += w1Pair(dd, n, 7919 * dd + 104729 * r + n).w;
      store[dd][i] = s / reps;
      setData((prev) => ({ ...prev, [dd]: store[dd].slice() }));
      timer = window.setTimeout(run, 0);
    };
    timer = window.setTimeout(run, 30);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const [show, setShow] = useState<ReturnType<typeof w1Pair> | null>(null);
  useEffect(() => {
    setShow(w1Pair(d, SHOW_N, 31 + d));
  }, [d]);

  const cur = data[d] ?? NS.map(() => null);
  const ready = cur.every((v) => v !== null);
  const vals = cur.map((v) => (v === null ? NaN : v));
  const sFit = ready ? slope(vals) : NaN;
  const sTh = theorySlope(d);
  const wLast = vals[NS.length - 1];
  // extrapolación con la pendiente teórica desde el último punto: W(n) ≈ W(512) (n/512)^s
  const nEps = ready && Number.isFinite(wLast) ? (wLast <= eps ? NaN : 512 * (eps / wLast) ** (1 / sTh)) : NaN;
  const halve = 2 ** (-1 / sTh);

  /* ---------- gráfica log-log ---------- */
  const HL = narrow ? 250 : 290;
  const m = { l: 44, r: 14, t: 20, b: 34 };
  const lx0 = Math.log10(6.5);
  const lx1 = Math.log10(620);
  const ly0 = Math.log10(0.008);
  const ly1 = Math.log10(1.6);
  const sx = scaleOf(lx0, lx1, m.l, WL - m.r);
  const sy = scaleOf(ly0, ly1, HL - m.b, m.t);
  const xT = logTicks(lx0, lx1, NS);
  const yT = logTicks(ly0, ly1, [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]);
  const lnx = NS.map((n) => Math.log10(n));

  const series = DIMS.filter((dd) => data[dd]).map((dd) => {
    const v = data[dd]!.map((x) => (x === null ? NaN : Math.log10(x)));
    return { dd, v };
  });

  // recta teórica por el último punto disponible
  let ref: string | null = null;
  const lastIdx = (() => {
    for (let i = NS.length - 1; i >= 0; i--) if (Number.isFinite(vals[i])) return i;
    return -1;
  })();
  if (lastIdx >= 0) {
    const a = Math.log10(vals[lastIdx]) - sTh * lnx[lastIdx];
    ref = `M${sx(lx0)},${p2(sy(a + sTh * lx0))}L${sx(lx1)},${p2(sy(a + sTh * lx1))}`;
  }

  /* ---------- nube y emparejamiento ---------- */
  const HR = narrow ? 250 : HL;
  const side = Math.min(WR - 8, HR - 28);
  const ox = (WR - side) / 2;
  const oy = 8;
  const toX = (v: number) => p2(ox + v * side);
  const toY = (v: number) => p2(oy + (1 - v) * side);
  const coord = (A: Float64Array, i: number): [number, number] => (d === 1 ? [A[i], 0] : [A[i * d], A[i * d + 1]]);

  const status = !ready
    ? { tone: 'info' as const, text: `${en ? "Calculating" : "Calculando"} ${NS.length} ${en ? "sample sizes with exact optimal assignment" : "tamaños de muestra con asignación óptima exacta"}...` }
    : d === 1
      ? { tone: 'good' as const, text: (en ? "At $d = 1$ the slope is $-1/2$: the same rate as the law of large numbers." : 'En $d = 1$ la pendiente es $-1/2$: la misma velocidad que la ley de los grandes números.') }
      : d === 2
        ? { tone: 'info' as const, text: (en ? "At $d = 2$ the theoretical slope is $-1/2$, but the $\\log n$ factor makes it appear less steep." : 'En $d = 2$ la pendiente teórica es $-1/2$, pero el factor $\\log n$ la hace parecer menos empinada.') }
        : { tone: 'warn' as const, text: en ? `At $d = ${d}$ the error decays as $n^{-1/${d}}$: halving it requires multiplying $n$ by $2^{${d}} = ${intFmt(halve)}$.` : `En $d = ${d}$ el error decae como $n^{-1/${d}}$: para dividirlo entre 2 hay que multiplicar $n$ por $2^{${d}} = ${intFmt(halve)}$.` };

  return (
    <Widget locale={localeOverride}
      onReset={() => {
        setDk('3');
        setEps(0.05);
      }}
      hint={en ? "Change dimension $d$ and compare slopes. Choose accuracy $\\varepsilon$ to see how many samples are needed." : "Cambia la dimensión $d$ y compara las pendientes. Elige la precisión $\\varepsilon$ para ver cuántas muestras harían falta."}
      controls={
        <>
          <Segmented label={en ? "Dimension $d$" : "Dimensión $d$"} value={dk} options={DIMS.map((v) => ({ value: String(v) as DimKey, label: String(v) }))} onChange={setDk} />
          <Slider label={en ? "Target accuracy $\\varepsilon$" : "Precisión objetivo $\\varepsilon$"} value={eps} min={0.005} max={0.2} step={0.005} onChange={setEps} format={(v) => fx(v, 3)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Fitted slope" : "Pendiente ajustada"} value={Number.isFinite(sFit) ? fx(sFit, 3) : '...'} color={COLOR[d]} emphasis />
          <Readout label={en ? "Theoretical slope" : "Pendiente teórica"} value={d <= 2 ? `−1/2${d === 2 ? (en ? " (with log n)" : ' (con log n)') : ''}` : `−1/${d} = ${fx(-1 / d, 3)}`} />
          <Readout label={en ? "Mean $W_1$ with $n = 512$" : "$W_1$ medio con $n = 512$"} value={Number.isFinite(wLast) ? fx(wLast, 4) : '...'} />
          <Readout label={en ? "Samples for $W_1 \\approx \\varepsilon$" : "Muestras para $W_1 \\approx \\varepsilon$"} value={!ready ? '...' : Number.isFinite(nEps) ? (nEps > 1e15 ? sig(nEps, 2) : intFmt(nEps)) : '≤ 512'} />
          <Readout label={en ? "Factor in $n$ needed to halve the error" : "Factor de $n$ para dividir el error entre 2"} value={`× ${intFmt(halve)}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.55)}>
        <div style={cellStyle} ref={refL}>
          <div style={panelTitle}>
            <RichText text={en ? "$W_1$ between two samples of size $n$ from $\\mathrm{Unif}[0, 1]^d$ (log-log)" : "$W_1$ entre dos muestras de tamaño $n$ de $\\mathrm{Unif}[0, 1]^d$ (log-log)"} />
          </div>
          <Frame
            width={WL}
            height={HL}
            m={m}
            sx={sx}
            sy={sy}
            xTicks={xT}
            yTicks={yT}
            xLabel={en ? "n (log scale)" : "n (escala logarítmica)"}
            ariaLabel={en ? "Empirical Wasserstein distance versus sample size for several dimensions" : "Distancia de Wasserstein empírica frente al tamaño de muestra para varias dimensiones"}
            overlay={
              <g>
                {series.map(({ dd, v }) => {
                  let i = v.length - 1;
                  while (i >= 0 && !Number.isFinite(v[i])) i--;
                  if (i < 0) return null;
                  return (
                    <SvgText key={dd} x={sx(lnx[i]) - 6} y={sy(v[i]) - 8} anchor="end" color={COLOR[dd]} weight={dd === d ? 700 : 600}>
                      {`d = ${dd}`}
                    </SvgText>
                  );
                })}
              </g>
            }
          >
            {ref && <path d={ref} stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="5 4" fill="none" />}
            {series.map(({ dd, v }) => (
              <g key={dd} opacity={dd === d ? 1 : 0.45}>
                <path d={linePath(lnx, v, sx, sy)} stroke={COLOR[dd]} strokeWidth={dd === d ? 2.5 : 1.5} fill="none" />
                {v.map((t, i) =>
                  Number.isFinite(t) ? <circle key={i} cx={sx(lnx[i])} cy={sy(t)} r={dd === d ? 4 : 2.5} fill={COLOR[dd]} stroke="var(--viz-surface)" strokeWidth={1.25} /> : null,
                )}
              </g>
            ))}
            <path d={`M${sx(lx0)},${sy(Math.log10(eps))}L${sx(lx1)},${sy(Math.log10(eps))}`} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
          </Frame>
        </div>
        <div style={cellStyle} ref={refR}>
          <div style={panelTitle}>
            <RichText text={d === 1 ? (en ? "Two samples of size 64 and their optimal matching" : 'Dos muestras de tamaño 64 y su emparejamiento óptimo') : (en ? "Two samples of size 64 (coordinates 1 and 2) and their optimal matching" : 'Dos muestras de tamaño 64 (coordenadas 1 y 2) y su emparejamiento óptimo')} />
          </div>
          <svg width={WR} height={HR} viewBox={`0 0 ${WR} ${HR}`} role="img" aria-label={en ? "Two point clouds joined by their optimal matching" : "Dos nubes de puntos unidas por el emparejamiento óptimo"} style={{ display: 'block', maxWidth: '100%' }}>
            <rect x={p2(ox)} y={oy} width={p2(side)} height={p2(side)} fill="none" stroke="var(--viz-grid)" />
            {show &&
              Array.from({ length: SHOW_N }, (_, i) => {
                const a = coord(show.X, i);
                const b = coord(show.Y, show.perm[i]);
                const ya = d === 1 ? 0.62 : a[1];
                const yb = d === 1 ? 0.38 : b[1];
                return <line key={`e${i}`} x1={toX(a[0])} y1={toY(ya)} x2={toX(b[0])} y2={toY(yb)} stroke="var(--ink-3)" strokeWidth={1} opacity={0.85} />;
              })}
            {show &&
              Array.from({ length: SHOW_N }, (_, i) => {
                const a = coord(show.X, i);
                const b = coord(show.Y, i);
                return (
                  <g key={`p${i}`}>
                    <circle cx={toX(a[0])} cy={toY(d === 1 ? 0.62 : a[1])} r={3} fill="var(--viz-1)" />
                    <circle cx={toX(b[0])} cy={toY(d === 1 ? 0.38 : b[1])} r={3} fill="var(--viz-2)" />
                  </g>
                );
              })}
            <text x={p2(WR / 2)} y={HR - 6} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-2)' }}>
              {show ? `${en ? "mean cost per pair" : "coste medio por pareja"} ${fx(show.w, 3)}` : ''}
            </text>
          </svg>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? "theoretical slope through the last point" : 'pendiente teórica por el último punto'), color: 'var(--ink-2)', kind: 'dash' },
            { label: (en ? "target accuracy $\\varepsilon$" : 'precisión objetivo $\\varepsilon$'), color: 'var(--ink-3)', kind: 'dash' },
            { label: (en ? "sample 1" : 'muestra 1'), color: 'var(--viz-1)', kind: 'dot' },
            { label: (en ? "sample 2" : 'muestra 2'), color: 'var(--viz-2)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
