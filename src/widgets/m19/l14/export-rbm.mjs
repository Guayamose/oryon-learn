// Ejecutar desde la raíz: node src/widgets/m19/l14/export-rbm.mjs
// Reproduce todas las celdas del laboratorio en Pyodide y guarda sus cadenas.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = 'src/widgets/m19/l14/';
const scripts = ['rbm_core.py', 'rbm_setup.py', 'rbm_export.py'].map(name => readFileSync(root + name, 'utf8'));
const indexURL = resolve('public/pyodide') + '/';
const { loadPyodide } = await import(pathToFileURL(indexURL + 'pyodide.mjs').href);
const py = await loadPyodide({ indexURL });
await py.loadPackagesFromImports(scripts.join('\n'));
await py.runPythonAsync(scripts[0]);
await py.runPythonAsync(scripts[1]);
for (const method of ['CD-1', 'CD-10', 'PCD']) await py.runPythonAsync(`run_digit('${method}')`);
await py.runPythonAsync(scripts[2]);
const json = py.runPython('import json\njson.dumps(EXPORT, ensure_ascii=False, indent=2)');
writeFileSync(root + 'rbm-trained.json', json + '\n', 'utf8');
