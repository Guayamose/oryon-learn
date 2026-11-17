import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerCell, runPrerequisites, runCellsBefore } from '../../src/lib/runtime/cell-registry';

type Runtime = 'pyodide' | 'local';
class FakeElement {
  dataset: { atlasCellIndex: string; atlasCellRuntime: Runtime };
  constructor(readonly index: number, readonly runtime: Runtime, readonly position: number) {
    this.dataset = { atlasCellIndex: String(index), atlasCellRuntime: runtime };
  }
  compareDocumentPosition(other: FakeElement) { return this.position < other.position ? 4 : 2; }
  contains(other: FakeElement) { return other === this; }
}
const html = (el: FakeElement) => el as unknown as HTMLElement;
let elements: FakeElement[], cleanups: (() => void)[], calls: number[];
function install(el: FakeElement, ok = true) {
  let ran = false;
  cleanups.push(registerCell({ index: el.index, runtime: el.runtime, getEl: () => html(el),
    hasRun: () => ran, run: async () => { calls.push(el.index); ran = ok; return ok; } }));
}
beforeEach(() => {
  elements=[]; cleanups=[]; calls=[];
  vi.stubGlobal('Node', { DOCUMENT_POSITION_FOLLOWING: 4 });
  vi.stubGlobal('document', { querySelectorAll: () => elements });
});
afterEach(() => { for (const clean of cleanups) clean(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('registro de celdas', () => {
  it('espera registro tardío, ejecuta en orden y no espera otro runtime', async () => {
    const a=new FakeElement(1,'pyodide',1), b=new FakeElement(2,'pyodide',2), other=new FakeElement(3,'local',3);
    elements=[a,b,other]; install(b);
    let finished=false; const run=runPrerequisites(4,'pyodide').then(v=>{finished=true;return v});
    await Promise.resolve(); expect(finished).toBe(false); expect(calls).toEqual([]);
    install(a); expect(await run).toBe(true); expect(calls).toEqual([1,2]);
    expect(await runPrerequisites(4,'pyodide')).toBe(true); expect(calls).toEqual([1,2]);
  });

  it('para un ejercicio espera solo las celdas anteriores del mismo runtime', async () => {
    const a=new FakeElement(1,'pyodide',1), b=new FakeElement(2,'pyodide',2), other=new FakeElement(3,'local',2), after=new FakeElement(4,'pyodide',5);
    const host=new FakeElement(99,'pyodide',4); elements=[a,b,other,after]; install(a);
    let finished=false; const run=runCellsBefore(html(host),'pyodide').then(v=>{finished=true;return v});
    await Promise.resolve(); expect(finished).toBe(false); expect(calls).toEqual([]);
    install(b); expect(await run).toBe(true); expect(calls).toEqual([1,2]);
  });

  it('detiene la cadena cuando un prerrequisito falla', async () => {
    const a=new FakeElement(1,'pyodide',1), b=new FakeElement(2,'pyodide',2);
    elements=[a,b];install(a,false);install(b);
    expect(await runPrerequisites(3,'pyodide')).toBe(false);expect(calls).toEqual([1]);
  });

  it('no confunde un handle anterior con el wrapper actual del mismo índice', async () => {
    const old=new FakeElement(1,'pyodide',1), current=new FakeElement(1,'pyodide',1);
    elements=[current];install(old);
    let finished=false;const run=runPrerequisites(2,'pyodide').then(v=>{finished=true;return v});
    await Promise.resolve();expect(finished).toBe(false);expect(calls).toEqual([]);
    install(current);expect(await run).toBe(true);expect(calls).toEqual([1]);
  });

  it('notifica un tiempo de espera agotado en vez de saltar una celda', async () => {
    vi.useFakeTimers();elements=[new FakeElement(1,'pyodide',1)];
    const assertion=expect(runPrerequisites(2,'pyodide')).rejects.toThrow('No se han cargado todas las celdas anteriores');
    await vi.advanceTimersByTimeAsync(15000);await assertion;expect(calls).toEqual([]);
  });

  it('rechaza índices duplicados de wrappers', async () => {
    elements=[new FakeElement(1,'pyodide',1),new FakeElement(1,'pyodide',2)];
    await expect(runPrerequisites(2,'pyodide')).rejects.toThrow('índices de celdas duplicados');
  });
});
