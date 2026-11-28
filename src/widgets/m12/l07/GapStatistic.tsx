import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, panelTitle, scaleOf, linearTicks, fitScales, CLUSTER_COLORS, SvgText, TXT, minus } from './lib';
import { gapStatistic, kmeans, bbox } from './core';
import { customBlobs, uniformSquare, type Dataset } from './data';
import type { Pt } from './core';

/*
  Interactivo 5 de m12-l07: el estadístico gap.
  Pregunta: ¿qué compara el gap, qué elige la regla de una desviación típica y cuándo se equivoca?
  Modelo explícito: 150 puntos de cuatro conjuntos con semilla (data.ts): tres nubes gaussianas en fila, tres en triángulo
  equilátero, dos parejas de nubes y una nube uniforme sin estructura. W_k es la inercia de k-means (k-means++, 2
  arranques); la referencia es uniforme en la caja envolvente de los datos con B muestras (core.ts, gapStatistic).
  Gap(k) = media de log W_k de la referencia - log W_k observado; s_k = sd * sqrt(1 + 1/B); k elegido: menor k con
  Gap(k) >= Gap(k+1) - s_{k+1} (Tibshirani, Walther y Hastie, 2001). Se muestra también el máximo global del gap.
*/

type Key = 'line' | 'tri' | 'pairs' | 'unif';
const KMAX = 8;
const CENTERS: Record<Exclude<Key, 'unif'>, Pt[]> = {
  line: [[0, 0], [6, 0], [13, 0]],
  tri: [[0, 0], [5, 0], [2.5, 4.33]],
  pairs: [[0, 0], [5, 0], [14, 0], [19, 0]],
};
const LABEL: Record<Key, string> = { line: '3 nubes en fila', tri: '3 nubes en triángulo', pairs: 'dos parejas de nubes', unif: 'sin estructura' };
const TRUE_K: Record<Key, number> = { line: 3, tri: 3, pairs: 4, unif: 1 };
const INIT = { key: 'tri' as Key, B: 10, sep: 1, ref: false };

function makeData(key: Key, sep: number): Dataset {
  if (key === 'unif') return uniformSquare(150, 7301);
  return customBlobs(CENTERS[key], key === 'pairs' ? 38 : 50, 7400 + (key === 'line' ? 1 : key === 'tri' ? 2 : 3), sep);
}

