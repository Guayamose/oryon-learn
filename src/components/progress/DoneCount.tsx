import { useHydrated, useProgress } from '@/lib/progress/store';

/** Cuántas lecciones de una lista has completado: «3 de 25». */
export default function DoneCount({ lessonIds }: { lessonIds: string[] }) {
  const hydrated = useHydrated();
  const progress = useProgress((s) => s.lessons);
  const done = hydrated ? lessonIds.filter((id) => progress[id]?.completedAt).length : 0;
  return (
    <>
      {done} de {lessonIds.length}
    </>
  );
}
