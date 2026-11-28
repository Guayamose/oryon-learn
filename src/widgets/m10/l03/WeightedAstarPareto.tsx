import { useMemo, useState } from 'react';
import { scaleLinear, scaleLog } from 'd3-scale';
import { Widget, Slider, Toggle, Readout, Callout, RichText, Legend, useWidth, useNarrow, r2, num, pct, fmtCount, VIZ } from '@/widgets/kit';
import { WEIGHTS, RUNS } from './wastarData';

/*
  Interactivo 2 de m10-l03: el precio de la prisa.
  Pregunta: ¿cuánto se ahorra y cuánto se pierde al inflar la heurística de A*?
  Datos: wastarData.ts, generado por gen_wastar.py (misma carpeta): 200 instancias del 15-puzzle por paseos
  aleatorios desde la meta, coste óptimo C* con IDA* + PDB 5-5-5 y A* ponderado con Manhattan, sin reapertura,
  para 11 valores de w. Arriba, cada punto es una instancia: nodos expandidos (escala log) frente a coste/C*, con la
  recta de la cota w. Abajo, la frontera: mediana de nodos frente a coste medio/C* para todos los w.
*/

const N = RUNS.length;
const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const STATS = WEIGHTS.map((w, j) => {
  const ratios = RUNS.map(([opt, res]) => res[j][0] / opt);
  const nodes = RUNS.map(([, res]) => res[j][1]);
  return {
    w,
    medNodes: median(nodes),
    meanRatio: ratios.reduce((a, b) => a + b, 0) / N,
    maxRatio: Math.max(...ratios),
    optFrac: ratios.filter((r) => r === 1).length / N,
    above: ratios.filter((r) => r > w + 1e-12).length,
  };
});
const ALL_NODES = RUNS.flatMap(([, res]) => res.map((r) => r[1]));
const XMIN = Math.max(1, Math.min(...ALL_NODES) * 0.7);
const XMAX = Math.max(...ALL_NODES) * 1.4;

const fmtTick = (v: number) => {
  const e = Math.round(Math.log10(v));
  return e <= 3 ? String(10 ** e) : `10${'⁰¹²³⁴⁵⁶⁷⁸⁹'[e]}`;
};

