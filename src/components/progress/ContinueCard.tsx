import { ArrowRight } from 'lucide-react';
import { useHydrated, useProgress } from '@/lib/progress/store';

/** Tarjeta "continuar donde lo dejaste" en la portada. */
export default function ContinueCard() {
  const hydrated = useHydrated();
  const last = useProgress((s) => s.last);
  if (!hydrated || !last) return null;
  return (
    <a
      href={last.url}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.75rem 1rem 0.75rem 1.1rem',
        borderRadius: 'var(--r-lg)',
        border: '1px solid var(--line-strong)',
        background: 'var(--surface)',
        boxShadow: 'var(--shadow-1)',
        color: 'var(--ink)',
        textDecoration: 'none',
      }}
    >
      <span style={{ display: 'flex', flexDirection: 'column' }}>
        <span className="eyebrow">Continuar</span>
        <span style={{ fontWeight: 600 }}>{last.title}</span>
      </span>
      <ArrowRight size={18} aria-hidden="true" />
    </a>
  );
}