export default function GapStatistic({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [key, setKey] = useState<Key>(INIT.key);
  const [B, setB] = useState(INIT.B);
  const [sep, setSep] = useState(INIT.sep);
  const [showRef, setShowRef] = useState(INIT.ref);

  const ds = useMemo(() => makeData(key, sep), [key, sep]);
  const X = useMemo(() => ds.pts.map((p) => [p[0], p[1]]), [ds]);
  const g = useMemo(() => gapStatistic(X, KMAX, B, rng(77), 2), [X, B]);
  const kGlobal = g.gap.indexOf(Math.max(...g.gap)) + 1;
  const part = useMemo(() => kmeans(X, g.khat, rng(5).uniform, 4).labels, [X, g.khat]);
  const sample = useMemo(() => {
    const { lo, hi } = bbox(X);
    const r = rng(1234);
    return X.map(() => [lo[0] + (hi[0] - lo[0]) * r.uniform(), lo[1] + (hi[1] - lo[1]) * r.uniform()] as Pt);
  }, [X]);

  const gap = 12;
  const W1 = narrow ? Math.max(240, w) : Math.floor((Math.max(240, w) - gap) * 0.42);
  const W2 = narrow ? Math.max(240, w) : Math.max(220, Math.max(240, w) - gap - W1);
  const H1 = narrow ? 250 : 340;
  const H2 = narrow ? 190 : 150;
  const frame = useMemo(() => [...ds.pts, ...sample], [ds, sample]);
  const { sx, sy } = useMemo(() => fitScales(frame, W1, H1, 12), [frame, W1, H1]);

  const mg = { l: 36, r: 10, t: 8, b: 22 };
  const x = scaleOf(0.4, KMAX + 0.6, mg.l, W2 - mg.r);
  const lo1 = Math.min(...g.logW, ...g.logWref) - 0.2;
  const hi1 = Math.max(...g.logW, ...g.logWref) + 0.2;
  const y1 = scaleOf(lo1, hi1, H2 - mg.b, mg.t);
  const gmin = Math.min(0, ...g.gap.map((v, i) => v - g.s[i]));
  const gmax = Math.max(0.1, ...g.gap.map((v, i) => v + g.s[i])) * 1.05;
  const y2 = scaleOf(gmin * 1.1, gmax, H2 - mg.b, mg.t + 16); // hueco arriba para el rótulo de la regla
  const bw = Math.max(5, (x(2) - x(1)) * 0.55);
  const kk = g.khat;
  const nextLow = kk < KMAX ? g.gap[kk] - g.s[kk] : null;

  const reset = () => {
    setKey(INIT.key);
    setB(INIT.B);
    setSep(INIT.sep);
    setShowRef(INIT.ref);
  };

  const ok = kk === TRUE_K[key];
  const msg =
    key === 'unif'
      ? (en ? `Without structure, the gap fluctuates around 0 (the largest is ${num(Math.max(...g.gap), 2)} at $k = ${kGlobal}$, just above its error ${num(g.s[kGlobal - 1], 2)}), and the rule selects $\\hat k = ${kk}$: the statistic can indicate “there are no groups here”. Notice that $\\log W_k$ drops just like the reference.` : `Sin estructura, el gap fluctúa alrededor de 0 (el mayor es ${num(Math.max(...g.gap), 2)} en $k = ${kGlobal}$, apenas por encima de su error ${num(g.s[kGlobal - 1], 2)}), y la regla elige $\\hat k = ${kk}$: el estadístico sabe decir «aquí no hay grupos». Fíjate en que $\\log W_k$ baja igual que la referencia.`)
      : ok
        ? (en ? `The rule selects $\\hat k = ${kk}$, the groups that generated the data. $\\log W_k$ drops sharply until $k = ${TRUE_K[key]}$, much more than the reference, and the gap peaks there (${num(g.gap[TRUE_K[key] - 1], 2)}).` : `La regla elige $\\hat k = ${kk}$, los grupos que generaron los datos. $\\log W_k$ cae en picado hasta $k = ${TRUE_K[key]}$, bastante más que la referencia, y el gap marca el máximo ahí (${num(g.gap[TRUE_K[key] - 1], 2)}).`)
        : (en ? `The rule selects $\\hat k = ${kk}$, not the ${TRUE_K[key]} grupos verdaderos. El máximo global del gap sí está at $k = ${kGlobal}$ (${num(g.gap[kGlobal - 1], 2)}), but earlier the condition already holds $\\mathrm{Gap}(${kk}) = ${num(g.gap[kk - 1], 2)} \\ge \\mathrm{Gap}(${kk + 1}) - s_{${kk + 1}} = ${num(nextLow ?? 0, 2)}$ and the rule stops at the first candidate.` : `La regla elige $\\hat k = ${kk}$, no los ${TRUE_K[key]} grupos verdaderos. El máximo global del gap sí está en $k = ${kGlobal}$ (${num(g.gap[kGlobal - 1], 2)}), pero antes ya se cumple $\\mathrm{Gap}(${kk}) = ${num(g.gap[kk - 1], 2)} \\ge \\mathrm{Gap}(${kk + 1}) - s_{${kk + 1}} = ${num(nextLow ?? 0, 2)}$ y la regla se detiene en el primer candidato.`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "The initial state is the triangle: the one-standard-error rule stops at $k = 1$ even though the gap peaks at $k = 3$. Switch to “in a row” and compare; then reduce separation." : "El estado inicial es el triángulo: la regla de una desviación típica se detiene en $k = 1$ aunque el máximo del gap esté en $k = 3$. Cambia a «en fila» y compara; luego acerca los grupos con la separación."}
      controls={
        <>
          <Segmented
            label={en ? "Data" : "Datos"}
            value={key}
            options={(['line', 'tri', 'pairs', 'unif'] as Key[]).map((k) => ({ value: k, label: en ? ({ line: '3 clouds in a row', tri: '3 clouds in a triangle', pairs: 'two pairs of clouds', unif: 'no structure' })[k] : LABEL[k] }))}
            onChange={(v) => setKey(v as Key)}
          />
          <Slider label={en ? "Separation (× initial)" : "Separación (× la de partida)"} value={sep} min={0.4} max={1.4} step={0.05} onChange={setSep} format={(v) => num(v, 2)} disabled={key === 'unif'} color="var(--viz-5)" />
          <Slider label={en ? "Reference samples $B$" : "Muestras de referencia $B$"} value={B} min={5} max={40} step={5} onChange={setB} format={(v) => String(v)} />
          <Toggle label={en ? "Show a reference sample" : "Mostrar una muestra de referencia"} checked={showRef} onChange={setShowRef} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\hat k$ (one-standard-error rule)" : "$\\hat k$ (regla de una desv. típica)"} value={String(kk)} color={ok ? 'var(--viz-3)' : 'var(--viz-8)'} emphasis />
          <Readout label={en ? "$k$ at the global gap maximum" : "$k$ del máximo global del gap"} value={String(kGlobal)} />
          <Readout label={en ? "$k$ true" : "$k$ verdadero"} value={String(TRUE_K[key])} color="var(--ink-2)" />
          <Callout tone={ok ? 'good' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${W1}fr) minmax(0, ${W2}fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`${en ? "Data (color: k-means with" : "Datos (color: k-means con"} $k = ${kk}$)${showRef ? (en ? " and a uniform reference sample (hollow)" : " y una muestra uniforme de referencia (huecos)") : ""}`} />
          </div>
          <svg viewBox={`0 0 ${W1} ${H1}`} width={W1} height={H1} role="img" aria-label={en ? "Data and reference sample" : "Datos y muestra de referencia"} style={{ display: 'block', maxWidth: '100%' }}>
            {showRef
              ? sample.map((p, i) => <circle key={`r${i}`} cx={sx(p[0])} cy={sy(p[1])} r={2.6} fill="none" stroke="var(--ink-3)" strokeWidth={1} />)
              : null}
            {ds.pts.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={3} fill={CLUSTER_COLORS[part[i] % CLUSTER_COLORS.length]} fillOpacity={0.85} stroke="var(--viz-surface)" strokeWidth={0.5} />
            ))}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$\\log W_k$ observed and expected under the reference (band: $\\pm s_k$)" : "$\\log W_k$ observado y esperado bajo la referencia (banda: $\\pm s_k$)"} />
          </div>
          <svg viewBox={`0 0 ${W2} ${H2}`} width={W2} height={H2} role="img" aria-label={en ? "Log within-cluster dispersion versus k" : "Logaritmo de la dispersión intra-cluster frente a k"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {linearTicks(lo1, hi1, 3).map((t) => (
                <g key={t.v}>
                  <line x1={mg.l} x2={W2 - mg.r} y1={y1(t.v)} y2={y1(t.v)} stroke="var(--viz-grid)" />
                  <text x={mg.l - 5} y={y1(t.v) + 3.8} textAnchor="end" style={TXT}>
                    {t.label}
                  </text>
                </g>
              ))}
              <line x1={mg.l} x2={W2 - mg.r} y1={H2 - mg.b} y2={H2 - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              {g.ks.map((k) => (
                <text key={k} x={x(k)} y={H2 - mg.b + 13} textAnchor="middle" style={TXT}>
                  {k}
                </text>
              ))}
            </g>
            <polygon
              points={[...g.ks.map((k, i) => `${x(k)},${y1(g.logWref[i] + g.s[i])}`), ...[...g.ks].reverse().map((k) => `${x(k)},${y1(g.logWref[k - 1] - g.s[k - 1])}`)].join(' ')}
              fill="var(--ink-3)"
              opacity={0.25}
            />
            <polyline points={g.ks.map((k, i) => `${x(k)},${y1(g.logWref[i])}`).join(' ')} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="5 3" />
            <polyline points={g.ks.map((k, i) => `${x(k)},${y1(g.logW[i])}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth={2.25} />
            {g.ks.map((k, i) => (
              <circle key={k} cx={x(k)} cy={y1(g.logW[i])} r={3.4} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.2} />
            ))}
          </svg>
          <div style={panelTitle}>
            <RichText text={en ? "$\\mathrm{Gap}(k)$ with error bars $s_k$; the rule stops at the first marked $k$" : "$\\mathrm{Gap}(k)$ con barras de error $s_k$; la regla se detiene en el primer $k$ marcado"} />
          </div>
          <svg viewBox={`0 0 ${W2} ${H2}`} width={W2} height={H2} role="img" aria-label={en ? "Gap statistic versus k" : "Estadístico gap frente a k"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {linearTicks(gmin * 1.1, gmax, 3).map((t) => (
                <g key={t.v}>
                  <line x1={mg.l} x2={W2 - mg.r} y1={y2(t.v)} y2={y2(t.v)} stroke={Math.abs(t.v) < 1e-9 ? 'var(--viz-axis)' : 'var(--viz-grid)'} />
                  <text x={mg.l - 5} y={y2(t.v) + 3.8} textAnchor="end" style={TXT}>
                    {t.label}
                  </text>
                </g>
              ))}
              {g.ks.map((k) => (
                <text key={k} x={x(k)} y={H2 - mg.b + 13} textAnchor="middle" style={TXT}>
                  {k}
                </text>
              ))}
            </g>
            {g.ks.map((k, i) => {
              const v = g.gap[i];
              const top = Math.min(y2(v), y2(0));
              return (
                <g key={k}>
                  <rect x={x(k) - bw / 2} y={top} width={bw} height={Math.max(0.5, Math.abs(y2(v) - y2(0)))} fill={k === kk ? 'var(--viz-5)' : k === kGlobal ? 'var(--viz-3)' : 'var(--viz-1)'} opacity={k === kk || k === kGlobal ? 0.95 : 0.55} />
                  <line x1={x(k)} x2={x(k)} y1={y2(v - g.s[i])} y2={y2(v + g.s[i])} stroke="var(--ink)" strokeWidth={1.25} />
                  <line x1={x(k) - 3} x2={x(k) + 3} y1={y2(v - g.s[i])} y2={y2(v - g.s[i])} stroke="var(--ink)" strokeWidth={1.25} />
                  <line x1={x(k) - 3} x2={x(k) + 3} y1={y2(v + g.s[i])} y2={y2(v + g.s[i])} stroke="var(--ink)" strokeWidth={1.25} />
                </g>
              );
            })}
            {nextLow !== null ? (
              <>
                <line x1={x(kk) - bw / 2} x2={x(kk + 1) + bw / 2} y1={y2(g.gap[kk - 1])} y2={y2(g.gap[kk - 1])} stroke="var(--viz-5)" strokeWidth={1.5} strokeDasharray="4 3" />
                <circle cx={x(kk + 1)} cy={y2(nextLow)} r={3.4} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1} />
              </>
            ) : null}
            <SvgText x={W2 - mg.r} y={mg.t + 9} anchor="end" color="var(--ink-2)">
              {`Gap(${kk}) = ${minus(num(g.gap[kk - 1], 2))}${nextLow !== null ? `  ${en ? "versus" : "frente a"}  Gap(${kk + 1}) − s = ${minus(num(nextLow, 2))}` : ''}`}
            </SvgText>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? '$\\log W_k$ of your data' : '$\\log W_k$ de tus datos'), color: 'var(--viz-1)', kind: 'line' },
          { label: (en ? 'mean $\\log W_k$ in the reference' : 'media de $\\log W_k$ en la referencia'), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? '$k$ chosen by the one-standard-error rule' : '$k$ elegido por la regla de una desv. típica'), color: 'var(--viz-5)', kind: 'area' },
          { label: (en ? 'global gap maximum' : 'máximo global del gap'), color: 'var(--viz-3)', kind: 'area' },
        ]}
      />
    </Widget>
  );
}
