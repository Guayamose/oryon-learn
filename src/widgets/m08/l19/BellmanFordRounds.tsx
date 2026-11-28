import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Select, Slider, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import GraphSvg, { type EdgeVis, type NodeVis } from './GraphSvg';
import { BF_PRESETS, bfRounds, cycleEdges, cycleFromPred, fd, trueDistances, type GEdge } from './lib';

/*
  Interactivo 2 de m08-l19: rondas de Bellman-Ford y ciclos negativos.
  Cada ronda es síncrona (solo lee las distancias de la ronda anterior), de modo que d_k(v) es exactamente la menor longitud
  de un camino de a lo sumo k aristas. Si la ronda V todavía cambia algo, hay un ciclo negativo alcanzable, y se extrae
  siguiendo V veces los predecesores desde un vértice que cambió.
*/

const S = 0;

export default function BellmanFordRounds({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [presetKey, setPresetKey] = useState<string>('ok');
  const [ws, setWs] = useState<number[]>(() => BF_PRESETS.ok.graph.edges.map((e) => e.w));
  const [sel, setSel] = useState(-1);
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  const base = BF_PRESETS[presetKey].graph;
  const n = base.names.length;
  const edges: GEdge[] = useMemo(() => base.edges.map((e, k) => ({ ...e, w: ws[k] ?? e.w })), [base, ws]);
  const frames = useMemo(() => bfRounds(n, edges, S), [n, edges]);
  const truth = useMemo(() => trueDistances(n, edges, S), [n, edges]);
  const stepper = useStepper(frames.length, { interval: 1300 });
  const s = Math.min(stepper.step, frames.length - 1);
  const f = frames[s];
  const last = frames[n];
  const negCycle = last.changed.length > 0;
  const cyc = useMemo(() => (negCycle ? cycleFromPred(n, last.pred, last.changed[0]) : []), [negCycle, n, last]);
  const cycE = useMemo(() => cycleEdges(cyc, edges), [cyc, edges]);
  const cycW = cycE.reduce((a, k) => a + edges[k].w, 0);
  const lastChange = (() => {
    let k = 0;
    frames.forEach((fr) => {
      if (fr.changed.length > 0) k = fr.k;
    });
    return k;
  })();
  const showCycle = negCycle && s === n;

  const rewind = () => {
    stepper.setPlaying(false);
    stepper.setStep(0);
  };
  const loadPreset = (key: string) => {
    setPresetKey(key);
    setWs(BF_PRESETS[key].graph.edges.map((e) => e.w));
    setSel(-1);
    rewind();
  };
  const setWeight = (val: number) => {
    if (sel < 0) return;
    setWs((a) => a.map((x, k) => (k === sel ? val : x)));
    rewind();
  };

  const H = Math.round(Math.min(320, Math.max(220, w * 0.48)));
  const names = base.names;
  const nodes: NodeVis[] = names.map((name, v) => {
    const ch = f.changed.includes(v);
    const inCyc = showCycle && cyc.includes(v);
    return {
      label: name,
      fill: inCyc ? `color-mix(in srgb, ${VIZ(8)} 28%, var(--viz-surface))` : ch ? `color-mix(in srgb, ${VIZ(2)} 32%, var(--viz-surface))` : f.d[v] < Infinity ? `color-mix(in srgb, ${VIZ(1)} 22%, var(--viz-surface))` : 'var(--viz-surface)',
      stroke: inCyc ? VIZ(8) : ch ? VIZ(2) : f.d[v] < Infinity ? VIZ(1) : 'var(--ink-3)',
      sw: inCyc ? 3.4 : 2,
      sub: fd(f.d[v]),
      subColor: ch ? VIZ(2) : 'var(--ink)',
    };
  });
  const predEdges = new Set<number>();
  f.pred.forEach((p, v) => {
    if (p < 0) return;
    let best = -1;
    edges.forEach((e, k) => {
      if (e.u === p && e.v === v && (best < 0 || e.w < edges[best].w)) best = k;
    });
    if (best >= 0) predEdges.add(best);
  });
  const viaSet = new Set(f.via.filter((k) => k >= 0));
  const edgeVis: EdgeVis[] = edges.map((e, k) => {
    const inCyc = showCycle && cycE.includes(k);
    return {
      color: inCyc ? VIZ(8) : viaSet.has(k) ? VIZ(2) : predEdges.has(k) ? VIZ(1) : 'var(--ink-3)',
      width: inCyc ? 3.8 : viaSet.has(k) ? 3.2 : predEdges.has(k) ? 2.5 : 1.5,
      opacity: inCyc || viaSet.has(k) || predEdges.has(k) ? 1 : 0.8,
      label: fd(e.w),
      labelColor: e.w < 0 ? VIZ(8) : 'var(--ink-2)',
      labelBold: e.w < 0 || inCyc,
    };
  });

  const nm = (vs: number[]) => vs.map((v) => names[v]).join(', ');
  let explain: string;
  if (s === 0) explain = (en ? `Round 0: only the source has finite distance ($d(${names[S]}) = 0$). Each round relaxes **every** edge once using only distances from the previous round.` : `Ronda 0: solo el origen tiene distancia ($d(${names[S]}) = 0$). Cada ronda relaja **todas** las aristas una vez, leyendo solo las distancias de la ronda anterior.`);
  else if (showCycle) {
    const cs = cyc.map((v) => names[v]).join(' → ');
    explain = (en ? `Round ${n} (round $V$): ${nm(f.changed)} still change. Without negative cycles, changes stop by round $V - 1$. Following ${n} predecessors from ${names[last.changed[0]]} enters the cycle **${cs} → ${names[cyc[0]]}** of weight $${fd(cycW)}$.` : `Ronda ${n} (la ronda $V$): todavía cambian ${nm(f.changed)}. Sin ciclos negativos nada podría cambiar después de la ronda $V - 1$. Siguiendo ${n} veces los predecesores desde ${names[last.changed[0]]} se cae en el ciclo **${cs} → ${names[cyc[0]]}**, de peso $${fd(cycW)}$.`);
  } else if (f.changed.length === 0) {
    explain = (en ? `Round ${s}: no distance changes. This is a fixed point, so later rounds leave distances unchanged. These are the true distances.` : `Ronda ${s}: no cambia ninguna distancia. Es un punto fijo: las rondas siguientes tampoco cambiarán nada. Las distancias son las reales.`);
  } else {
    explain = (en ? `Round ${s}: ${nm(f.changed)} change. Now $d(v)$ is the length of the shortest path with at most ${s} edges from ${names[S]} (∞ if no such path exists).${negCycle && s >= n - 1 ? ' A reachable negative cycle prevents the rounds from stabilizing.' : ''}` : `Ronda ${s}: cambian ${nm(f.changed)}. Ahora $d(v)$ es la menor longitud entre los caminos de a lo sumo ${s} aristas desde ${names[S]} (∞ si no hay ninguno).${negCycle && s >= n - 1 ? ' Con un ciclo negativo alcanzable, las rondas no se estabilizan.' : ''}`);
  }

  const cell: CSSProperties = { padding: '0.22rem 0.35rem', textAlign: 'center', borderBottom: '1px solid var(--viz-grid)', fontVariantNumeric: 'tabular-nums' };
  const selEdge = sel >= 0 ? edges[sel] : null;
  const correct = frames[s].d.filter((x, v) => x === truth[v]).length;

  return (
    <Widget locale={locale}
      onReset={() => loadPreset('ok')}
      hint={en ? "Advance one round at a time and compare each table column with paths of at most k edges. Select an edge and change its weight. In the graph with a cycle, raise the weight of d→b and find when the negative cycle disappears." : "Avanza ronda a ronda y compara cada columna de la tabla con los caminos de a lo sumo k aristas. Pulsa una arista y cambia su peso: en el grafo con ciclo, sube el peso de d→b y mira a partir de qué valor desaparece el ciclo negativo."}
      controls={
        <>
          <Select label={en ? "Graph" : "Grafo"} value={presetKey} onChange={loadPreset} options={Object.entries(BF_PRESETS).map(([value, p]) => ({ value, label: en ? (value === 'ok' ? 'No negative cycle' : 'With negative cycle') : p.label }))} />
          <Slider
            label={selEdge ? (en ? `Weight of ${names[selEdge.u]}→${names[selEdge.v]}` : `Peso de ${names[selEdge.u]}→${names[selEdge.v]}`) : (en ? "Weight (select an edge)" : 'Peso (elige una arista)')}
            value={selEdge ? selEdge.w : 0}
            min={-8}
            max={10}
            step={1}
            onChange={setWeight}
            format={(x) => fd(x)}
            disabled={!selEdge}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Round $k$" : "Ronda $k$"} value={(en ? `${s} of ${n}` : `${s} de ${n}`)} emphasis />
          <Readout label={en ? "Distances that change" : "Distancias que cambian"} value={String(f.changed.length)} color={VIZ(2)} />
          <Readout label={en ? "Last round with changes" : "Última ronda con cambios"} value={String(lastChange)} />
          <Readout label={en ? "Vertices at their true distance" : "Vértices con la distancia real"} value={negCycle ? (en ? "undefined" : 'no definida') : (en ? `${correct} of ${n}` : `${correct} de ${n}`)} color={VIZ(3)} />
          <Readout label={en ? "Negative cycle" : "Ciclo negativo"} value={negCycle ? (en ? `yes, weight ${fd(cycW)}` : `sí, peso ${fd(cycW)}`) : 'no'} color={negCycle ? VIZ(8) : undefined} />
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
          ariaLabel={en ? "Weighted directed graph showing Bellman–Ford distances for the current round and the extracted negative cycle when present" : "Grafo ponderado dirigido con las distancias de Bellman-Ford en la ronda actual y, si existe, el ciclo negativo extraído"}
        />
        <Legend
          items={[
            { label: (en ? "distance changes this round" : 'distancia que cambia en esta ronda'), color: VIZ(2), kind: 'area' },
            { label: (en ? "predecessor tree" : 'árbol de predecesores'), color: VIZ(1), kind: 'line' },
            { label: (en ? "extracted negative cycle" : 'ciclo negativo extraído'), color: VIZ(8), kind: 'line' },
          ]}
        />
        <div style={{ overflowX: 'auto', minWidth: 0, margin: '0.5rem 0 0.4rem' }}>
          <table style={{ borderCollapse: 'collapse', font: '0.8rem var(--font-sans)', width: '100%' }}>
            <thead>
              <tr>
                <th style={{ ...cell, textAlign: 'left', color: 'var(--ink-3)', fontSize: '0.74rem' }}>{en ? 'round' : 'ronda'}</th>
                {frames.map((fr) => (
                  <th key={fr.k} style={{ ...cell, color: fr.k === s ? 'var(--ink)' : 'var(--ink-3)', fontWeight: fr.k === s ? 800 : 600 }}>
                    <button type="button" onClick={() => { stepper.setPlaying(false); stepper.setStep(fr.k); }} style={{ all: 'unset', cursor: 'pointer', padding: '0 0.2rem' }} aria-label={(en ? `Go to round ${fr.k}` : `Ir a la ronda ${fr.k}`)}>
                      {fr.k}
                    </button>
                  </th>
                ))}
                <th style={{ ...cell, color: 'var(--ink-3)', fontSize: '0.74rem' }}>{en ? 'true' : 'real'}</th>
              </tr>
            </thead>
            <tbody>
              {names.map((name, v) => (
                <tr key={name}>
                  <td style={{ ...cell, textAlign: 'left', fontWeight: 700 }}>{name}</td>
                  {frames.map((fr) => {
                    const ch = fr.changed.includes(v);
                    return (
                      <td
                        key={fr.k}
                        style={{
                          ...cell,
                          background: ch ? `color-mix(in srgb, ${VIZ(2)} ${fr.k === s ? 42 : 24}%, transparent)` : fr.k === s ? 'color-mix(in srgb, var(--ink) 7%, transparent)' : 'transparent',
                          fontWeight: fr.k === s ? 700 : 500,
                          color: fr.k > s ? 'var(--ink-3)' : 'var(--ink)',
                          opacity: fr.k > s ? 0.45 : 1,
                        }}
                      >
                        {fd(fr.d[v])}
                      </td>
                    );
                  })}
                  <td style={{ ...cell, color: 'var(--ink-2)' }}>{fd(truth[v])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Player locale={locale} stepper={stepper} label={(k) => (en ? `round ${Math.min(k, frames.length - 1)} / ${n}` : `ronda ${Math.min(k, frames.length - 1)} / ${n}`)} />
        <div style={{ marginTop: '0.45rem', minHeight: '4.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
