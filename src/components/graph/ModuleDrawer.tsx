import { ArrowLeft, ArrowRight, Check, Route, X } from 'lucide-react';
import type { GraphData } from '@/lib/graph-types';
import styles from './graph.module.css';

type Module = GraphData['modules'][number];
type Status = (lessonId: string) => 'done' | 'started' | 'none';

interface Props {
  data: GraphData;
  id: string;
  side: 'left' | 'right';
  status: Status;
  onSelect: (id: string | null) => void;
  onRoute: (m: Module) => void;
}

const hours = (min: number) => (min < 60 ? `${min} min` : `${Math.round(min / 60)} h`);

/**
 * Ficha de un módulo o proyecto en el mapa: qué es, por qué importa, dónde encaja (lo que necesita y lo que
 * abre, navegables), cuánto hay listo, tu progreso y sus lecciones. Se abre en el lado contrario al módulo.
 */
export function ModuleDrawer({ data, id, side, status, onSelect, onRoute }: Props) {
  const modById = new Map(data.modules.map((m) => [m.id, m]));
  const m = modById.get(id)!;
  const project = m.block === 'bp';
  const stageIndex = data.stages.findIndex((s) => s.items.includes(id));
  const stage = data.stages[stageIndex];
  const lessons = data.lessons.filter((l) => l.module === id).sort((a, b) => a.order - b.order);
  const ready = lessons.filter((l) => l.ready).length;
  const done = lessons.filter((l) => status(l.id) === 'done').length;
  const next = lessons.find((l) => l.ready && status(l.id) !== 'done');
  const needs = data.edges.filter((e) => e.to === id).map((e) => modById.get(e.from)!);
  const opens = data.edges.filter((e) => e.from === id).map((e) => modById.get(e.to)!);
  const avail = (x: Module) => {
    const r = data.lessons.filter((l) => l.module === x.id && l.ready).length;
    return r === x.lessons.length ? 'disponible' : r > 0 ? 'parcial' : 'pendiente';
  };

  const neighbours = (title: string, icon: 'in' | 'out', list: Module[]) => (
    <div className={styles.dwFlowCol}>
      <h4>
        {icon === 'in' && <ArrowLeft size={13} aria-hidden="true" />}
        {title}
        {icon === 'out' && <ArrowRight size={13} aria-hidden="true" />}
      </h4>
      {list.length ? (
        <ul>
          {list.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => onSelect(x.id)} data-avail={avail(x)} data-project={x.block === 'bp' || undefined}>
                <span className={styles.keyMark} data-avail={avail(x)} data-project={x.block === 'bp' || undefined} aria-hidden="true" />
                <span className={styles.mono}>{x.code}</span> {x.short}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.muted}>{icon === 'in' ? 'Es un punto de partida.' : 'Cierra el recorrido.'}</p>
      )}
    </div>
  );

  return (
    <aside className={styles.drawer} data-side={side} aria-label={`Ficha: ${m.title}`}>
      <header className={styles.dwHead}>
        <span className="eyebrow">
          {project ? 'Proyecto' : 'Módulo'} {m.code} · Etapa {stageIndex + 1} · {stage?.title}
        </span>
        <button type="button" className={styles.dwClose} onClick={() => onSelect(null)} aria-label="Cerrar la ficha (Esc)">
          <X size={16} aria-hidden="true" />
        </button>
      </header>

      <div className={styles.dwBody}>
        <h3>{m.title}</h3>
        <p className={styles.dwQuestion}>{m.question}</p>

        <dl className={styles.dwFacts}>
          <div>
            <dt>{project ? 'Etapas' : 'Lecciones'}</dt>
            <dd>{m.lessons.length}</dd>
          </div>
          <div>
            <dt>Duración</dt>
            <dd>{hours(m.minutes)}</dd>
          </div>
          <div>
            <dt>Disponible</dt>
            <dd>{ready === m.lessons.length ? 'Todo' : ready > 0 ? `${ready} de ${m.lessons.length}` : 'Aún no'}</dd>
          </div>
          <div>
            <dt>Tu progreso</dt>
            <dd>
              {done} de {m.lessons.length}
            </dd>
          </div>
        </dl>
        <div className={styles.dwBar} aria-hidden="true">
          <span style={{ width: `${(ready / Math.max(1, m.lessons.length)) * 100}%` }} className={styles.dwBarReady} />
          <span style={{ width: `${(done / Math.max(1, m.lessons.length)) * 100}%` }} className={styles.dwBarDone} />
        </div>

        <div className={styles.dwActions}>
          {next ? (
            <a className="btn btn-primary" href={next.url} title={next.title}>
              <span>
                {done > 0 ? 'Continuar' : 'Empezar'}: {next.title}
              </span>
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          ) : ready > 0 ? (
            <a className="btn btn-primary" href={m.url}>
              <span>Completado: repasar</span>
              <Check size={15} aria-hidden="true" />
            </a>
          ) : (
            <a className="btn btn-primary" href={m.url}>
              <span>Ver el temario</span>
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          )}
          <button className="btn" type="button" onClick={() => onRoute(m)}>
            <Route size={15} aria-hidden="true" /> Qué me falta para llegar aquí
          </button>
        </div>

        <section className={styles.dwFlow} aria-label="Dónde encaja">
          {neighbours('Necesita', 'in', needs)}
          <div className={styles.dwFlowSelf} aria-hidden="true">
            <span className={styles.keyMark} data-avail={avail(m)} data-project={project || undefined} />
            <span>{m.short}</span>
          </div>
          {neighbours('Abre paso a', 'out', opens)}
        </section>

        <section className={styles.dwText}>
          <h4>De qué va</h4>
          <p>{m.summary}</p>
          <h4>Por qué importa</h4>
          <p>{m.why}</p>
          {m.capstone && (
            <>
              <h4>{project ? 'Entregable' : 'Proyecto final del módulo'}</h4>
              <p>
                <strong>{m.capstone.title}.</strong> {m.capstone.description}
              </p>
            </>
          )}
        </section>

        <section className={styles.dwLessons}>
          <h4>{project ? 'Etapas' : 'Lecciones'}</h4>
          <ol>
            {lessons.map((l) => {
              const s = status(l.id);
              return (
                <li key={l.id} data-ready={l.ready || undefined} data-status={s}>
                  <span className={styles.mono}>{String(l.order).padStart(2, '0')}</span>
                  {l.ready ? <a href={l.url}>{l.title}</a> : <span>{l.title}</span>}
                  <span className={styles.dwLessonState}>{s === 'done' ? <Check size={13} aria-label="Hecha" /> : l.ready ? `${l.minutes} min` : 'en preparación'}</span>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <footer className={styles.dwFoot}>
        <a className="btn btn-ghost" href={m.url}>
          Abrir la página del {project ? 'proyecto' : 'módulo'} <ArrowRight size={15} aria-hidden="true" />
        </a>
      </footer>
    </aside>
  );
}
