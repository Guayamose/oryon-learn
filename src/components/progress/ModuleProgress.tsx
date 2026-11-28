import { useHydrated, useProgress } from '@/lib/progress/store';
import type { Locale } from '@/lib/i18n';

interface Props {
  lessonIds: string[];
  size?: number;
  showLabel?: boolean;
  locale?: Locale;
}

/** Anillo de progreso de un módulo (lecciones completadas sobre el total). */
export default function ModuleProgress({ lessonIds, size = 26, showLabel = false, locale = 'es' }: Props) {
  const hydrated = useHydrated();
  const lessons = useProgress((s) => s.lessons);
  const done = hydrated ? lessonIds.filter((id) => lessons[id]?.completedAt).length : 0;
  const started = hydrated ? lessonIds.filter((id) => lessons[id]?.visitedAt).length : 0;
  const frac = lessonIds.length ? done / lessonIds.length : 0;
  const r = (size - 4) / 2;
  const c = 2 * Math.PI * r;
  const label = locale === 'en' ? `${done} of ${lessonIds.length} lessons completed` : `${done} de ${lessonIds.length} lecciones completadas`;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }} title={label}>
      {showLabel && (
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>
          {done}/{lessonIds.length}
        </span>
      )}
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--grid)" strokeWidth={2.5} />
        {started > 0 && frac === 0 && (
          <circle cx={size / 2} cy={size / 2} r={1.6} fill="var(--block, var(--accent))" />
        )}
        {frac > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--block, var(--accent))"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray={`${c * frac} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
    </span>
  );
}
