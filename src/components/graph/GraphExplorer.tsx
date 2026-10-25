import { useEffect, useMemo, useState } from 'react';
import { Search, Route, Network, Check, Clock, X, ArrowRight } from 'lucide-react';
import { DagView } from './DagView';
import { useHydrated, useProgress } from '@/lib/progress/store';
import { prerequisiteClosure, studyOrder, type GraphData } from '@/lib/graph-types';
import styles from './graph.module.css';

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

type Target = { kind: 'module' | 'lesson' | 'concept'; id: string; label: string; sub: string; lessons: string[] };

function useGraph() {
  const [data, setData] = useState<GraphData | null>(null);
  useEffect(() => {
    fetch('/graph.json')
      .then((r) => r.json())
      .then(setData);
  }, []);
  return data;
}

function formatHours(min: number) {
  if (min < 60) return `${min} min`;
  return `${Math.round((min / 60) * 10) / 10} h`;
}

/** Explorador del grafo de conocimiento: mapa de módulos y planificador de rutas ("qué me falta para llegar a X"). */
export default function GraphExplorer() {
  const data = useGraph();
  const hydrated = useHydrated();
  const progress = useProgress((s) => s.lessons);
  const [tab, setTab] = useState<'mapa' | 'ruta'>('mapa');
  const [target, setTarget] = useState<Target | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hideDone, setHideDone] = useState(true);

  // permite enlazar directamente a una ruta: /grafo/#ruta=m18-l05
  useEffect(() => {
    if (!data) return;
    const h = new URLSearchParams(location.hash.slice(1)).get('ruta');
    if (!h) return;
    const t = buildTargets(data).find((x) => x.id === h);
    if (t) {
      setTarget(t);
      setTab('ruta');
    }
  }, [data]);

  if (!data) return <div className={styles.loading}>Cargando el grafo…</div>;

  const status = (lessonId: string) => (!hydrated ? 'none' : progress[lessonId]?.completedAt ? 'done' : progress[lessonId]?.visitedAt ? 'started' : 'none');

  return (
    <div className={styles.explorer}>
      <div className={styles.tabs} role="tablist">
        <button role="tab" aria-selected={tab === 'mapa'} data-active={tab === 'mapa' || undefined} onClick={() => setTab('mapa')}>
          <Network size={15} aria-hidden="true" /> Mapa de módulos
        </button>
        <button role="tab" aria-selected={tab === 'ruta'} data-active={tab === 'ruta' || undefined} onClick={() => setTab('ruta')}>
          <Route size={15} aria-hidden="true" /> Ruta hacia un objetivo
        </button>
      </div>
      {tab === 'mapa' ? (
        <ModuleMap
          data={data}
          status={status}
          selected={selected}
          onSelect={setSelected}
          onRoute={(t) => {
            setTarget(t);
            setTab('ruta');
          }}
        />
      ) : (
        <RoutePlanner data={data} target={target} setTarget={setTarget} status={status} hideDone={hideDone} setHideDone={setHideDone} />
      )}
    </div>
  );
}

/** Quita las aristas implicadas por caminos más largos (A→C si ya hay A→B→C): el mapa se lee mucho mejor. */
function transitiveReduction(edges: { from: string; to: string; weight: number }[]) {
  const adj = new Map<string, Set<string>>();
  for (const e of edges) (adj.get(e.from) ?? adj.set(e.from, new Set()).get(e.from)!).add(e.to);
  const reachableWithout = (from: string, to: string) => {
    const seen = new Set<string>();
    const stack = [...(adj.get(from) ?? [])].filter((n) => n !== to);
    while (stack.length) {
      const n = stack.pop()!;
      if (n === to) return true;
      if (seen.has(n) || n === from) continue;
      seen.add(n);
      for (const m of adj.get(n) ?? []) stack.push(m);
    }
    return false;
  };
  return edges.filter((e) => !reachableWithout(e.from, e.to));
}

function buildTargets(data: GraphData): Target[] {
  const lessonById = new Map(data.lessons.map((l) => [l.id, l]));
  const modById = new Map(data.modules.map((m) => [m.id, m]));
  return [
    ...data.modules.map((m) => ({ kind: 'module' as const, id: m.id, label: m.title, sub: `Módulo ${m.code}`, lessons: m.lessons })),
    ...data.lessons.map((l) => ({ kind: 'lesson' as const, id: l.id, label: l.title, sub: `${modById.get(l.module)?.code}.${l.order} · ${modById.get(l.module)?.title}`, lessons: [l.id] })),
    ...data.concepts.map((c) => {
      const l = lessonById.get(c.lesson);
      return { kind: 'concept' as const, id: c.id, label: c.name, sub: `Concepto · ${l ? `${modById.get(l.module)?.code}.${l.order} ${l.title}` : ''}`, lessons: [c.lesson] };
    }),
  ];
}

