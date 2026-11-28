import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Polygon, Slider, Segmented, Button, Readout, Callout, Legend, RichText, rng, useNarrow, type Vec2 } from '@/widgets/kit';
import { AxesGrid, PlotText, niceTicks, num, sci, useMounted, goeTridiag, sturmCount, semicircleCdf, semicirclePdf, type Rng } from './lib';

/*
  Interactivo 2 de m06-l23 (diseño: hessian-index-histogram): índice de los puntos críticos.
  Pregunta: en alta dimensión, ¿los puntos críticos de pérdida alta son mínimos malos o sillas?
  Modo «campo aleatorio»: en un campo gaussiano isótropo (Bray y Dean, 2007), el hessiano en un punto crítico de altura ε
  es una matriz GOE desplazada por m(ε) = 3(1 − 2ε). Se muestrean puntos a alturas al azar y se dibuja su índice
  α = fracción de autovalores negativos (conteo de Sturm sobre la forma tridiagonal de Dumitriu y Edelman) frente a ε.
  Modo «red lineal»: todos los puntos críticos de f(U) = ‖UUᵀ − M‖²_F, U ∈ R^{n×k}, enumerados de forma exacta:
  uno por cada subconjunto S de autovectores con |S| ≤ k; índice Σ_{i∈S} #{j ∉ S : λ_j > λ_i} + (k − |S|)(n − |S|).
*/

type Mode = 'field' | 'linear';
const NS = ['5', '20', '100', '400'] as const;
type NStr = (typeof NS)[number];
const NPTS = 140;
const C_PT = 'var(--viz-1)';
const C_SEL = 'var(--viz-2)';
const C_TH = 'var(--ink-2)';
const C_MIN = 'var(--viz-3)';
const shift = (eps: number) => 3 * (1 - 2 * eps);
const fmtP = (p: number) => (p >= 0.01 ? num(p, 3) : sci(p, 1));

interface FieldPt {
  eps: number;
  alpha: number;
  a: number[];
  b: number[];
}

/** autovalores de la tridiagonal por bisección con conteos de Sturm */
function tridiagEigs(a: number[], b: number[]): number[] {
  const n = a.length;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const r = (i > 0 ? Math.abs(b[i - 1]) : 0) + (i < n - 1 ? Math.abs(b[i]) : 0);
    lo = Math.min(lo, a[i] - r);
    hi = Math.max(hi, a[i] + r);
  }
  const out: number[] = [];
  for (let j = 0; j < n; j++) {
    let l = lo;
    let h = hi;
    for (let it = 0; it < 48; it++) {
      const m = (l + h) / 2;
      if (sturmCount(a, b, m) > j) h = m;
      else l = m;
    }
    out.push((l + h) / 2);
  }
  return out;
}

function sampleField(n: number, seed: number): FieldPt[] {
  const R: Rng = rng(seed);
  const pts: FieldPt[] = [];
  for (let i = 0; i < NPTS; i++) {
    const eps = R.uniform();
    const { a, b } = goeTridiag(R, n);
    const m = shift(eps);
    const as = a.map((v) => v + m);
    pts.push({ eps, alpha: sturmCount(as, b, 0) / n, a: as, b });
  }
  return pts;
}

/** P(índice 0) a la altura ε, por Monte Carlo */
function probMin(n: number, eps: number, trials: number, seed: number): number {
  const R = rng(seed);
  const m = shift(eps);
  let c = 0;
  for (let t = 0; t < trials; t++) {
    const { a, b } = goeTridiag(R, n);
    if (sturmCount(a.map((v) => v + m), b, 0) === 0) c++;
  }
  return c / trials;
}

interface LinPt {
  S: number[];
  loss: number;
  index: number;
  alpha: number;
}

function linearPoints(n: number, k: number, rho: number): { pts: LinPt[]; lam: number[] } {
  const lam = Array.from({ length: n }, (_, i) => rho ** i);
  const tot = lam.reduce((s, v) => s + v * v, 0);
  const pts: LinPt[] = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    const S: number[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) S.push(i);
    if (S.length > k) continue;
    const out = lam.map((_, j) => j).filter((j) => !S.includes(j));
    let idx = (k - S.length) * out.length;
    for (const i of S) idx += out.filter((j) => lam[j] > lam[i]).length;
    const loss = out.reduce((s, j) => s + lam[j] * lam[j], 0) / tot;
    pts.push({ S, loss, index: idx, alpha: idx / (n * k) });
  }
  return { pts, lam };
}

