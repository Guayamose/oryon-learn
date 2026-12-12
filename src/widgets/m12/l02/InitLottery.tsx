import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, usePlot, Slider, Segmented, Readout, Callout, RichText, Legend, rng } from '@/widgets/kit';
import { useWidth, num, pct, r2, Frame, SvgText, scaleOf, linearTicks, panelTitle } from './lib';
import { lloyd, randomInit, kmeansppInit } from './core';

/*
  Interactivo 2 de m12-l02: la lotería de la inicialización.
  Pregunta: con k = 9 y nueve grupos bien separados, ¿cuántas veces acaba Lloyd en un óptimo local malo, y cuánto lo evitan k-means++ y n_init?
  Modelo explícito: 9 gaussianas isótropas de desviación sigma sobre la rejilla {-4, 0, 4}^2 (40 puntos cada una, 360 en total).
  Se lanzan 200 ejecuciones de Lloyd con k puntos al azar y 200 con siembra k-means++, cada una con su semilla.
  «Óptimo bueno»: J <= 1.03 veces la mejor inercia de las 400 ejecuciones (no es un óptimo demostrado).
  Con n_init = m se toma la mejor de m ejecuciones: la probabilidad de acertar es 1 - (1 - p)^m con p la frecuencia observada.
*/

const K = 9;
const PER = 40;
const CENTERS: [number, number][] = [];
for (const gy of [-4, 0, 4]) for (const gx of [-4, 0, 4]) CENTERS.push([gx, gy]);
const N = K * PER;
const Z = (() => {
  const g = rng(3301);
  return Float64Array.from({ length: N * 2 }, () => g.normal());
})();
const R = 200;
const TOL = 1.03;

interface Run {
  J: number;
  C: Float64Array;
  iters: number;
}

function makeX(sigma: number): Float64Array {
  const X = new Float64Array(N * 2);
  for (let i = 0; i < N; i++) {
    const c = CENTERS[Math.floor(i / PER)];
    X[2 * i] = c[0] + sigma * Z[2 * i];
    X[2 * i + 1] = c[1] + sigma * Z[2 * i + 1];
  }
  return X;
}

function experiment(X: Float64Array): { rand: Run[]; pp: Run[] } {
  const rand: Run[] = [];
  const pp: Run[] = [];
  for (let r = 0; r < R; r++) {
    const a = lloyd(X, N, 2, randomInit(X, N, 2, K, rng(10000 + r)), K, 100);
    rand.push({ J: a.J, C: a.C, iters: a.iters });
    const b = lloyd(X, N, 2, kmeansppInit(X, N, 2, K, rng(20000 + r)), K, 100);
    pp.push({ J: b.J, C: b.C, iters: b.iters });
  }
  rand.sort((u, v) => u.J - v.J);
  pp.sort((u, v) => u.J - v.J);
  return { rand, pp };
}

/**
 * Radio alrededor del centro de una gaussiana dentro del cual un centroide cuenta como suyo. La rejilla tiene paso 4: un centroide
 * a medio camino entre dos grupos está a 2 de ambos, y en las mejores soluciones ninguno se aleja más de 1.4 de su centro (sigma <= 1.4).
 */
const OWN = 1.5;

/**
 * Centroides por grupo verdadero: un centroide pertenece a la gaussiana cuyo centro tiene a menos de OWN;
 * si no tiene ninguna tan cerca, está entre grupos (owner = -1) y no cubre ninguno.
 */
function coverage(C: Float64Array): { owner: number[]; count: number[] } {
  const count = new Array(K).fill(0);
  const owner: number[] = [];
  for (let c = 0; c < K; c++) {
    let best = -1;
    let bd = OWN * OWN;
    CENTERS.forEach((q, b) => {
      const d = (C[2 * c] - q[0]) ** 2 + (C[2 * c + 1] - q[1]) ** 2;
      if (d < bd) {
        bd = d;
        best = b;
      }
    });
    owner.push(best);
    if (best >= 0) count[best]++;
  }
  return { owner, count };
}

const centroidColor = (cov: { owner: number[]; count: number[] }, c: number) =>
  cov.owner[c] < 0 ? 'var(--viz-2)' : cov.count[cov.owner[c]] === 1 ? 'var(--viz-3)' : 'var(--viz-8)';

function Solution({ C, X, cov }: { C: Float64Array; X: Float64Array; cov: { owner: number[]; count: number[] } }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {Array.from({ length: N }, (_, i) => (
        <circle key={i} cx={r2(sx(X[2 * i]))} cy={r2(sy(X[2 * i + 1]))} r={2.2} fill="var(--viz-1)" opacity={0.4} />
      ))}
      {CENTERS.map((q, b) =>
        cov.count[b] === 0 ? <circle key={`m${b}`} cx={r2(sx(q[0]))} cy={r2(sy(q[1]))} r={15} fill="none" stroke="var(--viz-8)" strokeWidth={2} strokeDasharray="4 3" /> : null,
      )}
      {Array.from({ length: K }, (_, c) => (
        <g key={c}>
          <circle cx={r2(sx(C[2 * c]))} cy={r2(sy(C[2 * c + 1]))} r={7} fill={centroidColor(cov, c)} stroke="var(--viz-surface)" strokeWidth={2} />
          <text x={r2(sx(C[2 * c]))} y={r2(sy(C[2 * c + 1]))} textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight={700} fill="var(--viz-surface)" aria-hidden="true">
            {cov.owner[c] < 0 ? '×' : cov.count[cov.owner[c]] === 1 ? '1' : '+'}
          </text>
        </g>
      ))}
    </g>
  );
}

