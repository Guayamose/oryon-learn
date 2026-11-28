import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, panelTitle, scaleOf, linearTicks, fitScales, matchLabels, CLUSTER_COLORS, SvgText, TXT } from './lib';
import { bootstrapStability, kmeans, assign, ari } from './core';
import { polygonBlobs } from './data';

/*
  Interactivo 3 de m12-l07: curva de estabilidad.
  Pregunta: ¿cuándo identifica la estabilidad bajo remuestreo el número verdadero de grupos?
  Modelo explícito: K nubes gaussianas de desviación 1 y 50 puntos cada una (data.ts) con los centros en los vértices de un
  K-ágono regular de lado s (en desviaciones). Para cada k entre 2 y 8 y cada una de R réplicas: dos remuestreos bootstrap
  (con reemplazo, del tamaño de los datos), k-means con k-means++ y 2 arranques en cada uno, los centros ajustados etiquetan
  todos los puntos originales y se compara el par con el ARI (core.ts). La curva es la media y la banda, +- 1 desviación
  típica sobre las R réplicas. La regla elige el k de mayor estabilidad (con k >= 2: con k = 1 la estabilidad es trivial).
*/

const KS = [2, 3, 4, 5, 6, 7, 8];
const INIT = { K: 3, side: 4, R: 20, kSel: 2 };

