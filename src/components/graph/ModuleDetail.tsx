import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUp, Check, Route, X } from 'lucide-react';
import type { GraphData } from '@/lib/graph-types';
import styles from './graph.module.css';

type Module = GraphData['modules'][number];
type Status = (lessonId: string) => 'done' | 'started' | 'none';

interface Props {
  data: GraphData;
  id: string;
  status: Status;
  onSelect: (id: string | null) => void;
  onRoute: (m: Module) => void;
}

const hours = (min: number) => (min < 60 ? `${min} min` : `${Math.round(min / 60)} h`);

/** Texto recortado a unas líneas, con «Leer más» si es largo. */
function Clamp({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className={styles.dtClamp} data-open={open || undefined}>
        {text}
      </p>
      {text.length > 320 && (
        <button type="button" className={styles.dtMore} onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Leer menos' : 'Leer más'}
        </button>
      )}
    </>
  );
}

/**
 * Explicación de un módulo o proyecto, debajo del mapa. Va de lo esencial a lo detallado: qué es y cuánto
 * ocupa, dónde encaja (lo que necesita y lo que abre, navegables), de qué va y para qué sirve, sus lecciones
 * y su proyecto final.
 */
export function ModuleDetail({ data, id, status, onSelect, onRoute }: Props) {
  const ref = useRef<HTMLElement>(null);
  // baja hasta la explicación cuando la página ya tiene su nuevo alto (el mapa se recoloca al aparecer la barra)
  useEffect(() => {
    const t = setTimeout(
      () => ref.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }),
      80,
    );
    return () => clearTimeout(t);
  }, [id]);

  const modById = new Map(data.modules.map((m) => [m.id, m]));
  const m = modById.get(id)!;
  const project = m.block === 'bp';
  const stageIndex = data.stages.findIndex((s) => s.items.includes(id));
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
  const backToMap = () => window.scrollTo({ top: 0, behavior: 'smooth' });

  const chips = (list: Module[], empty: string) =>
    list.length ? (
      <ul className={styles.dtChips}>
        {list.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => onSelect(x.id)} title={x.title}>
              <span className={styles.keyMark} data-avail={avail(x)} data-project={x.block === 'bp' || undefined} aria-hidden="true" />
              <span className={styles.mono}>{x.code}</span> {x.short}
            </button>
          </li>
        ))}
      </ul>
    ) : (
      <p className={styles.dtEmpty}>{empty}</p>
    );

  return (
    <section ref={ref} className={styles.detail} aria-labelledby="ficha-titulo">
      <header className={styles.dtHead}>
        <div>
          <p className="eyebrow">
            {project ? 'Proyecto' : 'Módulo'} {m.code} · Etapa {stageIndex + 1}: {data.stages[stageIndex]?.title}
          </p>
          <h2 id="ficha-titulo">{m.title}</h2>
          <p className={styles.dtQuestion}>{m.question}</p>
        </div>
        <div className={styles.dtTools}>
          <button type="button" className="btn btn-ghost" onClick={backToMap}>
            <ArrowUp size={15} aria-hidden="true" /> Volver al mapa
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              onSelect(null);
              backToMap();
            }}
            aria-label="Cerrar la explicación (Esc)"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className={styles.dtSummary}>
        <dl className={styles.dtFacts}>
          <div>
            <dt>{project ? 'etapas' : 'lecciones'}</dt>
            <dd>{m.lessons.length}</dd>
          </div>
          <div>
            <dt>duración</dt>
            <dd>{hours(m.minutes)}</dd>
          </div>
          <div>
            <dt>disponibles</dt>
            <dd>{ready === m.lessons.length ? 'Todas' : ready > 0 ? `${ready} de ${m.lessons.length}` : 'Aún no'}</dd>
          </div>
          <div>
            <dt>hechas por ti</dt>
            <dd>
              {done} de {m.lessons.length}
            </dd>
          </div>
        </dl>
        <div className={styles.dtActions}>
          {next ? (
            <a className="btn btn-primary btn-lg" href={next.url} title={next.title}>
              <span>
                {done > 0 ? 'Continuar' : 'Empezar'}: {next.title}
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          ) : (
            <a className="btn btn-primary btn-lg" href={m.url}>
              <span>{ready > 0 ? 'Repasar' : 'Ver el temario'}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          )}
          <button className="btn btn-lg" type="button" onClick={() => onRoute(m)}>
            <Route size={16} aria-hidden="true" /> Qué me falta para llegar aquí
          </button>
          <a className="btn btn-lg btn-ghost" href={m.url}>
            Página del {project ? 'proyecto' : 'módulo'} <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className={styles.dtBlock}>
        <h3>Dónde encaja</h3>
        <div className={styles.dtFlow}>
          <div>
            <h4>Necesita</h4>
            {chips(needs, 'Nada: es un punto de partida.')}
          </div>
          <div className={styles.dtSelf} aria-hidden="true">
            <ArrowRight size={18} />
            <span>
              <span className={styles.keyMark} data-avail={avail(m)} data-project={project || undefined} />
              {m.short}
            </span>
            <ArrowRight size={18} />
          </div>
          <div>
            <h4>Abre paso a</h4>
            {chips(opens, 'Nada más: cierra el recorrido.')}
          </div>
        </div>
      </div>

      <div className={`${styles.dtBlock} ${styles.dtText}`}>
        <div>
          <h3>De qué va</h3>
          <Clamp text={m.summary} />
        </div>
        <div>
          <h3>Para qué te sirve</h3>
          <Clamp text={m.why} />
        </div>
      </div>

      <div className={styles.dtBlock}>
        <h3>
          {project ? 'Etapas' : 'Lecciones'} <span className={styles.dtCount}>{lessons.length}</span>
        </h3>
        <ol className={styles.dtLessons}>
          {lessons.map((l) => {
            const s = status(l.id);
            return (
              <li key={l.id} data-ready={l.ready || undefined} data-status={s}>
                <span className={styles.mono}>{String(l.order).padStart(2, '0')}</span>
                {l.ready ? <a href={l.url}>{l.title}</a> : <span>{l.title}</span>}
                <span className={styles.dtState}>
                  {/* «en preparación» solo si el módulo está a medias; si no hay ninguna lista ya lo dicen las cifras */}
                  {s === 'done' ? <Check size={13} aria-label="Hecha" /> : !l.ready && ready > 0 ? 'en preparación' : ''}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {m.capstone && (
        <div className={`${styles.dtBlock} ${styles.dtCapstone}`}>
          <h3>{project ? 'Lo que entregas al final' : 'Proyecto final del módulo'}</h3>
          <p className={styles.dtCapTitle}>{m.capstone.title}</p>
          <Clamp text={m.capstone.description} />
        </div>
      )}
    </section>
  );
}
