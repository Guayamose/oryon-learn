import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Upload, Trash2, Flame, Target, Clock, CheckCircle2 } from 'lucide-react';
import { exportProgress, useHydrated, useProgress } from '@/lib/progress/store';
import type { GraphData } from '@/lib/graph-types';
import { localizedPath, type Locale } from '@/lib/i18n';
import styles from './progress.module.css';

const DAY = 86400000;
const dayKey = (iso: string) => iso.slice(0, 10);

/** Panel de progreso: resumen, actividad, avance por etapa y módulo, y copia de seguridad del progreso. */
export default function ProgressDashboard({ locale = 'es' }: { locale?: Locale }) {
  const hydrated = useHydrated();
  const { lessons, exercises, last } = useProgress();
  const [data, setData] = useState<GraphData | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch(localizedPath('/graph.json', locale))
      .then((r) => r.json())
      .then(setData);
  }, [locale]);

  const stats = useMemo(() => {
    if (!data) return null;
    const all = data.lessons;
    const done = all.filter((l) => lessons[l.id]?.completedAt);
    const started = all.filter((l) => lessons[l.id]?.visitedAt && !lessons[l.id]?.completedAt);
    const minutesDone = done.reduce((n, l) => n + l.minutes, 0);
    const minutesTotal = all.reduce((n, l) => n + l.minutes, 0);
    const ex = Object.values(exercises);
    const days = new Map<string, number>();
    for (const p of Object.values(lessons)) {
      for (const t of [p.visitedAt, p.completedAt]) if (t) days.set(dayKey(t), (days.get(dayKey(t)) ?? 0) + 1);
    }
    for (const e of ex) days.set(dayKey(e.at), (days.get(dayKey(e.at)) ?? 0) + 1);
    let streak = 0;
    for (let d = new Date(); ; d = new Date(d.getTime() - DAY)) {
      if (days.has(dayKey(d.toISOString()))) streak++;
      else if (streak > 0 || dayKey(d.toISOString()) !== dayKey(new Date().toISOString())) break;
      if (streak > 3650) break;
    }
    return { all, done, started, minutesDone, minutesTotal, ex, days, streak };
  }, [data, lessons, exercises]);

  if (!data || !stats || !hydrated) return <div className={styles.loading}>{locale === 'en' ? 'Loading your progress…' : 'Cargando tu progreso…'}</div>;

  const lastLesson = data.lessons.find((lesson) => lesson.id === last?.lessonId);

  const onExport = () => {
    const blob = new Blob([exportProgress()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `oryon-learn-progreso-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const onImport = async (f: File) => {
    try {
      useProgress.getState().importState(await f.text());
      setMsg(locale === 'en' ? 'Progress imported successfully.' : 'Progreso importado correctamente.');
    } catch (e) {
      setMsg(locale === 'en' ? 'Could not import this progress file. Check that it is a valid Oryon Learn backup.' : `No se pudo importar: ${(e as Error).message}`);
    }
  };
  const onReset = () => {
    if (confirm(locale === 'en'
      ? 'Delete all your progress in this browser? Export a copy first if you want to keep it.'
      : '¿Borrar todo tu progreso en este navegador? Exporta antes una copia si la quieres conservar.')) {
      useProgress.getState().reset();
      setMsg(locale === 'en' ? 'Progress deleted.' : 'Progreso borrado.');
    }
  };

  // actividad de las últimas 26 semanas
  const weeks = 26;
  const today = new Date();
  const start = new Date(today.getTime() - (weeks * 7 - 1) * DAY - ((today.getDay() + 6) % 7) * DAY);
  const cells = Array.from({ length: weeks * 7 + ((today.getDay() + 6) % 7) + 1 }, (_, i) => {
    const d = new Date(start.getTime() + i * DAY);
    return { key: dayKey(d.toISOString()), n: stats.days.get(dayKey(d.toISOString())) ?? 0, future: d > today };
  });
  const maxN = Math.max(1, ...cells.map((c) => c.n));

  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

  return (
    <div className={styles.dash}>
      <section className={styles.tiles}>
        <div className={styles.tile}>
          <span className={styles.tileLabel}><CheckCircle2 size={15} aria-hidden="true" /> {locale === 'en' ? 'Lessons mastered' : 'Lecciones dominadas'}</span>
          <span className={styles.tileValue}>{stats.done.length}</span>
          <span className={styles.tileSub}>{locale === 'en' ? 'of' : 'de'} {stats.all.length} · {pct(stats.done.length, stats.all.length)}%</span>
        </div>
        <div className={styles.tile}>
          <span className={styles.tileLabel}><Clock size={15} aria-hidden="true" /> {locale === 'en' ? 'Study hours completed' : 'Horas de estudio completadas'}</span>
          <span className={styles.tileValue}>{Math.round(stats.minutesDone / 60)}</span>
          <span className={styles.tileSub}>{locale === 'en' ? 'of' : 'de'} {Math.round(stats.minutesTotal / 60)} h {locale === 'en' ? 'estimated' : 'estimadas'}</span>
        </div>
        <div className={styles.tile}>
          <span className={styles.tileLabel}><Target size={15} aria-hidden="true" /> {locale === 'en' ? 'Exercises solved' : 'Ejercicios resueltos'}</span>
          <span className={styles.tileValue}>{stats.ex.filter((e) => e.correct).length}</span>
          <span className={styles.tileSub}>{stats.ex.length} {locale === 'en' ? 'attempted' : 'intentados'}</span>
        </div>
        <div className={styles.tile}>
          <span className={styles.tileLabel}><Flame size={15} aria-hidden="true" /> {locale === 'en' ? 'Streak' : 'Racha'}</span>
          <span className={styles.tileValue}>{stats.streak}</span>
          <span className={styles.tileSub}>{locale === 'en' ? (stats.streak === 1 ? 'day in a row' : 'days in a row') : (stats.streak === 1 ? 'día seguido' : 'días seguidos')}</span>
        </div>
      </section>

      <section className={styles.card}>
        <h2>{locale === 'en' ? 'Activity' : 'Actividad'}</h2>
        <div className={styles.heat} role="img" aria-label={locale === 'en' ? 'Daily activity over the past 26 weeks' : 'Actividad diaria de las últimas 26 semanas'}>
          {cells.map((c) => (
            <span
              key={c.key}
              title={`${c.key}: ${c.n} ${locale === 'en' ? 'actions' : 'acciones'}`}
              data-future={c.future || undefined}
              style={{ background: c.n ? `color-mix(in srgb, var(--seq-500) ${25 + (75 * c.n) / maxN}%, var(--surface-2))` : undefined }}
            />
          ))}
        </div>
        {last && (
          <p className={styles.muted}>
            {locale === 'en' ? 'Last lesson' : 'Última lección'}: <a href={lastLesson?.url ?? localizedPath(last.url, locale)}>{lastLesson?.title ?? last.title}</a>
          </p>
        )}
      </section>

      <section className={styles.card}>
        <h2>{locale === 'en' ? 'By stage and module' : 'Por etapa y módulo'}</h2>
        <div className={styles.blocks}>
          {data.stages.map((st, i) => {
            const mods = st.items.map((id) => data.modules.find((m) => m.id === id)!).filter(Boolean);
            if (!mods.length) return null;
            const ids = mods.flatMap((m) => m.lessons);
            const d = ids.filter((id) => lessons[id]?.completedAt).length;
            return (
              <div key={st.id} className={styles.block}>
                <div className={styles.blockHead}>
                  <span className={styles.numeral}>{String(i + 1).padStart(2, '0')}</span>
                  <span className={styles.blockTitle}>{st.title}</span>
                  <span className={styles.muted}>{pct(d, ids.length)}%</span>
                </div>
                <ul className={styles.mods}>
                  {mods.map((m) => {
                    const md = m.lessons.filter((id) => lessons[id]?.completedAt).length;
                    const ms = m.lessons.filter((id) => lessons[id]?.visitedAt).length;
                    return (
                      <li key={m.id}>
                        <a href={m.url}>
                          <span className={styles.code}>{m.code}</span>
                          <span className={styles.modTitle}>{m.title}</span>
                          <span className={styles.bar} aria-label={`${md} ${locale === 'en' ? 'of' : 'de'} ${m.lessons.length}`}>
                            <span className={styles.barStarted} style={{ width: `${pct(ms, m.lessons.length)}%` }} />
                            <span className={styles.barDone} style={{ width: `${pct(md, m.lessons.length)}%` }} />
                          </span>
                          <span className={styles.count}>
                            {md}/{m.lessons.length}
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <section className={styles.card}>
        <h2>{locale === 'en' ? 'Back up your progress' : 'Copia de seguridad'}</h2>
        <p className={styles.muted}>
          {locale === 'en'
            ? 'Your progress is stored in this browser. Export a copy to keep it or move it to another computer.'
            : 'El progreso se guarda solo en este navegador. Exporta una copia para conservarla o para llevarla a otro equipo.'}
        </p>
        <div className={styles.actions}>
          <button className="btn" type="button" onClick={onExport}>
            <Download size={15} aria-hidden="true" /> {locale === 'en' ? 'Export' : 'Exportar'}
          </button>
          <button className="btn" type="button" onClick={() => fileRef.current?.click()}>
            <Upload size={15} aria-hidden="true" /> {locale === 'en' ? 'Import' : 'Importar'}
          </button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
          <button className="btn btn-ghost" type="button" onClick={onReset}>
            <Trash2 size={15} aria-hidden="true" /> {locale === 'en' ? 'Delete progress' : 'Borrar progreso'}
          </button>
        </div>
        {msg && <p className={styles.msg} role="status">{msg}</p>}
      </section>
    </div>
  );
}
