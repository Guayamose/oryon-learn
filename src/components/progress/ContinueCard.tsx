import { ArrowRight } from 'lucide-react';
import { useHydrated, useProgress } from '@/lib/progress/store';

interface Props {
  /** primera lección del itinerario, para quien aún no ha empezado */
  startUrl: string;
  startTitle: string;
}

/** Acción principal de la portada: continuar donde lo dejaste o empezar por la primera lección. */
export default function ContinueCard({ startUrl, startTitle }: Props) {
  const hydrated = useHydrated();
  const last = useProgress((s) => s.last);
  const resume = hydrated && last;
  return (
    <a className="btn btn-primary btn-lg" href={resume ? last.url : startUrl}>
      {resume ? (
        <span>
          Continuar<span style={{ fontWeight: 400, opacity: 0.85 }}>: {last.title}</span>
        </span>
      ) : (
        <span title={`Primera lección: ${startTitle}`}>Empezar el itinerario</span>
      )}
      <ArrowRight size={17} aria-hidden="true" />
    </a>
  );
}
