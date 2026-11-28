import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Select, Toggle, Slider, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import GraphSvg, { type EdgeVis, type NodeVis } from './GraphSvg';
import { DIJ_PRESETS, dijkstraFrames, fd, trueDistances, type GEdge } from './lib';

/*
  Interactivo 1 de m08-l19: la frontera de Dijkstra.
  Grafo ponderado dirigido con aristas editables (clic en una arista y deslizador de su peso). Dijkstra se ejecuta por
  eventos: extracción del mínimo, relajación de cada arista. Muestra vértices fijados, frontera (montículo, indexado o
  perezoso), distancias tentativas frente a las reales, y el paso exacto en que un peso negativo rompe el invariante.
*/

type Heap = 'indexed' | 'lazy';

const S = 0;

export default function DijkstraFrontier({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [presetKey, setPresetKey] = useState<string>('pos');
  const [ws, setWs] = useState<number[]>(() => DIJ_PRESETS.pos.graph.edges.map((e) => e.w));
  const [sel, setSel] = useState(-1);
  const [heapKind, setHeapKind] = useState<Heap>('indexed');
  const [reopen, setReopen] = useState(false);
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  const base = DIJ_PRESETS[presetKey].graph;
  const edges: GEdge[] = useMemo(() => base.edges.map((e, k) => ({ ...e, w: ws[k] ?? e.w })), [base, ws]);
  const n = base.names.length;
  const truth = useMemo(() => trueDistances(n, edges, S), [n, edges]);
  const frames = useMemo(() => dijkstraFrames(n, edges, S, base.names, { lazy: heapKind === 'lazy', reopen }, truth, locale), [n, edges, base.names, heapKind, reopen, truth, locale]);
  const stepper = useStepper(frames.length, { interval: 1100 });
  const s = Math.min(stepper.step, frames.length - 1);
  const f = frames[s];
  const firstBroken = frames.findIndex((fr) => fr.wrong > 0);
  const hasNeg = edges.some((e) => e.w < 0);

  const rewind = () => {
    stepper.setPlaying(false);
    stepper.setStep(0);
  };
  const loadPreset = (key: string) => {
    setPresetKey(key);
    setWs(DIJ_PRESETS[key].graph.edges.map((e) => e.w));
    setSel(-1);
    rewind();
  };
  const setWeight = (val: number) => {
    if (sel < 0) return;
    setWs((a) => a.map((x, k) => (k === sel ? val : x)));
    rewind();
  };
  const reset = () => {
    setHeapKind('indexed');
    setReopen(false);
    loadPreset('pos');
  };

  // ---------- visual ----------
  const H = Math.round(Math.min(340, Math.max(236, w * 0.52)));
  const nodes: NodeVis[] = base.names.map((name, v) => {
    const fixed = f.fixed[v];
    const inHeap = f.heap.some((h) => h.v === v && !h.stale);
    const wrong = fixed && f.d[v] !== truth[v];
    let fill = 'var(--viz-surface)';
    let stroke = 'var(--ink-3)';
    if (fixed) {
      fill = `color-mix(in srgb, ${VIZ(1)} 38%, var(--viz-surface))`;
      stroke = VIZ(1);
    } else if (inHeap) {
      fill = `color-mix(in srgb, ${VIZ(4)} 32%, var(--viz-surface))`;
      stroke = VIZ(4);
    }
    if (wrong) {
      fill = `color-mix(in srgb, ${VIZ(8)} 30%, var(--viz-surface))`;
      stroke = VIZ(8);
    }
    const cur = f.u === v && (f.kind === 'pop' || f.kind === 'relax');
    return {
      label: name,
      fill,
      stroke: cur ? 'var(--ink)' : stroke,
      sw: cur ? 3.6 : wrong ? 3 : 2,
      sub: f.d[v] === Infinity ? '∞' : fd(f.d[v]),
      subColor: wrong ? VIZ(8) : 'var(--ink)',
    };
  });
  const treeEdge = new Set<number>();
  f.pred.forEach((p, v) => {
    if (p < 0) return;
    let best = -1;
    edges.forEach((e, k) => {
      if (e.u === p && e.v === v && (best < 0 || e.w < edges[best].w)) best = k;
    });
    if (best >= 0) treeEdge.add(best);
  });
  const edgeVis: EdgeVis[] = edges.map((e, k) => {
    const cur = f.edge === k;
    const neg = e.w < 0;
    return {
      color: cur ? VIZ(2) : treeEdge.has(k) ? VIZ(1) : 'var(--ink-3)',
      width: cur ? 3.6 : treeEdge.has(k) ? 2.6 : 1.5,
      opacity: cur || treeEdge.has(k) ? 1 : 0.8,
      label: fd(e.w),
      labelColor: neg ? VIZ(8) : 'var(--ink-2)',
      labelBold: neg || cur,
    };
  });

  let explain = f.msg;
  if (f.kind === 'done' || f.kind === 'cut') {
    const bad = base.names.filter((_, v) => f.d[v] !== truth[v]);
    if (f.kind === 'done') {
      explain += bad.length === 0
        ? (en ? " All distances match the true distances. The result is correct." : ' Todas las distancias coinciden con las reales: la respuesta es correcta.')
        : ` **Respuesta incorrecta** en ${bad.join(', ')}: ${bad.map((nm) => `${nm} sale ${fd(f.d[base.names.indexOf(nm)])} y la real es ${fd(truth[base.names.indexOf(nm)])}`).join('; ')}.`;
    }
  }

  const stateOf = (v: number) => (f.fixed[v] ? (en ? "settled" : 'fijado') : f.heap.some((h) => h.v === v && !h.stale) ? (en ? "frontier" : 'frontera') : '·');
  const cell: CSSProperties = { padding: '0.22rem 0.4rem', textAlign: 'center', borderBottom: '1px solid var(--viz-grid)', fontVariantNumeric: 'tabular-nums' };
  const head: CSSProperties = { ...cell, fontWeight: 700, color: 'var(--ink)' };
  const lab: CSSProperties = { ...cell, textAlign: 'left', color: 'var(--ink-3)', fontSize: '0.74rem', whiteSpace: 'nowrap' };

  const selEdge = sel >= 0 ? edges[sel] : null;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Select an edge to edit its weight with the slider. Play the graph with a negative weight and find the step at which a settled vertex receives a shorter distance. Then enable reopening." : "Pulsa una arista para editar su peso con el deslizador. Prueba el grafo con un peso negativo y reprodúcelo: busca el paso en que un vértice fijado recibe una distancia menor. Después activa la reapertura."}
      controls={
        <>
          <Select label={en ? "Graph" : "Grafo"} value={presetKey} onChange={loadPreset} options={Object.entries(DIJ_PRESETS).map(([value, p]) => ({ value, label: en ? ({ pos: 'Positive weights', neg: 'One negative weight (b→a)', cyc: 'One negative cycle (b→d→b)' } as Record<string, string>)[value] : p.label }))} />
          <Segmented<Heap>
            label={en ? "Heap" : "Montículo"}
            value={heapKind}
            onChange={(v) => {
              setHeapKind(v);
              rewind();
            }}
            options={[
              { value: 'indexed', label: (en ? "Indexed" : 'Indexado') },
              { value: 'lazy', label: (en ? "Lazy" : 'Perezoso') },
            ]}
          />
          <Toggle
            label={en ? "Reopen settled vertices" : "Reabrir vértices fijados"}
            checked={reopen}
            onChange={(c) => {
              setReopen(c);
              rewind();
            }}
          />
          <Slider
            label={selEdge ? (en ? `Weight of ${base.names[selEdge.u]}→${base.names[selEdge.v]}` : `Peso de ${base.names[selEdge.u]}→${base.names[selEdge.v]}`) : (en ? "Weight (select an edge)" : 'Peso (elige una arista)')}
            value={selEdge ? selEdge.w : 0}
            min={-6}
            max={12}
            step={1}
            onChange={setWeight}
            format={(x) => fd(x)}
            disabled={!selEdge}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Extractions" : "Extracciones"} value={String(f.pops)} emphasis />
          <Readout label={en ? "Stale entries" : "Entradas obsoletas"} value={String(f.stales)} />
          <Readout label={en ? "Relaxed edges" : "Aristas relajadas"} value={String(f.relaxations)} />
          <Readout label={en ? "Settled with incorrect distance" : "Fijados con distancia errónea"} value={String(f.wrong)} color={f.wrong > 0 ? VIZ(8) : VIZ(3)} />
          <Readout label={en ? "Invariant" : "Invariante"} value={firstBroken >= 0 && s >= firstBroken ? (en ? `broken at step ${firstBroken}` : `roto en el paso ${firstBroken}`) : (en ? "holds" : 'se cumple')} color={firstBroken >= 0 && s >= firstBroken ? VIZ(8) : VIZ(3)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <GraphSvg locale={locale}
          width={w}
          height={H}
          pos={base.pos}
          edges={edges}
          nodes={nodes}
          edgeVis={edgeVis}
          selected={sel}
          onSelect={(k) => setSel(k === sel ? -1 : k)}
          narrow={narrow}
          ariaLabel={en ? "Weighted directed graph with step-by-step Dijkstra execution showing settled vertices, the frontier, and tentative distances" : "Grafo ponderado dirigido con la ejecución paso a paso de Dijkstra: vértices fijados, frontera y distancias tentativas"}
        />
        <Legend
          items={[
            { label: (en ? "settled" : 'fijado'), color: VIZ(1), kind: 'area' },
            { label: (en ? "in the heap (frontier)" : 'en el montículo (frontera)'), color: VIZ(4), kind: 'area' },
            { label: (en ? "settled at the wrong distance" : 'fijado con distancia errónea'), color: VIZ(8), kind: 'area' },
            { label: (en ? "predecessor tree" : 'árbol de predecesores'), color: VIZ(1), kind: 'line' },
            { label: (en ? "edge being relaxed" : 'arista que se relaja'), color: VIZ(2), kind: 'line' },
          ]}
        />
        <div style={{ margin: '0.55rem 0 0.35rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center', minWidth: 0 }}>
          <span style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-2)' }}>{en ? "Heap (lowest key first):" : "Montículo (menor clave primero):"}</span>
          {f.heap.length === 0 && <span style={{ font: '0.8rem var(--font-sans)', color: 'var(--ink-3)' }}>{en ? "empty" : "vacío"}</span>}
          {f.heap.map((h, i) => (
            <span
              key={`${h.v}-${h.key}-${i}`}
              style={{
                font: '600 0.78rem var(--font-sans)',
                padding: '0.12rem 0.5rem',
                borderRadius: 999,
                border: `1.5px solid ${h.stale ? 'var(--ink-3)' : VIZ(4)}`,
                background: h.stale ? 'transparent' : `color-mix(in srgb, ${VIZ(4)} 22%, var(--viz-surface))`,
                color: h.stale ? 'var(--ink-3)' : 'var(--ink)',
                textDecoration: h.stale ? 'line-through' : 'none',
              }}
              title={h.stale ? (en ? "stale entry: discarded when extracted" : 'entrada obsoleta: se descartará al extraerla') : undefined}
            >
              {base.names[h.v]}:{fd(h.key)}
            </span>
          ))}
        </div>
        <div style={{ overflowX: 'auto', minWidth: 0 }}>
          <table style={{ borderCollapse: 'collapse', font: '0.8rem var(--font-sans)', width: '100%', minWidth: 0 }}>
            <thead>
              <tr>
                <th style={lab} />
                {base.names.map((nm) => (
                  <th key={nm} style={head}>
                    {nm}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={lab}>{en ? "tentative d" : "d tentativa"}</td>
                {base.names.map((nm, v) => (
                  <td key={nm} style={{ ...cell, fontWeight: 700, color: f.fixed[v] && f.d[v] !== truth[v] ? VIZ(8) : 'var(--ink)' }}>
                    {fd(f.d[v])}
                  </td>
                ))}
              </tr>
              <tr>
                <td style={lab}>{en ? "state" : "estado"}</td>
                {base.names.map((nm, v) => (
                  <td key={nm} style={{ ...cell, color: 'var(--ink-2)' }}>
                    {stateOf(v)}
                  </td>
                ))}
              </tr>
              <tr>
                <td style={lab}>{en ? "true distance" : "distancia real"}</td>
                {base.names.map((nm, v) => (
                  <td key={nm} style={{ ...cell, color: 'var(--ink-2)' }}>
                    {fd(truth[v])}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          <Player locale={locale} stepper={stepper} label={(k) => (en ? `step ${Math.min(k, frames.length - 1)} / ${frames.length - 1}` : `paso ${Math.min(k, frames.length - 1)} / ${frames.length - 1}`)} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '4.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
          {hasNeg && f.kind === 'init' && !reopen && <span style={{ color: 'var(--ink-3)' }}>{en ? " Negative weights remove the guarantee that Dijkstra’s invariant holds." : " Hay pesos negativos: el invariante de Dijkstra ya no está garantizado."}</span>}
        </div>
      </div>
    </Widget>
  );
}
