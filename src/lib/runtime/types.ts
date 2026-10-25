export type Runtime = 'pyodide' | 'local';

/** Salidas que produce una ejecución, en orden de llegada. */
export type RunEvent =
  | { type: 'stream'; name: 'stdout' | 'stderr'; text: string }
  | { type: 'image'; mime: 'image/png' | 'image/svg+xml'; data: string }
  | { type: 'html'; html: string }
  | { type: 'text'; text: string }
  | { type: 'error'; ename: string; evalue: string; traceback: string };

export interface TestResult {
  name: string;
  ok: boolean;
  message: string;
}

export interface RunOutcome {
  ok: boolean;
  /** resultados de tests cuando la ejecución es de un ejercicio */
  tests?: TestResult[];
  /** la ejecución se canceló (sesión reiniciada o detenida) */
  cancelled?: boolean;
}

export interface RunRequest {
  code: string;
  onEvent: (e: RunEvent) => void;
  /** código de tests (funciones test_*) a ejecutar tras el código */
  tests?: string;
}

export interface Session {
  runtime: Runtime;
  run(req: RunRequest): Promise<RunOutcome>;
  /** detiene la ejecución en curso; en Pyodide implica reiniciar la sesión */
  interrupt(): Promise<void>;
  restart(): Promise<void>;
}
