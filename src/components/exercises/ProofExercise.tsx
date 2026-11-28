import { useState } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { RichText } from '@/components/math/Tex';
import { ExerciseShell, Feedback, Hints, useExerciseRecord, exerciseStyles as s } from './shared';
import { quizOptionOrder } from './quizOrder';
import type { Locale } from '@/lib/i18n';

export interface ProofStep {
  /** pregunta que guía el paso, por ejemplo "¿Qué propiedad usamos ahora?" */
  prompt?: string;
  options: string[];
  answer: number;
  /** explicación por opción (por qué cada una es o no el paso correcto) */
  optionNotes?: string[];
  /** cómo queda escrito el paso en la demostración (por defecto, la opción correcta) */
  written?: string;
}

export interface ProofExerciseProps {
  id: string;
  /** enunciado a demostrar */
  statement: string;
  /** planteamiento inicial (hipótesis, qué hay que probar) */
  setup?: string;
  steps: ProofStep[];
  /** cierre de la demostración */
  conclusion?: string;
  hints?: string[];
  title?: string;
  difficulty?: 1 | 2 | 3;
  locale?: Locale;
}

/** Demostración guiada: el usuario construye la prueba eligiendo el paso siguiente correcto. */
export default function ProofExercise({ id, statement, setup, steps, conclusion, hints, title, difficulty, locale = 'es' }: ProofExerciseProps) {
  const [current, setCurrent] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const record = useExerciseRecord(id);
  const finished = current >= steps.length;
  const step = steps[current];

  const pick = (i: number) => {
    if (!step || picked === step.answer) return;
    setPicked(i);
    if (i === step.answer) {
      setTimeout(() => {
        const next = current + 1;
        setCurrent(next);
        setPicked(null);
        if (next >= steps.length) record.save(true);
      }, 650);
    } else {
      setMistakes((m) => m + 1);
    }
  };

  const restart = () => {
    setCurrent(0);
    setPicked(null);
    setMistakes(0);
  };

  return (
    <ExerciseShell kind="proof" id={id} title={title} difficulty={difficulty} solved={finished || record.solvedBefore} locale={locale}>
      <div className={s.prompt}>
        <strong>{locale === 'en' ? 'Prove: ' : 'Demuestra: '}</strong>
        <RichText text={statement} />
      </div>
      <div className={s.proofSoFar}>
        {setup && (
          <div className={s.proofStep}>
            <span className={s.stepNum}>0</span>
            <RichText text={setup} as="div" />
          </div>
        )}
        {steps.slice(0, current).map((st, i) => (
          <div key={i} className={s.proofStep}>
            <span className={s.stepNum}>{i + 1}</span>
            <RichText text={st.written ?? st.options[st.answer]} as="div" />
          </div>
        ))}
        {finished && conclusion && (
          <div className={s.proofStep}>
            <span className={s.stepNum}>∎</span>
            <RichText text={conclusion} as="div" />
          </div>
        )}
        {!setup && current === 0 && <span className={s.preview}>{locale === 'en' ? 'The proof will appear here as you work.' : 'La demostración se irá escribiendo aquí.'}</span>}
      </div>

      {!finished && step && (
        <>
          <p className={s.stepPrompt}>
            {locale === 'en' ? `Step ${current + 1} of ${steps.length}. ` : `Paso ${current + 1} de ${steps.length}. `}{step.prompt ? <RichText text={step.prompt} /> : locale === 'en' ? 'What is the next valid step?' : '¿Cuál es el siguiente paso válido?'}
          </p>
          <ul className={s.options}>
            {quizOptionOrder(`${id}#${current}`, step.prompt ?? '', step.options, step.optionNotes ?? [], locale).map((i, displayIndex) => {
              const opt = step.options[i];
              const res = picked === i ? (i === step.answer ? 'correct' : 'wrong') : undefined;
              return (
                <li key={`${current}-${i}`}>
                  <button type="button" className={s.option} data-result={res} onClick={() => pick(i)}>
                    <span className={s.marker}>{'ABCDEFGH'[displayIndex]}</span>
                    <span>
                      <RichText text={opt} />
                      {res && step.optionNotes?.[i] && <RichText text={step.optionNotes[i]} as="span" className={s.optionNote} />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <Feedback locale={locale} state={picked === null ? null : picked === step.answer ? 'correct' : 'wrong'}>
            {picked !== null && picked !== step.answer && !step.optionNotes?.[picked] && (locale === 'en' ? 'That step does not follow from the previous one. Try another option.' : 'Ese paso no se sigue de lo anterior. Prueba otra opción.')}
          </Feedback>
          <Hints hints={hints} locale={locale} />
        </>
      )}

      {finished && (
        <div className={s.actions}>
          <span className={s.done}>
            <CheckCircle2 size={18} aria-hidden="true" />
            {locale === 'en' ? `Proof complete ${mistakes === 0 ? 'without mistakes' : `with ${mistakes} mistake${mistakes === 1 ? '' : 's'}`}.` : `Demostración completa ${mistakes === 0 ? 'sin errores' : `con ${mistakes} paso${mistakes > 1 ? 's' : ''} en falso`}.`}
          </span>
          <button type="button" className={s.secondary} onClick={restart}>
            <RotateCcw size={14} aria-hidden="true" /> {locale === 'en' ? 'Try again' : 'Repetir'}
          </button>
        </div>
      )}
    </ExerciseShell>
  );
}
