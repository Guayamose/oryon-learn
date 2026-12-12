import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Polygon, Curve, Segmented, Slider, Readout, RichText, rng, num, useNarrow, type Vec2 } from '@/widgets/kit';
import { growthFactor, wilkinsonMatrix, PlotText, pow10, sci, useMounted, type Mat } from './lib';

/*
  Interactivo 2 de m09-l04: el factor de crecimiento.
  Pregunta: ¿cuánto crecen de verdad los elementos en la eliminación con pivoteo parcial?
  Se generan en el navegador matrices aleatorias n×n (entradas gaussianas, uniformes en [−1, 1] o signos ±1, con
  semilla fija) y se calcula su factor de crecimiento ρ = máx_k máx_ij |a⁽ᵏ⁾_ij| / máx_ij |a_ij| con la eliminación
  con pivoteo parcial en doble. El cálculo avanza por lotes para no bloquear la página. Junto a la nube se dibuja
  la matriz de Wilkinson, que alcanza la cota 2ⁿ⁻¹ (calculada con el mismo código) y la línea 1/u de float64.
  Abajo, mediana y máximo observados frente a n, para los tamaños ya calculados.
*/

const SIZES = [4, 8, 16, 32, 64, 128] as const;
type Size = (typeof SIZES)[number];
type Dist = 'normal' | 'unif' | 'signs';
const DIST_LABEL: Record<Dist, string> = { normal: 'gaussianas', unif: 'uniformes', signs: 'signos ±1' };
const TARGET: Record<Size, number> = { 4: 1500, 8: 1500, 16: 1500, 32: 1000, 64: 500, 128: 200 };
const LOG10_INV_U = 53 * Math.log10(2); // 1/u = 2⁵³

const keyOf = (d: Dist, n: number) => `${d}-${n}`;

function sample(d: Dist, n: number, idx: number): Mat {
  const R = rng(100003 * n + 7919 * idx + (d === 'normal' ? 1 : d === 'unif' ? 2 : 3));
  return Array.from({ length: n }, () =>
    Array.from({ length: n }, () => (d === 'normal' ? R.normal() : d === 'unif' ? 2 * R.uniform() - 1 : R.uniform() < 0.5 ? -1 : 1)),
  );
}