/* ------------------------------------------------------------------ */

function ModuleMap({
  data,
  status,
  selected,
  onSelect,
  onRoute,
}: {
  data: GraphData;
  status: (id: string) => string;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onRoute: (t: Target) => void;
}) {
  const nodes = data.modules.map((m) => ({ id: m.id, width: 220, height: 66 }));
  const edges = useMemo(() => {
    const all = data.modules.flatMap((m) => {
      const real = Object.entries(m.deps);
      if (real.length) return real.map(([from, w]) => ({ from, to: m.id, weight: w }));
      return m.declared.map((from) => ({ from, to: m.id, weight: 1 }));
    });
    return transitiveReduction(all);
  }, [data]);
  const modById = new Map(data.modules.map((m) => [m.id, m]));
  const sel = selected ? modById.get(selected) : null;
  return (
    <div className={styles.mapLayout}>
      <DagView
        nodes={nodes}
        edges={edges}
        selected={selected}
        onSelect={(id) => onSelect(id === selected ? null : id)}
        direction="DOWN"
        height={760}
        renderNode={(id, st) => {
          const m = modById.get(id)!;
          const done = m.lessons.filter((l) => status(l) === 'done').length;
          const frac = m.lessons.length ? done / m.lessons.length : 0;
          return (
            <div className={styles.node} data-dim={st.dim || undefined} data-selected={st.selected || undefined} style={{ '--block': `var(--block-${m.block})` } as React.CSSProperties}>
              <span className={styles.nodeCode}>{m.code}</span>
              <span className={styles.nodeTitle}>{m.title}</span>
              <span className={styles.nodeBar}>
                <span style={{ width: `${frac * 100}%` }} />
              </span>
            </div>
          );
        }}
      />
      <aside className={styles.side}>
        {sel ? (
          <>
            <span className="eyebrow">Módulo {sel.code}</span>
            <h3>{sel.title}</h3>
            <p className={styles.muted}>
              {sel.lessons.length} lecciones · {sel.lessons.filter((l) => status(l) === 'done').length} completadas
            </p>
            <div className={styles.sideActions}>
              <a className="btn btn-primary" href={sel.url}>
                Abrir módulo <ArrowRight size={15} aria-hidden="true" />
              </a>
              <button className="btn" type="button" onClick={() => onRoute({ kind: 'module', id: sel.id, label: sel.title, sub: `Módulo ${sel.code}`, lessons: sel.lessons })}>
                <Route size={15} aria-hidden="true" /> Ruta hasta aquí
              </button>
            </div>
            <h4>Depende de</h4>
            <ul className={styles.depList}>
              {Object.entries(sel.deps)
                .sort((a, b) => b[1] - a[1])
                .map(([id, w]) => (
                  <li key={id}>
                    <span className={styles.mono}>{modById.get(id)?.code}</span> {modById.get(id)?.title} <span className={styles.muted}>· {w}</span>
                  </li>
                ))}
              {Object.keys(sel.deps).length === 0 && sel.declared.map((id) => <li key={id}><span className={styles.mono}>{modById.get(id)?.code}</span> {modById.get(id)?.title}</li>)}
            </ul>
          </>
        ) : (
          <>
            <h3>Cómo leer el mapa</h3>
            <p className={styles.muted}>
              Cada flecha va de un módulo a otro que usa sus conceptos; el grosor indica cuántos. Pasa el ratón sobre un módulo para ver de qué depende y qué se
              apoya en él. La barra inferior de cada módulo es tu progreso.
            </p>
            <p className={styles.muted}>Pulsa un módulo para ver detalles o planificar la ruta hasta él.</p>
          </>
        )}
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function RoutePlanner({
  data,
  target,
  setTarget,
  status,
  hideDone,
  setHideDone,
}: {
  data: GraphData;
  target: Target | null;
  setTarget: (t: Target | null) => void;
  status: (id: string) => string;
  hideDone: boolean;
  setHideDone: (v: boolean) => void;
}) {
  const [q, setQ] = useState('');
  const targets = useMemo(() => buildTargets(data).map((t) => ({ ...t, n: norm(`${t.label} ${t.sub}`) })), [data]);
  const results = useMemo(() => {
    const terms = norm(q).split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return targets.filter((t) => terms.every((x) => t.n.includes(x))).slice(0, 12);
  }, [q, targets]);
  const lessonById = useMemo(() => new Map(data.lessons.map((l) => [l.id, l])), [data]);
  const modById = useMemo(() => new Map(data.modules.map((m) => [m.id, m])), [data]);

  const plan = useMemo(() => {
    if (!target) return null;
    const closure = prerequisiteClosure(data, target.lessons);
    const order = studyOrder(data, closure);
    const visible = order.filter((id) => !(hideDone && status(id) === 'done'));
    return { all: order, visible };
  }, [target, data, hideDone, status]);

  const remainingMin = plan ? plan.all.filter((id) => status(id) !== 'done').reduce((n, id) => n + (lessonById.get(id)?.minutes ?? 0), 0) : 0;

  return (
    <div className={styles.route}>
      <div className={styles.searchBox}>
        <Search size={17} aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="¿Adónde quieres llegar? (por ejemplo: atención, PPO, Black-Scholes, SVD)" aria-label="Objetivo" />
        {q && (
          <button type="button" onClick={() => setQ('')} aria-label="Borrar">
            <X size={15} />
          </button>
        )}
      </div>
      {results.length > 0 && (
        <ul className={styles.results}>
          {results.map((r) => (
            <li key={`${r.kind}-${r.id}`}>
              <button
                type="button"
                onClick={() => {
                  setTarget(r);
                  setQ('');
                  history.replaceState(null, '', `#ruta=${r.id}`);
                }}
              >
                <span className={styles.kind}>{r.kind === 'module' ? 'Módulo' : r.kind === 'lesson' ? 'Lección' : 'Concepto'}</span>
                <span className={styles.rTitle}>{r.label}</span>
                <span className={styles.muted}>{r.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {target && plan ? (
        <>
          <div className={styles.planHead}>
            <div>
              <span className="eyebrow">Objetivo</span>
              <h3>{target.label}</h3>
              <p className={styles.muted}>
                {plan.all.length} lecciones en la ruta · {plan.all.filter((id) => status(id) === 'done').length} ya dominadas ·{' '}
                <Clock size={13} aria-hidden="true" /> {formatHours(remainingMin)} pendientes
              </p>
            </div>
            <label className={styles.check}>
              <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> Ocultar lo ya dominado
            </label>
          </div>
          <div className={styles.planGrid}>
            <DagView
              nodes={plan.visible.map((id) => ({ id, width: 230, height: 58 }))}
              edges={plan.visible.flatMap((id) => (lessonById.get(id)?.deps ?? []).filter((d) => plan.visible.includes(d)).map((d) => ({ from: d, to: id })))}
              height={560}
              onSelect={(id) => (window.location.href = lessonById.get(id)!.url)}
              renderNode={(id, st) => {
                const l = lessonById.get(id)!;
                const m = modById.get(l.module)!;
                const s = status(id);
                return (
                  <div className={styles.node} data-dim={st.dim || undefined} data-status={s} style={{ '--block': `var(--block-${m.block})` } as React.CSSProperties} title={l.title}>
                    <span className={styles.nodeCode}>
                      {m.code}.{l.order} {s === 'done' && <Check size={12} aria-hidden="true" />}
                    </span>
                    <span className={styles.nodeTitle}>{l.title}</span>
                  </div>
                );
              }}
            />
            <ol className={styles.planList}>
              {plan.visible.map((id, i) => {
                const l = lessonById.get(id)!;
                const m = modById.get(l.module)!;
                return (
                  <li key={id} data-status={status(id)}>
                    <span className={styles.step}>{i + 1}</span>
                    <a href={l.url}>
                      <span className={styles.mono}>
                        {m.code}.{l.order}
                      </span>{' '}
                      {l.title}
                    </a>
                    <span className={styles.muted}>{l.minutes} min</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </>
      ) : (
        <div className={styles.empty}>
          <Route size={28} aria-hidden="true" />
          <p>Elige un objetivo (un concepto, una lección o un módulo) y Atlas calculará todas las lecciones que necesitas antes, en un orden de estudio válido.</p>
        </div>
      )}
    </div>
  );
}
