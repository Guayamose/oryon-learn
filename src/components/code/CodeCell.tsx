import { useCallback, useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import { Play, Square, RotateCcw, Copy, Check, Cpu, Globe, Undo2, Loader2, ChevronRight } from 'lucide-react';
import { createEditor, setDoc } from './editor';
import { OutputView } from './OutputView';
import { getSession, LabUnavailableError, warmupPyodide } from '@/lib/runtime/sessions';
import { registerCell, runPrerequisites } from '@/lib/runtime/cell-registry';
import { useRuntime } from '@/lib/runtime/store';
import type { RunEvent, Runtime } from '@/lib/runtime/types';
import type { Locale } from '@/lib/i18n';
import styles from './CodeCell.module.css';

export interface CodeCellProps {
  code: string;
  cellIndex: string | number;
  runtime?: Runtime;
  id?: string;
  title?: string;
  hidden?: string | boolean;
  autorun?: string | boolean;
  readonly?: string | boolean;
  locale?: Locale;
}

const truthy = (v: unknown) => v === true || v === 'true';

/** Celda de Python ejecutable con semántica de notebook (sesión compartida por la lección). */
export default function CodeCell(props: CodeCellProps) {
  const locale = props.locale ?? 'es';
  const runtime: Runtime = props.runtime === 'local' ? 'local' : 'pyodide';
  const index = Number(props.cellIndex);
  const hidden = truthy(props.hidden);
  const editorHost = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const codeRef = useRef(props.code);
  const ranRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const preparingRef = useRef(false);
  const [execCount, setExecCount] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const pyState = useRuntime((s) => s.pyodide);
  const lab = useRuntime((s) => s.lab);

  const execute = useCallback(async (): Promise<boolean> => {
    ranRef.current = false;
    setNotice(null);
    let session;
    try {
      session = getSession(runtime);
    } catch (e) {
      if (e instanceof LabUnavailableError) setNotice(locale === 'en' ? 'The local lab is not connected. Start it with npm run lab.' : e.message);
      return false;
    }
    setRunning(true);
    setEvents([]);
    const t0 = performance.now();
    try {
      const outcome = await session.run({ code: codeRef.current, onEvent: (ev) => setEvents((prev) => [...prev, ev]) });
      if (outcome.cancelled) {
        setNotice(locale === 'en' ? 'Execution stopped. The session has been restarted.' : 'Ejecución detenida: la sesión se ha reiniciado.');
        return false;
      }
      ranRef.current = outcome.ok;
      setExecCount((n) => (n ?? 0) + 1);
      return outcome.ok;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : locale === 'en' ? 'Could not run the cell. Try again.' : 'No se ha podido ejecutar la celda. Inténtalo de nuevo.');
      return false;
    } finally {
      setElapsed(performance.now() - t0);
      setRunning(false);
    }
  }, [runtime, locale]);

  const runWithPrereqs = useCallback(async () => {
    if (running || preparingRef.current) return;
    preparingRef.current = true; setPreparing(true);
    setNotice(locale === 'en' ? 'Preparing earlier cells…' : 'Preparando las celdas anteriores…');
    try {
      const ok = await runPrerequisites(index, runtime);
      if (!ok) { setNotice(locale === 'en' ? 'An earlier cell failed. Check it before running this cell.' : 'Una celda anterior ha fallado. Revísala antes de ejecutar esta.'); return; }
      await execute();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : locale === 'en' ? 'Could not prepare the earlier cells.' : 'No se han podido preparar las celdas anteriores.');
    } finally { preparingRef.current = false; setPreparing(false); }
  }, [execute, index, runtime, running, locale]);

  useEffect(() => {
    return registerCell({ index, runtime, run: execute, hasRun: () => ranRef.current, getEl: () => rootRef.current });
  }, [execute, index, runtime]);

  useEffect(() => {
    const onReset = (e: Event) => {
      if ((e as CustomEvent).detail === runtime) {
        ranRef.current = false;
        setExecCount(null);
      }
    };
    window.addEventListener('atlas:session-reset', onReset);
    return () => window.removeEventListener('atlas:session-reset', onReset);
  }, [runtime]);

  useEffect(() => {
    if (hidden || !editorHost.current) return;
    const view = createEditor({
      parent: editorHost.current,
      doc: props.code,
      readOnly: truthy(props.readonly),
      onRun: () => runRef.current(),
      onChange: (doc) => {
        codeRef.current = doc;
        setDirty(doc !== props.code);
      },
    });
    viewRef.current = view;
    setMounted(true);
    return () => view.destroy();
  }, [hidden, props.code, props.readonly]);

  const runRef = useRef(runWithPrereqs);
  runRef.current = runWithPrereqs;

  // calienta Pyodide cuando la celda se acerca a la pantalla, y ejecuta las celdas autorun
  useEffect(() => {
    if (runtime !== 'pyodide' || !rootRef.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          warmupPyodide(props.code);
          if (truthy(props.autorun) && !ranRef.current) runRef.current();
          io.disconnect();
        }
      },
      { rootMargin: '600px 0px' },
    );
    io.observe(rootRef.current);
    return () => io.disconnect();
  }, [runtime, props.autorun]);

  const stop = async () => {
    try {
      await getSession(runtime).interrupt();
    } catch {
      /* sin sesión */
    }
  };

  const restart = async () => {
    try {
      await getSession(runtime).restart();
    } catch {
      /* sin sesión */
    }
    setEvents([]);
  };

  const copy = async () => {
    await navigator.clipboard.writeText(codeRef.current);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const resetCode = () => {
    if (viewRef.current) setDoc(viewRef.current, props.code);
  };

  const labMissing = runtime === 'local' && lab.state !== 'connected';
  const loadingMsg = runtime === 'pyodide' && running && pyState.state === 'loading' ? (locale === 'en' ? 'Loading Python…' : pyState.message) : null;

  if (hidden) {
    return (
      <div ref={rootRef} className={styles.hiddenCell}>
        <button type="button" className={styles.hiddenToggle} onClick={() => setShowHidden((v) => !v)} aria-expanded={showHidden}>
          <ChevronRight size={14} className={showHidden ? styles.rot : undefined} aria-hidden="true" />
          {locale === 'en' ? 'Setup code' : 'Código de preparación'} {ranRef.current ? (locale === 'en' ? '(run)' : '(ejecutado)') : (locale === 'en' ? '(runs automatically)' : '(se ejecuta automáticamente)')}
        </button>
        {showHidden && <pre className={styles.hiddenCode}>{props.code}</pre>}
        <OutputView events={events.filter((e) => e.type === 'error')} locale={locale} />
      </div>
    );
  }

  return (
    <div ref={rootRef} className={styles.cell} data-runtime={runtime} data-running={running || undefined} id={props.id}>
      <div className={styles.toolbar}>
        <span className={styles.count} aria-label={locale === 'en' ? 'Execution number' : 'Número de ejecución'}>
          [{running ? '*' : (execCount ?? ' ')}]
        </span>
        <span className={styles.title}>{props.title ?? 'Python'}</span>
        <span className={styles.runtime} data-kind={runtime} title={locale === 'en' ? (runtime === 'local' ? 'Runs in your local lab (PyTorch + CUDA)' : 'Runs in your browser (Pyodide)') : (runtime === 'local' ? 'Se ejecuta en tu laboratorio local (PyTorch + CUDA)' : 'Se ejecuta en tu navegador (Pyodide)')}>
          {runtime === 'local' ? <Cpu size={12} aria-hidden="true" /> : <Globe size={12} aria-hidden="true" />}
          {runtime === 'local' ? (locale === 'en' ? 'Local GPU' : 'GPU local') : locale === 'en' ? 'Browser' : 'Navegador'}
        </span>
        <span className={styles.spacer} />
        {dirty && (
          <button type="button" className={styles.tool} onClick={resetCode} title={locale === 'en' ? 'Restore original code' : 'Restaurar el código original'}>
            <Undo2 size={14} aria-hidden="true" />
            <span className="visually-hidden">{locale === 'en' ? 'Restore' : 'Restaurar'}</span>
          </button>
        )}
        <button type="button" className={styles.tool} onClick={copy} title={locale === 'en' ? 'Copy code' : 'Copiar código'}>
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          <span className="visually-hidden">{locale === 'en' ? 'Copy' : 'Copiar'}</span>
        </button>
        <button type="button" className={styles.tool} onClick={restart} title={locale === 'en' ? 'Restart the Python session for this lesson' : 'Reiniciar la sesión de Python de esta lección'}>
          <RotateCcw size={14} aria-hidden="true" />
          <span className="visually-hidden">{locale === 'en' ? 'Restart session' : 'Reiniciar sesión'}</span>
        </button>
        {running ? (
          <button type="button" className={styles.stop} onClick={stop} title={locale === 'en' ? 'Stop' : 'Detener'}>
            <Square size={13} fill="currentColor" aria-hidden="true" />
            {locale === 'en' ? 'Stop' : 'Detener'}
          </button>
        ) : preparing ? (
          <button type="button" className={styles.run} disabled><Loader2 size={13} className={styles.spin} aria-hidden="true" /> {locale === 'en' ? 'Preparing…' : 'Preparando…'}</button>
        ) : (
          <button type="button" className={styles.run} onClick={runWithPrereqs} disabled={labMissing} title={locale === 'en' ? 'Run (Shift+Enter)' : 'Ejecutar (Mayús+Intro)'}>
            <Play size={13} fill="currentColor" aria-hidden="true" />
            {locale === 'en' ? 'Run' : 'Ejecutar'}
          </button>
        )}
      </div>
      <div ref={editorHost} className={styles.editor}>
        {!mounted && <pre className={styles.fallback}><code>{props.code.replace(/\r\n?/g, '\n')}</code></pre>}
      </div>
      {(notice || loadingMsg || labMissing) && (
        <div className={styles.notice}>
          {loadingMsg ? (
            <>
              <Loader2 size={14} className={styles.spin} aria-hidden="true" />
              <span>{loadingMsg}</span>
            </>
          ) : labMissing ? (
            <span>
              {locale === 'en' ? <>This cell needs the local lab (PyTorch with your GPU). Start it with <code>npm run lab</code> and open the connection link.</> : <>Esta celda necesita el laboratorio local (PyTorch con tu GPU). Arráncalo con <code>npm run lab</code> y abre el enlace de conexión.</>}
            </span>
          ) : (
            <span>{notice}</span>
          )}
        </div>
      )}
      <OutputView events={events} locale={locale} />
      {elapsed !== null && !running && events.length > 0 && (
        <div className={styles.timing}>{elapsed < 1000 ? `${Math.round(elapsed)} ms` : `${(elapsed / 1000).toFixed(1)} s`}</div>
      )}
    </div>
  );
}
