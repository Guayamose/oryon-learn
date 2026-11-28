import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { RichText } from '@/components/math/Tex';
import { ExerciseShell, Feedback, Hints, useExerciseRecord, exerciseStyles as s } from './shared';
import { quizOptionOrder } from './quizOrder';
import type { Locale } from '@/lib/i18n';

export interface QuizProps {
  id: string;
  question: string;
  options: string[];
  /** índice (o índices, si hay varias correctas) de las opciones correctas, empezando en 0 */
  answer: number | number[];
  /** explicación general que aparece al acertar (y tras fallar dos veces) */
  explanation?: string;
  /** por qué cada opción es correcta o incorrecta (mismo orden que options) */
  optionNotes?: string[];
  hints?: string[];
  title?: string;
  difficulty?: 1 | 2 | 3;
  locale?: Locale;
}

const LETTERS = 'ABCDEFGH';

export default function Quiz({ id, question, options, answer, explanation, optionNotes, hints, title, difficulty, locale = 'es' }: QuizProps) {
  const correctSet = new Set(Array.isArray(answer) ? answer : [answer]);
  // English translations can contain references to option positions that the Spanish detector does not recognise.
  const order = locale === 'en' ? options.map((_, i) => i) : quizOptionOrder(id, question, options, [...(optionNotes ?? []), explanation ?? '', ...(hints ?? [])]);
  const multi = correctSet.size > 1;
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [checked, setChecked] = useState<null | boolean>(null);
  const [fails, setFails] = useState(0);
  const record = useExerciseRecord(id);

  const toggle = (i: number) => {
    if (checked === true) return;
    setChecked(null);
    setSelected((prev) => {
      const next = new Set(multi ? prev : []);
      if (prev.has(i) && multi) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const check = () => {
    const ok = selected.size === correctSet.size && [...selected].every((i) => correctSet.has(i));
    setChecked(ok);
    if (!ok) setFails((f) => f + 1);
    record.save(ok);
  };

  const reset = () => {
    setSelected(new Set());
    setChecked(null);
  };

  const solved = checked === true || record.solvedBefore;
  const revealAll = checked === true || fails >= 2;

  return (
    <ExerciseShell kind="quiz" id={id} title={title} difficulty={difficulty} solved={solved} locale={locale}>
      <RichText text={question} as="div" className={s.prompt} />
      {multi && <p className={s.stepPrompt}>{locale === 'en' ? 'More than one answer may be correct.' : 'Puede haber varias respuestas correctas.'}</p>}
      <ul className={`${s.options} ${multi ? s.multi : ''}`} role={multi ? 'group' : 'radiogroup'}>
        {order.map((i, displayIndex) => {
          const opt = options[i];
          const isSel = selected.has(i);
          const result = checked !== null && isSel ? (correctSet.has(i) ? 'correct' : 'wrong') : checked === true && correctSet.has(i) ? 'correct' : undefined;
          return (
            <li key={i}>
              <button
                type="button"
                className={s.option}
                data-selected={isSel || undefined}
                data-result={result}
                onClick={() => toggle(i)}
                disabled={checked === true}
                role={multi ? 'checkbox' : 'radio'}
                aria-checked={isSel}
              >
                <span className={s.marker}>{LETTERS[displayIndex]}</span>
                <span>
                  <RichText text={opt} />
                  {optionNotes?.[i] && checked !== null && (isSel || revealAll) && (
                    <RichText text={optionNotes[i]} as="span" className={s.optionNote} />
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className={s.actions}>
        <button type="button" className={s.check} onClick={check} disabled={selected.size === 0 || checked !== null}>
          {locale === 'en' ? 'Check' : 'Comprobar'}
        </button>
        {checked === false && (
          <button type="button" className={s.secondary} onClick={reset}>
            <RotateCcw size={14} aria-hidden="true" /> {locale === 'en' ? 'Try again' : 'Intentar de nuevo'}
          </button>
        )}
      </div>
      <Feedback locale={locale} state={checked === null ? null : checked ? 'correct' : 'wrong'}>
        {checked && explanation && <RichText text={explanation} as="div" />}
        {checked === false && fails >= 2 && explanation && <RichText text={explanation} as="div" />}
        {checked === false && fails < 2 && !hints?.length && (locale === 'en' ? 'Review your reasoning and try again.' : 'Revisa tu razonamiento e inténtalo otra vez.')}
      </Feedback>
      {checked !== true && <Hints hints={hints} locale={locale} />}
    </ExerciseShell>
  );
}
