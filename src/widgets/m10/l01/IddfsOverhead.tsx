import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, LineChart, Callout, RichText, useWidth, useNarrow, r2, num, VIZ } from '@/widgets/kit';
import { levelSum, iddfsCount } from './lib';

/*
  Interactivo 2 de m10-l01: el coste exacto de repetir niveles.
  Pregunta: ¿cuánto cuesta regenerar los niveles superiores en cada iteración de la profundización iterativa?
  Modelo explícito: árbol uniforme de factor b, solución en el último nodo del nivel d (peor caso). BFS con test al
  generar genera N_BFS = b + ... + b^d; IDDFS genera la suma de los árboles completos hasta 1, 2, ..., d.
  La barra apilada muestra que todas las iteraciones previas juntas suman ~1/(b−1) de la última, y la curva que el
  cociente N_ID/N_BFS = b/(b−1)·(1 − d/N_BFS) se acerca a b/(b−1) por debajo.
*/

const fmtBig = (x: number) => {
  if (!Number.isFinite(x)) return '∞';
  // agrupación de miles a mano: toLocaleString difiere entre el servidor y el navegador
  if (x < 1e6) return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return x.toExponential(2).replace('e+', '·10^').replace(/·10\^(\d+)/, (_m, e) => `·10${toSup(e)}`);
};
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const toSup = (s: string) => [...s].map((c) => SUP[Number(c)]).join('');

const DMAX = 25;

