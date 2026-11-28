import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, Readout, Callout, Player, RichText, useStepper, useWidth } from '@/widgets/kit';
import GraphCanvas, { type GEdge, type GNode } from './GraphCanvas';
import { TARJAN_PRESETS, condensation, edgeKey, layeredPositions, px, tarjanSteps, toggleEdge, type Edge, type Preset } from './lib';

/*
  Interactivo 2 de m08-l18: «Tarjan paso a paso».
  Pregunta: ¿cómo sabe la búsqueda en profundidad dónde acaba una componente fuertemente conexa?
  Muestra la pila explícita, el índice y el valor low de cada vértice; cuando low = índice, la componente se desapila y se
  colorea. Al terminar, el grafo se contrae a su condensación y se lee su orden topológico.
*/

// sin naranja (low < índice), magenta (vértice actual) ni azul (aristas de árbol) en las primeras posiciones
const PAL = ['var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-8)', 'var(--viz-6)', 'var(--viz-1)', 'var(--viz-2)', 'var(--viz-5)'];
const tint = (c: number) => `color-mix(in srgb, ${PAL[c % PAL.length]} 34%, var(--viz-surface))`;

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

type Order = 'asc' | 'desc';
type View = 'grafo' | 'condensacion';

export default function TarjanScc({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [pi, setPi] = useState(0);
  const base = TARJAN_PRESETS[pi];
  const [edges, setEdges] = useState<Edge[]>(base.edges);
  const [pos, setPos] = useState<[number, number][]>(base.pos);
  const [order, setOrder] = useState<Order>('asc');
  const [view, setView] = useState<View>('grafo');
  const [pick, setPick] = useState<number | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const n = base.n;
  const L = base.labels;
  const run = useMemo(() => tarjanSteps(n, edges, L, order, locale), [n, edges, L, order, locale]);
  const st = useStepper(run.steps.length, { interval: 900, startAtEnd: true });
  const toEnd = () => {
    st.setPlaying(false);
    st.setStep(9999); // se ajusta al último paso: tras editar se ve el resultado, y ▶ o ⏮ lo repiten
  };
  const step = Math.min(st.step, run.steps.length - 1);
  const s = run.steps[step];
  const finished = step >= run.steps.length - 1;
  const cond = useMemo(() => condensation(edges, run.comp, run.ncomp), [edges, run]);

  // aristas ya examinadas, para apagar las que aún no se han mirado
  const examined = useMemo(() => {
    const m: Record<string, 'tree' | 'low' | 'skip'> = {};
    for (let i = 0; i <= step; i++) {
      const t = run.steps[i];
      if (t.edge && (t.tone === 'tree' || t.tone === 'low' || t.tone === 'skip')) m[edgeKey(t.edge[0], t.edge[1])] = t.tone;
    }
    return m;
  }, [run, step]);

  const loadPreset = (p: Preset, i: number) => {
    setPi(i);
    setEdges(p.edges);
    setPos(p.pos);
    setPick(null);
    setView('grafo');
    toEnd();
  };
  const clickNode = (v: number) => {
    if (pick === null) setPick(v);
    else if (pick === v && !edges.some(([a, b]) => a === v && b === v)) setPick(null);
    else {
      setEdges(toggleEdge(edges, pick, v));
      setPick(null);
      setView('grafo');
      toEnd();
    }
  };

  const showCond = finished && view === 'condensacion';
  const condLabel = (c: number) => `#${c + 1}`;
  const members = (c: number) => L.filter((_, v) => run.comp[v] === c);

  // vista de grafo
  const nodes: GNode[] = L.map((label, v) => {
    const c = s.comp[v];
    return {
      label,
      fill: c >= 0 ? tint(c) : s.idx[v] >= 0 ? 'color-mix(in srgb, var(--ink-3) 30%, var(--viz-surface))' : 'var(--viz-surface)',
      stroke: v === s.cur ? 'var(--viz-5)' : c >= 0 ? PAL[c % PAL.length] : 'var(--ink-3)',
      strokeWidth: v === s.cur ? 3.4 : c >= 0 ? 2.6 : 1.8,
      sub: s.idx[v] >= 0 ? `${s.idx[v]}/${s.low[v]}` : undefined,
      subColor: s.idx[v] >= 0 && s.low[v] < s.idx[v] ? 'var(--viz-2)' : 'var(--ink-2)',
    };
  });
  const gEdges: GEdge[] = edges.map(([u, v]) => {
    const k = edgeKey(u, v);
    const e = examined[k];
    const cur = s.edge && s.edge[0] === u && s.edge[1] === v;
    if (!e) return { u, v, color: 'var(--line-strong)', width: 1.4, dash: '4 3' };
    const same = s.comp[u] >= 0 && s.comp[u] === s.comp[v];
    const color = cur ? 'var(--viz-5)' : same ? PAL[s.comp[u] % PAL.length] : e === 'tree' ? 'var(--viz-1)' : e === 'low' ? 'var(--viz-2)' : 'var(--ink-3)';
    return { u, v, color, width: cur ? 3.2 : e === 'tree' ? 2.6 : 1.8, dash: e === 'skip' && !cur ? '2 3' : undefined, opacity: e === 'skip' && !cur ? 0.7 : 1 };
  });

  // vista de condensación
  const cpos = useMemo(() => layeredPositions(cond.layer.map((l) => l)), [cond]);
  // las columnas deben ir de fuentes a sumideros: el nivel ya cuenta desde las fuentes
  const cnodes: GNode[] = Array.from({ length: run.ncomp }, (_, c) => ({
    label: condLabel(c),
    fill: tint(c),
    stroke: PAL[c % PAL.length],
    strokeWidth: 2.6,
    sub: `{${members(c).join(', ')}}`,
  }));
  const cedges: GEdge[] = cond.edges.map(([a, b]) => ({ u: a, v: b, color: 'var(--ink-2)', width: 2 }));
  const topo = Array.from({ length: run.ncomp }, (_, i) => run.ncomp - 1 - i);

  // pila
  const boxW = 30;
  const stackY = 34;
  const compsDone = s.ncomp;
  const gH = W < 420 ? 238 : 270;
  const sH = 100;
  const maxBoxes = Math.max(1, Math.floor((W - 20) / (boxW + 4)));
  // componentes en líneas que caben en el ancho disponible (unos 6.4 px por carácter)
  const compLines: number[][] = [];
  {
    const perLine = Math.max(14, Math.floor((W - 20) / 6.4));
    let cur: number[] = [];
    let len = 0;
    for (let c = 0; c < run.ncomp; c++) {
      const l = `#${c + 1} {${members(c).join(', ')}}   `.length;
      if (len + l > perLine && cur.length) {
        compLines.push(cur);
        cur = [];
        len = 0;
      }
      cur.push(c);
      len += l;
    }
    if (cur.length) compLines.push(cur);
  }

  return (
    <Widget
      onReset={() => {
        loadPreset(TARJAN_PRESETS[0], 0);
        setOrder('asc');
      }}
      hint={en?"Each vertex shows index/low. A low below its index (orange) means it can return to something older on the stack. At the end select “Condensation”. Click two vertices to toggle an edge; drag to move.":"Cada vértice muestra índice/low. Un low menor que el índice (en naranja) significa que se puede volver a algo más antiguo de la pila. Al llegar al final, pulsa «Condensación». Clic en dos vértices alterna una arista; arrastra para mover."}
      controls={
        <>
          <Segmented<string>
            label={en?"Graph":"Grafo"}
            value={String(pi)}
            options={TARJAN_PRESETS.map((p, i) => ({ value: String(i), label: en ? ["Four components", "Two rings and a bridge", "Acyclic"][i] : p.label }))}
            onChange={(v) => loadPreset(TARJAN_PRESETS[Number(v)], Number(v))}
          />
          <Segmented<Order>
            label={en?"Neighbor order":"Orden de los vecinos"}
            value={order}
            options={[
              { value: 'asc', label: (en?"Alphabetical":"Alfabético") },
              { value: 'desc', label: (en?"Reverse":"Inverso") },
            ]}
            onChange={(v) => {
              setOrder(v);
              setView('grafo');
              toEnd();
            }}
          />
          {finished && (
            <Segmented<View>
              label={en?"View":"Vista"}
              value={view}
              options={[
                { value: 'grafo', label: (en?"Graph":"Grafo") },
                { value: 'condensacion', label: (en?"Condensation":"Condensación") },
              ]}
              onChange={setView}
            />
          )}
          <Button
            onClick={() => {
              setEdges([]);
              setPick(null);
              setView('grafo');
              toEnd();
            }}
            title={en?"Remove all edges to draw your own":"Quita todas las aristas para dibujar las tuyas"}
          >
            {en ? "Clear edges" : "Vaciar aristas"}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en?"Closed components":"Componentes cerradas"} value={`${compsDone} ${en ? "of" : "de"} ${finished ? run.ncomp : "?"}`} emphasis />
          <Readout label={en?"Current vertex":"Vértice actual"} value={s.cur >= 0 ? `${L[s.cur]}: ${en ? "index" : "índice"} ${s.idx[s.cur]}, low ${s.low[s.cur]}` : '·'} />
          <Readout label={en?"Stack (bottom to top)":"Pila (fondo a cima)"} value={s.stack.length ? s.stack.map((v) => L[v]).join(' ') : (en?"empty":"vacía")} />
          {showCond && <Readout label={en?"Topological order of condensation":"Orden topológico de la condensación"} value={topo.map(condLabel).join(' → ')} emphasis color="var(--viz-3)" />}
          <Callout tone={s.tone === 'pop' ? 'good' : s.tone === 'low' ? 'warn' : 'info'}>
            <RichText text={showCond ? (en?"Each component becomes one vertex. The contracted graph has no cycles: extraction numbers read high to low give a topological order (sources first).":"Cada componente es un solo vértice. El grafo contraído no tiene ciclos: los números de la extracción, leídos de mayor a menor, dan un orden topológico (primero las fuentes).") : s.msg} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        {showCond ? (
          <GraphCanvas locale={locale} W={W} H={gH + sH} pos={cpos} nodes={cnodes} edges={cedges} ariaLabel={en?"Condensation graph":"Grafo de condensación"} />
        ) : (
          <>
            <GraphCanvas locale={locale}
              W={W}
              H={gH}
              pos={pos}
              nodes={nodes}
              edges={gEdges}
              pick={pick}
              onNodeClick={clickNode}
              onMove={(v, x, y) => setPos((p) => p.map((q, i) => (i === v ? [x, y] : q)))}
              ariaLabel={en?"Directed graph and Tarjan algorithm state":"Grafo dirigido y estado del algoritmo de Tarjan"}
            />
            <svg width={W} height={sH} role="img" aria-label={en?"Tarjan stack and extracted components":"Pila de Tarjan y componentes extraídas"} style={{ display: 'block', maxWidth: '100%' }}>
              <text x={10} y={14} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
                {en ? "Tarjan stack (bottom left, top right)" : "Pila de Tarjan (fondo a la izquierda, cima a la derecha)"}
              </text>
              {s.stack.length === 0 && !(finished && run.ncomp > 0) && (
                <text x={10} y={stackY + 20} style={txt}>
                  {en ? "empty" : "vacía"}
                </text>
              )}
              {finished && run.ncomp > 0 && s.stack.length === 0 && (
                <>
                  <text x={10} y={stackY + 8} style={{ ...txt, fontWeight: 600 }}>
                    {en ? "Empty stack. Components in closing order:" : "Pila vacía. Componentes, en orden de cierre:"}
                  </text>
                  {compLines.map((line, li) => (
                    <text key={`cl${li}`} x={10} y={stackY + 26 + li * 16} style={{ ...txt, fontSize: 11.5, fontWeight: 700 }}>
                      {line.map((c) => (
                        <tspan key={`cc${c}`} fill={PAL[c % PAL.length]}>
                          {`#${c + 1} {${members(c).join(', ')}}   `}
                        </tspan>
                      ))}
                    </text>
                  ))}
                </>
              )}
              {s.stack.slice(-maxBoxes).map((v, i) => {
                const popped = s.popped.includes(v);
                return (
                  <g key={`s${v}`}>
                    <rect x={px(10 + i * (boxW + 4))} y={stackY} width={boxW} height={28} rx={5} fill={s.cur === v ? 'color-mix(in srgb, var(--viz-5) 22%, var(--viz-surface))' : 'var(--surface-3)'} stroke={s.cur === v ? 'var(--viz-5)' : 'var(--line-strong)'} strokeWidth={popped ? 2 : 1.2} />
                    <text x={px(10 + i * (boxW + 4) + boxW / 2)} y={stackY + 15} textAnchor="middle" style={{ ...txt, fontSize: 12.5, fontWeight: 700, fill: 'var(--ink)' }}>
                      {L[v]}
                    </text>
                    <text x={px(10 + i * (boxW + 4) + boxW / 2)} y={stackY + 41} textAnchor="middle" style={{ ...txt, fontSize: 9.5 }}>
                      {s.idx[v]}
                    </text>
                  </g>
                );
              })}
              {s.popped.length > 0 && (
                <text x={10} y={sH - 6} style={{ ...txt, fontSize: 11, fontWeight: 700, fill: PAL[(s.ncomp - 1) % PAL.length] }}>
                  {en ? "Pop component #" : "Se desapila la componente #"}{s.ncomp}: {'{'}
                  {s.popped.map((v) => L[v]).join(', ')}
                  {'}'}
                </text>
              )}
            </svg>
          </>
        )}
      </div>
      <div style={{ padding: '4px 4px 0' }}>
        <Player stepper={st} label={(i) => `${en ? "step" : "paso"} ${i} ${en ? "of" : "de"} ${run.steps.length - 1}`} />
      </div>
    </Widget>
  );
}
