import { useHydrated, useProgress } from '@/lib/progress/store';
import type { Locale } from '@/lib/i18n';

/** Cuántas lecciones de una lista has completado: «3 de 25». */
export default function DoneCount({ lessonIds, locale = 'es' }: { lessonIds: string[]; locale?: Locale }) {
  const hydrated = useHydrated();
  const progress = useProgress((s) => s.lessons);
  const done = hydrated ? lessonIds.filter((id) => progress[id]?.completedAt).length : 0;
  return (
    <>
      {done} {locale === 'en' ? 'of' : 'de'} {lessonIds.length}
    </>
  );
}
