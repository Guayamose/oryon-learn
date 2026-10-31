import { useEffect, useMemo, useState } from 'react';
import { Search, Route, Network, Clock, X, ArrowRight } from 'lucide-react';
import { ModuleMap } from './ModuleMap';
import { useHydrated, useProgress } from '@/lib/progress/store';
import { prerequisiteClosure, studyOrder, type GraphData } from '@/lib/graph-types';
import styles from './graph.module.css';

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

type Target = { kind: 'module' | 'lesson' | 'concept'; id: string; label: string; sub: string; lessons: string[] };
type Status = (lessonId: string) => 'done' | 'started' | 'none';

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

/** Explorador del mapa de conocimiento: el itinerario con sus dependencias y el planificador de rutas. */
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

  const head = (
    <div className={styles.toolbar}>
      <div>
        <p className="eyebrow">Mapa de conocimiento</p>
        <h1 className={styles.title}>Cómo se conecta todo</h1>
      </div>
      <div className={styles.tabs} role="tablist">
        <button role="tab" aria-selected={tab === 'mapa'} data-active={tab === 'mapa' || undefined} onClick={() => setTab('mapa')}>
          <Network size={15} aria-hidden="true" /> Mapa de módulos
        </button>
        <button role="tab" aria-selected={tab === 'ruta'} data-active={tab === 'ruta' || undefined} onClick={() => setTab('ruta')}>
          <Route size={15} aria-hidden="true" /> Ruta hacia un objetivo
        </button>
      </div>
    </div>
  );

  if (!data)
    return (
      <div className={styles.explorer}>
        {head}
        <div className={styles.loading}>Cargando el mapa…</div>
      </div>
    );

  const status: Status = (lessonId) =>
    !hydrated ? 'none' : progress[lessonId]?.completedAt ? 'done' : progress[lessonId]?.visitedAt ? 'started' : 'none';
  const modProgress = (id: string) => {
    const m = data.modules.find((x) => x.id === id);
    return m && m.lessons.length ? m.lessons.filter((l) => status(l) === 'done').length / m.lessons.length : 0;
  };

  return (
    <div className={styles.explorer} data-tab={tab}>
      {head}
      {tab === 'mapa' ? (
        <>
          <ModuleMap
            data={data}
            progress={modProgress}
            selected={selected}
            onSelect={setSelected}
            fit
            panel={
              <Details
                data={data}
                id={selected}
                status={status}
                onClose={() => setSelected(null)}
                onRoute={(t) => {
                  setTarget(t);
                  setTab('ruta');
                  history.replaceState(null, '', `#ruta=${t.id}`);
                }}
              />
            }
          />
        </>
      ) : (
        <RoutePlanner data={data} target={target} setTarget={setTarget} status={status} progress={modProgress} hideDone={hideDone} setHideDone={setHideDone} />
      )}
    </div>
  );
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

