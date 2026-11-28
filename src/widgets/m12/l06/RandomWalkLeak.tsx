import { useMemo, useState, type MouseEvent } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, panelTitle, fitScales, scaleOf, linearTicks, CLUSTER_COLORS, SvgText, TXT } from './lib';
import { sqDists, buildGraph, cutValues } from './core';
import { moons } from './data';

/*
  Interactivo 5 de m12-l06: un paseo aleatorio que rara vez cruza.
  Pregunta: ¿por qué un corte normalizado pequeño significa que el paseo aleatorio se queda atrapado en su grupo?
  Modelo explícito: las lunas de data.ts con el grafo de 8 vecinos simétrico y pesos gaussianos (sigma = 0.3), el mismo
  estado inicial del primer interactivo. Matriz de transición P = D^{-1} W; la distribución del caminante tras t pasos es
  p_t = p_0 P^t, que se calcula multiplicando por la matriz dispersa. Ncut de la partición verdadera y las
  probabilidades de cruzar en un paso desde la distribución estacionaria pi_i = d_i / vol(V) salen de las mismas fórmulas
  que en el texto.
*/

const DS = moons();
const n = DS.pts.length;
const G = buildGraph(sqDists(DS.pts), n, 'knn', { k: 8, eps: 0, sigma: 0.3 });
const NB: { j: number; p: number }[][] = Array.from({ length: n }, () => []);
const deg = new Float64Array(n);
G.edges.forEach(([i, j, w]) => {
  deg[i] += w;
  deg[j] += w;
});
G.edges.forEach(([i, j, w]) => {
  NB[i].push({ j, p: w / deg[i] });
  NB[j].push({ j: i, p: w / deg[j] });
});
const VOL = deg.reduce((a, b) => a + b, 0);
const SIDE = DS.group.map((g) => g === 0);
const CV = cutValues(G.W, n, SIDE);
const VOL_A = CV.volA;
const VOL_B = VOL - VOL_A;
const P_AB = CV.cut / VOL_A; // P(X1 en Ā | X0 en A) con X0 ~ pi
const P_BA = CV.cut / VOL_B;
const T_MAX = 400;

// nodo de partida por defecto: el de la luna superior más cercano a la inferior
const START0 = (() => {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < n; i++) {
    if (DS.group[i] !== 0) continue;
    for (let j = 0; j < n; j++)
      if (DS.group[j] === 1) {
        const d = (DS.pts[i][0] - DS.pts[j][0]) ** 2 + (DS.pts[i][1] - DS.pts[j][1]) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
  }
  return best;
})();

function propagate(start: number): { dist: Float64Array[]; other: number[] } {
  const dist: Float64Array[] = [];
  const other: number[] = [];
  let p = new Float64Array(n);
  p[start] = 1;
  const g0 = DS.group[start];
  for (let t = 0; t <= T_MAX; t++) {
    dist.push(p);
    let o = 0;
    for (let i = 0; i < n; i++) if (DS.group[i] !== g0) o += p[i];
    other.push(o);
    const q = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const pi = p[i];
      if (pi === 0) continue;
      for (const e of NB[i]) q[e.j] += pi * e.p;
    }
    p = q;
  }
  return { dist, other };
}

// el deslizador recorre t en escala aproximadamente logarítmica
const tOf = (s: number) => (s <= 10 ? s : Math.round(10 * Math.pow(T_MAX / 10, (s - 10) / 30)));
const S_MAX = 40;

