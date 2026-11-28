import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Select, Slider, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import GraphSvg, { type EdgeVis, type NodeVis } from './GraphSvg';
import { AP_GRAPH, fd, fwFrames, johnsonH, pathWeight, simplePaths, type GEdge } from './lib';

/*
  Interactivo 4 de m08-l19: todos los pares.
  Floyd-Warshall: la matriz D(k) se rellena permitiendo un vértice intermedio más en cada paso.
  Johnson: los potenciales h (Bellman-Ford desde un origen virtual) convierten cada peso en w' = w + h(u) − h(v) >= 0
  sin cambiar cuál es el camino mínimo entre dos vértices dados.
*/

type Mode = 'fw' | 'johnson';

export default function FloydJohnson({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('fw');
  const [ws, setWs] = useState<number[]>(() => AP_GRAPH.edges.map((e) => e.w));
  const [sel, setSel] = useState(-1);
  const [px_, setX] = useState('0');
  const [py_, setY] = useState('2');
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  const names = AP_GRAPH.names;
  const n = names.length;
  const edges: GEdge[] = useMemo(() => AP_GRAPH.edges.map((e, k) => ({ ...e, w: ws[k] ?? e.w })), [ws]);
  const frames = useMemo(() => fwFrames(n, edges), [n, edges]);
  const stepper = useStepper(frames.length, { interval: 1500 });
  const s = Math.min(stepper.step, frames.length - 1);
  const fr = frames[s];
  const h = useMemo(() => johnsonH(n, edges), [n, edges]);
  const finalD = frames[frames.length - 1].D;
  const negCycle = finalD.some((row, i) => row[i] < 0);
  const x = Number(px_);
  const y = Number(py_);

  const rewind = () => {
    stepper.setPlaying(false);
    stepper.setStep(0);
  };
  const setWeight = (val: number) => {
    if (sel < 0) return;
    setWs((a) => a.map((q, k) => (k === sel ? val : q)));
    rewind();
  };
  const reset = () => {
    setMode('fw');
    setWs(AP_GRAPH.edges.map((e) => e.w));
    setSel(-1);
    setX('0');
    setY('2');
    stepper.reset();
  };

  const wp = (e: GEdge) => (h ? e.w + h[e.u] - h[e.v] : e.w);
  const H = Math.round(Math.min(330, Math.max(240, w * 0.5)));

  // ----- dibujo del grafo -----
  const nodes: NodeVis[] = names.map((nm, v) => {
    if (mode === 'fw') {
      const allowed = v < fr.k;
      const justNow = fr.k > 0 && v === fr.k - 1;
      return {
        label: nm,
        fill: justNow ? `color-mix(in srgb, ${VIZ(2)} 38%, var(--viz-surface))` : allowed ? `color-mix(in srgb, ${VIZ(1)} 30%, var(--viz-surface))` : 'var(--viz-surface)',
        stroke: justNow ? VIZ(2) : allowed ? VIZ(1) : 'var(--ink-3)',
        sw: justNow ? 3.4 : 2,
      };
    }
    return { label: nm, fill: 'var(--viz-surface)', stroke: 'var(--ink-3)', sub: h ? `h = ${fd(h[v])}` : undefined, subColor: VIZ(7) };
  });
  const edgeVis: EdgeVis[] = edges.map((e) => {
    if (mode === 'fw') return { color: 'var(--ink-3)', width: 1.6, label: fd(e.w), labelColor: e.w < 0 ? VIZ(8) : 'var(--ink-2)', labelBold: e.w < 0 };
    if (!h) return { color: 'var(--ink-3)', width: 1.6, label: fd(e.w) };
    const q = wp(e);
    return { color: q === 0 ? VIZ(3) : 'var(--ink-3)', width: q === 0 ? 2.8 : 1.5, label: `${fd(e.w)} → ${fd(q)}`, labelColor: e.w < 0 ? VIZ(8) : 'var(--ink-2)', labelBold: e.w < 0 || q === 0 };
  });

  // ----- explicación y tablas -----
  let explainFW: string;
  const ch: string[] = [];
  if (s > 0) {
    const prev = frames[s - 1].D;
    fr.changed.forEach((row, i) => row.forEach((c, j) => c && ch.push(`${names[i]}→${names[j]}: ${fd(prev[i][j])} ${en ? 'to' : 'a'} ${fd(fr.D[i][j])}`)));
  }
  if (s === 0) explainFW = (en ? "Matrix $\\mat{D}^{(0)}$ contains direct edge weights, 0 on the diagonal, and $\\infty$ where there is no edge. No intermediate vertices are allowed." : 'Matriz $\\mat{D}^{(0)}$: pesos de las aristas directas, 0 en la diagonal y $\\infty$ donde no hay arista. Sin vértices intermedios permitidos.');
  else {
    const k = names[s - 1];
    explainFW = (en ? `Allow **${k}** as an intermediate vertex. Each entry becomes $\\min(D_{ij},\\; D_{i${k}} + D_{${k}j})$. ${ch.length === 0 ? 'No entries change.' : `${ch.length} entries change: ${ch.slice(0, 5).join('; ')}${ch.length > 5 ? '; ...' : ''}.`}${fr.D.some((row, i) => row[i] < 0) ? ' Negative diagonal entries indicate a negative cycle.' : ''}` : `Se permite **${k}** como intermedio. Cada entrada pasa a $\\min(D_{ij},\\; D_{i${k}} + D_{${k}j})$. ${ch.length === 0 ? 'No cambia ninguna entrada.' : `Cambian ${ch.length}: ${ch.slice(0, 5).join('; ')}${ch.length > 5 ? '; ...' : ''}.`}${fr.D.some((row, i) => row[i] < 0) ? ' Hay entradas diagonales negativas: ciclo negativo.' : ''}`);
  }

  const cell: CSSProperties = { padding: '0.22rem 0.35rem', textAlign: 'center', borderBottom: '1px solid var(--viz-grid)', fontVariantNumeric: 'tabular-nums' };
  const selEdge = sel >= 0 ? edges[sel] : null;

  // ----- Johnson: caminos entre x e y -----
  let johnsonMsg = '';
  let nTight = 0;
  let allNonneg = true;
  if (h) {
    nTight = edges.filter((e) => wp(e) === 0).length;
    allNonneg = edges.every((e) => wp(e) >= 0);
    const paths = simplePaths(n, edges, x, y);
    if (paths.length === 0) johnsonMsg = (en ? `There is no path from ${names[x]} to ${names[y]}.` : `No hay camino de ${names[x]} a ${names[y]}.`);
    else {
      const lw = paths.map((p) => pathWeight(p, edges));
      const lp = paths.map((p) => pathWeight(p, edges, wp));
      const mw = Math.min(...lw);
      const mp = Math.min(...lp);
      const bestW = paths.filter((_, i) => lw[i] === mw).map((p) => p.map((v) => names[v]).join('→'));
      const bestP = paths.filter((_, i) => lp[i] === mp).map((p) => p.map((v) => names[v]).join('→'));
      const same = bestW.length === bestP.length && bestW.every((q) => bestP.includes(q));
      johnsonMsg = (en ? `From ${names[x]} to ${names[y]} there ${paths.length === 1 ? 'is' : 'are'} ${paths.length} simple path${paths.length === 1 ? '' : 's'}. Under $w$, the best is ${bestW.join(' or ')} (length $${fd(mw)}$). Under $w'$, the best is ${bestP.join(' or ')} (length $${fd(mp)}$): ${same ? '**the same path**' : '**a different path**'}. Every path from ${names[x]} to ${names[y]} changes by the same amount, $h(${names[x]}) - h(${names[y]}) = ${fd(h[x] - h[y])}$, so $${fd(mw)} + ${fd(h[x] - h[y])} = ${fd(mw + h[x] - h[y])}$ gives $${fd(mp)}$.` : `De ${names[x]} a ${names[y]} hay ${paths.length} camino${paths.length === 1 ? '' : 's'} simple${paths.length === 1 ? '' : 's'}. Con $w$ el mejor es ${bestW.join(' o ')} (longitud $${fd(mw)}$). Con $w'$ el mejor es ${bestP.join(' o ')} (longitud $${fd(mp)}$): ${same ? '**el mismo camino**' : '**un camino distinto**'}. Todos los caminos de ${names[x]} a ${names[y]} cambian en la misma cantidad, $h(${names[x]}) - h(${names[y]}) = ${fd(h[x] - h[y])}$: $${fd(mw)} + ${fd(h[x] - h[y])} = ${fd(mw + h[x] - h[y])}$ y se obtiene $${fd(mp)}$.`);
    }
  }

  const nameOpts = names.map((nm, k) => ({ value: String(k), label: nm }));

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "In Floyd–Warshall, step forward and watch which cells change when each vertex becomes available. In Johnson's algorithm, all new weights are nonnegative and the shortest path stays the same. Select an edge and lower its weight to create a negative cycle." : "En Floyd-Warshall avanza con el reproductor y mira qué casillas cambian al admitir cada vértice. En Johnson, observa que todos los pesos nuevos son no negativos y que el camino mínimo no cambia. Pulsa una arista y baja su peso para provocar un ciclo negativo."}
      controls={
        <>
          <Segmented<Mode> label={en ? "Algorithm" : "Algoritmo"} value={mode} onChange={setMode} options={[{ value: 'fw', label: 'Floyd-Warshall' }, { value: 'johnson', label: 'Johnson' }]} />
          <Slider
            label={selEdge ? (en ? `Weight of ${names[selEdge.u]}→${names[selEdge.v]}` : `Peso de ${names[selEdge.u]}→${names[selEdge.v]}`) : (en ? "Weight (select an edge)" : 'Peso (elige una arista)')}
            value={selEdge ? selEdge.w : 0}
            min={-9}
            max={10}
            step={1}
            onChange={setWeight}
            format={(q) => fd(q)}
            disabled={!selEdge}
          />
          {mode === 'johnson' && (
            <>
              <Select label={en ? "Path source" : "Origen del camino"} value={px_} onChange={setX} options={nameOpts} />
              <Select label={en ? "Path destination" : "Destino del camino"} value={py_} onChange={setY} options={nameOpts} />
            </>
          )}
        </>
      }
      readouts={
        mode === 'fw' ? (
          <>
            <Readout label={en ? "Allowed intermediate vertices" : "Intermedios permitidos"} value={(en ? `${fr.k} of ${n}` : `${fr.k} de ${n}`)} emphasis />
            <Readout label={en ? "Changing entries" : "Entradas que cambian"} value={String(fr.changed.flat().filter(Boolean).length)} color={VIZ(2)} />
            <Readout label={en ? "Negative cycle (at the end)" : "Ciclo negativo (al final)"} value={negCycle ? (en ? "yes" : 'sí') : 'no'} color={negCycle ? VIZ(8) : VIZ(3)} />
          </>
        ) : (
          <>
            <Readout label={en ? "Negative cycle" : "Ciclo negativo"} value={h ? 'no' : (en ? "yes: Johnson stops" : 'sí: Johnson se detiene')} color={h ? VIZ(3) : VIZ(8)} emphasis />
            <Readout label={en ? "Nonnegative new weights" : "Pesos nuevos no negativos"} value={h ? (allNonneg ? (en ? "yes" : 'sí') : 'no') : (en ? "n/a" : 'n/d')} color={VIZ(3)} />
            <Readout label={en ? "Edges with new weight 0" : "Aristas con peso nuevo 0"} value={h ? String(nTight) : (en ? "n/a" : 'n/d')} color={VIZ(3)} />
          </>
        )
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <GraphSvg locale={locale}
          width={w}
          height={H}
          pos={AP_GRAPH.pos}
          edges={edges}
          nodes={nodes}
          edgeVis={edgeVis}
          selected={sel}
          onSelect={(k) => setSel(k === sel ? -1 : k)}
          narrow={narrow}
          ariaLabel={en ? "Weighted directed graph with five vertices. In Johnson mode, each edge shows its original and new weight." : "Grafo dirigido de cinco vértices con pesos; en el modo Johnson cada arista muestra su peso original y el reponderado"}
        />
        {mode === 'fw' ? (
          <>
            <Legend
              items={[
                { label: (en ? "already allowed intermediate vertex" : 'vértice intermedio ya permitido'), color: VIZ(1), kind: 'area' },
                { label: (en ? "newly allowed vertex" : 'vértice recién admitido'), color: VIZ(2), kind: 'area' },
              ]}
            />
            <div style={{ overflowX: 'auto', minWidth: 0, margin: '0.5rem 0 0.4rem' }}>
              <table style={{ borderCollapse: 'collapse', font: '0.82rem var(--font-sans)', width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ ...cell, color: 'var(--ink-3)', fontSize: '0.72rem' }}>{en ? 'from ↓ to →' : 'de ↓ a →'}</th>
                    {names.map((nm) => (
                      <th key={nm} style={{ ...cell, color: 'var(--ink)' }}>
                        {nm}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {names.map((ni, i) => (
                    <tr key={ni}>
                      <td style={{ ...cell, fontWeight: 700 }}>{ni}</td>
                      {names.map((nj, j) => {
                        const v = fr.D[i][j];
                        const c = fr.changed[i][j];
                        return (
                          <td key={nj} style={{ ...cell, background: c ? `color-mix(in srgb, ${VIZ(2)} 36%, transparent)` : 'transparent', fontWeight: c || i === j ? 700 : 500, color: i === j && v < 0 ? VIZ(8) : v === Infinity ? 'var(--ink-3)' : 'var(--ink)' }}>
                            {fd(v)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Player locale={locale} stepper={stepper} label={(k) => `D(${Math.min(k, frames.length - 1)})`} />
            <div style={{ marginTop: '0.45rem', minHeight: '4.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
              <RichText text={explainFW} />
            </div>
          </>
        ) : (
          <>
            <Legend
              items={[
                { label: (en ? "new weight 0 (tight edge under the potentials)" : 'peso nuevo 0 (arista «tensa» de los potenciales)'), color: VIZ(3), kind: 'line' },
                { label: (en ? "$h(v)$: distance from the virtual source" : '$h(v)$: distancia desde el origen virtual'), color: VIZ(7), kind: 'dot' },
              ]}
            />
            <div style={{ overflowX: 'auto', minWidth: 0, margin: '0.5rem 0 0.4rem' }}>
              <table style={{ borderCollapse: 'collapse', font: '0.82rem var(--font-sans)', width: '100%' }}>
                <thead>
                  <tr>
                    {[(en ? "edge" : 'arista'), 'w', 'h(u)', 'h(v)', "w' = w + h(u) − h(v)"].map((t) => (
                      <th key={t} style={{ ...cell, color: 'var(--ink-3)', fontSize: '0.72rem', fontWeight: 600 }}>
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {edges.map((e, k) => (
                    <tr key={k} style={{ background: k === sel ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : 'transparent' }}>
                      <td style={{ ...cell, fontWeight: 700 }}>
                        {names[e.u]}→{names[e.v]}
                      </td>
                      <td style={{ ...cell, color: e.w < 0 ? VIZ(8) : 'var(--ink)' }}>{fd(e.w)}</td>
                      <td style={cell}>{h ? fd(h[e.u]) : (en ? "n/a" : 'n/d')}</td>
                      <td style={cell}>{h ? fd(h[e.v]) : (en ? "n/a" : 'n/d')}</td>
                      <td style={{ ...cell, fontWeight: 700, color: h && wp(e) === 0 ? VIZ(3) : 'var(--ink)' }}>{h ? fd(wp(e)) : (en ? "n/a" : 'n/d')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ minHeight: '4.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
              <RichText text={h ? johnsonMsg : (en ? "A negative cycle prevents Bellman–Ford from converging from the virtual source. The potentials and shortest paths are undefined." : 'Bellman-Ford desde el origen virtual no converge: hay un ciclo negativo, así que no hay potenciales válidos (ni caminos mínimos bien definidos).')} />
            </div>
          </>
        )}
      </div>
    </Widget>
  );
}
