import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Toggle, Readout, Callout, RichText, Legend, Player, useStepper, useWidth } from '@/widgets/kit';
import { bfsLevelsAll, bipartiteSnaps, edgeGeom, r2, useMix, vname, type Edge, type Graph, type Pt } from './lib';

/*
  Interactivo 4 de m01-l14: dos colores o un ciclo impar.
  Pregunta: ¿por qué «no es bipartito» puede demostrarse con un objeto tan pequeño como un ciclo?
  BFS colorea por capas, alternando A y B. Si una arista une dos vértices del mismo color, se sube por el árbol desde
  sus extremos hasta el primer antecesor común y aparece un ciclo de longitud impar (dos ramas de igual paridad más la
  arista). Si no hay conflicto, la coloración misma es el certificado. Ambas respuestas se comprueban en vivo.
  Con «Disponer por capas» se ve que el conflicto es siempre una arista horizontal (dentro de una capa).
  Pulsando dos vértices se pone o quita una arista: el lector puede romper o crear la bipartición.
*/

const W = 440;
const H = 300;
const R0 = 14;

type PKey = 'casi' | 'rejilla' | 'cubo' | 'petersen' | 'dos';
const PRESETS: Record<PKey, { label: string; pos: Pt[]; edges: Edge[] }> = {
  casi: {
    label: 'Escalera con un atajo',
    pos: [[50, 70], [135, 70], [220, 70], [305, 70], [390, 70], [50, 220], [135, 220], [220, 220], [305, 220], [390, 220]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [8, 9], [0, 5], [2, 7], [4, 9], [0, 8]],
  },
  rejilla: {
    label: 'Rejilla 3 × 4',
    pos: Array.from({ length: 12 }, (_, i) => [r2(70 + (i % 4) * 100), r2(50 + Math.floor(i / 4) * 100)] as Pt),
    edges: (() => {
      const e: Edge[] = [];
      for (let i = 0; i < 12; i++) {
        if (i % 4 < 3) e.push([i, i + 1]);
        if (i < 8) e.push([i, i + 4]);
      }
      return e;
    })(),
  },
  cubo: {
    label: 'Hipercubo Q3',
    pos: [[90, 230], [250, 230], [90, 90], [250, 90], [190, 180], [350, 180], [190, 40], [350, 40]],
    edges: [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]],
  },
  petersen: {
    label: 'Petersen',
    pos: [
      ...Array.from({ length: 5 }, (_, i) => {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / 5;
        return [r2(220 + 125 * Math.cos(a)), r2(155 + 125 * Math.sin(a))] as Pt;
      }),
      ...Array.from({ length: 5 }, (_, i) => {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / 5;
        return [r2(220 + 60 * Math.cos(a)), r2(155 + 60 * Math.sin(a))] as Pt;
      }),
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 5], [1, 6], [2, 7], [3, 8], [4, 9], [5, 7], [7, 9], [9, 6], [6, 8], [8, 5]],
  },
  dos: {
    label: 'Dos componentes',
    pos: [[60, 80], [140, 40], [220, 80], [220, 170], [140, 210], [60, 170], [300, 70], [395, 70], [345, 160], [345, 250]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [6, 7], [7, 8], [8, 6], [8, 9]],
  },
};

const COL = ['var(--viz-1)', 'var(--viz-2)'];
const key = (u: number, v: number) => (u < v ? `${u}-${v}` : `${v}-${u}`);

