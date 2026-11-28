import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Select, Readout, Callout, Player, RichText, useStepper, useWidth, useNarrow, r2, VIZ, fmtCount } from '@/widgets/kit';
import { blocksTask, bestFirst, hBlind, hMax, hAdd, hFF, stateOf, apply, towersOf, type HFun, type SearchResult } from './lib';

/*
  Interactivo 1 de m10-l20: planificador del mundo de bloques.
  Pregunta: ¿cuánto trabajo ahorra una heurística derivada automáticamente del dominio, y a qué precio?
  El lector coloca los bloques del estado inicial y del objetivo (arrastrando el bloque de arriba de una torre, o
  tocándolo y tocando después el destino). El planificador (lib.ts: la misma semántica STRIPS y las mismas
  heurísticas que las celdas) resuelve con A* o con búsqueda voraz y las cuatro heurísticas a la vez; la tabla compara
  nodos expandidos, longitud del plan y tiempo, el reproductor anima el plan y debajo se dibuja el grafo de búsqueda
  (nodos expandidos por profundidad, con el camino del plan resaltado).
*/

type Towers = string[][];
type HKey = 'blind' | 'max' | 'add' | 'ff';
type Alg = 'astar' | 'gbfs';
const HEUR: { key: HKey; label: string; f: HFun }[] = [
  { key: 'blind', label: 'ciega', f: hBlind },
  { key: 'max', label: '$h_{\\max}$', f: hMax },
  { key: 'add', label: '$h_{\\text{add}}$', f: hAdd },
  { key: 'ff', label: '$h_{\\text{FF}}$', f: hFF },
];

type PresetKey = 'sussman' | 'invert4' | 'merge6' | 'shuffle5';
const PRESETS: Record<PresetKey, { label: string; n: number; init: Towers; goal: Towers }> = {
  sussman: { label: 'Anomalía de Sussman (3)', n: 3, init: [['A', 'C'], ['B']], goal: [['C', 'B', 'A']] },
  invert4: { label: 'Invertir una torre (4)', n: 4, init: [['A', 'B', 'C', 'D']], goal: [['D', 'C', 'B', 'A']] },
  shuffle5: { label: 'Reordenar (5)', n: 5, init: [['B', 'E'], ['D', 'A', 'C']], goal: [['A', 'B', 'C'], ['E', 'D']] },
  merge6: { label: 'Dos torres en una (6)', n: 6, init: [['A', 'B', 'C'], ['D', 'E', 'F']], goal: [['F', 'E', 'D', 'C', 'B', 'A']] },
};
const LIMIT = 20000;
const BLOCK_COLORS = [VIZ(1), VIZ(2), VIZ(3), VIZ(7), VIZ(5), VIZ(4)];

const clone = (t: Towers) => t.map((x) => [...x]);

/* ---------- editor de torres ---------- */

