import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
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
  logAnglePdf,
  logCosTail,
  fromLog10,
  supNum,
  type Tick,
} from './lib';

/*
  Interactivo 2 de m04-l22: ángulos entre vectores aleatorios.
  Pregunta: ¿qué ángulo forman dos direcciones al azar en ℝ^d y cuántas direcciones casi ortogonales caben?
  Izquierda: 80 vectores gaussianos (3160 pares); histograma de los ángulos con la densidad exacta sin^{d−2}θ / W_d y
  la franja |cos θ| < t sombreada. Derecha (escala logarítmica): el número N de vectores con |cos| < t dos a dos cuya
  existencia garantiza el método probabilístico (N(N − 1)/2 · P(|⟨u, v⟩| ≥ t) < 1, con la ley exacta del coseno)
  frente a los d que caben exactamente ortogonales.
*/

const D_LIST = [2, 3, 5, 10, 20, 50, 100, 200, 384, 500, 768, 1000, 2000, 4096, 5000, 10000];
const START = D_LIST.indexOf(100);
const M = 80;
const DEG = 180 / Math.PI;

/** log10 del mayor N entero con N(N − 1)/2 · p < 1, dado log p (natural); para N enorme, la aproximación continua. */
function log10N(logp: number): number {
  const L = Math.log(8) - logp;
  if (L > 60) return (L / 2 - Math.LN2) / Math.LN10;
  const N = (1 + Math.sqrt(1 + Math.exp(L))) / 2;
  return N < 1e6 ? Math.log10(Math.max(1, Math.ceil(N) - 1)) : Math.log10(N);
}