export default function OddCycleCertificate({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const noteText = (s: string) => !en ? s : s.replace('Nueva componente: raíz', 'New component: root').replace('Raíz', 'Root').replace('capa', 'level').replace('Sale ', 'Dequeue ').replace('recibe el color contrario', 'receives the opposite color').replace('colores distintos, bien', 'different colors, good').replace('¡mismo color! Las capas', 'same color! Levels').replace('tienen la misma paridad', 'have the same parity').replace('Se sube por el árbol desde', 'Move up the tree from').replace('y desde', 'and from').replace('hasta el primer antecesor común', 'to the first common ancestor').replace('ramas de', 'branches of').replace(' y ', ' and ').replace('aristas.', 'edges.').replace('Ciclo impar de longitud', 'Odd cycle of length').replace('Es el certificado de que no hay 2-coloración.', 'This certifies that there is no 2-coloring.').replace('Todas las aristas unen colores distintos: 2-coloración válida, certificado de bipartición.', 'All edges join different colors: a valid 2-coloring certifies bipartiteness.');
  const [pkey, setPkey] = useState<PKey | 'custom'>('casi');
  const [pos, setPos] = useState<Pt[]>(PRESETS.casi.pos);
  const [edges, setEdges] = useState<Edge[]>(PRESETS.casi.edges);
  const [root, setRoot] = useState(3);
  const [layered, setLayered] = useState(false);
  const [pending, setPending] = useState<number | null>(null);
  const [wref, width] = useWidth<HTMLDivElement>(640);
  // en móvil el dibujo se encoge: vértices y rótulos más grandes en unidades del dibujo
  const narrow = width < 470;
  const R = narrow ? 19 : R0;
  const fs = narrow ? 1.3 : 1;
  const n = pos.length;
  const g: Graph = useMemo(() => ({ n, edges, directed: false }), [n, edges]);
  const snaps = useMemo(() => bipartiteSnaps(g, root, vname), [g, root]);
  // empieza en el final, con el certificado ya a la vista; reproducir vuelve al principio
  const stepper = useStepper(snaps.length, { interval: 650, startAtEnd: true });
  const s = snaps[Math.min(stepper.step, snaps.length - 1)];
  const last = snaps[snaps.length - 1];
  const mix = useMix(layered);

  // disposición por capas: filas = distancia BFS desde la raíz de cada componente
  const layerPos = useMemo(() => {
    const { level, comp, order } = bfsLevelsAll(g, root);
    const nc = Math.max(...comp) + 1;
    const rows: number[][][] = Array.from({ length: nc }, () => []);
    for (const v of order) (rows[comp[v]][level[v]] ??= []).push(v);
    const widths = rows.map((rs) => Math.max(...rs.map((r) => r.length)));
    const tot = widths.reduce((a, b) => a + b, 0);
    const maxL = Math.max(...level);
    const dy = Math.min(70, (H - 50) / Math.max(1, maxL));
    const out: Pt[] = Array(n).fill([0, 0]);
    let x0 = 20;
    rows.forEach((rs, c) => {
      const slab = ((W - 40) * widths[c]) / tot;
      rs.forEach((row, l) =>
        row.forEach((v, i) => {
          out[v] = [r2(x0 + (slab * (i + 0.5)) / row.length), r2(28 + l * dy)];
        }),
      );
      x0 += slab;
    });
    return out;
  }, [g, root, n]);
  const P: Pt[] = pos.map((p, i) => [r2(p[0] + (layerPos[i][0] - p[0]) * mix), r2(p[1] + (layerPos[i][1] - p[1]) * mix)]);
  const fullLevel = useMemo(() => bfsLevelsAll(g, root).level, [g, root]);

  const load = (k: PKey) => {
    setPkey(k);
    setPos(PRESETS[k].pos);
    setEdges(PRESETS[k].edges);
    setRoot(k === 'casi' ? 3 : 0);
    setPending(null);
    stepper.reset();
  };

  const clickNode = (v: number) => {
    if (pending === null) {
      setPending(v);
      return;
    }
    if (pending === v) {
      setPending(null);
      return;
    }
    const a = pending;
    setEdges((es) => {
      const i = es.findIndex(([x, y]) => key(x, y) === key(a, v));
      return i >= 0 ? es.filter((_, j) => j !== i) : [...es, [a, v]];
    });
    setPkey('custom');
    setPending(null);
    stepper.setPlaying(false);
    stepper.setStep(10_000); // al final: el veredicto del grafo nuevo
  };

  const cycleSet = new Set(s.cycleEdges);
  const pathSet = new Set<string>();
  for (const path of [s.pathA, s.pathB]) for (let i = 0; i + 1 < path.length; i++) pathSet.add(key(path[i], path[i + 1]));
  const cycleNodes = new Set(s.cycle);

  // verificación independiente del certificado final
  const verify = (() => {
    if (last.phase === 'cycle') {
      const cyc = last.cycle;
      const present = cyc.every((v, i) => edges.some(([x, y]) => key(x, y) === key(v, cyc[(i + 1) % cyc.length])));
      const distinct = new Set(cyc).size === cyc.length;
      return { kind: 'cycle' as const, ok: present && distinct && cyc.length % 2 === 1, present, distinct, len: cyc.length, cyc };
    }
    const bad = edges.filter(([x, y]) => last.color[x] === last.color[y]).length;
    return { kind: 'col' as const, ok: bad === 0, bad, A: [...Array(n).keys()].filter((v) => last.color[v] === 0), B: [...Array(n).keys()].filter((v) => last.color[v] === 1) };
  })();
  const atEnd = stepper.step >= snaps.length - 1;
  const colored = s.color.filter((c) => c >= 0).length;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        load('casi');
        setLayered(false);
      }}
      hint={en ? 'Play the coloring step by step. Select two vertices to add or remove an edge and see how the certificate changes.' : 'Reproduce la coloración paso a paso. Pulsa dos vértices para poner o quitar una arista y ver cómo cambia el certificado.'}
      controls={
        <>
          <Select
            label={en ? 'Graph' : 'Grafo'}
            value={pkey}
            options={[...(Object.keys(PRESETS) as PKey[]).map((k) => ({ value: k, label: en ? ({ casi: 'Ladder with a shortcut', rejilla: '3 × 4 grid', cubo: 'Hypercube Q3', petersen: 'Petersen', dos: 'Two components' } as const)[k] : PRESETS[k].label })), ...(pkey === 'custom' ? [{ value: 'custom' as const, label: en ? 'Modified by you' : 'Modificado por ti' }] : [])]}
            onChange={(k) => {
              if (k !== 'custom') load(k);
            }}
          />
          <Select
            label={en ? 'BFS root' : 'Raíz del BFS'}
            value={String(root)}
            options={pos.map((_, v) => ({ value: String(v), label: `${en ? 'vertex' : 'vértice'} ${vname(v)}` }))}
            onChange={(v) => {
              setRoot(Number(v));
              stepper.reset();
            }}
          />
          <Toggle label={en ? 'Arrange by BFS levels' : 'Disponer por capas BFS'} checked={layered} onChange={setLayered} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Colored vertices' : 'Vértices coloreados'} value={`${colored} / ${n}`} />
          <Readout label={en ? 'Edges checked' : 'Aristas comprobadas'} value={`${s.checked.size} / ${edges.length}`} />
          {s.cycle.length > 0 && <Readout label={en ? 'Cycle length' : 'Longitud del ciclo'} value={`${s.cycle.length} (${en ? 'odd' : 'impar'})`} emphasis />}
          {atEnd && verify.kind === 'cycle' && (
            <Callout tone="warn">
              <RichText
                text={en ? `**Not bipartite.** Certificate: cycle ${verify.cyc.map(vname).join('-')}-${vname(verify.cyc[0])}. Check: ${verify.present ? 'its edges exist' : 'an edge is missing'}, ${verify.distinct ? 'distinct vertices' : 'repeated vertices'}, odd length ${verify.len} ${verify.ok ? '✓' : '✗'}.` : `**No bipartito.** Certificado: el ciclo ${verify.cyc.map(vname).join('-')}-${vname(verify.cyc[0])}. Comprobación: ${verify.present ? 'sus aristas existen' : 'falta una arista'}, ${verify.distinct ? 'vértices distintos' : 'repite vértices'}, longitud ${verify.len} impar ${verify.ok ? '✓' : '✗'}.`}
              />
            </Callout>
          )}
          {atEnd && verify.kind === 'col' && (
            <Callout tone="good">
              <RichText text={en ? `**Bipartite.** Certificate: A = {${verify.A.map(vname).join(', ')}}, B = {${verify.B.map(vname).join(', ')}}. Check: all ${edges.length} edges join A to B ${verify.ok ? '✓' : '✗'}.` : `**Bipartito.** Certificado: A = {${verify.A.map(vname).join(', ')}}, B = {${verify.B.map(vname).join(', ')}}. Comprobación: las ${edges.length} aristas unen A con B ${verify.ok ? '✓' : '✗'}.`} />
            </Callout>
          )}
          {pending !== null && (
            <Callout tone="info">
              <RichText text={en ? `Vertex ${vname(pending)} selected: select another to add or remove the edge.` : `Vértice ${vname(pending)} elegido: pulsa otro para poner o quitar la arista.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <div style={{ marginBottom: '0.5rem' }}>
          <Player locale={locale} stepper={stepper} label={(k) => `${en ? 'step' : 'paso'} ${k + 1} / ${snaps.length}`} />
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8 }} role="img" aria-label={en ? 'Graph colored by BFS levels' : 'Grafo coloreado por capas BFS'}>
          {/* capas: bandas horizontales cuando se dispone por capas */}
          {mix > 0.02 &&
            Array.from({ length: Math.max(...fullLevel) + 1 }, (_, l) => {
              const ys = P.filter((_, v) => fullLevel[v] === l).map((p) => p[1]);
              if (!ys.length) return null;
              const y = ys.reduce((a, b) => a + b, 0) / ys.length;
              return (
                <g key={`L${l}`} opacity={mix}>
                  <line x1={4} x2={W - 4} y1={r2(y)} y2={r2(y)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={6} y={r2(y - 5)} style={{ font: `600 ${r2(10 * fs)}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                    {`capa ${l}`}
                  </text>
                </g>
              );
            })}
          {edges.map(([u, v], id) => {
            const sameLayer = fullLevel[u] === fullLevel[v];
            const geo = edgeGeom(P[u], P[v], R, R, sameLayer ? r2(28 * mix) : 0);
            const inCycle = cycleSet.has(id);
            const conflict = s.conflict === id;
            const tree = s.parent[u] === v || s.parent[v] === u;
            const checked = s.checked.has(id);
            const onPath = pathSet.has(key(u, v));
            const active = s.active === id;
            let stroke = 'var(--ink-3)';
            let width = 1.4;
            let dash: string | undefined = '2 4';
            if (checked) {
              dash = undefined;
              width = tree ? 2.8 : 1.6;
              stroke = tree ? 'var(--ink-2)' : 'var(--ink-3)';
            }
            if (onPath) {
              stroke = 'var(--viz-5)';
              width = 4;
              dash = undefined;
            }
            if (inCycle || conflict) {
              stroke = 'var(--viz-8)';
              width = 4.5;
              dash = undefined;
            }
            if (active && !conflict) width += 1.5;
            return (
              <g key={id}>
                {inCycle && <path d={geo.d} fill="none" stroke="var(--viz-8)" strokeWidth={13} opacity={0.18} strokeLinecap="round" />}
                <path d={geo.d} fill="none" stroke={stroke} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" />
              </g>
            );
          })}
          {P.map((p, v) => {
            const c = s.color[v];
            return (
              <g
                key={v}
                onClick={() => clickNode(v)}
                style={{ cursor: 'pointer' }}
                tabIndex={0}
                role="button"
                aria-label={`${en ? 'vertex' : 'vértice'} ${vname(v)}${c >= 0 ? `, color ${c ? 'B' : 'A'}` : ''}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    clickNode(v);
                  }
                }}
              >
                {(cycleNodes.has(v) || pending === v) && <circle cx={p[0]} cy={p[1]} r={R + 5} fill="none" stroke={pending === v ? 'var(--accent)' : 'var(--viz-8)'} strokeWidth={2.5} />}
                {s.current === v && <circle cx={p[0]} cy={p[1]} r={R + 5} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="3 3" />}
                <circle cx={p[0]} cy={p[1]} r={R} fill={c >= 0 ? COL[c] : 'var(--viz-surface)'} stroke={c >= 0 ? COL[c] : 'var(--ink-3)'} strokeWidth={2} />
                <text x={p[0]} y={r2(p[1] + 4.5 * fs)} textAnchor="middle" style={{ font: `700 ${r2(13 * fs)}px var(--font-sans)`, fill: c >= 0 ? 'var(--bg)' : 'var(--ink)', pointerEvents: 'none' }}>
                  {vname(v)}
                </text>
                {v === root && (
                  <text x={p[0]} y={r2(p[1] - R - 6)} textAnchor="middle" style={{ font: `600 ${r2(10 * fs)}px var(--font-sans)`, fill: 'var(--ink-2)', pointerEvents: 'none' }}>
                    {en ? 'root' : 'raíz'}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div style={{ minHeight: 42, margin: '0.4rem 0 0.3rem', font: '0.86rem var(--font-sans)', color: 'var(--ink)' }}>
          <RichText text={noteText(s.note)} />
        </div>
        <Legend
          items={[
            { label: 'color A', color: COL[0], kind: 'dot' },
            { label: 'color B', color: COL[1], kind: 'dot' },
            { label: en ? 'BFS tree edge' : 'arista del árbol BFS', color: 'var(--ink-2)', kind: 'line' },
            { label: en ? 'paths to the common ancestor' : 'ramas hasta el antecesor común', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'conflicting edge and odd cycle' : 'arista en conflicto y ciclo impar', color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