function TowerEditor({ title, towers, n, width, onChange, held, locale = 'es' }: { title: string; towers: Towers; n: number; width: number; onChange?: (t: Towers) => void; held?: string | null; locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const slots = n + 1; // como mucho n torres y un hueco libre en la mesa
  const pad = 8;
  const bs = Math.max(20, Math.min(34, Math.floor((width - 2 * pad) / slots) - 6));
  const slotW = (width - 2 * pad) / slots;
  const top = 22 + (held !== undefined ? bs + 6 : 0);
  const H = top + n * bs + 18;
  const tableY = H - 14;
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ b: string; x: number; y: number; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const editable = !!onChange;

  const pos = (ti: number, k: number) => ({ x: pad + ti * slotW + (slotW - bs) / 2, y: tableY - (k + 1) * bs });
  const local = (e: React.PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * width, y: ((e.clientY - r.top) / r.height) * H };
  };
  const moveBlock = (b: string, slot: number) => {
    const src = towers.findIndex((t) => t[t.length - 1] === b);
    if (src < 0 || slot === src) return;
    const next = clone(towers);
    next[src].pop();
    if (slot < towers.length) next[slot].push(b);
    else next.push([b]);
    onChange!(next.filter((t) => t.length));
  };
  const slotAt = (x: number) => Math.max(0, Math.min(Math.min(towers.length, slots - 1), Math.floor((x - pad) / slotW)));

  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>{title}</div>
      <svg
        ref={svgRef}
        width={width}
        height={H}
        viewBox={`0 0 ${width} ${H}`}
        style={{ display: 'block', touchAction: editable ? 'none' : undefined, userSelect: 'none' }}
        role="img"
        aria-label={`${title}: ${towers.map((t) => [...t].reverse().join(en ? ' on ' : ' sobre ')).join('; ')}`}
        onPointerMove={(e) => {
          if (!drag) return;
          const p = local(e);
          setDrag({ ...drag, x: p.x, y: p.y, moved: drag.moved || Math.abs(p.x - drag.x) + Math.abs(p.y - drag.y) > 4 });
        }}
        onPointerUp={(e) => {
          if (!editable) return;
          const p = local(e);
          if (drag) {
            if (drag.moved) {
              moveBlock(drag.b, slotAt(p.x));
              setSel(null);
            } else setSel(sel === drag.b ? null : drag.b);
            setDrag(null);
            return;
          }
          if (sel) {
            moveBlock(sel, slotAt(p.x));
            setSel(null);
          }
        }}
        onPointerLeave={() => setDrag(null)}
      >
        <line x1={pad} x2={width - pad} y1={r2(tableY)} y2={r2(tableY)} stroke="var(--ink-3)" strokeWidth={2} />
        {editable && towers.length < slots && (
          <rect x={r2(pad + towers.length * slotW + (slotW - bs) / 2)} y={r2(tableY - bs)} width={bs} height={bs} rx={4} fill="none" stroke="var(--viz-grid)" strokeDasharray="3 3" />
        )}
        {towers.map((t, ti) =>
          t.map((b, k) => {
            const isTop = k === t.length - 1;
            const { x, y } = pos(ti, k);
            const dragging = drag?.b === b && drag.moved;
            const bx = dragging ? drag!.x - bs / 2 : x;
            const by = dragging ? drag!.y - bs / 2 : y;
            const ci = b.charCodeAt(0) - 65;
            return (
              <g
                key={b}
                style={{ cursor: editable && isTop ? 'grab' : 'default' }}
                onPointerDown={(e) => {
                  if (!editable || !isTop) return;
                  (e.target as Element).releasePointerCapture?.(e.pointerId);
                  const p = local(e);
                  setDrag({ b, x: p.x, y: p.y, moved: false });
                }}
              >
                <rect x={r2(bx + 1)} y={r2(by + 1)} width={bs - 2} height={bs - 2} rx={4} fill={BLOCK_COLORS[ci % 6]} fillOpacity={0.22} stroke={sel === b ? 'var(--accent)' : BLOCK_COLORS[ci % 6]} strokeWidth={sel === b ? 3 : 1.6} />
                <text x={r2(bx + bs / 2)} y={r2(by + bs / 2 + 4.5)} textAnchor="middle" style={{ font: `700 ${bs > 26 ? 13 : 11}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {b}
                </text>
              </g>
            );
          }),
        )}
        {held !== undefined && (
          <g>
            <text x={pad} y={14} style={{ font: '10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
              {en ? 'arm' : 'brazo'}
            </text>
            <line x1={r2(width / 2)} x2={r2(width / 2)} y1={4} y2={22} stroke="var(--ink-3)" strokeWidth={2} />
            {held && (
              <g>
                <rect x={r2(width / 2 - bs / 2 + 1)} y={23} width={bs - 2} height={bs - 2} rx={4} fill={BLOCK_COLORS[(held.charCodeAt(0) - 65) % 6]} fillOpacity={0.22} stroke={BLOCK_COLORS[(held.charCodeAt(0) - 65) % 6]} strokeWidth={1.6} />
                <text x={r2(width / 2)} y={r2(23 + bs / 2 + 3.5)} textAnchor="middle" style={{ font: `700 ${bs > 26 ? 13 : 11}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {held}
                </text>
              </g>
            )}
          </g>
        )}
        {editable && sel && (
          <text x={r2(width - pad)} y={12} textAnchor="end" style={{ font: '10.5px var(--font-sans)', fill: 'var(--accent)' }}>
            {en ? `select the destination for ${sel}` : `toca el destino de ${sel}`}
          </text>
        )}
      </svg>
      {editable && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }} aria-label={en ? 'Move a top block' : 'Mover un bloque superior'}>
        {towers.map((t) => { const b = t[t.length - 1]; return <button key={b} type="button" aria-pressed={sel === b} onClick={() => setSel(sel === b ? null : b)}>{en ? `Select ${b}` : `Elegir ${b}`}</button>; })}
        {sel && [...towers.map((t, i) => ({ i, name: t[t.length - 1] })), { i: towers.length, name: en ? 'table' : 'mesa' }].map(({ i, name }) => <button key={i} type="button" onClick={() => { moveBlock(sel, i); setSel(null); }}>{en ? `Move to ${name}` : `Mover a ${name}`}</button>)}
      </div>}
    </div>
  );
}

