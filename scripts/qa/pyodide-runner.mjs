#!/usr/bin/env node
// Ejecuta en Pyodide (el mismo Python del navegador, sin BLAS y con su propio reloj) un plan de celdas y
// ejercicios de una lección. Lo usa check-lesson.mjs para los elementos runtime=pyodide.
//
// Uso: node scripts/qa/pyodide-runner.mjs <plan.json>   (imprime un JSON con un resultado por elemento)

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const indexURL = join(ROOT, 'public', 'pyodide') + '/';
const { loadPyodide } = await import(pathToFileURL(join(indexURL, 'pyodide.mjs')).href);

const plan = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const py = await loadPyodide({ indexURL, stdout: () => {}, stderr: () => {} });

// Solo precargar los elementos que se ejecutarán en este runtime. Los omitidos
// pueden importar módulos locales incompatibles con WASM o tener efectos laterales.
const allCode = plan.filter((it) => !it.skip).map((it) => [it.code, it.starter, it.tests, it.solution].filter(Boolean).join('\n')).join('\n');
await py.loadPackagesFromImports(allCode, { messageCallback: () => {} });

// la primera importación de matplotlib tarda unos 6 s en Pyodide (fuentes, caché) y la de sympy unos 5 s: se hacen antes
// de medir las celdas, igual que en el navegador, donde cada celda importa sus módulos al acercarse a la pantalla
if (/matplotlib/.test(allCode)) {
  await py.runPythonAsync('import os\nos.environ["MPLBACKEND"] = "AGG"\nimport matplotlib.pyplot as _plt\n_plt.figure(); _plt.close("all")');
}
py.globals.set('_preimport_src', allCode);
await py.runPythonAsync(`
for _line in _preimport_src.splitlines():
    _s = _line.strip()
    if _line[:1].isspace() or not (_s.startswith("import ") or _s.startswith("from ")) or _s.startswith("from ."):
        continue
    try:
        exec(_s, {})
    except BaseException:
        pass
`);

py.runPython(`
import os, sys, io, time, json, traceback, contextlib, linecache, types
os.environ["MPLBACKEND"] = "AGG"
# como en el navegador: las celdas viven en un módulo __main__ registrado (pickle) y su fuente en linecache (inspect)
_main = types.ModuleType("__main__")
sys.modules["__main__"] = _main
_ns = _main.__dict__
_ns["display"] = lambda *a, **k: None
_counter = 0

def _register(src, base):
    global _counter
    _counter += 1
    fn = f"{base[:-1]}-{_counter}>"
    linecache.cache[fn] = (len(src), None, src.splitlines(True), fn)
    return fn

def _exercise_env():
    m = types.ModuleType("__main__")
    m.__dict__.update(_ns)
    sys.modules["__main__"] = m
    return m.__dict__

def _close_figs():
    if "matplotlib.pyplot" in sys.modules:
        sys.modules["matplotlib.pyplot"].close("all")

def _run_tests(env):
    out = []
    for name, fn in list(env.items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn(); out.append([name, True, ""])
            except BaseException as e:
                out.append([name, False, f"{type(e).__name__}: {e}"])
    return out
`);

const results = [];
for (let i = 0; i < plan.length; i++) {
  const it = plan[i];
  if (it.skip) {
    results.push({ i, kind: it.kind, skipped: true });
    continue;
  }
  py.globals.set('_item', py.toPy(it));
  const t0 = performance.now();
  if (it.kind === 'cell') {
    const r = await py.runPythonAsync(`
from pyodide.code import eval_code_async
_buf = io.StringIO()
try:
    with contextlib.redirect_stdout(_buf):
        await eval_code_async(_item["code"], _ns, filename=_register(_item["code"], f"<celda línea {_item.get('line')}>"))
    _r = {"ok": True, "out": _buf.getvalue()[-3000:]}
except BaseException:
    _r = {"ok": False, "out": _buf.getvalue()[-3000:], "error": traceback.format_exc(limit=3)[-1500:]}
_close_figs()
json.dumps(_r)
`);
    results.push({ i, kind: 'cell', line: it.line, secs: +((performance.now() - t0) / 1000).toFixed(2), ...JSON.parse(r) });
  } else {
    const r = await py.runPythonAsync(`
_res = {}
for _label in ("solution", "starter"):
    _env = _exercise_env()
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            _src = _item.get(_label) or ""
            exec(compile(_src, _register(_src, f"<{_label}>"), "exec"), _env)
            _src = _item.get("tests") or ""
            exec(compile(_src, _register(_src, "<tests>"), "exec"), _env)
            _t = _run_tests(_env)
    except BaseException as e:
        _t = [["ejecución", False, f"{type(e).__name__}: {e}"]]
    finally:
        sys.modules["__main__"] = _main
    _res[_label] = {"passed": sum(1 for x in _t if x[1]), "total": len(_t), "fails": [x for x in _t if not x[1]][:4]}
_close_figs()
json.dumps(_res)
`);
    results.push({ i, kind: 'exercise', id: it.id, secs: +((performance.now() - t0) / 1000).toFixed(2), ...JSON.parse(r) });
  }
}
console.log(JSON.stringify(results));
