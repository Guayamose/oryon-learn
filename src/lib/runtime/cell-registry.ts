import type { Runtime } from './types';

/**
 * Registro de celdas de la página para la semántica de notebook: al ejecutar una celda (o un ejercicio
 * de código), se ejecutan antes las celdas anteriores del mismo runtime que aún no se han ejecutado.
 */
export interface CellHandle {
  index: number;
  runtime: Runtime;
  /** ejecuta la celda mostrando su salida; devuelve si terminó bien */
  run: () => Promise<boolean>;
  hasRun: () => boolean;
  getEl: () => HTMLElement | null;
}

const cells = new Map<number, CellHandle>();

export function registerCell(h: CellHandle) {
  cells.set(h.index, h);
  return () => {
    if (cells.get(h.index) === h) cells.delete(h.index);
  };
}

function precedes(a: HTMLElement | null, b: HTMLElement | null): boolean {
  if (!a || !b) return false;
  return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
}

function pending(filter: (c: CellHandle) => boolean): CellHandle[] {
  return [...cells.values()].filter((c) => !c.hasRun() && filter(c)).sort((a, b) => a.index - b.index);
}

async function runAll(list: CellHandle[]): Promise<boolean> {
  for (const c of list) {
    const ok = await c.run();
    if (!ok) return false;
  }
  return true;
}

/** Ejecuta, en orden, las celdas anteriores (por índice) pendientes. Devuelve false si alguna falla. */
export function runPrerequisites(index: number, runtime: Runtime): Promise<boolean> {
  return runAll(pending((c) => c.index < index && c.runtime === runtime));
}

/** Igual, pero para un elemento cualquiera de la página (ejercicios): celdas situadas antes en el documento. */
export function runCellsBefore(el: HTMLElement | null, runtime: Runtime): Promise<boolean> {
  return runAll(pending((c) => c.runtime === runtime && precedes(c.getEl(), el)));
}

export function pendingBefore(index: number, runtime: Runtime): number {
  return pending((c) => c.index < index && c.runtime === runtime).length;
}