export default function CriticalIndex({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const [mode, setMode] = useState<Mode>('field');
  const [nStr, setNStr] = useState<NStr>('100');
  const [seed, setSeed] = useState(7);
  const [sel, setSel] = useState(-1);
  const [nl, setNl] = useState(7);
  const [kl, setKl] = useState(2);
  const [rho, setRho] = useState(0.8);
  const n = Number(nStr);

  const field = useMemo(() => (mounted ? sampleField(n, seed) : []), [mounted, n, seed]);
  const lin = useMemo(() => linearPoints(nl, kl, rho), [nl, kl, rho]);

  const linSel = sel >= 0 && sel < lin.pts.length ? sel : lin.pts.findIndex((p) => p.S.length === kl && p.S.every((v, i) => v === i));
  const lp = lin.pts[linSel] ?? lin.pts[0];

  const pickNearest = (p: Vec2) => {
    const pts = mode === 'field' ? field.map((q) => [q.alpha, q.eps]) : lin.pts.map((q) => [q.alpha, q.loss]);
    let best = -1;
    let bd = Infinity;
    pts.forEach((q, i) => {
      const dd = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    });
    if (best >= 0) setSel(best);
  };

  const pickInitial = (pts: FieldPt[]) => {
    let best = 0;
    pts.forEach((q, i) => {
      if (Math.abs(q.eps - 0.45) < Math.abs(pts[best].eps - 0.45)) best = i;
    });
    return best;
  };

  const reset = () => {
    setMode('field');
    setNStr('100');
    setSeed(7);
    setSel(-1);
    setNl(7);
    setKl(2);
    setRho(0.8);
  };

  // la primera vez (sel = −1), el punto más cercano a media altura
  const fieldIdx = mode === 'field' && field.length ? (sel >= 0 && sel < field.length ? sel : pickInitial(field)) : -1;
  const fpp = fieldIdx >= 0 ? field[fieldIdx] : null;
  const eigsShown = useMemo(() => (fpp ? tridiagEigs(fpp.a, fpp.b) : []), [fpp]);
  const pMinShown = useMemo(() => (fpp && mounted ? probMin(n, fpp.eps, n >= 400 ? 600 : 1500, 99) : NaN), [fpp, n, mounted]);

  /* ------------------------------ curva teórica ------------------------------ */
  const theory = useMemo(() => Array.from({ length: 201 }, (_, i) => {
    const eps = i / 200;
    return [semicircleCdf(-shift(eps)), eps] as Vec2;
  }), []);

  /* ------------------------------ panel inferior: espectro ------------------------------ */
  const XL = 5.5;
  const bins = 44;
  const bw = (2 * XL) / bins;
  const hist = useMemo(() => {
    const h = new Array(bins).fill(0);
    for (const e of eigsShown) {
      const j = Math.floor((e + XL) / bw);
      if (j >= 0 && j < bins) h[j]++;
    }
    return h.map((c) => c / (eigsShown.length * bw || 1));
  }, [eigsShown, bw]);
  const m0 = fpp ? shift(fpp.eps) : 0;

  const xT = niceTicks(0, 1, 5, (v) => num(v, 1));
  const yT = niceTicks(0, 1, 4, (v) => num(v, 1));

  /* ------------------------------ mensajes ------------------------------ */
  let msg = '';
  let tone: 'info' | 'good' | 'warn' = 'info';
  if (en) {
  if (mode === 'field' && fpp) {
    const th = semicircleCdf(-m0);
    msg = `At height $\\varepsilon = ${num(fpp.eps, 2)}$ the semicircle is centered at $m = ${num(m0, 2)}$: theory predicts index $\\alpha = ${num(th, 3)}$. ${
      m0 > 2 ? 'The whole spectrum is positive: below $\\varepsilon = 1/6$ critical points are minima.' : `For this to be a minimum, all $${n}$ eigenvalues must be positive at once: estimated probability ${pMinShown > 0 ? fmtP(pMinShown) : `less than ${sci(1 / (n >= 400 ? 600 : 1500), 0)}`}.`
    }`;
    tone = m0 > 2 ? 'good' : 'info';
  } else if (mode === 'linear') {
    const isMin = lp.index === 0;
    msg = isMin
      ? `$S = \\{${lp.S.map((i) => i + 1).join(', ')}\\}$: the $k$ directions with largest eigenvalues. This is the global and only minimum: every other critical point has a descent direction.`
      : `$S = \\{${lp.S.map((i) => i + 1).join(', ') || '\\,'}\\}$: ${lp.index} negative-curvature directions, one for each way to swap a chosen eigenvector for a missing larger one${lp.S.length < kl ? ', plus those filling empty columns' : ''}. The worse the subset, the more escape directions it has.`;
    tone = isMin ? 'good' : 'info';
  }
  } else {
  if (mode === 'field' && fpp) {
    const th = semicircleCdf(-m0);
    msg = `A la altura $\\varepsilon = ${num(fpp.eps, 2)}$ el semicírculo está centrado en $m = ${num(m0, 2)}$: la teoría predice índice $\\alpha = ${num(th, 3)}$. ${
      m0 > 2 ? 'Todo el espectro es positivo: por debajo de $\\varepsilon = 1/6$ los puntos críticos son mínimos.' : `Para que fuera un mínimo, los $${n}$ autovalores tendrían que ser positivos a la vez: probabilidad estimada ${pMinShown > 0 ? fmtP(pMinShown) : `menor que ${sci(1 / (n >= 400 ? 600 : 1500), 0)}`}.`
    }`;
    tone = m0 > 2 ? 'good' : 'info';
  } else if (mode === 'linear') {
    const isMin = lp.index === 0;
    msg = isMin
      ? `$S = \\{${lp.S.map((i) => i + 1).join(', ')}\\}$: las $k$ direcciones de mayor autovalor. Es el mínimo global, y el único mínimo: todos los demás puntos críticos tienen alguna dirección de descenso.`
      : `$S = \\{${lp.S.map((i) => i + 1).join(', ') || '\\,'}\\}$: ${lp.index} direcciones de curvatura negativa, una por cada forma de cambiar un autovector elegido por otro mayor que falta${lp.S.length < kl ? ', más las de rellenar las columnas vacías' : ''}. Cuanto peor es el subconjunto, más salidas tiene.`;
    tone = isMin ? 'good' : 'info';
  }
  }

  const nMinLin = lin.pts.filter((p) => p.index === 0).length;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Each point is a critical point: its index (fraction of negative-curvature directions) versus its loss. Click one to see its spectrum." : "Cada punto es un punto crítico: su índice (fracción de direcciones con curvatura negativa) frente a su pérdida. Haz clic en uno para ver su espectro."}
      controls={
        <>
          <Segmented<Mode> label={en ? "Landscape" : "Paisaje"} value={mode} onChange={(m) => { setMode(m); setSel(-1); }} options={[{ value: 'field', label: en ? 'Random field' : 'Campo aleatorio' }, { value: 'linear', label: en ? 'Linear network' : 'Red lineal' }]} />
          {mode === 'field' ? (
            <>
              <Segmented<NStr> label={en ? "Dimension n" : "Dimensión n"} value={nStr} onChange={(v) => { setNStr(v); setSel(-1); }} options={NS.map((v) => ({ value: v, label: v }))} />
              <Button onClick={() => { setSeed((s) => s + 1); setSel(-1); }}>{en ? 'Another sample' : 'Otra muestra'}</Button>
            </>
          ) : (
            <>
              <Slider label={en ? "Dimension n of M" : "Dimensión n de M"} value={nl} min={4} max={9} step={1} onChange={(v) => { setNl(v); setSel(-1); }} format={(v) => num(v, 0)} />
              <Slider label={en ? "Rank k of U" : "Rango k de U"} value={kl} min={1} max={3} step={1} onChange={(v) => { setKl(v); setSel(-1); }} format={(v) => num(v, 0)} />
              <Slider label={en ? "Spectrum decay ρ" : "Decaimiento del espectro ρ"} value={rho} min={0.5} max={0.95} step={0.05} onChange={setRho} format={(v) => num(v, 2)} />
            </>
          )}
        </>
      }
      readouts={
        mode === 'field' ? (
          <>
            <Readout label={en ? "height ε of selected point" : "altura ε del punto elegido"} value={fpp ? num(fpp.eps, 3) : (en ? 'n/a' : 'n/d')} color={C_SEL} />
            <Readout label={en ? "observed index α" : "índice observado α"} value={fpp ? num(fpp.alpha, 3) : (en ? 'n/a' : 'n/d')} color={C_SEL} emphasis />
            <Readout label={en ? "theoretical index (n → ∞)" : "índice teórico (n → ∞)"} value={fpp ? num(semicircleCdf(-m0), 3) : (en ? 'n/a' : 'n/d')} color={C_TH} />
            <Readout label={en ? "P(minimum) at that height" : "P(mínimo) a esa altura"} value={Number.isFinite(pMinShown) ? (pMinShown > 0 ? fmtP(pMinShown) : (en ? '0 in sample' : '0 en la muestra')) : (en ? 'n/a' : 'n/d')} emphasis />
            <Readout label={en ? "if signs were coin flips, 2⁻ⁿ" : "si los signos fueran monedas, 2⁻ⁿ"} value={sci(2 ** -n, 1)} />
            <Callout tone={tone}>
              <RichText text={msg} />
            </Callout>
          </>
        ) : (
          <>
            <Readout label={en ? "critical points (up to symmetries)" : "puntos críticos (salvo simetrías)"} value={String(lin.pts.length)} />
            <Readout label={en ? "local minima" : "mínimos locales"} value={`${nMinLin} (${en ? 'the global one' : 'el global'})`} color={C_MIN} emphasis />
            <Readout label={en ? "selected: relative loss" : "elegido: pérdida relativa"} value={num(lp.loss, 3)} color={C_SEL} />
            <Readout label={en ? "selected: negative directions" : "elegido: direcciones negativas"} value={`${lp.index} ${en ? 'of' : 'de'} ${nl * kl}`} color={C_SEL} emphasis />
            <Callout tone={tone}>
              <RichText text={msg} />
            </Callout>
          </>
        )
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
        <RichText text={mode === 'field' ? (en ? String.raw`Height $\varepsilon$ versus index $\alpha$ of ${NPTS} critical points` : String.raw`Altura $\varepsilon$ frente a índice $\alpha$ de ${NPTS} puntos críticos`) : (en ? String.raw`Relative loss versus index for all critical points` : String.raw`Pérdida relativa frente a índice de todos los puntos críticos`)} />
      </div>
      <Plot x={[-0.03, 1.03]} y={[-0.04, 1.04]} equal={false} height={narrow ? 250 : 300} grid={false} axes={false} ticks={false} margin={{ left: 40, right: 12, top: 8, bottom: 32 }} onClick={pickNearest} ariaLabel={en ? "Loss versus index of critical points" : "Pérdida frente a índice de los puntos críticos"}>
        <AxesGrid xTicks={xT} yTicks={yT} xLabel={en ? 'index α (fraction of negative eigenvalues)' : 'índice α (fracción de autovalores negativos)'} />
        {mode === 'field' ? (
          <>
            <Curve points={theory} color={C_TH} width={2} dashed />
            <Segment from={[-0.03, 1 / 6]} to={[1.03, 1 / 6]} color={C_MIN} width={1} dashed />
            <PlotText at={[1.02, 1 / 6]} anchor="end" offset={[0, -9]} style={{ fill: C_MIN, fontSize: 10, fontWeight: 500 }}>{'ε = 1/6'}</PlotText>
            {field.map((p, i) => (
              <PointMark key={i} at={[p.alpha, p.eps]} color={p.alpha === 0 ? C_MIN : C_PT} r={3.2} />
            ))}
            {fpp && <PointMark at={[fpp.alpha, fpp.eps]} color={C_SEL} r={6.5} />}
          </>
        ) : (
          <>
            {lin.pts.map((p, i) => (
              <PointMark key={i} at={[p.alpha, p.loss]} color={p.index === 0 ? C_MIN : C_PT} r={p.index === 0 ? 6 : 4} />
            ))}
            <PointMark at={[lp.alpha, lp.loss]} color={C_SEL} r={6.5} />
          </>
        )}
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.45rem 0 0.15rem 0.25rem' }}>
        <RichText text={mode === 'field' ? (en ? String.raw`Hessian spectrum at selected point and semicircle shifted to $m(\varepsilon) = 3(1 - 2\varepsilon)$` : String.raw`Espectro del hessiano en el punto elegido y semicírculo desplazado a $m(\varepsilon) = 3(1 - 2\varepsilon)$`) : (en ? String.raw`Eigenvalues $\lambda_i$ of $\mat{M}$; colored values are in subset $S$ of the selected point` : String.raw`Autovalores $\lambda_i$ de $\mat{M}$; en color, los del subconjunto $S$ del punto elegido`)} />
      </div>
      {mode === 'field' ? (
        <Plot x={[-XL, XL]} y={[0, 0.55]} equal={false} height={narrow ? 120 : 140} grid={false} axes={false} ticks={false} margin={{ left: 40, right: 12, top: 6, bottom: 26 }} ariaLabel={en ? "Histogram of Hessian eigenvalues" : "Histograma de autovalores del hessiano"}>
          <AxesGrid xTicks={niceTicks(-XL, XL, narrow ? 5 : 10)} yTicks={[]} />
          <Polygon points={[[-XL, 0], [0, 0], [0, 0.55], [-XL, 0.55]]} fill="var(--viz-8)" fillOpacity={0.07} />
          {hist.map((h, j) => {
            const x0 = -XL + j * bw;
            const neg = x0 + bw <= 0;
            return h > 0 ? <Polygon key={j} points={[[x0, 0], [x0 + bw, 0], [x0 + bw, Math.min(h, 0.55)], [x0, Math.min(h, 0.55)]]} fill={neg ? 'var(--viz-8)' : C_PT} fillOpacity={0.55} width={0} /> : null;
          })}
          <Curve points={Array.from({ length: 161 }, (_, i) => { const x = m0 - 2.02 + (4.04 * i) / 160; return [x, semicirclePdf(x - m0)] as Vec2; })} color={C_TH} width={2} />
          <Segment from={[0, 0]} to={[0, 0.55]} color="var(--ink)" width={1.5} />
          <PlotText at={[-XL, 0.5]} anchor="start" offset={[4, 0]} style={{ fontSize: 10, fontWeight: 500, fill: 'var(--viz-8)' }}>{'curvatura negativa'}</PlotText>
        </Plot>
      ) : (
        <Plot x={[0.3, nl + 0.7]} y={[0, 1.12]} equal={false} height={narrow ? 120 : 140} grid={false} axes={false} ticks={false} margin={{ left: 40, right: 12, top: 6, bottom: 26 }} ariaLabel={en ? "Eigenvalues of M and selected subset" : "Autovalores de M y subconjunto elegido"}>
          <AxesGrid xTicks={lin.lam.map((_, i) => ({ v: i + 1, label: `λ${'₁₂₃₄₅₆₇₈₉'[i]}` }))} yTicks={niceTicks(0, 1, 2, (v) => num(v, 1))} />
          {lin.lam.map((l, i) => (
            <Polygon key={i} points={[[i + 0.7, 0], [i + 1.3, 0], [i + 1.3, l], [i + 0.7, l]]} fill={lp.S.includes(i) ? C_SEL : 'var(--ink-3)'} fillOpacity={lp.S.includes(i) ? 0.85 : 0.3} width={0} />
          ))}
        </Plot>
      )}
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={
            mode === 'field'
              ? [
                  { label: en ? 'critical point (saddle)' : 'punto crítico (silla)', color: C_PT, kind: 'dot' },
                  { label: en ? 'minimum (index 0)' : 'mínimo (índice 0)', color: C_MIN, kind: 'dot' },
                  { label: en ? 'semicircle prediction' : 'predicción del semicírculo', color: C_TH, kind: 'dash' },
                  { label: en ? 'selected' : 'elegido', color: C_SEL, kind: 'dot' },
                ]
              : [
                  { label: en ? 'saddle (the origin, α = 1, is a maximum)' : 'silla (el origen, α = 1, es un máximo)', color: C_PT, kind: 'dot' },
                  { label: en ? 'global minimum' : 'mínimo global', color: C_MIN, kind: 'dot' },
                  { label: en ? 'selected' : 'elegido', color: C_SEL, kind: 'dot' },
                ]
          }
        />
      </div>
    </Widget>
  );
}