export default function RandomAngles({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [di, setDi] = useState(START);
  const [t, setT] = useState(0.1);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 220);
  const d = D_LIST[di];

  // 80 vectores gaussianos normalizados y los cosenos de sus 3160 pares
  const cosines = useMemo(() => {
    const r = rng(4242 * seed + d);
    const V = new Float64Array(M * d);
    for (let i = 0; i < M; i++) {
      let s = 0;
      for (let j = 0; j < d; j++) {
        const z = r.normal();
        V[i * d + j] = z;
        s += z * z;
      }
      const inv = 1 / Math.sqrt(s);
      for (let j = 0; j < d; j++) V[i * d + j] *= inv;
    }
    const out = new Float64Array((M * (M - 1)) / 2);
    let k = 0;
    for (let a = 0; a < M; a++)
      for (let b = a + 1; b < M; b++) {
        let s = 0;
        const oa = a * d;
        const ob = b * d;
        for (let j = 0; j < d; j++) s += V[oa + j] * V[ob + j];
        out[k++] = Math.max(-1, Math.min(1, s));
      }
    return out;
  }, [d, seed]);

  const P = cosines.length;
  const stats = useMemo(() => {
    let sa = 0;
    let sc2 = 0;
    let inside = 0;
    for (const c of cosines) {
      sa += Math.acos(c) * DEG;
      sc2 += c * c;
      if (Math.abs(c) < t) inside++;
    }
    return { meanAngle: sa / P, sdCos: Math.sqrt(sc2 / P), inside: inside / P };
  }, [cosines, t, P]);
  const pExact = 1 - Math.exp(logCosTail(d, t));
  const lN = log10N(logCosTail(d, t));

  /* ---------- panel A: histograma de ángulos ---------- */
  const BINS = 120;
  const angles = useMemo(() => cosines.map((c) => Math.acos(c) * DEG), [cosines]);
  const counts = useMemo(() => binCounts(angles, 0, 180, BINS), [angles]);
  const thGrid = useMemo(() => Array.from({ length: 721 }, (_, i) => (180 * i) / 720), []);
  const pdf = useMemo(() => thGrid.map((th) => (d === 2 ? 1 / 180 : Math.exp(logAnglePdf(th / DEG, d)) / DEG)), [thGrid, d]);
  let histMax = 0;
  for (const c of counts) histMax = Math.max(histMax, c / (P * 1.5));
  const pdfMax = Math.max(...pdf);
  const yTop = Math.max(histMax, Math.min(pdfMax, histMax * 2.6 + 0.004), 1 / 150) * 1.12;
  const hA = narrow ? 240 : 290;
  const mA = { l: 46, r: 12, t: 16, b: 36 };
  const sxA = scaleOf(0, 180, mA.l, wA - mA.r);
  const syA = scaleOf(0, yTop, hA - mA.b, mA.t);
  const bars = histBars(counts, 0, 180, P, sxA, syA);
  const aLo = Math.acos(t) * DEG;
  const aHi = 180 - aLo;
  const yTicksA = linearTicks(0, yTop, 4, (v) => (v === 0 ? '0' : v < 0.01 ? v.toFixed(3) : String(Number(v.toPrecision(3)))));

  /* ---------- panel B: cuántos vectores casi ortogonales caben ---------- */
  const lx = useMemo(() => Array.from({ length: 241 }, (_, i) => Math.log10(2) + ((4 - Math.log10(2)) * i) / 240), []);
  const curveN = useMemo(() => lx.map((l) => log10N(logCosTail(10 ** l, t))), [lx, t]);
  const top = Math.max(4.4, Math.ceil(Math.max(...curveN) * 1.08));
  const cross = useMemo(() => {
    // primer d entero con N > d: se localiza en la rejilla y se afina por bisección en enteros
    for (let i = 0; i < lx.length; i++)
      if (curveN[i] > lx[i]) {
        let a = Math.max(2, Math.floor(10 ** (i > 0 ? lx[i - 1] : lx[0])));
        let b = Math.ceil(10 ** lx[i]);
        const ok = (dd: number) => log10N(logCosTail(dd, t)) > Math.log10(dd);
        if (!ok(b)) return lx[i];
        while (b - a > 1) {
          const m = Math.floor((a + b) / 2);
          if (ok(m)) b = m;
          else a = m;
        }
        return Math.log10(b);
      }
    return NaN;
  }, [lx, curveN]);
  const hB = narrow ? 230 : 290;
  const mB = { l: 46, r: 12, t: 16, b: 36 };
  const sxB = scaleOf(Math.log10(2), 4, mB.l, wB - mB.r);
  const syB = scaleOf(0, top, hB - mB.b, mB.t);
  const every = top > 40 ? 20 : top > 20 ? 10 : top > 10 ? 4 : top > 6 ? 2 : 1;
  const yTicksB: Tick[] = [];
  for (let k = 0; k <= top; k += every) yTicksB.push({ v: k, label: k <= 3 ? String(10 ** k) : `10${supNum(k)}` });

  const reset = () => {
    setDi(START);
    setT(0.1);
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Raise $d$ and see angles cluster at $90°$. Then move threshold $t$: on the right, the curve crosses $N = d$ and beyond it many more nearly orthogonal than orthogonal vectors fit." : "Sube $d$ y mira cómo los ángulos se apilan en $90°$. Después mueve el umbral $t$: a la derecha, la curva cruza la recta $N = d$ y a partir de ahí caben muchos más vectores casi ortogonales que ortogonales."}
      controls={
        <>
          <Slider label={en ? "Dimension $d$" : "Dimensión $d$"} value={di} min={0} max={D_LIST.length - 1} step={1} onChange={setDi} format={() => intFmt(d)} />
          <Slider label={en ? "Threshold $t$ for $\\abs{\\cos\\theta}$" : "Umbral $t$ para $\\abs{\\cos\\theta}$"} value={t} min={0.05} max={0.5} step={0.01} onChange={setT} format={(v) => num(v, 2)} color="var(--viz-3)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New 80 vectors" : "Otros 80 vectores"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean angle between pairs (simulated)" : "Ángulo medio entre pares (simulado)"} value={`${num(stats.meanAngle, 2)}°`} emphasis color="var(--viz-1)" />
          <Readout label={en ? "Standard deviation of $\\cos\\theta$: simulated / $1/\\sqrt d$" : "Desviación típica de $\\cos\\theta$: simulada / $1/\\sqrt d$"} value={`${num(stats.sdCos, 4)} / ${num(1 / Math.sqrt(d), 4)}`} />
          <Readout label={en ? "Pairs with $\\abs{\\cos\\theta} < t$: simulated / exact" : "Pares con $\\abs{\\cos\\theta} < t$: simulados / exacto"} value={`${pct(stats.inside, 1)} / ${pct(pExact, 1)}`} color="var(--viz-3)" />
          <Readout label={en ? "Vectors fitting with pairwise $\\abs{\\cos} < t$ (guaranteed)" : "Vectores con $\\abs{\\cos} < t$ dos a dos que caben (garantizados)"} value={lN < 5 ? intFmt(Math.floor(10 ** lN + 1e-9)) : fromLog10(lN)} emphasis color="var(--viz-5)" />
          <Readout label={en ? "Compared with $d$ exactly orthogonal vectors" : "Frente a los $d$ ortogonales exactos"} value={lN - Math.log10(d) > 0 ? `${fromLog10(lN - Math.log10(d))} ${en ? "times more" : "veces más"}` : (en ? "still fewer than d" : 'todavía menos que d')} />
        </>
      }
    >
      <div style={twoCols(narrow, 1.2)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`${en ? "Angles among" : "Ángulos entre"} ${M} ${en ? "random vectors in" : "vectores al azar de"} $\\R^{${d}}$ (${intFmt(P)} ${en ? "pairs" : "pares"})`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={[0, 30, 60, 90, 120, 150, 180].map((v) => ({ v, label: `${v}°` }))} yTicks={yTicksA} xLabel={en ? "angle θ between two vectors" : "ángulo θ entre dos vectores"} ariaLabel={en ? "Histogram of angles between random-vector pairs with exact density" : "Histograma de los ángulos entre pares de vectores aleatorios con la densidad exacta"}>
              <rect x={sxA(aLo)} y={mA.t} width={Math.max(1, sxA(aHi) - sxA(aLo))} height={hA - mA.b - mA.t} fill="var(--viz-3)" fillOpacity={0.13} />
              {bars.map((b, i) => (
                <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill="var(--viz-1)" opacity={0.6} />
              ))}
              <path d={linePath(thGrid, pdf.map((y) => Math.min(y, yTop * 1.5)), sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.7} />
              <SvgText x={sxA(aHi) + 4} y={mA.t + 12} color="var(--viz-3)">
                |cos θ| &lt; {num(t, 2)}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "simulated angles" : 'ángulos simulados'), color: 'var(--viz-1)', kind: 'area' },
                { label: (en ? "exact density $\\propto \\sin^{d-2}\\theta$" : 'densidad exacta $\\propto \\sin^{d-2}\\theta$'), color: 'var(--ink-2)', kind: 'line' },
                { label: (en ? "band $\\abs{\\cos\\theta} < t$" : 'franja $\\abs{\\cos\\theta} < t$'), color: 'var(--viz-3)', kind: 'area' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `How many vectors with pairwise $\\abs{\\cos} < ${num(t, 2)}$ fit in $\\R^d$?` : `¿Cuántos vectores con $\\abs{\\cos} < ${num(t, 2)}$ dos a dos caben en $\\R^d$?`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={logTicks(Math.log10(2), 4)} yTicks={yTicksB} xLabel={en ? "dimension d (logarithmic scale)" : "dimensión d (escala logarítmica)"} ariaLabel={en ? "Number of nearly orthogonal vectors that fit versus dimension" : "Número de vectores casi ortogonales que caben frente a la dimensión"}>
              <path d={linePath(lx, lx, sxB, syB)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="6 4" />
              <path d={linePath(lx, curveN, sxB, syB)} fill="none" stroke="var(--viz-5)" strokeWidth={2.6} />
              {Number.isFinite(cross) && (
                <>
                  <line x1={sxB(cross)} x2={sxB(cross)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-5)" strokeWidth={1} strokeDasharray="2 3" />
                  <SvgText x={sxB(cross) + (cross > 3.2 ? -4 : 4)} y={mB.t + 12} anchor={cross > 3.2 ? 'end' : 'start'} color="var(--viz-5)">
                    {`N > d ${en ? "from" : "desde"} d ≈ ${intFmt(10 ** cross)}`}
                  </SvgText>
                </>
              )}
              <line x1={sxB(Math.log10(d))} x2={sxB(Math.log10(d))} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.2} strokeOpacity={0.55} />
              <circle cx={sxB(Math.log10(d))} cy={syB(lN)} r={4.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "guaranteed by the probabilistic method" : 'garantizados por el método probabilístico'), color: 'var(--viz-5)', kind: 'line' },
                { label: (en ? "$N = d$ (exactly orthogonal)" : '$N = d$ (ortogonales exactos)'), color: 'var(--ink-2)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
