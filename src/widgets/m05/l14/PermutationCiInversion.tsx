import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState, useRef, type ReactNode, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, invScaleOf, linearTicks, linePath, f2, pctf, rng, partialShuffle, tQuantile, mean, variance, DATASETS, type StatKind } from './lib';

/*
  Interactivo 4 de m05-l14: intervalo de confianza por inversión de un test de permutación.
  Pregunta: ¿qué efectos aditivos δ0 son compatibles con los datos, según un test de permutación?
  Modelo de efecto aditivo: Y_i(1) = Y_i(0) + δ para todos los sujetos. Si δ = δ0, los datos ajustados y'_i = y_i − δ0·W_i
  (se resta δ0 a los tratados) son los resultados bajo control y satisfacen la nula aguda: las etiquetas son intercambiables.
  Se hace un test de permutación sobre y' con B = 1999 asignaciones aleatorias fijas (números aleatorios comunes para todos los
  δ0) y p(δ0) = (1 + #{|T*| ≥ |T_obs(δ0)|})/(B + 1). Intervalo del 95 %: {δ0 : p(δ0) > 0.05}.
  Izquierda: los datos ajustados (el punto naranja hueco es el dato original, el relleno el ajustado) y la distribución de
  permutación en δ0. Derecha: la curva p(δ), la región p > 0.05 y, debajo, el intervalo t de Welch para comparar.
*/

const B = 1999;
const N1 = 8;
const N0 = 8;
const N = N1 + N0;
const ALPHA = 0.05;
const D_LO = -45;
const D_HI = 30;
const STEP = 0.5;
const GRID = Array.from({ length: Math.round((D_HI - D_LO) / STEP) + 1 }, (_, i) => D_LO + i * STEP);
const C_A = 'var(--viz-1)';
const C_B = 'var(--viz-2)';
const C_CI = 'var(--viz-6)';
const C_T = 'var(--viz-7)';
const C_EXT = 'var(--viz-8)';
const NBIN = 30;
const KEYS = ['moderate', 'outlier'];

/** Asignaciones aleatorias fijas: índices de los N1 «tratados» en cada una de las B permutaciones. */
const PERMS = (() => {
  const g = rng(8128);
  const idx = Int32Array.from({ length: N }, (_, i) => i);
  const out = new Int32Array(B * N1);
  for (let b = 0; b < B; b++) {
    partialShuffle(idx, N1, g);
    for (let i = 0; i < N1; i++) out[b * N1 + i] = idx[i];
  }
  return out;
})();

const inB = new Uint8Array(N);
const tmpA = new Float64Array(N0);
const tmpB = new Float64Array(N1);
const med = (a: Float64Array) => {
  const n = a.length;
  for (let i = 1; i < n; i++) {
    const v = a[i];
    let j = i - 1;
    while (j >= 0 && a[j] > v) {
      a[j + 1] = a[j];
      j--;
    }
    a[j + 1] = v;
  }
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
};

/** Estadístico «grupo B menos grupo A» (medias o medianas) de los datos ajustados bajo la asignación `treatedIdx` (o la observada). */
function statAt(kind: StatKind, yadj: Float64Array, b: number): number {
  inB.fill(0);
  if (b < 0) for (let i = N0; i < N; i++) inB[i] = 1;
  else for (let i = 0; i < N1; i++) inB[PERMS[b * N1 + i]] = 1;
  let ia = 0;
  let ib = 0;
  for (let i = 0; i < N; i++) {
    if (inB[i]) tmpB[ib++] = yadj[i];
    else tmpA[ia++] = yadj[i];
  }
  if (kind === 'mean') {
    let sa = 0;
    let sb = 0;
    for (let i = 0; i < N0; i++) sa += tmpA[i];
    for (let i = 0; i < N1; i++) sb += tmpB[i];
    return sb / N1 - sa / N0;
  }
  return med(tmpB) - med(tmpA);
}

function adjust(y: number[], delta: number): Float64Array {
  const out = new Float64Array(N);
  for (let i = 0; i < N; i++) out[i] = y[i] - (i >= N0 ? delta : 0);
  return out;
}

