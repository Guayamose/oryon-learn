import { useMemo, useState } from 'react';
import { RichText } from '@/components/math/Tex';
import { evaluate, approxEqual } from '@/lib/math/expr';
import { ExerciseShell, Feedback, Hints, Solution, useExerciseRecord, exerciseStyles as s } from './shared';
import type { Locale } from '@/lib/i18n';

export interface NumericExerciseProps {
  id: string;
  question: string;
  answer: number;
  /** tolerancia relativa (por defecto 1e-3) */
  rtol?: number;
  /** tolerancia absoluta (por defecto 1e-9) */
  atol?: number;
  /** unidad o texto tras la casilla, puede llevar $...$ */
  unit?: string;
  hints?: string[];
  /** desarrollo de la solución (texto enriquecido) */
  solution?: string;
  /** pista específica para respuestas incorrectas habituales: { "valor": "mensaje" } */
  commonMistakes?: Record<string, string>;
  title?: string;
  difficulty?: 1 | 2 | 3;
  locale?: Locale;
}

export default function NumericExercise(props: NumericExerciseProps) {
  const { id, question, answer, rtol = 1e-3, atol = 1e-9, unit, hints, solution, commonMistakes, title, difficulty, locale = 'es' } = props;
  const [input, setInput] = useState('');
  const [result, setResult] = useState<null | boolean>(null);
  const [mistake, setMistake] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const record = useExerciseRecord(id);

  const parsed = useMemo(() => {
    if (!input.trim()) return null;
    try {
      return { value: evaluate(input) };
    } catch (e) {
      return { error: locale === 'en' ? 'Invalid or incomplete expression.' : (e as Error).message };
    }
  }, [input, locale]);

  const check = () => {
    if (!parsed || 'error' in parsed || parsed.value === undefined) return;
    const ok = Number.isFinite(parsed.value) && approxEqual(parsed.value, answer, rtol, atol);
    setResult(ok);
    setAttempts((a) => a + 1);
    record.save(ok);
    setMistake(null);
    if (!ok && commonMistakes) {
      for (const [k, msg] of Object.entries(commonMistakes)) {
        if (approxEqual(parsed.value, Number(k), rtol, atol)) setMistake(msg);
      }
    }
  };

  const solved = result === true || record.solvedBefore;
  const showPreview = parsed && 'value' in parsed && !/^[-+]?\d*[.,]?\d+$/.test(input.trim());

  return (
    <ExerciseShell kind="numeric" id={id} title={title} difficulty={difficulty} solved={solved} locale={locale}>
      <RichText text={question} as="div" className={s.prompt} />
      <div className={s.numericRow}>
        <input
          className={s.numInput}
          value={input}
          inputMode="decimal"
          placeholder={locale === 'en' ? 'e.g. 3/4, sqrt(2), 2pi' : 'p. ej. 3/4, sqrt(2), 2pi'}
          aria-label={locale === 'en' ? 'Numeric answer' : 'Respuesta numérica'}
          data-state={result === null ? undefined : result ? 'correct' : 'wrong'}
          onChange={(e) => {
            setInput(e.target.value);
            setResult(null);
          }}
          onKeyDown={(e) => e.key === 'Enter' && check()}
          disabled={result === true}
        />
        {unit && <RichText text={unit} />}
        <button type="button" className={s.check} onClick={check} disabled={!parsed || 'error' in parsed || result === true}>
          {locale === 'en' ? 'Check' : 'Comprobar'}
        </button>
        {showPreview && <span className={s.preview}>= {Number(parsed.value!.toPrecision(8))}</span>}
        {parsed && 'error' in parsed && <span className={s.preview}>{parsed.error}</span>}
      </div>
      <Feedback locale={locale} state={result === null ? null : result ? 'correct' : 'wrong'}>
        {result === false && (mistake ? <RichText text={mistake} as="div" /> : locale === 'en' ? 'Check your calculation and try again.' : 'Revisa el cálculo y vuelve a intentarlo.')}
      </Feedback>
      {result !== true && <Hints hints={hints} locale={locale} />}
      {solution && (result === true || attempts >= 2) && (
        <Solution locale={locale} label={locale === 'en' ? (result ? 'Show working' : 'Show solution') : (result ? 'Ver desarrollo' : 'Ver solución')}>
          <RichText text={solution} as="div" />
        </Solution>
      )}
    </ExerciseShell>
  );
}