export default function InitLottery({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [sigma, setSigma] = useState(0.5);
  const [m, setM] = useState(1);
  const [method, setMethod] = useState<'rand' | 'pp'>('rand');
  const [which, setWhich] = useState<'best' | 'median' | 'worst'>('worst');

  const X = useMemo(() => makeX(sigma), [sigma]);
  const ex = useMemo(() => experiment(X), [X]);
  const Jbest = Math.min(ex.rand[0].J, ex.pp[0].J);
  const stats = (runs: Run[]) => {
    const good = runs.filter((r) => r.J <= TOL * Jbest).length / R;
    return { p: good, pm: 1 - (1 - good) ** m, med: runs[R / 2].J / Jbest, worst: runs[R - 1].J / Jbest, iters: runs.reduce((s, r) => s + r.iters, 0) / R };
  };
  const sr = stats(ex.rand);
  const sp = stats(ex.pp);

  // histograma agrupado
  const Jmax = Math.max(ex.rand[R - 1].J, ex.pp[R - 1].J);
  const NB = 36;
  const lo = Jbest * 0.995;
  const bw = (Jmax * 1.005 - lo) / NB;
  const hist = (runs: Run[]) => {
    const c = new Array(NB).fill(0);
    runs.forEach((r) => c[Math.min(NB - 1, Math.floor((r.J - lo) / bw))]++);
    return c;
  };
  const hr = hist(ex.rand);
  const hp = hist(ex.pp);
  const cmax = Math.max(...hr, ...hp);

  const W = Math.max(240, w);
  const H = 190;
  const mg = { l: 40, r: 12, t: 12, b: 34 };
  const sx = scaleOf(lo / Jbest, (lo + NB * bw) / Jbest, mg.l, W - mg.r);
  const sy = scaleOf(0, cmax * 1.1, H - mg.b, mg.t);
  const bpx = (W - mg.l - mg.r) / NB;

  const runs = method === 'rand' ? ex.rand : ex.pp;
  const sel = which === 'best' ? runs[0] : which === 'median' ? runs[R / 2] : runs[R - 1];
  const cov = coverage(sel.C);
  const covered = cov.count.filter((v) => v > 0).length;

  return (
    <Widget locale={locale}
      onReset={() => {
        setSigma(0.5);
        setM(1);
        setMethod('rand');
        setWhich('worst');
      }}
      hint={en ? "Compare the final inertia distributions from 200 runs per method. Show the worst result from random seeding and compare with k-means++. Then increase $n_{\\text{init}}$ and the spread." : "Mira el histograma de la inercia final de 200 ejecuciones de cada método. Abre la peor solución de la siembra al azar y compárala con la de k-means++. Después sube $n_{\\text{init}}$ y aumenta la dispersión."}
      controls={
        <>
          <Slider label={en ? "Cluster spread $\\sigma$" : "Dispersión de cada grupo $\\sigma$"} value={sigma} min={0.4} max={1.4} step={0.05} onChange={setSigma} />
          <Slider label={en ? "Restarts $n_{\\text{init}}$ (keep the best)" : "Reinicios $n_{\\text{init}}$ (se queda la mejor)"} value={m} min={1} max={10} step={1} onChange={setM} />
          <Segmented label={en ? "Show a solution from" : "Abrir una solución de"} value={method} onChange={setMethod} options={[{ value: 'rand', label: (en ? "Random seeding" : 'Siembra al azar') }, { value: 'pp', label: 'k-means++' }]} />
          <Segmented label={en ? "Run to show" : "La"} value={which} onChange={setWhich} options={[{ value: 'best', label: (en ? "best" : 'mejor') }, { value: 'median', label: (en ? "median" : 'mediana') }, { value: 'worst', label: (en ? "worst" : 'peor') }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Random seeding success (1 → $n_{\\text{init}}$)" : "Acierto al azar (1 → $n_{\\text{init}}$)"} value={`${pct(sr.p, 1)} → ${pct(sr.pm, 1)}`} color="var(--viz-8)" />
          <Readout label={en ? "k-means++ success (1 → $n_{\\text{init}}$)" : "Acierto k-means++ (1 → $n_{\\text{init}}$)"} value={`${pct(sp.p, 1)} → ${pct(sp.pm, 1)}`} color="var(--viz-1)" emphasis />
          <Readout label={en ? "$J/J_{\\min}$ median and worst, random" : "$J/J_{\\min}$ mediana y peor, al azar"} value={(en ? `${num(sr.med, 2)} and ${num(sr.worst, 2)}` : `${num(sr.med, 2)} y ${num(sr.worst, 2)}`)} />
          <Readout label={en ? "$J/J_{\\min}$ median and worst, k-means++" : "$J/J_{\\min}$ mediana y peor, k-means++"} value={(en ? `${num(sp.med, 2)} and ${num(sp.worst, 2)}` : `${num(sp.med, 2)} y ${num(sp.worst, 2)}`)} />
          <Readout label={en ? "Mean iterations, random and k-means++" : "Iteraciones medias, al azar y k-means++"} value={(en ? `${num(sr.iters, 1)} and ${num(sp.iters, 1)}` : `${num(sr.iters, 1)} y ${num(sp.iters, 1)}`)} />
          <Callout tone={covered === K ? 'good' : 'warn'}>
            <RichText text={(en ? `Success means final inertia within 1.03 times the minimum. The arrow goes from one run to the best of $n_{\\text{init}} = ${m}$ runs, with probability $1 - (1 - p)^{${m}}$ that at least one succeeds. The selected result (${method === "rand" ? "random" : "k-means++"}, ${which === "best" ? "best" : which === "median" ? "median" : "worst"}) has $J/J_{\\min} = ${num(sel.J / Jbest, 2)}$ and covers ${covered} of ${K} clusters${covered < K ? ". Dashed rings mark the clusters left without a centroid" : ""}.` : `Acierto: inercia final hasta 1.03 veces la mínima. La flecha va de una ejecución a la mejor de $n_{\\text{init}} = ${m}$, con probabilidad $1 - (1 - p)^{${m}}$ de que acierte alguna. La solución abierta (${method === 'rand' ? (en ? "random" : 'al azar') : 'k-means++'}, ${which === 'best' ? (en ? "best" : 'mejor') : which === 'median' ? (en ? "median" : 'mediana') : (en ? "worst" : 'peor')}) tiene $J/J_{\\min} = ${num(sel.J / Jbest, 2)}$ y cubre ${covered} de ${K} grupos${covered < K ? '; los anillos discontinuos marcan los grupos que se han quedado sin centroide' : ''}.`)} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Final inertia of 200 Lloyd runs per method, divided by the best among all 400" : "Inercia final de 200 ejecuciones de Lloyd por método, dividida entre la mejor de las 400"} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={linearTicks(lo / Jbest, (lo + NB * bw) / Jbest, 6, (v) => num(v, 2))} yTicks={linearTicks(0, cmax * 1.1, 3)} xLabel={en ? "final J / minimum observed J" : "J final / J mínimo observado"} yLabel={en ? "runs" : "ejecuciones"} ariaLabel={en ? "Final inertia histogram by seeding method" : "Histograma de la inercia final por método de siembra"}>
          {hr.map((c, b) => (
            <rect key={`r${b}`} x={r2(mg.l + b * bpx + 0.5)} y={sy(c)} width={r2(Math.max(0.5, bpx / 2 - 0.5))} height={r2(Math.max(0, H - mg.b - sy(c)))} fill="var(--viz-8)" opacity={0.85} />
          ))}
          {hp.map((c, b) => (
            <rect key={`p${b}`} x={r2(mg.l + b * bpx + bpx / 2)} y={sy(c)} width={r2(Math.max(0.5, bpx / 2 - 0.5))} height={r2(Math.max(0, H - mg.b - sy(c)))} fill="var(--viz-1)" opacity={0.85} />
          ))}
          <line x1={sx(TOL)} x2={sx(TOL)} y1={mg.t} y2={H - mg.b} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="4 3" />
          <SvgText x={r2(Math.max(sx(TOL), mg.l + bpx) + 5)} y={mg.t + 24} size={10.5}>
            {en ? 'good solution: up to 1.03' : 'óptimo bueno: hasta 1.03'}
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: (en ? "random seeding (left bar)" : 'siembra al azar (barra izquierda)'), color: 'var(--viz-8)', kind: 'area' },
          { label: (en ? 'k-means++ (right bar)' : 'k-means++ (barra derecha)'), color: 'var(--viz-1)', kind: 'area' },
        ]}
      />
      <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
        <RichText text={en ? "Selected solution: 1 marks a centroid covering its cluster alone, + marks a shared cluster, and × marks a centroid between clusters. Dashed rings mark clusters without a centroid." : "Solución abierta: 1 marca un centroide que cubre su grupo por sí solo, + un grupo compartido y × un centroide entre grupos. Los anillos discontinuos marcan grupos sin centroide."} />
      </div>
      <Plot x={[-7.5, 7.5]} y={[-7.5, 7.5]} height={290} grid={false} ticks={false} axes={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }} ariaLabel={en ? "Selected solution: 1 marks a uniquely covered cluster, + a shared cluster, × a centroid between clusters; dashed rings mark uncovered clusters" : "Solución abierta: 1 indica grupo cubierto por un centroide, + grupo compartido, × centroide entre grupos; anillos discontinuos indican grupos sin cubrir"}>
        <Solution C={sel.C} X={X} cov={cov} />
      </Plot>
    </Widget>
  );
}