/** Ficha del módulo seleccionado, o la leyenda del mapa si no hay ninguno. */
function Details({
  data,
  id,
  status,
  onClose,
  onRoute,
}: {
  data: GraphData;
  id: string | null;
  status: Status;
  onClose: () => void;
  onRoute: (t: Target) => void;
}) {
  const modById = new Map(data.modules.map((m) => [m.id, m]));
  const sel = id ? modById.get(id) : null;
  if (!sel)
    return (
      <div className={styles.legend}>
        <p>
          Cada columna es una etapa del <a href="/#itinerario">itinerario</a> y cada línea, un prerrequisito directo. Señala un módulo para ver en{' '}
          <span className={styles.needsText}>azul</span> lo que necesita y en <span className={styles.opensText}>negro</span> lo que se apoya en él. Púlsalo para
          ver su ficha aquí.
        </p>
        <ul className={styles.legendKeys}>
          <li>
            <span className={styles.keyMark} data-avail="disponible" /> Disponible
          </li>
          <li>
            <span className={styles.keyMark} data-avail="parcial" /> En parte
          </li>
          <li>
            <span className={styles.keyMark} data-avail="pendiente" /> En preparación
          </li>
          <li>
            <span className={styles.keyMark} data-project /> Proyecto
          </li>
          <li>
            <span className={styles.keyMark} data-avail="disponible" style={{ '--frac': 0.6 } as React.CSSProperties} /> Relleno: tu progreso
          </li>
        </ul>
      </div>
    );

  const project = sel.block === 'bp';
  const done = sel.lessons.filter((l) => status(l) === 'done').length;
  const ready = data.lessons.filter((l) => l.module === sel.id && l.ready).length;
  const needs = data.edges.filter((e) => e.to === sel.id).map((e) => modById.get(e.from)!);
  const opens = data.edges.filter((e) => e.from === sel.id).map((e) => modById.get(e.to)!);
  const list = (items: GraphData['modules']) =>
    items.length ? (
      <ul className={styles.depList}>
        {items.map((m) => (
          <li key={m.id}>
            <a href={m.url}>
              <span className={styles.mono}>{m.code}</span> {m.title}
            </a>
          </li>
        ))}
      </ul>
    ) : (
      <p className={styles.muted}>Ninguno</p>
    );

  return (
    <section className={styles.details} aria-live="polite">
      <div className={styles.detailsMain}>
        <span className="eyebrow">
          {project ? 'Proyecto' : 'Módulo'} {sel.code}
        </span>
        <h3>{sel.title}</h3>
        <p className={styles.question}>{sel.question}</p>
        <p className={styles.facts}>
          {sel.lessons.length} lecciones · {ready === sel.lessons.length ? 'todas disponibles' : `${ready} disponibles`} · {done} hechas por ti
        </p>
        <div className={styles.sideActions}>
          <a className="btn btn-primary" href={sel.url}>
            Abrir {project ? 'proyecto' : 'módulo'} <ArrowRight size={15} aria-hidden="true" />
          </a>
          <button className="btn" type="button" onClick={() => onRoute({ kind: 'module', id: sel.id, label: sel.title, sub: `Módulo ${sel.code}`, lessons: sel.lessons })}>
            <Route size={15} aria-hidden="true" /> Ruta hasta aquí
          </button>
          <button className="btn btn-ghost" type="button" onClick={onClose} aria-label="Cerrar la ficha">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div>
        <h4>Necesita</h4>
        {list(needs)}
      </div>
      <div>
        <h4>Abre paso a</h4>
        {list(opens)}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */

function RoutePlanner({
  data,
  target,
  setTarget,
  status,
  progress,
  hideDone,
  setHideDone,
}: {
  data: GraphData;
  target: Target | null;
  setTarget: (t: Target | null) => void;
  status: Status;
  progress: (moduleId: string) => number;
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
    const modules = new Set(order.map((id) => lessonById.get(id)!.module));
    // lecciones agrupadas por módulo, conservando el orden de estudio
    const groups: { module: string; lessons: string[] }[] = [];
    for (const id of visible) {
      const m = lessonById.get(id)!.module;
      if (groups.at(-1)?.module === m) groups.at(-1)!.lessons.push(id);
      else groups.push({ module: m, lessons: [id] });
    }
    return { all: order, visible, modules, groups };
  }, [target, data, hideDone, status, lessonById]);

  const remainingMin = plan ? plan.all.filter((id) => status(id) !== 'done').reduce((n, id) => n + (lessonById.get(id)?.minutes ?? 0), 0) : 0;
  let step = 0;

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
                {plan.all.length} lecciones en {plan.modules.size} {plan.modules.size === 1 ? 'módulo' : 'módulos'} · {plan.all.filter((id) => status(id) === 'done').length} ya
                dominadas · <Clock size={13} aria-hidden="true" /> {formatHours(remainingMin)} pendientes
              </p>
            </div>
            <label className={styles.check}>
              <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> Ocultar lo ya dominado
            </label>
          </div>
          <ModuleMap data={data} progress={progress} selected={null} onSelect={(id) => id && (window.location.href = modById.get(id)!.url)} route={plan.modules} />
          <ol className={styles.planGroups}>
            {plan.groups.map((g, gi) => {
              const m = modById.get(g.module)!;
              return (
                <li key={`${g.module}-${gi}`}>
                  <h4>
                    <span className={styles.mono}>{m.code}</span> {m.title}
                  </h4>
                  <ol className={styles.planList}>
                    {g.lessons.map((id) => {
                      const l = lessonById.get(id)!;
                      step += 1;
                      return (
                        <li key={id} data-status={status(id)}>
                          <span className={styles.step}>{step}</span>
                          <a href={l.url}>
                            <span className={styles.mono}>
                              {m.code}.{l.order}
                            </span>{' '}
                            {l.title}
                          </a>
                          <span className={styles.muted}>{l.ready ? `${l.minutes} min` : 'en preparación'}</span>
                        </li>
                      );
                    })}
                  </ol>
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        <div className={styles.empty}>
          <Route size={28} aria-hidden="true" />
          <p>Elige un objetivo (un concepto, una lección o un módulo) y verás todas las lecciones que necesitas antes, en un orden de estudio válido.</p>
        </div>
      )}
    </div>
  );
}
