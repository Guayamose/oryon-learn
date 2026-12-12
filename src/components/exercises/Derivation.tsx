import { useState } from 'react';
import { ChevronDown, ListChecks, RotateCcw } from 'lucide-react';
import { Tex, RichText } from '@/components/math/Tex';
import { exerciseStyles as s } from './shared';
import type { Locale } from '@/lib/i18n';

export interface DerivationStep {
  /** expresión LaTeX del paso (se muestra en modo display) */
  tex: string;
  /** justificación del paso (texto enriquecido) */
  note?: string;
}

/**
 * Derivación que se revela paso a paso. Invita a predecir el siguiente paso antes de verlo.
 * Uso: <Derivation client:visible steps={[{ tex: '...', note: '...' }, ...]} />
 */
export default function Derivation({ steps, start = 1, locale = 'es' }: { steps: DerivationStep[]; start?: number; locale?: Locale }) {
  const [shown, setShown] = useState(Math.min(Math.max(start, 1), steps.length));
  const done = shown >= steps.length;
  return (
    <div className={s.derivation}>
      {steps.slice(0, shown).map((st, i) => (
        <div key={i} className={s.derivStep}>
          <div className={s.derivMath} tabIndex={0} role="region" aria-label={locale === 'en' ? `Formula, step ${i + 1}` : `Fórmula, paso ${i + 1}`}>
            <Tex display>{st.tex}</Tex>
          </div>
          {st.note ? <RichText text={st.note} className={s.derivNote} /> : <span />}
        </div>
      ))}
      <div className={s.derivControls}>
        {!done ? (
          <>
            <button type="button" className={s.secondary} onClick={() => setShown((n) => n + 1)}>
              <ChevronDown size={15} aria-hidden="true" /> {locale === 'en' ? 'Next step' : 'Siguiente paso'}
            </button>
            <button type="button" className={s.linkBtn} onClick={() => setShown(steps.length)}>
              <ListChecks size={14} aria-hidden="true" /> {locale === 'en' ? 'Show all' : 'Mostrar todo'}
            </button>
          </>
        ) : (
          steps.length > 1 && (
            <button type="button" className={s.linkBtn} onClick={() => setShown(1)}>
              <RotateCcw size={14} aria-hidden="true" /> {locale === 'en' ? 'Start over' : 'Volver al principio'}
            </button>
          )
        )}
        <span className={s.counter}>
          {shown}/{steps.length}
        </span>
      </div>
    </div>
  );
}
