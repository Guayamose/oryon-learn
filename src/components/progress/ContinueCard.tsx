import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { localizedPath, type Locale } from '@/lib/i18n';
import { useHydrated, useProgress } from '@/lib/progress/store';
import type { GraphData } from '@/lib/graph-types';

interface Props {
  /** primera lección del itinerario, para quien aún no ha empezado */
  startUrl: string;
  startTitle: string;
  locale?: Locale;
}

/** Acción principal de la portada: continuar donde lo dejaste o empezar por la primera lección. */
export default function ContinueCard({ startUrl, startTitle, locale = 'es' }: Props) {
  const hydrated = useHydrated();
  const last = useProgress((s) => s.last);
  const [localizedLast, setLocalizedLast] = useState<{ id: string; locale: Locale; url: string; title: string }>();
  useEffect(() => {
    if (!hydrated || !last) return;
    const controller = new AbortController();
    fetch(localizedPath('/graph.json', locale), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Could not load the curriculum');
        return response.json() as Promise<GraphData>;
      })
      .then((data) => {
        const lesson = data.lessons.find((item) => item.id === last.lessonId);
        if (lesson) setLocalizedLast({ id: lesson.id, locale, url: lesson.url, title: lesson.title });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [hydrated, last?.lessonId, locale]);
  const resume = hydrated && last;
  const resolved = resume && localizedLast?.id === last.lessonId && localizedLast.locale === locale ? localizedLast : undefined;
  const href = resume ? resolved?.url ?? localizedPath(last.url, locale) : startUrl;
  const title = resolved?.title ?? last?.title;
  return (
    <a className="btn btn-primary btn-lg" href={href}>
      {resume ? (
        <span>
          {locale === 'en' ? 'Continue' : 'Continuar'}<span style={{ fontWeight: 400, opacity: 0.85 }}>: {title}</span>
        </span>
      ) : (
        <span title={`${locale === 'en' ? 'First lesson' : 'Primera lección'}: ${startTitle}`}>
          {locale === 'en' ? 'Start learning' : 'Empezar el itinerario'}
        </span>
      )}
      <ArrowRight size={17} aria-hidden="true" />
    </a>
  );
}
