import { Check } from 'lucide-react';
import { useHydrated, useProgress } from '@/lib/progress/store';

/** Indicador de estado de una lección en listados: completada, empezada o pendiente. */
export default function LessonStatus({ lessonId }: { lessonId: string }) {
  const hydrated = useHydrated();
  const p = useProgress((s) => s.lessons[lessonId]);
  const state = !hydrated ? 'none' : p?.completedAt ? 'done' : p?.visitedAt ? 'started' : 'none';
  const label = state === 'done' ? 'Completada' : state === 'started' ? 'Empezada' : 'Pendiente';
  return (
    <span
      title={label}
      aria-label={label}
      style={{
        display: 'grid',
        placeItems: 'center',
        flex: 'none',
        width: '1.5rem',
        height: '1.5rem',
        borderRadius: '50%',
        border: state === 'done' ? '0' : '1.5px solid var(--line-strong)',
        background: state === 'done' ? 'var(--block, var(--accent))' : 'transparent',
        color: 'var(--surface)',
        marginTop: '0.1rem',
      }}
    >
      {state === 'done' && <Check size={14} strokeWidth={3} aria-hidden="true" />}
      {state === 'started' && (
        <span style={{ width: '0.5rem', height: '0.5rem', borderRadius: '50%', background: 'var(--block, var(--accent))' }} />
      )}
    </span>
  );
}
