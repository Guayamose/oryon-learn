import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, Readout, Callout, Legend, Player, RichText, useStepper, useWidth } from '@/widgets/kit';
import GraphCanvas, { type GEdge, type GNode } from './GraphCanvas';
import { DFS_PRESETS, EKIND_LETTER, dfsSteps, px, toggleEdge, type EKind, type Edge, type Preset } from './lib';

/*
  Interactivo 1 de m08-l18: «DFS con línea de tiempos».
  Pregunta: ¿qué estructura deja una búsqueda en profundidad en los tiempos de descubrimiento y de finalización?
  El usuario avanza la búsqueda paso a paso, edita el grafo (clic en dos vértices alterna la arista, arrastrar mueve) y
  pulsa una barra del cronograma para ver qué intervalos contiene, cuáles lo contienen y cuáles son disjuntos.
*/

const KCOL: Record<EKind, string> = {
  tree: 'var(--viz-1)',
  back: 'var(--viz-8)',
  forward: 'var(--viz-3)',
  cross: 'var(--viz-7)',
};
const GRAY = 'color-mix(in srgb, var(--ink-3) 42%, var(--viz-surface))';
const BLACK = 'var(--ink-2)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

type Order = 'asc' | 'desc';

export default function DfsTimeline({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [pi, setPi] = useState(0);
  const base = DFS_PRESETS[pi];
  const [edges, setEdges] = useState<Edge[]>(base.edges);
  const [pos, setPos] = useState<[number, number][]>(base.pos);
  const [order, setOrder] = useState<Order>('asc');
  const [pick, setPick] = useState<number | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const n = base.n;
  const run = useMemo(() => dfsSteps(n, edges, base.labels, order, locale), [n, edges, base.labels, order, locale]);
  const st = useStepper(run.steps.length, { interval: 900, startAtEnd: true });
  const toEnd = () => {
    st.setPlaying(false);
    st.setStep(9999); // se ajusta al último paso: tras editar se ve el resultado, y ▶ o ⏮ lo repiten
  };
  const s = run.steps[Math.min(st.step, run.steps.length - 1)];
  const L = base.labels;

  const loadPreset = (p: Preset, i: number) => {
    setPi(i);
    setEdges(p.edges);
    setPos(p.pos);
    setPick(null);
    setFocus(null);
    toEnd();
  };
  const clickNode = (v: number) => {
    if (pick === null) setPick(v);
    else if (pick === v && !edges.some(([a, b]) => a === v && b === v)) setPick(null);
    else {
      setEdges(toggleEdge(edges, pick, v));
      setPick(null);
      toEnd();
    }
  };

  const counts = { tree: 0, back: 0, forward: 0, cross: 0 } as Record<EKind, number>;
  for (const k of Object.values(s.kinds)) counts[k]++;
  const examined = Object.keys(s.kinds).length;

  // relación de cada vértice con el enfocado (teorema del paréntesis)
  const rel = (v: number): 'self' | 'desc' | 'anc' | 'disj' | 'none' => {
    if (focus === null || s.d[v] === 0 || s.d[focus] === 0) return 'none';
    if (v === focus) return 'self';
    const fv = s.f[v] || Infinity;
    const ff = s.f[focus] || Infinity;
    if (s.d[focus] < s.d[v] && fv < ff) return 'desc';
    if (s.d[v] < s.d[focus] && ff < fv) return 'anc';
    return 'disj';
  };
  const RELCOL = { self: 'var(--viz-5)', desc: 'var(--viz-2)', anc: 'var(--viz-1)', disj: 'var(--ink-3)', none: 'var(--viz-1)' } as const;

  const nodes: GNode[] = base.labels.map((label, v) => {
    const c = s.color[v];
    const r = rel(v);
    return {
      label,
      fill: c === 0 ? 'var(--viz-surface)' : c === 1 ? GRAY : BLACK,
      textColor: c === 2 ? 'var(--viz-surface)' : 'var(--ink)',
      stroke: v === s.cur ? 'var(--viz-5)' : r !== 'none' && r !== 'disj' ? RELCOL[r] : 'var(--ink-3)',
      strokeWidth: v === s.cur ? 3.4 : r !== 'none' && r !== 'disj' ? 3 : 1.8,
      sub: s.d[v] ? `${s.d[v]}/${s.f[v] || '·'}` : undefined,
      dim: r === 'disj',
    };
  });
  const gEdges: GEdge[] = edges.map(([u, v]) => {
    const k = s.kinds[`${u}>${v}`];
    const cur = s.edge && s.edge[0] === u && s.edge[1] === v;
    if (!k) return { u, v, color: 'var(--line-strong)', width: 1.4, dash: '4 3' };
    return { u, v, color: KCOL[k], width: cur ? 3.2 : k === 'tree' ? 2.4 : 1.8, label: EKIND_LETTER[k] };
  });

  // cronograma
  const unit = Math.max(8, Math.min(30, (W - 62) / (2 * n)));
  const left = 30;
  const x = (t: number) => px(left + (t - 1) * unit);
  const rowH = 20;
  const tlTop = 20;
  const tlH = tlTop + n * rowH + 22;
  const gH = W < 420 ? 236 : 262;

  const status: 'info' | 'good' | 'warn' = s.edge && s.kinds[`${s.edge[0]}>${s.edge[1]}`] === 'back' ? 'warn' : (s.msg.startsWith('Fin') || s.msg.startsWith('Done')) ? 'good' : 'info';
  const finished = st.step >= run.steps.length - 1;
  const hasBack = counts.back > 0;

  return (
    <Widget
      onReset={() => {
        loadPreset(DFS_PRESETS[0], 0);
        setOrder('asc');
      }}
      hint={en?"Press ▶ or step forward. Click a timeline bar to see which intervals it contains. To edit, click two vertices to toggle an edge; drag to move.":"Pulsa ▶ o avanza paso a paso. Pulsa una barra del cronograma para ver qué intervalos contiene. Para editar: clic en un vértice y luego en otro alterna la arista; arrastra para mover."}
      controls={
        <>
          <Segmented<string>
            label={en?"Graph":"Grafo"}
            value={String(pi)}
            options={DFS_PRESETS.map((p, i) => ({ value: String(i), label: en ? ["Four types", "Acyclic", "Four components"][i] : p.label }))}
            onChange={(v) => loadPreset(DFS_PRESETS[Number(v)], Number(v))}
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
              toEnd();
            }}
          />
          <Button
            onClick={() => {
              setEdges([]);
              setPick(null);
              toEnd();
            }}
            title={en?"Remove all edges to draw your own":"Quita todas las aristas para dibujar las tuyas"}
          >
            {en ? "Clear edges" : "Vaciar aristas"}
          </Button>
          <Legend
            items={[
              { label: (en?"tree (T)":"árbol (T)"), color: KCOL.tree, kind: 'line' },
              { label: (en?"back (R)":"retroceso (R)"), color: KCOL.back, kind: 'line' },
              { label: (en?"forward (A)":"avance (A)"), color: KCOL.forward, kind: 'line' },
              { label: (en?"cross (C)":"cruzada (C)"), color: KCOL.cross, kind: 'line' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en?"Clock":"Reloj"} value={String(s.clock)} emphasis />
          <Readout label={en?"Open vertices (stack)":"Vértices abiertos (pila)"} value={s.stack.length ? s.stack.map((v) => L[v]).join(' › ') : '·'} />
          <Readout label={en?"Tree, back, forward, cross":"Árbol, retroceso, avance, cruzada"} value={`${counts.tree}, ${counts.back}, ${counts.forward}, ${counts.cross}`} />
          <Readout label={en?"Edges examined":"Aristas examinadas"} value={`${examined} ${en ? "of" : "de"} ${new Set(edges.map(([a, b]) => `${a}>${b}`)).size}`} />
{finished && <Readout label={en?"Directed cycle":"Ciclo dirigido"} value={hasBack ? (en?"yes (has R)":"sí (hay R)") : (en?"no (no R)":"no (sin R)")} emphasis color={hasBack ? 'var(--viz-8)' : 'var(--viz-3)'} />}
          {focus !== null && s.d[focus] > 0 && (
            <Readout
              label={`${en ? "Interval of" : "Intervalo de"} ${L[focus]}`}
              value={en ? `[${s.d[focus]}, ${s.f[focus] || "·"}]: orange = contained, blue = containing` : `[${s.d[focus]}, ${s.f[focus] || "·"}]: naranja = contenidos, azul = lo contienen`}
            />
          )}
          <Callout tone={status}>
            <RichText text={s.msg} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <GraphCanvas
          locale={locale}
          W={W}
          H={gH}
          pos={pos}
          nodes={nodes}
          edges={gEdges}
          pick={pick}
          onNodeClick={clickNode}
          onMove={(v, px_, py_) => setPos((p) => p.map((q, i) => (i === v ? [px_, py_] : q)))}
          ariaLabel={en?"Directed graph and depth-first search state":"Grafo dirigido y estado de la búsqueda en profundidad"}
        />
        <svg width={W} height={tlH} role="img" aria-label={en?"Timeline of discovery and finish intervals":"Cronograma de intervalos de descubrimiento y finalización"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={8} y={12} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {W < 440 ? (en?"Intervals [d, f] by vertex":"Intervalos [d, f] por vértice") : (en?"Intervals [d, f]: an open vertex grows to the current clock":"Intervalos [d, f]: un vértice abierto crece hasta el reloj actual")}
          </text>
          {Array.from({ length: 2 * n }, (_, i) => i + 1).map((t) => {
            const show = unit >= 13 || t % 2 === 0;
            return (
              <g key={`t${t}`}>
                <line x1={x(t)} x2={x(t)} y1={tlTop - 4} y2={tlTop + n * rowH} stroke="var(--viz-grid)" strokeWidth={1} />
                {show && (
                  <text x={x(t)} y={tlTop + n * rowH + 13} textAnchor="middle" style={{ ...txt, fill: t === s.clock ? 'var(--ink)' : 'var(--ink-3)', fontWeight: t === s.clock ? 700 : 500 }}>
                    {t}
                  </text>
                )}
              </g>
            );
          })}
          {s.clock > 0 && <line x1={x(s.clock)} x2={x(s.clock)} y1={tlTop - 6} y2={tlTop + n * rowH + 2} stroke="var(--viz-5)" strokeWidth={1.6} strokeDasharray="3 2" />}
          {base.labels.map((label, v) => {
            const y = tlTop + v * rowH + rowH / 2;
            const open = s.d[v] > 0 && s.f[v] === 0;
            const end = open ? s.clock : s.f[v];
            const r = rel(v);
            const col = r === 'self' ? RELCOL.self : r === 'desc' ? RELCOL.desc : r === 'anc' ? RELCOL.anc : r === 'disj' ? 'var(--ink-3)' : v === s.cur ? 'var(--viz-5)' : 'var(--viz-1)';
            return (
              <g key={`r${v}`} onClick={() => setFocus(focus === v ? null : v)} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${en ? "Interval of" : "Intervalo de"} ${label}`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFocus(focus === v ? null : v); } }}>
                <rect x={0} y={y - rowH / 2} width={W} height={rowH} fill="transparent" />
                <text x={10} y={px(y + 4)} style={{ ...txt, fontSize: 11.5, fontWeight: focus === v ? 800 : 700, fill: focus === v ? 'var(--viz-5)' : 'var(--ink)' }}>
                  {label}
                </text>
                {s.d[v] > 0 && (
                  <>
                    <line x1={x(s.d[v])} x2={x(end)} y1={y} y2={y} stroke={col} strokeWidth={8} strokeLinecap="round" opacity={r === 'disj' ? 0.35 : open ? 0.55 : 0.9} strokeDasharray={open ? '1 0' : undefined} />
                    {open && <line x1={x(end)} x2={px(x(end) + 9)} y1={y} y2={y} stroke={col} strokeWidth={2} strokeDasharray="2 2.5" />}
                    <text x={px(x(end) + (open ? 14 : 10))} y={px(y + 3.6)} style={{ ...txt, fontSize: 10, fill: 'var(--ink-2)', fontWeight: 600 }}>
                      {s.d[v]}/{s.f[v] || '·'}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ padding: '4px 4px 0' }}>
        <Player stepper={st} label={(i) => `${en ? "step" : "paso"} ${i} ${en ? "of" : "de"} ${run.steps.length - 1}`} />
      </div>
    </Widget>
  );
}
