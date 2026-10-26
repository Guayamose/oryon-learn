import type { RunOutcome, RunRequest, Session, TestResult, RunEvent } from './types';
import { effectiveTheme, useRuntime } from './store';

type Pending = { onEvent: (e: RunEvent) => void; resolve: (o: RunOutcome) => void };

/** Sesión de Python en el navegador (Pyodide en un Web Worker). */
export class PyodideSession implements Session {
  readonly runtime = 'pyodide' as const;
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('./pyodide.worker.ts', import.meta.url), { type: 'module', name: 'atlas-pyodide' });
    w.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === 'status') {
        const busy = this.pending.size > 0 && m.state === 'ready';
        useRuntime.getState().setPyodide(busy ? 'busy' : m.state, m.message);
      } else if (m.type === 'event') {
        this.pending.get(m.id)?.onEvent(m.event);
      } else if (m.type === 'done') {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        p?.resolve({ ok: m.ok, tests: m.tests as TestResult[] | undefined });
        if (this.pending.size === 0) useRuntime.getState().setPyodide('ready');
      }
    };
    w.onerror = (e) => {
      useRuntime.getState().setPyodide('error', e.message);
    };
    this.worker = w;
    w.postMessage({ type: 'init' });
    return w;
  }

  private preloaded = new Set<string>();

  /** Arranca Python en segundo plano (por ejemplo, cuando la celda entra en pantalla) y precarga sus importaciones. */
  warmup(code?: string) {
    const w = this.ensureWorker();
    if (code && !this.preloaded.has(code)) {
      this.preloaded.add(code);
      w.postMessage({ type: 'preload', code });
    }
  }

  run(req: RunRequest): Promise<RunOutcome> {
    const w = this.ensureWorker();
    const id = this.nextId++;
    useRuntime.getState().setPyodide('busy');
    return new Promise((resolve) => {
      this.pending.set(id, { onEvent: req.onEvent, resolve });
      w.postMessage({ type: 'run', id, code: req.code, tests: req.tests, theme: effectiveTheme() });
    });
  }

  /** Pyodide no se puede interrumpir sin aislamiento entre orígenes: se termina el worker. */
  async interrupt() {
    await this.restart();
  }

  async restart() {
    this.worker?.terminate();
    this.worker = null;
    for (const p of this.pending.values()) p.resolve({ ok: false, cancelled: true });
    this.pending.clear();
    useRuntime.getState().setPyodide('idle');
    window.dispatchEvent(new CustomEvent('atlas:session-reset', { detail: 'pyodide' }));
  }
}
