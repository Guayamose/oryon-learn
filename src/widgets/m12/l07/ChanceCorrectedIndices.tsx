import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, panelTitle, scaleOf, linearTicks, SvgText, TXT, minus } from './lib';
import { contingency, randIndex, nmi, adjustedRand, ami, mutualInfo, expectedMI } from './core';

/*
  Interactivo 2 de m12-l07: índices que suben sin información.
  Pregunta: ¿qué pasa con Rand, NMI, ARI y AMI cuando comparas una verdad fija con particiones que no saben nada de ella?
  Modelo explícito: n puntos con una verdad equilibrada de K clases (n/K por clase). La partición con k clusters asigna a
  cada punto, con probabilidad rho, un cluster que respeta la verdad (si k <= K, clase mod k; si k > K, un subcluster
  elegido al azar entre los k/K en que se parte su clase) y, con probabilidad 1 - rho, un cluster uniforme en {0, ..., k-1}.
  Con rho = 0 la partición es independiente de la verdad. Para cada k se promedian R = 30 réplicas con semilla fija
  (media y desviación típica), con las definiciones de core.ts verificadas contra scikit-learn (NMI y AMI con
  normalización aritmética).
*/

const R = 30;
const NAMES = ['Rand', 'NMI', 'ARI', 'AMI'] as const;
const COLORS = ['var(--viz-2)', 'var(--viz-5)', 'var(--viz-1)', 'var(--viz-3)'];
const INIT = { n: 100, K: 4, kmax: 40, rho: 0, kSel: 12 };

interface Row {
  k: number;
  mean: number[]; // Rand, NMI, ARI, AMI
  sd: number[];
  mi: number;
  emi: number;
}

function simulate(n: number, K: number, kmax: number, rho: number): Row[] {
  const g = rng(31);
  const truth = Array.from({ length: n }, (_, i) => Math.floor((i * K) / n));
  const rows: Row[] = [];
  for (let k = 2; k <= kmax; k++) {
    const vals: number[][] = [[], [], [], []];
    let mi = 0;
    let emi = 0;
    for (let r = 0; r < R; r++) {
      const lab = truth.map((t) => {
        if (g.uniform() >= rho) return Math.floor(g.uniform() * k);
        if (k <= K) return t % k;
        const m = Math.ceil((k - t) / K); // subclusters disponibles para la clase t: t, t + K, t + 2K, ... < k
        return t + K * Math.floor(g.uniform() * m);
      });
      const ct = contingency(truth, lab);
      vals[0].push(randIndex(ct));
      vals[1].push(nmi(ct));
      vals[2].push(adjustedRand(ct));
      vals[3].push(ami(ct));
      mi += mutualInfo(ct) / R;
      emi += expectedMI(ct) / R;
    }
    const mean = vals.map((v) => v.reduce((a, b) => a + b, 0) / R);
    const sd = vals.map((v, i) => Math.sqrt(v.reduce((a, b) => a + (b - mean[i]) ** 2, 0) / R));
    rows.push({ k, mean, sd, mi, emi });
  }
  return rows;
}