const median = (v: number[]) => {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export default function GrowthFactorExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const [n, setN] = useState<Size>(32);
  const [dist, setDist] = useState<Dist>('normal');
  const cache = useRef(new Map<string, number[]>());
  const [, setVersion] = useState(0);

  // cálculo progresivo: primero el tamaño elegido y después el resto de tamaños de la misma distribución
  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    const queue: number[] = [n, ...SIZES.filter((s) => s !== n)];
    const tick = () => {
      if (cancelled) return;
      const t0 = performance.now();
      while (queue.length && performance.now() - t0 < 24) {
        const m = queue[0] as Size;
        const k = keyOf(dist, m);
        const arr = cache.current.get(k) ?? [];
        if (arr.length >= TARGET[m]) {
          queue.shift();
          continue;
        }
        arr.push(growthFactor(sample(dist, m, arr.length)));
        cache.current.set(k, arr);
      }
      setVersion((v) => v + 1);
      if (queue.length) window.setTimeout(tick, 0);
    };
    const id = window.setTimeout(tick, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [n, dist, mounted]);

  const vals = cache.current.get(keyOf(dist, n)) ?? [];
  const wilk = useMemo(() => growthFactor(wilkinsonMatrix(n)), [n]);
  const med = median(vals);
  const mx = vals.length ? Math.max(...vals) : NaN;
  const logW = Math.log10(wilk);

  // nube en escala logarítmica completa
  const xMaxLog = Math.max(logW, LOG10_INV_U) * 1.04 + 0.3;
  const cloud = useMemo(() => {
    const R = rng(11);
    return vals.slice(0, 600).map((v) => [Math.log10(v), 0.15 + 0.7 * R.uniform()] as Vec2);
  }, [vals.length, dist, n]); // eslint-disable-line react-hooks/exhaustive-deps

  // histograma lineal ampliado
  const hist = useMemo(() => {
    if (!vals.length) return { bins: [] as { a: number; b: number; c: number }[], top: 1, hi: 2 };
    const hi = Math.max(2, Math.ceil(Math.max(...vals) * 1.1));
    const nb = 30;
    const w = (hi - 1) / nb;
    const counts = new Array(nb).fill(0);
    for (const v of vals) counts[Math.min(nb - 1, Math.max(0, Math.floor((v - 1) / w)))]++;
    return { bins: counts.map((c, i) => ({ a: 1 + i * w, b: 1 + (i + 1) * w, c })), top: Math.max(...counts), hi };
  }, [vals.length, dist, n]); // eslint-disable-line react-hooks/exhaustive-deps

  const trend = SIZES.map((s) => {
    const v = cache.current.get(keyOf(dist, s)) ?? [];
    return v.length >= Math.min(50, TARGET[s]) ? { s, med: median(v), max: Math.max(...v), cnt: v.length } : null;
  }).filter(Boolean) as { s: number; med: number; max: number; cnt: number }[];

  const axisText = { fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' };
  const title = (t: string) => (
    <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.3rem 0 0.1rem 0.25rem' }}>
      <RichText text={t} />
    </div>
  );
  const decStep = xMaxLog > 30 ? 8 : 4;

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setN(32);
        setDist('normal');
      }}
      hint={english ? 'Change size n and the input distribution. Compare the random matrix cloud with the Wilkinson diamond.' : 'Cambia el tamaño n y la distribución de las entradas. Compara la nube de matrices aleatorias con el rombo de Wilkinson.'}
      controls={
        <>
          <Slider label={english ? 'Size $n$' : 'Tamaño $n$'} value={SIZES.indexOf(n)} min={0} max={SIZES.length - 1} step={1} onChange={(v) => setN(SIZES[Math.round(v)])} format={(v) => String(SIZES[Math.round(v)])} />
          <Segmented label={english ? 'Entries' : 'Entradas'} value={dist} onChange={setDist} options={(Object.keys(DIST_LABEL) as Dist[]).map((d) => ({ value: d, label: english ? ({ normal: 'Gaussian', unif: 'uniform', signs: '±1 signs' } as Record<Dist, string>)[d] : DIST_LABEL[d] }))} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Matrices calculated' : 'Matrices calculadas'} value={`${vals.length} ${english ? 'of' : 'de'} ${TARGET[n]}`} />
          <Readout label={english ? 'Median $\\rho$' : 'Mediana de $\\rho$'} value={Number.isFinite(med) ? num(med, 2) : '…'} emphasis />
          <Readout label={english ? 'Observed maximum' : 'Máximo observado'} value={Number.isFinite(mx) ? num(mx, 2) : '…'} />
          <Readout label="Wilkinson: $\rho = 2^{n-1}$" value={sci(wilk, 3)} emphasis />
          <Readout label={english ? 'Digits at stake: typical versus worst-case $\\log_{10}\\rho$' : 'Cifras en juego: $\\log_{10}\\rho$ típico frente a peor caso'} value={Number.isFinite(med) ? `${num(Math.log10(med), 1)} ${english ? 'versus' : 'frente a'} ${num(logW, 1)}` : '…'} />
        </>
      }
    >
      {title(english ? 'Full logarithmic scale: each point is a random matrix' : 'Escala logarítmica completa: cada punto es una matriz aleatoria')}
      <Plot x={[-0.6, xMaxLog]} y={[-0.55, 1.15]} equal={false} height={narrow ? 104 : 118} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 10, top: 4, bottom: 2 }} ariaLabel={english ? 'Growth factors on a logarithmic scale' : 'Factores de crecimiento en escala logarítmica'}>
        <Segment from={[0, 0]} to={[xMaxLog, 0]} color="var(--viz-axis)" width={1} />
        {Array.from({ length: Math.floor(xMaxLog / decStep) + 1 }, (_, i) => i * decStep).map((e) => (
          <g key={e}>
            <Segment from={[e, -0.06]} to={[e, 0.06]} color="var(--viz-axis)" width={1} />
            <PlotText at={[e, -0.32]} style={axisText}>
              {pow10(e)}
            </PlotText>
          </g>
        ))}
        <Segment from={[LOG10_INV_U, 0]} to={[LOG10_INV_U, 1.05]} color="var(--ink-3)" width={1.25} dashed />
        <PlotText at={[LOG10_INV_U, 1.02]} anchor="end" offset={[-4, 0]} style={{ ...axisText, fill: 'var(--ink-2)' }}>
          1/u
        </PlotText>
        {cloud.map((p, i) => (
          <PointMark key={i} at={p} r={2.2} color="var(--viz-1)" />
        ))}
        <Polygon
          points={[
            [logW, 0.25],
            [logW + 0.012 * xMaxLog, 0.5],
            [logW, 0.75],
            [logW - 0.012 * xMaxLog, 0.5],
          ]}
          fill="var(--viz-8)"
          fillOpacity={0.9}
          stroke="var(--viz-8)"
        />
        <PlotText at={[logW, 0.95]} anchor={logW > xMaxLog * 0.8 ? 'end' : 'middle'} style={{ ...axisText, fill: 'var(--viz-8)', fontWeight: 600 }}>
          Wilkinson
        </PlotText>
      </Plot>

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          {title(english ? `Zoom: histogram of $\\rho$ for $n = ${n}$ (linear scale)` : `Ampliación: histograma de $\\rho$ para $n = ${n}$ (escala lineal)`)}
          <Plot x={[1 - (hist.hi - 1) * 0.08, hist.hi]} y={[-0.16 * hist.top, hist.top * 1.08]} equal={false} height={narrow ? 170 : 200} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 8, top: 4, bottom: 2 }} ariaLabel={english ? 'Growth factor histogram' : 'Histograma del factor de crecimiento'}>
            <Segment from={[1, 0]} to={[hist.hi, 0]} color="var(--viz-axis)" width={1} />
            {hist.bins.map((bn, i) =>
              bn.c > 0 ? (
                <Polygon
                  key={i}
                  points={[
                    [bn.a, 0],
                    [bn.b, 0],
                    [bn.b, bn.c],
                    [bn.a, bn.c],
                  ]}
                  fill="var(--viz-1)"
                  fillOpacity={0.55}
                  stroke="var(--viz-1)"
                  width={0.75}
                />
              ) : null,
            )}
            {Number.isFinite(med) && <Segment from={[med, 0]} to={[med, hist.top * 1.02]} color="var(--ink-2)" width={1.25} dashed />}
            {Array.from({ length: 5 }, (_, i) => 1 + ((hist.hi - 1) * i) / 4).map((t) => (
              <PlotText key={t} at={[t, -0.09 * hist.top]} anchor={t === hist.hi ? 'end' : 'middle'} style={axisText}>
                {num(t, hist.hi < 6 ? 1 : 0)}
              </PlotText>
            ))}
            {!vals.length && <PlotText at={[(1 + hist.hi) / 2, hist.top / 2]}>{english ? 'calculating…' : 'calculando…'}</PlotText>}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          {title(english ? 'Observed median and maximum versus $n$, and the $2^{n-1}$ bound' : 'Mediana y máximo observados frente a $n$, y la cota $2^{n-1}$')}
          <Plot x={[1.6, 7.3]} y={[-0.35, 2.4]} equal={false} height={narrow ? 170 : 200} grid={false} axes={false} ticks={false} margin={{ left: 22, right: 8, top: 4, bottom: 2 }} ariaLabel={english ? 'Growth factor versus size' : 'Factor de crecimiento frente al tamaño'}>
            {[0, 1, 2].map((e) => (
              <g key={e}>
                <Segment from={[2, e]} to={[7, e]} color="var(--viz-grid)" width={1} />
                <PlotText at={[2, e]} anchor="end" offset={[-4, 0]} style={axisText}>
                  {pow10(e)}
                </PlotText>
              </g>
            ))}
            {SIZES.map((s) => (
              <PlotText key={s} at={[Math.log2(s), -0.22]} style={axisText}>
                {`n=${s}`}
              </PlotText>
            ))}
            {/* 2^{n−1} hasta salirse del gráfico */}
            <Curve
              points={SIZES.filter((s) => (s - 1) * Math.log10(2) < 2.6).map((s) => [Math.log2(s), (s - 1) * Math.log10(2)] as Vec2).concat([[Math.log2(9.6), 2.5]])}
              color="var(--viz-8)"
              width={1.75}
              dashed
            />
            <PlotText at={[Math.log2(9.6), 2.3]} anchor="start" offset={[4, 0]} style={{ ...axisText, fill: 'var(--viz-8)' }}>
              2ⁿ⁻¹
            </PlotText>
            {trend.length > 1 && <Curve points={trend.map((t) => [Math.log2(t.s), Math.log10(t.max)] as Vec2)} color="var(--viz-2)" width={1.75} dashed />}
            {trend.length > 1 && <Curve points={trend.map((t) => [Math.log2(t.s), Math.log10(t.med)] as Vec2)} color="var(--viz-1)" width={2} />}
            {trend.map((t) => (
              <g key={t.s}>
                <PointMark at={[Math.log2(t.s), Math.log10(t.max)]} r={3} color="var(--viz-2)" hollow />
                <PointMark at={[Math.log2(t.s), Math.log10(t.med)]} r={t.s === n ? 5 : 3.5} color="var(--viz-1)" />
              </g>
            ))}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem' }}>
          {[
            { label: english ? 'Random matrices: median' : 'Matrices aleatorias: mediana', color: 'var(--viz-1)', dash: false, marker: 'filled' },
            { label: english ? 'Observed maximum' : 'Máximo observado', color: 'var(--viz-2)', dash: true, marker: 'hollow' },
            { label: english ? 'Wilkinson bound 2ⁿ⁻¹' : 'Cota de Wilkinson 2ⁿ⁻¹', color: 'var(--viz-8)', dash: true, marker: 'none' },
          ].map(({ label, color, dash, marker }) => <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <svg width="36" height="14" aria-hidden="true"><line x1="0" x2="36" y1="7" y2="7" stroke={color} strokeWidth="2" strokeDasharray={dash ? '5 5' : undefined} />{marker !== 'none' && <circle cx="18" cy="7" r="3" stroke={color} strokeWidth="2" fill={marker === 'hollow' ? 'var(--surface)' : color} />}</svg>{label}
          </span>)}
        </div>
      </div>
    </Widget>
  );
}
