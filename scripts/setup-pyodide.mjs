#!/usr/bin/env node
// Descarga la distribución completa de Pyodide (núcleo + paquetes científicos) en public/pyodide
// para que las celdas Python del navegador funcionen sin conexión. Si no se ejecuta, la app usa el CDN.
//
// Uso: npm run setup:pyodide

import { cpSync, createWriteStream, existsSync, mkdirSync, rmSync, renameSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { execFileSync } from 'node:child_process';
import { PYODIDE_VERSION } from '../src/lib/runtime/pyodide-version.mjs';
import { ensurePyodideExtras } from './setup-pyodide-extras.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache');
const TARGET = join(ROOT, 'public', 'pyodide');
const ARCHIVE = join(CACHE, `pyodide-${PYODIDE_VERSION}.tar.bz2`);
const URL_TGZ = `https://github.com/pyodide/pyodide/releases/download/${PYODIDE_VERSION}/pyodide-${PYODIDE_VERSION}.tar.bz2`;

mkdirSync(CACHE, { recursive: true });

if (existsSync(join(TARGET, 'pyodide.mjs'))) {
  await ensurePyodideExtras(TARGET);
  console.log(`Pyodide ya está instalado en ${TARGET}`);
  process.exit(0);
}

if (!existsSync(ARCHIVE)) {
  console.log(`Descargando ${URL_TGZ} ...`);
  const res = await fetch(URL_TGZ);
  if (!res.ok || !res.body) throw new Error(`Descarga fallida: HTTP ${res.status}`);
  const tmp = `${ARCHIVE}.part`;
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
  renameSync(tmp, ARCHIVE);
}

console.log('Extrayendo ...');
const extractDir = join(CACHE, 'pyodide-extract');
rmSync(extractDir, { recursive: true, force: true });
mkdirSync(extractDir, { recursive: true });
// En Windows se usa el tar nativo (bsdtar): el GNU tar de Git Bash interpreta "C:" como un host remoto.
const tarBin = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
execFileSync(tarBin, ['-xjf', ARCHIVE, '-C', extractDir], { stdio: 'inherit' });

const inner = readdirSync(extractDir).find((d) => existsSync(join(extractDir, d, 'pyodide.mjs')));
if (!inner) throw new Error('No se encontró pyodide.mjs en el archivo descargado');
rmSync(TARGET, { recursive: true, force: true });
mkdirSync(dirname(TARGET), { recursive: true });
try {
  renameSync(join(extractDir, inner), TARGET);
} catch {
  // En Windows el antivirus puede bloquear el renombrado de ficheros recién extraídos: se copia.
  cpSync(join(extractDir, inner), TARGET, { recursive: true });
}
rmSync(extractDir, { recursive: true, force: true });
console.log(`Pyodide ${PYODIDE_VERSION} instalado en ${TARGET}`);
await ensurePyodideExtras(TARGET);
