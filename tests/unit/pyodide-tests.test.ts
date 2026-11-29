import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import workerSource from '@/lib/runtime/pyodide.worker.ts?raw';

/** Ejecuta el worker real con la API de Python simulada; no descarga ni ejecuta código en servicios. */
function workerHarness(results: { name: string; ok: boolean }[] = [{ name: 'current', ok: true }], clearFailureAt = 0) {
  const messages: { type: string; ok?: boolean; id?: number; state?: string }[] = [], names = new Set<string>();
  let clears = 0;
  const py = {
    loadPackagesFromImports: async () => {},
    globals: { get(name: string) {
      if (name === '_atlas_clear_tests') return () => { clears++; if (clears === clearFailureAt) throw new Error('cleanup failed'); names.clear(); };
      if (name === '_atlas_run_tests') return () => ({ toJs: () => results });
      if (name === '_atlas_run') return async (code: string) => {
        if (code === 'broken-tests') names.add('test_previous');
        return { toJs: () => ({ ok: code !== 'broken-tests' && code !== 'broken-code', error: { ename: 'MockError', evalue: '', traceback: '' } }) };
      };
      throw new Error(`Unexpected helper ${name}`);
    } },
  };
  const source = workerSource.replace('let py: any = null;', 'let py: any = __harness.py;')
    .replace('let ns: any = null;', 'let ns: any = {};')
    .replace('let booting: Promise<void> | null = null;', 'let booting: Promise<void> | null = Promise.resolve();');
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const createWorker = new Function('exports', 'require', 'self', '__harness', code + '\nreturn run;');
  const run = createWorker({}, () => ({ default: '', PYODIDE_CDN: '' }), { postMessage: (message: typeof messages[number]) => messages.push(message) }, { py }) as (id: number, code: string, tests: string, theme: string) => Promise<void>;
  return { run, messages, names, clears: () => clears };
}

describe('aislamiento de tests de Pyodide', () => {
  it.each(['broken-code', 'broken-tests'])('limpia antes y después de %s sin dejar tests al siguiente ejercicio', async (failure) => {
    const h = workerHarness();
    h.names.add('test_stale');
    await h.run(1, failure === 'broken-code' ? failure : 'code', failure === 'broken-tests' ? failure : 'tests', 'light');
    expect(h.names.size).toBe(0);
    expect(h.clears()).toBe(2);
    expect(h.messages.find(m => m.type === 'done' && m.id === 1)?.ok).toBe(false);
    await h.run(2, 'code', 'tests', 'light');
    expect(h.messages.find(m => m.type === 'done' && m.id === 2)?.ok).toBe(true);
    expect(h.clears()).toBe(4);
  });

  it('no declara éxito cuando no se ejecuta ningún test', async () => {
    const h = workerHarness([]);
    await h.run(1, 'code', 'tests', 'light');
    expect(h.messages.find(m => m.type === 'done')?.ok).toBe(false);
    expect(h.clears()).toBe(2);
  });

  it('un fallo de la propia limpieza no rechaza la ejecución ni bloquea la siguiente', async () => {
    const h = workerHarness([{ name: 'current', ok: true }], 2);
    await expect(h.run(1, 'code', 'tests', 'light')).resolves.toBeUndefined();
    expect(h.messages.some(m => m.type === 'status' && m.state === 'error')).toBe(true);
    await h.run(2, 'code', 'tests', 'light');
    expect(h.messages.find(m => m.type === 'done' && m.id === 2)?.ok).toBe(true);
  });
});
