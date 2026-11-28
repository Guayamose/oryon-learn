import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Button } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, fitScales, divergingFill, SvgText, scaleOf, TXT } from './lib';
import { eigSym, column, fixSign, cutValues, type CutValues } from './core';
import { CUT_EDGES, CUT_N, CUT_POS } from './data';

/*
  Interactivo 2 de m12-l06: el juego del corte.
  Pregunta: ¿qué partición eligen MinCut, RatioCut y Ncut, y cuánto se acerca la relajación espectral?
  Modelo explícito: el grafo de 12 nodos de data.ts (el mismo que la celda «Cortes por fuerza bruta»). Las cifras óptimas
  salen de recorrer las 2^11 - 1 = 2047 biparticiones; el vector de Fiedler de L y el de L_rw (v = D^{-1/2} u_2 de
  L_sym) se calculan con eigSym. El barrido ordena los nodos por el valor del vector y prueba los 11 umbrales.
*/

const n = CUT_N;
const W = new Float64Array(n * n);
CUT_EDGES.forEach(([a, b, w]) => (W[a * n + b] = W[b * n + a] = w));
const deg = Array.from({ length: n }, (_, i) => CUT_EDGES.reduce((s, [a, b, w]) => s + (a === i || b === i ? w : 0), 0));

function sideFromMask(mask: number): boolean[] {
  return Array.from({ length: n }, (_, i) => ((mask >> i) & 1) === 1);
}

// fuerza bruta: el nodo 12 (índice 11) se fija en el lado B para no contar cada partición dos veces
const BEST = (() => {
  let cut = { v: Infinity, mask: 0 };
  let ratio = { v: Infinity, mask: 0 };
  let ncut = { v: Infinity, mask: 0 };
  for (let mask = 1; mask < 1 << (n - 1); mask++) {
    const c = cutValues(W, n, sideFromMask(mask));
    if (c.cut < cut.v - 1e-12) cut = { v: c.cut, mask };
    if (c.ratio < ratio.v - 1e-12) ratio = { v: c.ratio, mask };
    if (c.ncut < ncut.v - 1e-12) ncut = { v: c.ncut, mask };
  }
  return { cut, ratio, ncut };
})();

// vectores de Fiedler
const FIED = (() => {
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) L[i * n + j] = (i === j ? deg[i] : 0) - W[i * n + j];
  const eu = eigSym(L, n);
  const fL = fixSign(column(eu.V, 1));
  const Ls = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) Ls[i * n + j] = (i === j ? 1 : 0) - W[i * n + j] / Math.sqrt(deg[i] * deg[j]);
  const es = eigSym(Ls, n);
  const u = column(es.V, 1);
  const v = u.map((x, i) => x / Math.sqrt(deg[i]));
  const nr = Math.hypot(...v);
  const fRw = fixSign(v.map((x) => x / nr));
  return { fL, lamL: eu.values[1], fRw, lamRw: es.values[1] };
})();

type Mode = 'mine' | 'L' | 'Lrw';

function sweep(f: Float64Array, crit: 'ratio' | 'ncut') {
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => f[a] - f[b]);
  let best = { v: Infinity, j: 1, side: [] as boolean[] };
  for (let j = 1; j < n; j++) {
    const side = Array.from({ length: n }, () => false);
    order.slice(0, j).forEach((i) => (side[i] = true));
    const c = cutValues(W, n, side);
    const val = crit === 'ratio' ? c.ratio : c.ncut;
    if (val < best.v - 1e-12) best = { v: val, j, side };
  }
  return { order, best };
}
const SWEEP = { L: sweep(FIED.fL, 'ratio'), Lrw: sweep(FIED.fRw, 'ncut') };

const INIT_SIDE = sideFromMask(1 << 11); // el nodo 12 solo: el corte mínimo