export default function ChanceCorrectedIndices({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [n, setN] = useState(INIT.n);
  const [K, setK] = useState(INIT.K);
  const [kmaxRaw, setKmax] = useState(INIT.kmax);
  const kmax = Math.min(kmaxRaw, n);
  const [rho, setRho] = useState(INIT.rho);
  const [kSel, setKSel] = useState(INIT.kSel);

  const rows = useMemo(() => simulate(n, K, kmax, rho), [n, K, kmax, rho]);
  const ks = Math.min(Math.max(kSel, 2), kmax);
  const cur = rows[ks - 2];
  const argmax = (idx: number) => rows.reduce((b, r) => (r.mean[idx] > b.mean[idx] ? r : b), rows[0]).k;

  const gap = 12;
  const W1 = narrow ? Math.max(240, w) : Math.floor((Math.max(240, w) - gap) * 0.58);
  const W2 = narrow ? Math.max(240, w) : Math.max(200, Math.max(240, w) - gap - W1);
  const H = narrow ? 240 : 340;
  const m = { l: 36, r: 10, t: 12, b: 32 };

  const x1 = scaleOf(2, kmax, m.l, W1 - m.r);
  const y1 = scaleOf(-0.2, 1, H - m.b, m.t);
  const miMax = Math.max(0.1, ...rows.map((r) => r.mi), ...rows.map((r) => r.emi)) * 1.12;
  const x2 = scaleOf(2, kmax, m.l + 4, W2 - m.r);
  const y2 = scaleOf(0, miMax, H - m.b, m.t);

  const kTicks = linearTicks(2, kmax, narrow ? 4 : 6);
  const band = (idx: number) => {
    const up = rows.map((r) => `${x1(r.k)},${y1(Math.min(1, r.mean[idx] + r.sd[idx]))}`);
    const dn = rows.map((r) => `${x1(r.k)},${y1(Math.max(-0.2, r.mean[idx] - r.sd[idx]))}`).reverse();
    return [...up, ...dn].join(' ');
  };

  const reset = () => {
    setN(INIT.n);
    setK(INIT.K);
    setKmax(INIT.kmax);
    setRho(INIT.rho);
    setKSel(INIT.kSel);
  };

  const msg =
    rho === 0
      ? (en ? `Partitions are independent of ground truth, so shared information is zero. Yet with $k = ${ks}$ the Rand index is ${num(cur.mean[0], 2)} and NMI is ${num(cur.mean[1], 2)}; ARI and AMI are ${num(cur.mean[2], 3)} and ${num(cur.mean[3], 3)}. NMI rises because empirical mutual information in a ${K} × ${ks} table with ${n} points is positive even without a relationship (${num(cur.mi, 2)} nats, versus an expected value of ${num(cur.emi, 2)}).` : `Las particiones son independientes de la verdad, así que la información compartida es nula. Aun así, con $k = ${ks}$ el índice de Rand vale ${num(cur.mean[0], 2)} y la NMI ${num(cur.mean[1], 2)}; ARI y AMI valen ${num(cur.mean[2], 3)} y ${num(cur.mean[3], 3)}. La NMI sube porque la información mutua empírica de una tabla ${K} × ${ks} con ${n} puntos es positiva aunque no haya relación (${num(cur.mi, 2)} nats, frente a un valor esperado de ${num(cur.emi, 2)}).`)
      : (en ? `With $\\rho = ${num(rho, 2)}$ a fraction of points copies its class. With $k = ${ks}$: ARI ${num(cur.mean[2], 2)}, AMI ${num(cur.mean[3], 2)}, NMI ${num(cur.mean[1], 2)}, Rand ${num(cur.mean[0], 2)}. Corrected indices only rise when there is signal, and signal weakens when $k$ moves away from $K = ${K}$ and clusters split.` : `Con $\\rho = ${num(rho, 2)}$ una fracción de los puntos copia su clase. Con $k = ${ks}$: ARI ${num(cur.mean[2], 2)}, AMI ${num(cur.mean[3], 2)}, NMI ${num(cur.mean[1], 2)}, Rand ${num(cur.mean[0], 2)}. Los índices corregidos solo suben cuando hay señal, y la señal pierde fuerza cuando $k$ se aleja de $K = ${K}$ y los clusters se parten.`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Keep $\\rho = 0$ (uninformative partitions) and increase $k_{\\max}$: which indices stay near 0? Then increase $\\rho$ and see where each peaks." : "Deja $\\rho = 0$ (particiones sin información) y sube $k_{\\max}$: ¿qué índices siguen cerca de 0? Después sube $\\rho$ y mira dónde alcanza su máximo cada uno."}
      controls={
        <>
          <Slider label={en ? "Points $n$" : "Puntos $n$"} value={n} min={40} max={400} step={10} onChange={setN} format={(v) => String(v)} />
          <Slider label={en ? "True classes $K$" : "Clases verdaderas $K$"} value={K} min={2} max={10} step={1} onChange={setK} format={(v) => String(v)} />
          <Slider label={en ? "Maximum clusters $k_{\\max}$" : "Máximo de clusters $k_{\\max}$"} value={kmax} min={10} max={Math.min(80, n)} step={1} onChange={setKmax} format={(v) => String(v)} />
          <Slider label={en ? "Shared information $\\rho$" : "Información compartida $\\rho$"} value={rho} min={0} max={1} step={0.05} onChange={setRho} format={(v) => num(v, 2)} color="var(--viz-5)" />
          <Slider label={en ? "Select $k$" : "Marcar $k$"} value={ks} min={2} max={kmax} step={1} onChange={setKSel} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? "Rand, NMI with" : "Rand, NMI con"} $k = ${ks}$`} value={`${num(cur.mean[0], 3)}, ${num(cur.mean[1], 3)}`} color="var(--viz-2)" />
          <Readout label={`${en ? "ARI, AMI with" : "ARI, AMI con"} $k = ${ks}$`} value={`${num(cur.mean[2], 3)}, ${num(cur.mean[3], 3)}`} color="var(--viz-1)" emphasis />
          {rho === 0 ? (
            <Readout label={en ? "Largest mean $|\\mathrm{AMI}|$ across all $k$" : "Mayor $|\\mathrm{AMI}|$ medio entre todos los $k$"} value={num(Math.max(...rows.map((r) => Math.abs(r.mean[3]))), 3)} />
          ) : (
            <Readout label={en ? "$k$ maximizing NMI / AMI" : "$k$ que maximiza NMI / AMI"} value={`${argmax(1)} / ${argmax(3)}`} />
          )}
          <Callout tone={rho === 0 ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${W1}fr) minmax(0, ${W2}fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Mean (line) and ± 1 standard deviation (band) of ${R} partitions per $k$` : `Media (línea) y ± 1 desv. típica (banda) de ${R} particiones por cada $k$`} />
          </div>
          <svg viewBox={`0 0 ${W1} ${H}`} width={W1} height={H} role="img" aria-label={en ? "Indices versus number of clusters" : "Índices frente al número de clusters"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                <g key={v}>
                  <line x1={m.l} x2={W1 - m.r} y1={y1(v)} y2={y1(v)} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={v === 0 ? 1.25 : 1} />
                  <text x={m.l - 5} y={y1(v) + 3.8} textAnchor="end" style={TXT}>
                    {minus(String(v))}
                  </text>
                </g>
              ))}
              {kTicks.map((t) => (
                <text key={t.v} x={x1(t.v)} y={H - m.b + 14} textAnchor="middle" style={TXT}>
                  {t.label}
                </text>
              ))}
              <text x={(m.l + W1 - m.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                número de clusters de la partición aleatoria, k
              </text>
            </g>
            {NAMES.map((_, idx) => (
              <polygon key={`b${idx}`} points={band(idx)} fill={COLORS[idx]} opacity={0.14} />
            ))}
            {/* AMI debajo y más ancha, ARI encima y más fina: con rho = 0 las dos coinciden en 0 y deben verse ambas */}
            {[0, 1, 3, 2].map((idx) => (
              <polyline
                key={NAMES[idx]}
                points={rows.map((r) => `${x1(r.k)},${y1(r.mean[idx])}`).join(' ')}
                fill="none"
                stroke={COLORS[idx]}
                strokeWidth={idx === 3 ? 5 : idx === 2 ? 1.75 : 2}
                strokeOpacity={idx === 3 ? 0.7 : 1}
                strokeDasharray={idx < 2 ? '5 3' : undefined}
              />
            ))}
            <line x1={x1(ks)} x2={x1(ks)} y1={m.t} y2={H - m.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
            {NAMES.map((_, idx) => (
              <circle key={`d${idx}`} cx={x1(ks)} cy={y1(cur.mean[idx])} r={3.8} fill={COLORS[idx]} stroke="var(--viz-surface)" strokeWidth={1.5} />
            ))}
            {rho > 0 ? (
              <SvgText x={x1(Math.min(K, kmax))} y={m.t + 8} anchor="middle" color="var(--ink-2)">
                {`k = K = ${K}`}
              </SvgText>
            ) : null}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Mutual information $I$ and its expected value $\\E[I]$ (nats)" : "Información mutua $I$ y su valor esperado $\\E[I]$ (nats)"} />
          </div>
          <svg viewBox={`0 0 ${W2} ${H}`} width={W2} height={H} role="img" aria-label={en ? "Empirical and expected mutual information versus k" : "Información mutua empírica y esperada frente a k"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {linearTicks(0, miMax, 4).map((t) => (
                <g key={t.v}>
                  <line x1={m.l + 4} x2={W2 - m.r} y1={y2(t.v)} y2={y2(t.v)} stroke="var(--viz-grid)" />
                  <text x={m.l - 1} y={y2(t.v) + 3.8} textAnchor="end" style={TXT}>
                    {t.label}
                  </text>
                </g>
              ))}
              <line x1={m.l + 4} x2={W2 - m.r} y1={H - m.b} y2={H - m.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              {kTicks.map((t) => (
                <text key={t.v} x={x2(t.v)} y={H - m.b + 14} textAnchor="middle" style={TXT}>
                  {t.label}
                </text>
              ))}
              <text x={(m.l + W2 - m.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                k
              </text>
            </g>
            <polyline points={rows.map((r) => `${x2(r.k)},${y2(r.mi)}`).join(' ')} fill="none" stroke="var(--viz-5)" strokeWidth={2.25} />
            <polyline points={rows.map((r) => `${x2(r.k)},${y2(r.emi)}`).join(' ')} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="5 3" />
            <line x1={x2(ks)} x2={x2(ks)} y1={m.t} y2={H - m.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
            <circle cx={x2(ks)} cy={y2(cur.mi)} r={3.8} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <circle cx={x2(ks)} cy={y2(cur.emi)} r={3.8} fill="var(--ink-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: 'Rand', color: 'var(--viz-2)', kind: 'dash' },
          { label: 'NMI', color: 'var(--viz-5)', kind: 'dash' },
          { label: 'ARI', color: 'var(--viz-1)', kind: 'line' },
          { label: 'AMI', color: 'var(--viz-3)', kind: 'line' },
          { label: (en ? 'mutual information $I$ (right)' : 'información mutua $I$ (derecha)'), color: 'var(--viz-5)', kind: 'line' },
          { label: (en ? 'expected value $\\E[I]$ (right)' : 'valor esperado $\\E[I]$ (derecha)'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
