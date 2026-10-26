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
}

export default function CodeExercise(props: CodeExerciseProps) {
  const { id, prompt, starter, tests, solution, hints, title, difficulty } = props;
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
  const record = useExerciseRecord(id);
  const py = useRuntime((st) => st.pyodide);
  const storageKey = `atlas-code:${id}`;

  useEffect(() => {
    if (!host.current) return;
    let initial = starter;
    try {
      initial = localStorage.getItem(storageKey) ?? starter;
    } catch {
      /* sin almacenamiento */
    }
    code.current = initial;
    const v = createEditor({
      parent: host.current,
      doc: initial,
      onRun: () => submitRef.current(),
      onChange: (doc) => {
        code.current = doc;
        try {
          localStorage.setItem(storageKey, doc);
        } catch {
          /* sin almacenamiento */
        }
      },
    });
    view.current = v;
    setMounted(true);
    if (runtime === 'pyodide') warmupPyodide(`${starter}\n${tests}`);
    return () => v.destroy();
  }, [starter, storageKey, runtime]);

  const submit = async () => {
    if (running) return;
    setNotice(null);
    let session;
    try {
      session = getSession(runtime);
    } catch (e) {
      if (e instanceof LabUnavailableError) setNotice(e.message);
      return;
    }
    setRunning(true);
    setEvents([]);
    setResults(null);
    // las celdas de la lección anteriores al ejercicio preparan el contexto (datos, imports)
    await runCellsBefore(host.current, runtime);
    const outcome = await session.run({ code: code.current, tests, onEvent: (e) => setEvents((p) => [...p, e]) });
    setRunning(false);
    if (outcome.cancelled) return;
    const ok = outcome.ok && !!outcome.tests?.length && outcome.tests.every((t) => t.ok);
    setResults(outcome.tests ?? null);
    setPassed(ok);
    setAttempts((a) => a + 1);
    record.save(ok);
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  const solved = passed === true || record.solvedBefore;
  const loading = running && runtime === 'pyodide' && py.state === 'loading';

  return (
    <ExerciseShell kind="code" id={id} title={title} difficulty={difficulty} solved={solved}>
      <RichText text={prompt} as="div" className={s.prompt} />
      <div className={s.codeBox}>
        <div ref={host}>{!mounted && <pre className={s.fallback}>{starter}</pre>}</div>
        <OutputView events={events} />
      </div>
      <div className={s.actions}>
        <button type="button" className={s.check} onClick={submit} disabled={running}>
          {running ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}
          {running ? (loading ? 'Cargando Python…' : 'Comprobando…') : 'Ejecutar tests'}
        </button>
        <button type="button" className={s.secondary} onClick={() => view.current && setDoc(view.current, starter)}>
          <Undo2 size={14} aria-hidden="true" /> Restaurar
        </button>
        <span className={s.preview}>Mayús+Intro para ejecutar</span>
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
      <Feedback state={passed === null ? null : passed ? 'correct' : 'wrong'}>
        {passed ? 'Todos los tests pasan.' : results?.length ? `${results.filter((r) => r.ok).length} de ${results.length} tests pasan.` : 'El código no se ha ejecutado correctamente.'}
      </Feedback>
      {!passed && <Hints hints={hints} />}
      {solution && (passed || attempts >= 2) && (
        <Solution label={passed ? 'Comparar con la solución de referencia' : 'Ver solución'}>
          <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.8rem', whiteSpace: 'pre-wrap' }}>{solution}</pre>
        </Solution>
      )}
    </ExerciseShell>
  );
}
