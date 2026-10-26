import { PyodideSession } from './pyodide-session';
import { JupyterSession } from './jupyter-session';
import { readLabConfig } from './store';
import type { Runtime, Session } from './types';

let pyodide: PyodideSession | null = null;
let local: JupyterSession | null = null;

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
  if (!cfg) throw new LabUnavailableError();
  local ??= new JupyterSession(cfg);
  return local;
}

/** Precalienta Pyodide; si se pasa el código de una celda, precarga también sus paquetes. */
export function warmupPyodide(code?: string) {
  pyodide ??= new PyodideSession();
  pyodide.warmup(code);
}
