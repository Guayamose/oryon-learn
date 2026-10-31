import { ArrowRight } from 'lucide-react';
import { useHydrated, useProgress } from '@/lib/progress/store';

interface Props {
  lessons: { id: string; title: string; url: string }[];
}

/** Acción principal de un módulo: empezar, continuar en la primera lección sin hacer o repasar. */
export default function NextLessonButton({ lessons }: Props) {
  const hydrated = useHydrated();
  const progress = useProgress((s) => s.lessons);
  const isDone = (id: string) => hydrated && !!progress[id]?.completedAt;
  const done = lessons.filter((l) => isDone(l.id)).length;
  const next = lessons.find((l) => !isDone(l.id));
  const target = next ?? lessons[0];
  if (!target) return null;
  const label = !next ? 'Completado: repasar' : `${done > 0 ? 'Continuar' : 'Empezar'}: ${next.title}`;
  return (
    <a className="btn btn-primary btn-lg" href={target.url} title={target.title}>
      <span>{label}</span>
      <ArrowRight size={16} aria-hidden="true" />
    </a>
  );
}