export default function RandomWalkLeak({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [start, setStart] = useState(START0);
  const [s, setS] = useState(26);
  const t = tOf(s);

  const run = useMemo(() => propagate(start), [start]);
  const p = run.dist[t];
  const pMax = Math.max(...Array.from(p));
  const g0 = DS.group[start];
  const piOther = g0 === 0 ? VOL_B / VOL : VOL_A / VOL;

  const gap = 12;
  const W1 = narrow ? Math.max(240, w) : Math.floor((Math.max(240, w) - gap) * 0.55);
  const W2 = narrow ? Math.max(240, w) : Math.max(200, Math.max(240, w) - gap - W1);
  const H = narrow ? 210 : 250;
  const { sx, sy } = useMemo(() => fitScales(DS.pts, W1, H, 12), [W1, H]);

  const mg = { l: 40, r: 10, t: 12, b: 30 };
  const lx = (tt: number) => Math.log10(1 + tt);
  const cx = scaleOf(0, lx(T_MAX), mg.l, W2 - mg.r);
  const cy = scaleOf(0, 0.55, H - mg.b, mg.t);
  const path = run.other.map((o, tt) => `${tt ? 'L' : 'M'}${cx(lx(tt))},${cy(o)}`).join('');
  const xt = [0, 1, 3, 10, 30, 100, 400];

  const pick = (e: MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W1;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    let best = 0;
    let bd = Infinity;
    DS.pts.forEach((q, i) => {
      const d = (sx(q[0]) - x) ** 2 + (sy(q[1]) - y) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    setStart(best);
  };

  const reset = () => {
    setStart(START0);
    setS(26);
  };

  const msg =
    run.other[t] < 0.5 * piOther
      ? (en ? `After ${t} steps only ${pct(run.other[t], 1)} of the probability has crossed to the other moon; at equilibrium it would be ${pct(piOther, 1)}. From the stationary distribution, one step crosses with probability ${pct(P_AB, 2)} (from the upper moon) or ${pct(P_BA, 2)} (from the lower): that is Ncut.` : `Tras ${t} pasos solo el ${pct(run.other[t], 1)} de la probabilidad ha cruzado a la otra luna; en el equilibrio sería el ${pct(piOther, 1)}. Desde la distribución estacionaria, un paso cruza con probabilidad ${pct(P_AB, 2)} (de la luna superior) o ${pct(P_BA, 2)} (de la inferior): eso es Ncut.`)
      : (en ? `After ${t} steps the walk has spread across both moons (${pct(run.other[t], 1)} on the other; equilibrium: ${pct(piOther, 1)} ). A long wait is needed because Ncut is small.` : `Tras ${t} pasos el paseo ya se ha repartido entre las dos lunas (${pct(run.other[t], 1)} en la otra; equilibrio: ${pct(piOther, 1)}). Hace falta esperar mucho porque Ncut es pequeño.`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Click a point to release the walker there and adjust $t$. Try starting far from the other moon and compare the curve." : "Pulsa un punto para soltar ahí al caminante y mueve $t$. Prueba a soltarlo lejos de la otra luna y compara la curva."}
      controls={<Slider label={en ? "Steps $t$" : "Pasos $t$"} value={s} min={0} max={S_MAX} step={1} onChange={setS} format={(v) => String(tOf(v))} color="var(--viz-5)" />}
      readouts={
        <>
          <Readout label={en ? "Mass on the other moon after $t$ steps" : "Masa en la otra luna tras $t$ pasos"} value={pct(run.other[t], 1)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Mass on the other moon at equilibrium, $\\pi(\\text{other})$" : "Masa en la otra luna en el equilibrio, $\\pi(\\text{otra})$"} value={pct(piOther, 1)} />
          <Readout label={en ? "$\\Pr(\\bar A \\mid A)$ in one step from $\\pi$" : "$\\Pr(\\bar A \\mid A)$ en un paso desde $\\pi$"} value={pct(P_AB, 2)} />
          <Readout label={en ? "$\\Pr(A \\mid \\bar A)$ in one step from $\\pi$" : "$\\Pr(A \\mid \\bar A)$ en un paso desde $\\pi$"} value={pct(P_BA, 2)} />
          <Readout label={en ? "$\\mathrm{Ncut}(A, \\bar A)$ of the two moons" : "$\\mathrm{Ncut}(A, \\bar A)$ de las dos lunas"} value={num(CV.ncut, 4)} color="var(--viz-3)" />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${W1}fr) minmax(0, ${W2}fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Walker distribution after $t = ${t}$ steps (size and opacity: probability)` : `Distribución del caminante tras $t = ${t}$ pasos (tamaño y opacidad: probabilidad)`)} />
          </div>
          <svg viewBox={`0 0 ${W1} ${H}`} width={W1} height={H} role="img" aria-label={en ? "Random-walk distribution over the moons" : "Distribución del paseo aleatorio sobre las lunas"} style={{ display: 'block', maxWidth: '100%', cursor: 'crosshair' }} onClick={pick}>
            <g aria-hidden="true">
              {G.edges.map(([i, j], e) => (
                <line key={e} x1={sx(DS.pts[i][0])} y1={sy(DS.pts[i][1])} x2={sx(DS.pts[j][0])} y2={sy(DS.pts[j][1])} stroke="var(--ink-3)" strokeWidth={0.6} opacity={0.18} />
              ))}
            </g>
            {DS.pts.map((q, i) => {
              const a = pMax > 0 ? p[i] / pMax : 0;
              return <circle key={i} cx={sx(q[0])} cy={sy(q[1])} r={Math.round((2 + 5 * Math.sqrt(a)) * 100) / 100} fill={CLUSTER_COLORS[DS.group[i]]} fillOpacity={Math.round((0.12 + 0.88 * a) * 100) / 100} />;
            })}
            <circle cx={sx(DS.pts[start][0])} cy={sy(DS.pts[start][1])} r={8} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Mass on the other moon versus $t$ (logarithmic scale)" : "Masa en la otra luna frente a $t$ (escala logarítmica)"} />
          </div>
          <svg viewBox={`0 0 ${W2} ${H}`} width={W2} height={H} role="img" aria-label={en ? "Probability of being on the other moon versus number of steps" : "Probabilidad de estar en la otra luna frente al número de pasos"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {linearTicks(0, 0.5, 5).map((tk, i) => (
                <g key={i}>
                  <line x1={mg.l} x2={W2 - mg.r} y1={cy(tk.v)} y2={cy(tk.v)} stroke="var(--viz-grid)" />
                  <text x={mg.l - 5} y={cy(tk.v) + 3.8} textAnchor="end" style={TXT}>
                    {tk.label}
                  </text>
                </g>
              ))}
              {xt.map((v) => (
                <text key={v} x={cx(lx(v))} y={H - mg.b + 14} textAnchor="middle" style={TXT}>
                  {v}
                </text>
              ))}
              <line x1={mg.l} x2={W2 - mg.r} y1={H - mg.b} y2={H - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <text x={(mg.l + W2 - mg.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                pasos t
              </text>
            </g>
            <line x1={mg.l} x2={W2 - mg.r} y1={cy(piOther)} y2={cy(piOther)} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.3} />
            <SvgText x={W2 - mg.r - 4} y={cy(piOther) - 6} anchor="end">
              {en ? "equilibrium" : "equilibrio"}
            </SvgText>
            <path d={path} fill="none" stroke="var(--viz-5)" strokeWidth={2.4} />
            <circle cx={cx(lx(t))} cy={cy(run.other[t])} r={4.5} fill="var(--viz-5)" />
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? 'upper moon ($A$)' : 'luna superior ($A$)'), color: CLUSTER_COLORS[0], kind: 'dot' },
          { label: (en ? 'lower moon ($\\bar A$)' : 'luna inferior ($\\bar A$)'), color: CLUSTER_COLORS[1], kind: 'dot' },
          { label: (en ? 'starting point' : 'punto de partida'), color: 'var(--viz-5)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