/** p bilateral = 2·min(p_≥, p_≤) (con tope 1); {p > α} equivale a que los dos valores p unilaterales superen α/2. */
function pAt(kind: StatKind, y: number[], delta: number): { p: number; obs: number; stats: Float64Array; upper: boolean } {
  const ya = adjust(y, delta);
  const obs = statAt(kind, ya, -1);
  const stats = new Float64Array(B);
  let ge = 0;
  let le = 0;
  for (let b = 0; b < B; b++) {
    const v = statAt(kind, ya, b);
    stats[b] = v;
    if (v >= obs - 1e-9) ge++;
    if (v <= obs + 1e-9) le++;
  }
  const pge = (1 + ge) / (B + 1);
  const ple = (1 + le) / (B + 1);
  return { p: Math.min(1, 2 * Math.min(pge, ple)), obs, stats, upper: pge <= ple };
}

export default function PermutationCiInversion({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState('moderate');
  const [kind, setKind] = useState<StatKind>('mean');
  const [delta, setDelta] = useState(0);
  const [refA, wA] = useWidth<HTMLDivElement>(400, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(400, 260);
  const [refC, wC] = useWidth<HTMLDivElement>(400, 260);
  const dragging = useRef(false);

  const ds = DATASETS.find((d) => d.key === key)!;
  const y = useMemo(() => [...ds.control, ...ds.treated], [ds]);
  const dObs = mean(ds.treated) - mean(ds.control);
  const mObs = useMemo(() => {
    const a = Float64Array.from(ds.control);
    const b = Float64Array.from(ds.treated);
    return med(b) - med(a);
  }, [ds]);
  const estimate = kind === 'mean' ? dObs : mObs;

  const curve = useMemo(() => GRID.map((d) => pAt(kind, y, d).p), [kind, y]);
  const cur = useMemo(() => pAt(kind, y, delta), [kind, y, delta]);

  /* intervalo: hull de la región p > α, con interpolación lineal en los cruces */
  const ci = useMemo(() => {
    let first = -1;
    let last = -1;
    for (let i = 0; i < GRID.length; i++) if (curve[i] > ALPHA) {
      if (first < 0) first = i;
      last = i;
    }
    if (first < 0) return null;
    const cross = (i0: number, i1: number) => {
      const f = (ALPHA - curve[i0]) / (curve[i1] - curve[i0]);
      return GRID[i0] + f * (GRID[i1] - GRID[i0]);
    };
    const lo = first > 0 ? cross(first - 1, first) : GRID[0];
    const hi = last < GRID.length - 1 ? cross(last, last + 1) : GRID[GRID.length - 1];
    let contiguous = true;
    for (let i = first; i <= last; i++) if (curve[i] <= ALPHA) contiguous = false;
    return { lo, hi, contiguous };
  }, [curve]);

  const tci = useMemo(() => {
    const v1 = variance(ds.control) / N0;
    const v2 = variance(ds.treated) / N1;
    const se = Math.sqrt(v1 + v2);
    const nu = (v1 + v2) ** 2 / ((v1 * v1) / (N0 - 1) + (v2 * v2) / (N1 - 1));
    const t = tQuantile(0.975, nu);
    return { lo: dObs - t * se, hi: dObs + t * se };
  }, [ds, dObs]);

  /* ---------- paneles ---------- */
  const lo = Math.min(...y) - 6;
  const hi = Math.max(...y) + 6;
  const yadj = adjust(y, delta);
  const hA = narrow ? 150 : 168;
  const mA = { l: 12, r: 12, t: 10, b: 32 };
  const aLo = Math.min(lo, ...Array.from(yadj)) - 3;
  const aHi = Math.max(hi, ...Array.from(yadj)) + 3;
  const sxA = scaleOf(aLo, aHi, mA.l, wA - mA.r);
  const rows = [mA.t + (hA - mA.t - mA.b) * 0.28, mA.t + (hA - mA.t - mA.b) * 0.76];

  const hB = narrow ? 170 : 186;
  const mB = { l: 12, r: 12, t: 12, b: 38 };
  const maxAbs = useMemo(() => {
    let m = Math.abs(cur.obs);
    for (let i = 0; i < B; i++) m = Math.max(m, Math.abs(cur.stats[i]));
    return Math.max(5, Math.ceil((m * 1.05) / 5) * 5);
  }, [cur]);
  const sxB = scaleOf(-maxAbs, maxAbs, mB.l, wB - mB.r);
  const bwid = (2 * maxAbs) / NBIN;
  const hist = useMemo(() => {
    const ext = new Float64Array(NBIN);
    const oth = new Float64Array(NBIN);
    for (let i = 0; i < B; i++) {
      const v = cur.stats[i];
      const k = Math.min(NBIN - 1, Math.max(0, Math.floor((v + maxAbs) / bwid)));
      if (cur.upper ? v >= cur.obs - 1e-9 : v <= cur.obs + 1e-9) ext[k]++;
      else oth[k]++;
    }
    return { ext, oth };
  }, [cur, maxAbs, bwid]);
  let hmax = 1;
  for (let k = 0; k < NBIN; k++) hmax = Math.max(hmax, hist.ext[k] + hist.oth[k]);
  const syB = scaleOf(0, hmax * 1.1, hB - mB.b, mB.t);
  const bars: ReactNode[] = [];
  for (let k = 0; k < NBIN; k++) {
    const x0 = sxB(-maxAbs + k * bwid);
    const x1 = sxB(-maxAbs + (k + 1) * bwid);
    const yo = syB(hist.oth[k]);
    const ye = syB(hist.oth[k] + hist.ext[k]);
    if (hist.oth[k]) bars.push(<rect key={`o${k}`} x={x0 + 0.5} y={yo} width={Math.max(0.5, x1 - x0 - 1)} height={syB(0) - yo} fill={C_A} fillOpacity={0.55} />);
    if (hist.ext[k]) bars.push(<rect key={`e${k}`} x={x0 + 0.5} y={ye} width={Math.max(0.5, x1 - x0 - 1)} height={yo - ye} fill={C_EXT} fillOpacity={0.85} />);
  }

  /* curva p(δ) */
  const hC = narrow ? 290 : 392;
  const mC = { l: 40, r: 14, t: 14, b: 40 };
  const sxC = scaleOf(D_LO, D_HI, mC.l, wC - mC.r);
  const invC = invScaleOf(D_LO, D_HI, mC.l, wC - mC.r);
  const syC = scaleOf(-0.16, 1.03, hC - mC.b, mC.t);
  const ticksC = [0, 0.05, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: v === 0 ? undefined : v === 0.05 ? '0.05' : String(v) }));

  const setFromEvent = (e: RPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * wC;
    setDelta(Math.round(Math.max(D_LO, Math.min(D_HI, invC(px))) * 2) / 2);
  };
  const svgProps = {
    onPointerDown: (e: RPointerEvent<SVGSVGElement>) => {
      dragging.current = true;
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      setFromEvent(e);
    },
    onPointerMove: (e: RPointerEvent<SVGSVGElement>) => {
      if (dragging.current) setFromEvent(e);
    },
    onPointerUp: () => {
      dragging.current = false;
    },
    onPointerCancel: () => {
      dragging.current = false;
    },
    style: { display: 'block', maxWidth: '100%', cursor: 'ew-resize', touchAction: 'pan-y' },
  };

  const reject = cur.p <= ALPHA;
  const reset = () => {
    setKey('moderate');
    setKind('mean');
    setDelta(0);
  };
  const message = reject
    ? `Con $\\delta_0 = ${f2(delta, 1)}$ se rechaza ($p = ${f2(cur.p, 4)}$): ese efecto no es compatible con los datos. La cola roja (la del lado del observado), duplicada, es el valor p.`
    : `Con $\\delta_0 = ${f2(delta, 1)}$ no se rechaza ($p = ${f2(cur.p, 3)}$): restando ese efecto a los tratados, las etiquetas quedan intercambiables. Pertenece al intervalo.`;

  const messageEn = reject
    ? `At $\\delta_0 = ${f2(delta, 1)}$ reject ($p = ${f2(cur.p, 4)}$): this effect is incompatible with the data. The red tail on the observed side, doubled, is the p-value.`
    : `At $\\delta_0 = ${f2(delta, 1)}$ do not reject ($p = ${f2(cur.p, 3)}$): after subtracting this effect from treated observations, labels are exchangeable. It lies in the interval.`;
  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag over the curve (or use the slider) to change $\\delta_0$: orange points shift and the permutation distribution is recalculated. The interval is where the curve exceeds 0.05. Compare with $t$ and try the median and outlier." : "Arrastra sobre la curva (o usa el deslizador) para cambiar $\\delta_0$: los puntos naranjas se desplazan y la distribución de permutación se recalcula. El intervalo es la zona donde la curva queda por encima de 0.05. Compáralo con el $t$ y prueba la mediana y el atípico."}
      controls={
        <>
          <Segmented label={en ? "Data" : "Datos"} value={key} options={KEYS.map((k) => ({ value: k, label: en ? ({ moderate: "Moderate effect", null: "No effect", outlier: "With an outlier" } as Record<string, string>)[k] : DATASETS.find((d) => d.key === k)!.label }))} onChange={(v) => setKey(v)} />
          <Segmented label={en ? "Statistic" : "Estadístico"} value={kind} options={[{ value: 'mean', label: (en ? "Mean difference" : 'Dif. de medias') }, { value: 'median', label: (en ? "Median difference" : 'Dif. de medianas') }]} onChange={(v) => setKind(v as StatKind)} />
          <Slider label={en ? "Hypothetical effect $\\delta_0$" : "Efecto hipotético $\\delta_0$"} value={delta} min={D_LO} max={D_HI} step={STEP} onChange={setDelta} format={(v) => f2(v, 1)} color={C_B} />
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? "Estimate" : "Estimación"} ${kind === 'mean' ? (en ? "(mean difference)" : '(diferencia de medias)') : (en ? "(median difference)" : '(diferencia de medianas)')}`} value={f2(estimate, 1)} />
          <Readout label={en ? "Permutation p-value at $\\delta_0$" : "Valor p de permutación en $\\delta_0$"} value={f2(cur.p, 4)} emphasis color={reject ? C_EXT : C_CI} />
          <Readout label={en ? "Permutation interval (95%)" : "Intervalo de permutación (95 %)"} value={ci ? `[${f2(ci.lo, 1)},  ${f2(ci.hi, 1)}]${ci.contiguous ? '' : (en ? " (disconnected)" : ' (no conexo)')}` : (en ? "empty" : 'vacío')} emphasis color={C_CI} />
          <Readout label={en ? "Welch $t$ interval (95%)" : "Intervalo $t$ de Welch (95 %)"} value={`[${f2(tci.lo, 1)},  ${f2(tci.hi, 1)}]`} color={C_T} />
          <Readout label={en ? "Does it contain 0 (null effect)?" : "¿Contiene el 0 (efecto nulo)?"} value={ci && ci.lo <= 0 && ci.hi >= 0 ? (en ? "yes: not significant at 5%" : 'sí: no significativo al 5 %') : (en ? "no: significant at 5%" : 'no: significativo al 5 %')} />
          <Callout tone={reject ? 'warn' : 'good'}>
            <RichText text={en ? messageEn : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`${en ? "Adjusted data" : "Datos ajustados"} $y' = y - \\delta_0 W$ ${en ? "with" : "con"} $\\delta_0 = ${f2(delta, 1)}$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={scaleOf(0, 1, hA - mA.b, mA.t)} xTicks={linearTicks(aLo, aHi, 6)} yTicks={[]} xLabel={en ? "adjusted task time (s)" : "tiempo de tarea ajustado (s)"} ariaLabel={en ? "Dot plot of data with the hypothetical effect subtracted from the treated group" : "Diagrama de puntos de los datos con el efecto hipotético restado al grupo tratado"}>
              {ds.treated.map((v, i) => (
                <g key={`ghost${i}`}>
                  <circle cx={sxA(v)} cy={rows[1]} r={5} fill="none" stroke={C_B} strokeOpacity={0.45} strokeWidth={1.2} strokeDasharray="2 2" />
                </g>
              ))}
              {ds.control.map((v, i) => (
                <circle key={`c${i}`} cx={sxA(v)} cy={rows[0]} r={5.6} fill={C_A} fillOpacity={0.85} stroke="var(--viz-surface)" strokeWidth={1.1} />
              ))}
              {ds.treated.map((v, i) => (
                <circle key={`t${i}`} cx={sxA(v - delta)} cy={rows[1]} r={5.6} fill={C_B} fillOpacity={0.9} stroke="var(--viz-surface)" strokeWidth={1.1} style={{ transition: 'cx 0.12s' }} />
              ))}
              <line x1={sxA(mean(ds.control))} x2={sxA(mean(ds.control))} y1={rows[0] - 15} y2={rows[0] + 15} stroke={C_A} strokeWidth={2.4} strokeLinecap="round" />
              <line x1={sxA(mean(ds.treated) - delta)} x2={sxA(mean(ds.treated) - delta)} y1={rows[1] - 15} y2={rows[1] + 15} stroke={C_B} strokeWidth={2.4} strokeLinecap="round" />
              <SvgText x={mA.l + 2} y={rows[0] - 14} color={C_A} size={11}>control</SvgText>
              <SvgText x={mA.l + 2} y={rows[1] - 14} color={C_B} size={11}>tratamiento ajustado</SvgText>
            </Frame>
          </div>
          <div style={{ ...panelTitle, marginTop: '0.35rem' }}>
            <RichText text={`${en ? "Permutation distribution of" : "Distribución de permutación de"} $T^*$ ${en ? "at" : "en"} $\\delta_0$ (${B} ${en ? "assignments" : "asignaciones"})`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(-maxAbs, maxAbs, 6)} yTicks={[]} xLabel={en ? "statistic with shuffled labels" : "estadístico con etiquetas barajadas"} ariaLabel={en ? "Histogram of adjusted-data statistic with shuffled labels and observed value" : "Histograma del estadístico de los datos ajustados con etiquetas barajadas y valor observado"}>
              {bars}
              <line x1={sxB(cur.obs)} x2={sxB(cur.obs)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={2} strokeDasharray="5 3" />
              <SvgText x={sxB(cur.obs) + (cur.obs > 0 ? -5 : 5)} y={mB.t + 11} anchor={cur.obs > 0 ? 'end' : 'start'} color="var(--ink)" size={10.5}>observado</SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Permutation p-value versus hypothetical effect $\\delta_0$ (drag)" : "Valor p de permutación frente al efecto hipotético $\\delta_0$ (arrastra)"} />
          </div>
          <div ref={refC} style={{ minWidth: 0 }}>
            <Frame width={wC} height={hC} m={mC} sx={sxC} sy={syC} xTicks={linearTicks(D_LO, D_HI, 7)} yTicks={ticksC} xLabel={en ? "hypothetical effect δ₀ (s, treatment − control)" : "efecto hipotético δ₀ (s, tratamiento − control)"} ariaLabel={en ? "Permutation p-value versus hypothetical effect, with confidence interval where p exceeds 0.05" : "Valor p de permutación en función del efecto hipotético, con el intervalo de confianza donde p supera 0.05"} svgProps={svgProps}>
              {ci && <rect x={sxC(ci.lo)} y={mC.t} width={Math.max(0, sxC(ci.hi) - sxC(ci.lo))} height={syC(0) - mC.t} fill={C_CI} fillOpacity={0.13} />}
              <line x1={mC.l} x2={wC - mC.r} y1={syC(ALPHA)} y2={syC(ALPHA)} stroke={C_EXT} strokeWidth={1.6} strokeDasharray="5 3" />
              <line x1={sxC(estimate)} x2={sxC(estimate)} y1={mC.t} y2={syC(0)} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
              <path d={linePath(GRID, curve, sxC, syC)} fill="none" stroke="var(--ink)" strokeWidth={2.2} />
              <line x1={sxC(delta)} x2={sxC(delta)} y1={mC.t} y2={syC(-0.16)} stroke={C_B} strokeWidth={1.6} />
              <circle cx={sxC(delta)} cy={syC(cur.p)} r={6} fill={C_B} stroke="var(--viz-surface)" strokeWidth={1.5} />
              {ci && <line x1={sxC(ci.lo)} x2={sxC(ci.hi)} y1={syC(-0.045)} y2={syC(-0.045)} stroke={C_CI} strokeWidth={5} strokeLinecap="round" />}
              <line x1={sxC(tci.lo)} x2={sxC(tci.hi)} y1={syC(-0.115)} y2={syC(-0.115)} stroke={C_T} strokeWidth={5} strokeLinecap="round" />
              <SvgText x={wC - mC.r - 4} y={syC(ALPHA) - 5} anchor="end" color={C_EXT} size={10.5}>p = 0.05</SvgText>
              <SvgText x={sxC(estimate) + 5} y={mC.t + 12} color="var(--ink-2)" size={10.5}>estimación</SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: `$p(\\delta_0)$ ${en ? "permutation" : "de permutación"}`, color: 'var(--ink)', kind: 'line' },
                { label: (en ? "permutation interval" : 'intervalo de permutación'), color: C_CI, kind: 'line' },
                { label: (en ? "Welch $t$ interval" : 'intervalo $t$ de Welch'), color: C_T, kind: 'line' },
                { label: (en ? "your $\\delta_0$" : 'tu $\\delta_0$'), color: C_B, kind: 'dot' },
              ]}
            />
          </div>
          <div style={{ ...panelTitle, marginTop: '0.2rem', color: 'var(--ink-3)' }}>
            <RichText text={en ? `Two-sided p-value $p(\\delta_0) = 2\\min(p_\\ge, p_\\le)$: the interval is where both tails exceed 0.025.` : `Valor p bilateral $p(\\delta_0) = 2\\min(p_\\ge, p_\\le)$: el intervalo es donde las dos colas superan 0.025.`} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
