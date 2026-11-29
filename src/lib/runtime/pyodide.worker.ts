/// <reference lib="webworker" />
// Worker de Pyodide: una sesión de Python por página (las celdas de una lección comparten espacio de nombres).

import { PYODIDE_CDN } from './pyodide-version.mjs';
import styleSource from './atlas_style.py?raw';
import bootstrapSource from './pyodide_bootstrap.py?raw';
import type { RunEvent, TestResult } from './types';

type InMsg =
  | { type: 'init' }
  | { type: 'preload'; code: string }
  | { type: 'run'; id: number; code: string; tests?: string; theme: 'light' | 'dark' }
  | { type: 'reset' };

type OutMsg =
  | { type: 'status'; state: 'loading' | 'ready' | 'error'; message?: string }
  | { type: 'event'; id: number; event: RunEvent }
  | { type: 'done'; id: number; ok: boolean; tests?: TestResult[] };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const post = (m: OutMsg) => ctx.postMessage(m);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let py: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let ns: any = null;
let currentId = -1;
let booting: Promise<void> | null = null;

async function resolveIndexURL(): Promise<string> {
  const local = new URL('/pyodide/', ctx.location.origin).href;
  try {
    // GET (no HEAD): el servidor de desarrollo aborta los HEAD de ficheros estáticos; el fichero se cachea igualmente
    const r = await fetch(`${local}pyodide-lock.json`);
    if (r.ok) return local;
  } catch {
    /* sin copia local: se usa el CDN */
  }
  return PYODIDE_CDN;
}

function emit(event: RunEvent) {
  if (currentId >= 0) post({ type: 'event', id: currentId, event });
}

async function boot() {
  post({ type: 'status', state: 'loading', message: 'Cargando Python en el navegador…' });
  const indexURL = await resolveIndexURL();
  const mod = await import(/* @vite-ignore */ `${indexURL}pyodide.mjs`);
  py = await mod.loadPyodide({ indexURL });
  py.setStdout({ batched: (s: string) => emit({ type: 'stream', name: 'stdout', text: `${s}\n` }) });
  py.setStderr({ batched: (s: string) => emit({ type: 'stream', name: 'stderr', text: `${s}\n` }) });
  py.globals.set('__atlas_emit_js', (kind: string, payload: string) => {
    if (kind === 'image/png') emit({ type: 'image', mime: 'image/png', data: payload });
    else if (kind === 'text/html') emit({ type: 'html', html: payload });
    else emit({ type: 'text', text: payload });
  });
  py.runPython(styleSource);
  py.runPython(bootstrapSource);
  ns = py.globals.get('_atlas_new_namespace')();
  post({ type: 'status', state: 'ready' });
}

function ensureBooted() {
  booting ??= boot().catch((e) => {
    booting = null;
    post({ type: 'status', state: 'error', message: String(e?.message ?? e) });
    throw e;
  });
  return booting;
}

async function loadImports(code: string) {
  await py.loadPackagesFromImports(code, {
    messageCallback: (m: string) => {
      if (/^Loading|^Loaded/.test(m)) post({ type: 'status', state: 'loading', message: m.replace(/^Loading/, 'Cargando').replace(/^Loaded/, 'Cargado') });
    },
  });
}

async function run(id: number, code: string, tests: string | undefined, theme: 'light' | 'dark') {
  currentId = id;
  try {
    await ensureBooted();
    await loadImports(tests ? `${code}\n${tests}` : code);
    if (tests) py.globals.get('_atlas_clear_tests')(ns);
    post({ type: 'status', state: 'ready' });
    const runFn = py.globals.get('_atlas_run');
    const res = (await runFn(code, ns, theme)).toJs({ dict_converter: Object.fromEntries });
    if (!res.ok) {
      emit({ type: 'error', ...res.error });
      post({ type: 'done', id, ok: false });
      return;
    }
    if (tests) {
      const res2 = (await runFn(tests, ns, theme, '<celda-tests>')).toJs({ dict_converter: Object.fromEntries });
      if (!res2.ok) {
        emit({ type: 'error', ...res2.error });
        post({ type: 'done', id, ok: false });
        return;
      }
      const results: TestResult[] = py.globals.get('_atlas_run_tests')(ns).toJs({ dict_converter: Object.fromEntries });
      post({ type: 'done', id, ok: results.length > 0 && results.every((r) => r.ok), tests: results });
      return;
    }
    post({ type: 'done', id, ok: true });
  } catch (e) {
    emit({ type: 'error', ename: 'ErrorInterno', evalue: String((e as Error)?.message ?? e), traceback: '' });
    post({ type: 'done', id, ok: false });
  } finally {
    // Incluye fallos al definir tests: no deben contaminar el siguiente ejercicio.
    try {
      if (tests && py && ns) py.globals.get('_atlas_clear_tests')(ns);
    } catch {
      post({ type: 'status', state: 'error', message: 'No se han podido limpiar los tests. Reinicia la sesión de Python.' });
    }
    currentId = -1;
  }
}

let chain: Promise<void> = Promise.resolve();

ctx.onmessage = (ev: MessageEvent<InMsg>) => {
  const msg = ev.data;
  if (msg.type === 'init') {
    chain = chain.then(() => ensureBooted()).catch(() => undefined);
  } else if (msg.type === 'preload') {
    // precarga en segundo plano los paquetes que importará la celda (matplotlib tarda unos 6 s la primera vez)
    chain = chain
      .then(async () => {
        await ensureBooted();
        await loadImports(msg.code);
        if (/matplotlib/.test(msg.code)) py.runPython('import os\nos.environ.setdefault("MPLBACKEND", "AGG")\nimport matplotlib.pyplot');
        // importa ya los módulos de la celda (sympy tarda unos 5 s en importarse): al ejecutarla solo cuesta su cálculo
        py.globals.set('_atlas_preimport_src', msg.code);
        await py.runPythonAsync('_atlas_preimport(_atlas_preimport_src)');
        post({ type: 'status', state: 'ready' });
      })
      .catch(() => undefined);
  } else if (msg.type === 'run') {
    chain = chain.then(() => run(msg.id, msg.code, msg.tests, msg.theme));
  } else if (msg.type === 'reset') {
    chain = chain.then(async () => {
      if (py) ns = py.globals.get('_atlas_new_namespace')();
    });
  }
};
