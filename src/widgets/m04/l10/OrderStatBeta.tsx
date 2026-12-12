import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Curve, Polygon, PointMark, Slider, Segmented, Button, Readout, Legend, RichText, rng, type Vec2 } from '@/widgets/kit';
import { PlotText, Rect, panelTitle, fx, betaPdf, betaCdf, binomTail, useNarrow } from './lib';

/*
  Interactivo 6 de m04-l10: el k-ésimo de n uniformes es una beta, y de ahí sale la cola binomial.
  Pregunta: ¿qué ley tiene el k-ésimo menor de n uniformes iid, y por qué P(Bin(n, p) ≥ k) = P(Beta(k, n−k+1) ≤ p)?
  Arriba, una muestra de n uniformes: el evento {X₍k₎ ≤ p} ocurre exactamente cuando al menos k puntos caen a la izquierda
  de p, y el número de puntos a la izquierda de p es Bin(n, p). Abajo, 4000 repeticiones: el histograma del k-ésimo punto
  sigue la densidad Beta(k, n − k + 1), y las dos probabilidades coinciden.
*/

const M = 4000;
const NB = 40;

export default function OrderStatBeta({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [n, setN] = useState(7);
  const [k, setK] = useState(3);
  const [p, setP] = useState(0.4);
  const [seed, setSeed] = useState(1);
  const narrow = useNarrow();

  const kk = Math.min(k, n);
  const a = kk;
  const b = n - kk + 1;

  const sims = useMemo(() => {
    const r = rng(seed * 7919 + n);
    const kth: number[] = [];
    let first: number[] = [];
    for (let m = 0; m < M; m++) {
      const u = Array.from({ length: n }, () => r.uniform()).sort((x, y) => x - y);
      if (m === 0) first = u;
      kth.push(u[kk - 1]);
    }
    return { kth, first };
  }, [n, kk, seed]);

  const bins = useMemo(() => {
    const c = new Array(NB).fill(0);
    sims.kth.forEach((v) => (c[Math.min(NB - 1, Math.floor(v * NB))] += 1));
    return c.map((v) => (v / M) * NB);
  }, [sims]);

  const sample = sims.first;
  const np = sample.filter((u) => u <= p).length;
  const pb = binomTail(n, kk, p);
  const pbeta = betaCdf(p, a, b);
  const emp = sims.kth.filter((v) => v <= p).length / M;
  const mean = sims.kth.reduce((s, v) => s + v, 0) / M;
  const ymax = Math.max(...bins, ...Array.from({ length: 61 }, (_, i) => betaPdf(Math.min(0.999, Math.max(0.001, i / 60)), a, b))) * 1.12;
  const curve: Vec2[] = Array.from({ length: 201 }, (_, i) => [i / 200, betaPdf(Math.min(0.9999, Math.max(0.0001, i / 200)), a, b)] as Vec2);
  const shade: Vec2[] = curve.filter((q) => q[0] <= p);
  const margin = { left: 30, right: 10, top: 8, bottom: 22 };
  const kthVal = sample[kk - 1];

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setN(7);
        setK(3);
        setP(0.4);
        setSeed(1);
      }}
      hint={en ? "Move $p$: the event “the $k$-th point is left of $p$” is equivalent to “at least $k$ points are left of $p$”, so the two probability readings agree." : "Mueve $p$: el evento «el $k$-ésimo punto queda a la izquierda de $p$» equivale a «al menos $k$ puntos quedan a la izquierda de $p$», y por eso las dos probabilidades de las lecturas son iguales."}
      controls={
        <>
          <Slider label={en ? "Number of points $n$" : "Número de puntos $n$"} value={n} min={2} max={20} step={1} onChange={(v) => { setN(v); setK((q) => Math.min(q, v)); }} />
          <Slider label={en ? "Position $k$ in the order" : "Posición $k$ en el orden"} value={kk} min={1} max={n} step={1} onChange={setK} />
          <Segmented label={en ? "Shortcuts" : "Atajos"} value={kk === 1 ? 'min' : kk === n ? 'max' : kk === Math.ceil(n / 2) ? 'med' : 'otro'} options={[{ value: 'min', label: (en ? "minimum" : 'mínimo') }, { value: 'med', label: (en ? "median" : 'mediana') }, { value: 'max', label: (en ? "maximum" : 'máximo') }]} onChange={(v) => setK(v === 'min' ? 1 : v === 'max' ? n : Math.ceil(n / 2))} />
          <Slider label={en ? "Threshold $p$" : "Umbral $p$"} value={p} min={0.02} max={0.98} step={0.01} onChange={setP} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another sample" : "Otra muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Points left of $p$ in this sample" : "Puntos a la izquierda de $p$ en esta muestra"} value={`${np} ${en ? "of" : "de"} ${n}`} />
          <Readout label={en ? "Does $X_{(k)} \\le p$ occur? $k$ points are required" : "¿Ocurre $X_{(k)} \\le p$? Hacen falta $k$ puntos"} value={`${np >= kk ? (en ? 'yes' : 'sí') : 'no'}  (${np} ${np >= kk ? '≥' : '<'} ${kk})`} />
          <Readout label={en ? "$\\Pr(\\mathrm{Bin}(n, p) \\ge k)$, numerical sum" : "$\\Pr(\\mathrm{Bin}(n, p) \\ge k)$, suma numérica"} value={fx(pb, 6)} emphasis />
          <Readout label={en ? "$\\Pr(\\mathrm{Beta}(k, n-k+1) \\le p)$, by integration" : "$\\Pr(\\mathrm{Beta}(k, n-k+1) \\le p)$, por integración"} value={fx(pbeta, 6)} emphasis />
          <Readout label={en ? "Fraction of 4000 samples with $X_{(k)} \\le p$" : "Fracción de 4000 muestras con $X_{(k)} \\le p$"} value={fx(emp, 4)} />
          <Readout label={en ? "$\\E[X_{(k)}] = k/(n+1)$ versus simulated mean" : "$\\E[X_{(k)}] = k/(n+1)$ frente a la media simulada"} value={`${fx(kk / (n + 1), 4)} ${en ? "versus" : "frente a"} ${fx(mean, 4)}`} />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `An ordered sample of $n = ${n}$ uniforms. The $k$-th (orange) is $X_{(${kk})}$` : `Una muestra de $n = ${n}$ uniformes, ordenada. El $k$-ésimo (naranja) es $X_{(${kk})}$`} />
        </div>
        <Plot x={[0, 1]} y={[0, 1.2]} equal={false} height={narrow ? 100 : 110} grid={false} axes={false} ticks={false} margin={{ left: 30, right: 10, top: 6, bottom: 6 }} ariaLabel={en ? "Ordered uniform sample with threshold" : "Muestra de uniformes ordenada con el umbral"}>
          <Segment from={[0, 0.3]} to={[1, 0.3]} color="var(--viz-axis)" width={2} />
          <Rect x0={0} x1={p} y0={0.12} y1={0.9} fill="var(--viz-1)" opacity={0.09} />
          <Segment from={[p, 0.05]} to={[p, 0.98]} color="var(--viz-5)" width={2} />
          <PlotText at={[p, 1.08]} style={{ fontSize: 11 }}>{`p = ${fx(p, 2)}`}</PlotText>
          {sample.map((u, i) => (
            <PointMark key={i} at={[u, 0.3]} color={i === kk - 1 ? 'var(--viz-2)' : u <= p ? 'var(--viz-1)' : 'var(--ink-3)'} r={i === kk - 1 ? 8 : 5} />
          ))}
          <PlotText at={[kthVal, 0.78]} style={{ fontSize: 11, fill: 'var(--viz-2)' }}>{`X(${kk}) = ${fx(kthVal, 2)}`}</PlotText>
        </Plot>
        <div style={panelTitle}>
          <RichText text={en ? `Histogram of $X_{(${kk})}$ in 4000 samples versus $\\mathrm{Beta}(${a}, ${b})$ density (line). Shaded area: $\\Pr(\\mathrm{Beta}(${a}, ${b}) \\le p)$` : `Histograma de $X_{(${kk})}$ en 4000 muestras frente a la densidad $\\mathrm{Beta}(${a}, ${b})$ (trazo). Área sombreada: $\\Pr(\\mathrm{Beta}(${a}, ${b}) \\le p)$`} />
        </div>
        <Plot x={[0, 1]} y={[0, ymax]} equal={false} height={narrow ? 210 : 250} grid axes ticks margin={margin} ariaLabel={en ? "Histogram of the k-th order statistic and beta density" : "Histograma del k-ésimo estadístico de orden y densidad beta"}>
          {bins.map((h, i) => (
            <Rect key={i} x0={i / NB + 0.002} x1={(i + 1) / NB - 0.002} y0={0} y1={h} fill="var(--viz-2)" opacity={0.42} />
          ))}
          {shade.length > 1 && <Polygon points={[[0, 0], ...shade, [shade[shade.length - 1][0], 0]]} fill="var(--viz-5)" fillOpacity={0.3} width={0} />}
          <Curve points={curve} color="var(--ink)" width={2.25} />
          <Segment from={[p, 0]} to={[p, ymax]} color="var(--viz-5)" width={1.75} dashed />
        </Plot>
        <Legend items={[{ label: (en ? "simulated histogram of $X_{(k)}$" : 'histograma simulado de $X_{(k)}$'), color: 'var(--viz-2)', kind: 'area' }, { label: (en ? "beta density" : 'densidad beta'), color: 'var(--ink)', kind: 'line' }, { label: (en ? "threshold $p$ and area to its left" : 'umbral $p$ y área hasta él'), color: 'var(--viz-5)', kind: 'area' }]} />
      </div>
    </Widget>
  );
}