export default function GraphCutGame({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [side, setSide] = useState<boolean[]>(INIT_SIDE);
  const [mode, setMode] = useState<Mode>('mine');
  const [bestSeen, setBestSeen] = useState<{ ratio: number; ncut: number }>(() => {
    const c = cutValues(W, n, INIT_SIDE);
    return { ratio: c.ratio, ncut: c.ncut };
  });

  const cur: CutValues = useMemo(() => cutValues(W, n, side), [side]);

  const toggle = (i: number) => {
    const next = side.slice();
    next[i] = !next[i];
    setSide(next);
    setMode('mine');
    const c = cutValues(W, n, next);
    if (Number.isFinite(c.ratio)) setBestSeen((b) => ({ ratio: Math.min(b.ratio, c.ratio), ncut: Math.min(b.ncut, c.ncut) }));
  };

  const f = mode === 'L' ? FIED.fL : FIED.fRw;
  const fScale = Math.max(...Array.from(f, Math.abs));
  const signSide = Array.from(f, (x) => x > 0);
  const signVals = cutValues(W, n, signSide);
  const sw = mode === 'L' ? SWEEP.L : SWEEP.Lrw;

  const Wg = Math.max(240, w);
  const Hg = narrow ? 190 : 230;
  const { sx, sy } = useMemo(() => fitScales(CUT_POS, Wg, Hg, 22), [Wg, Hg]);
  const R = narrow ? 9.5 : 13;

  // tira con los valores del vector ordenados
  const Hs = 64;
  const fs = scaleOf(-fScale * 1.08, fScale * 1.08, 18, Wg - 18);
  const thr = mode === 'mine' ? 0 : (f[sw.order[sw.best.j - 1]] + f[sw.order[sw.best.j]]) / 2;

  const reset = () => {
    setSide(INIT_SIDE);
    setMode('mine');
    const c = cutValues(W, n, INIT_SIDE);
    setBestSeen({ ratio: c.ratio, ncut: c.ncut });
  };

  const crit = mode === 'L' ? 'RatioCut' : 'Ncut';
  const optV = mode === 'L' ? BEST.ratio.v : BEST.ncut.v;
  const signV = mode === 'L' ? signVals.ratio : signVals.ncut;
  const lam = mode === 'L' ? FIED.lamL : FIED.lamRw;

  let msg: string;
  if (mode === 'mine') {
    if (!Number.isFinite(cur.ratio)) msg = (en ? 'One side is empty: click a node to move it to side A.' : 'Un lado está vacío: pulsa algún nodo para pasarlo al lado A.');
    else if (Math.abs(cur.cut - BEST.cut.v) < 1e-9 && cur.sizeA === 1)
      msg = (en ? `This is the graph’s minimum cut, $\\mathrm{cut} = ${num(BEST.cut.v, 2)}$: it isolates a low-degree vertex. RatioCut and Ncut penalize it because one side has only one node. Find a better partition under these criteria.` : `Este es el corte mínimo del grafo, $\\mathrm{cut} = ${num(BEST.cut.v, 2)}$: aísla un vértice de grado bajo. RatioCut y Ncut lo castigan porque un lado tiene un solo nodo. Busca una partición mejor según ellos.`);
    else msg = (en ? `Your best RatioCut so far: ${num(bestSeen.ratio, 4)}; your best Ncut: ${num(bestSeen.ncut, 4)}. Reveal the spectral relaxation with the buttons above when ready.` : `Tu mejor RatioCut hasta ahora: ${num(bestSeen.ratio, 4)}; tu mejor Ncut: ${num(bestSeen.ncut, 4)}. Cuando quieras, revela la relajación espectral con los botones de arriba.`);
  } else {
    const ok = Math.abs(signV - optV) < 1e-9;
    msg = ok
      ? (en ? `The sign of the Fiedler vector of $${mode === 'L' ? 'L' : 'L_{\\mathrm{rw}}'}$ already gives the optimal partition for ${crit} (${num(optV, 4)}). The relaxation gives a lower bound: $\\lambda_2 = ${num(lam, 4)} \\le ${num(optV, 4)}$.` : `El signo del vector de Fiedler de $${mode === 'L' ? 'L' : 'L_{\\mathrm{rw}}'}$ ya da la partición óptima de ${crit} (${num(optV, 4)}). La relajación da una cota inferior: $\\lambda_2 = ${num(lam, 4)} \\le ${num(optV, 4)}$.`)
      : (en ? `The sign of the Fiedler vector of $L$ gives ${crit} $= ${num(signV, 4)}$, ${num(signV / optV, 2)} times the optimum (${num(optV, 4)}): nodes 7 and 8 have near-zero values and fall on the wrong side. Sweeping thresholds on the same vector does find the optimum. Bound: $\\lambda_2 = ${num(lam, 4)}$.` : `El signo del vector de Fiedler de $L$ da ${crit} $= ${num(signV, 4)}$, ${num(signV / optV, 2)} veces el óptimo (${num(optV, 4)}): los nodos 7 y 8 tienen valores casi nulos y caen del lado equivocado. El barrido de umbrales sobre el mismo vector sí encuentra el óptimo. Cota: $\\lambda_2 = ${num(lam, 4)}$.`);
  }

  return (
    <Widget
      onReset={reset}
      hint={en ? "Click nodes to move them between sides and try to lower RatioCut and Ncut. Then reveal each Laplacian’s Fiedler vector and compare." : "Pulsa los nodos para pasarlos de un lado a otro e intenta bajar RatioCut y Ncut. Después revela el vector de Fiedler de cada Laplaciano y compara."}
      controls={
        <>
          <Segmented
            label={en ? "Show" : "Mostrar"}
            value={mode}
            options={[
              { value: 'mine', label: (en ? 'your partition' : 'tu partición') },
              { value: 'L', label: (en ? 'Fiedler of $L$' : 'Fiedler de $L$') },
              { value: 'Lrw', label: (en ? 'Fiedler of $L_{\\mathrm{rw}}$' : 'Fiedler de $L_{\\mathrm{rw}}$') },
            ]}
            onChange={(v) => setMode(v as Mode)}
          />
          {mode !== 'mine' && (
            <Button
              onClick={() => {
                setSide(sw.best.side.slice());
                setMode('mine');
                const c = cutValues(W, n, sw.best.side);
                setBestSeen((b) => ({ ratio: Math.min(b.ratio, c.ratio), ncut: Math.min(b.ncut, c.ncut) }));
              }}
            >
              {en ? "Use the best threshold as my partition" : "Usar el mejor umbral como mi partición"}
            </Button>
          )}
        </>
      }
      readouts={
        mode === 'mine' ? (
          <>
            <Readout label={en ? "Sizes $|A|$, $|\\bar A|$" : "Tamaños $|A|$, $|\\bar A|$"} value={`${cur.sizeA}, ${n - cur.sizeA}`} />
            <Readout label="$\mathrm{cut}(A, \bar A)$" value={num(cur.cut, 3)} />
            <Readout label="RatioCut" value={Number.isFinite(cur.ratio) ? num(cur.ratio, 4) : '∞'} color="var(--viz-2)" emphasis />
            <Readout label="Ncut" value={Number.isFinite(cur.ncut) ? num(cur.ncut, 4) : '∞'} color="var(--viz-1)" emphasis />
            <Callout tone="info">
              <RichText text={msg} />
            </Callout>
          </>
        ) : (
          <>
            <Readout label={(en ? `$\\lambda_2$ of ${mode === 'L' ? 'L' : 'L_{\\mathrm{rw}}'}$ (lower bound)` : `$\\lambda_2$ de $${mode === 'L' ? 'L' : 'L_{\\mathrm{rw}}'}$ (cota inferior)`)} value={num(lam, 4)} />
            <Readout label={(en ? `${crit} from vector sign` : `${crit} del signo del vector`)} value={num(signV, 4)} color="var(--viz-5)" />
            <Readout label={(en ? `${crit} from best threshold` : `${crit} del mejor umbral`)} value={num(sw.best.v, 4)} color="var(--viz-3)" />
            <Readout label={(en ? `${crit} optimum (2047 partitions)` : `${crit} óptimo (2047 particiones)`)} value={num(optV, 4)} emphasis />
            <Readout label={en ? "Minimum cut (MinCut)" : "Corte mínimo (MinCut)"} value={(en ? `${num(BEST.cut.v, 2)}: isolates node 12` : `${num(BEST.cut.v, 2)}: aísla el nodo 12`)} />
            <Callout tone={Math.abs(signV - optV) < 1e-9 ? 'good' : 'warn'}>
              <RichText text={msg} />
            </Callout>
          </>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText
            text={
              mode === 'mine'
                ? (en ? '12-node graph; edge thickness: weight. Side A in orange, side $\\bar A$ in blue' : 'Grafo de 12 nodos; grosor de la arista: peso. Lado A en naranja, lado $\\bar A$ en azul')
                : (en ? `Color: valor del vector de Fiedler of ${mode === 'L' ? 'L' : 'L_{\\mathrm{rw}}'}$; magenta border: nodes with positive values` : `Color: valor del vector de Fiedler de $${mode === 'L' ? 'L' : 'L_{\\mathrm{rw}}'}$; borde magenta: nodos con valor positivo`)
            }
          />
        </div>
        <svg viewBox={`0 0 ${Wg} ${Hg}`} width={Wg} height={Hg} role="img" aria-label={en ? "Graph for the cut game" : "Grafo del juego del corte"} style={{ display: 'block', maxWidth: '100%' }}>
          {CUT_EDGES.map(([a, b, wt], e) => {
            const crossing = mode === 'mine' ? side[a] !== side[b] : signSide[a] !== signSide[b];
            // rótulo del peso: al 62 % de la arista, desplazado en perpendicular a la arista (hacia arriba)
            const ex = sx(CUT_POS[b][0]) - sx(CUT_POS[a][0]);
            const ey = sy(CUT_POS[b][1]) - sy(CUT_POS[a][1]);
            const len = Math.hypot(ex, ey) || 1;
            let nx = -ey / len;
            let ny = ex / len;
            if (ny > 0) {
              nx = -nx;
              ny = -ny;
            }
            const mx = 0.38 * sx(CUT_POS[a][0]) + 0.62 * sx(CUT_POS[b][0]) + 8 * nx;
            const my = 0.38 * sy(CUT_POS[a][1]) + 0.62 * sy(CUT_POS[b][1]) + 8 * ny + 4;
            return (
              <g key={e}>
                <line
                  x1={sx(CUT_POS[a][0])}
                  y1={sy(CUT_POS[a][1])}
                  x2={sx(CUT_POS[b][0])}
                  y2={sy(CUT_POS[b][1])}
                  stroke={crossing ? 'var(--viz-8)' : 'var(--ink-3)'}
                  strokeWidth={1 + 3 * wt}
                  strokeDasharray={crossing ? '5 4' : undefined}
                  opacity={crossing ? 0.95 : 0.55}
                />
                {wt !== 1 && (
                  <SvgText x={mx} y={my} anchor="middle" size={10} color={crossing ? 'var(--viz-8)' : 'var(--ink-2)'}>
                    {num(wt, 1)}
                  </SvgText>
                )}
              </g>
            );
          })}
          {CUT_POS.map((p, i) => {
            const fill = mode === 'mine' ? { fill: side[i] ? 'var(--viz-2)' : 'var(--viz-1)', opacity: 0.9 } : divergingFill(f[i], fScale);
            return (
              <g key={i} onClick={() => toggle(i)} style={{ cursor: 'pointer' }} role="button" aria-label={`${en ? "Node" : "Nodo"} ${i + 1}`}>
                <circle cx={sx(p[0])} cy={sy(p[1])} r={R} fill="var(--viz-surface)" />
                <circle
                  cx={sx(p[0])}
                  cy={sy(p[1])}
                  r={R}
                  fill={fill.fill}
                  fillOpacity={fill.opacity}
                  stroke={mode === 'mine' ? 'var(--viz-surface)' : signSide[i] ? 'var(--viz-5)' : 'var(--ink-3)'}
                  strokeWidth={mode === 'mine' ? 1.5 : 2.6}
                />
                <text x={sx(p[0])} y={sy(p[1]) + 3.8} textAnchor="middle" style={{ ...TXT, fontSize: 10.5, fontWeight: 700, fill: 'var(--ink-1)', pointerEvents: 'none' }}>
                  {i + 1}
                </text>
              </g>
            );
          })}
        </svg>
        {mode !== 'mine' && (
          <>
            <div style={panelTitle}>
              <RichText text={en ? "Sorted vector values; green line: best sweep threshold; gray: zero" : "Valores del vector, ordenados; línea verde: mejor umbral del barrido; gris: el cero"} />
            </div>
            <svg viewBox={`0 0 ${Wg} ${Hs}`} width={Wg} height={Hs} role="img" aria-label={en ? "Sorted Fiedler vector values" : "Valores ordenados del vector de Fiedler"} style={{ display: 'block', maxWidth: '100%' }}>
              <line x1={18} x2={Wg - 18} y1={30} y2={30} stroke="var(--viz-axis)" strokeWidth={1.2} />
              <line x1={fs(0)} x2={fs(0)} y1={12} y2={48} stroke="var(--ink-3)" strokeWidth={1.4} strokeDasharray="3 3" />
              <line x1={fs(thr)} x2={fs(thr)} y1={8} y2={52} stroke="var(--viz-3)" strokeWidth={2.2} />
              {sw.order.map((i, r) => {
                const fl = divergingFill(f[i], fScale);
                const up = r % 2 === 0;
                return (
                  <g key={i}>
                    <circle cx={fs(f[i])} cy={30} r={5} fill={fl.fill} fillOpacity={fl.opacity} stroke={signSide[i] ? 'var(--viz-5)' : 'var(--ink-3)'} strokeWidth={1.4} />
                    <SvgText x={fs(f[i])} y={up ? 18 : 50} anchor="middle" size={9.5}>
                      {String(i + 1)}
                    </SvgText>
                  </g>
                );
              })}
            </svg>
          </>
        )}
      </div>
      <Legend
        items={[
          { label: (en ? 'cut edge' : 'arista cortada'), color: 'var(--viz-8)', kind: 'dash' },
          ...(mode === 'mine'
            ? [
                { label: (en ? 'side $A$' : 'lado $A$'), color: 'var(--viz-2)', kind: 'dot' as const },
                { label: (en ? 'side $\\bar A$' : 'lado $\\bar A$'), color: 'var(--viz-1)', kind: 'dot' as const },
              ]
            : [
                { label: (en ? 'positive value (intensity: magnitude)' : 'valor positivo (intensidad: magnitud)'), color: 'var(--viz-2)', kind: 'dot' as const },
                { label: (en ? 'negative value' : 'valor negativo'), color: 'var(--viz-1)', kind: 'dot' as const },
              ]),
        ]}
      />
    </Widget>
  );
}
