import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, XCircle, Lightbulb, Eye, CircleDot, Hash, Code2, ScrollText } from 'lucide-react';
import { RichText } from '@/components/math/Tex';
import { useProgress, useHydrated } from '@/lib/progress/store';
import type { Locale } from '@/lib/i18n';
import styles from './exercises.module.css';

export type ExerciseKind = 'quiz' | 'numeric' | 'code' | 'proof';

const KIND_META: Record<ExerciseKind, { label: Record<Locale, string>; icon: typeof CircleDot }> = {
  quiz: { label: { es: 'Test', en: 'Quiz' }, icon: CircleDot },
  numeric: { label: { es: 'Numérico', en: 'Numeric' }, icon: Hash },
  code: { label: { es: 'Código', en: 'Code' }, icon: Code2 },
  proof: { label: { es: 'Demostración', en: 'Proof' }, icon: ScrollText },
};

/** Id de la lección actual (lo publica la página de lección en data-lesson). */
export function useLessonId(): string {
  const [id, setId] = useState('');
  useEffect(() => {
    setId(document.querySelector<HTMLElement>('[data-lesson]')?.dataset.lesson ?? 'sin-leccion');
  }, []);
  return id;
}

export function useExerciseRecord(exerciseId: string) {
  const lessonId = useLessonId();
  const hydrated = useHydrated();
  const record = useProgress((s) => s.exercises[`${lessonId}#${exerciseId}`]);
  const save = useProgress((s) => s.recordExercise);
  return {
    solvedBefore: hydrated && !!record?.correct,
    attempts: record?.attempts ?? 0,
    save: (correct: boolean) => lessonId && save(lessonId, exerciseId, correct),
  };
}

interface ShellProps {
  kind: ExerciseKind;
  id: string;
  title?: string;
  difficulty?: 1 | 2 | 3;
  solved: boolean;
  locale?: Locale;
  children: ReactNode;
}

export function ExerciseShell({ kind, id, title, difficulty, solved, children, locale = 'es' }: ShellProps) {
  const { label: labels, icon: Icon } = KIND_META[kind];
  const label = labels[locale];
  return (
    <section className={styles.shell} data-solved={solved || undefined} id={`ejercicio-${id}`} aria-label={`${locale === 'en' ? 'Exercise' : 'Ejercicio'}: ${title ?? label}`}>
      <header className={styles.head}>
        <span className={styles.kind}>
          <Icon size={14} strokeWidth={2} aria-hidden="true" />
          <span className={styles.num} />
          {label}
        </span>
        {title && <span className={styles.title}>{title}</span>}
        <span className={styles.spacer} />
        {difficulty && (
          <span className={styles.diff} title={(locale === 'en' ? ['', 'Check', 'Practice', 'Challenge'] : ['', 'Comprobación', 'Práctica', 'Reto'])[difficulty]} aria-label={locale === 'en' ? `Difficulty ${difficulty} of 3` : `Dificultad ${difficulty} de 3`}>
            {[1, 2, 3].map((d) => (
              <span key={d} data-on={d <= difficulty || undefined} />
            ))}
          </span>
        )}
        {solved && (
          <span className={styles.solvedBadge}>
            <CheckCircle2 size={14} aria-hidden="true" /> {locale === 'en' ? 'Solved' : 'Resuelto'}
          </span>
        )}
      </header>
      <div className={styles.body}>{children}</div>
    </section>
  );
}

export function Feedback({ state, children, locale = 'es' }: { state: 'correct' | 'wrong' | null; children?: ReactNode; locale?: Locale }) {
  if (!state) return null;
  return (
    <div className={styles.feedback} data-state={state} role="status">
      {state === 'correct' ? <CheckCircle2 size={18} aria-hidden="true" /> : <XCircle size={18} aria-hidden="true" />}
      <div className={styles.feedbackBody}>
        <strong>{state === 'correct' ? (locale === 'en' ? 'Correct!' : '¡Correcto!') : (locale === 'en' ? 'Not quite.' : 'No es correcto.')}</strong>
        {children && <div className={styles.feedbackText}>{children}</div>}
      </div>
    </div>
  );
}

/** Pistas graduadas: se revelan de una en una. */
export function Hints({ hints, locale = 'es' }: { hints?: string[]; locale?: Locale }) {
  const [shown, setShown] = useState(0);
  if (!hints?.length) return null;
  return (
    <div className={styles.hints}>
      {hints.slice(0, shown).map((h, i) => (
        <div key={i} className={styles.hint}>
          <span className={styles.hintLabel}>{locale === 'en' ? 'Hint' : 'Pista'} {i + 1}</span>
          <RichText text={h} as="div" />
        </div>
      ))}
      {shown < hints.length && (
        <button type="button" className={styles.linkBtn} onClick={() => setShown((s) => s + 1)}>
          <Lightbulb size={14} aria-hidden="true" /> {locale === 'en' ? (shown === 0 ? 'Show a hint' : 'Another hint') : (shown === 0 ? 'Pedir una pista' : 'Otra pista')} ({shown}/{hints.length})
        </button>
      )}
    </div>
  );
}

export function Solution({ children, label, locale = 'es' }: { children: ReactNode; label?: string; locale?: Locale }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.solution}>
      {!open ? (
        <button type="button" className={styles.linkBtn} onClick={() => setOpen(true)}>
          <Eye size={14} aria-hidden="true" /> {label ?? (locale === 'en' ? 'Show solution' : 'Ver solución')}
        </button>
      ) : (
        <div className={styles.solutionBody}>
          <span className={styles.hintLabel}>{locale === 'en' ? 'Solution' : 'Solución'}</span>
          {children}
        </div>
      )}
    </div>
  );
}

export { styles as exerciseStyles };
