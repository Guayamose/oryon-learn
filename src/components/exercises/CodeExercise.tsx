import { useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import { Play, CheckCircle2, XCircle, Undo2, Loader2 } from 'lucide-react';
import { RichText } from '@/components/math/Tex';
import { createEditor, setDoc } from '@/components/code/editor';
import { OutputView } from '@/components/code/OutputView';
import { getSession, LabUnavailableError, warmupPyodide } from '@/lib/runtime/sessions';
import { runCellsBefore } from '@/lib/runtime/cell-registry';
import { useRuntime } from '@/lib/runtime/store';
import type { RunEvent, Runtime, TestResult } from '@/lib/runtime/types';
import type { Locale } from '@/lib/i18n';
import { ExerciseShell, Feedback, Hints, Solution, useExerciseRecord, exerciseStyles as s } from './shared';

export interface CodeExerciseProps {
  id: string;
  prompt: string;
  /** código inicial que el usuario completa */
  starter: string;
  /** funciones test_* de Python (el docstring es el nombre visible del test) */
  tests: string;
  /** solución de referencia */
  solution?: string;
  hints?: string[];
  runtime?: Runtime;
  title?: string;
  difficulty?: 1 | 2 | 3;
  locale?: Locale;
}

export default function CodeExercise(props: CodeExerciseProps) {
  const { id, prompt, starter, tests, solution, hints, title, difficulty, locale = 'es' } = props;
  const draftError = locale === 'en' ? 'Could not save the draft. Copy your text before closing the page.' : 'No se ha podido guardar el borrador. Copia el texto antes de cerrar la página.';
  const conflictError = locale === 'en' ? 'Another tab changed this exercise. Your text was saved as a backup.' : 'Otra pestaña ha cambiado este ejercicio. Tu texto se ha guardado como copia de seguridad.';
  const runtime: Runtime = props.runtime === 'local' ? 'local' : 'pyodide';
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const code = useRef(starter);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [running, setRunning] = useState(false);
  const [passed, setPassed] = useState<null | boolean>(null);
  const [attempts, setAttempts] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [legacyDraft, setLegacyDraft] = useState<string | null>(null);
  const [conflictDrafts, setConflictDrafts] = useState<{ key: string; text: string }[]>([]);
  const [hasDraft, setHasDraft] = useState(false);
  const storageKey = useRef('');
  const persistDraft = useRef<(doc: string) => void>(() => {});
  const record = useExerciseRecord(id);
  const py = useRuntime((st) => st.pyodide);

  useEffect(() => {
    if (!host.current) return;
    const lessonId = host.current.closest<HTMLElement>('[data-lesson]')?.dataset.lesson;
    const scope = lessonId || `pagina:${window.location.pathname}`;
    const key = `atlas-code-v2:${encodeURIComponent(scope)}:${encodeURIComponent(id)}`;
    storageKey.current = key;
    let initial = starter;
    let lastSaved: string | null = null;
    const copyId = Array.from(crypto.getRandomValues(new Uint32Array(4)), (value) => value.toString(16).padStart(8, '0')).join('');
    const conflictKey = `${key}:conflicto:${copyId}`;
    let conflicted = false;
    try {
      const draft = localStorage.getItem(key);
      lastSaved = draft;
      initial = draft ?? starter;
      setHasDraft(draft !== null);
      // Las claves antiguas no identifican la lección y pueden ser ambiguas.
      setLegacyDraft(localStorage.getItem(`atlas-code:${id}`));
      const prefix = `${key}:conflicto:`;
      setConflictDrafts(Object.keys(localStorage).filter((savedKey) => savedKey.startsWith(prefix)).map((savedKey) => ({ key: savedKey, text: localStorage.getItem(savedKey) ?? '' })));
    } catch {
      /* sin almacenamiento */
    }
    code.current = initial;
    const save = (doc: string, backupBeforeWrite = false) => {
      try {
        const changedElsewhere = localStorage.getItem(key) !== lastSaved;
        if (backupBeforeWrite || conflicted || changedElsewhere) {
          localStorage.setItem(conflictKey, doc);
          setConflictDrafts((previous) => [...previous.filter((draft) => draft.key !== conflictKey), { key: conflictKey, text: doc }]);
        }
        if (conflicted || changedElsewhere) {
          conflicted = true;
          setNotice(conflictError);
          return;
        }
        localStorage.setItem(key, doc);
        lastSaved = doc;
        setNotice((previous) => previous === draftError ? null : previous);
      } catch {
        setNotice(draftError);
      }
    };
    persistDraft.current = (doc) => {
      if (navigator.locks) {
        void navigator.locks.request(`oryon-code:${key}`, () => save(doc)).catch(() => save(doc, true));
      } else save(doc, true);
    };
    const onExternalChange = (event: StorageEvent) => {
      if (event.key !== key || event.newValue === lastSaved || lastSaved === null) return;
      try {
        localStorage.setItem(conflictKey, code.current);
        setConflictDrafts((previous) => [...previous.filter((draft) => draft.key !== conflictKey), { key: conflictKey, text: code.current }]);
        conflicted = true;
        setNotice(conflictError);
      } catch {
        conflicted = true;
        setNotice(draftError);
      }
    };
    window.addEventListener('storage', onExternalChange);
    const v = createEditor({
      parent: host.current,
      doc: initial,
      onRun: () => submitRef.current(),
      onChange: (doc) => {
        code.current = doc;
        setHasDraft(true);
        persistDraft.current(doc);
      },
    });
    view.current = v;
    setMounted(true);
    if (runtime === 'pyodide') warmupPyodide(`${starter}\n${tests}`);
    return () => {
      window.removeEventListener('storage', onExternalChange);
      v.destroy();
    };
  }, [id, starter, runtime, draftError, conflictError]);

  const recoverLegacy = () => {
    if (!view.current || legacyDraft === null || hasDraft) return;
    try {
      if (localStorage.getItem(storageKey.current) !== null) {
        setHasDraft(true);
        setNotice(locale === 'en' ? 'This exercise already has a saved draft. Reload the page to see it.' : 'Este ejercicio ya tiene un borrador guardado. Recarga la página para verlo.');
        return;
      }
    } catch {
      /* sin almacenamiento: el borrador anterior no se elimina */
    }
    setDoc(view.current, legacyDraft);
    code.current = legacyDraft;
    setHasDraft(true);
    persistDraft.current(legacyDraft);
  };

  const submit = async () => {
    if (running) return;
    setNotice(null);
    let session;
    try {
      session = getSession(runtime);
    } catch (e) {
      if (e instanceof LabUnavailableError) setNotice(locale === 'en' ? 'The local lab is not connected. Start it with npm run lab.' : e.message);
      return;
    }
    setRunning(true);
    setEvents([]);
    setResults(null);
    // las celdas de la lección anteriores al ejercicio preparan el contexto (datos, imports)
    try {
      if (!await runCellsBefore(host.current, runtime)) {
        setRunning(false); setNotice(locale === 'en' ? 'An earlier cell failed. Check it before running the exercise.' : 'Una celda anterior ha fallado. Revísala antes de ejecutar el ejercicio.'); return;
      }
    } catch (error) {
      setRunning(false); setNotice(error instanceof Error ? error.message : locale === 'en' ? 'Could not prepare the earlier cells.' : 'No se han podido preparar las celdas anteriores.'); return;
    }
    try {
      const outcome = await session.run({ code: code.current, tests, onEvent: (e) => setEvents((p) => [...p, e]) });
      if (outcome.cancelled) return;
      const ok = outcome.ok && !!outcome.tests?.length && outcome.tests.every((t) => t.ok);
      setResults(outcome.tests ?? null);
      setPassed(ok);
      setAttempts((a) => a + 1);
      record.save(ok);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : locale === 'en' ? 'Could not run the exercise. Try again.' : 'No se ha podido ejecutar el ejercicio. Inténtalo de nuevo.');
    } finally {
      setRunning(false);
    }
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  const solved = passed === true || record.solvedBefore;
  const loading = running && runtime === 'pyodide' && py.state === 'loading';

  return (
    <ExerciseShell kind="code" id={id} title={title} difficulty={difficulty} solved={solved} locale={locale}>
      <RichText text={prompt} as="div" className={s.prompt} />
      <div className={s.codeBox}>
        <div ref={host}>{!mounted && <pre className={s.fallback}><code>{starter.replace(/\r\n?/g, '\n')}</code></pre>}</div>
        <OutputView events={events} locale={locale} />
      </div>
      {legacyDraft !== null && (
        <details className={s.hints}>
          <summary>{locale === 'en' ? 'View previously saved draft' : 'Ver borrador guardado anteriormente'}</summary>
          <p>{locale === 'en' ? 'This draft was saved without a lesson identifier and may belong to another exercise. Check its contents before restoring it.' : 'Este borrador se guardó sin identificar la lección y podría pertenecer a otro ejercicio. Comprueba su contenido antes de recuperarlo.'}</p>
          <pre style={{ maxHeight: '16rem', overflow: 'auto', whiteSpace: 'pre-wrap' }}>{legacyDraft}</pre>
          <button type="button" className={s.secondary} onClick={recoverLegacy} disabled={!mounted || hasDraft}>
            {locale === 'en' ? 'Restore in this exercise' : 'Recuperar en este ejercicio'}
          </button>
          {hasDraft && <p>{locale === 'en' ? 'This exercise already has its own draft. The previous draft remains available above.' : 'Este ejercicio ya tiene un borrador propio. El anterior sigue disponible arriba para consultarlo.'}</p>}
        </details>
      )}
      {conflictDrafts.length > 0 && (
        <details className={s.hints}>
          <summary>{locale === 'en' ? 'View backups' : 'Ver copias de seguridad'}</summary>
          <p>{locale === 'en' ? 'These backups contain saved versions of the exercise. If another tab changed it, reload to resume the main draft and copy any content you need.' : 'Estas copias conservan versiones guardadas del ejercicio. Si otra pestaña lo modificó, recarga para retomar el borrador principal y copia el contenido que necesites.'}</p>
          {conflictDrafts.map((draft) => <pre key={draft.key} style={{ maxHeight: '16rem', overflow: 'auto', whiteSpace: 'pre-wrap' }}>{draft.text}</pre>)}
        </details>
      )}
      <div className={s.actions}>
        <button type="button" className={s.check} onClick={submit} disabled={running}>
          {running ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}
          {locale === 'en' ? (running ? (loading ? 'Loading Python…' : 'Checking…') : 'Run tests') : (running ? (loading ? 'Cargando Python…' : 'Comprobando…') : 'Ejecutar tests')}
        </button>
        <button type="button" className={s.secondary} onClick={() => view.current && setDoc(view.current, starter)}>
          <Undo2 size={14} aria-hidden="true" /> {locale === 'en' ? 'Restore' : 'Restaurar'}
        </button>
        <span className={s.preview}>{locale === 'en' ? 'Shift+Enter to run' : 'Mayús+Intro para ejecutar'}</span>
      </div>
      {notice && <p className={s.preview}>{notice}</p>}
      {results && (
        <ul className={s.tests}>
          {results.map((t, i) => (
            <li key={i} className={s.test} data-ok={t.ok || undefined}>
              {t.ok ? <CheckCircle2 size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}
              <span>
                <RichText text={t.name} />
                {!t.ok && t.message && <div className={s.testMsg}>{t.message}</div>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Feedback locale={locale} state={passed === null ? null : passed ? 'correct' : 'wrong'}>
        {locale === 'en' ? (passed ? 'All tests pass.' : results?.length ? `${results.filter((r) => r.ok).length} of ${results.length} tests pass.` : 'The code did not run successfully.') : (passed ? 'Todos los tests pasan.' : results?.length ? `${results.filter((r) => r.ok).length} de ${results.length} tests pasan.` : 'El código no se ha ejecutado correctamente.')}
      </Feedback>
      {!passed && <Hints hints={hints} locale={locale} />}
      {solution && (passed || attempts >= 2) && (
        <Solution locale={locale} label={locale === 'en' ? (passed ? 'Compare with the reference solution' : 'Show solution') : (passed ? 'Comparar con la solución de referencia' : 'Ver solución')}>
          <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.8rem', whiteSpace: 'pre-wrap' }}>{solution}</pre>
        </Solution>
      )}
    </ExerciseShell>
  );
}
