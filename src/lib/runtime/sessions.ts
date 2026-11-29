import { PyodideSession } from './pyodide-session';
import { JupyterSession } from './jupyter-session';
import { readLabConfig, useRuntime, type LabConfig } from './store';
import type { Runtime, Session } from './types';

let pyodide: PyodideSession | null = null;
let local: JupyterSession | null = null;
let localConfig: LabConfig | null = null;
const sameConfig = (a: LabConfig, b: LabConfig) => a.url === b.url && a.token === b.token;

function discardLocalSession() {
  const previous = local;
  local = null;
  localConfig = null;
  previous?.shutdown();
  if (previous && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('atlas:session-reset', { detail: 'local' }));
}

useRuntime.subscribe((state, previous) => {
  if (state.lab.config === previous.lab.config || !local) return;
  const config = readLabConfig();
  if (!config || !localConfig || !sameConfig(config, localConfig)) discardLocalSession();
});

export class LabUnavailableError extends Error {
  constructor() {
    super('El laboratorio local no está conectado. Arráncalo con: npm run lab');
  }
}

/** Sesión compartida por todas las celdas de la página para ese runtime. */
export function getSession(runtime: Runtime): Session {
  if (runtime === 'pyodide') {
    pyodide ??= new PyodideSession();
    return pyodide;
  }
  const cfg = readLabConfig();
  if (!cfg) {
    discardLocalSession();
    throw new LabUnavailableError();
  }
  if (!local || local.isDisposed || !localConfig || !sameConfig(cfg, localConfig)) {
    discardLocalSession();
    localConfig = { ...cfg };
    local = new JupyterSession(localConfig);
  }
  return local;
}

/** Precalienta Pyodide; si se pasa el código de una celda, precarga también sus paquetes. */
export function warmupPyodide(code?: string) {
  pyodide ??= new PyodideSession();
  pyodide.warmup(code);
}