export default function IddfsOverhead({locale = 'es'}: {locale?: 'es' | 'en'} = {}) {
  const en = locale === 'en';
  const [b, setB] = useState(3);
  const [d, setD] = useState(8);
  const [late, setLate] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();

  const nBfs = levelSum(b, d);
  const nId = iddfsCount(b, d);
  const nLate = nBfs + Math.pow(b, d + 1) - b;
  const ratio = nId / nBfs;
  const asym = b / (b - 1);
  const iters = Array.from({ length: d }, (_, k) => levelSum(b, k + 1));
  const repeated = nId - nBfs;

  // barras
  const labelW = narrow ? 64 : 92;
  const valW = narrow ? 0 : 92;
  const W = width;
  const plotW = Math.max(60, W - labelW - valW - 8);
  const maxN = Math.max(nId, late ? nLate : 0);
  const sx = (v: number) => (v / maxN) * plotW;
  const rowH = 30;
  const rows = late ? 3 : 2;
  const H = rows * (rowH + 14) + 22;

  const ratioSeries: [number, number][] = [];
  for (let k = 1; k <= DMAX; k++) ratioSeries.push([k, iddfsCount(b, k) / levelSum(b, k)]);
  const lateSeries: [number, number][] = [];
  if (late) for (let k = 1; k <= DMAX; k++) lateSeries.push([k, iddfsCount(b, k) / (levelSum(b, k) + Math.pow(b, k + 1) - b)]);

  const bar = (y: number, label: string, segs: { w: number; color: string; title: string; label?: string }[], value: string) => {
    let x = labelW;
    return (
      <g>
        <text x={labelW - 6} y={r2(y + rowH / 2 + 4)} textAnchor="end" fontSize={narrow ? 10.5 : 12} fontWeight={600} fill="var(--viz-text)">
          {label}
        </text>
        {segs.map((s, i) => {
          const x0 = x;
          const w = Math.max(0, sx(s.w));
          x += w;
          return (
            <g key={i}>
              <rect x={r2(x0)} y={y} width={r2(Math.max(w, 0.5))} height={rowH} fill={s.color} stroke="var(--viz-surface)" strokeWidth={w > 3 ? 1 : 0}>
                <title>{s.title}</title>
              </rect>
              {s.label && w > 18 && (
                <text x={r2(x0 + w / 2)} y={r2(y + rowH / 2 + 4)} textAnchor="middle" fontSize={10.5} fill="var(--viz-surface)" fontWeight={600}>
                  {s.label}
                </text>
              )}
            </g>
          );
        })}
        {!narrow && (
          <text x={r2(labelW + plotW + 8)} y={r2(y + rowH / 2 + 4)} fontSize={11.5} fill="var(--viz-text)" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {value}
          </text>
        )}
      </g>
    );
  };

  const prevSegs = iters.slice(0, -1).map((v, k) => ({
    w: v,
    color: k % 2 ? `color-mix(in srgb, ${VIZ(2)} 70%, var(--viz-surface))` : VIZ(2),
    title: en ? `iteration with limit ${k + 1}: ${fmtBig(v)} nodes` : `iteración con límite ${k + 1}: ${fmtBig(v)} nodos`,
    label: String(k + 1),
  }));

  return (
    <Widget locale={locale}
      onReset={() => {
        setB(3);
        setD(8);
        setLate(false);
      }}
      hint={en ? "Move $b$ and $d$. The orange bar is repeated work: all iterations before the last combined." : "Mueve $b$ y $d$. La barra naranja es el trabajo repetido: todas las iteraciones anteriores a la última juntas."}
      controls={
        <>
          <Slider label={en ? "Branching factor $b$" : "Factor de ramificación $b$"} value={b} min={1.5} max={10} step={0.1} onChange={setB} format={(v) => num(v, 1)} color={VIZ(1)} />
          <Slider label={en ? "Solution depth $d$" : "Profundidad de la solución $d$"} value={d} min={1} max={DMAX} step={1} onChange={setD} format={(v) => String(v)} color={VIZ(2)} />
          <Toggle label={en ? "Add BFS testing on expansion" : "Añadir BFS con test al expandir"} checked={late} onChange={setLate} color={VIZ(7)} />
        </>
      }
      readouts={
        <>
          <Readout label="$N_{\mathrm{BFS}} = b + \dots + b^d$" value={fmtBig(nBfs)} color={VIZ(1)} />
          <Readout label="$N_{\mathrm{ID}}$" value={fmtBig(nId)} />
          <Readout label={en ? "Repeated work $N_{\\mathrm{ID}} - N_{\\mathrm{BFS}}$" : "Trabajo repetido $N_{\\mathrm{ID}} - N_{\\mathrm{BFS}}$"} value={fmtBig(repeated)} color={VIZ(2)} />
          <Readout label="$N_{\mathrm{ID}} / N_{\mathrm{BFS}}$" value={num(ratio, 4)} emphasis />
          <Readout label={en ? "Limit $b/(b-1)$" : "Límite $b/(b-1)$"} value={num(asym, 4)} />
          {late && <Readout label="$N_{\mathrm{ID}} / N_{\mathrm{BFS}}^{\text{expandir}}$" value={num(nId / nLate, 4)} color={VIZ(7)} />}
          <Readout label={en ? "Peak memory: BFS $\\approx b^d$ versus IDDFS $\\approx bd$" : "Memoria pico: BFS $\\approx b^d$ frente a IDDFS $\\approx bd$"} value={`${fmtBig(Math.pow(b, d))} / ${fmtBig(b * d)}`} />
          {ratio > 0 && (
            <Callout tone="info">
              <RichText text={en ? `With $b = ${num(b, 1)}$, IDDFS generates ${num(100 * (ratio - 1), 1)}% more nodes than BFS${late ? ` and ${num(100 * (1 - nId / nLate), 1)}% fewer than BFS testing on expansion` : ''}.` : `Con $b = ${num(b, 1)}$, IDDFS genera un ${num(100 * (ratio - 1), 1)} % más de nodos que BFS${late ? ` y un ${num(100 * (1 - nId / nLate), 1)} % menos que BFS con test al expandir` : ''}.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? "Nodes generated by BFS and iterative deepening" : "Nodos generados por BFS y por la profundización iterativa"} style={{ display: 'block' }}>
          {bar(8, 'BFS', [{ w: nBfs, color: VIZ(1), title: `BFS: ${fmtBig(nBfs)} ${en ? "nodes" : "nodos"}` }], fmtBig(nBfs))}
          {bar(8 + rowH + 14, 'IDDFS', [...prevSegs, { w: iters[d - 1], color: `color-mix(in srgb, ${VIZ(1)} 75%, var(--viz-surface))`, title: en ? `last iteration (limit ${d}): ${fmtBig(iters[d - 1])} nodes` : `última iteración (límite ${d}): ${fmtBig(iters[d - 1])} nodos`, label: String(d) }], fmtBig(nId))}
          {late && bar(8 + 2 * (rowH + 14), narrow ? 'BFS exp.' : (en ? "BFS (expand)" : "BFS (expandir)"), [{ w: nLate, color: VIZ(7), title: en ? `BFS testing on expansion: ${fmtBig(nLate)} nodes` : `BFS con test al expandir: ${fmtBig(nLate)} nodos` }], fmtBig(nLate))}
          <text x={labelW} y={H - 4} fontSize={10.5} fill="var(--ink-3)">
            {narrow ? (en ? "linear scale; inside, each iteration limit" : "escala lineal; dentro, el límite de cada iteración") : (en ? "linear scale; numbers inside the IDDFS bar are iteration limits" : "escala lineal; los números dentro de la barra de IDDFS son el límite de cada iteración")}
          </text>
        </svg>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <LineChart
          height={narrow ? 200 : 230}
          marker={d}
          series={[
            { name: 'N_ID / N_BFS', points: ratioSeries, color: VIZ(2) },
            { name: 'b/(b−1)', points: [[1, asym], [DMAX, asym]], color: 'var(--ink-2)', dashed: true },
            ...(late ? [{ name: (en ? "N_ID / N_BFS (test on expansion)" : "N_ID / N_BFS (test al expandir)"), points: lateSeries, color: VIZ(7) }] : []),
          ]}
          x={{ label: (en ? "solution depth d" : "profundidad de la solución d"), domain: [1, DMAX] }}
          y={{ label: (en ? "ratio" : "cociente"), domain: [0, Math.max(2.1, asym * 1.08)] }}
        />
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "BFS: one pass to $d$" : "BFS: una pasada hasta $d$"), color: VIZ(1), kind: 'area' },
            { label: (en ? "previous IDDFS iterations (repeated work)" : "iteraciones anteriores de IDDFS (trabajo repetido)"), color: VIZ(2), kind: 'area' },
            { label: (en ? "asymptote $b/(b-1)$" : "asíntota $b/(b-1)$"), color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