export default function WeightedAstarPareto({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [j, setJ] = useState(6); // w = 2
  const [fit, setFit] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();
  const w = WEIGHTS[j];
  const st = STATS[j];
  const base = STATS[0];

  const W = width;
  const M = { l: narrow ? 40 : 48, r: 14, t: 14, b: 34 };
  const H1 = narrow ? 250 : 300;
  const yMax1 = fit ? Math.max(1.05, st.maxRatio * 1.04) : Math.max(1.1, w * 1.06);
  const x = useMemo(() => scaleLog().domain([XMIN, XMAX]).range([M.l, W - M.r]), [W, M.l, M.r]);
  const y1 = scaleLinear().domain([0.97, yMax1]).range([H1 - M.b, M.t]);
  const xTicks = [10, 100, 1e3, 1e4, 1e5, 1e6].filter((v) => v >= XMIN && v <= XMAX);
  const y1Ticks = y1.ticks(narrow ? 5 : 7).filter((v) => v >= 1);

  const H2 = narrow ? 190 : 210;
  const yMax2 = Math.max(...STATS.map((s) => s.maxRatio)) * 1.04;
  const x2 = scaleLog().domain([1000, Math.max(...STATS.map((s) => s.medNodes)) * 1.5]).range([M.l, W - M.r]);
  const y2 = scaleLinear().domain([0.97, yMax2]).range([H2 - M.b, M.t]);
  const pts = RUNS.map(([opt, res]) => ({ opt, c: res[j][0], n: res[j][1] }));

  const axes = (h: number, ys: (v: number) => number, yt: number[], xs: (v: number) => number, xt: number[], xl: string, yl: string) => (
    <g>
      {yt.map((v) => (
        <g key={`y${v}`}>
          <line x1={M.l} x2={W - M.r} y1={r2(ys(v))} y2={r2(ys(v))} stroke="var(--viz-grid)" />
          <text x={M.l - 6} y={r2(ys(v) + 3.5)} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">
            {num(v, 1)}
          </text>
        </g>
      ))}
      {xt.map((v) => (
        <g key={`x${v}`}>
          <line x1={r2(xs(v))} x2={r2(xs(v))} y1={M.t} y2={h - M.b} stroke="var(--viz-grid)" />
          <text x={r2(xs(v))} y={h - M.b + 14} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">
            {fmtTick(v)}
          </text>
        </g>
      ))}
      <line x1={M.l} x2={W - M.r} y1={h - M.b} y2={h - M.b} stroke="var(--viz-axis)" />
      <text x={r2((M.l + W - M.r) / 2)} y={h - 4} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
        {xl}
      </text>
      <text x={12} y={r2((M.t + h - M.b) / 2)} textAnchor="middle" fontSize={11} fill="var(--viz-text)" transform={`rotate(-90 12 ${r2((M.t + h - M.b) / 2)})`}>
        {yl}
      </text>
    </g>
  );

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setJ(6);
        setFit(false);
      }}
      hint={en ? 'Adjust $w$ and compare the scatter plot with the bound. Below is the full frontier: where is the greatest gain per unit of quality lost?' : 'Mueve $w$ y mira a la vez la nube de puntos y la recta de la cota. Abajo, la frontera completa: ¿dónde se gana más por cada punto de calidad perdido?'}
      controls={
        <>
          <Slider label={en ? 'Weight $w$' : 'Peso $w$'} value={j} min={0} max={WEIGHTS.length - 1} step={1} onChange={setJ} format={(v) => num(WEIGHTS[v], 2)} color={VIZ(1)} />
          <Toggle label={en ? 'Fit vertical axis to data' : 'Ajustar el eje vertical a los datos'} checked={fit} onChange={setFit} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Median expanded nodes' : 'Mediana de nodos expandidos'} value={fmtCount(Math.round(st.medNodes))} color={VIZ(2)} emphasis />
          <Readout label={en ? 'Median reduction versus A*' : 'Ahorro de la mediana frente a A*'} value={`${num(base.medNodes / st.medNodes, 1)}×`} />
          <Readout label={en ? 'Mean cost / $C^*$' : 'Coste medio / $C^*$'} value={num(st.meanRatio, 3)} />
          <Readout label={en ? 'Worst cost / $C^*$' : 'Peor coste / $C^*$'} value={num(st.maxRatio, 3)} />
          <Readout label={en ? 'Guaranteed bound $w$' : 'Cota garantizada $w$'} value={num(w, 2)} />
          <Readout label={en ? 'Instances solved optimally' : 'Instancias resueltas de forma óptima'} value={pct(st.optFrac, 1)} />
          <Callout tone={st.above ? 'warn' : 'info'}>
            <RichText
              text={
                en ? (j === 0
                  ? 'With $w = 1$ this is A*: all 200 solutions are optimal. Increase $w$.'
                  : st.above
                    ? `${st.above} of ${N} instances exceed bound $w = ${num(w, 2)}$: check the heuristic or implementation.`
                    : `None of ${N} instances exceeds the bound; the worst case is ${num(st.maxRatio, 2)}, below $w = ${num(w, 2)}$, and the mean is ${num(st.meanRatio, 2)}: the bound is a guarantee, not a prediction.`) : j === 0
                  ? 'Con $w = 1$ es A*: las 200 soluciones son óptimas. Sube $w$.'
                  : st.above
                    ? `${st.above} de las ${N} instancias pasan de la cota $w = ${num(w, 2)}$: revisa la heurística o la implementación.`
                    : `Ninguna de las ${N} instancias pasa de la cota, y el peor caso se queda en ${num(st.maxRatio, 2)}, por debajo de $w = ${num(w, 2)}$, y la media en ${num(st.meanRatio, 2)}: la cota es una garantía, no una predicción.`
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H1} viewBox={`0 0 ${W} ${H1}`} role="img" aria-label={en ? 'Expanded nodes versus weighted A* relative cost in 200 instances' : 'Nodos expandidos frente a coste relativo de A* ponderado en 200 instancias'} style={{ display: 'block' }}>
          {axes(H1, y1, y1Ticks, x, xTicks, en ? 'expanded nodes (log scale)' : 'nodos expandidos (escala log)', en ? 'cost / C*' : 'coste / C*')}
          {w <= yMax1 && (
            <g>
              <line x1={M.l} x2={W - M.r} y1={r2(y1(w))} y2={r2(y1(w))} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="6 4" />
              <text x={W - M.r - 4} y={r2(y1(w) - 5)} textAnchor="end" fontSize={11} fontWeight={600} fill="var(--viz-text)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                {`${en ? 'bound: cost' : 'cota: coste'} ≤ ${num(w, 2)}·C*`}
              </text>
            </g>
          )}
          {w > yMax1 && (
            <text x={W - M.r - 4} y={M.t + 10} textAnchor="end" fontSize={11} fill="var(--viz-text)">
              {en ? `bound ${num(w, 2)}·C* above chart ↑` : `cota ${num(w, 2)}·C* por encima del gráfico ↑`}
            </text>
          )}
          {pts.map((p, i) => (
            <circle key={i} cx={r2(x(p.n))} cy={r2(y1(p.c / p.opt))} r={narrow ? 2.6 : 3.2} fill={VIZ(1)} fillOpacity={0.55} stroke={VIZ(1)} strokeWidth={0.8}>
              <title>{`C* = ${p.opt}, ${en ? 'cost' : 'coste'} ${p.c}, ${p.n} ${en ? 'expanded nodes' : 'nodos expandidos'}`}</title>
            </circle>
          ))}
          <line x1={r2(x(st.medNodes))} x2={r2(x(st.medNodes))} y1={M.t} y2={H1 - M.b} stroke={VIZ(2)} strokeWidth={1.6} />
          <text
            x={r2(x(st.medNodes) + 4)}
            y={w <= yMax1 && y1(w) + 16 < H1 - M.b - 4 ? r2(y1(w) + 16) : M.t + 10}
            fontSize={10.5}
            fill="var(--viz-text)"
            style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}
          >
            {en ? 'median' : 'mediana'}
          </text>
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>{en ? 'Frontier: the cost of each w (all 200 instances)' : 'Frontera: lo que cuesta cada w (las 200 instancias)'}</div>
        <svg width={W} height={H2} viewBox={`0 0 ${W} ${H2}`} role="img" aria-label={en ? 'Median expanded nodes versus mean relative cost for each w' : 'Mediana de nodos expandidos frente a coste medio relativo para cada w'} style={{ display: 'block' }}>
          {axes(H2, y2, y2.ticks(5).filter((v) => v >= 1), x2, [1e3, 1e4, 1e5].filter((v) => v >= x2.domain()[0] && v <= x2.domain()[1]), en ? 'median expanded nodes (log scale)' : 'mediana de nodos expandidos (escala log)', en ? 'cost / C*' : 'coste / C*')}
          <path d={STATS.map((s, i) => `${i ? 'L' : 'M'}${r2(x2(s.medNodes))},${r2(y2(s.maxRatio))}`).join(' ')} fill="none" stroke={VIZ(8)} strokeWidth={1.5} strokeDasharray="4 3" />
          <path d={STATS.map((s, i) => `${i ? 'L' : 'M'}${r2(x2(s.medNodes))},${r2(y2(s.meanRatio))}`).join(' ')} fill="none" stroke={VIZ(1)} strokeWidth={2} />
          {STATS.map((s, i) => (
            <g key={i} onClick={() => setJ(i)} role="button" tabIndex={0} aria-label={`${en ? 'Select weight' : 'Elegir peso'} ${num(s.w, 2)}`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setJ(i); } }} style={{ cursor: 'pointer' }}>
              <circle cx={r2(x2(s.medNodes))} cy={r2(y2(s.meanRatio))} r={i === j ? 6 : 3.5} fill={i === j ? VIZ(2) : VIZ(1)} stroke="var(--viz-surface)" strokeWidth={1.2} />
              {(i === j || (!narrow && [0, 4, 6, 8, 10].includes(i))) && (
                <text x={r2(x2(s.medNodes))} y={r2(y2(s.meanRatio) + (i === j ? -10 : 15))} textAnchor="middle" fontSize={10.5} fontWeight={i === j ? 700 : 400} fill="var(--viz-text)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                  {`w=${num(s.w, 2)}`}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'one instance (top) / mean cost (bottom)' : 'una instancia (arriba) / coste medio (abajo)', color: VIZ(1), kind: 'dot' },
            { label: en ? 'worst cost among 200' : 'peor coste de las 200', color: VIZ(8), kind: 'dash' },
            { label: en ? 'bound $w\\,C^*$' : 'cota $w\\,C^*$', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'median nodes' : 'mediana de nodos', color: VIZ(2), kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