/* ---------- grafo de búsqueda ---------- */

function SearchGraph({ res, width, narrow, locale = 'es' }: { res: SearchResult; width: number; narrow: boolean; locale?: 'es' | 'en' }) {
  const MAXN = 1500;
  const nodes = res.nodes.slice(0, MAXN);
  const maxDepth = Math.max(1, ...nodes.map((n) => n.depth));
  const byDepth: number[][] = Array.from({ length: maxDepth + 1 }, () => []);
  nodes.forEach((n, i) => byDepth[n.depth].push(i));
  const widest = Math.max(...byDepth.map((c) => c.length));
  const H = narrow ? 170 : 210;
  const padL = 26, padR = 10, padT = 10, padB = 22;
  const x = (d: number) => padL + (d / maxDepth) * (width - padL - padR);
  const yOf = new Map<number, number>();
  byDepth.forEach((col) => col.forEach((i, j) => yOf.set(i, padT + ((j + 0.5) / Math.max(widest, 1)) * (H - padT - padB))));
  const onPath = new Set(res.path);
  const pts = nodes.map((n, i) => [r2(x(n.depth)), r2(yOf.get(i)!)] as const);
  let edges = '';
  nodes.forEach((n, i) => {
    if (n.parent >= 0 && n.parent < nodes.length && !onPath.has(i)) edges += `M${pts[n.parent][0]} ${pts[n.parent][1]}L${pts[i][0]} ${pts[i][1]}`;
  });
  let pathD = '';
  res.path.forEach((i, k) => {
    if (i < nodes.length) pathD += `${k ? 'L' : 'M'}${pts[i][0]} ${pts[i][1]}`;
  });
  const rr = nodes.length > 600 ? 1.4 : nodes.length > 150 ? 2.1 : 3;
  return (
    <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block' }} role="img" aria-label={locale === 'en' ? `Search graph: ${res.expanded} expanded nodes` : `Grafo de búsqueda: ${res.expanded} nodos expandidos`}>
      <path d={edges} stroke="var(--viz-grid)" strokeWidth={0.8} fill="none" />
      {nodes.map((n, i) => (onPath.has(i) ? null : <circle key={i} cx={pts[i][0]} cy={pts[i][1]} r={rr} fill="var(--ink-3)" fillOpacity={0.55} />))}
      <path d={pathD} stroke="var(--accent)" strokeWidth={2.5} fill="none" />
      {res.path.map((i) => (i < nodes.length ? <circle key={`p${i}`} cx={pts[i][0]} cy={pts[i][1]} r={3.6} fill="var(--accent)" /> : null))}
      {Array.from({ length: maxDepth + 1 }, (_, d) => d)
        .filter((d) => maxDepth <= 12 || d % 2 === 0)
        .map((d) => (
          <text key={d} x={r2(x(d))} y={H - 6} textAnchor="middle" style={{ font: '10px var(--font-sans)', fill: 'var(--viz-text)' }}>
            {d}
          </text>
        ))}
      <text x={2} y={H - 6} style={{ font: '10px var(--font-sans)', fill: 'var(--viz-text)' }}>
        g
      </text>
    </svg>
  );
}

/* ---------- interactivo ---------- */