export default function StabilityCurve({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [K, setK] = useState(INIT.K);
  const [side, setSide] = useState(INIT.side);
  const [R, setR] = useState(INIT.R);
  const [kSel, setKSel] = useState(INIT.kSel);

  const ds = useMemo(() => polygonBlobs(K, side, 50, 7200 + K), [K, side]);
  const X = useMemo(() => ds.pts.map((p) => [p[0], p[1]]), [ds]);

  const curve = useMemo(
    () =>
      KS.map((k) => {
        const a = bootstrapStability(X, k, R, rng(500 + k));
        const mean = a.reduce((s, v) => s + v, 0) / a.length;
        const sd = Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0) / a.length);
        return { k, mean, sd };
      }),
    [X, R],
  );
  const best = curve.reduce((b, c) => (c.mean > b.mean ? c : b), curve[0]);
  const atK = curve.find((c) => c.k === K);

  /* dos réplicas de ejemplo para el k marcado */
  const pair = useMemo(() => {
    const g = rng(900 + kSel);
    const labs: number[][] = [];
    for (let t = 0; t < 2; t++) {
      const S = Array.from({ length: X.length }, () => X[Math.floor(g.uniform() * X.length)]);
      labs.push(assign(X, kmeans(S, kSel, g.uniform, 2).centers));
    }
    return { a: labs[0], b: matchLabels(labs[1], labs[0], 8), ari: ari(labs[0], labs[1]) };
  }, [X, kSel]);

  const gap = 12;
  const W1 = narrow ? Math.max(240, w) : Math.floor((Math.max(240, w) - gap) * 0.55);
  const W2 = narrow ? Math.max(240, w) : Math.max(200, Math.max(240, w) - gap - W1);
  const H = narrow ? 230 : 290;
  const m = { l: 36, r: 10, t: 14, b: 32 };
  const x = scaleOf(1.6, 8.4, m.l, W1 - m.r);
  const y = scaleOf(0, 1.05, H - m.b, m.t);

  const frame = ds.pts;
  const hs = narrow ? 170 : (H - 18) / 2;
  const ws = narrow ? Math.floor((Math.max(240, w) - gap) / 2) : W2;
  const { sx, sy } = useMemo(() => fitScales(frame, ws, hs, 8), [frame, ws, hs]);

  const reset = () => {
    setK(INIT.K);
    setSide(INIT.side);
    setR(INIT.R);
    setKSel(INIT.kSel);
  };

  const msg =
    best.k === K
      ? (en ? `Stability peaks at $k = ${K}$ (${num(best.mean, 2)}), the true number of groups. With $k$ smaller, k-means must merge groups and several merges are nearly as good, so it varies across replicates; with $k$ larger, it splits groups using arbitrary cuts.` : `La estabilidad es máxima en $k = ${K}$ (${num(best.mean, 2)}), el número verdadero de grupos. Con $k$ menor, k-means tiene que fundir grupos y varias fusiones son casi igual de buenas, así que cambia de una réplica a otra; con $k$ mayor, parte grupos por cortes arbitrarios.`)
      : (en ? `The maximum is at $k = ${best.k}$ (${num(best.mean, 2)}), not at the true $K = ${K}$ (${num(atK?.mean ?? 0, 2)}). With such overlapping groups, resamples cannot distinguish structure and the curve no longer points to the $k$ correctly.` : `El máximo está en $k = ${best.k}$ (${num(best.mean, 2)}), no en el verdadero $K = ${K}$ (${num(atK?.mean ?? 0, 2)}). Con los grupos tan solapados, los remuestreos no distinguen la estructura y la curva deja de señalar el $k$ correcto.`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "With $K = 3$, $k = 2$ collapses even though only one cluster is missing: compare the two replicates. Adjust “Select $k$”, switch to 4 groups and reduce separation $s$ until the peak flattens." : "Con $K = 3$, $k = 2$ se hunde aunque solo falte un cluster: compara las dos réplicas. Mueve «Marcar $k$», cambia a 4 grupos y baja la separación $s$ hasta que el pico se aplane."}
      controls={
        <>
          <Segmented
            label={en ? "True groups $K$" : "Grupos verdaderos $K$"}
            value={String(K)}
            options={[
              { value: '3', label: (en ? '3 (triangle)' : '3 (triángulo)') },
              { value: '4', label: (en ? '4 (square)' : '4 (cuadrado)') },
            ]}
            onChange={(v) => setK(Number(v))}
          />
          <Slider label={en ? "Side length of the centers polygon $s$ (in standard deviations)" : "Lado del polígono de centros $s$ (en desviaciones)"} value={side} min={1} max={8} step={0.5} onChange={setSide} format={(v) => num(v, 1)} color="var(--viz-5)" />
          <Slider label={en ? "Replicates $R$ for each $k$" : "Réplicas $R$ por cada $k$"} value={R} min={5} max={40} step={5} onChange={setR} format={(v) => String(v)} />
          <Slider label={en ? "Select $k$ (example replicates)" : "Marcar $k$ (réplicas de ejemplo)"} value={kSel} min={2} max={8} step={1} onChange={setKSel} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$k$ with highest stability" : "$k$ de mayor estabilidad"} value={String(best.k)} color={best.k === K ? 'var(--viz-3)' : 'var(--viz-8)'} emphasis />
          <Readout label={`${en ? "Stability at" : "Estabilidad en"} $k = K = ${K}$`} value={num(atK?.mean ?? 0, 3)} />
          <Readout label={`${en ? "ARI of shown pair" : "ARI del par mostrado"} ($k = ${kSel}$)`} value={num(pair.ari, 3)} color="var(--viz-5)" />
          <Callout tone={best.k === K ? 'good' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${W1}fr) minmax(0, ${W2}fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Stability (mean ARI between two bootstrap resamples) versus $k$" : "Estabilidad (ARI medio entre dos remuestreos bootstrap) frente a $k$"} />
          </div>
          <svg viewBox={`0 0 ${W1} ${H}`} width={W1} height={H} role="img" aria-label={en ? "Stability versus number of clusters" : "Estabilidad frente al número de clusters"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {linearTicks(0, 1, 5).map((t) => (
                <g key={t.v}>
                  <line x1={m.l} x2={W1 - m.r} y1={y(t.v)} y2={y(t.v)} stroke="var(--viz-grid)" />
                  <text x={m.l - 5} y={y(t.v) + 3.8} textAnchor="end" style={TXT}>
                    {t.label}
                  </text>
                </g>
              ))}
              <line x1={m.l} x2={W1 - m.r} y1={H - m.b} y2={H - m.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              {KS.map((k) => (
                <text key={k} x={x(k)} y={H - m.b + 14} textAnchor="middle" style={TXT}>
                  {k}
                </text>
              ))}
              <text x={(m.l + W1 - m.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                número de clusters k
              </text>
            </g>
            <line x1={x(K)} x2={x(K)} y1={m.t} y2={H - m.b} stroke="var(--viz-3)" strokeWidth={1.5} strokeDasharray="4 3" />
            <SvgText x={x(K) + 4} y={m.t + 8} color="var(--viz-3)">
              {`K = ${K}`}
            </SvgText>
            <polygon
              points={[...curve.map((c) => `${x(c.k)},${y(Math.min(1.05, c.mean + c.sd))}`), ...[...curve].reverse().map((c) => `${x(c.k)},${y(Math.max(0, c.mean - c.sd))}`)].join(' ')}
              fill="var(--viz-1)"
              opacity={0.16}
            />
            <polyline points={curve.map((c) => `${x(c.k)},${y(c.mean)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth={2.25} />
            {curve.map((c) => (
              <circle key={c.k} cx={x(c.k)} cy={y(c.mean)} r={c.k === best.k ? 6 : c.k === kSel ? 5 : 3.5} fill={c.k === best.k ? 'var(--viz-5)' : 'var(--viz-1)'} stroke={c.k === kSel ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={c.k === kSel ? 2 : 1.5} />
            ))}
          </svg>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: narrow ? gap : 0 }}>
          {[
            { lab: pair.a, t: (en ? 'Replicate A' : 'Réplica A') },
            { lab: pair.b, t: (en ? 'Replicate B' : 'Réplica B') },
          ].map((r) => (
            <div key={r.t} style={{ minWidth: 0 }}>
              <div style={panelTitle}>
                <RichText text={`${r.t}: k-means ${en ? "with" : "con"} $k = ${kSel}$ ${en ? "on a resample" : "sobre un remuestreo"}`} />
              </div>
              <svg viewBox={`0 0 ${ws} ${hs}`} width={ws} height={hs} role="img" aria-label={`${r.t}: ${en ? "partition of all points" : "partición de todos los puntos"}`} style={{ display: 'block', maxWidth: '100%' }}>
                {ds.pts.map((p, i) => (
                  <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={2.6} fill={CLUSTER_COLORS[r.lab[i] % CLUSTER_COLORS.length]} fillOpacity={0.85} stroke="var(--viz-surface)" strokeWidth={0.4} />
                ))}
              </svg>
            </div>
          ))}
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? 'mean stability and $\\pm 1$ standard deviation band' : 'estabilidad media y banda $\\pm 1$ desv. típica'), color: 'var(--viz-1)', kind: 'area' },
          { label: (en ? '$k$ with highest stability' : '$k$ de mayor estabilidad'), color: 'var(--viz-5)', kind: 'dot' },
          { label: (en ? 'true $K$' : '$K$ verdadero'), color: 'var(--viz-3)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
