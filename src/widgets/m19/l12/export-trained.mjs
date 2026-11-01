// Ejecutar desde la raíz del repositorio: node src/widgets/m19/l12/export-trained.mjs
// Los pesos se obtienen de la misma celda NumPy en Pyodide real.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const indexURL = resolve('public/pyodide') + '/';
const { loadPyodide } = await import(pathToFileURL(indexURL + 'pyodide.mjs').href);
const py = await loadPyodide({ indexURL });
await py.loadPackage('numpy');
await py.runPythonAsync(readFileSync('src/widgets/m19/l12/realnvp_lab.py', 'utf8'));
const json = py.runPython('import json\njson.dumps(EXPORT, ensure_ascii=False, indent=2)');
writeFileSync('src/widgets/m19/l12/coupling-trained.json', json + '\n', 'utf8');
