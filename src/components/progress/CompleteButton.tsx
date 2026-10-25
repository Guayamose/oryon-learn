import { CheckCircle2, Circle } from 'lucide-react';
import { useHydrated, useProgress } from '@/lib/progress/store';

/** Botón para marcar la lección como dominada (alimenta el progreso y el grafo). */
export default function CompleteButton({ lessonId }: { lessonId: string }) {
  const hydrated = useHydrated();
  const done = useProgress((s) => !!s.lessons[lessonId]?.completedAt);
  const setCompleted = useProgress((s) => s.setCompleted);
  const isDone = hydrated && done;
  return (
    <button
      type="button"
      onClick={() => setCompleted(lessonId, !isDone)}
      aria-pressed={isDone}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.6rem',
        height: '3rem',
        padding: '0 1.4rem',
        borderRadius: 'var(--r-lg)',
        border: isDone ? '1px solid color-mix(in srgb, var(--status-good) 50%, transparent)' : '1px solid transparent',
        background: isDone ? 'color-mix(in srgb, var(--status-good) 10%, var(--surface))' : 'var(--ink)',
        color: isDone ? 'var(--success-ink)' : 'var(--ink-inverse)',
        fontWeight: 650,
        fontSize: 'var(--text-base)',
        transition: 'all var(--dur-2) var(--ease-out)',
      }}
    >
      {isDone ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}
      {isDone ? 'Lección dominada' : 'Marcar como dominada'}
    </button>
  );
}
