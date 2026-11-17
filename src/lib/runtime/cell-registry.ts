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
const registrationListeners = new Set<() => void>();

export function registerCell(h: CellHandle) {
  cells.set(h.index, h);
  for (const notify of registrationListeners) notify();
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

/** Espera los handles de las celdas presentes en HTML, no solo las ya hidratadas. */
async function waitForRegistration(runtime: Runtime, include: (el: HTMLElement, index: number) => boolean): Promise<void> {
  const expected = Array.from(document.querySelectorAll<HTMLElement>('[data-atlas-cell-index][data-atlas-cell-runtime]'))
    .filter((el) => el.dataset.atlasCellRuntime === runtime)
    .map((el) => ({ el, index: Number(el.dataset.atlasCellIndex) }))
    .filter(({ el, index }) => Number.isFinite(index) && include(el, index));
  if (new Set(expected.map(({ index }) => index)).size !== expected.length) throw new Error('Hay índices de celdas duplicados. Recarga la página.');
  await new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      if (!expected.every(({ el, index }) => {
        const handle = cells.get(index), root = handle?.getEl();
        return handle?.runtime === runtime && !!root && el.contains(root);
      })) return;
      clearTimeout(timer); registrationListeners.delete(check); resolve();
    };
    registrationListeners.add(check);
    timer = setTimeout(() => {
      registrationListeners.delete(check);
      reject(new Error('No se han cargado todas las celdas anteriores. Recarga la página e inténtalo de nuevo.'));
    }, 15000);
    check();
  });
}

/** Espera registro y ejecuta, en orden, las celdas anteriores pendientes. */
export async function runPrerequisites(index: number, runtime: Runtime): Promise<boolean> {
  await waitForRegistration(runtime, (_el, i) => i < index);
  return runAll(pending((c) => c.index < index && c.runtime === runtime));
}

/** Igual para un elemento cualquiera de la página, como un ejercicio. */
export async function runCellsBefore(el: HTMLElement | null, runtime: Runtime): Promise<boolean> {
  if (!el) throw new Error('El ejercicio todavía no está listo. Inténtalo de nuevo.');
  await waitForRegistration(runtime, (wrapper) => precedes(wrapper, el));
  return runAll(pending((c) => c.runtime === runtime && precedes(c.getEl(), el)));
}

export function pendingBefore(index: number, runtime: Runtime): number {
  return pending((c) => c.index < index && c.runtime === runtime).length;
}