export default function BlocksWorldPlanner({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetsEn: Record<PresetKey, string> = { sussman: 'Sussman anomaly (3)', invert4: 'Invert a tower (4)', shuffle5: 'Reorder (5)', merge6: 'Two towers into one (6)' };
  const [preset, setPreset] = useState<PresetKey>('merge6');
  const [n, setN] = useState(PRESETS.merge6.n);
  const [init, setInit] = useState<Towers>(PRESETS.merge6.init);
  const [goal, setGoal] = useState<Towers>(PRESETS.merge6.goal);
  const [heur, setHeur] = useState<HKey>('blind');
  const [alg, setAlg] = useState<Alg>('astar');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const task = useMemo(() => blocksTask(n, init, goal), [n, init, goal]);
  const results = useMemo(() => {
    const out: Record<string, { res: SearchResult; ms: number }> = {};
    for (const h of HEUR) {
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      const res = bestFirst(task, h.f, alg === 'astar' ? 1 : 0, LIMIT);
      out[h.key] = { res, ms: typeof performance !== 'undefined' ? performance.now() - t0 : 0 };
    }
    return out;
  }, [task, alg]);
  const optimal = useMemo(() => (alg === 'astar' ? results.blind.res : bestFirst(task, hBlind, 1, LIMIT)).plan?.length ?? null, [results, task, alg]);
  const cur = results[heur].res;
  const plan = cur.plan ?? [];
  const stepper = useStepper(plan.length + 1, { interval: 800 });
  const k = Math.min(stepper.step, plan.length);
  const execState = useMemo(() => {
    let s = stateOf(task, task.init);
    for (let i = 0; i < k; i++) s = apply(task.actions[plan[i]], s);
    return towersOf(task, s);
  }, [task, plan, k]);

  const loadPreset = (p: PresetKey) => {
    setPreset(p);
    setN(PRESETS[p].n);
    setInit(clone(PRESETS[p].init));
    setGoal(clone(PRESETS[p].goal));
    stepper.reset();
  };

  const colW = narrow ? width : Math.floor((width - 16) / 2);
  const best = Math.min(...HEUR.map((h) => results[h.key].res.expanded));
  const subopt = cur.plan && optimal !== null && cur.plan.length > optimal;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        loadPreset('merge6');
        setHeur('blind');
        setAlg('astar');
      }}
      hint={en ? 'Drag a top block to another tower or an empty table slot (or select it and then the destination). Change the heuristic and algorithm and compare.' : 'Arrastra el bloque de arriba de una torre a otra torre o al hueco de la mesa (o tócalo y toca el destino). Cambia la heurística y el algoritmo y compara.'}
      controls={
        <>
          <Select label={en ? 'Problem' : 'Problema'} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((p) => ({ value: p, label: en ? presetsEn[p] : PRESETS[p].label }))} onChange={loadPreset} />
          <Segmented label={en ? 'Heuristic' : 'Heurística'} value={heur} options={HEUR.map((h) => ({ value: h.key, label: en && h.key === 'blind' ? 'blind' : h.label }))} onChange={(v) => { setHeur(v); stepper.reset(); }} />
          <Segmented label={en ? 'Search' : 'Búsqueda'} value={alg} options={[{ value: 'astar', label: 'A*' }, { value: 'gbfs', label: en ? 'greedy' : 'voraz' }]} onChange={(v) => { setAlg(v); stepper.reset(); }} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Expanded nodes' : 'Nodos expandidos'} value={fmtCount(cur.expanded)} emphasis />
          <Readout label={en ? 'Generated states' : 'Estados generados'} value={fmtCount(cur.generated)} />
          <Readout label={en ? 'Plan length' : 'Longitud del plan'} value={cur.plan ? String(cur.plan.length) : cur.limitHit ? (en ? `no plan in ${fmtCount(LIMIT)} expansions` : `sin plan en ${fmtCount(LIMIT)} expansiones`) : (en ? 'no plan exists' : 'no hay plan')} />
          <Readout label={en ? 'Optimal length' : 'Longitud óptima'} value={optimal === null ? '?' : String(optimal)} />
          {subopt && (
            <Callout tone="warn">
              {en ? `The plan has ${cur.plan!.length - optimal!} extra steps: ${alg === 'astar' ? 'A* guarantees optimality only with an admissible heuristic, and this one is not.' : 'greedy search ignores accumulated cost.'}` : `El plan tiene ${cur.plan!.length - optimal!} pasos de más: ${alg === 'astar' ? 'A* solo garantiza el óptimo con una heurística admisible, y esta no lo es.' : 'la búsqueda voraz no mira el coste acumulado.'}`}
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem 1rem' }}>
          <TowerEditor locale={locale} title={en ? 'Initial state' : 'Estado inicial'} towers={init} n={n} width={colW} onChange={(t) => { setInit(t); stepper.reset(); }} />
          <TowerEditor locale={locale} title={en ? 'Goal' : 'Objetivo'} towers={goal} n={n} width={colW} onChange={(t) => { setGoal(t); stepper.reset(); }} />
        </div>
        <div style={{ marginTop: '0.6rem', display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem 1rem', alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            <TowerEditor locale={locale} title={en ? `Plan execution: step ${k} of ${plan.length}` : `Ejecución del plan: paso ${k} de ${plan.length}`} towers={execState.towers} held={execState.holding} n={n} width={colW} />
            <div style={{ font: '0.8rem var(--font-mono)', color: 'var(--ink-2)', minHeight: '1.2rem', margin: '0.15rem 0 0.25rem 0.2rem' }}>
              {k > 0 ? `${k}. ${task.actions[plan[k - 1]].name}` : plan.length ? (en ? 'initial state' : 'estado inicial') : (en ? '(no plan)' : '(sin plan)')}
            </div>
            <Player locale={locale} stepper={stepper} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.2rem' }}>{alg === 'astar' ? 'A*' : (en ? 'Greedy' : 'Voraz')} {en ? 'with each heuristic' : 'con cada heurística'}</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', font: '0.8rem var(--font-sans)', color: 'var(--ink)' }}>
              <thead>
                <tr style={{ color: 'var(--ink-3)', textAlign: 'right' }}>
                  <th style={{ textAlign: 'left', fontWeight: 600, padding: '0.2rem' }}>h</th>
                  <th style={{ fontWeight: 600, padding: '0.2rem' }}>{en ? 'expanded' : 'expandidos'}</th>
                  <th style={{ fontWeight: 600, padding: '0.2rem' }}>plan</th>
                  <th style={{ fontWeight: 600, padding: '0.2rem' }}>ms</th>
                </tr>
              </thead>
              <tbody>
                {HEUR.map((h) => {
                  const r = results[h.key];
                  const active = h.key === heur;
                  const long = r.res.plan && optimal !== null && r.res.plan.length > optimal;
                  return (
                    <tr key={h.key} onClick={() => { setHeur(h.key); stepper.reset(); }} style={{ cursor: 'pointer', background: active ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : undefined, textAlign: 'right' }}>
                      <td style={{ textAlign: 'left', padding: '0.25rem 0.2rem', fontWeight: active ? 700 : 400 }}><RichText text={en && h.key === 'blind' ? 'blind' : h.label} /></td>
                      <td style={{ padding: '0.25rem 0.2rem', fontVariantNumeric: 'tabular-nums', fontWeight: r.res.expanded === best ? 700 : 400 }}>{r.res.limitHit ? `>${fmtCount(LIMIT)}` : fmtCount(r.res.expanded)}</td>
                      <td style={{ padding: '0.25rem 0.2rem', fontVariantNumeric: 'tabular-nums', color: long ? VIZ(8) : undefined }}>{r.res.plan ? r.res.plan.length : '-'}</td>
                      <td style={{ padding: '0.25rem 0.2rem', fontVariantNumeric: 'tabular-nums', color: 'var(--ink-3)' }}>{mounted ? (r.ms < 1 ? '<1' : Math.round(r.ms)) : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div style={{ font: '0.72rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.25rem' }}>{en ? 'Plan in red: longer than optimal. Milliseconds depend on your browser; node counts do not.' : 'Plan en rojo: más largo que el óptimo. Los milisegundos dependen de tu navegador; los nodos, no.'}</div>
          </div>
        </div>
        <div style={{ marginTop: '0.6rem' }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>
            {en ? `Search graph: expanded nodes by depth g${cur.nodes.length > 1500 ? ' (first 1500 drawn)' : ''}; the plan path is colored` : `Grafo de búsqueda: nodos expandidos por profundidad g${cur.nodes.length > 1500 ? ' (se dibujan los 1500 primeros)' : ''}; en color, el camino del plan`}
          </div>
          <SearchGraph locale={locale} res={cur} width={width} narrow={narrow} />
        </div>
      </div>
    </Widget>
  );
}
